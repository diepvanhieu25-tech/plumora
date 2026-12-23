"""FastAPI router for /api/v2/expert/* (Full Studio CRUD, Dry-Run & Cohort Analytics)."""

from __future__ import annotations

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, status

from app.db.models import DbSession, UserModel
from app.modules.auth.rbac import require_roles
from app.modules.content.expert_schemas import (
    ExpertCodeChallengeRequest,
    ExpertCopilotDraftRequest,
    ExpertCreateDomainRequest,
    ExpertCreateQuestionRequest,
    ExpertDeprecateConceptRequest,
    ExpertDiagramPatchRequest,
    ExpertGoalBlueprintRequest,
    ExpertGraphUpdateResponse,
    ExpertPlaybookPatchRequest,
    ExpertRubricDryRunRequest,
    ExpertRubricDryRunResponse,
    ExpertShadowCheckRequest,
    ExpertUpdateDomainRequest,
    ExpertUpdateGraphRequest,
)
from app.modules.content.expert_service import (
    archive_expert_code_challenge,
    create_expert_code_challenge,
    create_expert_domain,
    create_expert_goal_blueprint,
    create_expert_question,
    delete_expert_draft_domain,
    delete_expert_goal_blueprint,
    delete_expert_question,
    deprecate_expert_concept,
    draft_concept_with_copilot,
    dry_run_expert_code_challenge,
    dry_run_expert_rubric,
    get_concept_delete_impact,
    get_domain_readiness,
    get_expert_cohort_analytics,
    get_expert_domain_graph,
    list_expert_code_challenges,
    list_expert_domains,
    list_expert_goal_blueprints,
    list_expert_questions,
    patch_expert_concept_diagram,
    patch_expert_concept_playbook,
    publish_expert_concept,
    publish_expert_domain,
    run_shadow_topology_check,
    unpublish_expert_concept,
    update_expert_domain,
    update_expert_domain_graph,
    update_expert_goal_blueprint,
    update_expert_question,
)

ExpertUser = Annotated[UserModel, Depends(require_roles("expert", "admin"))]
router = APIRouter(prefix="/api/v2/expert", tags=["expert_v2"])


@router.get("/domains")
def get_expert_domains(_user: ExpertUser, db: DbSession) -> dict[str, Any]:
    """List all domains (draft & published) with lifecycle_status and graph/content versions."""
    return list_expert_domains(db)


