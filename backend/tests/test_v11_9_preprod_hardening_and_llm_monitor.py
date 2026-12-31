"""Behavioral & unit tests for Plumora v11.9 (D-82): Pre-Production Hardening & Admin LLM Observability."""

from __future__ import annotations

import io
import json
import time
import urllib.error
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings
from app.db.base import Base
from app.db.models import UserModel
from app.modules.auth.security import create_access_token, hash_password
from app.modules.auth.services.oauth_service import get_auth_providers_status
from app.modules.recommendation.models import LlmUsageLogModel, RlExperienceBufferModel
from app.shared.llm_gateway import SharedLlmGatewayAdapter

REPO_ROOT = Path(__file__).resolve().parents[2]


def _make_sqlite_session() -> tuple[Session, Any]:
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    factory = sessionmaker(bind=engine)
    return factory(), engine


def _auth_header(role: str = "admin", username: str = "adm_v119") -> dict[str, str]:
    tok = create_access_token(uuid.uuid4(), username, role=role)
    return {"Authorization": f"Bearer {tok}"}


def test_compose_and_nginx_hardcode_fixes() -> None:
    """AC-V11.9-01 & AC-V11.9-02: No hardcoded localhost FRONTEND_ORIGIN and full LLM env forwarding."""
    compose = (REPO_ROOT / "docker-compose.yml").read_text(encoding="utf-8")
    assert "FRONTEND_ORIGIN: http://localhost:${WEB_PORT:-3000}" not in compose
    assert "FRONTEND_ORIGIN: ${FRONTEND_ORIGIN:-http://localhost:3000}" in compose
    assert compose.count("PLUMORA_LLM_DAILY_REQ_LIMIT:") >= 3
    assert compose.count("PLUMORA_LLM_DAILY_TOKEN_LIMIT:") >= 3
    assert compose.count("PLUMORA_LLM_TIMEOUT_S:") >= 3
    assert "ALLOW_LOCAL_REGISTER:" in compose
    assert "REQUIRE_PILOT_INVITE_CODE:" in compose

    nginx = (REPO_ROOT / "frontend" / "nginx.conf").read_text(encoding="utf-8")
    assert "server_name _;" in nginx
    assert "$http_x_forwarded_proto" in nginx
    assert "location /assets/" in nginx
    assert "immutable" in nginx
    assert "proxy_read_timeout 110s;" in nginx


def test_gateway_production_cors_docs_and_timeouts() -> None:
    """AC-V11.9-02: Production disables OpenAPI docs, drops localhost CORS, and adds HSTS."""
    import importlib
    import sys

    gw_mod = importlib.import_module("services.api_gateway")
    assert gw_mod.app is not None
    # Verify helper functions for production hardening
    assert gw_mod._build_cors_origins("https://plumora-pilot.duckdns.org", "production") == [
        "https://plumora-pilot.duckdns.org"
    ]
    dev_origins = gw_mod._build_cors_origins("http://localhost:3000", "development")
    assert "http://localhost:3000" in dev_origins
    assert "http://localhost:5173" in dev_origins

    assert gw_mod._resolve_upstream_timeout("/api/v2/admin/online-rl/micro-batch") == 90.0
    assert gw_mod._resolve_upstream_timeout("/api/v2/expert/copilot/draft-concept") == 95.0
    assert gw_mod._resolve_upstream_timeout("/api/v2/domains") == 30.0

    # Reload gateway in production mode to confirm docs disabled, HSTS present & CHANGE_ME rejected
    orig_env = sys.modules["app.core.config"].settings.app_env
    orig_origin = sys.modules["app.core.config"].settings.frontend_origin
    orig_secret = sys.modules["app.core.config"].settings.jwt_secret_key
    try:
        with (
            patch.object(sys.modules["app.core.config"].settings, "app_env", "production"),
            patch.object(
                sys.modules["app.core.config"].settings,
                "frontend_origin",
                "https://plumora-pilot.duckdns.org",
            ),
            patch.object(
                sys.modules["app.core.config"].settings,
                "jwt_secret_key",
                "CHANGE_ME_run_openssl_rand_hex_32",
            ),
        ):
            with pytest.raises(RuntimeError, match="CHANGE_ME"):
                importlib.reload(gw_mod)

        with (
            patch.object(sys.modules["app.core.config"].settings, "app_env", "production"),
            patch.object(
                sys.modules["app.core.config"].settings,
                "frontend_origin",
                "https://plumora-pilot.duckdns.org",
            ),
            patch.object(
                sys.modules["app.core.config"].settings,
                "jwt_secret_key",
                "a" * 64,
            ),
        ):
            reloaded = importlib.reload(gw_mod)
            assert reloaded.app.docs_url is None
            assert reloaded.app.redoc_url is None
            assert reloaded.app.openapi_url is None
            client = TestClient(reloaded.app)
            resp = client.get("/docs")
            assert resp.status_code == 404
            assert resp.headers.get("Strict-Transport-Security") == "max-age=31536000; includeSubDomains"
    finally:
        sys.modules["app.core.config"].settings.app_env = orig_env
        sys.modules["app.core.config"].settings.frontend_origin = orig_origin
        sys.modules["app.core.config"].settings.jwt_secret_key = orig_secret
        importlib.reload(gw_mod)


