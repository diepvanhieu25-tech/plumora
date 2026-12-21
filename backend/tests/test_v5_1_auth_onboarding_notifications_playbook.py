"""Regression & feature tests for Plumora v5.1 (D-50..D-53 & BUG-01..BUG-09)."""

from __future__ import annotations

import hashlib
import uuid
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db.session import SessionLocal
from app.main import app
from app.modules.assessment.rubric_grader import RubricCriterion, _normalize_criteria_results
from app.modules.assessment.services.notifications import emit_user_notification
from app.modules.auth.models import EmailVerificationTokenModel, UserModel
from app.modules.auth.services.oauth_service import resolve_or_create_oauth_learner
from tests.playbook_test_helpers import complete_playbook_passing


def test_normalize_criteria_results_handles_incomplete_llm_payload() -> None:
    """BUG-01: LLM responses omitting matched_keywords/weight must be normalized safely."""
    criteria = [
        RubricCriterion(
            name="Ephemeral Port Exhaustion",
            weight=0.5,
            required_keywords=["time_wait", "ephemeral port"],
            socratic_hint="Hãy kiểm tra trạng thái TIME_WAIT.",
        ),
        RubricCriterion(
            name="HTTP Keep-Alive & Pool",
            weight=0.5,
            required_keywords=["keep-alive", "connection pool"],
            socratic_hint=None,
        ),
    ]
    raw_llm = [
        {
            "name": "Ephemeral Port Exhaustion",
            "score": 0.0,
            "feedback": "Bạn chưa đề cập nguyên nhân TIME_WAIT.",
            "missing_keywords": ["time_wait"],
        }
    ]
    out = _normalize_criteria_results(raw_llm, criteria, 0.0, hide_missing_keywords=True)
    # G3-06: omitted DB criteria are filled with score=0.0 so partial LLM output cannot inflate weighted score
    assert len(out) == 2
    assert out[0]["weight"] == 0.5
    assert out[0]["matched_keywords"] == []
    assert out[0]["missing_keywords"] == []
    assert "TIME_WAIT" in str(out[0]["socratic_hint"])
    assert out[1]["name"] == "HTTP Keep-Alive & Pool"
    assert out[1]["weight"] == 0.5
    assert out[1]["score"] == 0.0
    assert out[1]["missing_keywords"] == []


