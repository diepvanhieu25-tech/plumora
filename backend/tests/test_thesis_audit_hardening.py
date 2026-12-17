"""Behavioral tests for thesis audit hardening in Online RL & internal LLM logging."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import patch

from fastapi.testclient import TestClient
from plumora_rl.inference import NumpyGnnPredictor
from sqlalchemy import delete, select

from app.core.config import REPO_ROOT
from app.db.models import LlmUsageLogModel, RlExperienceBufferModel, SessionLocal
from app.main import app
from app.modules.auth.security import create_internal_service_token
from app.shared.llm_gateway import LlmGatewayCallResult, SharedLlmGatewayAdapter


def test_internal_llm_usage_endpoint_auth_and_persistence() -> None:
    """POST /api/v2/internal/llm-usage enforces X-Service-Token and persists telemetry."""
    marker = f"audit_test_{uuid.uuid4().hex[:8]}"
    with TestClient(app) as client:
        unauth = client.post(
            "/api/v2/internal/llm-usage",
            json={
                "caller_feature": marker,
                "model_name": "gemini-3.8-flash",
                "status": "llm_ok",
                "latency_ms": 120,
                "tokens_total": 450,
            },
        )
        assert unauth.status_code in (401, 403)

        svc_token = create_internal_service_token("assessment-grader-service")
        ok_resp = client.post(
            "/api/v2/internal/llm-usage",
            headers={"X-Service-Token": svc_token},
            json={
                "caller_feature": marker,
                "model_name": "gemini-3.8-flash",
                "status": "llm_ok",
                "latency_ms": 120,
                "tokens_total": 450,
            },
        )
        assert ok_resp.status_code == 200
        assert ok_resp.json() == {"recorded": True}

    with SessionLocal() as db:
        row = db.scalars(
            select(LlmUsageLogModel).where(LlmUsageLogModel.caller_feature == marker)
        ).first()
        assert row is not None
        assert row.model_name == "gemini-3.8-flash"
        assert row.tokens_total == 450
        db.execute(delete(LlmUsageLogModel).where(LlmUsageLogModel.caller_feature == marker))
        db.commit()


def test_llm_gateway_forwards_usage_internally_when_db_unavailable() -> None:
    """When db=None (isolated caller without rec_ai_svc write access), forward usage via REST."""
    gw = SharedLlmGatewayAdapter()
    res = LlmGatewayCallResult(
        ok=True,
        payload={"ok": True},
        model_name="gemini-3.8-flash",
        status="llm_ok",
        latency_ms=85,
        tokens_total=300,
    )
    with patch(
        "app.shared.events.internal_client.record_llm_usage_internal",
        return_value=True,
    ) as mock_fwd:
        gw._record_usage_safe(None, "essay_grader", res)
        mock_fwd.assert_called_once_with(
            caller_feature="essay_grader",
            model_name="gemini-3.8-flash",
            status="llm_ok",
            latency_ms=85,
            tokens_total=300,
        )


def test_build_transition_tensors_respects_stored_goal_mastered() -> None:
    """_build_transition_tensors preserves stored goal_mastered=True even when partial graph depth < 1.0."""
    from app.modules.recommendation.services.online_rl import _build_transition_tensors
    from app.modules.recommendation.services.online_rl_eval import _load_domain_topology_for_rl

    with SessionLocal() as db:
        node_order, *_ = _load_domain_topology_for_rl(db, "frontend")
        nodes = [
            {"features": [0.0] * 14}
            for _ in node_order
        ]
        sample: dict[str, Any] = {
            "domain_slug": "frontend",
            "concept_slug": node_order[0],
            "action_mode": "Deep_Probe",
            "reward": 12.5,
            "goal_mastered": True,
            "obs_before_json": {"node_order": node_order, "nodes": nodes},
            "obs_after_json": {"node_order": node_order, "nodes": nodes},
        }
        built = _build_transition_tensors(db, [sample])
        transitions = built["transitions"]
        assert len(transitions) == 1
        assert transitions[0].done is True


def test_online_rl_eval_rollout_uses_full_14dim_policy_guardrail() -> None:
    """200-episode rollout helper runs 14-dim PolicyGuardrailStrategy with zero masked violations."""
    from app.modules.recommendation.services.online_rl_eval import (
        _load_domain_topology_for_rl,
        _rollout_policy_eval_on_topologies,
    )

    ckpt_path = REPO_ROOT / "rl" / "artifacts" / "gnn_ppo_v6_1_base.zip"
    pred = NumpyGnnPredictor.from_checkpoint_zip(ckpt_path)
    with SessionLocal() as db:
        node_order, adj_in, adj_out, _ei, tiers, prereqs = _load_domain_topology_for_rl(
            db, "frontend"
        )
    mean_rew, unmasked_rate, masked_rate, domains = _rollout_policy_eval_on_topologies(
        pred,
        [("frontend", node_order, adj_in, adj_out, tiers, prereqs)],
        episodes=6,
        seed=2026,
    )
    assert domains == ["frontend"]
    assert masked_rate == 0.0
    assert 0.0 <= unmasked_rate < 0.05
    assert isinstance(mean_rew, float)


def test_micro_batch_homogeneous_filter_fills_batch_despite_stale_versions() -> None:
    """Stale graph_version rows mixed at top of buffer do not shrink homogeneous batch below batch_size."""
    from app.modules.recommendation.admin_schemas import MicroBatchTrainRequest
    from app.modules.recommendation.services.online_rl import run_micro_batch_online_rl
    from app.modules.recommendation.services.online_rl_eval import _load_domain_topology_for_rl

    uid = uuid.uuid4()
    now = datetime.now(UTC)
    with SessionLocal() as db:
        node_order, *_ = _load_domain_topology_for_rl(db, "frontend")
        nodes = [{"features": [0.0] * 14} for _ in node_order]
        obs = {"node_order": node_order, "nodes": nodes}
        # Insert 3 rows at gv=2 (newest-ish) and 2 rows at gv=1 interleaved
        specs = [(2, 0), (1, 1), (2, 2), (1, 3), (2, 4)]
        for gv, offset_s in specs:
            db.add(
                RlExperienceBufferModel(
                    id=uuid.uuid4(),
                    event_id=uuid.uuid4(),
                    user_id=uid,
                    domain_slug="frontend",
                    concept_slug=node_order[0],
                    action_mode="Learn_New",
                    reward=1.0,
                    graph_version=gv,
                    content_version=1,
                    cohort_type="pilot",
                    obs_before_json=obs,
                    obs_after_json=obs,
                    created_at=now + timedelta(seconds=offset_s),
                )
            )
        db.commit()

    captured: dict[str, int] = {}

    def _fake_derive(
        db: Any,
        base_ckpt_path: Any,
        version_tag: str,
        mean_buf_reward: float,
        samples: list[Any] | None = None,
        **kwargs: Any,
    ) -> tuple[str, str, dict[str, Any]]:
        captured["count"] = len(samples or [])
        return (
            "rl/artifacts/gnn_ppo_v6_1_base.zip",
            "0" * 64,
            {
                "eval_episodes": 200,
                "domains_evaluated": ["frontend"],
                "candidate_mean_reward": 50.0,
                "active_mean_reward": 50.0,
                "reward_delta": 0.0,
                "reward_ratio": 1.0,
                "kl_divergence": 0.001,
                "unmasked_invalid_rate": 0.0,
                "guardrail_violations": 0.0,
            },
        )

    with SessionLocal() as db:
        with patch(
            "app.modules.recommendation.services.online_rl._derive_candidate_checkpoint",
            side_effect=_fake_derive,
        ):
            res = run_micro_batch_online_rl(
                db, MicroBatchTrainRequest(batch_size=3, kl_target_max=0.02)
            )
            assert res["safety_eval"]["gate_verdict"] == "PASSED"
            assert captured["count"] == 3
        db.execute(delete(RlExperienceBufferModel).where(RlExperienceBufferModel.user_id == uid))
        db.commit()
