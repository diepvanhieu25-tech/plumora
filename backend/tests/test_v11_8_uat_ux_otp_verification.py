"""Tests for pure 6-digit OTP email verification, unverified login contract & brute-force lockout."""

from __future__ import annotations

import re
import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app.db.session import SessionLocal
from app.main import app
from app.modules.auth.models import EmailVerificationTokenModel, UserModel
from app.modules.auth.services.email_verification import clear_otp_failures


def _extract_otp(captured: list[dict[str, str]]) -> str:
    last = captured[-1]
    otp_match = re.search(r"\b(\d{6})\b", last["text_body"])
    assert otp_match is not None, f"OTP 6 digits not found in email text: {last['text_body']}"
    return otp_match.group(1)


def _capture_sender(captured: list[dict[str, str]]) -> object:
    class _StubSender:
        def send_email(
            self,
            *,
            to_email: str,
            subject: str,
            text_body: str,
            html_body: str,
        ) -> tuple[bool, str]:
            captured.append(
                {
                    "to_email": to_email,
                    "subject": subject,
                    "text_body": text_body,
                    "html_body": html_body,
                }
            )
            return True, "smtp"

    return _StubSender()


def test_uat_email_is_pure_otp_without_backup_link_and_verifies_once() -> None:
    captured: list[dict[str, str]] = []
    email = f"otp_{uuid.uuid4().hex[:8]}@example.test"
    clear_otp_failures(email)

    with (
        patch("app.modules.auth.services.email_sender.get_email_sender", return_value=_capture_sender(captured)),
        TestClient(app) as client,
    ):
        reg = client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "display_name": "OTP Learner",
                "password": "StrongPassword#2026",
            },
        )
        assert reg.status_code == 201
        assert len(captured) == 1
        otp_code = _extract_otp(captured)

        # Table-based transactional HTML email with pure 6-digit OTP and ZERO backup link
        html_body = captured[0]["html_body"]
        assert '<table role="presentation"' in html_body
        assert "PLUMORA LEARNING" in html_body
        assert otp_code in html_body
        assert otp_code in captured[0]["subject"]
        assert "/verify-email?token=" not in html_body
        assert "/verify-email?token=" not in captured[0]["text_body"]

        # Unverified login returns 403 EMAIL_NOT_VERIFIED with masked email details
        blocked = client.post(
            "/api/v1/auth/login",
            json={"username": email, "password": "StrongPassword#2026", "portal": "learner"},
        )
        assert blocked.status_code == 403
        bjson = blocked.json()
        assert bjson["error_code"] == "EMAIL_NOT_VERIFIED"
        assert bjson["details"]["email"] == email
        assert "@" in bjson["details"]["email_masked"]

        # Verify via 6-digit OTP directly (no new tab required)
        ok = client.post(
            "/api/v1/auth/verify-email",
            json={"email": email, "otp_code": otp_code},
        )
        assert ok.status_code == 200
        assert ok.json()["verified"] is True
        assert ok.json()["user"]["email_verified"] is True

        # Reusing the same OTP MUST fail
        reuse = client.post(
            "/api/v1/auth/verify-email",
            json={"email": email, "otp_code": otp_code},
        )
        assert reuse.status_code == 400


def test_uat_otp_locks_after_5_wrong_attempts_and_resend_resets() -> None:
    captured: list[dict[str, str]] = []
    email = f"bf_{uuid.uuid4().hex[:8]}@example.test"
    clear_otp_failures(email)

    with (
        patch("app.modules.auth.services.email_sender.get_email_sender", return_value=_capture_sender(captured)),
        TestClient(app) as client,
    ):
        reg = client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "display_name": "BruteForce Learner",
                "password": "StrongPassword#2026",
            },
        )
        assert reg.status_code == 201
        first_otp = _extract_otp(captured)
        wrong_otp = "000000" if first_otp != "000000" else "999999"

        for _ in range(5):
            bad = client.post(
                "/api/v1/auth/verify-email",
                json={"email": email, "otp_code": wrong_otp},
            )
            assert bad.status_code == 400

        locked = client.post(
            "/api/v1/auth/verify-email",
            json={"email": email, "otp_code": first_otp},
        )
        assert locked.status_code == 429
        assert locked.json()["error_code"] == "OTP_TOO_MANY_ATTEMPTS"

        # Resend issues fresh OTP, invalidates old OTP, and clears lockout
        with patch("app.modules.auth.router.check_and_mark_resend_cooldown", return_value=(True, 0)):
            resend = client.post("/api/v1/auth/resend-verification", json={"email": email})
            assert resend.status_code == 200
            assert "6 số" in resend.json()["message"]
        new_otp = _extract_otp(captured)

        if new_otp != first_otp:
            old_try = client.post(
                "/api/v1/auth/verify-email",
                json={"email": email, "otp_code": first_otp},
            )
            assert old_try.status_code == 400

        good = client.post(
            "/api/v1/auth/verify-email",
            json={"email": email, "otp_code": new_otp},
        )
        assert good.status_code == 200
        assert good.json()["verified"] is True


def test_uat_otp_resend_same_code_no_collision_and_case_insensitive_email() -> None:
    captured: list[dict[str, str]] = []
    email = f"dup_{uuid.uuid4().hex[:8]}@example.test"
    clear_otp_failures(email)

    with (
        patch("app.modules.auth.services.email_sender.get_email_sender", return_value=_capture_sender(captured)),
        patch("app.modules.auth.services.email_verification.secrets.randbelow", return_value=123456),
        TestClient(app) as client,
    ):
        reg = client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "display_name": "Dup OTP Learner",
                "password": "StrongPassword#2026",
            },
        )
        assert reg.status_code == 201

        # Resend forcing the EXACT SAME 6-digit OTP must NOT trigger IntegrityError 500
        with patch("app.modules.auth.router.check_and_mark_resend_cooldown", return_value=(True, 0)):
            resend = client.post("/api/v1/auth/resend-verification", json={"email": email})
            assert resend.status_code == 200

        # Uppercase email normalizes cleanly and verifies the active row
        ok = client.post(
            "/api/v1/auth/verify-email",
            json={"email": email.upper(), "otp_code": "123456"},
        )
        assert ok.status_code == 200
        assert ok.json()["verified"] is True


def test_uat_expired_otp_is_rejected() -> None:
    captured: list[dict[str, str]] = []
    email = f"exp_{uuid.uuid4().hex[:8]}@example.test"
    clear_otp_failures(email)

    with (
        patch("app.modules.auth.services.email_sender.get_email_sender", return_value=_capture_sender(captured)),
        TestClient(app) as client,
    ):
        reg = client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "display_name": "Expired Learner",
                "password": "StrongPassword#2026",
            },
        )
        assert reg.status_code == 201
        otp_code = _extract_otp(captured)

        past = datetime.now(UTC) - timedelta(minutes=5)
        with SessionLocal() as db:
            uid = db.scalar(select(UserModel.id).where(UserModel.email == email))
            assert uid is not None
            db.execute(
                update(EmailVerificationTokenModel)
                .where(EmailVerificationTokenModel.user_id == uid)
                .values(expires_at=past)
            )
            db.commit()

        assert (
            client.post("/api/v1/auth/verify-email", json={"email": email, "otp_code": otp_code}).status_code
            == 400
        )
