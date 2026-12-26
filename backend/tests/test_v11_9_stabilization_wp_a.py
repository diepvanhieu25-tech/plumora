"""TDD behavioral tests for Plumora v11.9 Stabilization WP-A (AC-V11.9-STAB-A01..A07)."""

from __future__ import annotations

import json
import uuid
from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.core.config import settings
from app.db.models import (
    CodeChallengeModel,
    DepthQuestionModel,
    DomainConceptMapModel,
    DomainModel,
    GradingRubricModel,
    LearnerDiscoveryProfileModel,
    SeGoalBlueprintModel,
    UserModel,
    UserNodeCompetencyModel,
)
from app.db.session import SessionLocal
from app.main import app
from app.modules.assessment.schemas_v2 import (
    CodeSandboxRunRequest,
    CodeSandboxSubmitRequest,
)
from app.modules.assessment.services.code_sandbox import submit_code_sandbox
from app.modules.assessment.services.code_sandbox_run import run_code_sandbox_readonly
from app.modules.assessment.services.onboarding_discovery import (
    SE_CLUSTERS,
    DiscoveryAnswerIn,
    DiscoverySubmitRequest,
    start_discovery_diagnostic,
    submit_discovery_diagnostic,
)
from app.modules.content.expert_schemas import (
    ExpertCreateQuestionRequest,
    ExpertGoalBlueprintRequest,
    ExpertGraphEdgeIn,
    ExpertGraphNodeIn,
    ExpertRubricCriterionIn,
    ExpertRubricIn,
    ExpertUpdateGraphRequest,
)
from app.modules.content.services.domain_graph import update_expert_domain_graph
from app.modules.content.services.goal_blueprints import create_expert_goal_blueprint
from app.modules.content.services.question_studio import (
    delete_expert_question,
    update_expert_question,
)
from app.modules.content.services.readiness_gate import (
    get_domain_readiness,
    publish_expert_concept,
)
from app.shared.contracts.adapters import CachedHttpContentCatalogAdapter, SqlContentCatalogAdapter
from app.shared.contracts.se_adaptive_catalog import build_se_adaptive_topology_from_sql
from app.shared.events.internal_client import bump_kg_cache_epoch, invalidate_bundle_cache
from services.api_gateway import _match_rate_limit_rule


