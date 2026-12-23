"""WP-10 Tests: 4-microservice silent failures & retrain_recommended lifecycle."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import delete, select
from sqlalchemy.exc import SQLAlchemyError

from app.db.models import BackOfficeNotificationModel, ModelRegistryModel
from app.db.session import SessionLocal
from app.main import app
from app.modules.auth.security import create_internal_service_token
from app.modules.auth.service import DEMO_PASSWORD
from app.modules.content.services import challenge_and_cohort
from app.modules.recommendation.services import (
    backoffice_notifications,
    model_registry,
    pilot_study,
)


def _login_as(client: TestClient, username: str, portal: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": DEMO_PASSWORD, "portal": portal},
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_backoffice_notifications_preserves_cms_alerts_when_content_service_down(
    monkeypatch: Any,
) -> None:
    """When content-kg-service fails (returns None), existing CMS notifications must stay open."""
    dedupe = f"cms:gap:backend:wp10_test_{uuid.uuid4().hex[:6]}"
    now = datetime.now(UTC)
    nid = uuid.uuid4()
    with SessionLocal() as db:
        db.add(
            BackOfficeNotificationModel(
                id=nid,
                dedupe_key=dedupe,
                category="cms_readiness",
                severity="warning",
                title="[backend] Test gap",
                message="Missing playbook",
                target_role="all",
                target_view="expert_domains",
                target_tab="playbook",
                domain_slug="backend",
                concept_slug="wp10_test",
                action_url="/backoffice/studio/domains/backend",
                created_at=now,
                updated_at=now,
            )
        )
        db.commit()

    monkeypatch.setattr(backoffice_notifications, "fetch_cms_readiness_gaps_internal", lambda _db: None)
    with SessionLocal() as db:
        try:
            backoffice_notifications.sync_and_list_backoffice_notifications(db, role="admin")
            persisted = db.get(BackOfficeNotificationModel, nid)
            assert persisted is not None
            assert persisted.resolved_at is None
        finally:
            db.execute(delete(BackOfficeNotificationModel).where(BackOfficeNotificationModel.id == nid))
            db.commit()


def test_pilot_study_and_cohort_analytics_raise_503_on_upstream_failure(
    monkeypatch: Any,
) -> None:
    """Upstream HTTP failure in isolated microservices must raise 503 rather than returning fake 0s."""
    monkeypatch.setattr(challenge_and_cohort, "assessment_service_url", lambda: "http://127.0.0.1:59999")
    monkeypatch.setattr(challenge_and_cohort, "fetch_cohort_analytics_data_internal", lambda _slugs: None)
    with SessionLocal() as db:
        with pytest.raises(HTTPException) as exc_info:
            challenge_and_cohort.get_expert_cohort_analytics(db, "backend")
        assert exc_info.value.status_code == 503

    class _SchemaIsolatedDb:
        def scalars(self, *_args: Any, **_kwargs: Any) -> Any:
            raise SQLAlchemyError("cross-schema table not visible")

        def rollback(self) -> None:
            return None

    monkeypatch.setenv("AUTH_SERVICE_URL", "http://127.0.0.1:59999")
    with pytest.raises(HTTPException) as exc_pilot:
        pilot_study._fetch_users_safe(_SchemaIsolatedDb())  # type: ignore[arg-type]
    assert exc_pilot.value.status_code == 503


def test_admin_patch_cohort_returns_warning_when_rl_sync_fails(monkeypatch: Any) -> None:
    """Cohort change must surface explicit warning when recommendation-ai-service sync fails."""
    from app.modules.auth.services import admin_users

    monkeypatch.setattr(admin_users, "sync_user_cohort_internal", lambda *_args, **_kwargs: None)
    with TestClient(app) as client:
        uname = f"syncwarn_{uuid.uuid4().hex[:8]}"
        reg = client.post(
            "/api/v1/auth/register",
            json={"username": uname, "display_name": "Sync Warn", "password": "StrongPass!2026"},
        )
        assert reg.status_code == 201
        uid = reg.json()["user"]["id"]
        client.cookies.clear()
        hdrs = _login_as(client, "admin", "admin")

        res = client.patch(
            f"/api/v2/admin/users/{uid}",
            headers=hdrs,
            json={"cohort_type": "pilot", "reason": "Test sync warning"},
        )
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["cohort_synced"] is False
        assert "recommendation-ai-service" in (data.get("cohort_sync_warning") or "")
        client.delete(f"/api/v2/admin/users/{uid}", headers=hdrs)


def test_retrain_recommended_reason_and_auto_clear_on_shadow_pass_and_activate() -> None:
    """Flagging sets reason + alert detail; passing Shadow Check or model activation auto-clears."""
    svc_hdrs = {"X-Service-Token": create_internal_service_token("content-kg-service")}
    with TestClient(app) as client:
        admin_hdrs = _login_as(client, "admin", "admin")
        # 1. Flag active model with domain & rates
        flag_res = client.post(
            "/api/v2/internal/retrain-recommended",
            headers=svc_hdrs,
            json={
                "retrain_recommended": True,
                "domain_slug": "backend",
                "graph_version": 2,
                "unmasked_validity_rate": 0.72,
                "completion_rate": 0.35,
            },
        )
        assert flag_res.status_code == 200
        assert flag_res.json()["flagged"] is True

        st_res = client.get("/api/v2/admin/online-rl/status", headers=admin_hdrs)
        assert st_res.status_code == 200
        active = st_res.json()["active_model"]
        assert active["retrain_recommended"] is True
        assert active["eval_metrics"]["retrain_reason"]["domain_slug"] == "backend"

        # Verify internal active-model pointer endpoint works
        ptr_res = client.get("/api/v2/internal/active-model", headers=svc_hdrs)
        assert ptr_res.status_code == 200
        assert ptr_res.json()["active"] is True
        assert ptr_res.json()["retrain_recommended"] is True

        # 2. Expert runs passing Shadow Check on backend -> auto-clears flag!
        client.cookies.clear()
        expert_hdrs = _login_as(client, "expert", "expert")
        sc_res = client.post(
            "/api/v2/expert/domains/backend/shadow-topology-check?episodes=20",
            headers=expert_hdrs,
        )
        assert sc_res.status_code == 200, sc_res.text
        sc_data = sc_res.json()
        assert sc_data["verdict"] == "PASSED_ZERO_SHOT"
        assert sc_data["evaluated_model_version"]

        client.cookies.clear()
        admin_hdrs = _login_as(client, "admin", "admin")
        st_after = client.get("/api/v2/admin/online-rl/status", headers=admin_hdrs).json()["active_model"]
        assert st_after["retrain_recommended"] is False
        assert "retrain_reason" not in st_after["eval_metrics"]

        with SessionLocal() as db:
            notif = db.scalars(
                select(BackOfficeNotificationModel).where(
                    BackOfficeNotificationModel.dedupe_key == "rl:retrain_recommended"
                )
            ).first()
            if notif is not None:
                assert notif.resolved_at is not None

        # 3. Verify activate_candidate_model also clears stale retrain_recommended
        with SessionLocal() as db:
            row = db.scalars(select(ModelRegistryModel).where(ModelRegistryModel.is_active.is_(True)).limit(1)).first()
            assert row is not None
            row.retrain_recommended = True
            db.commit()
            model_registry.activate_candidate_model(db, row.id, reason="Test clear on activate")
            db.refresh(row)
            assert row.retrain_recommended is False


def test_backoffice_notifications_unread_count_excludes_info_severity(
    monkeypatch: Any,
) -> None:
    """AC-V11.7-01: draft CMS gaps emit severity='info' and do not inflate unread_count badge."""
    info_id = uuid.uuid4()
    warn_id = uuid.uuid4()
    now = datetime.now(UTC)
    monkeypatch.setattr(
        backoffice_notifications,
        "fetch_cms_readiness_gaps_internal",
        lambda _db: [
            {
                "domain_slug": "backend",
                "concept_slug": "draft-c",
                "title": "Draft concept",
                "missing_items": ["Lab"],
                "lifecycle_status": "draft",
            }
        ],
    )
    with SessionLocal() as db:
        cands, ok = backoffice_notifications._build_live_alert_candidates(db)
        assert ok is True
        draft_cand = next(c for c in cands if c["dedupe_key"] == "cms:gap:backend:draft-c")
        assert draft_cand["severity"] == "info"

        db.add_all(
            [
                BackOfficeNotificationModel(
                    id=info_id,
                    dedupe_key=None,
                    category="cms_readiness",
                    severity="info",
                    title="[backend] Draft in progress",
                    message="Draft concept missing lab",
                    target_role="all",
                    target_view="expert_domains",
                    created_at=now,
                    updated_at=now,
                ),
                BackOfficeNotificationModel(
                    id=warn_id,
                    dedupe_key=None,
                    category="cms_readiness",
                    severity="warning",
                    title="[backend] Published gap",
                    message="Published concept missing rubric",
                    target_role="all",
                    target_view="expert_domains",
                    created_at=now,
                    updated_at=now,
                ),
            ]
        )
        db.commit()
        try:
            res = backoffice_notifications.sync_and_list_backoffice_notifications(
                db, role="expert"
            )
            ids = {n["id"] for n in res["notifications"]}
            assert str(info_id) in ids
            assert str(warn_id) in ids
            expected_actionable = sum(
                1
                for n in res["notifications"]
                if n["read_at"] is None and n["severity"] in ("critical", "warning")
            )
            assert res["unread_count"] == expected_actionable
        finally:
            db.execute(
                delete(BackOfficeNotificationModel).where(
                    BackOfficeNotificationModel.id.in_([info_id, warn_id])
                )
            )
            db.execute(
                delete(BackOfficeNotificationModel).where(
                    BackOfficeNotificationModel.dedupe_key == "cms:gap:backend:draft-c"
                )
            )
            db.commit()
