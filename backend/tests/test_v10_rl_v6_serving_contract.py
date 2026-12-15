"""Behavioral tests for v10.0 Backend 14-dim RL Serving Telemetry & 4/4 Sanity Checks."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import numpy as np
import pytest
from plumora_rl.domain import NODE_FEAT_DIM, NodeFeatureIdx
from plumora_rl.inference import NumpyGnnPredictor
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.db.models  # noqa: F401
from app.db.base import Base
from app.db.models import (
    AttemptRecordModel,
    RecommendationLogModel,
    UserModel,
)
from app.modules.recommendation.service_v2 import (
    build_domain_graph_observation,
    recommend_gnn_ppo_v2,
)
from app.modules.recommendation.services.feature_store import (
    compute_live_cluster_and_fatigue_signals,
)
from app.modules.recommendation.services.rl_diagnostics import run_policy_sanity_checks
from app.shared.contracts.dtos import (
    ConceptBundleDTO,
    ConceptNodeDTO,
    DomainTopologyDTO,
    UserCompetencySnapshotDTO,
    UserNodeCompetencyDTO,
)
from app.shared.contracts.ports import CompetencyReaderPort, ContentCatalogPort


class _StaticCatalogPort(ContentCatalogPort):
    def __init__(self, topology: DomainTopologyDTO) -> None:
        self._topo = topology

    def get_domain_topology(self, domain_slug: str) -> DomainTopologyDTO | None:
        return self._topo if domain_slug == self._topo.domain_slug else None

    def get_concept_bundle(self, concept_slug: str) -> ConceptBundleDTO | None:
        _ = concept_slug
        return None

    def find_question_concept_slug(self, question_id: uuid.UUID) -> str | None:
        _ = question_id
        return None


class _StaticCompPort(CompetencyReaderPort):
    def get_user_competency_snapshot(self, user_id: uuid.UUID) -> UserCompetencySnapshotDTO:
        return UserCompetencySnapshotDTO(user_id=user_id, competencies=(), state_version=1)


def _sample_topology() -> DomainTopologyDTO:
    return DomainTopologyDTO(
        domain_slug="backend",
        title="Backend Engineering",
        graph_version=1,
        nodes=(
            ConceptNodeDTO(
                concept_slug="net-internet",
                domain_slug="backend",
                node_idx=0,
                title="Internet",
                tier=1,
                prerequisites=(),
                is_shared=True,
                has_code_challenge=True,
            ),
            ConceptNodeDTO(
                concept_slug="db-transactions",
                domain_slug="backend",
                node_idx=1,
                title="Transactions",
                tier=2,
                prerequisites=("net-internet",),
                is_shared=False,
                has_code_challenge=True,
            ),
            ConceptNodeDTO(
                concept_slug="fe-dom-events",
                domain_slug="backend",
                node_idx=2,
                title="DOM",
                tier=1,
                prerequisites=(),
                is_shared=False,
                has_code_challenge=True,
            ),
        ),
    )


def _deterministic_14dim_predictor() -> NumpyGnnPredictor:
    rng = np.random.default_rng(7)
    h = 64
    w: dict[str, np.ndarray] = {
        "input_proj__weight": rng.normal(0.0, 0.15, size=(h, NODE_FEAT_DIM)).astype(np.float32),
        "input_proj__bias": np.zeros(h, dtype=np.float32),
        "actor_head__0__weight": rng.normal(0.0, 0.15, size=(h, h * 2)).astype(np.float32),
        "actor_head__0__bias": np.zeros(h, dtype=np.float32),
        "actor_head__2__weight": rng.normal(0.0, 0.15, size=(4, h)).astype(np.float32),
        "actor_head__2__bias": np.zeros(4, dtype=np.float32),
        "critic_head__0__weight": rng.normal(0.0, 0.15, size=(h, h)).astype(np.float32),
        "critic_head__0__bias": np.zeros(h, dtype=np.float32),
        "critic_head__2__weight": rng.normal(0.0, 0.15, size=(1, h)).astype(np.float32),
        "critic_head__2__bias": np.array([1.25], dtype=np.float32),
    }
    for idx in range(3):
        p = f"layers__{idx}"
        w[f"{p}__w_self__weight"] = np.eye(h, dtype=np.float32) * 0.25
        w[f"{p}__w_self__bias"] = np.zeros(h, dtype=np.float32)
        w[f"{p}__w_prereq__weight"] = np.eye(h, dtype=np.float32) * 0.15
        w[f"{p}__w_dep__weight"] = np.eye(h, dtype=np.float32) * 0.15
        w[f"{p}__res_gate"] = np.zeros(h, dtype=np.float32)
        w[f"{p}__norm__weight"] = np.ones(h, dtype=np.float32)
        w[f"{p}__norm__bias"] = np.zeros(h, dtype=np.float32)
    return NumpyGnnPredictor("sha-v6-test-0001", w)


def test_v10_live_14dim_serving_and_recommendation_log_telemetry(monkeypatch: pytest.MonkeyPatch) -> None:
    """Backend serves 14-dim observation & records behavior_prob, predicted_value_v, and policy_entropy."""
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    SessionLocal = sessionmaker(bind=engine)
    topo = _sample_topology()
    predictor = _deterministic_14dim_predictor()

    with SessionLocal() as db:
        user_id = uuid.uuid4()
        db.add(
            UserModel(
                id=user_id,
                username="v6_tester",
                display_name="V6 Tester",
                password_hash="hash",
                role="learner",
            )
        )
        t0 = datetime.now(UTC) - timedelta(minutes=10)
        for i in range(4):
            db.add(
                AttemptRecordModel(
                    id=uuid.uuid4(),
                    user_id=user_id,
                    submission_id=uuid.uuid4(),
                    concept_slug="db-transactions",
                    attempt_type="quiz",
                    question_or_challenge_id=uuid.uuid4(),
                    step_score=0.25,
                    passed=False,
                    grader_source="rule",
                    response_json={},
                    created_at=t0 + timedelta(minutes=i),
                )
            )
        db.commit()

        rates, _attempt_counts, fatigue = compute_live_cluster_and_fatigue_signals(db, user_id, topo)
        assert fatigue == 1.0
        # db-transactions had 4 fails -> Laplace (0+1)/(4+2) = 1/6
        assert abs(rates["db-transactions"] - (1.0 / 6.0)) < 1e-4
        # unattempted frontend cluster keeps neutral prior 0.5
        assert rates["fe-dom-events"] == 0.5

        obs = build_domain_graph_observation(
            topo,
            {"net-internet": UserNodeCompetencyDTO(concept_slug="net-internet", depth_level_norm=0.75, peak_depth_level_norm=0.75, depth_label="conceptual", confidence=0.8, stability_s=3.0)},
            cluster_pass_rates=rates,
            session_fatigue_signal=fatigue,
        )
        assert obs.node_features.shape == (3, 14)
        assert abs(float(obs.node_features[1, NodeFeatureIdx.CLUSTER_PASS_RATE]) - (1.0 / 6.0)) < 1e-4
        assert abs(float(obs.node_features[1, NodeFeatureIdx.SESSION_FATIGUE_SIGNAL]) - 1.0) < 1e-6

        monkeypatch.setattr(
            "app.modules.recommendation.service_v2.load_verified_gnn_checkpoint",
            lambda **kwargs: predictor,
        )
        monkeypatch.setattr(
            "app.modules.recommendation.service_v2._get_active_model_meta",
            lambda _db: None,
        )

        resp = recommend_gnn_ppo_v2(
            db,
            user_id,
            "backend",
            content_port=_StaticCatalogPort(topo),
            competency_port=_StaticCompPort(),
        )
        assert resp.recommended_action is not None
        assert len(resp.node_features_snapshot) == 3
        assert len(resp.node_features_snapshot[0]) == 14
        assert 0.0 < resp.behavior_prob <= 1.0
        assert resp.policy_entropy >= 0.0
        assert isinstance(resp.predicted_value_v, float)

        log_row = db.scalars(
            select(RecommendationLogModel).where(RecommendationLogModel.user_id == user_id)
        ).first()
        assert log_row is not None
        assert abs(float(log_row.behavior_prob) - resp.behavior_prob) < 1e-4
        assert abs(float(log_row.predicted_value_v) - resp.predicted_value_v) < 1e-3

        monkeypatch.setattr(
            "app.modules.recommendation.services.rl_diagnostics.load_verified_gnn_checkpoint",
            lambda **kwargs: predictor,
        )
        monkeypatch.setattr(
            "app.modules.recommendation.services.rl_diagnostics.get_content_catalog_port",
            lambda _db: _StaticCatalogPort(topo),
        )
        sanity = run_policy_sanity_checks(db, domain_slug="backend")
        assert sanity["total_checks"] == 5
        assert [c["id"] for c in sanity["checks"]][-1] == "placement_cleared_depth50_probe_guard"

        from app.modules.recommendation.services.model_registry import get_online_rl_status

        rl_status = get_online_rl_status(db)
        assert rl_status.active_model is not None
        assert rl_status.active_model.version_tag == "gnn_ppo_v6_1_base"
        assert rl_status.benchmark_report is not None
        assert rl_status.benchmark_report.get("checkpoint_file") == "gnn_ppo_v6_1_base.zip"
