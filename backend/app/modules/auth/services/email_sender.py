"""Email delivery port & Gmail SMTP (STARTTLS) adapter with clean dev/CI fallback (D-50)."""

from __future__ import annotations

import html
import logging
import smtplib
import ssl
from email.message import EmailMessage
from typing import Protocol

from app.core.config import Settings, settings

logger = logging.getLogger(__name__)


class EmailSenderPort(Protocol):
    """Port for transactional email delivery."""

    def send_email(
        self,
        *,
        to_email: str,
        subject: str,
        text_body: str,
        html_body: str,
    ) -> tuple[bool, str]:
        """Send an email and return (delivered, provider_label)."""
        ...


class SmtpEmailAdapter:
    """Standard SMTP STARTTLS adapter (works out-of-the-box with smtp.gmail.com:587 + App Password)."""

    def __init__(self, cfg: Settings) -> None:
        self.host = cfg.smtp_host.strip()
        self.port = int(cfg.smtp_port)
        self.user = cfg.smtp_user.strip()
        self.password = cfg.smtp_password.strip().replace(" ", "")
        self.from_name = cfg.smtp_from_name.strip() or "Plumora Learning"

    def send_email(
        self,
        *,
        to_email: str,
        subject: str,
        text_body: str,
        html_body: str,
    ) -> tuple[bool, str]:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = f"{self.from_name} <{self.user}>"
        msg["To"] = to_email
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")

        context = ssl.create_default_context()
        try:
            with smtplib.SMTP(self.host, self.port, timeout=12.0) as server:
                server.ehlo()
                if self.port in (587, 25):
                    server.starttls(context=context)
                    server.ehlo()
                if self.user and self.password:
                    server.login(self.user, self.password)
                server.send_message(msg)
            logger.info("Sent email via SMTP (%s) to %s", self.host, mask_email(to_email))
            return True, "smtp"
        except Exception as exc:
            logger.error("SMTP delivery failed (%s): %s", self.host, exc)
            return False, f"smtp_error:{type(exc).__name__}"


class ConsoleDevEmailAdapter:
    """Zero-dependency fallback for local/CI runs when SMTP_HOST is not configured."""

    def send_email(
        self,
        *,
        to_email: str,
        subject: str,
        text_body: str,
        html_body: str,
    ) -> tuple[bool, str]:
        del html_body
        logger.info(
            "[DEV-EMAIL-FALLBACK] to=%s subject=%r body=%s",
            mask_email(to_email),
            subject,
            text_body.replace("\n", " | "),
        )
        return True, "console_fallback"


def mask_email(email: str) -> str:
    """Mask an email address for safe UI/log display (e.g. n***@gmail.com)."""
    if "@" not in email:
        return "***"
    local, domain = email.split("@", 1)
    if len(local) <= 2:
        masked_local = local[0] + "***" if local else "***"
    else:
        masked_local = f"{local[:2]}***{local[-1]}"
    return f"{masked_local}@{domain}"


_RESERVED_TEST_EXACT_DOMAINS = frozenset({"example.com", "example.org", "example.net", "localhost"})
_RESERVED_TEST_SUFFIXES = (
    ".example.com",
    ".example.org",
    ".example.net",
    ".test",
    ".invalid",
    ".example",
    ".localhost",
)


def is_reserved_test_email(email: str) -> bool:
    """Return True for RFC 2606 / RFC 6761 reserved domains that must never hit real SMTP."""
    if "@" not in email:
        return False
    domain = email.rsplit("@", 1)[1].strip().lower()
    return domain in _RESERVED_TEST_EXACT_DOMAINS or domain.endswith(_RESERVED_TEST_SUFFIXES)


def get_email_sender(
    app_settings: Settings | None = None,
    *,
    to_email: str | None = None,
) -> EmailSenderPort:
    """Resolve active email adapter while blocking real SMTP in tests or reserved domains."""
    cfg = app_settings if app_settings is not None else settings
    if cfg.app_env.strip().lower() == "test":
        return ConsoleDevEmailAdapter()
    if to_email and is_reserved_test_email(to_email):
        logger.info("Skipping live SMTP for RFC 2606 reserved email domain (%s).", mask_email(to_email))
        return ConsoleDevEmailAdapter()
    if cfg.smtp_host.strip() and cfg.smtp_user.strip() and cfg.smtp_password.strip():
        return SmtpEmailAdapter(cfg)
    return ConsoleDevEmailAdapter()


