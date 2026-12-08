"""Stage 1 (P5-SLICE-1) Behavioral Tests for Plumora v5.0 SE Learning Platform."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app.db.models import (
    AttemptRecordModel,
    DepthQuestionModel,
    GradingRubricModel,
    OutboxEventModel,
    UserNodeCompetencyModel,
)
from app.db.session import SessionLocal
from app.main import app
from app.modules.assessment.rubric_grader import DeterministicRubricGrader, RubricCriterion
from app.modules.recommendation.service_v2 import build_domain_graph_observation
from app.shared.contracts.adapters import get_content_catalog_port
from app.shared.llm_gateway import SharedLlmGatewayAdapter
from tests.playbook_test_helpers import complete_playbook_passing


def _register_learner(client: TestClient, prefix: str) -> tuple[str, dict[str, str]]:
    uname = f"v5_{prefix}_{uuid.uuid4().hex[:8]}"
    res = client.post(
        "/api/v1/auth/register",
        json={"username": uname, "display_name": f"V5 {prefix}", "password": "StrongPass!2026"},
    )
    assert res.status_code == 201
    data = res.json()
    return str(data["user"]["id"]), {"Authorization": f"Bearer {data['access_token']}"}


def test_v5_five_sdlc_domains_33_unique_concepts_and_goal_blueprints() -> None:
    """D-43/D-44/D-61: /api/v2/domains returns 5 SE clusters with 33 deduplicated concepts & 6 Goal Blueprints."""
    with TestClient(app) as client:
        _, headers = _register_learner(client, "catalog")
        doms = client.get("/api/v2/domains", headers=headers)
        assert doms.status_code == 200
        body = doms.json()
        slugs = {d["slug"] for d in body["domains"]}
        assert slugs == {"backend", "frontend", "devops", "data_engineering", "testing_qa"}
        assert body["unique_concepts_total"] == 33

        bps = client.get("/api/v2/goal-blueprints", headers=headers)
        assert bps.status_code == 200
        bp_list = bps.json()["blueprints"]
        assert len(bp_list) == 6
        assert all(bp["goal_nodes"] for bp in bp_list)
        by_slug = {b["slug"]: b for b in bp_list}
        assert by_slug["fresher-se-core"]["path_mode"] == "se_adaptive"
        assert "devops-cloud-sre" in by_slug and by_slug["devops-cloud-sre"]["primary_domain_slug"] == "devops"

        # Activating se_adaptive unlocks all 5 SE clusters without 409 lock and builds cross-domain subgraph
        se_targets = list(by_slug["fresher-se-core"]["goal_nodes"])
        se_put = client.put(
            "/api/v2/domains/backend/learning-path",
            json={
                "goal_type": "target_concept",
                "goal_blueprint_slug": "fresher-se-core",
                "target_concept_slugs": se_targets,
                "weekly_minutes": 240,
            },
            headers=headers,
        )
        assert se_put.status_code == 200
        se_body = se_put.json()
        assert se_body["path_mode"] == "se_adaptive"
        assert len(se_body["goal_subgraph_slugs"]) > 12
        assert {"fe-perf-caching", "k8s-orchestration", "de-data-warehouse", "qa-observability-slo"}.issubset(
            set(se_body["goal_subgraph_slugs"])
        )
        # Depth probe on frontend/devops under se_adaptive MUST NOT trigger 409 DOMAIN_NOT_IN_ACTIVE_GOAL
        from app.db.models import UserNodeCompetencyModel

        uid_res = client.get("/api/v1/auth/me", headers=headers)
        uid_val = uuid.UUID(str(uid_res.json()["id"]))
        with SessionLocal() as db:
            db.add(
                UserNodeCompetencyModel(
                    user_id=uid_val,
                    concept_slug="fe-dom-events",
                    depth_level_norm=0.25,
                    depth_label="Surface",
                    confidence=0.6,
                    stability_s=3.0,
                    playbook_completed_at=datetime.now(UTC),
                    last_practiced_at=datetime.now(UTC),
                )
            )
            db.commit()
        probe_fe = client.post(
            "/api/v2/assessments/start",
            json={"domain_slug": "frontend", "concept_slug": "fe-dom-events", "session_mode": "depth_probe"},
            headers=headers,
        )
        assert probe_fe.status_code == 201


def test_v5_personal_learning_path_and_goal_path_mask() -> None:
    """D-44: PUT/GET learning-path computes ancestor subgraph & wires IS_GOAL_PATH in observation."""
    with TestClient(app) as client:
        _, headers = _register_learner(client, "goalpath")
        put = client.put(
            "/api/v2/domains/data_engineering/learning-path",
            json={
                "goal_type": "target_concept",
                "goal_blueprint_slug": "data-pipeline-reliability",
                "target_concept_slugs": ["de-stream-events"],
                "weekly_minutes": 240,
            },
            headers=headers,
        )
        assert put.status_code == 200
        pbody = put.json()
        assert pbody["goal_type"] == "target_concept"
        assert "de-stream-events" in pbody["goal_subgraph_slugs"]
        assert len(pbody["goal_subgraph_slugs"]) < 8

        with SessionLocal() as db:
            topo = get_content_catalog_port(db).get_domain_topology("data_engineering")
            assert topo is not None
            obs = build_domain_graph_observation(
                topo, {}, goal_target_slugs=["de-stream-events"]
            )
            # Goal path mask must only mark subgraph nodes, not every unrelated node
            goal_col = obs.node_features[:, 7]
            assert 0.0 < float(goal_col.sum()) < float(len(topo.nodes))


def test_v5_diagnostic_placement_unsure_radar_and_zero_rl_pollution() -> None:
    """D-43: Placement supports UNSURE anti-guessing, returns SE radar, and emits 0 RL outbox events."""
    with TestClient(app) as client:
        uid_str, headers = _register_learner(client, "placement")
        start = client.post("/api/v2/domains/testing_qa/placement/start", headers=headers)
        assert start.status_code == 201
        sid = start.json()["session_id"]
        q = start.json()["current_question"]
        assert q is not None

        ans = client.post(
            f"/api/v2/domains/testing_qa/placement/{sid}/answer",
            json={
                "submission_id": str(uuid.uuid4()),
                "question_id": q["question_id"],
                "selected_option": "UNSURE",
            },
            headers=headers,
        )
        assert ans.status_code == 200
        abody = ans.json()
        assert abody["step_passed"] is False
        assert isinstance(abody["se_competency_radar"], dict)

        with SessionLocal() as db:
            evs = db.scalars(
                select(OutboxEventModel).where(OutboxEventModel.event_type == "CompetencyUpdatedEvent")
            ).all()
            user_evs = [e for e in evs if e.payload_json.get("user_id") == uid_str]
            assert len(user_evs) == 0, "Diagnostic Placement must NOT emit RL experience events!"


def test_v5_playbook_micro_check_and_reread_no_reward() -> None:
    """D-45: Playbook strips correct_key from Learner GET, grades micro_checks server-side, and re-reading emits no extra RL reward."""
    from app.db.models import DomainConceptMapModel

    with TestClient(app) as client:
        uid_str, headers = _register_learner(client, "playbook")
        detail = client.get("/api/v2/domains/backend/concepts/net-internet", headers=headers)
        assert detail.status_code == 200
        dsl = detail.json()["node"]["diagram_dsl_json"]
        assert isinstance(dsl, dict) and dsl.get("steps") and dsl.get("micro_checks")
        assert "correct_key" not in dsl["micro_checks"][0]

        with SessionLocal() as db:
            row = db.get(DomainConceptMapModel, ("backend", "net-internet"))
            assert row is not None and isinstance(row.diagram_dsl_json, dict)
            checks = row.diagram_dsl_json["micro_checks"]

        c1 = client.post(
            "/api/v2/domains/backend/concepts/net-internet/playbook/complete",
            json={
                "submission_id": str(uuid.uuid4()),
                "quick_check_answers": [
                    {"question_id": mc["id"], "selected_option": mc["correct_key"]}
                    for mc in checks
                ],
            },
            headers=headers,
        )
        assert c1.status_code == 200
        assert c1.json()["updated_competency"]["depth_level_norm"] == 0.25

        with SessionLocal() as db:
            evs1 = [
                e
                for e in db.scalars(
                    select(OutboxEventModel).where(OutboxEventModel.event_type == "CompetencyUpdatedEvent")
                ).all()
                if e.payload_json.get("user_id") == uid_str
            ]
            assert len(evs1) == 1

        # Re-read with a new submission_id must NOT emit a duplicate RL reward event
        c2 = client.post(
            "/api/v2/domains/backend/concepts/net-internet/playbook/complete",
            json={"submission_id": str(uuid.uuid4())},
            headers=headers,
        )
        assert c2.status_code == 200
        with SessionLocal() as db:
            evs2 = [
                e
                for e in db.scalars(
                    select(OutboxEventModel).where(OutboxEventModel.event_type == "CompetencyUpdatedEvent")
                ).all()
                if e.payload_json.get("user_id") == uid_str
            ]
            assert len(evs2) == 1


def test_v5_depth_probe_positive_reward_telemetry_zpd_and_implicit_review() -> None:
    """D-43/D-45/D-49: Deep Probe emits positive reward (fixing -0.70 bug), logs telemetry, ZPD feedback, and refreshes prereqs."""
    with TestClient(app) as client:
        uid_str, headers = _register_learner(client, "probe")
        uid = uuid.UUID(uid_str)

        # Complete playbook on net-internet (0.25), then run full 5-tier Deep Probe
        complete_playbook_passing(client, "backend", "net-internet", headers=headers)

        st = client.post(
            "/api/v2/assessments/start",
            json={"domain_slug": "backend", "concept_slug": "net-internet", "session_mode": "depth_probe"},
            headers=headers,
        )
        assert st.status_code == 201
        sid = st.json()["session_id"]
        step = st.json()["step_item"]
        last_attempt_id = ""

        while step is not None:
            qid = uuid.UUID(step["question_id"])
            with SessionLocal() as db:
                q_row = db.get(DepthQuestionModel, qid)
                assert q_row is not None
                if q_row.task_type == "mcq":
                    payload = {
                        "submission_id": str(uuid.uuid4()),
                        "question_id": str(qid),
                        "selected_option": q_row.correct_option_key or "A",
                        "latency_ms": 4200,
                        "hint_count": 0,
                    }
                else:
                    rub = db.scalars(
                        select(GradingRubricModel).where(GradingRubricModel.question_id == qid)
                    ).first()
                    ref = rub.reference_explanation if rub else ""
                    kws: list[str] = []
                    if rub:
                        for c in rub.criteria_json:
                            kws.extend(c.get("keywords", []))
                    payload = {
                        "submission_id": str(uuid.uuid4()),
                        "question_id": str(qid),
                        "written_explanation": f"{ref} {' '.join(kws)}".strip(),
                        "latency_ms": 12500,
                        "hint_count": 1,
                    }
            sub = client.post(f"/api/v2/assessments/{sid}/submit", json=payload, headers=headers)
            assert sub.status_code == 200
            sbody = sub.json()
            last_attempt_id = sbody["attempt_id"]
            step = sbody["next_step_item"]

        # Verify positive Deep_Probe reward in outbox (fixing v4 -0.70 bug!)
        with SessionLocal() as db:
            dp_evs = [
                e
                for e in db.scalars(
                    select(OutboxEventModel).where(OutboxEventModel.event_type == "CompetencyUpdatedEvent")
                ).all()
                if e.payload_json.get("user_id") == uid_str
                and e.payload_json.get("action_mode") == "Deep_Probe"
            ]
            assert len(dp_evs) == 1
            assert float(dp_evs[0].payload_json["reward"]) > 0.0

            att = db.get(AttemptRecordModel, uuid.UUID(last_attempt_id))
            assert att is not None and att.latency_ms > 0

        # Submit 1-click Pilot ZPD feedback
        zpd = client.post(
            f"/api/v2/attempts/{last_attempt_id}/zpd-feedback",
            json={"zpd_feedback": "just_right"},
            headers=headers,
        )
        assert zpd.status_code == 200
        assert zpd.json()["zpd_feedback"] == "just_right"

        # Verify Engineering Lab is now unlocked at depth >= 0.75 and reaches 1.00 Mastery
        ch = client.get("/api/v2/concepts/net-internet/code-challenge", headers=headers).json()
        assert ch["lab_type"] in ("pr_audit", "incident_triage", "architecture_debug", "code_fix")
        sol = (
            "def parse_host_port(url: str) -> tuple[str, int]:\n"
            "    cleaned = url.split('://', 1)[-1].split('/', 1)[0]\n"
            "    if ':' in cleaned:\n"
            "        h, p = cleaned.split(':', 1)\n"
            "        return h, int(p)\n"
            "    return cleaned, 443 if url.startswith('https://') else 80\n"
        )
        lab_res = client.post(
            "/api/v2/concepts/net-internet/code-sandbox/submit",
            json={
                "submission_id": str(uuid.uuid4()),
                "challenge_id": ch["challenge_id"],
                "language": "python",
                "source_code": sol,
                "latency_ms": 9000,
            },
            headers=headers,
        )
        assert lab_res.status_code == 200
        assert lab_res.json()["updated_competency"]["depth_level_norm"] == 1.0

        # Verify Implicit DAG Review refreshes prerequisite (net-internet) when child (web-http) is passed
        old_ts = datetime.now(UTC) - timedelta(days=5)
        with SessionLocal() as db:
            db.execute(
                update(UserNodeCompetencyModel)
                .where(
                    UserNodeCompetencyModel.user_id == uid,
                    UserNodeCompetencyModel.concept_slug == "net-internet",
                )
                .values(last_practiced_at=old_ts)
            )
            db.commit()

        from app.modules.assessment.services.telemetry_helpers import apply_implicit_dag_review

        with SessionLocal() as db:
            topo = get_content_catalog_port(db).get_domain_topology("backend")
            assert topo is not None
            child = next(n for n in topo.nodes if n.concept_slug == "web-http")
            refreshed = apply_implicit_dag_review(db, uid, child)
            db.commit()
            assert "net-internet" in refreshed
            p_comp = db.get(UserNodeCompetencyModel, (uid, "net-internet"))
            assert p_comp is not None and p_comp.last_practiced_at is not None
            assert p_comp.last_practiced_at > old_ts


def test_v5_shared_llm_gateway_fallback_and_socratic_hide_keywords() -> None:
    """D-47: SharedLlmGatewayAdapter falls back cleanly without API key, and Socratic coach hides raw keywords."""
    SharedLlmGatewayAdapter.reset_runtime_state()
    gw = SharedLlmGatewayAdapter(timeout_s=1.0)
    res = gw.call_json(
        caller_feature="rubric_grade",
        system_prompt="sys",
        user_payload={"prompt": "test"},
    )
    assert res.ok is False
    assert res.status == "fallback"

    grader = DeterministicRubricGrader()
    _, _, crit_results, source = grader.grade(
        prompt="Explain idempotency in retries.",
        written_explanation="Retries need an idempotency key so duplicate requests do not double-charge.",
        criteria=[
            RubricCriterion(name="Idempotency", weight=0.5, required_keywords=["idempotency", "duplicate"]),
            RubricCriterion(
                name="Storage TTL",
                weight=0.5,
                required_keywords=["redis", "ttl", "outbox"],
                socratic_hint="Think about where keys live and how long they expire.",
            ),
        ],
        reference_explanation="Store idempotency key in Redis with TTL.",
        hide_missing_keywords=True,
    )
    assert source == "deterministic_fallback"
    assert all(len(c.get("missing_keywords", [])) == 0 for c in crit_results)
    assert any(c.get("socratic_hint") for c in crit_results)