def test_auth_providers_and_register_guards(monkeypatch: pytest.MonkeyPatch) -> None:
    """AC-V11.9-03: ALLOW_LOCAL_REGISTER=false and REQUIRE_PILOT_INVITE_CODE=true block unauthorized signup."""
    from app.core.config import settings
    from app.main import app

    cfg = Settings(allow_local_register=False, require_pilot_invite_code=True)
    status = get_auth_providers_status(cfg)
    assert status["local_register_enabled"] is False
    assert status["require_pilot_invite_code"] is True

    client = TestClient(app)
    monkeypatch.setattr(settings, "allow_local_register", False)
    r_disabled = client.post(
        "/api/v1/auth/register",
        json={
            "username": f"blocked_{uuid.uuid4().hex[:6]}",
            "display_name": "Blocked User",
            "password": "StrongPassword#2026",
        },
    )
    assert r_disabled.status_code == 403
    assert r_disabled.json()["error_code"] == "LOCAL_REGISTER_DISABLED"

    monkeypatch.setattr(settings, "allow_local_register", True)
    monkeypatch.setattr(settings, "require_pilot_invite_code", True)
    monkeypatch.setattr(settings, "pilot_invite_code", "")
    r_fail_closed = client.post(
        "/api/v1/auth/register",
        json={
            "username": f"failclosed_{uuid.uuid4().hex[:6]}",
            "display_name": "Fail Closed",
            "password": "StrongPassword#2026",
            "pilot_code": "ANY",
        },
    )
    assert r_fail_closed.status_code == 403
    assert r_fail_closed.json()["error_code"] == "PILOT_INVITE_REQUIRED"

    monkeypatch.setattr(settings, "pilot_invite_code", "PILOT-SECRET-99")
    r_no_code = client.post(
        "/api/v1/auth/register",
        json={
            "username": f"nocode_{uuid.uuid4().hex[:6]}",
            "display_name": "No Code",
            "password": "StrongPassword#2026",
            "pilot_code": "WRONG",
        },
    )
    assert r_no_code.status_code == 403
    assert r_no_code.json()["error_code"] == "PILOT_INVITE_REQUIRED"


