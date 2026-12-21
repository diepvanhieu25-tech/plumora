"""Expert Content Studio & Cohort Analytics services."""

from app.modules.content.services.ai_copilot import draft_concept_with_copilot
from app.modules.content.services.challenge_and_cohort import (
    create_expert_code_challenge,
    dry_run_expert_code_challenge,
    get_expert_cohort_analytics,
    list_expert_code_challenges,
)
from app.modules.content.services.domain_graph import (
    create_expert_domain,
    get_concept_delete_impact,
    get_expert_domain_graph,
    list_expert_domains,
    patch_expert_concept_diagram,
    patch_expert_concept_playbook,
    update_expert_domain_graph,
)
from app.modules.content.services.expert_lifecycle import (
    archive_expert_code_challenge,
    delete_expert_draft_domain,
    update_expert_domain,
)
from app.modules.content.services.goal_blueprints import (
    create_expert_goal_blueprint,
    delete_expert_goal_blueprint,
    list_expert_goal_blueprints,
    update_expert_goal_blueprint,
)
from app.modules.content.services.question_studio import (
    create_expert_question,
    delete_expert_question,
    dry_run_expert_rubric,
    list_expert_questions,
    update_expert_question,
)
from app.modules.content.services.readiness_gate import (
    deprecate_expert_concept,
    get_domain_readiness,
    publish_expert_concept,
    publish_expert_domain,
    run_shadow_topology_check,
    unpublish_expert_concept,
)

__all__ = [
    "archive_expert_code_challenge",
    "create_expert_code_challenge",
    "create_expert_domain",
    "create_expert_goal_blueprint",
    "create_expert_question",
    "delete_expert_draft_domain",
    "delete_expert_goal_blueprint",
    "delete_expert_question",
    "deprecate_expert_concept",
    "draft_concept_with_copilot",
    "dry_run_expert_code_challenge",
    "dry_run_expert_rubric",
    "get_concept_delete_impact",
    "get_domain_readiness",
    "get_expert_cohort_analytics",
    "get_expert_domain_graph",
    "list_expert_code_challenges",
    "list_expert_domains",
    "list_expert_goal_blueprints",
    "list_expert_questions",
    "patch_expert_concept_diagram",
    "patch_expert_concept_playbook",
    "publish_expert_concept",
    "publish_expert_domain",
    "run_shadow_topology_check",
    "unpublish_expert_concept",
    "update_expert_domain",
    "update_expert_domain_graph",
    "update_expert_goal_blueprint",
    "update_expert_question",
]
