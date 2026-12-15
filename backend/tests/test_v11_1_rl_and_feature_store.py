"""Plumora v11.1 Stage 1 RED/GREEN tests: Redis feature store parity, se_adaptive 33-node serving, rationale, snooze, and fit advisor."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from plumora_rl.domain import LearningMode

from app.db.models import (
    AssessmentSessionModel,
    AttemptRecordModel,
    SessionLocal,
    UserLearningPathModel,
    UserModel,
    UserNodeCompetencyModel,
)
from app.main import app
from app.modules.recommendation.rationale_builder import PedagogicalRationaleBuilder
from app.modules.recommendation.services.feature_store import (
    _deserialize_comp_map_from_cache,
    _serialize_comp_map_for_cache,
)
from app.modules.recommendation.services.se_adaptive_helper import (
    CORE_SPINE_SLUGS,
    build_cluster_attempt_stats,
    resolve_se_adaptive_goals_and_phase,
)
from app.shared.contracts.dtos import ConceptNodeDTO, UserNodeCompetencyDTO
from app.shared.contracts.se_adaptive_catalog import (
    build_se_adaptive_topology_from_sql,
    compute_user_cluster_telemetry,
)


def _register_learner(client: TestClient, prefix: str) -> tuple[uuid.UUID, dict[str, str]]:
    uname = f"{prefix}_{uuid.uuid4().hex[:8]}"
    res = client.post(
        "/api/v1/auth/register",
        json={"username": uname, "display_name": "V11.1 Learner", "password": "StrongPassword!123"},
    )
    assert res.status_code in (200, 201), res.text
    uid = uuid.UUID(str(res.json()["user"]["id"]))
    return uid, {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_v11_1_feature_store_cache_roundtrip_preserves_tier_placement_and_snooze() -> None:
    """AC-V11.1-01 (#21, #24): Redis serialization must preserve highest_verified_tier, placement_cleared, and review_snoozed_until."""
    snooze_ts = datetime.now(UTC) + timedelta(hours=12)
    comp = UserNodeCompetencyDTO(
        concept_slug="net-internet",
        depth_level_norm=0.75,
        peak_depth_level_norm=0.75,
        effective_mastery=0.75,
        confidence=0.85,
        stability_s=4.5,
        last_practiced_at=datetime.now(UTC),
        playbook_completed_at=datetime.now(UTC),
        code_practice_score=0.0,
        placement_cleared=True,
        highest_verified_tier=5,
        review_snoozed_until=snooze_ts,
    )
    serialized = _serialize_comp_map_for_cache({"net-internet": comp}, ["net-internet"])
    restored = _deserialize_comp_map_from_cache(serialized)
    got = restored["net-internet"]
    assert got.highest_verified_tier == 5
    assert got.placement_cleared is True
    assert got.review_snoozed_until is not None
    assert abs((got.review_snoozed_until - snooze_ts).total_seconds()) < 2.0


def test_v11_1_recommendation_cache_miss_and_hit_parity_keeps_code_practice() -> None:
    """AC-V11.1-01 (#21, #24): Cache-miss and cache-hit must identically recommend Code_Practice when depth=0.75 & tier=5."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "v11_1_cache_parity")
        try:
            with SessionLocal() as db:
                db.add(
                    UserLearningPathModel(
                        user_id=uid,
                        domain_slug="backend",
                        goal_blueprint_slug="backend-system-design",
                        path_mode="focused_domain",
                        goal_type="target_concept",
                        target_concept_slugs_json=["net-internet"],
                        status="active",
                    )
                )
                from app.shared.contracts.adapters import SqlContentCatalogAdapter

                topo = SqlContentCatalogAdapter(db).get_domain_topology("backend")
                assert topo is not None
                for n in topo.nodes:
                    if n.concept_slug == "net-internet":
                        continue
                    db.add(
                        UserNodeCompetencyModel(
                            user_id=uid,
                            concept_slug=n.concept_slug,
                            depth_level_norm=1.0,
                            peak_depth_level_norm=1.0,
                            highest_verified_tier=5,
                            placement_cleared=True,
                            playbook_completed_at=datetime.now(UTC),
                            confidence=0.95,
                            stability_s=10.0,
                            last_practiced_at=datetime.now(UTC),
                            code_practice_score=1.0,
                            effective_mastery=1.0,
                        )
                    )
                db.add(
                    UserNodeCompetencyModel(
                        user_id=uid,
                        concept_slug="net-internet",
                        depth_level_norm=0.75,
                        peak_depth_level_norm=0.75,
                        highest_verified_tier=5,
                        placement_cleared=True,
                        playbook_completed_at=datetime.now(UTC),
                        confidence=0.9,
                        stability_s=5.0,
                        last_practiced_at=datetime.now(UTC),
                        code_practice_score=0.0,
                        effective_mastery=0.75,
                    )
                )
                db.commit()

            r1 = client.post(
                "/api/v2/recommendations",
                headers=headers,
                json={"domain_slug": "backend"},
            )
            assert r1.status_code == 200, r1.text
            d1 = r1.json()

            r2 = client.post(
                "/api/v2/recommendations",
                headers=headers,
                json={"domain_slug": "backend"},
            )
            assert r2.status_code == 200, r2.text
            d2 = r2.json()

            assert d1["recommended_action"]["concept_slug"] == "net-internet"
            assert d1["recommended_action"]["learning_mode"] == "Code_Practice"
            assert d2["state_source"] == "redis_cache"
            assert d2["node_features_snapshot"] == d1["node_features_snapshot"]
            assert d2["recommended_action"]["concept_slug"] == d1["recommended_action"]["concept_slug"]
            assert d2["recommended_action"]["learning_mode"] == "Code_Practice"
        finally:
            with SessionLocal() as db:
                db.query(UserLearningPathModel).filter(UserLearningPathModel.user_id == uid).delete()
                db.query(UserNodeCompetencyModel).filter(UserNodeCompetencyModel.user_id == uid).delete()
                db.query(UserModel).filter(UserModel.id == uid).delete()
                db.commit()


def test_v11_1_se_adaptive_serves_33_node_unified_graph_and_phases() -> None:
    """AC-V11.1-02 (#4): se_adaptive recommendation must infer over unified 33-node graph across 5 clusters."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "v11_1_se33")
        try:
            with SessionLocal() as db:
                db.add(
                    UserLearningPathModel(
                        user_id=uid,
                        domain_slug="backend",
                        goal_blueprint_slug="fresher-se-core",
                        path_mode="se_adaptive",
                        goal_type="target_concept",
                        target_concept_slugs_json=[],
                        status="active",
                    )
                )
                # Master all 6 core spine nodes so Phase 2 specialization activates
                for core_slug in (
                    "net-internet",
                    "os-basics",
                    "web-http",
                    "db-relational",
                    "api-rest",
                    "docker-containers",
                ):
                    db.add(
                        UserNodeCompetencyModel(
                            user_id=uid,
                            concept_slug=core_slug,
                            depth_level_norm=1.0,
                            peak_depth_level_norm=1.0,
                            highest_verified_tier=5,
                            placement_cleared=True,
                            playbook_completed_at=datetime.now(UTC),
                            confidence=0.95,
                            stability_s=10.0,
                            last_practiced_at=datetime.now(UTC),
                            code_practice_score=1.0,
                            effective_mastery=1.0,
                        )
                    )
                db.commit()

            res = client.post(
                "/api/v2/recommendations",
                headers=headers,
                json={"domain_slug": "se_adaptive"},
            )
            assert res.status_code == 200, res.text
            body = res.json()
            assert body["status"] == "active"
            assert len(body["node_features_snapshot"]) == 33
            assert body["se_phase"] == "specialization"
            assert body["recommended_action"] is not None
            assert body["recommended_action"]["target_domain_slug"] in (
                "backend",
                "frontend",
                "devops",
                "data_engineering",
                "testing_qa",
            )
        finally:
            with SessionLocal() as db:
                db.query(UserLearningPathModel).filter(UserLearningPathModel.user_id == uid).delete()
                db.query(UserNodeCompetencyModel).filter(UserNodeCompetencyModel.user_id == uid).delete()
                db.query(UserModel).filter(UserModel.id == uid).delete()
                db.commit()


def test_v11_1_rationale_never_shows_zero_percent_and_detects_final_node() -> None:
    """AC-V11.1-03 (#23): Learn_New decision_factors must never display '(0%)' and must detect final unmastered node."""
    nodes = [
        ConceptNodeDTO(
            domain_slug="backend",
            concept_slug="n1",
            node_idx=0,
            title="Nền tảng 1",
            tier=1,
            prerequisites=(),
        ),
        ConceptNodeDTO(
            domain_slug="backend",
            concept_slug="n2",
            node_idx=1,
            title="Chủ đề Cuối",
            tier=2,
            prerequisites=("n1",),
        ),
    ]
    comp_map = {
        "n1": UserNodeCompetencyDTO(concept_slug="n1", depth_level_norm=1.0, code_practice_score=1.0),
    }
    factors = PedagogicalRationaleBuilder.build_decision_factors(
        target_node=nodes[1],
        mode=LearningMode.LEARN_NEW,
        all_nodes=nodes,
        comp_map=comp_map,
        retention=1.0,
    )
    joined = " ".join(factors)
    assert "(0%)" not in joined
    assert "cuối" in joined.lower()


def test_v11_1_ebbinghaus_snooze_suppresses_hard_override_and_returns_alternative() -> None:
    """AC-V11.1-04 (#3): POST /snooze-review postpones hard-override for 24h; Spaced_Review includes alternative_action."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "v11_1_snooze")
        try:
            with SessionLocal() as db:
                db.add(
                    UserLearningPathModel(
                        user_id=uid,
                        domain_slug="backend",
                        goal_blueprint_slug="backend-system-design",
                        path_mode="focused_domain",
                        goal_type="target_concept",
                        target_concept_slugs_json=["net-internet"],
                        status="active",
                    )
                )
                # Critical decay (15 days elapsed on S=3.0 -> R(t) < 0.45)
                db.add(
                    UserNodeCompetencyModel(
                        user_id=uid,
                        concept_slug="net-internet",
                        depth_level_norm=0.75,
                        peak_depth_level_norm=0.75,
                        highest_verified_tier=5,
                        placement_cleared=True,
                        playbook_completed_at=datetime.now(UTC) - timedelta(days=15),
                        confidence=0.8,
                        stability_s=3.0,
                        last_practiced_at=datetime.now(UTC) - timedelta(days=15),
                        code_practice_score=1.0,
                        effective_mastery=0.01,
                    )
                )
                db.commit()

            # Before snooze -> forced Spaced_Review + should also offer alternative_action
            rec_before = client.post(
                "/api/v2/recommendations",
                headers=headers,
                json={"domain_slug": "backend"},
            )
            assert rec_before.status_code == 200, rec_before.text
            d_before = rec_before.json()
            assert d_before["recommended_action"]["concept_slug"] == "net-internet"
            assert d_before["recommended_action"]["learning_mode"] == "Spaced_Review"
            assert d_before["alternative_action"] is not None
            assert d_before["alternative_action"]["learning_mode"] != "Spaced_Review"

            # Snooze review for 24h
            sn_res = client.post(
                "/api/v2/concepts/net-internet/snooze-review",
                headers=headers,
                json={"hours": 24},
            )
            assert sn_res.status_code == 200, sn_res.text
            assert sn_res.json()["concept_slug"] == "net-internet"

            rec_after = client.post(
                "/api/v2/recommendations",
                headers=headers,
                json={"domain_slug": "backend"},
            )
            assert rec_after.status_code == 200, rec_after.text
            d_after = rec_after.json()
            assert not (
                d_after["recommended_action"]["concept_slug"] == "net-internet"
                and d_after["recommended_action"]["learning_mode"] == "Spaced_Review"
            )
        finally:
            with SessionLocal() as db:
                db.query(UserLearningPathModel).filter(UserLearningPathModel.user_id == uid).delete()
                db.query(UserNodeCompetencyModel).filter(UserNodeCompetencyModel.user_id == uid).delete()
                db.query(UserModel).filter(UserModel.id == uid).delete()
                db.commit()


def test_v11_1_live_fit_advisor_detects_struggle_and_ranks_blueprints() -> None:
    """AC-V11.1-05 (#4): GET /learning-paths/fit-advisor ranks 6 blueprints and detects repeated ceiling struggle."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "v11_1_fit")
        try:
            with SessionLocal() as db:
                db.add(
                    UserLearningPathModel(
                        user_id=uid,
                        domain_slug="devops",
                        goal_blueprint_slug="devops-cloud-sre",
                        path_mode="focused_domain",
                        goal_type="full_domain",
                        target_concept_slugs_json=[],
                        status="active",
                    )
                )
                for slug in ("ci-cd-pipelines", "k8s-orchestration"):
                    db.add(
                        AssessmentSessionModel(
                            id=uuid.uuid4(),
                            user_id=uid,
                            domain_slug="devops",
                            concept_slug=slug,
                            session_mode="depth_probe",
                            status="ceiling_reached",
                            current_depth_tier=3,
                            highest_passed_tier=2,
                            steps_completed=2,
                        )
                    )
                for i in range(6):
                    db.add(
                        AttemptRecordModel(
                            id=uuid.uuid4(),
                            user_id=uid,
                            submission_id=uuid.uuid4(),
                            concept_slug="ci-cd-pipelines",
                            attempt_type="depth_probe",
                            question_or_challenge_id=uuid.uuid4(),
                            step_score=0.2,
                            passed=False,
                            grader_source="deterministic",
                            response_json={},
                        )
                    )
                db.commit()

            res = client.get("/api/v2/learning-paths/fit-advisor", headers=headers)
            assert res.status_code == 200, res.text
            body = res.json()
            assert body["should_suggest_pivot"] is True
            assert body["pivot_reason_vi"]
            assert len(body["blueprints"]) == 6
            assert any(bp["is_recommended_next"] for bp in body["blueprints"])
        finally:
            with SessionLocal() as db:
                db.query(AttemptRecordModel).filter(AttemptRecordModel.user_id == uid).delete()
                db.query(AssessmentSessionModel).filter(AssessmentSessionModel.user_id == uid).delete()
                db.query(UserLearningPathModel).filter(UserLearningPathModel.user_id == uid).delete()
                db.query(UserModel).filter(UserModel.id == uid).delete()
                db.commit()


def test_v11_1_se_adaptive_phase2_gnn_choice_and_cluster_telemetry() -> None:
    """When Core Spine 6/6 is mastered with 0 specialized attempts, GNN-PPO chooses Phase 2 branch & telemetry leaves unmeasured clusters None."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "v11_1_p2")
        try:
            with SessionLocal() as db:
                topo = build_se_adaptive_topology_from_sql(db)
                assert topo is not None
                nodes = list(topo.nodes)
                comp_map = {
                    slug: UserNodeCompetencyDTO(
                        concept_slug=slug,
                        depth_level_norm=1.0,
                        peak_depth_level_norm=1.0,
                        effective_mastery=1.0,
                        confidence=0.95,
                        stability_s=10.0,
                        last_practiced_at=datetime.now(UTC),
                        playbook_completed_at=datetime.now(UTC),
                        code_practice_score=1.0,
                        placement_cleared=True,
                        highest_verified_tier=5,
                    )
                    for slug in CORE_SPINE_SLUGS
                }
                targets, phase, cluster = resolve_se_adaptive_goals_and_phase(nodes, comp_map, {})
                assert targets is None
                assert phase == "specialization"
                assert cluster is None

                for slug in CORE_SPINE_SLUGS:
                    db.add(
                        UserNodeCompetencyModel(
                            user_id=uid,
                            concept_slug=slug,
                            depth_level_norm=1.0,
                            peak_depth_level_norm=1.0,
                            effective_mastery=1.0,
                            confidence=0.95,
                            stability_s=10.0,
                            last_practiced_at=datetime.now(UTC),
                            playbook_completed_at=datetime.now(UTC),
                            code_practice_score=1.0,
                            placement_cleared=True,
                            highest_verified_tier=5,
                        )
                    )
                    db.add(
                        AttemptRecordModel(
                            id=uuid.uuid4(),
                            user_id=uid,
                            submission_id=uuid.uuid4(),
                            concept_slug=slug,
                            attempt_type="depth_probe",
                            question_or_challenge_id=uuid.uuid4(),
                            step_score=1.0,
                            passed=True,
                            grader_source="deterministic",
                            response_json={},
                        )
                    )
                db.commit()

                rates, raw_counts, _ = compute_user_cluster_telemetry(db, uid)
                assert raw_counts["core"] == (len(CORE_SPINE_SLUGS), len(CORE_SPINE_SLUGS))
                assert raw_counts["devops"] == (0, 0)
                assert rates["devops"] == 0.5
                stats = build_cluster_attempt_stats(raw_counts)
                assert stats["core"].raw_accuracy_pct == 100
                assert stats["devops"].total == 0
                assert stats["devops"].raw_accuracy_pct is None

            rec_res = client.post(
                "/api/v2/recommendations",
                headers=headers,
                json={"domain_slug": "se_adaptive"},
            )
            assert rec_res.status_code == 200, rec_res.text
            rec_body = rec_res.json()
            assert rec_body["se_phase"] == "specialization"
            assert rec_body["recommended_cluster"] in {
                "backend",
                "frontend",
                "devops",
                "data_engineering",
                "testing_qa",
            }
            assert rec_body["cluster_attempt_stats"]["devops"]["raw_accuracy_pct"] is None
            assert rec_body["cluster_attempt_stats"]["core"]["passed"] == len(CORE_SPINE_SLUGS)
        finally:
            with SessionLocal() as db:
                db.query(AttemptRecordModel).filter(AttemptRecordModel.user_id == uid).delete()
                db.query(UserNodeCompetencyModel).filter(UserNodeCompetencyModel.user_id == uid).delete()
                db.query(UserModel).filter(UserModel.id == uid).delete()
                db.commit()


def test_v11_1_fit_advisor_completed_domain_recommends_incomplete_with_inheritance() -> None:
    """When all 12 Backend nodes are mastered, fit-advisor marks backend is_completed and recommends incomplete track with inherited nodes."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "v11_1_fit_done")
        try:
            rm_res = client.get("/api/v2/domains/backend/roadmap", headers=headers)
            assert rm_res.status_code == 200, rm_res.text
            backend_slugs = [n["slug"] for n in rm_res.json()["nodes"]]
            assert len(backend_slugs) == 12

            with SessionLocal() as db:
                db.add(
                    UserLearningPathModel(
                        user_id=uid,
                        domain_slug="backend",
                        goal_blueprint_slug="backend-architect",
                        path_mode="focused_domain",
                        goal_type="full_domain",
                        target_concept_slugs_json=[],
                        status="active",
                    )
                )
                for slug in backend_slugs:
                    db.add(
                        UserNodeCompetencyModel(
                            user_id=uid,
                            concept_slug=slug,
                            depth_level_norm=1.0,
                            peak_depth_level_norm=1.0,
                            effective_mastery=1.0,
                            confidence=0.95,
                            stability_s=12.0,
                            last_practiced_at=datetime.now(UTC),
                            playbook_completed_at=datetime.now(UTC),
                            code_practice_score=1.0,
                            placement_cleared=True,
                            highest_verified_tier=5,
                        )
                    )
                db.commit()

            res = client.get("/api/v2/learning-paths/fit-advisor", headers=headers)
            assert res.status_code == 200, res.text
            blueprints = res.json()["blueprints"]
            backend_bp = next(
                bp
                for bp in blueprints
                if bp["domain_slug"] == "backend" and bp["path_mode"] == "focused_domain"
            )
            assert backend_bp["is_completed"] is True
            assert backend_bp["mastered_nodes_count"] == 12
            assert backend_bp["total_nodes_count"] == 12

            rec_bps = [bp for bp in blueprints if bp["is_recommended_next"]]
            assert len(rec_bps) == 1
            assert rec_bps[0]["domain_slug"] != "backend"
            assert rec_bps[0]["is_completed"] is False
            assert rec_bps[0]["inherited_nodes_count"] >= 4
        finally:
            with SessionLocal() as db:
                db.query(UserNodeCompetencyModel).filter(UserNodeCompetencyModel.user_id == uid).delete()
                db.query(UserLearningPathModel).filter(UserLearningPathModel.user_id == uid).delete()
                db.query(UserModel).filter(UserModel.id == uid).delete()
                db.commit()


def test_v11_1_planned_steps_sequential_coherence_across_modes() -> None:
    """Learn_New on a Lab concept projects Learn_New -> Deep_Probe -> Code_Practice before transitioning via GNN-PPO."""
    from app.modules.recommendation.gnn_loader import load_verified_gnn_checkpoint
    from app.modules.recommendation.service_v2 import (
        _project_planned_steps,
        build_domain_graph_observation,
    )
    from app.shared.contracts.dtos import DomainTopologyDTO

    topo = DomainTopologyDTO(
        domain_slug="backend",
        title="Backend",
        nodes=(
            ConceptNodeDTO(
                domain_slug="backend",
                concept_slug="n1",
                node_idx=0,
                title="Root Concept",
                tier=1,
                prerequisites=(),
                has_code_challenge=True,
            ),
            ConceptNodeDTO(
                domain_slug="backend",
                concept_slug="n2",
                node_idx=1,
                title="Child Concept",
                tier=2,
                prerequisites=("n1",),
                has_code_challenge=True,
            ),
        ),
    )
    ckpt = load_verified_gnn_checkpoint()
    obs_start = build_domain_graph_observation(topo, {})
    steps_from_learn = _project_planned_steps(
        ordered_nodes=list(topo.nodes),
        obs=obs_start,
        ckpt=ckpt,
        first_v=0,
        first_mode=LearningMode.LEARN_NEW,
    )
    assert [(s.concept_slug, s.learning_mode) for s in steps_from_learn] == [
        ("n1", "Learn_New"),
        ("n1", "Deep_Probe"),
        ("n1", "Code_Practice"),
    ]

    obs_after_probe = build_domain_graph_observation(
        topo,
        {
            "n1": UserNodeCompetencyDTO(
                concept_slug="n1",
                depth_level_norm=0.75,
                peak_depth_level_norm=0.75,
                effective_mastery=0.75,
                confidence=0.9,
                stability_s=5.0,
                highest_verified_tier=5,
                code_practice_score=0.0,
                placement_cleared=True,
                playbook_completed_at=datetime.now(UTC),
            )
        },
    )
    steps_from_code = _project_planned_steps(
        ordered_nodes=list(topo.nodes),
        obs=obs_after_probe,
        ckpt=ckpt,
        first_v=0,
        first_mode=LearningMode.CODE_PRACTICE,
    )
    assert steps_from_code[0].concept_slug == "n1"
    assert steps_from_code[0].learning_mode == "Code_Practice"
    assert len(steps_from_code) >= 2
    assert steps_from_code[1].concept_slug == "n2"


def test_v11_1_domains_and_roadmap_respect_snooze_and_domain_switch() -> None:
    """Snoozing a due concept and switching to a domain without due nodes clears /domains review alerts."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "v11_1_dom_scope")
        try:
            with SessionLocal() as db:
                db.add(
                    UserLearningPathModel(
                        user_id=uid,
                        domain_slug="backend",
                        goal_blueprint_slug="backend-system-design",
                        path_mode="focused_domain",
                        goal_type="full_domain",
                        target_concept_slugs_json=[],
                        status="active",
                    )
                )
                # Backend-only non-shared concept ('db-transactions') decayed below Ebbinghaus threshold
                db.add(
                    UserNodeCompetencyModel(
                        user_id=uid,
                        concept_slug="db-transactions",
                        depth_level_norm=0.75,
                        peak_depth_level_norm=0.75,
                        highest_verified_tier=5,
                        placement_cleared=True,
                        playbook_completed_at=datetime.now(UTC) - timedelta(days=15),
                        confidence=0.8,
                        stability_s=3.0,
                        last_practiced_at=datetime.now(UTC) - timedelta(days=15),
                        code_practice_score=1.0,
                        effective_mastery=0.01,
                    )
                )
                db.commit()

            # 1) On backend goal: db-transactions is reported in /domains and /roadmap
            dom_before = client.get("/api/v2/domains", headers=headers)
            assert dom_before.status_code == 200, dom_before.text
            d_before = dom_before.json()
            assert d_before["unique_needs_review_total"] == 1
            assert [it["concept_slug"] for it in d_before["due_review_items"]] == ["db-transactions"]

            rm_before = client.get("/api/v2/domains/backend/roadmap", headers=headers)
            assert rm_before.status_code == 200, rm_before.text
            be_node_before = next(n for n in rm_before.json()["nodes"] if n["slug"] == "db-transactions")
            assert be_node_before["needs_review"] is True

            # 2) Switch goal to testing_qa -> /domains must scope out backend-only db-transactions
            sw = client.put(
                "/api/v2/domains/testing_qa/learning-path",
                headers=headers,
                json={
                    "goal_type": "full_domain",
                    "goal_blueprint_slug": "qa-automation-sdet",
                    "target_concept_slugs": [],
                    "weekly_minutes": 180,
                },
            )
            assert sw.status_code == 200, sw.text
            dom_switched = client.get("/api/v2/domains", headers=headers)
            assert dom_switched.status_code == 200, dom_switched.text
            d_sw = dom_switched.json()
            assert d_sw["unique_needs_review_total"] == 0
            assert d_sw["due_review_items"] == []

            # 3) Switch back to backend and snooze db-transactions -> /domains and /roadmap both respect snooze
            sw_back = client.put(
                "/api/v2/domains/backend/learning-path",
                headers=headers,
                json={
                    "goal_type": "full_domain",
                    "goal_blueprint_slug": "backend-system-design",
                    "target_concept_slugs": [],
                    "weekly_minutes": 180,
                },
            )
            assert sw_back.status_code == 200, sw_back.text
            sn = client.post(
                "/api/v2/concepts/db-transactions/snooze-review",
                headers=headers,
                json={"hours": 24},
            )
            assert sn.status_code == 200, sn.text

            dom_snoozed = client.get("/api/v2/domains", headers=headers)
            assert dom_snoozed.status_code == 200, dom_snoozed.text
            d_sn = dom_snoozed.json()
            assert d_sn["unique_needs_review_total"] == 0
            assert d_sn["due_review_items"] == []
            be_summary = next(it["user_summary"] for it in d_sn["domains"] if it["slug"] == "backend")
            assert be_summary["needs_review_count"] == 0

            rm_snoozed = client.get("/api/v2/domains/backend/roadmap", headers=headers)
            assert rm_snoozed.status_code == 200, rm_snoozed.text
            be_node_after = next(n for n in rm_snoozed.json()["nodes"] if n["slug"] == "db-transactions")
            assert be_node_after["needs_review"] is False
        finally:
            with SessionLocal() as db:
                db.query(UserLearningPathModel).filter(UserLearningPathModel.user_id == uid).delete()
                db.query(UserNodeCompetencyModel).filter(UserNodeCompetencyModel.user_id == uid).delete()
                db.query(UserModel).filter(UserModel.id == uid).delete()
                db.commit()