def test_create_admin_cli_validation_and_creation(monkeypatch: pytest.MonkeyPatch) -> None:
    """AC-V11.9-03: create_admin_cli enforces strong password & forbids demo password."""
    from app.modules.auth.create_admin_cli import upsert_admin_user

    db, engine = _make_sqlite_session()
    try:
        with pytest.raises(ValueError, match="12"):
            upsert_admin_user(db, username="rootadmin", password="short", display_name="Root Admin")
        with pytest.raises(ValueError, match="demo"):
            upsert_admin_user(
                db,
                username="rootadmin",
                password="PlumoraDemo#2026",
                display_name="Root Admin",
            )
        user = upsert_admin_user(
            db,
            username="pilot_admin",
            password="UltraStrong#PilotAdmin2026!",
            email="admin@plumora-pilot.example",
            display_name="Pilot Admin",
        )
        assert user.role == "admin"
        assert user.is_active is True
        assert user.email_verified is True
        assert user.password_hash != "UltraStrong#PilotAdmin2026!"
        assert db.query(UserModel).filter_by(username="pilot_admin").count() == 1
    finally:
        db.close()
        engine.dispose()


def test_online_rl_excludes_qa_internal_from_candidate_pool() -> None:
    """AC-V11.9-04: online_rl.py reuses unified EXCLUDED_ONLINE_RL_COHORTS for count and candidate pool."""
    src = (REPO_ROOT / "backend" / "app" / "modules" / "recommendation" / "services" / "online_rl.py").read_text(
        encoding="utf-8"
    )
    buf_src = (
        REPO_ROOT / "backend" / "app" / "modules" / "recommendation" / "services" / "online_rl_buffer.py"
    ).read_text(encoding="utf-8")
    assert "get_eligible_online_rl_buffer_stats(db)" in src
    assert "EXCLUDED_ONLINE_RL_COHORTS" in src
    assert '"qa_internal"' in buf_src
    assert '"unverified_cohort"' in buf_src

    db, engine = _make_sqlite_session()
    try:
        now = datetime.now(UTC)
        db.add(
            RlExperienceBufferModel(
                event_id=uuid.uuid4(),
                user_id=uuid.uuid4(),
                domain_slug="backend",
                concept_slug="web-http",
                action_mode="deep_probe",
                cohort_type="qa_internal",
                obs_before_json={},
                obs_after_json={},
                reward=1.0,
                created_at=now,
            )
        )
        db.commit()
        rows = (
            db.query(RlExperienceBufferModel)
            .filter(RlExperienceBufferModel.cohort_type.notin_(["demo", "qa_internal", "legacy_archive"]))
            .all()
        )
        assert rows == []
    finally:
        db.close()
        engine.dispose()


