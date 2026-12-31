"""Tests for v12.0 WP-3: Natural context-aware PedagogicalRationaleBuilder (AC-V12.0-05)."""

from __future__ import annotations

from plumora_rl.domain import LearningMode

from app.modules.recommendation.rationale_builder import PedagogicalRationaleBuilder
from app.shared.contracts.dtos import ConceptNodeDTO, UserNodeCompetencyDTO


def _nodes() -> list[ConceptNodeDTO]:
    return [
        ConceptNodeDTO(
            domain_slug="backend",
            concept_slug="net-internet",
            node_idx=0,
            title="Cơ chế Internet",
            tier=1,
            sdlc_cluster="core",
            has_code_challenge=True,
        ),
        ConceptNodeDTO(
            domain_slug="backend",
            concept_slug="web-http",
            node_idx=1,
            title="Giao thức HTTP",
            tier=1,
            sdlc_cluster="core",
            prerequisites=("net-internet",),
            has_code_challenge=True,
        ),
        ConceptNodeDTO(
            domain_slug="backend",
            concept_slug="api-rest",
            node_idx=2,
            title="Thiết kế REST API",
            tier=2,
            sdlc_cluster="backend",
            prerequisites=("web-http",),
            has_code_challenge=True,
        ),
        ConceptNodeDTO(
            domain_slug="backend",
            concept_slug="db-sql",
            node_idx=3,
            title="SQL & RDBMS",
            tier=2,
            sdlc_cluster="backend",
            prerequisites=("web-http",),
            has_code_challenge=True,
        ),
    ]


def test_rationale_varies_naturally_and_reflects_fatigue_and_fail_streak() -> None:
    nodes = _nodes()
    comp_map = {
        "web-http": UserNodeCompetencyDTO(
            concept_slug="web-http",
            depth_level_norm=0.5,
            fail_streak=2,
        )
    }
    normal_reason = PedagogicalRationaleBuilder.build_reason(
        target_node=nodes[1],
        mode=LearningMode.DEEP_PROBE,
        all_nodes=nodes,
        comp_map={"web-http": UserNodeCompetencyDTO(concept_slug="web-http", depth_level_norm=0.5)},
        retention=0.92,
    )
    fatigued_reason = PedagogicalRationaleBuilder.build_reason(
        target_node=nodes[0],
        mode=LearningMode.LEARN_NEW,
        all_nodes=nodes,
        comp_map={},
        retention=1.0,
        session_fatigue_signal=0.65,
    )
    streak_reason = PedagogicalRationaleBuilder.build_reason(
        target_node=nodes[1],
        mode=LearningMode.DEEP_PROBE,
        all_nodes=nodes,
        comp_map=comp_map,
        retention=0.9,
        fail_streak=2,
    )

    assert fatigued_reason != normal_reason
    assert "Plumi" in fatigued_reason
    assert "mấy lượt" in streak_reason.lower() or "chậm lại" in streak_reason.lower()


def test_decision_factors_surface_distinct_rl_signals_without_repeating_reason() -> None:
    nodes = _nodes()
    factors = PedagogicalRationaleBuilder.build_decision_factors(
        target_node=nodes[1],
        mode=LearningMode.DEEP_PROBE,
        all_nodes=nodes,
        comp_map={"web-http": UserNodeCompetencyDTO(concept_slug="web-http", depth_level_norm=0.5)},
        retention=0.88,
        session_fatigue_signal=0.6,
        cluster_pass_rate=0.72,
        guardrail_applied=True,
    )
    assert len(factors) == 3
    joined = " | ".join(factors)
    assert "ZPD" in joined or "mỏi" in joined
    assert "bản lề" in joined or "2 chủ đề" in joined
    assert "an toàn" in joined or "tiên quyết" in joined


def test_goal_summary_differentiates_same_concept_stages() -> None:
    _, s1 = PedagogicalRationaleBuilder.goal_summary_for_mode(
        LearningMode.LEARN_NEW, step_order=1, same_as_prev=False
    )
    _, s2 = PedagogicalRationaleBuilder.goal_summary_for_mode(
        LearningMode.DEEP_PROBE, step_order=2, same_as_prev=True
    )
    _, s3 = PedagogicalRationaleBuilder.goal_summary_for_mode(
        LearningMode.CODE_PRACTICE, step_order=3, same_as_prev=True
    )
    assert s1 != s2 != s3
    assert "Chặng nối tiếp" in s2
    assert "Chặng chốt" in s3