def test_email_registration_verification_and_oauth_staff_protection() -> None:
    """D-50: Email registration requires verification; OAuth refuses linking to admin/expert."""
    client = TestClient(app, base_url="http://127.0.0.1:8000")
    email = f"v51_tester_{uuid.uuid4().hex[:6]}@example.com"
    # 1. Register with email -> 201 verification_required
    r_reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "display_name": "V51 Tester",
            "password": "StrongPassword123!",
        },
    )
    assert r_reg.status_code == 201, r_reg.text
    body = r_reg.json()
    assert body["verification_required"] is True
    assert "@" in body["email_masked"]
    assert body["delivery_provider"] == "console_fallback"

    # 2. Unverified login blocked with 403 EMAIL_NOT_VERIFIED
    r_login_blocked = client.post(
        "/api/v1/auth/login",
        json={"username": email, "password": "StrongPassword123!", "portal": "learner"},
    )
    assert r_login_blocked.status_code == 403
    assert r_login_blocked.json()["error_code"] == "EMAIL_NOT_VERIFIED"

    # 2b. Resend verification works once (200) and then enforces 429 RESEND_COOLDOWN within 60s
    r_resend_1 = client.post("/api/v1/auth/resend-verification", json={"email": email})
    assert r_resend_1.status_code == 200
    r_resend_fast = client.post("/api/v1/auth/resend-verification", json={"email": email})
    assert r_resend_fast.status_code == 429
    assert r_resend_fast.json()["error_code"] == "RESEND_COOLDOWN"

    # 3. Verify token directly via DB token replacement to simulate clicking email link
    raw_tok = f"v51_test_verif_{uuid.uuid4().hex}"
    with SessionLocal() as db_session:
        user = db_session.scalar(select(UserModel).where(UserModel.email == email))
        assert user is not None
        tok_row = db_session.scalar(
            select(EmailVerificationTokenModel)
            .where(EmailVerificationTokenModel.user_id == user.id)
            .order_by(EmailVerificationTokenModel.created_at.desc())
        )
        assert tok_row is not None
        tok_row.token_hash = hashlib.sha256(raw_tok.encode("utf-8")).hexdigest()
        db_session.commit()

    r_ver = client.post("/api/v1/auth/verify-email", json={"token": raw_tok})
    assert r_ver.status_code == 200, r_ver.text
    assert r_ver.json()["verified"] is True
    assert r_ver.json()["next_path"] == "/onboarding/discover"

    # 4. Reusing one-time token returns 400 + expired token returns 400
    r_reuse = client.post("/api/v1/auth/verify-email", json={"token": raw_tok})
    assert r_reuse.status_code == 400

    exp_tok = f"v51_exp_{uuid.uuid4().hex}"
    with SessionLocal() as db_session:
        user = db_session.scalar(select(UserModel).where(UserModel.email == email))
        assert user is not None
        db_session.add(
            EmailVerificationTokenModel(
                user_id=user.id,
                token_hash=hashlib.sha256(exp_tok.encode("utf-8")).hexdigest(),
                expires_at=datetime.now(UTC) - timedelta(minutes=5),
            )
        )
        db_session.commit()
    r_expired = client.post("/api/v1/auth/verify-email", json={"token": exp_tok})
    assert r_expired.status_code == 400

    # 4c. OAuth callback rejects invalid CSRF state without redirecting into portal
    from urllib.parse import unquote

    r_oauth_csrf = client.get(
        "/api/v1/auth/oauth/google/callback?code=fake&state=invalid_csrf_state",
        follow_redirects=False,
    )
    assert r_oauth_csrf.status_code in (302, 307)
    loc = unquote(r_oauth_csrf.headers.get("location") or "")
    assert "/login?oauth_error=" in loc and "không hợp lệ" in loc

    # 5. OAuth refuses linking to staff/admin email (assert admin exists and restore email afterward)
    with SessionLocal() as db_session:
        admin_user = db_session.scalar(select(UserModel).where(UserModel.role == "admin"))
        assert admin_user is not None
        orig_email = admin_user.email
        admin_email = f"admin_prot_{uuid.uuid4().hex[:6]}@example.com"
        admin_user.email = admin_email
        db_session.commit()
        try:
            try:
                resolve_or_create_oauth_learner(
                    db_session,
                    {
                        "provider": "google",
                        "provider_user_id": f"g-staff-{uuid.uuid4().hex[:6]}",
                        "email": admin_email,
                        "email_verified": True,
                        "display_name": "Attacker",
                    },
                )
                raise AssertionError("Expected PermissionError when linking OAuth to admin account")
            except PermissionError:
                pass
        finally:
            admin_user.email = orig_email
            db_session.commit()