def _create_temp_user(db: Any, *, email_verified: bool = True) -> UserModel:
    uid = uuid.uuid4()
    u = UserModel(
        id=uid,
        username=f"stab_wpa_{uid.hex[:8]}",
        display_name="Stab Test User",
        password_hash="hashed",
        email=f"stab_wpa_{uid.hex[:8]}@example.test",
        email_verified=email_verified,
        auth_provider="local",
        role="learner",
        cohort_type="standard",
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


def test_a01_prod_requires_email_and_gateway_limits_resend() -> None:
    """AC-V11.9-STAB-A01: Production blocks username-only signup; Gateway rate-limits resend-verification."""
    rule = _match_rate_limit_rule("/api/v1/auth/resend-verification")
    assert rule is not None and rule[0] == "auth"

    client = TestClient(app)
    with patch.object(settings, "app_env", "production"), patch.object(
        settings, "allow_local_register", True
    ), patch.object(settings, "require_pilot_invite_code", False):
        resp = client.post(
            "/api/v1/auth/register",
            json={
                "username": f"noemail_{uuid.uuid4().hex[:8]}",
                "display_name": "No Email User",
                "password": "StrongPassword!123",
            },
        )
    assert resp.status_code == 422
    assert resp.json()["error_code"] == "EMAIL_REQUIRED_IN_PRODUCTION"


def test_a02_sandbox_enforces_challenge_language_and_hides_hidden_only_tests() -> None:
    """AC-V11.9-STAB-A02: Mismatched language -> 422; /run never executes hidden tests."""
    with SessionLocal() as db:
        u = _create_temp_user(db)
        dom = f"stab-sbx-{uuid.uuid4().hex[:6]}"
        slug = f"{dom}-node"
        ch_id = uuid.uuid4()
        try:
            db.add(DomainModel(slug=dom, title="Sandbox Test", description="", is_published=True, lifecycle_status="published"))
            db.flush()
            db.add(
                DomainConceptMapModel(
                    domain_slug=dom, concept_slug=slug, node_idx=0, title="Node", tier=1,
                    is_shared=False, sdlc_cluster="backend", lifecycle_status="published",
                    prerequisites_json=[], lesson_markdown="## 1. A\n" + "word " * 70,
                )
            )
            db.add(
                CodeChallengeModel(
                    id=ch_id, concept_slug=slug, title="Hidden Only Lab", language="python",
                    lab_type="code_fix", lab_config_json={}, prompt="Fix",
                    buggy_starter_code="def solve(): return 1",
                    solution_code="def solve(): return 1",
                    test_cases_json=[{"name": "h1", "call": "solve()", "expected": 1, "is_hidden": True}],
                    timeout_ms=2000, memory_limit_mb=128, is_active=True, version=1, display_order=0,
                )
            )
            db.add(
                UserNodeCompetencyModel(
                    user_id=u.id, concept_slug=slug, depth_level_norm=0.75,
                    peak_depth_level_norm=0.75, highest_verified_tier=5,
                )
            )
            db.commit()

            with pytest.raises(HTTPException) as exc_run:
                run_code_sandbox_readonly(
                    db, u, slug,
                    CodeSandboxRunRequest(challenge_id=ch_id, language="sql", source_code="SELECT 1;"),
                    domain_slug=dom,
                )
            assert exc_run.value.status_code == 422
            assert isinstance(exc_run.value.detail, dict)
            assert exc_run.value.detail["error_code"] == "LANGUAGE_MISMATCH"

            with pytest.raises(HTTPException) as exc_sub:
                submit_code_sandbox(
                    db, u, slug,
                    CodeSandboxSubmitRequest(
                        submission_id=uuid.uuid4(), challenge_id=ch_id,
                        language="sql", source_code="SELECT 1;",
                    ),
                    domain_slug=dom,
                )
            assert exc_sub.value.status_code == 422
            assert isinstance(exc_sub.value.detail, dict)
            assert exc_sub.value.detail["error_code"] == "LANGUAGE_MISMATCH"

            run_ok = run_code_sandbox_readonly(
                db, u, slug,
                CodeSandboxRunRequest(challenge_id=ch_id, language="python", source_code="def solve(): return 1"),
                domain_slug=dom,
            )
            assert run_ok.total_tests == 0
            assert run_ok.test_results == []
            assert run_ok.all_public_passed is False
        finally:
            db.rollback()
            db.execute(delete(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == u.id))
            db.execute(delete(CodeChallengeModel).where(CodeChallengeModel.id == ch_id))
            db.execute(delete(DomainConceptMapModel).where(DomainConceptMapModel.domain_slug == dom))
            db.execute(delete(DomainModel).where(DomainModel.slug == dom))
            db.execute(delete(UserModel).where(UserModel.id == u.id))
            db.commit()


def test_a03_kg_cache_invalidation_clears_se_adaptive_and_checks_epoch() -> None:
    """AC-V11.9-STAB-A03: bump_kg_cache_epoch always clears se_adaptive & adapter rejects stale epoch."""
    fake_redis = MagicMock()
    fake_redis.get.return_value = json.dumps({
        "_kg_epoch": 1,
        "domain": {"slug": "se_adaptive", "title": "SE", "description": "", "graph_version": 1, "content_version": 1},
        "nodes": [],
        "questions": [],
    })
    with patch("app.shared.events.internal_client.get_redis_client", return_value=fake_redis):
        bump_kg_cache_epoch(["backend"])
    deleted_keys = {call.args[0] for call in fake_redis.delete.call_args_list if call.args}
    assert "plumora:kg:backend" in deleted_keys
    assert "plumora:kg:se_adaptive" in deleted_keys

    # invalidate_bundle_cache clears domain:se_adaptive too
    from app.shared.events import internal_client as ic
    ic._BUNDLE_CACHE["domain:backend"] = (9e12, 1, {})
    ic._BUNDLE_CACHE["domain:se_adaptive"] = (9e12, 1, {})
    invalidate_bundle_cache("backend")
    assert "domain:backend" not in ic._BUNDLE_CACHE
    assert "domain:se_adaptive" not in ic._BUNDLE_CACHE

    # CachedHttpContentCatalogAdapter bypasses stale _kg_epoch and stores current epoch
    fresh_bundle = {
        "domain": {"slug": "backend", "title": "Backend", "description": "", "graph_version": 2, "content_version": 3},
        "nodes": [],
        "questions": [],
    }
    adapter = CachedHttpContentCatalogAdapter(redis_url="redis://unused:6379/0")
    with patch("app.shared.contracts.adapters.get_redis_client", return_value=fake_redis), \
         patch("app.shared.events.internal_client._get_current_kg_epoch", return_value=2), \
         patch("app.shared.contracts.adapters.fetch_domain_bundle_internal", return_value=fresh_bundle) as fetch_mock:
        dto = adapter.get_domain_topology("backend")
    assert dto is not None and dto.graph_version == 2
    fetch_mock.assert_called_once_with("backend")
    saved_payload = json.loads(fake_redis.set.call_args.args[1])
    assert saved_payload["_kg_epoch"] == 2


def test_a04_a05_a06_cms_guards_and_internal_bundle_parity() -> None:
    """AC-V11.9-STAB-A04..A06: published->draft edge blocked, Blueprint validates published scope, Domain Draft publish blocked."""
    dom = f"stab-cms-{uuid.uuid4().hex[:6]}"
    pub_slug = f"{dom}-pub"
    drf_slug = f"{dom}-drf"
    bp_slug = f"bp-{dom}"
    q_mcq_id = uuid.uuid4()
    q_open_id = uuid.uuid4()
    expert_id = uuid.uuid4()
    with SessionLocal() as db:
        try:
            db.add(DomainModel(slug=dom, title="Draft Domain", description="", is_published=False, lifecycle_status="draft"))
            db.flush()
            db.add(DomainConceptMapModel(
                domain_slug=dom, concept_slug=drf_slug, node_idx=0, title="Draft Node", tier=1,
                is_shared=False, sdlc_cluster="backend", lifecycle_status="draft",
                prerequisites_json=[],
                lesson_markdown="## 1. A\n" + "w " * 80 + "\n## 2. B\nbody\n## 3. C\nbody",
                diagram_dsl_json={
                    "nodes": [{"id": "a", "label": "A", "role": "client"}, {"id": "b", "label": "B", "role": "service"}],
                    "edges": [{"from": "a", "to": "b", "label": "x"}],
                    "steps": [{"step": 1, "active_nodes": ["a", "b"], "caption": "s"}],
                },
            ))
            db.add(DomainConceptMapModel(
                domain_slug=dom, concept_slug=pub_slug, node_idx=1, title="Pub Node", tier=2,
                is_shared=False, sdlc_cluster="backend", lifecycle_status="published",
                prerequisites_json=[],
                lesson_markdown="## 1. A\n" + "w " * 80 + "\n## 2. B\nbody\n## 3. C\nbody",
                diagram_dsl_json={
                    "nodes": [{"id": "a", "label": "A", "role": "client"}, {"id": "b", "label": "B", "role": "service"}],
                    "edges": [{"from": "a", "to": "b", "label": "x"}],
                    "steps": [{"step": 1, "active_nodes": ["a", "b"], "caption": "s"}],
                },
            ))
            for t in (1, 2, 3, 4, 5):
                qid = q_mcq_id if t == 1 else (q_open_id if t == 3 else uuid.uuid4())
                is_mcq = t <= 2
                db.add(DepthQuestionModel(
                    id=qid, concept_slug=drf_slug, depth_tier=t,
                    task_type="mcq" if is_mcq else "troubleshooting",
                    prompt=f"Prompt tier {t}?",
                    options_json={"A": "1", "B": "2"} if is_mcq else None,
                    correct_option_key="A" if is_mcq else None,
                    is_placement_eligible=False,  # Intentionally missing placement eligibility for A06 readiness check
                    is_active=True, version=1, display_order=0,
                ))
                db.flush()
                if not is_mcq:
                    db.add(GradingRubricModel(
                        id=uuid.uuid4(), question_id=qid,
                        criteria_json=[{"name": "C1", "weight": 1.0, "required_keywords": ["kw"]}],
                        reference_explanation="Ref",
                    ))
            db.add(CodeChallengeModel(
                id=uuid.uuid4(), concept_slug=drf_slug, title="Lab", language="python",
                lab_type="code_fix", lab_config_json={}, prompt="Fix",
                buggy_starter_code="def f(): return 1",
                solution_code="def f(): return 1",
                test_cases_json=[{"name": "t1", "call": "f()", "expected": 1, "is_hidden": False}],
                timeout_ms=2000, memory_limit_mb=128, is_active=True, version=1, display_order=0,
            ))
            db.commit()

            # A06: SqlContentCatalogAdapter hides draft domain and published nodes inside draft domain
            assert SqlContentCatalogAdapter(db).get_domain_topology(dom) is None
            assert SqlContentCatalogAdapter(db).get_concept_bundle(pub_slug) is None

            # A06: Readiness requires placement-eligible MCQ
            readiness = get_domain_readiness(db, dom)
            row_drf = next(r for r in readiness["matrix"] if r["concept_slug"] == drf_slug)
            assert row_drf["is_ready"] is False
            assert any("định vị" in m.lower() for m in row_drf["missing"])

            # A06: publish_expert_concept returns 422 CONCEPT_NOT_READY when placement MCQ missing
            with pytest.raises(HTTPException) as exc_pub:
                publish_expert_concept(db, dom, drf_slug, expert_id)
            assert exc_pub.value.status_code == 422
            assert isinstance(exc_pub.value.detail, dict)
            assert exc_pub.value.detail["error_code"] == "CONCEPT_NOT_READY"

            # A04: published -> draft edge blocked
            with pytest.raises(HTTPException) as exc_edge:
                update_expert_domain_graph(
                    db, dom, expert_id,
                    ExpertUpdateGraphRequest(
                        nodes=[
                            ExpertGraphNodeIn(slug=drf_slug, title="Draft Node", tier=1),
                            ExpertGraphNodeIn(slug=pub_slug, title="Pub Node", tier=2),
                        ],
                        edges=[ExpertGraphEdgeIn(concept_slug=pub_slug, prereq_slug=drf_slug)],
                    ),
                )
            assert exc_edge.value.status_code == 422
            assert isinstance(exc_edge.value.detail, dict)
            assert exc_edge.value.detail["error_code"] == "PUBLISHED_DEPENDS_ON_DRAFT"

            # A05: Published blueprint cannot target draft domain / draft nodes
            with pytest.raises(HTTPException) as exc_bp:
                create_expert_goal_blueprint(
                    db,
                    ExpertGoalBlueprintRequest(
                        slug=bp_slug, title="Bad BP", description="", target_role="BE",
                        primary_domain_slug=dom, path_mode="focused_domain",
                        goal_nodes=[drf_slug], default_weekly_minutes=180, is_published=True,
                    ),
                )
            assert exc_bp.value.status_code == 422
            assert isinstance(exc_bp.value.detail, dict)
            assert exc_bp.value.detail["error_code"] in (
                "UNPUBLISHED_PRIMARY_DOMAIN", "INVALID_PUBLISHED_GOAL_NODES"
            )

            # A06: update_expert_question blocks stripping rubric on published concept
            q_pub_open = uuid.uuid4()
            db.add(DepthQuestionModel(
                id=q_pub_open, concept_slug=pub_slug, depth_tier=3, task_type="troubleshooting",
                prompt="Published open question?", is_placement_eligible=False,
                is_active=True, version=1, display_order=0,
            ))
            db.flush()
            db.add(GradingRubricModel(
                id=uuid.uuid4(), question_id=q_pub_open,
                criteria_json=[{"name": "C1", "weight": 1.0, "required_keywords": ["kw"]}],
                reference_explanation="Ref",
            ))
            db.commit()
            with pytest.raises(HTTPException) as exc_q:
                update_expert_question(
                    db, q_pub_open,
                    ExpertCreateQuestionRequest(
                        depth_tier=3, task_type="mcq", prompt="Converted last open question to MCQ?",
                        options={"A": "1", "B": "2"}, correct_option_key="A",
                        rubric=None, is_active=True,
                    ),
                )
            assert exc_q.value.status_code == 409
            assert isinstance(exc_q.value.detail, dict)
            assert exc_q.value.detail["error_code"] == "PUBLISHED_QUESTION_INVARIANT_VIOLATION"

            # Delete last placement MCQ on published concept even when a tier-1 open question exists
            q_pub_mcq = uuid.uuid4()
            q_pub_t1_open = uuid.uuid4()
            db.add(DepthQuestionModel(
                id=q_pub_mcq, concept_slug=pub_slug, depth_tier=1, task_type="mcq",
                prompt="Placement MCQ?", options_json={"A": "1", "B": "2"},
                correct_option_key="A", is_placement_eligible=True,
                is_active=True, version=1, display_order=0,
            ))
            db.add(DepthQuestionModel(
                id=q_pub_t1_open, concept_slug=pub_slug, depth_tier=1, task_type="troubleshooting",
                prompt="Tier 1 open?", is_placement_eligible=False,
                is_active=True, version=1, display_order=1,
            ))
            db.commit()
            with pytest.raises(HTTPException) as exc_del_mcq:
                delete_expert_question(db, q_pub_mcq)
            assert exc_del_mcq.value.status_code == 409
            assert isinstance(exc_del_mcq.value.detail, dict)
            assert exc_del_mcq.value.detail["error_code"] == "PUBLISHED_QUESTION_INVARIANT_VIOLATION"

            # Verify se_adaptive published blueprint also rejects draft primary domain
            with pytest.raises(HTTPException) as exc_se_bp:
                create_expert_goal_blueprint(
                    db,
                    ExpertGoalBlueprintRequest(
                        slug=f"se-{bp_slug}", title="Bad SE BP", description="", target_role="SE",
                        primary_domain_slug=dom, path_mode="se_adaptive",
                        goal_nodes=["net-internet"], default_weekly_minutes=180, is_published=True,
                    ),
                )
            assert exc_se_bp.value.status_code == 422
            assert isinstance(exc_se_bp.value.detail, dict)
            assert exc_se_bp.value.detail["error_code"] == "UNPUBLISHED_PRIMARY_DOMAIN"

            # Verify valid Rubric payload passes mypy/import check
            _ = ExpertRubricIn(criteria=[ExpertRubricCriterionIn(name="x", weight=1.0, required_keywords=["k"])], reference_explanation="ref")

            # A06: build_se_adaptive_topology_from_sql excludes unpublished domains
            se_topo = build_se_adaptive_topology_from_sql(db)
            assert se_topo is not None
            assert all(n.concept_slug != drf_slug for n in se_topo.nodes)
        finally:
            db.rollback()
            db.execute(delete(SeGoalBlueprintModel).where(SeGoalBlueprintModel.slug == bp_slug))
            db.execute(delete(CodeChallengeModel).where(CodeChallengeModel.concept_slug.in_([drf_slug, pub_slug])))
            db.execute(delete(DepthQuestionModel).where(DepthQuestionModel.concept_slug.in_([drf_slug, pub_slug])))
            db.execute(delete(DomainConceptMapModel).where(DomainConceptMapModel.domain_slug == dom))
            db.execute(delete(DomainModel).where(DomainModel.slug == dom))
            db.commit()


def test_a07_discovery_5_clusters_all_score_1_on_5_of_5() -> None:
    """AC-V11.9-STAB-A07: Answering all 5 discovery diagnostic MCQs correctly gives 1.0 across all 5 clusters."""
    with SessionLocal() as db:
        u = _create_temp_user(db)
        try:
            diag = start_discovery_diagnostic(db)
            questions = diag["questions"]
            assert len(questions) == 5
            assert {q["cluster_slug"] for q in questions} == set(SE_CLUSTERS)

            # Look up server-authoritative correct answer keys
            answers: list[DiscoveryAnswerIn] = []
            for q in questions:
                q_row = db.get(DepthQuestionModel, uuid.UUID(str(q["question_id"])))
                assert q_row is not None and q_row.correct_option_key is not None
                answers.append(
                    DiscoveryAnswerIn(
                        question_id=uuid.UUID(str(q["question_id"])),
                        cluster_slug=str(q["cluster_slug"]),
                        concept_slug=str(q["concept_slug"]),
                        selected_option=str(q_row.correct_option_key),
                    )
                )

            result = submit_discovery_diagnostic(
                db, u,
                DiscoverySubmitRequest(
                    interest_tracks=["backend"],
                    experience_level="fresher",
                    weekly_minutes=240,
                    answers=answers,
                ),
            )
            cluster_scores = result["cluster_scores"]
            for cluster in SE_CLUSTERS:
                assert cluster_scores[cluster] == 1.0, f"Cluster {cluster} scored {cluster_scores[cluster]}, expected 1.0"
        finally:
            db.rollback()
            db.execute(delete(LearnerDiscoveryProfileModel).where(LearnerDiscoveryProfileModel.user_id == u.id))
            db.execute(delete(UserModel).where(UserModel.id == u.id))
            db.commit()
