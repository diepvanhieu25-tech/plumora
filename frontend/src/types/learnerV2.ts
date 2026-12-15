export interface DomainUserSummary {
  surface_count: number
  applied_count: number
  deep_count: number
  mastery_count: number
  needs_review_count: number
  placement_completed: boolean
}

export interface DomainListItem {
  slug: string
  title: string
  description: string
  total_nodes: number
  shared_nodes_count: number
  graph_version: number
  user_summary: DomainUserSummary
}

export interface DueReviewItem {
  domain_slug: string
  concept_slug: string
  title: string
  retention_ebbinghaus: number
}

export interface DomainsListResponse {
  domains: DomainListItem[]
  unique_concepts_total?: number
  unique_learned_total?: number
  unique_proficient_total?: number
  unique_mastery_total?: number
  unique_needs_review_total?: number
  avg_retention_ebbinghaus?: number | null
  due_review_items?: DueReviewItem[]
}

export interface SeGoalBlueprint {
  slug: string
  title: string
  description: string
  target_role: string
  primary_domain_slug: string
  path_mode?: 'se_adaptive' | 'focused_domain'
  goal_nodes: string[]
  default_weekly_minutes: number
}

export interface UserLearningPathResponse {
  domain_slug: string
  goal_blueprint_slug: string | null
  goal_type: 'full_domain' | 'target_concept' | string
  path_mode?: 'se_adaptive' | 'focused_domain'
  target_concept_slugs: string[]
  goal_subgraph_slugs: string[]
  weekly_minutes: number
  active_graph_version: number
  status: 'active' | 'completed' | string
  goal_nodes_total: number
  goal_nodes_deep_or_more: number
  goal_nodes_mastered: number
  progress_pct: number
}

export interface ActiveLearningPathResponse {
  has_active_goal: boolean
  active_path: UserLearningPathResponse | null
}

export interface UnlockedConceptRef {
  slug: string
  title: string
}

export interface DiagramNodeSpec {
  id: string
  label: string
  role?: string
  layer?: string
  x?: number
  y?: number
}

export interface DiagramEdgeSpec {
  from: string
  to: string
  label?: string
}

export interface DiagramStepSpec {
  id?: string
  step?: number
  title?: string
  caption?: string
  description?: string
  active_nodes?: string[]
  active_edges?: Array<[string, string]> | string[]
}

export interface DiagramFailureScenario {
  title?: string
  trigger_label?: string
  description?: string
  impact?: string
  failed_node?: string
  failed_nodes?: string[]
  failed_edges?: Array<[string, string]> | string[]
  mitigation?: string
}

export interface DiagramMicroCheck {
  id: string
  question?: string
  prompt?: string
  options: Record<string, string>
  correct_key?: string
  explanation?: string
  review_section?: string
}

export interface DiagramDsl {
  title: string
  nodes: DiagramNodeSpec[]
  edges: DiagramEdgeSpec[]
  steps: DiagramStepSpec[]
  failure_scenario?: DiagramFailureScenario | null
  micro_checks?: DiagramMicroCheck[]
}

export interface PrerequisiteTitleRef {
  slug: string
  title: string
}

export interface DomainRoadmapNode {
  node_idx: number
  slug: string
  title: string
  tier: number
  is_shared: boolean
  sdlc_cluster?: string
  prerequisites: string[]
  prerequisite_titles?: PrerequisiteTitleRef[]
  lesson_markdown: string
  diagram_dsl_json?: DiagramDsl | null
  depth_level_norm: number
  depth_label: string
  confidence: number
  stability_s: number
  retention_ebbinghaus: number
  effective_mastery?: number
  fail_streak?: number
  is_eligible: boolean
  needs_review: boolean
  code_practice_score: number
  highest_verified_tier?: number
  placement_cleared?: boolean
  has_code_challenge?: boolean
  playbook_completed?: boolean
  playbook_explicitly_completed?: boolean
  last_practiced_at?: string | null
  next_review_due_at?: string | null
}

export interface DomainRoadmapResponse {
  domain_slug: string
  domain_title: string
  graph_version: number
  nodes: DomainRoadmapNode[]
}

export interface ConceptPlaybookDetailResponse {
  domain_slug: string
  domain_title: string
  node: DomainRoadmapNode
}

export interface PlacementQuestionItem {
  question_id: string
  concept_slug: string
  concept_title?: string
  tier: number
  prompt: string
  options: Record<string, string>
}

export interface PlacementStartResponse {
  session_id: string
  domain_slug: string
  max_questions: number
  current_question: PlacementQuestionItem | null
}

export interface PlacementInitializedNode {
  concept_slug: string
  concept_title?: string
  depth_level_norm: number
  confidence: number
  stability_s: number
  uncertainty?: number
  placement_cleared?: boolean
}

