export type BackOfficeView =
  | 'expert_domains'
  | 'expert_readiness'
  | 'expert_blueprints'
  | 'expert_playbook'
  | 'expert_diagram'
  | 'expert_questions'
  | 'expert_code'
  | 'expert_cohort'
  | 'backoffice_notifications'
  | 'admin_rl_observability'
  | 'admin_online_rl'
  | 'admin_registry'
  | 'admin_llm_monitor'
  | 'admin_users'
  | 'admin_pilot'

export type ExpertTaskType =
  | 'mcq'
  | 'troubleshooting'
  | 'code_review'
  | 'constraint_shifting'
  | 'teach_back'

export type CodeLanguage = 'python' | 'sql' | 'javascript'

export type EngineeringLabType =
  | 'code_fix'
  | 'pr_audit'
  | 'pr_review'
  | 'incident_triage'
  | 'architecture_debug'

export interface ExpertDomainCreatePayload {
  slug: string
  title: string
  description: string
}

export interface ExpertDomainCreateResponse {
  slug: string
  title: string
  graph_version: number
}

export interface ExpertGraphNodeItem {
  node_idx: number
  slug: string
  title: string
  tier: number
  is_shared: boolean
  sdlc_cluster?: string
  lifecycle_status?: string
  prerequisites: string[]
  lesson_markdown: string
  diagram_dsl_json?: Record<string, unknown> | null
  implicit_review_weights_json?: Record<string, number>
  question_counts_by_tier: Record<string, number>
  has_code_challenge: boolean
}

export interface ExpertGraphEdge {
  concept_slug: string
  prereq_slug: string
}

export interface ExpertDomainGraphResponse {
  domain_slug: string
  title: string
  description: string
  is_published?: boolean
  lifecycle_status?: string
  graph_version: number
  content_version?: number
  nodes: ExpertGraphNodeItem[]
  edges: ExpertGraphEdge[]
  archived_nodes?: Array<{ node_idx: number; slug: string; title: string; tier: number }>
}

export interface ExpertDomainUpdatePayload {
  title: string
  description: string
}

export interface ExpertDomainSummaryItem {
  slug: string
  title: string
  description: string
  is_published: boolean
  lifecycle_status: string
  graph_version: number
  content_version: number
  node_count: number
}

export interface ExpertReadinessMatrixRow {
  concept_slug: string
  title: string
  tier: number
  lifecycle_status: string
  has_playbook: boolean
  has_diagram_dsl: boolean
  question_tiers_count: number
  has_questions: boolean
  has_rubrics: boolean
  has_engineering_lab: boolean
  is_ready: boolean
  missing: string[]
}

export interface ExpertDomainReadinessResponse {
  domain_slug: string
  title: string
  lifecycle_status: string
  is_published: boolean
  graph_version: number
  content_version: number
  total_active_nodes: number
  ready_nodes_count: number
  readiness_pct: number
  dag_valid: boolean
  dag_error: string | null
  unreachable_nodes: string[]
  can_publish: boolean
  missing_items: string[]
  matrix: ExpertReadinessMatrixRow[]
}

export interface ExpertShadowCheckResponse {
  domain_slug: string
  graph_version: number
  episodes_evaluated: number
  total_steps: number
  unmasked_validity_rate: number
  masked_violation_rate: number
  completion_rate: number
  retrain_recommended: boolean
  verdict: string
  checkpoint_sha256: string
}

export interface ExpertGoalBlueprintItem {
  slug: string
  title: string
  description: string
  target_role: string
  primary_domain_slug: string
  path_mode?: 'se_adaptive' | 'focused_domain'
  goal_nodes: string[]
  goal_subgraph_slugs: string[]
  goal_subgraph_count: number
  default_weekly_minutes: number
  is_published: boolean
  created_at: string
}

export interface ExpertGoalBlueprintPayload {
  slug: string
  title: string
  description: string
  target_role: string
  primary_domain_slug: string
  path_mode?: 'se_adaptive' | 'focused_domain'
  goal_nodes: string[]
  default_weekly_minutes: number
  is_published: boolean
}

export interface ExpertConceptDeleteImpactResponse {
  domain_slug: string
  concept_slug: string
  title: string
  lifecycle_status: string
  dependent_child_slugs: string[]
  referencing_blueprint_slugs: string[]
  active_learner_count: number
  requires_deprecate_rewire: boolean
}

export interface ExpertConceptDeprecatePayload {
  rewire_edges: Record<string, string[]>
  reason: string
}

export interface ExpertConceptDeprecateResponse {
  domain_slug: string
  concept_slug: string
  lifecycle_status: string
  graph_version: number
  rewired_children: Record<string, string[]>
  published_event_id: string
}

export type CopilotPillarId = 'playbook' | 'diagram' | 'questions' | 'lab'

