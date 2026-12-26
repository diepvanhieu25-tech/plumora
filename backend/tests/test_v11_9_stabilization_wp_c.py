"""TDD behavioral tests for Plumora v11.9 Stabilization WP-C Backend (AC-V11.9-STAB-C01..C06)."""

from __future__ import annotations

import uuid
from unittest.mock import patch

import numpy as np
from fastapi.testclient import TestClient
from plumora_rl.domain import GraphObservation
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db.models import (
    AssessmentSessionModel,
    UserModel,
    UserNodeCompetencyModel,
)
from app.db.session import SessionLocal
from app.main import app
from app.modules.assessment.schemas_v2 import PlaybookCompleteRequest
from app.modules.assessment.services.code_sandbox import complete_concept_playbook
from app.modules.assessment.services.placement import start_placement_session
from app.modules.auth.security import create_access_token
from app.modules.recommendation.models import RecommendationLogModel
from app.modules.recommendation.services.se_adaptive_helper import build_fallback_recommendation
from app.shared.contracts.adapters import SqlContentCatalogAdapter


def _mk_user(db: Session, *, email_verified: bool = True) -> UserModel:
    uid = uuid.uuid4()
    u = UserModel(
        id=uid,
        username=f"stab_wpc_{uid.hex[:8]}",
        display_name="WP-C Tester",
        password_hash="$argon2id$v=19$m=65536,t=3,p=4$c2FsdHNhbHRzYWx0$dummy",
        email=f"stab_wpc_{uid.hex[:8]}@example.test",
        email_verified=email_verified,
        auth_provider="local",
        role="learner",
        cohort_type="standard",
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


def _cleanup_user(db: Session, uid: uuid.UUID) -> None:
    db.execute(delete(RecommendationLogModel).where(RecommendationLogModel.user_id == uid))
    db.execute(delete(AssessmentSessionModel).where(AssessmentSessionModel.user_id == uid))
    db.execute(delete(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == uid))
    db.execute(delete(UserModel).where(UserModel.id == uid))
    db.commit()


def test_c01_placement_resumes_active_session_and_ignores_core_spine_for_focused_domain() -> None:
    """F5 resumes active placement instead of 409; Core Spine progress does not block focused domain placement."""
    with SessionLocal() as db:
        u = _mk_user(db)
        try:
            # Progress ONLY on shared Core Spine slug 'net-internet' inherited from prior se_adaptive placement
            db.add(
                AssessmentSessionModel(
                    user_id=u.id,
                    domain_slug="se_adaptive",
                    concept_slug=None,
                    session_mode="placement",
                    status="completed",
                    current_depth_tier=1,
                    steps_completed=1,
                    state_json={},
                )
            )
            db.add(
                UserNodeCompetencyModel(
                    user_id=u.id,
                    concept_slug="net-internet",
                    depth_level_norm=0.50,
                    peak_depth_level_norm=0.50,
                    depth_label="Applied",
                    confidence=0.70,
                    stability_s=3.0,
                    placement_cleared=True,
                )
            )
            db.commit()

            # Focused domain 'backend' has non-spine nodes untouched -> MUST start placement cleanly
            first = start_placement_session(db, u, "backend")
            assert first.current_question is not None

            # Calling start again while session is active MUST resume the same session_id & question_id
            resumed = start_placement_session(db, u, "backend")
            assert resumed.session_id == first.session_id
            assert resumed.current_question is not None
            assert resumed.current_question.question_id == first.current_question.question_id
            assert resumed.resumed is True
        finally:
            _cleanup_user(db, u.id)


def test_c02_recommendation_preview_writes_zero_logs() -> None:
    """POST /api/v2/recommendations with preview=true (body or query) creates 0 RecommendationLog rows."""
    client = TestClient(app)
    with SessionLocal() as db:
        u = _mk_user(db)
        try:
            token = create_access_token(u.id, u.username, role="learner")
            headers = {"Authorization": f"Bearer {token}"}
            before_cnt = len(
                db.scalars(
                    select(RecommendationLogModel.id).where(RecommendationLogModel.user_id == u.id)
                ).all()
            )
            r_body = client.post(
                "/api/v2/recommendations",
                json={"domain_slug": "backend", "preview": True},
                headers=headers,
            )
            assert r_body.status_code == 200
            r_qs = client.post(
                "/api/v2/recommendations?preview=true",
                json={"domain_slug": "backend"},
                headers=headers,
            )
            assert r_qs.status_code == 200
            after_cnt = len(
                db.scalars(
                    select(RecommendationLogModel.id).where(RecommendationLogModel.user_id == u.id)
                ).all()
            )
            assert after_cnt == before_cnt
        finally:
            _cleanup_user(db, u.id)


def test_c03_mastered_playbook_quick_check_returns_honest_score() -> None:
    """Self-review on already_mastered concept with 0/N returns passed=False, correct=0, correct_keys."""
    with SessionLocal() as db:
        u = _mk_user(db)
        try:
            catalog = SqlContentCatalogAdapter(db)
            bundle = catalog.get_concept_bundle("net-internet")
            assert bundle is not None
            micro_checks = (bundle.node.diagram_dsl_json or {}).get("micro_checks") or []
            assert len(micro_checks) >= 1

            db.add(
                UserNodeCompetencyModel(
                    user_id=u.id,
                    concept_slug="net-internet",
                    depth_level_norm=1.0,
                    peak_depth_level_norm=1.0,
                    depth_label="Mastery",
                    confidence=0.95,
                    stability_s=10.0,
                    highest_verified_tier=5,
                )
            )
            db.commit()

            wrong_answers = []
            for mc in micro_checks:
                expected = str(mc.get("correct_key") or mc.get("correct_option") or "A").upper()
                wrong_key = "B" if expected != "B" else "A"
                wrong_answers.append({"question_id": str(mc["id"]), "selected_option": wrong_key})

            resp = complete_concept_playbook(
                db,
                u,
                "backend",
                "net-internet",
                PlaybookCompleteRequest(
                    submission_id=uuid.uuid4(),
                    quick_check_answers=wrong_answers,
                    enforce_quick_check=True,
                ),
            )
            assert resp.playbook_completed is True
            assert resp.quick_check_passed is False
            assert resp.quick_check_correct == 0
            assert resp.quick_check_total == len(micro_checks)
            assert len(resp.quick_check_correct_keys) == len(micro_checks)
            comp = db.get(UserNodeCompetencyModel, (u.id, "net-internet"))
            assert comp is not None
            assert comp.playbook_completed_at is None
        finally:
            _cleanup_user(db, u.id)


def test_c04_fallback_recommendation_preserves_se_metadata() -> None:
    """build_fallback_recommendation attaches se_phase, recommended_cluster, se_phase1_transition_pending."""
    with SessionLocal() as db:
        topo = SqlContentCatalogAdapter(db).get_domain_topology("backend")
        assert topo is not None
        nodes = list(topo.nodes)
        n = len(nodes)
        feats = np.zeros((n, 14), dtype=np.float32)
        feats[0, 1] = 1.0  # IS_ELIGIBLE
        obs = GraphObservation(
            node_features=feats,
            adj_in=np.eye(n, dtype=np.float32),
            adj_out=np.eye(n, dtype=np.float32),
            node_order=tuple(nd.concept_slug for nd in nodes),
            has_code_challenge=np.array([nd.has_code_challenge for nd in nodes], dtype=bool),
        )
        resp = build_fallback_recommendation(
            domain_slug="se_adaptive",
            ordered_nodes=nodes,
            obs=obs,
            comp_map={},
            state_source="sql",
            snapshot=[],
            se_phase="specialization",
            recommended_cluster="backend",
            se_phase1_transition_pending=True,
        )
        assert resp.se_phase == "specialization"
        assert resp.recommended_cluster == "backend"
        assert resp.se_phase1_transition_pending is True


def test_c05_auth_delivery_provider_on_unverified_login_and_resend() -> None:
    """403 EMAIL_NOT_VERIFIED and 200 resend-verification expose delivery_provider."""
    client = TestClient(app)
    with SessionLocal() as db:
        u = _mk_user(db, email_verified=False)
        try:
            with (
                patch("app.modules.auth.router.settings.smtp_host", ""),
                patch("app.modules.auth.router.verify_password", return_value=True),
            ):
                r_login = client.post(
                    "/api/v1/auth/login",
                    json={"username": u.email, "password": "Password123!", "portal": "learner"},
                )
            assert r_login.status_code == 403
            body_login = r_login.json()
            assert body_login["error_code"] == "EMAIL_NOT_VERIFIED"
            assert body_login["details"]["delivery_provider"] == "console_fallback"

            with (
                patch("app.modules.auth.router.settings.smtp_host", "smtp.example.test"),
                patch("app.modules.auth.router.check_and_mark_resend_cooldown", return_value=(True, 0)),
                patch(
                    "app.modules.auth.router.issue_and_send_verification",
                    return_value={
                        "delivered": True,
                        "provider": "smtp",
                        "email_masked": "s***@example.test",
                        "resend_cooldown_s": 60,
                    },
                ),
            ):
                r_resend = client.post(
                    "/api/v1/auth/resend-verification",
                    json={"email": u.email},
                )
                r_missing = client.post(
                    "/api/v1/auth/resend-verification",
                    json={"email": "nonexistent_uniform_check@example.test"},
                )
            assert r_resend.status_code == 200
            assert r_missing.status_code == 200
            assert r_resend.json()["delivery_provider"] == "smtp"
            assert r_resend.json() == r_missing.json()
            assert "email_masked" not in r_resend.json()
        finally:
            _cleanup_user(db, u.id)
