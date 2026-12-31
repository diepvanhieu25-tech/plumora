"""Pure frozen DTOs shared across Bounded Context boundaries (zero SQLAlchemy dependencies)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class StandardErrorDetail(BaseModel):
    """Canonical machine-readable error envelope."""

    model_config = ConfigDict(frozen=True)

    error_code: str
    message: str
    details: dict[str, Any] = Field(default_factory=dict)


class ConceptNodeDTO(BaseModel):
    """Pure concept node metadata within a domain DAG."""

    model_config = ConfigDict(frozen=True)

    domain_slug: str
    concept_slug: str
    node_idx: int
    title: str
    tier: int
    is_shared: bool = False
    sdlc_cluster: str = "backend"
    prerequisites: tuple[str, ...] = ()
    lesson_markdown: str = ""
    diagram_dsl_json: dict[str, Any] | None = None
    implicit_review_weights_json: dict[str, float] = Field(default_factory=dict)
    has_code_challenge: bool = False
    question_tiers_available: tuple[int, ...] = ()


class GradingRubricDTO(BaseModel):
    """Pure structured grading rubric for Tier 3-5 open-ended questions."""

    model_config = ConfigDict(frozen=True)

    question_id: uuid.UUID
    criteria_json: list[dict[str, Any]]
    reference_explanation: str


class DepthQuestionDTO(BaseModel):
    """Pure 5-depth or placement question item."""

    model_config = ConfigDict(frozen=True)

    id: uuid.UUID
    concept_slug: str
    depth_tier: int
    task_type: str
    question_role: str = "depth_probe"
    prompt: str
    options_json: dict[str, str] | None = None
    correct_option_key: str | None = None
    is_placement_eligible: bool = False
    is_active: bool = True
    version: int = 1
    display_order: int = 0
    rubric: GradingRubricDTO | None = None


class CodeChallengeDTO(BaseModel):
    """Pure isolated Code Sandbox / Engineering Lab challenge definition."""

    model_config = ConfigDict(frozen=True)

    id: uuid.UUID
    concept_slug: str
    title: str
    language: str
    lab_type: str = "pr_audit"
    lab_config_json: dict[str, Any] = Field(default_factory=dict)
    prompt: str
    buggy_starter_code: str
    test_cases_json: list[dict[str, Any]]
    timeout_ms: int = 3000
    memory_limit_mb: int = 128
    setup_sql: str | None = None
    is_active: bool = True
    version: int = 1
    display_order: int = 0


class DomainTopologyDTO(BaseModel):
    """Pure domain DAG topology and associated assessment questions."""

    model_config = ConfigDict(frozen=True)

    domain_slug: str
    title: str
    description: str = ""
    graph_version: int = 1
    content_version: int = 1
    nodes: tuple[ConceptNodeDTO, ...] = ()
    questions: tuple[DepthQuestionDTO, ...] = ()


class ConceptBundleDTO(BaseModel):
    """Pure per-concept bundle containing node metadata, questions, rubrics, and code challenge."""

    model_config = ConfigDict(frozen=True)

    node: ConceptNodeDTO
    questions: tuple[DepthQuestionDTO, ...] = ()
    code_challenge: CodeChallengeDTO | None = None


class UserNodeCompetencyDTO(BaseModel):
    """Pure per-node learner competency, behavioral telemetry & Ebbinghaus memory state."""

    model_config = ConfigDict(frozen=True)

    concept_slug: str
    depth_level_norm: float = 0.0
    peak_depth_level_norm: float = 0.0
    effective_mastery: float = 0.0
    uncertainty: float = 1.0
    fail_streak: int = 0
    hint_usage_rate: float = 0.0
    avg_latency_ms: int = 0
    depth_label: str = "Untested / Below Surface"
    confidence: float = 0.0
    stability_s: float = 3.0
    last_practiced_at: datetime | None = None
    playbook_completed_at: datetime | None = None
    code_practice_score: float = 0.0
    placement_cleared: bool = False
    highest_verified_tier: int = 0
    review_snoozed_until: datetime | None = None


class UserCompetencySnapshotDTO(BaseModel):
    """Pure cross-domain competency snapshot for a learner (including state_version, placements & goals)."""

    model_config = ConfigDict(frozen=True)

    user_id: uuid.UUID
    state_version: int = 1
    completed_placement_domains: tuple[str, ...] = ()
    competencies: tuple[UserNodeCompetencyDTO, ...] = ()
    active_goal_domain_slug: str | None = None
    active_goal_path_mode: str = "focused_domain"
    preferred_cluster_slug: str | None = None
    goal_targets_by_domain: dict[str, tuple[str, ...]] = Field(default_factory=dict)
    cluster_pass_rates: dict[str, float] = Field(default_factory=dict)
    cluster_attempt_counts: dict[str, tuple[int, int]] = Field(default_factory=dict)
    session_fatigue_signal: float = 0.0

    def by_slug(self) -> dict[str, UserNodeCompetencyDTO]:
        return {c.concept_slug: c for c in self.competencies}
