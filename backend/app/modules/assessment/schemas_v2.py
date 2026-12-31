"""Pydantic schemas for Phase 3/v3 Assessment, Playbook Completion, Code Sandbox & Recommendations."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class PlacementQuestionItem(BaseModel):
    """Question payload returned in Adaptive Placement."""

    question_id: uuid.UUID
    concept_slug: str
    concept_title: str = ""
    tier: int
    prompt: str
    options: dict[str, str]


class PlacementStartResponse(BaseModel):
    """Response for POST /api/v2/domains/{slug}/placement/start."""

    session_id: uuid.UUID
    domain_slug: str
    max_questions: int
    current_question: PlacementQuestionItem | None
    steps_completed: int = 0
    resumed: bool = False


class PlacementSkipResponse(BaseModel):
    """Response for POST /api/v2/domains/{slug}/placement/skip (D-79)."""

    domain_slug: str
    status: str
    placement_completed: bool = True


class PlacementAnswerRequest(BaseModel):
    """Request for POST /api/v2/domains/{slug}/placement/{session_id}/answer (supports 'UNSURE' anti-guessing)."""

    submission_id: uuid.UUID
    question_id: uuid.UUID
    selected_option: str = Field(min_length=1, max_length=16)


class PlacementInitializedNode(BaseModel):
    """Initialized competency entry produced by Adaptive Placement."""

    concept_slug: str
    concept_title: str = ""
    depth_level_norm: float
    confidence: float
    stability_s: float
    uncertainty: float = 0.4
    placement_cleared: bool = False


class PlacementAnswerResponse(BaseModel):
    """Response for POST /api/v2/domains/{slug}/placement/{session_id}/answer."""

    idempotent_replay: bool = False
    step_passed: bool
    is_unsure: bool = False
    placement_status: str  # "in_progress" | "completed"
    next_question: PlacementQuestionItem | None
    initialized_nodes: list[PlacementInitializedNode]
    se_competency_radar: dict[str, float] = Field(default_factory=dict)


class PlaybookCompleteRequest(BaseModel):
    """Request for POST /api/v2/domains/{domain_slug}/concepts/{slug}/playbook/complete (INV-SEQ-01)."""

    submission_id: uuid.UUID | None = None
    quick_check_answers: list[dict[str, str]] = Field(default_factory=list)
    enforce_quick_check: bool = True


class UpdatedCompetencyOut(BaseModel):
    """Updated competency & real Ebbinghaus memory state."""

    depth_level_norm: float
    effective_mastery: float | None = None
    depth_label: str
    confidence: float
    stability_s: float
    stability_s_before: float | None = None
    stability_s_after: float | None = None
    retention_ebbinghaus: float
    next_review_due_at: datetime | None = None
    highest_verified_tier: int = 0
    placement_cleared: bool = False


class PlaybookCompleteResponse(BaseModel):
    """Response for POST /api/v2/domains/{domain_slug}/concepts/{slug}/playbook/complete."""

    domain_slug: str
    concept_slug: str
    playbook_completed: bool
    idempotent_replay: bool = False
    updated_competency: UpdatedCompetencyOut
    quick_check_explanations: dict[str, str] = Field(default_factory=dict)
    quick_check_passed: bool | None = None
    quick_check_correct: int | None = None
    quick_check_total: int | None = None
    quick_check_correct_keys: dict[str, str] = Field(default_factory=dict)
    unlocked_concepts: list[dict[str, str]] = Field(default_factory=list)


class AssessmentStartRequest(BaseModel):
    """Request for POST /api/v2/assessments/start."""

    domain_slug: str
    concept_slug: str
    session_mode: str = Field(pattern="^(depth_probe|spaced_review)$")
    force_restart: bool = False


class DepthStepItem(BaseModel):
    """Single step item in 5-Depth Probing State Machine."""

    question_id: uuid.UUID
    depth_tier: int
    task_type: str
    prompt: str
    options: dict[str, str] | None = None
    rubric_summary: list[dict[str, Any]] | None = None


class AssessmentStartResponse(BaseModel):
    """Response for POST /api/v2/assessments/start."""

    session_id: uuid.UUID
    concept_slug: str
    session_mode: str
    current_depth_tier: int
    step_item: DepthStepItem | None = None
    session_status: str = "active"
    already_completed: bool = False
    attempts_used_at_tier: int = 0
    max_attempts_at_tier: int = 3
    steps_completed_in_session: int = 0
    prior_criteria_status: dict[str, dict[str, Any]] | None = None
    updated_competency: UpdatedCompetencyOut | None = None
    is_practice_retake: bool = False
    has_paused_practice_session: bool = False


class AssessmentSubmitRequest(BaseModel):
    """Request for POST /api/v2/assessments/{session_id}/submit."""

    submission_id: uuid.UUID
    question_id: uuid.UUID
    selected_option: str | None = None
    written_explanation: str | None = Field(default=None, max_length=2500)
    latency_ms: int = Field(default=0, ge=0, le=3_600_000)
    hint_count: int = Field(default=0, ge=0, le=50)


class ZpdFeedbackRequest(BaseModel):
    """Quick 1-click Pilot ZPD micro-feedback for an attempt (D-45)."""

    zpd_feedback: str = Field(pattern="^(too_easy|just_right|too_hard)$")


class LearningPathUpsertRequest(BaseModel):
    """Request for PUT /api/v2/domains/{slug}/learning-path (D-44)."""

    goal_type: str = Field(default="full_domain", pattern="^(full_domain|target_concept)$")
    goal_blueprint_slug: str | None = None
    target_concept_slugs: list[str] = Field(default_factory=list)
    weekly_minutes: int = Field(default=180, ge=30, le=1200)


class TutorFeedbackOut(BaseModel):
    """AI Tutor & Rubric breakdown output."""

    summary: str
    criteria_results: list[dict[str, Any]]


class AssessmentSubmitResponse(BaseModel):
    """Response for POST /api/v2/assessments/{session_id}/submit."""

    attempt_id: uuid.UUID
    idempotent_replay: bool
    step_score: float
    step_passed: bool
    grader_source: str
    session_status: str
    next_depth_tier: int | None
    next_step_item: DepthStepItem | None
    updated_competency: UpdatedCompetencyOut
    tutor_feedback: TutorFeedbackOut | None = None
    unlocked_concepts: list[dict[str, str]] = Field(default_factory=list)
    concept_completed_now: bool = False
    domain_completed: bool = False
    se_phase1_completed: bool = False
    attempts_used_at_tier: int = 0
    max_attempts_at_tier: int = 3
    steps_completed_in_session: int = 0
    remediation_plan: dict[str, Any] | None = None


class AssessmentAbandonResponse(BaseModel):
    """Response for POST /api/v2/assessments/{session_id}/abandon."""

    session_id: uuid.UUID
    session_status: str
    updated_competency: UpdatedCompetencyOut


class LastPassedReviewOut(BaseModel):
    """Persisted learner selections & grading details from the latest passing PR Review / Incident Triage."""

    selected_lines: list[int] = Field(default_factory=list)
    selected_causes: list[str] = Field(default_factory=list)
    review_explanation: str = ""
    overall_score: float = 0.0
    line_score: float = 0.0
    cause_score: float = 0.0
    rubric_score: float = 0.0
    tutor_feedback: TutorFeedbackOut | None = None
    line_feedback: dict[str, list[int]] = Field(default_factory=dict)
    cause_feedback: dict[str, list[str]] = Field(default_factory=dict)


class LastPassedCodeResultOut(BaseModel):
    """Latest passing code_sandbox execution result restored in Console for read-only review."""

    attempt_id: str
    passed_tests: int
    total_tests: int
    code_score: float
    runtime_ms: int
    memory_kb: int
    test_results: list[dict[str, Any]] = Field(default_factory=list)


class LabHistoryItemOut(BaseModel):
    """Single historical official Engineering Lab submission (passed or failed)."""

    attempt_id: str
    attempt_type: str
    passed: bool
    score: float
    created_at: str
    runtime_ms: int | None = None
    memory_kb: int | None = None
    passed_tests: int | None = None
    total_tests: int | None = None
    submitted_code: str | None = None
    test_results: list[dict[str, Any]] = Field(default_factory=list)
    submitted_lines: list[int] = Field(default_factory=list)
    submitted_causes: list[str] = Field(default_factory=list)
    submitted_explanation: str | None = None
    line_score: float | None = None
    cause_score: float | None = None
    rubric_score: float | None = None
    tutor_feedback: TutorFeedbackOut | None = None
    line_feedback: dict[str, list[Any]] = Field(default_factory=dict)
    cause_feedback: dict[str, list[Any]] = Field(default_factory=dict)


class LabHistoryResponse(BaseModel):
    """Response for GET /api/v2/concepts/{slug}/lab-history."""

    concept_slug: str
    attempts: list[LabHistoryItemOut] = Field(default_factory=list)


class CodeChallengeOut(BaseModel):
    """Public Code Challenge / Engineering Lab payload."""

    challenge_id: uuid.UUID
    concept_slug: str
    title: str
    language: str
    lab_type: str = "pr_audit"
    lab_config: dict[str, Any] = Field(default_factory=dict)
    prompt: str
    buggy_starter_code: str
    public_test_cases: list[dict[str, Any]]
    timeout_ms: int
    memory_limit_mb: int
    setup_sql: str | None = None
    is_locked: bool = False
    current_depth_norm: float = 0.0
    highest_verified_tier: int = 0
    required_depth_norm: float = 0.75
    lock_reason: str | None = None
    already_passed: bool = False
    last_passed_code: str | None = None
    last_passed_result: LastPassedCodeResultOut | None = None
    last_passed_review: LastPassedReviewOut | None = None
    passed_at: str | None = None


class CodeSandboxRunRequest(BaseModel):
    """Request for read-only POST /api/v2/concepts/{slug}/code-sandbox/run."""

    challenge_id: uuid.UUID
    language: str = Field(pattern="^(python|sql|javascript)$")
    source_code: str = Field(min_length=1, max_length=20000)


class CodeSandboxRunResponse(BaseModel):
    """Response for read-only POST /api/v2/concepts/{slug}/code-sandbox/run."""

    challenge_id: uuid.UUID
    language: str
    passed_tests: int
    total_tests: int
    all_public_passed: bool
    runtime_ms: int
    memory_kb: int
    test_results: list[dict[str, Any]]


class CodeSandboxSubmitRequest(BaseModel):
    """Request for POST /api/v2/concepts/{slug}/code-sandbox/submit."""

    submission_id: uuid.UUID
    challenge_id: uuid.UUID
    language: str = Field(pattern="^(python|sql|javascript)$")
    source_code: str = Field(min_length=1, max_length=20000)
    latency_ms: int = Field(default=0, ge=0, le=3_600_000)
    runs_to_pass: int = Field(default=1, ge=1, le=200)


class CodeSandboxSubmitResponse(BaseModel):
    """Response for POST /api/v2/concepts/{slug}/code-sandbox/submit."""

    attempt_id: uuid.UUID
    idempotent_replay: bool
    passed_tests: int
    total_tests: int
    code_score: float
    runtime_ms: int
    memory_kb: int
    test_results: list[dict[str, Any]]
    updated_competency: UpdatedCompetencyOut
    unlocked_concepts: list[dict[str, str]] = Field(default_factory=list)
    concept_completed_now: bool = False
    domain_completed: bool = False
    se_phase1_completed: bool = False


class EngineeringLabReviewSubmitRequest(BaseModel):
    """Request for POST /api/v2/concepts/{slug}/engineering-lab/review-submit (Hướng 1 PR Review / Incident Triage)."""

    submission_id: uuid.UUID
    challenge_id: uuid.UUID
    selected_lines: list[int] = Field(default_factory=list, max_length=40)
    selected_causes: list[str] = Field(default_factory=list, max_length=10)
    review_explanation: str = Field(min_length=1, max_length=2500)
    latency_ms: int = Field(default=0, ge=0, le=3_600_000)


class EngineeringLabReviewSubmitResponse(BaseModel):
    """Response for POST /api/v2/concepts/{slug}/engineering-lab/review-submit."""

    attempt_id: uuid.UUID
    idempotent_replay: bool
    passed: bool
    total_score: float
    line_score: float
    cause_score: float
    rubric_score: float
    grader_source: str
    line_feedback: dict[str, list[int]]
    cause_feedback: dict[str, list[str]]
    tutor_feedback: TutorFeedbackOut
    updated_competency: UpdatedCompetencyOut
    unlocked_concepts: list[dict[str, str]] = Field(default_factory=list)
    concept_completed_now: bool = False
    domain_completed: bool = False
    se_phase1_completed: bool = False


class V2RecommendationRequest(BaseModel):
    """Request for POST /api/v2/recommendations."""

    domain_slug: str
    preview: bool = False


class V2RecommendedAction(BaseModel):
    """Recommended (concept_slug, learning_mode) pair."""

    concept_slug: str
    title: str
    tier: int
    learning_mode: str
    reason_vi: str
    target_domain_slug: str | None = None


class V2PlannedStep(BaseModel):
    """One projected step in the 3-step adaptive RL learning path (D-39)."""

    step_order: int
    concept_slug: str
    title: str
    tier: int
    learning_mode: str
    estimated_minutes: int
    goal_summary: str
    target_domain_slug: str | None = None


class ClusterAccuracyStatOut(BaseModel):
    """Real observed attempt pass/total statistics for one SDLC cluster (distinct from mastery progress)."""

    passed: int = 0
    total: int = 0
    raw_accuracy_pct: int | None = None


class V2RecommendationResponse(BaseModel):
    """Response for POST /api/v2/recommendations."""

    domain_slug: str
    status: str  # "active" | "completed"
    recommended_action: V2RecommendedAction | None
    alternative_action: V2RecommendedAction | None = None
    planned_next_steps: list[V2PlannedStep] = Field(default_factory=list)
    decision_factors: list[str] = Field(default_factory=list)
    policy_source: str
    state_source: str
    guardrail_applied: bool
    retention_alert: bool
    checkpoint_sha256: str
    node_features_snapshot: list[list[float]] = []
    behavior_prob: float = 1.0
    predicted_value_v: float = 0.0
    policy_entropy: float = 0.0
    se_phase: str | None = None
    recommended_cluster: str | None = None
    preferred_cluster_slug: str | None = None
    se_phase1_transition_pending: bool = False
    cluster_pass_rates: dict[str, float] = Field(default_factory=dict)
    cluster_attempt_stats: dict[str, ClusterAccuracyStatOut] = Field(default_factory=dict)
    session_fatigue_signal: float = 0.0


class SnoozeReviewRequest(BaseModel):
    """Request for POST /api/v2/concepts/{slug}/snooze-review."""

    hours: int = Field(default=24, ge=1, le=72)


class SeFocusClusterRequest(BaseModel):
    """Request for PATCH /api/v2/learning-paths/se-focus-cluster (D-83)."""

    cluster_slug: str | None = Field(default=None, max_length=64)


class SnoozeReviewResponse(BaseModel):
    """Response for POST /api/v2/concepts/{slug}/snooze-review."""

    concept_slug: str
    snoozed_until: str
    hours: int


class FitAdvisorBlueprintOut(BaseModel):
    """Live cross-domain fit score for one Goal Blueprint."""

    blueprint_slug: str
    domain_slug: str
    title: str
    target_role: str
    path_mode: str
    fit_score_pct: int
    shared_mastered_count: int
    reason_vi: str
    is_active: bool = False
    is_recommended_next: bool = False
    is_completed: bool = False
    mastered_nodes_count: int = 0
    total_nodes_count: int = 0
    inherited_nodes_count: int = 0


class FitAdvisorResponse(BaseModel):
    """Response for GET /api/v2/learning-paths/fit-advisor."""

    active_domain_slug: str | None = None
    active_blueprint_slug: str | None = None
    should_suggest_pivot: bool = False
    pivot_reason_vi: str | None = None
    blueprints: list[FitAdvisorBlueprintOut] = Field(default_factory=list)
