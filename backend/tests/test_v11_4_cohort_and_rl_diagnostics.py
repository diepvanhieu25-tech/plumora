"""WP-09 Tests: Default standard cohort, pilot invite code, qa_internal exclusion & RL telemetry fix."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.db.models import RecommendationLogModel, RlExperienceBufferModel, UserModel
from app.db.session import SessionLocal
from app.main import app
from app.modules.auth.service import DEMO_PASSWORD
from app.modules.recommendation.repository import RecommendationRepository
from app.modules.recommendation.services.online_rl_inspect import get_online_rl_buffer_summary
from app.modules.recommendation.services.rl_diagnostics import get_admin_rl_analytics_v5


def _login_admin(client: TestClient) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "admin", "password": DEMO_PASSWORD, "portal": "admin"},
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_default_cohort_standard_pilot_invite_and_qa_internal_isolation(
    monkeypatch: Any,
) -> None:
    """AC-V11.4-09: Signups default to standard, invite code enrolls pilot, qa_internal excluded."""
    from app.core import config as app_config

    monkeypatch.setattr(app_config.settings, "default_learner_cohort", "standard")
    monkeypatch.setattr(app_config.settings, "pilot_invite_code", "PLUMORA-PILOT-2026")

    with TestClient(app) as client:
        std_name = f"qa_std_{uuid.uuid4().hex[:8]}"
        std_res = client.post(
            "/api/v1/auth/register",
            json={"username": std_name, "display_name": "Standard Learner", "password": "StrongPass!2026"},
        )
        assert std_res.status_code == 201, std_res.text
        std_id = uuid.UUID(str(std_res.json()["user"]["id"]))

        pilot_name = f"pilot_inv_{uuid.uuid4().hex[:8]}"
        pilot_res = client.post(
            "/api/v1/auth/register",
            json={
                "username": pilot_name,
                "display_name": "Invited Pilot",
                "password": "StrongPass!2026",
                "pilot_code": "PLUMORA-PILOT-2026",
            },
        )
        assert pilot_res.status_code == 201, pilot_res.text
        pilot_id = uuid.UUID(str(pilot_res.json()["user"]["id"]))

        client.cookies.clear()
        admin_hdrs = _login_admin(client)

        with SessionLocal() as db:
            u_std = db.get(UserModel, std_id)
            u_pilot = db.get(UserModel, pilot_id)
            assert u_std is not None and u_std.cohort_type == "standard"
            assert u_pilot is not None and u_pilot.cohort_type == "pilot"

        # Promote standard user to qa_internal & add buffer row
        patch_res = client.patch(
            f"/api/v2/admin/users/{std_id}",
            headers=admin_hdrs,
            json={"cohort_type": "qa_internal", "reason": "Tag internal QA account"},
        )
        assert patch_res.status_code == 200, patch_res.text
        assert patch_res.json()["user"]["cohort_type"] == "qa_internal"

        with SessionLocal() as db:
            buf_before = RecommendationRepository(db).count_experience_buffer()
            db.add(
                RlExperienceBufferModel(
                    event_id=uuid.uuid4(),
                    user_id=std_id,
                    domain_slug="backend",
                    concept_slug="net-internet",
                    action_mode="Learn_New",
                    reward=0.4,
                    cohort_type="qa_internal",
                    obs_before_json={},
                    obs_after_json={},
                )
            )
            db.commit()
            assert RecommendationRepository(db).count_experience_buffer() == buf_before
            summary_buf = get_online_rl_buffer_summary(db)
            assert summary_buf["non_demo_samples"] == buf_before

        # Pilot summary & CSV export include pilot user and exclude qa_internal user
        pil_sum = client.get("/api/v2/admin/pilot/summary", headers=admin_hdrs)
        assert pil_sum.status_code == 200
        body = pil_sum.json()
        assert body["qa_internal_users_excluded"] >= 1
        case_usernames = {c["username"] for c in body["case_studies"]}
        assert pilot_name in case_usernames
        assert std_name not in case_usernames

        csv_res = client.get("/api/v2/admin/pilot/export?format=csv", headers=admin_hdrs)
        assert csv_res.status_code == 200
        assert pilot_name in csv_res.text
        assert std_name not in csv_res.text

        # Cleanup created users/rows cleanly
        client.delete(f"/api/v2/admin/users/{std_id}", headers=admin_hdrs)
        client.delete(f"/api/v2/admin/users/{pilot_id}", headers=admin_hdrs)


def test_rl_diagnostics_counts_redis_cache_and_gnn_ppo_masked_accurately() -> None:
    """AC-V11.4-09: redis_cache and gnn_ppo_masked/completed are counted accurately."""
    scoped_uid = uuid.uuid4()
    log_ids = [uuid.uuid4(), uuid.uuid4(), uuid.uuid4()]
    with SessionLocal() as db:
        try:
            db.add_all(
                [
                    RecommendationLogModel(
                        id=log_ids[0],
                        user_id=scoped_uid,
                        domain_slug="backend",
                        recommended_concept_slug="net-internet",
                        recommended_mode="Learn_New",
                        policy_source="gnn_ppo_masked",
                        state_source="redis_cache",
                        guardrail_applied=False,
                        unmasked_valid=True,
                        predicted_value_v=0.6,
                        behavior_prob=0.85,
                        outcome_status="pending",
                        graph_version=1,
                        checkpoint_sha256="a" * 64,
                    ),
                    RecommendationLogModel(
                        id=log_ids[1],
                        user_id=scoped_uid,
                        domain_slug="backend",
                        recommended_concept_slug="http-protocol",
                        recommended_mode="Deep_Probe",
                        policy_source="completed",
                        state_source="redis_cache",
                        guardrail_applied=False,
                        unmasked_valid=True,
                        predicted_value_v=1.0,
                        behavior_prob=1.0,
                        outcome_status="pending",
                        graph_version=1,
                        checkpoint_sha256="a" * 64,
                    ),
                    RecommendationLogModel(
                        id=log_ids[2],
                        user_id=scoped_uid,
                        domain_slug="backend",
                        recommended_concept_slug="sql-joins",
                        recommended_mode="Learn_New",
                        policy_source="fallback_rule",
                        state_source="postgres_fallback",
                        guardrail_applied=True,
                        unmasked_valid=False,
                        predicted_value_v=0.4,
                        behavior_prob=0.5,
                        outcome_status="pending",
                        graph_version=1,
                        checkpoint_sha256="a" * 64,
                    ),
                ]
            )
            db.commit()

            analytics = get_admin_rl_analytics_v5(db, user_id=scoped_uid)
            assert analytics["total_decisions"] == 3
            assert analytics["redis_cache_hit_rate"] == round(2 / 3, 4)
            assert analytics["fallback_rate"] == round(1 / 3, 4)
        finally:
            db.execute(delete(RecommendationLogModel).where(RecommendationLogModel.id.in_(log_ids)))
            db.commit()
