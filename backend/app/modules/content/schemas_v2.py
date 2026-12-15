"""Pydantic schemas for Multi-Domain Knowledge Graph endpoints."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field


class DomainUserSummary(BaseModel):
    """Per-domain user competency summary across 4 depth levels + Ebbinghaus review count."""

    surface_count: int
    applied_count: int
    deep_count: int
    mastery_count: int
    needs_review_count: int
    placement_completed: bool


class DomainListItem(BaseModel):
    """Summary card for a Knowledge Graph domain."""

    slug: str
    title: str
    description: str
    total_nodes: int
    shared_nodes_count: int
    graph_version: int
    user_summary: DomainUserSummary


class DueReviewItemOut(BaseModel):
    """Urgent Ebbinghaus due-review item for Hub companion card."""

    domain_slug: str
    concept_slug: str
    title: str
    retention_ebbinghaus: float


class DomainsListResponse(BaseModel):
    """Response for GET /api/v2/domains with deduplicated cross-domain unique concept counts."""

    domains: list[DomainListItem]
    unique_concepts_total: int = 0
    unique_learned_total: int = 0
    unique_proficient_total: int = 0
    unique_mastery_total: int = 0
    unique_needs_review_total: int = 0
    avg_retention_ebbinghaus: float | None = None
    due_review_items: list[DueReviewItemOut] = Field(default_factory=list)


class SeGoalBlueprintItem(BaseModel):
    """Curated Software Engineer goal blueprint item."""

    slug: str
    title: str
    description: str
    target_role: str
    primary_domain_slug: str
    path_mode: str = "focused_domain"
    goal_nodes: list[str]
    default_weekly_minutes: int


class SeGoalBlueprintsResponse(BaseModel):
    """Response for GET /api/v2/goal-blueprints."""

    blueprints: list[SeGoalBlueprintItem]


class DomainRoadmapNode(BaseModel):
    """Node item in GET /api/v2/domains/{slug}/roadmap."""

    node_idx: int
    slug: str
    title: str
    tier: int
    is_shared: bool
    sdlc_cluster: str = "backend"
    prerequisites: list[str]
    prerequisite_titles: list[dict[str, str]] = Field(default_factory=list)
    lesson_markdown: str
    diagram_dsl_json: dict[str, object] | None = None
    depth_level_norm: float
    effective_mastery: float = 0.0
    fail_streak: int = 0
    depth_label: str
    confidence: float
    stability_s: float
    retention_ebbinghaus: float
    is_eligible: bool
    needs_review: bool
    code_practice_score: float
    has_code_challenge: bool = False
    playbook_completed: bool = False
    playbook_explicitly_completed: bool = False
    placement_cleared: bool = False
    highest_verified_tier: int = 0
    last_practiced_at: datetime | None = None
    next_review_due_at: datetime | None = None


class DomainRoadmapResponse(BaseModel):
    """Response for GET /api/v2/domains/{slug}/roadmap."""

    domain_slug: str
    domain_title: str
    graph_version: int
    nodes: list[DomainRoadmapNode]


class ConceptPlaybookDetailResponse(BaseModel):
    """Response for GET /api/v2/domains/{domain_slug}/concepts/{concept_slug}."""

    domain_slug: str
    domain_title: str
    node: DomainRoadmapNode
