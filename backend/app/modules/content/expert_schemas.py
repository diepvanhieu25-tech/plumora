"""Pydantic schemas for Expert Studio CRUD, Dry-Run, Dual Verification & Cohort Analytics."""

from __future__ import annotations

import json
import uuid
from typing import Any

from pydantic import BaseModel, Field, field_validator, model_validator


class ExpertCreateDomainRequest(BaseModel):
    """Create a new domain in Knowledge Graph."""

    slug: str = Field(min_length=2, max_length=64, pattern=r"^[a-z0-9_-]+$")
    title: str = Field(min_length=2, max_length=128)
    description: str = ""

    @field_validator("title")
    @classmethod
    def _validate_title_non_blank(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("title must contain at least 2 non-whitespace characters")
        return cleaned


class ExpertUpdateDomainRequest(BaseModel):
    """Update domain title and description."""

    title: str = Field(min_length=2, max_length=128)
    description: str = ""

    @field_validator("title")
    @classmethod
    def _validate_title_non_blank(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("title must contain at least 2 non-whitespace characters")
        return cleaned


class ExpertGraphNodeIn(BaseModel):
    """Node definition inside PUT /api/v2/expert/domains/{slug}/graph."""

    slug: str = Field(min_length=2, max_length=64)
    title: str = Field(min_length=2, max_length=128)
    tier: int = Field(ge=1, le=4)
    is_shared: bool = False
    sdlc_cluster: str | None = None
    lesson_markdown: str | None = None
    diagram_dsl_json: dict[str, Any] | None = None
    implicit_review_weights_json: dict[str, float] | None = None


class ExpertGraphEdgeIn(BaseModel):
    """Directed prerequisite edge (concept_slug depends on prereq_slug)."""

    concept_slug: str
    prereq_slug: str


class ExpertUpdateGraphRequest(BaseModel):
    """Update full domain DAG nodes and prerequisite edges."""

    nodes: list[ExpertGraphNodeIn] = Field(min_length=1)
    edges: list[ExpertGraphEdgeIn]
    allow_clear_edges: bool = False


class ExpertRubricCriterionIn(BaseModel):
    """Single rubric criterion with weight and optional Socratic hint."""

    name: str = Field(min_length=1, max_length=256)
    weight: float = Field(gt=0.0, le=1.0)
    required_keywords: list[str] = Field(min_length=1)
    socratic_hint: str | None = None


class ExpertRubricIn(BaseModel):
    """Rubric structure enforcing sum(weights) == 1.0."""

    criteria: list[ExpertRubricCriterionIn] = Field(min_length=1)
    reference_explanation: str = Field(min_length=1)


class ExpertCreateQuestionRequest(BaseModel):
    """Create or update a 5-depth question + structured Rubric (supports code_review)."""

    depth_tier: int = Field(ge=1, le=5)
    task_type: str = Field(
        pattern="^(mcq|troubleshooting|code_review|constraint_shifting|teach_back)$"
    )
    prompt: str = Field(min_length=5)
    options: dict[str, str] | None = None
    correct_option_key: str | None = None
    rubric: ExpertRubricIn | None = None
    is_active: bool = True

    @model_validator(mode="after")
    def validate_task_type_fields(self) -> ExpertCreateQuestionRequest:
        if self.task_type == "mcq":
            if not self.options or len(self.options) < 2:
                raise ValueError("MCQ questions require at least 2 options (e.g., A/B/C/D).")
            if not self.correct_option_key or self.correct_option_key.upper() not in {
                k.upper() for k in self.options
            }:
                raise ValueError("MCQ questions require a valid correct_option_key present in options.")
        elif self.rubric is None:
            raise ValueError(f"Task type '{self.task_type}' requires a structured rubric.")
        return self


class ExpertRubricDryRunRequest(BaseModel):
    """Live grading preview request for Expert Rubric Dry-Run."""

    prompt: str = Field(min_length=1)
    sample_answer: str = Field(min_length=1)
    rubric: ExpertRubricIn


class ExpertRubricDryRunResponse(BaseModel):
    """Live grading preview response for Expert Rubric Dry-Run."""

    rubric_score: float
    passed: bool
    grader_source: str
    tutor_summary: str
    criteria_results: list[dict[str, Any]]


class ExpertCodeChallengeRequest(BaseModel):
    """Create or update & validate a Code Sandbox or PR Review / Incident Triage Engineering Lab."""

    title: str = Field(min_length=3, max_length=128)
    language: str = Field(pattern="^(python|sql|javascript)$")
    lab_type: str = Field(
        default="code_fix",
        pattern="^(code_fix|pr_audit|pr_review|incident_triage|architecture_debug)$",
    )
    lab_config: dict[str, Any] = Field(default_factory=dict)
    prompt: str = Field(min_length=5)
    buggy_starter_code: str = ""
    solution_code: str = ""
    test_cases: list[dict[str, Any]] = Field(default_factory=list)
    timeout_ms: int = Field(default=3000, ge=200, le=3000)
    memory_limit_mb: int = Field(default=128, ge=32, le=128)
    setup_sql: str | None = None

    @model_validator(mode="after")
    def validate_lab_mode_fields(self) -> ExpertCodeChallengeRequest:
        cfg = dict(self.lab_config or {})
        is_review_lab = self.lab_type in ("pr_review", "incident_triage")
        is_review_only = is_review_lab and not bool(cfg.get("allow_code_sandbox_fallback", False))

        if is_review_lab:
            lines = cfg.get("artifact_lines")
            if not isinstance(lines, list):
                raise ValueError("PR Review / Incident Triage lab requires at least 4 non-empty lab_config.artifact_lines.")
            non_blank_lines = [ln for ln in lines if isinstance(ln, str) and ln.strip()]
            if len(non_blank_lines) < 4:
                raise ValueError("PR Review / Incident Triage lab requires at least 4 non-empty lab_config.artifact_lines.")
            bug_lines = cfg.get("buggy_lines")
            if not isinstance(bug_lines, list) or not bug_lines or not all(
                isinstance(n, int) and 1 <= n <= len(lines) for n in bug_lines
            ):
                raise ValueError("lab_config.buggy_lines must contain valid 1-based line numbers within artifact_lines.")
            opts = cfg.get("root_cause_options")
            opt_ids = {
                str(o["id"])
                for o in (opts if isinstance(opts, list) else [])
                if isinstance(o, dict) and o.get("id") and o.get("label")
            }
            if len(opt_ids) < 2:
                raise ValueError("lab_config.root_cause_options requires at least 2 options with id and label.")
            causes = cfg.get("correct_causes")
            if not isinstance(causes, list) or not causes or not all(str(c) in opt_ids for c in causes):
                raise ValueError("lab_config.correct_causes must be a non-empty subset of root_cause_options ids.")
            crit = cfg.get("rubric_criteria")
            if not isinstance(crit, list) or not crit:
                raise ValueError("lab_config.rubric_criteria requires at least 1 rubric criterion.")
            total_w = 0.0
            for c in crit:
                if not isinstance(c, dict) or not c.get("name") or not c.get("required_keywords"):
                    raise ValueError("Each rubric_criteria item requires name and non-empty required_keywords.")
                total_w += float(c.get("weight", 0.0))
            if not (0.98 <= total_w <= 1.02):
                raise ValueError(f"Sum of lab_config.rubric_criteria weights must equal 1.0 (got {total_w:.2f}).")

        if not is_review_only:
            if not self.buggy_starter_code.strip():
                raise ValueError("Code Sandbox lab requires non-empty buggy_starter_code.")
            if not self.solution_code.strip():
                raise ValueError("Code Sandbox lab requires non-empty solution_code.")
            if not self.test_cases:
                raise ValueError("Code Sandbox lab requires at least 1 test case.")
        return self


class ExpertPlaybookPatchRequest(BaseModel):
    """Patch lesson_markdown for a single concept without re-uploading the entire domain graph."""

    lesson_markdown: str = Field(min_length=10)

    @field_validator("lesson_markdown")
    @classmethod
    def _validate_non_blank_markdown(cls, v: str) -> str:
        if len(v.strip()) < 10:
            raise ValueError("lesson_markdown must contain at least 10 non-whitespace characters")
        return v


class ExpertGraphUpdateResponse(BaseModel):
    """Response for PUT /api/v2/expert/domains/{slug}/graph."""

    domain_slug: str
    graph_version: int
    dag_valid: bool
    total_nodes: int
    shared_nodes_count: int
    published_event_id: uuid.UUID


class ExpertGoalBlueprintRequest(BaseModel):
    """Create or update an SE Goal Blueprint mapping to target concept nodes (D-44, D-46)."""

    slug: str = Field(min_length=2, max_length=64, pattern=r"^[a-z0-9_-]+$")
    title: str = Field(min_length=3, max_length=128)
    description: str = ""
    target_role: str = Field(default="Software Engineer", min_length=2, max_length=64)
    primary_domain_slug: str = Field(default="backend", min_length=2, max_length=64)
    path_mode: str = Field(default="focused_domain", pattern=r"^(focused_domain|se_adaptive)$")
    goal_nodes: list[str] = Field(min_length=1)
    default_weekly_minutes: int = Field(default=180, ge=30, le=1200)
    is_published: bool = True

    @field_validator("title")
    @classmethod
    def _validate_bp_title_non_blank(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 3:
            raise ValueError("title must contain at least 3 non-whitespace characters")
        return cleaned


class ExpertDeprecateConceptRequest(BaseModel):
    """Soft-delete / archive a concept with mandatory Edge Re-wiring for dependent children (D-46)."""

    rewire_edges: dict[str, list[str]] = Field(default_factory=dict)
    reason: str = Field(default="Deprecated by Expert", min_length=1, max_length=255)


class ExpertShadowCheckRequest(BaseModel):
    """Trigger Shadow Topology Check (20-50 episodes) using Production RL checkpoint."""

    episodes: int = Field(default=30, ge=20, le=50)


class ExpertCopilotDraftRequest(BaseModel):
    """Request AI Authoring Copilot to draft a full SE concept bundle (Human-in-the-Loop)."""

    domain_slug: str = Field(default="backend", min_length=2, max_length=64)
    sdlc_cluster: str = Field(default="backend", min_length=2, max_length=32)
    concept_slug: str | None = Field(default=None, max_length=64)
    title: str = Field(min_length=3, max_length=128)
    tier: int = Field(default=2, ge=1, le=4)
    notes: str | None = Field(default=None, max_length=1000)
    lab_type: str = Field(default="code_fix", pattern="^(code_fix|pr_review|incident_triage)$")
    language: str = Field(default="python", pattern="^(python|javascript|sql)$")
    regenerate_pillar: str | None = Field(
        default=None, pattern="^(playbook|diagram|questions|lab)$"
    )
    existing_draft: dict[str, Any] | None = None
    pillar_instruction: str | None = Field(default=None, max_length=600)

    @field_validator("existing_draft")
    @classmethod
    def _validate_existing_draft_size(cls, v: dict[str, Any] | None) -> dict[str, Any] | None:
        if v is not None and len(json.dumps(v, ensure_ascii=False).encode("utf-8")) > 262_144:
            raise ValueError("existing_draft exceeds maximum allowed size (256 KB)")
        return v


class ExpertDiagramPatchRequest(BaseModel):
    """Patch interactive Architecture Motion Diagram DSL JSON for a single concept."""

    diagram_dsl_json: dict[str, Any]