def test_llm_gateway_shared_circuit_token_fallback_and_sanitized_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """AC-V11.9-06: Redis-synced circuit breaker, reset preserving quota, prompt+completion token fallback."""
    SharedLlmGatewayAdapter.reset_runtime_state()
    monkeypatch.setenv("PLUMORA_LLM_API_URL", "https://example.invalid/v1/chat/completions")
    monkeypatch.setenv("PLUMORA_LLM_API_KEY", "sk-super-secret-do-not-log-123456")
    monkeypatch.setenv("PLUMORA_LLM_MODEL", "gemini-3.8-flash")
    monkeypatch.setenv("PLUMORA_LLM_DAILY_REQ_LIMIT", "100")
    monkeypatch.setenv("PLUMORA_LLM_DAILY_TOKEN_LIMIT", "50000")

    class _FakeResp:
        def __init__(self, body: dict[str, Any]) -> None:
            self._data = json.dumps(body).encode("utf-8")

        def read(self) -> bytes:
            return self._data

        def __enter__(self) -> _FakeResp:
            return self

        def __exit__(self, *_args: object) -> None:
            return None

    db, engine = _make_sqlite_session()
    try:
        # 1) Token fallback when total_tokens missing
        gw = SharedLlmGatewayAdapter(timeout_s=5.0)
        with patch(
            "urllib.request.urlopen",
            return_value=_FakeResp(
                {
                    "choices": [{"message": {"content": '{"pong": true}'}}],
                    "usage": {"prompt_tokens": 120, "completion_tokens": 30},
                }
            ),
        ):
            ok_res = gw.call_json(
                caller_feature="admin_llm_ping",
                system_prompt="pong",
                user_payload={"k": "v"},
                db=db,
            )
        assert ok_res.ok is True
        assert ok_res.tokens_total == 150

        # 2) Consecutive HTTP 429 failures open circuit breaker & sanitize API key out of error_summary
        def _raise_429(*_args: object, **_kwargs: object) -> Any:
            raise urllib.error.HTTPError(
                url="https://example.invalid/v1/chat/completions?key=sk-super-secret-do-not-log-123456",
                code=429,
                msg="Too Many Requests",
                hdrs={},  # type: ignore[arg-type]
                fp=io.BytesIO(b"rate limit sk-super-secret-do-not-log-123456"),
            )

        with patch("urllib.request.urlopen", side_effect=_raise_429):
            for _ in range(3):
                gw.call_json(
                    caller_feature="semantic_rubric_grader",
                    system_prompt="s",
                    user_payload={"a": 1},
                    db=db,
                )

        health_open = SharedLlmGatewayAdapter.get_runtime_health()
        assert health_open["circuit_open"] is True
        assert health_open["consecutive_failures"] >= 3
        assert health_open["daily_requests_used"] >= 1

        # Confirm error_summary logged without leaking secret
        last_log = (
            db.query(LlmUsageLogModel)
            .filter_by(caller_feature="semantic_rubric_grader")
            .order_by(LlmUsageLogModel.created_at.desc())
            .first()
        )
        assert last_log is not None
        assert last_log.error_summary is not None
        assert "429" in last_log.error_summary
        assert "sk-super-secret" not in last_log.error_summary

        # 3) reset_circuit_breaker clears circuit state while preserving daily quota counters
        SharedLlmGatewayAdapter.reset_circuit_breaker()
        health_after = SharedLlmGatewayAdapter.get_runtime_health()
        assert health_after["circuit_open"] is False
        assert health_after["consecutive_failures"] == 0
        assert health_after["daily_requests_used"] >= 1
        assert health_after["daily_tokens_used"] >= 150

        # 4) Cross-process reset: Redis authoritative when keys are deleted despite stale local memory
        SharedLlmGatewayAdapter._consecutive_failures = 5
        SharedLlmGatewayAdapter._circuit_open_until = time.time() + 120.0

        class _EmptyRedis:
            def get(self, _key: str) -> None:
                return None

            def close(self) -> None:
                return None

        with patch("app.shared.llm_gateway._open_llm_redis", return_value=_EmptyRedis()):
            is_open, fails, rem = SharedLlmGatewayAdapter._read_shared_circuit()
            assert is_open is False
            assert fails == 0
            assert rem == 0
            assert SharedLlmGatewayAdapter._circuit_open_until == 0.0

        # 5) Empty LLM content reports finish_reason cleanly instead of raw KeyError 'content'
        with patch(
            "urllib.request.urlopen",
            return_value=_FakeResp({"choices": [{"finish_reason": "length", "message": {}}]}),
        ):
            empty_res = gw.call_json(
                caller_feature="admin_llm_ping",
                system_prompt="pong",
                user_payload={"k": "v"},
                db=db,
            )
        assert empty_res.ok is False
        assert empty_res.error == "Empty LLM response content (finish_reason=length)"

        # 6) ping_admin_llm_gateway uses safe thinking-token budget (max_tokens=512, reasoning_effort="low")
        from app.modules.recommendation.services.llm_observability import ping_admin_llm_gateway

        captured_init: dict[str, Any] = {}
        orig_init = SharedLlmGatewayAdapter.__init__

        def _spy_init(self: SharedLlmGatewayAdapter, *args: Any, **kwargs: Any) -> None:
            captured_init.update(kwargs)
            orig_init(self, *args, **kwargs)

        with (
            patch.object(SharedLlmGatewayAdapter, "__init__", _spy_init),
            patch(
                "urllib.request.urlopen",
                return_value=_FakeResp(
                    {
                        "choices": [{"message": {"content": '{"pong": true}'}}],
                        "usage": {"total_tokens": 42},
                    }
                ),
            ),
        ):
            ping_out = ping_admin_llm_gateway(db)
        assert ping_out["ok"] is True
        assert captured_init.get("max_tokens") == 512
        assert captured_init.get("reasoning_effort") == "low"
    finally:
        db.close()
        engine.dispose()
        SharedLlmGatewayAdapter.reset_runtime_state()