export interface PlacementAnswerResponse {
  idempotent_replay: boolean
  step_passed: boolean
  is_unsure?: boolean
  placement_status: 'in_progress' | 'completed'
  next_question: PlacementQuestionItem | null
  initialized_nodes: PlacementInitializedNode[]
  se_competency_radar?: Record<string, number>
}

export interface DepthStepItem {
  question_id: string
  depth_tier: number
  task_type: string
  prompt: string
  options: Record<string, string> | null
  rubric_summary: Array<{ name: string; weight: number }> | null
}

export interface PriorCriterionStatus {
  score: number
  weight: number
  preserved_from_prior?: boolean
}

export interface AssessmentStartResponse {
  session_id: string
  concept_slug: string
  session_mode: 'depth_probe' | 'spaced_review'
  current_depth_tier: number
  step_item: DepthStepItem | null
  session_status?: string
  already_completed?: boolean
  attempts_used_at_tier?: number
  max_attempts_at_tier?: number
  steps_completed_in_session?: number
  prior_criteria_status?: Record<string, PriorCriterionStatus> | null
  updated_competency?: UpdatedCompetencyOut | null
  is_practice_retake?: boolean
  has_paused_practice_session?: boolean
}

export interface UpdatedCompetencyOut {
  depth_level_norm: number
  depth_label: string
  confidence: number
  stability_s: number
  stability_s_before?: number | null
  stability_s_after?: number | null
  retention_ebbinghaus: number
  next_review_due_at?: string | null
  highest_verified_tier?: number
  placement_cleared?: boolean
  effective_mastery?: number
}

export interface PlaybookCompleteResponse {
  domain_slug: string
  concept_slug: string
  playbook_completed: boolean
  idempotent_replay: boolean
  updated_competency: UpdatedCompetencyOut
  quick_check_explanations?: Record<string, string>
  unlocked_concepts?: UnlockedConceptRef[]
}

export interface TutorCriterionResult {
  name: string
  weight?: number
  score: number
  matched_keywords?: string[]
  missing_keywords?: string[]
  socratic_hint?: string | null
  feedback?: string | null
  preserved_from_prior?: boolean
}

export interface RemediationWeakCriterion {
  name: string
  score: number
  socratic_hint?: string | null
  missing_keywords?: string[]
}

export interface RemediationWeakPrerequisite {
  concept_slug: string
  title: string
  depth_level_norm: number
  retention_ebbinghaus: number
  playbook_href: string
}

export interface RemediationPlanOut {
  reason_vi: string
  failed_tier: number
  highest_passed_tier: number
  weak_criteria: RemediationWeakCriterion[]
  recommended_playbook_sections: string[]
  weak_prerequisites: RemediationWeakPrerequisite[]
  repeat_ceiling_count: number
  primary_cta: { label: string; href: string }
  secondary_cta: { label: string; next_tier: number }
}

export interface TutorFeedbackOut {
  summary: string
  criteria_results: TutorCriterionResult[]
}

export interface AssessmentSubmitResponse {
  attempt_id: string
  idempotent_replay: boolean
  step_score: number
  step_passed: boolean
  grader_source: string
  session_status: 'active' | 'ceiling_reached' | 'completed' | 'insufficient_evidence'
  next_depth_tier: number | null
  next_step_item: DepthStepItem | null
  updated_competency: UpdatedCompetencyOut
  tutor_feedback: TutorFeedbackOut | null
  unlocked_concepts?: UnlockedConceptRef[]
  concept_completed_now?: boolean
  attempts_used_at_tier?: number
  max_attempts_at_tier?: number
  steps_completed_in_session?: number
  remediation_plan?: RemediationPlanOut | null
}

export interface AssessmentAbandonResponse {
  session_id: string
  session_status: 'insufficient_evidence' | 'ceiling_reached' | 'completed' | string
  updated_competency: UpdatedCompetencyOut
}

export interface EngineeringLabConfig {
  pr_summary?: string
  ai_pr_context?: string
  incident_log?: string
  allow_code_sandbox_fallback?: boolean
  artifact_filename?: string
  artifact_language?: string
  artifact_lines?: string[]
  root_cause_options?: Array<{ id: string; label: string }>
  review_focus?: string[]
  requirements?: string[]
  schema_summary?: string
  [key: string]: unknown
}

export interface LastPassedReviewOut {
  selected_lines: number[]
  selected_causes: string[]
  review_explanation: string
  overall_score: number
  line_score: number
  cause_score: number
  rubric_score: number
  tutor_feedback?: TutorFeedbackOut | null
  line_feedback?: { matched?: number[]; missed?: number[]; extra?: number[] }
  cause_feedback?: { matched?: string[]; missed?: string[]; extra?: string[] }
}