@router.post("/domains", status_code=status.HTTP_201_CREATED)
def post_expert_domain(
    _user: ExpertUser,
    payload: ExpertCreateDomainRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Create a new domain in draft state (expert/admin only)."""
    return create_expert_domain(db, payload)


@router.patch("/domains/{slug}")
def patch_expert_domain(
    slug: str,
    user: ExpertUser,
    payload: ExpertUpdateDomainRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Update domain title and description."""
    return update_expert_domain(db, slug, payload, user.id, user.role)


@router.delete("/domains/{slug}")
def del_expert_domain(
    slug: str,
    user: ExpertUser,
    db: DbSession,
) -> dict[str, Any]:
    """Delete a draft domain cleanly (published or referenced domains are locked)."""
    return delete_expert_draft_domain(db, slug, user.id, user.role)


@router.get("/domains/{slug}/readiness")
def get_expert_domain_readiness(
    slug: str,
    _user: ExpertUser,
    db: DbSession,
) -> dict[str, Any]:
    """Compute 5-column Readiness Matrix, Kahn Cycle & Reachability for Publish Gate."""
    return get_domain_readiness(db, slug)


@router.patch("/domains/{slug}/publish")
def patch_expert_domain_publish(
    slug: str,
    user: ExpertUser,
    db: DbSession,
) -> dict[str, Any]:
    """Publish a draft domain if and only if Readiness Matrix == 100% and DAG is valid."""
    return publish_expert_domain(db, slug, user.id)


@router.patch("/domains/{slug}/concepts/{concept_slug}/publish")
def patch_expert_concept_publish(
    slug: str,
    concept_slug: str,
    user: ExpertUser,
    db: DbSession,
) -> dict[str, Any]:
    """Promote a Draft concept to Published ONLY if all 5 pillars pass Readiness."""
    return publish_expert_concept(db, slug, concept_slug, user.id)


@router.patch("/domains/{slug}/concepts/{concept_slug}/unpublish")
def patch_expert_concept_unpublish(
    slug: str,
    concept_slug: str,
    user: ExpertUser,
    db: DbSession,
) -> dict[str, Any]:
    """Revert a Published concept back to Draft (hidden from Learn)."""
    return unpublish_expert_concept(db, slug, concept_slug, user.id)


@router.get("/domains/{slug}/concepts/{concept_slug}/delete-impact")
def get_expert_concept_delete_impact(
    slug: str,
    concept_slug: str,
    _user: ExpertUser,
    db: DbSession,
) -> dict[str, Any]:
    """Inspect downstream dependents, blueprints & learner impact before removing/archiving a concept."""
    return get_concept_delete_impact(db, slug, concept_slug)


@router.post("/domains/{slug}/concepts/{concept_slug}/deprecate")
def post_expert_deprecate_concept(
    slug: str,
    concept_slug: str,
    user: ExpertUser,
    payload: ExpertDeprecateConceptRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Soft-delete (archive) a concept with mandatory Edge Re-wiring for dependent children."""
    return deprecate_expert_concept(db, slug, concept_slug, user.id, payload)


@router.post("/domains/{slug}/shadow-topology-check")
def post_expert_shadow_topology_check(
    slug: str,
    _user: ExpertUser,
    db: DbSession,
    payload: ExpertShadowCheckRequest | None = None,
) -> dict[str, Any]:
    """Run 20-50 shadow rollout episodes with Production RL checkpoint on current DAG."""
    episodes = payload.episodes if payload is not None else 30
    return run_shadow_topology_check(db, slug, episodes=episodes)


@router.get("/goal-blueprints")
def get_expert_goal_blueprints(_user: ExpertUser, db: DbSession) -> dict[str, Any]:
    """List SE Goal Blueprints with computed IS_GOAL_PATH subgraphs."""
    return list_expert_goal_blueprints(db)


@router.post("/goal-blueprints", status_code=status.HTTP_201_CREATED)
def post_expert_goal_blueprint(
    _user: ExpertUser,
    payload: ExpertGoalBlueprintRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Create an SE Goal Blueprint."""
    return create_expert_goal_blueprint(db, payload)


@router.put("/goal-blueprints/{slug}")
def put_expert_goal_blueprint(
    slug: str,
    _user: ExpertUser,
    payload: ExpertGoalBlueprintRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Update an SE Goal Blueprint and recompute IS_GOAL_PATH closure."""
    return update_expert_goal_blueprint(db, slug, payload)


@router.delete("/goal-blueprints/{slug}")
def del_expert_goal_blueprint(
    slug: str,
    user: ExpertUser,
    db: DbSession,
) -> dict[str, Any]:
    """Delete an unreferenced draft SE Goal Blueprint."""
    return delete_expert_goal_blueprint(db, slug, user.id, user.role)


@router.post("/copilot/draft-concept")
def post_expert_copilot_draft(
    _user: ExpertUser,
    payload: ExpertCopilotDraftRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Generate a full Draft concept bundle or regenerate a single pillar (`playbook|diagram|questions|lab`) via SharedLlmGateway."""
    return draft_concept_with_copilot(db, payload)


@router.patch("/concepts/{slug}/diagram")
def patch_expert_diagram(
    slug: str,
    _user: ExpertUser,
    payload: ExpertDiagramPatchRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Patch interactive Architecture Motion Diagram DSL JSON for a concept."""
    return patch_expert_concept_diagram(db, slug, payload.diagram_dsl_json)


@router.get("/domains/{slug}/graph")
def get_expert_graph(
    slug: str,
    _user: ExpertUser,
    db: DbSession,
) -> dict[str, Any]:
    """Fetch full domain graph including lesson_markdown, question counts by tier & code challenge flags."""
    return get_expert_domain_graph(db, slug)


@router.put("/domains/{slug}/graph", response_model=ExpertGraphUpdateResponse)
def put_expert_domain_graph(
    slug: str,
    user: ExpertUser,
    payload: ExpertUpdateGraphRequest,
    db: DbSession,
) -> ExpertGraphUpdateResponse:
    """Update domain DAG nodes & edges with cycle validation and stable node_idx."""
    return update_expert_domain_graph(db, slug, user.id, payload)


@router.get("/concepts/{slug}/questions")
def get_expert_questions(
    slug: str,
    _user: ExpertUser,
    db: DbSession,
) -> dict[str, Any]:
    """List active 5-depth questions and rubrics for a concept."""
    return list_expert_questions(db, slug)


@router.post("/concepts/{slug}/questions", status_code=status.HTTP_201_CREATED)
def post_expert_question(
    slug: str,
    _user: ExpertUser,
    payload: ExpertCreateQuestionRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Create a 5-depth question + structured Rubric."""
    return create_expert_question(db, slug, payload)


@router.put("/questions/{question_id}")
def put_expert_question(
    question_id: uuid.UUID,
    _user: ExpertUser,
    payload: ExpertCreateQuestionRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Update an existing 5-depth question and its Rubric."""
    return update_expert_question(db, question_id, payload)


@router.delete("/questions/{question_id}")
def del_expert_question(
    question_id: uuid.UUID,
    _user: ExpertUser,
    db: DbSession,
) -> dict[str, Any]:
    """Deactivate a 5-depth question."""
    return delete_expert_question(db, question_id)


@router.post("/rubric/dry-run", response_model=ExpertRubricDryRunResponse)
def post_expert_rubric_dry_run(
    _user: ExpertUser,
    payload: ExpertRubricDryRunRequest,
) -> ExpertRubricDryRunResponse:
    """Preview live deterministic Rubric grading on a sample student explanation."""
    return dry_run_expert_rubric(payload)


@router.patch("/concepts/{slug}/playbook")
def patch_expert_playbook(
    slug: str,
    _user: ExpertUser,
    payload: ExpertPlaybookPatchRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Update lesson_markdown for a single concept (synced across shared domains)."""
    return patch_expert_concept_playbook(db, slug, payload.lesson_markdown)


@router.post("/code-challenges/dry-run")
def post_expert_code_challenge_dry_run(
    _user: ExpertUser,
    payload: ExpertCodeChallengeRequest,
) -> dict[str, Any]:
    """Run Dual Sandbox Verification without persisting to DB."""
    return dry_run_expert_code_challenge(payload)


@router.get("/concepts/{slug}/code-challenges")
def get_expert_code_challenges(
    slug: str,
    _user: ExpertUser,
    db: DbSession,
) -> dict[str, Any]:
    """List code challenges for a concept."""
    return list_expert_code_challenges(db, slug)


@router.post("/concepts/{slug}/code-challenges", status_code=status.HTTP_201_CREATED)
def post_expert_code_challenge(
    slug: str,
    _user: ExpertUser,
    payload: ExpertCodeChallengeRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Create & Dual-Sandbox-validate a Code Challenge."""
    return create_expert_code_challenge(db, slug, payload)


@router.put("/concepts/{slug}/code-challenges")
def put_expert_code_challenge(
    slug: str,
    _user: ExpertUser,
    payload: ExpertCodeChallengeRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Publish a new active version of a Code Challenge with Dual Sandbox Verification."""
    return create_expert_code_challenge(db, slug, payload)


@router.delete("/concepts/{slug}/code-challenges/{challenge_id}")
def del_expert_code_challenge(
    slug: str,
    challenge_id: uuid.UUID,
    user: ExpertUser,
    db: DbSession,
) -> dict[str, Any]:
    """Archive an Engineering Lab version (blocks archiving last active lab on published concepts)."""
    return archive_expert_code_challenge(db, slug, challenge_id, user.id, user.role)


@router.get("/analytics/cohort")
def get_expert_cohort(
    _user: ExpertUser,
    db: DbSession,
    domain_slug: str | None = Query(default=None),
) -> dict[str, Any]:
    """Return 4-level competency heatmap, Bottleneck Tier Detector & real-time Ebbinghaus decay count."""
    return get_expert_cohort_analytics(db, domain_slug)
