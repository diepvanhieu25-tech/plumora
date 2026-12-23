"""Stage 2 Exit Gate tests: Expert Studio CRUD-RL Safety, Admin 4-Layer RL, Pilot Study, LLM Monitor & RBAC."""

from __future__ import annotations

import uuid
from pathlib import Path

from fastapi.testclient import TestClient

from app.db.models import (
    DepthQuestionModel,
    DomainModel,
    SeGoalBlueprintModel,
    SessionLocal,
    UserNodeCompetencyModel,
)
from app.main import app
from services.api_gateway import AUTH_URL, _resolve_upstream


def _register_temp_learner(client: TestClient) -> tuple[uuid.UUID, dict[str, str]]:
    uname = f"s2_lrn_{uuid.uuid4().hex[:8]}"
    res = client.post(
        "/api/v1/auth/register",
        json={"username": uname, "display_name": "Stage 2 Learner", "password": "StrongPassword!123"},
    )
    assert res.status_code in (200, 201), res.text
    uid = uuid.UUID(str(res.json()["user"]["id"]))
    return uid, {"Authorization": f"Bearer {res.json()['access_token']}"}


def _login(client: TestClient, username: str, password: str, portal: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": password, "portal": portal},
    )
    assert res.status_code == 200, f"Login failed for {username}: {res.text}"
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_expert_draft_readiness_shadow_check_and_publish_gate() -> None:
    """Draft domain -> 422 DOMAIN_NOT_READY -> complete content -> Readiness 100% -> Shadow Check -> Publish."""
    slug = f"stage2_dom_{uuid.uuid4().hex[:6]}"
    c_root = f"{slug}_root"
    c_child = f"{slug}_child"
    c_extra = f"{slug}_extra"

    def _cleanup() -> None:
        with SessionLocal() as db:
            db.query(UserNodeCompetencyModel).filter(
                UserNodeCompetencyModel.concept_slug.in_([c_root, c_child, c_extra])
            ).delete(synchronize_session=False)
            db.query(DepthQuestionModel).filter(
                DepthQuestionModel.concept_slug.in_([c_root, c_child, c_extra])
            ).delete(synchronize_session=False)
            dom = db.get(DomainModel, slug)
            if dom is not None:
                db.delete(dom)
            db.commit()

    try:
        with TestClient(app) as client:
            headers = _login(client, "expert", "PlumoraDemo#2026", "expert")

            # 1. Create new domain -> defaults to draft / is_published=False
            res_create = client.post(
                "/api/v2/expert/domains",
                headers=headers,
                json={"slug": slug, "title": "Stage 2 Test Domain", "description": "Testing publish gate"},
            )
            assert res_create.status_code == 201, res_create.text
            body = res_create.json()
            assert body["is_published"] is False
            assert body["lifecycle_status"] == "draft"

            # 2. Add 2 nodes (root -> child) without questions -> Readiness < 100% -> Publish blocked 422
            res_graph = client.put(
                f"/api/v2/expert/domains/{slug}/graph",
                headers=headers,
                json={
                    "nodes": [
                        {
                            "slug": c_root,
                            "title": "Root Concept",
                            "tier": 1,
                            "is_shared": False,
                            "lesson_markdown": (
                                "## 1. Tổng quan\n" + ("Detailed engineering fundamentals and system constraints. " * 3)
                                + "\n\n## 2. Cơ chế hoạt động\n" + ("Operational mechanics, latency bounds, and failure modes. " * 3)
                                + "\n\n## 3. Thực hành & Đánh đổi\n" + ("Practical tradeoffs across throughput, consistency, and safety. " * 3)
                            ),
                        },
                        {
                            "slug": c_child,
                            "title": "Child Concept",
                            "tier": 2,
                            "is_shared": False,
                            "lesson_markdown": (
                                "## 1. Tổng quan\n" + ("Detailed engineering fundamentals and system constraints. " * 3)
                                + "\n\n## 2. Cơ chế hoạt động\n" + ("Operational mechanics, latency bounds, and failure modes. " * 3)
                                + "\n\n## 3. Thực hành & Đánh đổi\n" + ("Practical tradeoffs across throughput, consistency, and safety. " * 3)
                            ),
                        },
                    ],
                    "edges": [{"concept_slug": c_child, "prereq_slug": c_root}],
                },
            )
            assert res_graph.status_code == 200, res_graph.text

            res_pub_blocked = client.patch(f"/api/v2/expert/domains/{slug}/publish", headers=headers)
            assert res_pub_blocked.status_code == 422
            assert res_pub_blocked.json()["detail"]["error_code"] == "DOMAIN_NOT_READY"

            # 3. Concept publish blocked (422 CONCEPT_NOT_READY) until ALL 5 pillars pass
            res_concept_blocked = client.patch(
                f"/api/v2/expert/domains/{slug}/concepts/{c_root}/publish",
                headers=headers,
            )
            assert res_concept_blocked.status_code == 422
            assert res_concept_blocked.json()["detail"]["error_code"] == "CONCEPT_NOT_READY"

            sample_dsl = {
                "title": "Stage 2 Diagram",
                "nodes": [
                    {"id": "client", "label": "Client", "role": "client"},
                    {"id": "api", "label": "API", "role": "service"},
                ],
                "edges": [{"from": "client", "to": "api", "label": "1. Call"}],
                "steps": [{"step": 1, "active_nodes": ["client", "api"], "caption": "Step 1"}],
            }

            def _complete_5_pillars(c_slug: str) -> None:
                assert (
                    client.patch(
                        f"/api/v2/expert/concepts/{c_slug}/diagram",
                        headers=headers,
                        json={"diagram_dsl_json": sample_dsl},
                    ).status_code
                    == 200
                )
                for tier, t_type in [(1, "mcq"), (2, "mcq")]:
                    assert (
                        client.post(
                            f"/api/v2/expert/concepts/{c_slug}/questions",
                            headers=headers,
                            json={
                                "depth_tier": tier,
                                "task_type": t_type,
                                "prompt": f"Tier {tier} MCQ question for {c_slug}?",
                                "options": {"A": "Correct option", "B": "Wrong option"},
                                "correct_option_key": "A",
                            },
                        ).status_code
                        == 201
                    )
                for tier, t_type in [
                    (3, "troubleshooting"),
                    (4, "constraint_shifting"),
                    (5, "teach_back"),
                ]:
                    assert (
                        client.post(
                            f"/api/v2/expert/concepts/{c_slug}/questions",
                            headers=headers,
                            json={
                                "depth_tier": tier,
                                "task_type": t_type,
                                "prompt": f"Tier {tier} {t_type} question for {c_slug}?",
                                "rubric": {
                                    "criteria": [
                                        {
                                            "name": "Root cause",
                                            "weight": 1.0,
                                            "required_keywords": ["latency", "timeout"],
                                        }
                                    ],
                                    "reference_explanation": "Check latency and timeout bounds.",
                                },
                            },
                        ).status_code
                        == 201
                    )
                assert (
                    client.put(
                        f"/api/v2/expert/concepts/{c_slug}/code-challenges",
                        headers=headers,
                        json={
                            "title": f"Lab for {c_slug}",
                            "language": "python",
                            "prompt": "Fix add_one(x) to return x + 1.",
                            "buggy_starter_code": "def add_one(x):\n    return x\n",
                            "solution_code": "def add_one(x):\n    return x + 1\n",
                            "test_cases": [{"name": "t1", "call": "add_one(2)", "expected": 3}],
                        },
                    ).status_code
                    == 200
                )

            for c_slug in (c_root, c_child):
                _complete_5_pillars(c_slug)

            # 4. Readiness == 100% -> Shadow Topology Check -> Publish succeeds
            res_ready = client.get(f"/api/v2/expert/domains/{slug}/readiness", headers=headers)
            assert res_ready.status_code == 200
            ready_data = res_ready.json()
            assert ready_data["readiness_pct"] == 100.0
            assert ready_data["can_publish"] is True
            assert ready_data["dag_valid"] is True

            res_shadow = client.post(
                f"/api/v2/expert/domains/{slug}/shadow-topology-check",
                headers=headers,
                json={"episodes": 20},
            )
            assert res_shadow.status_code == 200, res_shadow.text
            shadow_data = res_shadow.json()
            assert shadow_data["episodes_evaluated"] == 20
            assert shadow_data["masked_violation_rate"] == 0.0

            res_pub = client.patch(f"/api/v2/expert/domains/{slug}/publish", headers=headers)
            assert res_pub.status_code == 200, res_pub.text
            assert res_pub.json()["is_published"] is True
            assert res_pub.json()["lifecycle_status"] == "published"

            # 4b. Adding a new incomplete concept into an ALREADY PUBLISHED domain MUST keep it Draft & hidden from Learn
            res_add_draft = client.put(
                f"/api/v2/expert/domains/{slug}/graph",
                headers=headers,
                json={
                    "nodes": [
                        {"slug": c_root, "title": "Root Concept", "tier": 1, "is_shared": False, "lesson_markdown": "## 1. Tổng quan\n" + ("Detailed engineering fundamentals and system constraints. " * 3) + "\n\n## 2. Cơ chế hoạt động\n" + ("Operational mechanics, latency bounds, and failure modes. " * 3) + "\n\n## 3. Thực hành & Đánh đổi\n" + ("Practical tradeoffs across throughput, consistency, and safety. " * 3)},
                        {"slug": c_child, "title": "Child Concept", "tier": 2, "is_shared": False, "lesson_markdown": "## 1. Tổng quan\n" + ("Detailed engineering fundamentals and system constraints. " * 3) + "\n\n## 2. Cơ chế hoạt động\n" + ("Operational mechanics, latency bounds, and failure modes. " * 3) + "\n\n## 3. Thực hành & Đánh đổi\n" + ("Practical tradeoffs across throughput, consistency, and safety. " * 3)},
                        {"slug": c_extra, "title": "Draft Copilot Concept", "tier": 2, "is_shared": False, "lesson_markdown": "## 1. Tổng quan\n" + ("Detailed engineering fundamentals and system constraints. " * 3) + "\n\n## 2. Cơ chế hoạt động\n" + ("Operational mechanics, latency bounds, and failure modes. " * 3) + "\n\n## 3. Thực hành & Đánh đổi\n" + ("Practical tradeoffs across throughput, consistency, and safety. " * 3)},
                    ],
                    "edges": [
                        {"concept_slug": c_child, "prereq_slug": c_root},
                        {"concept_slug": c_extra, "prereq_slug": c_root},
                    ],
                },
            )
            assert res_add_draft.status_code == 200
            with TestClient(app) as learner_client:
                learner_id, learner_headers = _register_temp_learner(learner_client)
                rm_before = learner_client.get(f"/api/v2/domains/{slug}/roadmap", headers=learner_headers)
                assert rm_before.status_code == 200
                assert c_extra not in {n["slug"] for n in rm_before.json()["nodes"]}
                pb_hidden = learner_client.get(f"/api/v2/domains/{slug}/concepts/{c_extra}", headers=learner_headers)
                assert pb_hidden.status_code == 404

                # Cannot publish c_extra until all 5 pillars exist
                assert client.patch(f"/api/v2/expert/domains/{slug}/concepts/{c_extra}/publish", headers=headers).status_code == 422
                _complete_5_pillars(c_extra)
                pub_extra = client.patch(f"/api/v2/expert/domains/{slug}/concepts/{c_extra}/publish", headers=headers)
                assert pub_extra.status_code == 200
                assert pub_extra.json()["lifecycle_status"] == "published"
                pb_visible = learner_client.get(f"/api/v2/domains/{slug}/concepts/{c_extra}", headers=learner_headers)
                assert pb_visible.status_code == 200
                rm_after = learner_client.get(f"/api/v2/domains/{slug}/roadmap", headers=learner_headers)
                assert c_extra in {n["slug"] for n in rm_after.json()["nodes"]}
                unpub_extra = client.patch(f"/api/v2/expert/domains/{slug}/concepts/{c_extra}/unpublish", headers=headers)
                assert unpub_extra.status_code == 200
                assert unpub_extra.json()["lifecycle_status"] == "draft"
                assert learner_client.get(f"/api/v2/domains/{slug}/concepts/{c_extra}", headers=learner_headers).status_code == 404
                assert c_extra not in {n["slug"] for n in learner_client.get(f"/api/v2/domains/{slug}/roadmap", headers=learner_headers).json()["nodes"]}

            # 5. Soft-delete (deprecate) root without re-wiring child -> 422 EDGE_REWIRING_REQUIRED
            res_dep_fail = client.post(
                f"/api/v2/expert/domains/{slug}/concepts/{c_root}/deprecate",
                headers=headers,
                json={"rewire_edges": {}, "reason": "Retire old root"},
            )
            assert res_dep_fail.status_code == 422
            assert res_dep_fail.json()["detail"]["error_code"] == "EDGE_REWIRING_REQUIRED"
            assert c_child in res_dep_fail.json()["detail"]["dependent_children"]

            # Seed a competency record on c_root to prove Soft-Delete preserves learner history
            with SessionLocal() as db:
                db.merge(
                    UserNodeCompetencyModel(
                        user_id=learner_id,
                        concept_slug=c_root,
                        depth_level_norm=0.75,
                        confidence=0.8,
                    )
                )
                db.commit()

            # 6. Soft-delete with valid Edge Re-wiring -> Archived + history preserved
            res_dep_ok = client.post(
                f"/api/v2/expert/domains/{slug}/concepts/{c_root}/deprecate",
                headers=headers,
                json={"rewire_edges": {c_child: [], c_extra: []}, "reason": "Rewired child to root"},
            )
            assert res_dep_ok.status_code == 200, res_dep_ok.text
            assert res_dep_ok.json()["lifecycle_status"] == "archived"

            with SessionLocal() as db:
                kept = db.get(UserNodeCompetencyModel, (learner_id, c_root))
                assert kept is not None
                assert kept.depth_level_norm == 0.75
    finally:
        _cleanup()