def send_verification_email(
    *,
    to_email: str,
    display_name: str,
    verify_url: str | None = None,
    otp_code: str | None = None,
    app_settings: Settings | None = None,
) -> tuple[bool, str]:
    """Send transactional table-based HTML verification email (pure 6-digit OTP when provided)."""
    use_otp_only = bool(otp_code)
    subject = (
        f"Mã xác thực {otp_code} — Plumora Learning"
        if use_otp_only
        else "Xác thực địa chỉ email — Plumora Learning"
    )
    if use_otp_only:
        text_body = (
            f"Xin chào {display_name},\n\n"
            f"Cảm ơn bạn đã đăng ký tài khoản tại Plumora Learning.\n\n"
            f"Mã xác thực 6 số của bạn: {otp_code}\n"
            f"Hãy nhập trực tiếp mã này trên màn hình xác thực của Plumora (hiệu lực 30 phút, chỉ dùng 1 lần).\n\n"
            f"Nếu bạn không thực hiện đăng ký này, hãy bỏ qua email.\n"
            f"— Đội ngũ Plumora Learning"
        )
    else:
        text_body = (
            f"Xin chào {display_name},\n\n"
            f"Cảm ơn bạn đã đăng ký tài khoản tại Plumora Learning.\n\n"
            f"Mở liên kết dưới đây trong vòng 30 phút để kích hoạt tài khoản:\n"
            f"{verify_url or ''}\n\n"
            f"Nếu bạn không thực hiện đăng ký này, hãy bỏ qua email.\n"
            f"— Đội ngũ Plumora Learning"
        )
    safe_name = html.escape(display_name)
    safe_url = html.escape(verify_url or "", quote=True)
    safe_otp = html.escape(otp_code) if otp_code else ""
    preheader = (
        f"Mã xác thực Plumora của bạn là {safe_otp} (hiệu lực 30 phút)."
        if safe_otp
        else "Xác thực email để kích hoạt tài khoản Plumora Learning của bạn."
    )
    action_block = (
        f"""
        <tr>
          <td style="padding:0 0 8px 0;" align="center">
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#F0FDF4;border:1px dashed #15803D;border-radius:14px;">
              <tr>
                <td align="center" style="padding:22px 16px;">
                  <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#166534;margin-bottom:8px;">
                    Mã xác thực 6 số của bạn
                  </div>
                  <div style="font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:8px;color:#14532D;line-height:1.2;">
                    {safe_otp}
                  </div>
                  <div style="font-size:12px;line-height:1.5;color:#166534;margin-top:10px;">
                    Nhập trực tiếp 6 chữ số này trên màn hình xác thực của Plumora để vào học ngay.
                  </div>
                </td>
              </tr>
            </table>
          </td>
        </tr>"""
        if safe_otp
        else f"""
        <tr>
          <td style="padding:8px 0 12px 0;" align="center">
            <a href="{safe_url}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#15803D;color:#FFFFFF;font-weight:600;font-size:13px;text-decoration:none;">
              Xác thực địa chỉ email
            </a>
          </td>
        </tr>"""
    )
    html_body = f"""<!doctype html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#F1F5F3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0F172A;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">{preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F5F3;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:18px;overflow:hidden;">
          <tr>
            <td style="background:#14532D;padding:22px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="font-size:14px;font-weight:800;letter-spacing:0.06em;color:#FFFFFF;">
                    PLUMORA LEARNING
                  </td>
                  <td align="right" style="font-size:12px;font-weight:600;color:#BBF7D0;">
                    Xác thực tài khoản
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:0 0 12px 0;">
                    <h1 style="margin:0;font-size:20px;line-height:1.35;font-weight:700;color:#0F172A;">
                      Chào mừng {safe_name} đến với Plumora
                    </h1>
                  </td>
                </tr>
                <tr>
                  <td style="padding:0 0 20px 0;font-size:14px;line-height:1.6;color:#475569;">
                    Chỉ còn một bước nữa để kích hoạt tài khoản và bắt đầu lộ trình học tập được cá nhân hóa dành riêng cho bạn.
                  </td>
                </tr>
                {action_block}
              </table>
            </td>
          </tr>
          <tr>
            <td style="background:#F8FAFC;border-top:1px solid #E2E8F0;padding:16px 28px;">
              <div style="font-size:12px;line-height:1.5;color:#64748B;">
                {"Mã xác thực" if use_otp_only else "Liên kết xác thực"} có hiệu lực trong <strong style="color:#0F172A;">30 phút</strong> và chỉ dùng <strong style="color:#0F172A;">1 lần</strong>. Nếu bạn không yêu cầu đăng ký tại Plumora, vui lòng bỏ qua email này.
              </div>
              <div style="font-size:11px;color:#94A3B8;margin-top:8px;">
                &copy; Plumora Learning · Nền tảng học Kỹ sư Phần mềm thích ứng
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""
    return get_email_sender(app_settings, to_email=to_email).send_email(
        to_email=to_email,
        subject=subject,
        text_body=text_body,
        html_body=html_body,
    )
