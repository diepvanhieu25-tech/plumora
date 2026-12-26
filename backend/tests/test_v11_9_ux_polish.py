"""TDD behavioral tests for Plumora v11.9 UAT UX Polish (AC-V11.9-UX-POLISH-01, -04)."""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.db.models import UserLearningPathModel, UserModel, UserNodeCompetencyModel
from app.db.session import SessionLocal
from app.modules.assessment.services.completion_helpers import (
    check_domain_or_goal_completed,
    evaluate_quick_check_with_guidance,
)
from app.modules.assessment.services.learning_path import (
    _compute_unified_se_subgraph_slugs,
    get_user_learning_path_for_domain,
)
from app.modules.content.kg_service import _sanitize_diagram_dsl_for_learner
from app.shared.contracts.adapters import get_content_catalog_port

CORE_SPINE = (
    "net-internet",
    "os-basics",
    "web-http",
    "db-relational",
    "docker-containers",
    "api-rest",
)

CANONICAL_SECTIONS = {
    "1. Mô hình Tư duy & Bài toán Doanh nghiệp",
    "2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc",
    "3. Thực hành Production & Bẫy Phổ biến",
}

SEED_DIR = Path(__file__).resolve().parent.parent / "app" / "seed"


def _create_learner(db: Session) -> UserModel:
    uid = uuid.uuid4()
    user = UserModel(
        id=uid,
        username=f"uxp_{uid.hex[:10]}",
        email=f"uxp_{uid.hex[:10]}@example.test",
        display_name="UX Polish Learner",
        password_hash="not-used-in-test",
        role="learner",
        cohort_type="standard",
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.flush()
    return user


def _cleanup_user(uid: uuid.UUID) -> None:
    with SessionLocal() as db:
        db.execute(delete(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == uid))
        db.execute(delete(UserLearningPathModel).where(UserLearningPathModel.user_id == uid))
        user = db.get(UserModel, uid)
        if user is not None:
            db.delete(user)
        db.commit()


def _upsert_comp(db: Session, uid: uuid.UUID, slug: str, depth: float) -> None:
    now = datetime.now(UTC)
    existing = db.get(UserNodeCompetencyModel, (uid, slug))
    if existing is None:
        existing = UserNodeCompetencyModel(
            user_id=uid,
            concept_slug=slug,
            depth_level_norm=depth,
            peak_depth_level_norm=depth,
            depth_label="Mastery" if depth >= 1.0 else ("Proficient" if depth >= 0.75 else "Surface"),
            confidence=0.85,
            stability_s=5.0,
            last_practiced_at=now,
            playbook_completed_at=now,
            code_practice_score=1.0 if depth >= 1.0 else 0.0,
            highest_verified_tier=5 if depth >= 0.75 else 1,
        )
        db.add(existing)
    else:
        existing.depth_level_norm = depth
        existing.peak_depth_level_norm = max(existing.peak_depth_level_norm, depth)
        existing.code_practice_score = 1.0 if depth >= 1.0 else existing.code_practice_score
    db.flush()


def test_se_adaptive_goal_progress_uses_33_nodes_and_weighted_depth() -> None:
    """AC-V11.9-UX-POLISH-01: se_adaptive always tracks 33 nodes and computes weighted depth progress."""
    uid: uuid.UUID | None = None
    try:
        with SessionLocal() as db:
            user = _create_learner(db)
            uid = user.id
            catalog = get_content_catalog_port(db)
            all_33_slugs = _compute_unified_se_subgraph_slugs(catalog, [])
            assert len(all_33_slugs) == 33

            # Store partial target_concept_slugs to verify se_adaptive ignores partial closure
            db.add(
                UserLearningPathModel(
                    user_id=uid,
                    domain_slug="backend",
                    goal_blueprint_slug="fresher-se-core",
                    path_mode="se_adaptive",
                    goal_type="target_concept",
                    target_concept_slugs_json=list(CORE_SPINE[:2]),
                    weekly_minutes=240,
                    active_graph_version=1,
                    status="active",
                )
            )
            db.commit()

            lp0 = get_user_learning_path_for_domain(db, uid, "backend")
            assert lp0["goal_nodes_total"] == 33
            assert len(lp0["goal_subgraph_slugs"]) == 33
            assert lp0["progress_pct"] == 0.0
            assert lp0["status"] == "active"

            # 6 concepts at 0.75 (5-Depth passed, Lab pending) -> 13.6%, 0 mastered, 6 deep_or_more
            for slug in CORE_SPINE:
                _upsert_comp(db, uid, slug, 0.75)
            db.commit()

            lp6 = get_user_learning_path_for_domain(db, uid, "backend")
            assert lp6["goal_nodes_mastered"] == 0
            assert lp6["goal_nodes_deep_or_more"] == 6
            assert lp6["progress_pct"] == round((6 * 0.75 / 33) * 100.0, 1)
            assert lp6["status"] == "active"

            # 32 at 1.0 + 1 at 0.99 -> must stay <= 99.9 and active
            for slug in all_33_slugs[:-1]:
                _upsert_comp(db, uid, slug, 1.0)
            _upsert_comp(db, uid, all_33_slugs[-1], 0.99)
            db.commit()

            lp_almost = get_user_learning_path_for_domain(db, uid, "backend")
            assert lp_almost["goal_nodes_mastered"] == 32
            assert lp_almost["progress_pct"] <= 99.9
            assert lp_almost["status"] == "active"
            assert check_domain_or_goal_completed(db, uid, "backend", catalog) is False

            # All 33 at 1.0 -> 100.0% and completed
            _upsert_comp(db, uid, all_33_slugs[-1], 1.0)
            db.commit()

            lp_done = get_user_learning_path_for_domain(db, uid, "backend")
            assert lp_done["goal_nodes_mastered"] == 33
            assert lp_done["progress_pct"] == 100.0
            assert lp_done["status"] == "completed"
            assert check_domain_or_goal_completed(db, uid, "backend", catalog) is True
    finally:
        if uid is not None:
            _cleanup_user(uid)


def test_focused_domain_weighted_progress_reflects_partial_depth() -> None:
    """AC-V11.9-UX-POLISH-01: focused domain progress sums weighted depth across its full DAG."""
    uid: uuid.UUID | None = None
    try:
        with SessionLocal() as db:
            user = _create_learner(db)
            uid = user.id
            catalog = get_content_catalog_port(db)
            be_topo = catalog.get_domain_topology("backend")
            assert be_topo is not None
            be_slugs = [n.concept_slug for n in sorted(be_topo.nodes, key=lambda n: n.node_idx)]
            assert len(be_slugs) == 12

            db.add(
                UserLearningPathModel(
                    user_id=uid,
                    domain_slug="backend",
                    goal_blueprint_slug="backend-microservices",
                    path_mode="focused_domain",
                    goal_type="full_domain",
                    target_concept_slugs_json=[],
                    weekly_minutes=240,
                    active_graph_version=1,
                    status="active",
                )
            )
            _upsert_comp(db, uid, be_slugs[0], 0.25)
            _upsert_comp(db, uid, be_slugs[1], 0.50)
            _upsert_comp(db, uid, be_slugs[2], 0.75)
            _upsert_comp(db, uid, be_slugs[3], 0.75)
            _upsert_comp(db, uid, be_slugs[4], 1.00)
            db.commit()

            lp = get_user_learning_path_for_domain(db, uid, "backend")
            expected = round(((0.25 + 0.50 + 0.75 + 0.75 + 1.00) / 12) * 100.0, 1)
            assert lp["progress_pct"] == expected
            assert lp["goal_nodes_deep_or_more"] == 3
            assert lp["goal_nodes_mastered"] == 1
            assert lp["status"] == "active"
    finally:
        if uid is not None:
            _cleanup_user(uid)


def test_playbook_quick_check_normalizes_legacy_review_sections() -> None:
    """AC-V11.9-UX-POLISH-04: normalizes legacy review_section strings & verifies seed files."""
    legacy_dsl = {
        "micro_checks": [
            {
                "id": "mc-1",
                "review_section": "2. Cơ chế Hoạt động Tầng sâu",
                "options": {"A": "a", "B": "b"},
                "correct_key": "A",
                "explanation": "exp 1",
            },
            {
                "id": "mc-2",
                "review_section": "4. Các Sự cố & Bẫy Phổ biến",
                "options": {"A": "a", "B": "b"},
                "correct_key": "A",
                "explanation": "exp 2",
            },
            {
                "id": "mc-3",
                "review_section": "5. Bảng Đánh đổi Kiến trúc",
                "options": {"A": "a", "B": "b"},
                "correct_key": "A",
                "explanation": "exp 3",
            },
        ]
    }

    res = evaluate_quick_check_with_guidance(
        legacy_dsl,
        [
            {"question_id": "mc-1", "selected_option": "B"},
            {"question_id": "mc-2", "selected_option": "B"},
            {"question_id": "mc-3", "selected_option": "B"},
        ],
    )
    assert res["passed"] is False
    assert res["review_sections"] == [
        "2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc",
        "3. Thực hành Production & Bẫy Phổ biến",
    ]

    # _sanitize_diagram_dsl_for_learner normalizes for BOTH reveal_answers=False and True
    sanitized_hidden = _sanitize_diagram_dsl_for_learner(legacy_dsl, reveal_answers=False)
    assert sanitized_hidden is not None
    assert [mc["review_section"] for mc in sanitized_hidden["micro_checks"]] == [
        "2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc",
        "3. Thực hành Production & Bẫy Phổ biến",
        "2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc",
    ]
    assert "correct_key" not in sanitized_hidden["micro_checks"][0]

    sanitized_revealed = _sanitize_diagram_dsl_for_learner(legacy_dsl, reveal_answers=True)
    assert sanitized_revealed is not None
    assert [mc["review_section"] for mc in sanitized_revealed["micro_checks"]] == [
        "2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc",
        "3. Thực hành Production & Bẫy Phổ biến",
        "2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc",
    ]
    assert sanitized_revealed["micro_checks"][0]["correct_key"] == "A"

    # Seed files contain zero obsolete section labels
    mc_seed = json.loads((SEED_DIR / "playbook_micro_checks.json").read_text(encoding="utf-8"))
    total_mc = 0
    for items in mc_seed["micro_checks_by_slug"].values():
        for mc in items:
            total_mc += 1
            assert mc.get("review_section") in CANONICAL_SECTIONS, f"Bad seed section: {mc.get('review_section')}"
    assert total_mc == 73

    dsl_seed = json.loads((SEED_DIR / "architecture_diagrams_dsl.json").read_text(encoding="utf-8"))
    diagrams = dsl_seed["diagrams"]
    checked_dsl = 0
    for entry in diagrams.values():
        if not isinstance(entry, dict):
            continue
        for mc in entry.get("micro_checks", []):
            checked_dsl += 1
            assert mc.get("review_section") in CANONICAL_SECTIONS, f"Bad DSL section: {mc.get('review_section')}"
    assert checked_dsl == 11


def test_se_adaptive_returns_phase1_progress_fields_and_transitions_to_phase2() -> None:
    """AC-V11.9-UX-POLISH-05: se_adaptive exposes Phase 1 Core Spine metrics until 6/6 reach >= 0.75."""
    uid: uuid.UUID | None = None
    try:
        with SessionLocal() as db:
            user = _create_learner(db)
            uid = user.id
            db.add(
                UserLearningPathModel(
                    user_id=uid,
                    domain_slug="backend",
                    goal_blueprint_slug="fresher-se-core",
                    path_mode="se_adaptive",
                    goal_type="full_domain",
                    target_concept_slugs_json=[],
                    weekly_minutes=240,
                    active_graph_version=1,
                    status="active",
                )
            )
            db.commit()

            lp0 = get_user_learning_path_for_domain(db, uid, "backend")
            assert lp0["se_phase"] == "core_spine"
            assert lp0["phase_nodes_total"] == 6
            assert lp0["phase_nodes_deep_or_more"] == 0
            assert lp0["phase_nodes_mastered"] == 0
            assert lp0["phase_progress_pct"] == 0.0

            # 3/6 Core Spine at 0.75 -> 50.0%
            for slug in CORE_SPINE[:3]:
                _upsert_comp(db, uid, slug, 0.75)
            db.commit()

            lp3 = get_user_learning_path_for_domain(db, uid, "backend")
            assert lp3["se_phase"] == "core_spine"
            assert lp3["phase_nodes_deep_or_more"] == 3
            assert lp3["phase_progress_pct"] == 50.0

            # 5/6 at 0.75 + 6th at 0.74 -> stays core_spine and <= 99.9
            for slug in CORE_SPINE[3:5]:
                _upsert_comp(db, uid, slug, 0.75)
            _upsert_comp(db, uid, CORE_SPINE[5], 0.74)
            db.commit()

            lp_almost = get_user_learning_path_for_domain(db, uid, "backend")
            assert lp_almost["se_phase"] == "core_spine"
            assert lp_almost["phase_nodes_deep_or_more"] == 5
            assert lp_almost["phase_progress_pct"] <= 99.9

            # 6/6 at 0.75 -> transitions to specialization (100.0%) while overall SE is 6*0.75/33
            _upsert_comp(db, uid, CORE_SPINE[5], 0.75)
            db.commit()

            lp_p2 = get_user_learning_path_for_domain(db, uid, "backend")
            assert lp_p2["se_phase"] == "specialization"
            assert lp_p2["phase_nodes_deep_or_more"] == 6
            assert lp_p2["phase_progress_pct"] == 100.0
            assert lp_p2["goal_nodes_total"] == 33
            assert lp_p2["progress_pct"] == round((6 * 0.75 / 33) * 100.0, 1)

            # Focused domain returns None for se_phase metrics
            db.add(
                UserLearningPathModel(
                    user_id=uid,
                    domain_slug="frontend",
                    goal_blueprint_slug="frontend-architecture",
                    path_mode="focused_domain",
                    goal_type="full_domain",
                    target_concept_slugs_json=[],
                    weekly_minutes=180,
                    active_graph_version=1,
                    status="paused",
                )
            )
            db.commit()

            lp_fe = get_user_learning_path_for_domain(db, uid, "frontend")
            assert lp_fe["se_phase"] is None
            assert lp_fe["phase_nodes_total"] is None
            assert lp_fe["phase_progress_pct"] is None
    finally:
        if uid is not None:
            _cleanup_user(uid)


def test_mastered_playbook_quick_check_self_review_exempts_gate_and_rl() -> None:
    """AC-V11.9-UX-POLISH-12 (M-1): mastered concepts (>=0.75) allow optional self-review without 422 or RL spam."""
    from app.db.models import AttemptRecordModel, DomainConceptMapModel, OutboxEventModel
    from app.modules.assessment.schemas_v2 import PlaybookCompleteRequest
    from app.modules.assessment.services.code_sandbox import complete_concept_playbook

    uid: uuid.UUID | None = None
    try:
        with SessionLocal() as db:
            user = _create_learner(db)
            uid = user.id
            catalog = get_content_catalog_port(db)
            # Pick a concept whose diagram DSL contains micro_checks
            node = None
            for cand in db.query(DomainConceptMapModel).filter(DomainConceptMapModel.lifecycle_status == "published").all():
                dsl = cand.diagram_dsl_json if isinstance(cand.diagram_dsl_json, dict) else {}
                checks = dsl.get("micro_checks") or []
                if checks:
                    node = cand
                    break
            assert node is not None
            assert isinstance(node.diagram_dsl_json, dict)
            checks = node.diagram_dsl_json["micro_checks"]
            wrong_answers = [
                {
                    "question_id": str(mc["id"]),
                    "selected_option": next(k for k in ("A", "B", "C", "D") if k != str(mc.get("correct_key", "A")).upper()),
                }
                for mc in checks
            ]
            now = datetime.now(UTC)
            # Active goal path matching node.domain_slug
            db.add(
                UserLearningPathModel(
                    user_id=uid,
                    domain_slug=node.domain_slug,
                    goal_blueprint_slug="fresher-se-core",
                    path_mode="se_adaptive",
                    goal_type="full_domain",
                    target_concept_slugs_json=[],
                    weekly_minutes=240,
                    active_graph_version=1,
                    status="active",
                )
            )
            # Mastered via Placement -> Depth Probe -> Lab, with playbook_completed_at still None
            db.add(
                UserNodeCompetencyModel(
                    user_id=uid,
                    concept_slug=node.concept_slug,
                    depth_level_norm=1.0,
                    peak_depth_level_norm=1.0,
                    depth_label="Mastery",
                    confidence=0.95,
                    stability_s=5.0,
                    last_practiced_at=now,
                    playbook_completed_at=None,
                    placement_cleared=True,
                    code_practice_score=1.0,
                    highest_verified_tier=5,
                )
            )
            db.commit()

            resp = complete_concept_playbook(
                db=db,
                user=user,
                domain_slug=node.domain_slug,
                concept_slug=node.concept_slug,
                payload=PlaybookCompleteRequest(
                    submission_id=uuid.uuid4(),
                    quick_check_answers=wrong_answers,
                    enforce_quick_check=True,
                ),
                catalog_port=catalog,
            )
            assert resp.playbook_completed is True
            assert resp.updated_competency.depth_level_norm == 1.0
            assert len(resp.quick_check_explanations) == len(checks)
            outbox_count = (
                db.query(OutboxEventModel)
                .filter(OutboxEventModel.event_type == "CompetencyUpdatedEvent")
                .all()
            )
            assert not any(
                isinstance(ev.payload_json, dict) and ev.payload_json.get("user_id") == str(uid)
                for ev in outbox_count
            )
            db.execute(delete(AttemptRecordModel).where(AttemptRecordModel.user_id == uid))
            db.commit()
    finally:
        if uid is not None:
            _cleanup_user(uid)
