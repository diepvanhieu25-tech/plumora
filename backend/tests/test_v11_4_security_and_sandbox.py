"""WP-03 (AC-V11.4-03) TDD tests: Edge security, Ghost-JWT fail-closed, Sandbox & prod secrets."""

from __future__ import annotations

import uuid
from types import SimpleNamespace
from typing import Any
from unittest.mock import patch

import pytest
import redis
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.core.config import Settings, resolve_jwt_secret, validate_production_secrets
from app.db.models import SessionLocal, UserModel
from app.modules.assessment.sandbox_worker import IsolatedSandboxWorkerAdapter, SandboxTimeoutError
from app.modules.auth.security import create_access_token, extract_current_user
from app.modules.auth.services.oauth_service import resolve_or_create_oauth_learner
from services.api_gateway import (
    ASSESS_URL,
    CONTENT_URL,
    _extract_client_ip,
    _resolve_upstream,
)
from services.api_gateway import app as gateway_app


def _fake_gateway_request(client_host: str, xff: str | None = None, method: str = "POST", path: str = "/") -> Any:
    headers = {"x-forwarded-for": xff} if xff is not None else {}
    return SimpleNamespace(
        client=SimpleNamespace(host=client_host),
        headers=headers,
        method=method,
        url=SimpleNamespace(path=path),
    )


def test_wp03_extract_client_ip_blocks_spoofed_xff_and_handles_trusted_proxy() -> None:
    # Untrusted peer spoofing X-Forwarded-For -> ignored, returns peer IP directly
    req_untrusted = _fake_gateway_request("203.0.113.5", "1.2.3.4, 5.6.7.8")
    assert _extract_client_ip(req_untrusted) == "203.0.113.5"

    # Trusted local Docker/Nginx proxy with spoofed left IP + real rightmost client IP
    req_trusted = _fake_gateway_request("172.18.0.5", "9.9.9.9, 198.51.100.9")
    assert _extract_client_ip(req_trusted) == "198.51.100.9"


def test_wp03_gateway_rate_limits_llm_and_verify_email_endpoints() -> None:
    from services.api_gateway import _match_rate_limit_rule

    assert _match_rate_limit_rule("/api/v1/auth/verify-email") is not None
    assert _match_rate_limit_rule("/api/v2/assessments/1234/submit") is not None
    assert _match_rate_limit_rule("/api/v2/concepts/net-internet/engineering-lab/review-submit") is not None
    assert _match_rate_limit_rule("/api/v2/expert/copilot/draft-concept") is not None

    with TestClient(gateway_app) as gw_client:
        with patch("services.api_gateway._check_sliding_window_rate_limit", return_value=(False, 17)):
            for ep in (
                "/api/v1/auth/verify-email",
                "/api/v2/assessments/00000000-0000-0000-0000-000000000001/submit",
                "/api/v2/concepts/net-internet/engineering-lab/review-submit",
                "/api/v2/expert/copilot/draft-concept",
            ):
                res = gw_client.post(ep, json={})
                assert res.status_code == 429, f"Expected 429 for {ep}, got {res.status_code}"
                assert res.json()["detail"]["error_code"] == "RATE_LIMITED"


def test_wp03_gateway_resolve_upstream_uses_exact_segments() -> None:
    assert _resolve_upstream("/api/v2/domains/placement-guide/roadmap") == CONTENT_URL
    assert _resolve_upstream("/api/v2/domains/my-learning-path-intro/roadmap") == CONTENT_URL
    assert _resolve_upstream("/api/v2/domains/backend/placement/start") == ASSESS_URL
    assert _resolve_upstream("/api/v2/domains/backend/learning-path") == ASSESS_URL
    assert _resolve_upstream("/api/v2/domains/backend/concepts/net-internet/playbook/complete") == ASSESS_URL


def test_wp03_ghost_jwt_fail_closed_on_downstream_service_when_redis_errors() -> None:
    admin_uid = uuid.uuid4()
    token = create_access_token(user_id=admin_uid, username="admin", role="admin")

    class _DownstreamBrokenRedis:
        def exists(self, *_args: object) -> int:
            raise redis.RedisError("Connection refused")

        def get(self, *_args: object) -> None:
            raise redis.RedisError("Connection refused")

        def close(self) -> None:
            return None

    req = SimpleNamespace(
        cookies={},
        headers={"Authorization": f"Bearer {token}"},
        method="POST",
    )
    with SessionLocal() as db:
        with (
            patch("app.modules.auth.security._can_query_users_table", return_value=False),
            patch("app.modules.auth.security._open_redis", return_value=_DownstreamBrokenRedis()),
        ):
            with pytest.raises(HTTPException) as exc_info:
                extract_current_user(req, db)  # type: ignore[arg-type]
    assert exc_info.value.status_code == 503
    assert isinstance(exc_info.value.detail, dict)
    assert exc_info.value.detail["error_code"] == "AUTH_REVOCATION_UNAVAILABLE"


def test_wp03_github_oauth_respects_email_verified_false() -> None:
    uid_str = f"gh-{uuid.uuid4().hex[:10]}"
    email = f"unverified_{uuid.uuid4().hex[:8]}@example.test"
    created_id: uuid.UUID | None = None
    try:
        with SessionLocal() as db:
            user, is_new = resolve_or_create_oauth_learner(
                db,
                {
                    "provider": "github",
                    "provider_user_id": uid_str,
                    "email": email,
                    "email_verified": False,
                    "display_name": "GitHub Unverified",
                },
            )
            created_id = user.id
            assert is_new is True
            assert user.email_verified is False
    finally:
        if created_id is not None:
            with SessionLocal() as db:
                row = db.get(UserModel, created_id)
                if row is not None:
                    db.delete(row)
                    db.commit()


def test_wp03_python_sandbox_top_level_print_does_not_corrupt_stdout_and_timeout_is_bounded() -> None:
    sandbox = IsolatedSandboxWorkerAdapter()
    src_with_print = (
        "print('top-level debug should not break JSON stdout')\n"
        "def add(a, b):\n"
        "    return a + b\n"
    )
    res = sandbox.execute(
        language="python",
        source_code=src_with_print,
        test_cases=[{"name": "sum_ok", "call": "add(2, 3)", "expected": 5, "is_hidden": False}],
        timeout_ms=2000,
    )
    assert res.passed_tests == 1
    assert res.code_score == 1.0

    with pytest.raises(SandboxTimeoutError):
        sandbox.execute(
            language="python",
            source_code="while True:\n    pass\n",
            test_cases=[{"name": "loop", "call": "1", "expected": 1, "is_hidden": False}],
            timeout_ms=500,
        )


def test_wp03_production_forbids_default_dev_jwt_secret_and_db_password() -> None:
    with pytest.raises(RuntimeError):
        resolve_jwt_secret(
            Settings(
                app_env="production",
                jwt_secret_key="plumora_local_dev_secret_key_min_32_chars_01",
            )
        )
    with pytest.raises(RuntimeError):
        validate_production_secrets(
            Settings(
                app_env="production",
                jwt_secret_key="A" * 64,
                database_url="postgresql+psycopg://plumora_app:plumora_dev_pass_local_only@postgres:5432/plumora_prod",
            )
        )
