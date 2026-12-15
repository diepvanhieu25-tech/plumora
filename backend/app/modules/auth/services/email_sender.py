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
    verify_url: str,
    app_settings: Settings | None = None,
) -> tuple[bool, str]:
    """Send Botanical-styled Plumora account verification email."""
    subject = "Xác thực địa chỉ email — Plumora Learning"
    text_body = (
        f"Xin chào {display_name},\n\n"
        f"Cảm ơn bạn đã đăng ký tài khoản học tập tại Plumora.\n"
        f"Vui lòng mở liên kết dưới đây trong vòng 30 phút để kích hoạt tài khoản:\n"
        f"{verify_url}\n\n"
        f"Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email này.\n"
        f"— Đội ngũ Plumora Learning"
    )
    safe_name = html.escape(display_name)
    safe_url = html.escape(verify_url, quote=True)
    html_body = f"""<!doctype html>
<html lang="vi"><body style="margin:0;padding:24px;background:#F6F8F5;font-family:Inter,Arial,sans-serif;color:#14241B;">
  <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #D8E2D8;border-radius:16px;padding:28px;">
    <div style="font-size:12px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#15803D;margin-bottom:8px;">
      PLUMORA LEARNING
    </div>
    <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#14241B;">
      Chào mừng {safe_name} đến với Plumora!
    </h1>
    <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#3F5247;">
      Chỉ còn một bước nữa để kích hoạt tài khoản và bắt đầu lộ trình Kỹ sư Phần mềm thích ứng cá nhân hóa của bạn.
    </p>
    <a href="{safe_url}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#15803D;color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:none;">
      Xác thực Email &amp; Bắt đầu học
    </a>
    <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#57534E;">
      Liên kết có hiệu lực trong <strong>30 phút</strong> và chỉ dùng 1 lần. Nếu nút không hoạt động, hãy sao chép đường dẫn sau:<br/>
      <span style="word-break:break-all;color:#15803D;">{safe_url}</span>
    </p>
  </div>
</body></html>"""
    return get_email_sender(app_settings, to_email=to_email).send_email(
        to_email=to_email,
        subject=subject,
        text_body=text_body,
        html_body=html_body,
    )