export interface ExpertCopilotDraftResponse {
  source: string
  status: string
  model_name: string
  latency_ms: number
  requires_expert_review: boolean
  fallback_reason?: string | null
  lab_validation_error?: string | null
  regenerated_pillar?: CopilotPillarId | null
  draft: {
    concept_slug: string
    title: string
    sdlc_cluster: string
    tier: number
    lifecycle_status: string
    lesson_markdown: string
    diagram_dsl_json: Record<string, unknown>
    questions: Array<Record<string, unknown>>
    engineering_lab: Record<string, unknown>
  }
}

export interface ExpertUpdateGraphPayload {
  nodes: Array<{
    slug: string
    title: string
    tier: number
    is_shared: boolean
    sdlc_cluster?: string
    lesson_markdown?: string
    diagram_dsl_json?: Record<string, unknown> | null
  }>
  edges: ExpertGraphEdge[]
}

export interface ExpertGraphUpdateResponse {
  domain_slug: string
  graph_version: number
  dag_valid: boolean
  total_nodes: number
  shared_nodes_count: number
  published_event_id: string
}

export interface ExpertRubricCriterion {
  name: string
  weight: number
  required_keywords: string[]
  socratic_hint?: string | null
}

export interface ExpertRubric {
  criteria: ExpertRubricCriterion[]
  reference_explanation: string
}

export interface ExpertQuestionItem {
  id: string
  concept_slug: string
  depth_tier: number
  task_type: ExpertTaskType
  prompt: string
  options: Record<string, string> | null
  correct_option_key: string | null
  is_placement_eligible: boolean
  is_active: boolean
  version: number
  rubric: ExpertRubric | null
}

export interface ExpertQuestionsListResponse {
  concept_slug: string
  questions: ExpertQuestionItem[]
}

export interface ExpertQuestionWritePayload {
  depth_tier: number
  task_type: ExpertTaskType
  prompt: string
  options: Record<string, string> | null
  correct_option_key: string | null
  rubric: ExpertRubric | null
  is_active?: boolean
}

export interface ExpertQuestionWriteResponse {
  item_id: string
  concept_slug: string
  depth_tier: number
  version: number
}

export interface ExpertQuestionDeleteResponse {
  deleted: boolean
  item_id: string
}

export interface ExpertRubricDryRunPayload {
  prompt: string
  sample_answer: string
  rubric: ExpertRubric
}

export interface ExpertRubricDryRunCriterionResult {
  name: string
  weight: number
  score: number
  matched_keywords: string[]
  missing_keywords: string[]
  socratic_hint?: string | null
}

export interface ExpertRubricDryRunResponse {
  rubric_score: number
  passed: boolean
  grader_source: string
  tutor_summary: string
  criteria_results: ExpertRubricDryRunCriterionResult[]
}

export interface ExpertCodeTestCase {
  name: string
  call: string
  expected: unknown
  is_hidden: boolean
  setup_sql?: string
}

export interface ExpertCodeChallengeItem {
  id: string
  concept_slug: string
  title: string
  language: CodeLanguage
  lab_type?: EngineeringLabType
  lab_config?: Record<string, unknown>
  prompt: string
  buggy_starter_code: string
  solution_code: string
  test_cases: ExpertCodeTestCase[]
  timeout_ms: number
  memory_limit_mb: number
  setup_sql: string | null
  is_active: boolean
  version: number
}

export interface ExpertCodeChallengesListResponse {
  concept_slug: string
  challenges: ExpertCodeChallengeItem[]
}

export interface ExpertCodeChallengeWritePayload {
  title: string
  language: CodeLanguage
  lab_type?: EngineeringLabType
  lab_config?: Record<string, unknown>
  prompt: string
  buggy_starter_code: string
  solution_code: string
  test_cases: ExpertCodeTestCase[]
  timeout_ms: number
  memory_limit_mb: number
  setup_sql?: string | null
}

export interface SandboxTestResultItem {
  name: string
  passed: boolean
  actual?: unknown
  expected?: unknown
  error?: string
  runtime_ms?: number
}

export interface ExpertCodeChallengeWriteResponse {
  item_id: string
  concept_slug: string
  version: number
  validation_run: {
    solution_passed_all_tests: boolean
    starter_failed_at_least_one: boolean
    runtime_ms: number
    memory_kb: number
    test_results: SandboxTestResultItem[]
  }
}

export interface CohortConceptMetric {
  concept_slug: string
  title: string
  tier: number
  surface_count: number
  applied_count: number
  deep_count: number
  mastery_count: number
  needs_review_count: number
  bottleneck_tier: number | null
  bottleneck_events: number
}

export interface CohortFailureHotspot {
  concept_slug: string
  title: string
  bottleneck_tier: number | null
  bottleneck_events: number
  fail_pressure: number
  decay_rate: number
  severity: 'high' | 'medium'
}

export interface CohortAnalyticsResponse {
  domain_slug: string
  total_active_learners: number
  total_needs_review_nodes: number
  concepts: CohortConceptMetric[]
  failure_hotspots?: CohortFailureHotspot[]
}