def test_expert_goal_blueprints_copilot_and_cohort_hotspots() -> None:
    """Expert CRUD Goal Blueprints, AI Authoring Copilot fallback & Cohort Failure Hotspots."""
    bp_slug = f"bp_stage2_{uuid.uuid4().hex[:6]}"
    with TestClient(app) as client:
        headers = _login(client, "expert", "PlumoraDemo#2026", "expert")

        res_list = client.get("/api/v2/expert/goal-blueprints", headers=headers)
        assert res_list.status_code == 200
        assert res_list.json()["total"] >= 1

        res_create = client.post(
            "/api/v2/expert/goal-blueprints",
            headers=headers,
            json={
                "slug": bp_slug,
                "title": "Distributed Caching Specialist",
                "description": "Focus on caching & API gateways",
                "target_role": "Backend Engineer",
                "primary_domain_slug": "backend",
                "goal_nodes": ["net-internet"],
                "default_weekly_minutes": 240,
                "is_published": True,
            },
        )
        assert res_create.status_code == 201, res_create.text
        created = res_create.json()
        assert "net-internet" in created["goal_subgraph_slugs"]
        assert created["goal_subgraph_count"] >= 1

        res_copilot = client.post(
            "/api/v2/expert/copilot/draft-concept",
            headers=headers,
            json={
                "domain_slug": "backend",
                "sdlc_cluster": "backend",
                "title": "Idempotency Keys in Payment APIs",
                "tier": 3,
            },
        )
        assert res_copilot.status_code == 200, res_copilot.text
        cop = res_copilot.json()
        assert cop["requires_expert_review"] is True
        assert "lesson_markdown" in cop["draft"]
        assert "diagram_dsl_json" in cop["draft"]
        assert len(cop["draft"]["questions"]) >= 2

        # Copilot generated Engineering Lab MUST pass real Dual Sandbox Dry-Run (no forbidden builtins)
        lab = cop["draft"]["engineering_lab"]
        res_dry = client.post(
            "/api/v2/expert/code-challenges/dry-run",
            headers=headers,
            json={
                "title": lab["title"],
                "language": lab["language"],
                "prompt": lab["prompt"],
                "buggy_starter_code": lab["buggy_starter_code"],
                "solution_code": lab["solution_code"],
                "test_cases": lab["test_cases"],
                "timeout_ms": 2000,
                "memory_limit_mb": 128,
            },
        )
        assert res_dry.status_code == 200, res_dry.text
        assert res_dry.json()["verified"] is True

        res_cohort = client.get("/api/v2/expert/analytics/cohort?domain_slug=backend", headers=headers)
        assert res_cohort.status_code == 200
        assert "failure_hotspots" in res_cohort.json()

        with SessionLocal() as db:
            bp = db.get(SeGoalBlueprintModel, bp_slug)
            if bp is not None:
                db.delete(bp)
                db.commit()


