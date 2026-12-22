"""Behavioral tests for persistent per-domain placement skip (D-79 / AC-V11.6-04)."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db.models import AssessmentSessionModel
from app.db.session import SessionLocal
from app.main import app


def _register_learner(client: TestClient, prefix: str) -> tuple[str, dict[str, str]]:
    uname = f"v116_{prefix}_{uuid.uuid4().hex[:8]}"
    res = client.post(
        "/api/v1/auth/register",
        json={"username": uname, "display_name": f"V116 {prefix}", "password": "StrongPass!2026"},
    )
    assert res.status_code == 201
    data = res.json()
    return str(data["user"]["id"]), {"Authorization": f"Bearer {data['access_token']}"}


def test_skip_placement_persists_and_is_idempotent() -> None:
    """POST /api/v2/domains/{slug}/placement/skip marks domain resolved without DB migrations."""
    with TestClient(app) as client:
        unauth = client.post("/api/v2/domains/backend/placement/skip")
        assert unauth.status_code == 401

        uid, headers = _register_learner(client, "skip")

        bad = client.post("/api/v2/domains/nonexistent-domain/placement/skip", headers=headers)
        assert bad.status_code == 404

        first = client.post("/api/v2/domains/backend/placement/skip", headers=headers)
        assert first.status_code == 200
        assert first.json() == {
            "domain_slug": "backend",
            "status": "skipped",
            "placement_completed": True,
        }

        second = client.post("/api/v2/domains/backend/placement/skip", headers=headers)
        assert second.status_code == 200
        assert second.json()["placement_completed"] is True

        with SessionLocal() as db:
            rows = db.scalars(
                select(AssessmentSessionModel).where(
                    AssessmentSessionModel.user_id == uuid.UUID(uid),
                    AssessmentSessionModel.domain_slug == "backend",
                    AssessmentSessionModel.session_mode == "placement",
                    AssessmentSessionModel.status == "skipped",
                )
            ).all()
            assert len(rows) == 1

        domains_res = client.get("/api/v2/domains", headers=headers)
        assert domains_res.status_code == 200
        by_slug = {d["slug"]: d for d in domains_res.json()["domains"]}
        assert by_slug["backend"]["user_summary"]["placement_completed"] is True
        assert by_slug["frontend"]["user_summary"]["placement_completed"] is False

        # Cross-user isolation: another learner remains unplaced for backend
        _, other_headers = _register_learner(client, "other")
        other_domains = client.get("/api/v2/domains", headers=other_headers)
        assert other_domains.status_code == 200
        other_by_slug = {d["slug"]: d for d in other_domains.json()["domains"]}
        assert other_by_slug["backend"]["user_summary"]["placement_completed"] is False