export interface CodeChallengeOut {
  challenge_id: string
  concept_slug: string
  title: string
  language: 'python' | 'sql' | 'javascript'
  lab_type?: 'pr_review' | 'incident_triage' | 'pr_audit' | 'architecture_debug' | 'code_fix' | string
  lab_config?: EngineeringLabConfig
  prompt: string
  buggy_starter_code: string
  public_test_cases: Array<{ name: string; call: string; expected: unknown }>
  timeout_ms: number
  memory_limit_mb: number
  setup_sql?: string | null
  is_locked?: boolean
  current_depth_norm?: number
  highest_verified_tier?: number
  required_depth_norm?: number
  lock_reason?: string | null
  already_passed?: boolean
  last_passed_code?: string | null
  last_passed_review?: LastPassedReviewOut | null
  passed_at?: string | null
}

export interface CodeSandboxSubmitResponse {
  attempt_id: string
  idempotent_replay: boolean
  passed_tests: number
  total_tests: number
  code_score: number
  runtime_ms: number
  memory_kb: number
  test_results: Array<{
    name: string
    passed: boolean
    is_hidden?: boolean
    call?: string
    actual?: unknown
    expected?: unknown
    stdout?: string
    error?: string
  }>
  updated_competency: UpdatedCompetencyOut
  unlocked_concepts?: UnlockedConceptRef[]
  concept_completed_now?: boolean
  attempts_used_at_tier?: number
  max_attempts_at_tier?: number
}

export interface CodeSandboxRunResponse {
  challenge_id: string
  language: 'python' | 'sql' | 'javascript' | string
  passed_tests: number
  total_tests: number
  all_public_passed: boolean
  runtime_ms: number
  memory_kb: number
  test_results: CodeSandboxSubmitResponse['test_results']
}

export interface EngineeringLabReviewSubmitResponse {
  attempt_id: string
  idempotent_replay: boolean
  passed: boolean
  total_score: number
  line_score: number
  cause_score: number
  rubric_score: number
  grader_source: string
  line_feedback: { matched: number[]; missed: number[]; extra: number[] }
  cause_feedback: { matched: string[]; missed: string[]; extra: string[] }
  tutor_feedback: TutorFeedbackOut
  updated_competency: UpdatedCompetencyOut
  unlocked_concepts?: UnlockedConceptRef[]
  concept_completed_now?: boolean
  attempts_used_at_tier?: number
  max_attempts_at_tier?: number
}

export interface CodeSandboxRunResponse {
  challenge_id: string
  language: 'python' | 'sql' | 'javascript' | string
  passed_tests: number
  total_tests: number
  all_public_passed: boolean
  runtime_ms: number
  memory_kb: number
  test_results: CodeSandboxSubmitResponse['test_results']
}

export interface V2PlannedStep {
  step_order: number
  concept_slug: string
  title: string
  tier: number
  learning_mode: 'Learn_New' | 'Deep_Probe' | 'Code_Practice' | 'Spaced_Review'
  estimated_minutes: number
  goal_summary: string
  target_domain_slug?: string | null
}

export interface ClusterAccuracyStat {
  passed: number
  total: number
  raw_accuracy_pct: number | null
}

export interface V2RecommendedAction {
  concept_slug: string
  title: string
  tier: number
  learning_mode: 'Learn_New' | 'Deep_Probe' | 'Code_Practice' | 'Spaced_Review'
  reason_vi: string
  target_domain_slug?: string | null
}

export interface V2RecommendationResponse {
  domain_slug: string
  status: 'active' | 'completed'
  recommended_action: V2RecommendedAction | null
  alternative_action?: V2RecommendedAction | null
  planned_next_steps?: V2PlannedStep[]
  decision_factors?: string[]
  policy_source: string
  state_source: string
  guardrail_applied: boolean
  retention_alert: boolean
  checkpoint_sha256: string
  node_features_snapshot?: number[][]
  behavior_prob?: number
  predicted_value_v?: number
  policy_entropy?: number
  se_phase?: 'core_spine' | 'specialization' | string | null
  recommended_cluster?: string | null
  cluster_pass_rates?: Record<string, number>
  cluster_attempt_stats?: Record<string, ClusterAccuracyStat>
  session_fatigue_signal?: number
}

export interface FitAdvisorBlueprintOut {
  blueprint_slug: string
  domain_slug: string
  title: string
  target_role: string
  path_mode: 'se_adaptive' | 'focused_domain' | string
  fit_score_pct: number
  shared_mastered_count: number
  reason_vi: string
  is_active: boolean
  is_recommended_next: boolean
  is_completed?: boolean
  mastered_nodes_count?: number
  total_nodes_count?: number
  inherited_nodes_count?: number
}

export interface FitAdvisorResponse {
  active_domain_slug?: string | null
  active_blueprint_slug?: string | null
  should_suggest_pivot: boolean
  pivot_reason_vi?: string | null
  blueprints: FitAdvisorBlueprintOut[]
}