def test_admin_4layer_rl_inspector_sanity_checks_llm_pilot_and_rbac() -> None:
    """Verify 4-layer RL analytics, Policy Inspector +30d sync, 3 Sanity Checks, LLM Monitor, Pilot Export & RBAC."""
    with TestClient(app) as client:
        admin_headers = _login(client, "admin", "PlumoraDemo#2026", "admin")

        # 1. 4-layer RL Observability + dynamic domains
        res_rl = client.get("/api/v2/admin/rl-analytics", headers=admin_headers)
        assert res_rl.status_code == 200, res_rl.text
        rl_data = res_rl.json()
        for key in (
            "unmasked_policy_accuracy",
            "guardrail_real_intervention_rate",
            "zpd_distribution",
            "available_domains",
            "training_data_quality_gate_status",
        ):
            assert key in rl_data
        assert len(rl_data["available_domains"]) >= 5

        # 2. Policy Inspector What-If +30d & guarded_probs argmax == selected_action
        with TestClient(app) as tmp_client:
            tmp_uid, _ = _register_temp_learner(tmp_client)
            learner_id = str(tmp_uid)

        res_insp_0 = client.post(
            "/api/v2/admin/online-rl/policy-inspect",
            headers=admin_headers,
            json={"domain_slug": "backend", "user_id": learner_id, "simulated_time_offset_days": 0.0},
        )
        assert res_insp_0.status_code == 200, res_insp_0.text
        insp_0 = res_insp_0.json()
        assert "value_estimate_v" in insp_0
        sel = insp_0["selected_action"]
        sel_node = insp_0["nodes"][sel["node_idx"]]
        sel_prob = sel_node["guarded_probs"][sel["learning_mode"]]
        max_prob = max(
            p for n in insp_0["nodes"] for p in n["guarded_probs"].values()
        )
        assert abs(sel_prob - max_prob) <= 1e-4

        res_insp_30 = client.post(
            "/api/v2/admin/online-rl/policy-inspect",
            headers=admin_headers,
            json={"domain_slug": "backend", "user_id": learner_id, "simulated_time_offset_days": 30.0},
        )
        assert res_insp_30.status_code == 200

        # 3. 5 Pedagogical Sanity Checks (v6.1)
        res_sanity = client.post(
            "/api/v2/admin/policy-inspector/sanity-checks",
            headers=admin_headers,
            json={"domain_slug": "backend"},
        )
        assert res_sanity.status_code == 200, res_sanity.text
        sanity = res_sanity.json()
        assert sanity["total_checks"] == 5
        assert len(sanity["checks"]) == 5

        # 4. Shared LLM Gateway runtime config check (never exposes API keys; admin llm-monitor route removed)
        from app.shared.llm_gateway import SharedLlmGatewayAdapter

        rt_health = SharedLlmGatewayAdapter.get_runtime_health()
        assert "configured" in rt_health and "circuit_open" in rt_health
        assert client.get("/api/v2/admin/llm-monitor", headers=admin_headers).status_code == 404

        # 5. Admin Users / RBAC + Pilot Study separation + CSV/JSON Export
        uname = f"pilot_{uuid.uuid4().hex[:6]}"
        with TestClient(app) as learner_client:
            reg = learner_client.post(
                "/api/v1/auth/register",
                json={"username": uname, "display_name": "Pilot Friend", "password": "PilotUser123!"},
            )
            assert reg.status_code == 201
            new_uid = reg.json()["user"]["id"]

        res_users = client.get("/api/v2/admin/users", headers=admin_headers)
        assert res_users.status_code == 200
        assert any(u["id"] == new_uid for u in res_users.json()["users"])

        # Server-side search filter (?q=) accurately finds accounts by username or display_name
        res_search_admin = client.get("/api/v2/admin/users?q=admin", headers=admin_headers)
        assert res_search_admin.status_code == 200
        search_payload = res_search_admin.json()
        assert search_payload["total"] >= 1
        assert any(u["username"] == "admin" for u in search_payload["users"])
        res_search_pilot = client.get(f"/api/v2/admin/users?q={uname}", headers=admin_headers)
        assert res_search_pilot.status_code == 200
        assert res_search_pilot.json()["total"] == 1
        assert res_search_pilot.json()["users"][0]["id"] == new_uid

        # Promote new user to cohort_type='pilot'
        res_patch = client.patch(
            f"/api/v2/admin/users/{new_uid}",
            headers=admin_headers,
            json={"cohort_type": "pilot", "reason": "Enrolled in N=5-10 Pilot Study"},
        )
        assert res_patch.status_code == 200
        assert res_patch.json()["user"]["cohort_type"] == "pilot"

        # Pilot summary & CSV export include new pilot user
        res_pilot = client.get("/api/v2/admin/pilot/summary", headers=admin_headers)
        assert res_pilot.status_code == 200
        assert res_pilot.json()["pilot_users_count"] >= 1
        assert any(c["username"] == uname for c in res_pilot.json()["case_studies"])

        res_csv = client.get("/api/v2/admin/pilot/export?format=csv", headers=admin_headers)
        assert res_csv.status_code == 200
        assert "text/csv" in res_csv.headers["content-type"]
        assert uname in res_csv.text

        # Deactivate user -> login must be denied 403 ACCOUNT_DISABLED
        res_disable = client.patch(
            f"/api/v2/admin/users/{new_uid}",
            headers=admin_headers,
            json={"is_active": False, "reason": "Test deactivation"},
        )
        assert res_disable.status_code == 200
        res_login_disabled = client.post(
            "/api/v1/auth/login",
            json={"username": uname, "password": "PilotUser123!", "portal": "learner"},
        )
        assert res_login_disabled.status_code == 403
        assert res_login_disabled.json()["error_code"] == "ACCOUNT_DISABLED"

        # Self-deactivation guard for admin
        me_admin = client.get("/api/v1/auth/me", headers=admin_headers).json()
        res_self = client.patch(
            f"/api/v2/admin/users/{me_admin['id']}",
            headers=admin_headers,
            json={"is_active": False, "reason": "Should fail"},
        )
        assert res_self.status_code == 422
        assert res_self.json()["detail"]["error_code"] == "SELF_DEACTIVATION_FORBIDDEN"


def test_api_gateway_routing_and_redis_rate_limit_config() -> None:
    """Verify /api/v2/admin/users routes to AUTH_URL and docker-compose wires REDIS_URL to api-gateway."""
    assert _resolve_upstream("/api/v2/admin/users") == AUTH_URL
    assert _resolve_upstream("/api/v2/admin/users/1234") == AUTH_URL

    compose_path = Path(__file__).resolve().parents[2] / "docker-compose.yml"
    compose_text = compose_path.read_text(encoding="utf-8")
    gw_section = compose_text.split("api-gateway:", 1)[1].split("frontend:", 1)[0]
    assert "REDIS_URL: redis://redis:6379/0" in gw_section
