"""Tests for v12.0 WP-5: SE Adaptive sticky preferred_cluster_slug & 33/33 auto-advance (AC-V12.0-09)."""

from __future__ import annotations

from app.modules.recommendation.services.se_adaptive_helper import (
    CORE_SPINE_SLUGS,
    resolve_se_adaptive_goals_and_phase,
)
from app.shared.contracts.dtos import ConceptNodeDTO, UserNodeCompetencyDTO


def _build_se_nodes() -> list[ConceptNodeDTO]:
    nodes: list[ConceptNodeDTO] = []
    idx = 0
    for slug in CORE_SPINE_SLUGS:
        nodes.append(
            ConceptNodeDTO(
                domain_slug="backend",
                concept_slug=slug,
                node_idx=idx,
                title=slug,
                tier=1,
                sdlc_cluster="core",
                is_shared=True,
                has_code_challenge=True,
            )
        )
        idx += 1
    for cluster in ("backend", "frontend", "devops", "data_engineering", "testing_qa"):
        for k in range(2):
            nodes.append(
                ConceptNodeDTO(
                    domain_slug=cluster,
                    concept_slug=f"{cluster}-c{k}",
                    node_idx=idx,
                    title=f"{cluster} {k}",
                    tier=2 + k,
                    sdlc_cluster=cluster,
                    has_code_challenge=True,
                )
            )
            idx += 1
    return nodes


def _core_mastered_comp() -> dict[str, UserNodeCompetencyDTO]:
    return {
        slug: UserNodeCompetencyDTO(concept_slug=slug, depth_level_norm=1.0, highest_verified_tier=5)
        for slug in CORE_SPINE_SLUGS
    }


def test_preferred_cluster_stays_sticky_and_auto_advances_when_completed() -> None:
    nodes = _build_se_nodes()
    comp = _core_mastered_comp()
    rates = {"backend": 0.5, "frontend": 0.6, "devops": 0.4, "data_engineering": 0.4, "testing_qa": 0.5}

    # Explicitly pin backend even though frontend has higher rate -> sticks to backend
    goals, phase, rec_cluster = resolve_se_adaptive_goals_and_phase(
        nodes, comp, rates, preferred_cluster_slug="backend"
    )
    assert phase == "specialization"
    assert rec_cluster == "backend"
    assert goals is not None and "backend-c0" in goals and "frontend-c0" not in goals

    # Finish backend 100% -> automatically advances to next highest incomplete branch (frontend)
    comp["backend-c0"] = UserNodeCompetencyDTO(concept_slug="backend-c0", depth_level_norm=1.0, highest_verified_tier=5)
    comp["backend-c1"] = UserNodeCompetencyDTO(concept_slug="backend-c1", depth_level_norm=1.0, highest_verified_tier=5)
    goals2, phase2, rec_cluster2 = resolve_se_adaptive_goals_and_phase(
        nodes, comp, rates, preferred_cluster_slug="backend"
    )
    assert phase2 == "specialization"
    assert rec_cluster2 == "frontend"
    assert goals2 is not None and "frontend-c0" in goals2


def test_tie_break_prefers_canonical_order_instead_of_reverse_alphabetical() -> None:
    nodes = _build_se_nodes()
    comp = _core_mastered_comp()
    comp["backend-c0"] = UserNodeCompetencyDTO(concept_slug="backend-c0", depth_level_norm=0.5)
    comp["testing_qa-c0"] = UserNodeCompetencyDTO(concept_slug="testing_qa-c0", depth_level_norm=0.5)
    tied_rates = {c: 0.5 for c in ("backend", "frontend", "devops", "data_engineering", "testing_qa")}

    _goals, _phase, rec_cluster = resolve_se_adaptive_goals_and_phase(
        nodes, comp, tied_rates, preferred_cluster_slug=None
    )
    assert rec_cluster == "backend"