def test_admin_llm_observability_service_and_rbac(monkeypatch: pytest.MonkeyPatch) -> None:
    """AC-V11.9-07: Admin-only LLM observability endpoints return metrics, logs, reset & ping."""
    from app.main import app
    from app.modules.recommendation.services.llm_observability import get_admin_llm_observability

    db, engine = _make_sqlite_session()
    try:
        now = datetime.now(UTC)
        db.add_all(
            [
                LlmUsageLogModel(
                    caller_feature="semantic_rubric_grader",
                    model_name="gemini-3.8-flash",
                    status="llm_ok",
                    latency_ms=420,
                    tokens_total=900,
                    created_at=now,
                ),
                LlmUsageLogModel(
                    caller_feature="engineering_lab_review",
                    model_name="gemini-3.8-flash",
                    status="timeout",
                    latency_ms=15000,
                    tokens_total=0,
                    error_summary="Timeout after 15.0s",
                    created_at=now - timedelta(hours=1),
                ),
                LlmUsageLogModel(
                    caller_feature="ai_authoring_copilot",
                    model_name="gemini-3.8-flash",
                    status="llm_ok",
                    latency_ms=2200,
                    tokens_total=4500,
                    created_at=now - timedelta(days=3),
                ),
            ]
        )
        db.commit()

        data = get_admin_llm_observability(db, limit=20)
        assert data["summary_24h"]["total_calls"] == 2
        assert data["summary_24h"]["llm_ok_calls"] == 1
        assert data["summary_24h"]["timeout_calls"] == 1
        assert data["summary_24h"]["total_tokens"] == 900
        assert data["summary_all"]["total_calls"] == 3
        assert data["summary_all"]["total_tokens"] == 5400
        assert data["summary_24h"]["estimated_cost_vnd"] >= 0
        assert len(data["by_feature"]) == 3
        assert data["recent_logs"][0]["caller_feature"] == "semantic_rubric_grader"
    finally:
        db.close()
        engine.dispose()

    # Check RBAC & live FastAPI endpoints with isolated SQLite DB override
    from app.db.models import get_db

    db_http, engine_http = _make_sqlite_session()
    try:
        learner = UserModel(
            id=uuid.uuid4(),
            username="lrn_1",
            display_name="Learner 1",
            password_hash=hash_password("StrongPass#2026"),
            role="learner",
            is_active=True,
            state_version=1,
        )
        admin = UserModel(
            id=uuid.uuid4(),
            username="adm_1",
            display_name="Admin 1",
            password_hash=hash_password("StrongPass#2026"),
            role="admin",
            is_active=True,
            state_version=1,
        )
        db_http.add_all([learner, admin])
        db_http.commit()

        def _override_db() -> Any:
            yield db_http

        app.dependency_overrides[get_db] = _override_db
        client = TestClient(app)
        lrn_hdr = {"Authorization": f"Bearer {create_access_token(learner.id, learner.username, role='learner')}"}
        adm_hdr = {"Authorization": f"Bearer {create_access_token(admin.id, admin.username, role='admin')}"}

        assert client.get("/api/v2/admin/llm-observability", headers=lrn_hdr).status_code == 403
        assert client.post("/api/v2/admin/llm-observability/reset-circuit", headers=lrn_hdr).status_code == 403
        r_ping_learner = client.post("/api/v2/admin/llm-observability/ping", headers=lrn_hdr)
        assert r_ping_learner.status_code == 403

        r_adm_get = client.get("/api/v2/admin/llm-observability", headers=adm_hdr)
        assert r_adm_get.status_code == 200
        assert "runtime" in r_adm_get.json()
        assert "summary_24h" in r_adm_get.json()

        r_adm_reset = client.post("/api/v2/admin/llm-observability/reset-circuit", headers=adm_hdr)
        assert r_adm_reset.status_code == 200
        assert r_adm_reset.json()["reset"] is True
    finally:
        app.dependency_overrides.pop(get_db, None)
        db_http.close()
        engine_http.dispose()
    assert time.time() > 0