def test_onboarding_discovery_notifications_and_playbook_anti_skip() -> None:
    """D-51, D-52, D-53 & BUG-03: Discovery FitScore, Notifications dedupe, Anti-Skip 422 & Sandbox lock."""
    client = TestClient(app, base_url="http://127.0.0.1:8000")
    uname = f"v51_lrn_{uuid.uuid4().hex[:6]}"
    r_reg = client.post(
        "/api/v1/auth/register",
        json={"username": uname, "display_name": "V51 Learner", "password": "StrongPassword123!"},
    )
    assert r_reg.status_code == 201
    token = r_reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Discovery status prompts new learner
    st = client.get("/api/v2/onboarding/discover/status", headers=headers)
    assert st.status_code == 200
    assert st.json()["should_prompt_discovery"] is True

    # 2. Start & submit Discovery -> Top 3 transparent recommendations
    r_start = client.post("/api/v2/onboarding/discover/start", headers=headers)
    assert r_start.status_code == 200
    qs = r_start.json()["questions"]
    assert len(qs) >= 5

    answers = [
        {
            "question_id": q["question_id"],
            "cluster_slug": q["cluster_slug"],
            "concept_slug": q["concept_slug"],
            "selected_option": "UNSURE",
        }
        for q in qs
    ]
    r_sub = client.post(
        "/api/v2/onboarding/discover/submit",
        headers=headers,
        json={
            "interest_tracks": ["backend"],
            "experience_level": "beginner",
            "weekly_minutes": 240,
            "answers": answers,
        },
    )
    assert r_sub.status_code == 200, r_sub.text
    sub_body = r_sub.json()
    assert len(sub_body["recommended_blueprints"]) >= 1
    assert sub_body["recommended_blueprints"][0]["fit_score"] > 0

    # 3. Playbook Anti-Skip Gate rejects bypass attempts even when enforce_quick_check is omitted/False or bogus IDs are sent
    r_skip_default = client.post(
        "/api/v2/domains/backend/concepts/net-internet/playbook/complete",
        headers=headers,
        json={"submission_id": str(uuid.uuid4()), "quick_check_answers": []},
    )
    assert r_skip_default.status_code == 422
    assert r_skip_default.json()["detail"]["error_code"] == "QUICK_CHECK_NOT_PASSED"

    r_skip_bogus = client.post(
        "/api/v2/domains/backend/concepts/net-internet/playbook/complete",
        headers=headers,
        json={
            "submission_id": str(uuid.uuid4()),
            "enforce_quick_check": False,
            "quick_check_answers": [{"question_id": "bogus-id", "selected_option": "A"}],
        },
    )
    assert r_skip_bogus.status_code == 422
    assert r_skip_bogus.json()["detail"]["error_code"] == "QUICK_CHECK_NOT_PASSED"

    # Passing micro-checks succeeds with 200 -> Surface (0.25)
    pb_ok = complete_playbook_passing(client, "backend", "net-internet", headers=headers)
    assert pb_ok["playbook_completed"] is True

    # 4. Sandbox GET reports is_locked=True and POST rejects 409 before reaching 75% depth (BUG-03)
    r_ch = client.get("/api/v2/concepts/net-internet/code-challenge?domain_slug=backend", headers=headers)
    assert r_ch.status_code == 200
    ch_data = r_ch.json()
    assert ch_data["is_locked"] is True

    r_sb_locked = client.post(
        "/api/v2/concepts/net-internet/code-sandbox/submit",
        headers=headers,
        json={
            "submission_id": str(uuid.uuid4()),
            "challenge_id": ch_data["challenge_id"],
            "language": ch_data["language"],
            "source_code": ch_data["buggy_starter_code"],
        },
    )
    assert r_sb_locked.status_code == 409
    assert r_sb_locked.json()["detail"]["error_code"] == "SEQUENTIAL_PREREQUISITE_REQUIRED"

    # 5. Notifications dedupe & read-all (D-52)
    with SessionLocal() as db_session:
        user = db_session.scalar(select(UserModel).where(UserModel.username == uname))
        assert user is not None
        n1 = emit_user_notification(
            db_session,
            user_id=user.id,
            category="lab_unlocked",
            severity="info",
            title="Mở khóa Lab",
            body="Đã mở khóa Engineering Lab.",
            dedupe_key="test_dedupe_key",
        )
        n2 = emit_user_notification(
            db_session,
            user_id=user.id,
            category="lab_unlocked",
            severity="info",
            title="Mở khóa Lab",
            body="Duplicate within cooldown.",
            dedupe_key="test_dedupe_key",
        )
        db_session.commit()
        assert n1 is not None and n2 is None

    r_notifs = client.get("/api/v2/notifications", headers=headers)
    assert r_notifs.status_code == 200
    assert r_notifs.json()["unread_count"] >= 1

    r_read_all = client.post("/api/v2/notifications/read-all", headers=headers)
    assert r_read_all.status_code == 200
    r_notifs_after = client.get("/api/v2/notifications", headers=headers)
    assert r_notifs_after.json()["unread_count"] == 0


def test_email_sender_blocks_real_smtp_for_test_env_and_rfc2606_domains() -> None:
    """Prevent pytest runs or RFC 2606 test addresses from ever hitting real Gmail SMTP."""
    from app.core.config import Settings
    from app.modules.auth.services.email_sender import (
        ConsoleDevEmailAdapter,
        SmtpEmailAdapter,
        get_email_sender,
    )

    prod_cfg = Settings(
        app_env="production",
        smtp_host="smtp.gmail.com",
        smtp_user="real@gmail.com",
        smtp_password="app-password-only-for-unit-test",
    )
    assert isinstance(get_email_sender(prod_cfg, to_email="user@example.com"), ConsoleDevEmailAdapter)
    assert isinstance(get_email_sender(prod_cfg, to_email="qa@plumora.test"), ConsoleDevEmailAdapter)
    assert isinstance(get_email_sender(prod_cfg, to_email="real.person@gmail.com"), SmtpEmailAdapter)

    test_cfg = Settings(
        app_env="test",
        smtp_host="smtp.gmail.com",
        smtp_user="real@gmail.com",
        smtp_password="app-password-only-for-unit-test",
    )
    assert isinstance(get_email_sender(test_cfg, to_email="real.person@gmail.com"), ConsoleDevEmailAdapter)