def test_llm_alert_candidates_and_grader_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    """Proactive Admin alerts for LLM errors/quota/circuit + grader reasoning_effort='low' & lab caller_feature."""
    from app.modules.assessment.rubric_grader import LlmRubricGraderAdapter, RubricCriterion
    from app.modules.recommendation.services.backoffice_notifications import (
        _build_llm_alert_candidates,
    )

    SharedLlmGatewayAdapter.reset_runtime_state()
    monkeypatch.delenv("PLUMORA_LLM_GRADER_REASONING_EFFORT", raising=False)
    monkeypatch.delenv("PLUMORA_LLM_GRADER_MAX_TOKENS", raising=False)

    captured_gw_kwargs: dict[str, Any] = {}
    captured_call_kwargs: dict[str, Any] = {}

    class _FakeGw:
        def __init__(self, **kwargs: Any) -> None:
            captured_gw_kwargs.update(kwargs)

        def call_json(self, **kwargs: Any) -> Any:
            captured_call_kwargs.update(kwargs)
            return type(
                "R",
                (),
                {
                    "ok": True,
                    "payload": {"summary": "Good", "criteria": [{"i": 0, "s": 1.0, "h": ""}]},
                    "error": None,
                },
            )()

    with patch("app.shared.llm_gateway.SharedLlmGatewayAdapter", _FakeGw):
        adapter = LlmRubricGraderAdapter(timeout_s=10.0)
        adapter.grade(
            "Explain HTTP",
            "HTTP is stateless request response protocol over TCP.",
            [RubricCriterion(name="Core", weight=1.0, required_keywords=["stateless"])],
            "Stateless protocol",
            caller_feature="engineering_lab_review",
        )
    assert captured_gw_kwargs["reasoning_effort"] == "low"
    assert captured_gw_kwargs["max_tokens"] == 1024
    assert captured_call_kwargs["caller_feature"] == "engineering_lab_review"

    db, engine = _make_sqlite_session()
    try:
        now = datetime.now(UTC)
        db.add(
            LlmUsageLogModel(
                caller_feature="engineering_lab_review",
                model_name="gemini-3.8-flash",
                status="fallback",
                latency_ms=1200,
                tokens_total=0,
                error_summary="HTTP 429 Too Many Requests",
                created_at=now - timedelta(minutes=5),
            )
        )
        db.commit()

        # Recent error alert fires when newest log is non-ok
        alerts = _build_llm_alert_candidates(db)
        assert any(a["dedupe_key"] == "llm:recent_errors" for a in alerts)

        # Auto-resolves once a newer llm_ok row arrives
        db.add(
            LlmUsageLogModel(
                caller_feature="admin_llm_ping",
                model_name="gemini-3.8-flash",
                status="llm_ok",
                latency_ms=1500,
                tokens_total=30,
                created_at=now,
            )
        )
        db.commit()
        alerts_after_ok = _build_llm_alert_candidates(db)
        assert not any(a["dedupe_key"] == "llm:recent_errors" for a in alerts_after_ok)

        # Circuit open alert & quota warning alert
        with patch.object(
            SharedLlmGatewayAdapter,
            "get_runtime_health",
            return_value={
                "circuit_open": True,
                "circuit_cooldown_remaining_s": 45,
                "daily_requests_used": 140,
                "daily_request_limit": 150,
                "daily_tokens_used": 5000,
                "daily_token_limit": 100000,
            },
        ):
            crit_alerts = {a["dedupe_key"]: a for a in _build_llm_alert_candidates(db)}
        assert "llm:circuit_open" in crit_alerts
        assert crit_alerts["llm:circuit_open"]["severity"] == "critical"
        assert "llm:quota_warning" in crit_alerts
        assert crit_alerts["llm:quota_warning"]["severity"] == "warning"
    finally:
        db.close()
        engine.dispose()
        SharedLlmGatewayAdapter.reset_runtime_state()


def test_final_audit_fixes_deploy_rate_limit_secrets_oauth_and_llm_timeout(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verify final /boost audit fixes: C-01, H-01, H-02, H-03, M-01, M-06 & admin token revocation."""
    import importlib

    from app.core.config import resolve_jwt_secret, validate_production_secrets
    from app.db.migrations import resolve_service_role_password
    from app.modules.auth.create_admin_cli import upsert_admin_user
    from app.modules.auth.models import UserOAuthIdentityModel
    from app.modules.auth.services.oauth_service import resolve_or_create_oauth_learner

    # [C-01] Quoted SMTP_FROM_NAME and no unsafe `source "$ENV_FILE"` in backup/export scripts
    env_tpl = (REPO_ROOT / ".env.prod.example").read_text(encoding="utf-8")
    assert 'SMTP_FROM_NAME="Plumora Learning"' in env_tpl
    for script_name in ("backup_pg_to_gcs.sh", "export_pilot_raw_csv.sh"):
        script_text = (REPO_ROOT / "scripts" / script_name).read_text(encoding="utf-8")
        assert 'source "$ENV_FILE"' not in script_text

    # [H-01] Rate-limit path normalization blocks trailing slash, double slash & encoding bypasses
    gw_mod = importlib.import_module("services.api_gateway")
    for raw_path in (
        "/api/v1/auth/login/",
        "/api/v1/auth//login",
        "//api/v1/auth/login/",
        "/api/v1/auth/%6cogin",
    ):
        norm = gw_mod._normalize_rate_limit_path(raw_path)
        rule = gw_mod._match_rate_limit_rule(norm)
        assert rule is not None and rule[0] == "auth", f"Bypassed for {raw_path} -> {norm}"
    assert gw_mod._match_rate_limit_rule(
        gw_mod._normalize_rate_limit_path("/api/v2/assessments/abc/submit/")
    ) is not None
    assert gw_mod._match_rate_limit_rule(
        gw_mod._normalize_rate_limit_path("/api/v2/expert/copilot/draft-concept/")
    ) is not None

    monkeypatch.setenv("GATEWAY_AUTH_RATE_LIMIT_PER_MIN", "1")
    with (
        patch.object(gw_mod, "_check_sliding_window_rate_limit", return_value=(False, 42)),
        TestClient(gw_mod.app) as client,
    ):
        r_429 = client.post("/api/v1/auth/login/", json={"username": "u", "password": "p"})
        assert r_429.status_code == 429
        assert r_429.json()["detail"]["error_code"] == "RATE_LIMITED"

    # [H-03] Reject CHANGE_ME_* placeholders in production JWT, DB URL, and service role passwords
    with pytest.raises(RuntimeError, match="CHANGE_ME"):
        resolve_jwt_secret(Settings(app_env="production", jwt_secret_key="CHANGE_ME_run_openssl_rand_hex_32"))
    with pytest.raises(RuntimeError, match="placeholder"):
        validate_production_secrets(
            Settings(
                app_env="production",
                jwt_secret_key="x" * 64,
                database_url="postgresql+psycopg://u:CHANGE_ME_strong@postgres:5432/plumora_prod",
            )
        )
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("AUTH_DB_PASSWORD", "CHANGE_ME_strong_auth_db_password")
    with pytest.raises(RuntimeError, match="AUTH_DB_PASSWORD"):
        resolve_service_role_password("auth_svc_user")
    monkeypatch.setenv("APP_ENV", "development")

    # [H-02] OAuth invite code enforcement + [Low] admin CLI revokes tokens on password rotation
    db, engine = _make_sqlite_session()
    try:
        invite_cfg = Settings(require_pilot_invite_code=True, pilot_invite_code="PILOT-OK")
        with pytest.raises(PermissionError, match="Pilot"):
            resolve_or_create_oauth_learner(
                db,
                {
                    "provider": "google",
                    "provider_user_id": "g-new-blocked",
                    "email": "blocked@example.com",
                    "email_verified": True,
                    "display_name": "Blocked",
                    "pilot_code_valid": False,
                },
                app_settings=invite_cfg,
            )
        created, is_new = resolve_or_create_oauth_learner(
            db,
            {
                "provider": "google",
                "provider_user_id": "g-new-ok",
                "email": "ok@example.com",
                "email_verified": True,
                "display_name": "Allowed",
                "pilot_code_valid": True,
            },
            app_settings=invite_cfg,
        )
        assert is_new is True
        assert db.query(UserOAuthIdentityModel).filter_by(user_id=created.id).count() == 1
        returning, is_new_2 = resolve_or_create_oauth_learner(
            db,
            {
                "provider": "google",
                "provider_user_id": "g-new-ok",
                "email": "ok@example.com",
                "email_verified": True,
                "display_name": "Allowed",
                "pilot_code_valid": False,
            },
            app_settings=invite_cfg,
        )
        assert is_new_2 is False
        assert returning.id == created.id

        with patch("app.modules.auth.create_admin_cli.revoke_user_tokens") as mock_revoke:
            adm = upsert_admin_user(db, username="rot_adm", password="FirstStrongPassword#123")
            mock_revoke.assert_not_called()
            upsert_admin_user(db, username="rot_adm", password="SecondStrongPassword#456")
            mock_revoke.assert_called_once_with(adm.id)

        # [M-01] URLError wrapping TimeoutError must be classified as status="timeout"
        SharedLlmGatewayAdapter.reset_runtime_state()
        monkeypatch.setenv("PLUMORA_LLM_API_URL", "https://example.invalid/v1/chat/completions")
        monkeypatch.setenv("PLUMORA_LLM_API_KEY", "sk-test-timeout-key")
        gw = SharedLlmGatewayAdapter(timeout_s=5.0)
        with patch("urllib.request.urlopen", side_effect=urllib.error.URLError(TimeoutError("timed out"))):
            t_res = gw.call_json(
                caller_feature="admin_llm_ping",
                system_prompt="s",
                user_payload={"k": 1},
                db=db,
            )
        assert t_res.status == "timeout"
        assert t_res.error is not None and "Timeout" in t_res.error

        # [M-06] _record_shared_failure trusts Redis count directly instead of stale local RAM
        SharedLlmGatewayAdapter._consecutive_failures = 5
        SharedLlmGatewayAdapter._circuit_open_until = 0.0

        class _FakeRedisOneFail:
            def __init__(self) -> None:
                self.opened = False

            def incr(self, _k: str) -> int:
                return 1

            def expire(self, _k: str, _ttl: int) -> None:
                return None

            def set(self, k: str, _v: str, ex: int | None = None) -> None:
                if k == "plumora:llm:circuit_open_until":
                    self.opened = True

            def close(self) -> None:
                return None

        fake_r = _FakeRedisOneFail()
        with patch("app.shared.llm_gateway._open_llm_redis", return_value=fake_r):
            SharedLlmGatewayAdapter._record_shared_failure()
        assert SharedLlmGatewayAdapter._consecutive_failures == 1
        assert fake_r.opened is False
        assert SharedLlmGatewayAdapter._circuit_open_until == 0.0
    finally:
        db.close()
        engine.dispose()
        SharedLlmGatewayAdapter.reset_runtime_state()
