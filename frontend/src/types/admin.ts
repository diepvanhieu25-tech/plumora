export interface ModelEvalMetrics {
  eval_episodes?: number
  domains_evaluated?: string[]
  candidate_mean_reward?: number
  active_mean_reward?: number
  reward_delta?: number
  invalid_action_rate_unmasked?: number
  masked_violation_rate?: number
  mean_reward_ratio_vs_prod?: number
  eval_source?: string
  block_reasons?: string[]
  previous_active_model_id?: string
  last_activation_reason?: string
  last_rollback_reason?: string
  retrain_reason?: {
    domain_slug?: string | null
    graph_version?: number | null
    unmasked_validity_rate?: number | null
    masked_violation_rate?: number | null
    completion_rate?: number | null
    reason?: string | null
    flagged_at?: string | null
  }
}

export interface ModelRegistryItem {
  model_id: string
  version_tag: string
  checkpoint_sha256: string
  kl_divergence: number
  gate_verdict: 'PASSED' | 'BLOCKED'
  is_active: boolean
  retrain_recommended?: boolean
  created_at: string
  activated_at?: string | null
  eval_metrics?: ModelEvalMetrics
  training_history?: Record<string, unknown>
  benchmark_4tier?: Record<string, unknown>
  sanity_checks?: PolicySanityChecksResponse
}

export interface BenchmarkPolicyMetrics {
  episodes: number
  mean_reward: number
  std_reward: number
  median_reward?: number
  iqr_reward?: number
  steps_to_completion?: number
  std_steps_to_completion?: number
  median_steps_to_completion?: number
  iqr_steps_to_completion?: number
  invalid_action_rate: number
  prerequisite_violation_rate?: number
  redundant_action_rate?: number
  masked_violation_rate: number
  completion_rate: number
}

export interface BenchmarkReportData {
  eval_seed: number
  episodes: number
  checkpoint_sha256: string
  selected_seed: number
  scenario_a_se_adaptive?: Record<string, BenchmarkPolicyMetrics>
  scenario_b_focused_domains?: Record<string, BenchmarkPolicyMetrics>
  scenario_c_zero_shot_transfer?: Record<string, BenchmarkPolicyMetrics>
  scenario_a_known_domains: Record<string, BenchmarkPolicyMetrics>
  scenario_b_zero_shot_transfer: Record<string, BenchmarkPolicyMetrics>
}

export interface OnlineRlStatusResponse {
  buffer_count: number
  total_buffer_count?: number
  new_samples_since_last_train?: number
  last_online_train_at?: string | null
  recommended_batch_preset?: number
  kl_target_max: number
  active_model: ModelRegistryItem | null
  models: ModelRegistryItem[]
  benchmark_report?: BenchmarkReportData | null
}

export interface MicroBatchTrainResponse {
  candidate_model_id: string
  version_tag: string
  checkpoint_sha256: string
  kl_divergence: number
  safety_eval: {
    gate_verdict: 'PASSED' | 'BLOCKED'
    invalid_action_rate_unmasked: number
    masked_violation_rate: number
    mean_reward_ratio_vs_prod: number
    block_reasons?: string[]
  }
}

export type OnlineRlJobStatus =
  | 'queued'
  | 'preparing_batch'
  | 'ppo_training'
  | 'evaluating_safety'
  | 'completed'
  | 'failed'

export interface OnlineRlJobResponse {
  id: string
  status: OnlineRlJobStatus
  progress_pct: number
  stage_detail: string
  batch_size: number
  kl_target_max: number
  candidate_model_id?: string | null
  result?: MicroBatchTrainResponse | null
  error_message?: string | null
  started_at: string
  updated_at: string
  finished_at?: string | null
}

export interface ModelSwitchResponse {
  active_model_id: string
  previous_model_id: string | null
  active_checkpoint_sha256: string
  switched_at: string
  switch_latency_ms: number
  reason?: string
}

export interface BufferTransitionItem {
  id: string
  event_id: string
  user_id: string
  domain_slug: string
  concept_slug: string
  action_mode: string
  reward: number
  depth_before: number | null
  depth_after: number | null
  created_at: string
}

export interface OnlineRlBufferSummaryResponse {
  total_transitions: number
  non_demo_samples?: number
  excluded_demo_samples?: number
  avg_behavior_prob?: number | null
  by_domain: Record<string, number>
  by_mode: Record<string, number>
  reward_stats: {
    mean: number
    min: number
    max: number
  }
  recent_transitions: BufferTransitionItem[]
}

export interface PolicyInspectRequestPayload {
  domain_slug: string
  user_id?: string | null
  simulated_time_offset_days: number
  checkpoint_model_id?: string | null
}

export interface PolicyInspectNodeRow {
  node_idx: number
  concept_slug: string
  title: string
  tier: number
  has_code_challenge: boolean
  features: number[]
  valid_modes: Record<string, boolean>
  raw_probs: Record<string, number>
  guarded_probs: Record<string, number>
}

export interface PolicyInspectResponse {
  domain_slug: string
  user_id: string
  simulated_time_offset_days: number
  model_version: string
  checkpoint_sha256: string
  value_estimate_v?: number
  unmasked_valid?: boolean
  selected_action: {
    concept_slug: string
    node_idx: number
    learning_mode: string
    policy_source: string
    guardrail_applied: boolean
  }
  nodes: PolicyInspectNodeRow[]
}

export interface PolicySanityCheckItem {
  id: string
  title: string
  passed: boolean
  evidence: Record<string, unknown>
}

export interface PolicySanityChecksResponse {
  model_version: string
  checkpoint_sha256: string
  domain_slug: string
  passed_count: number
  total_checks: number
  all_passed: boolean
  checked_at: string
  checks: PolicySanityCheckItem[]
}

export interface AdminUserItem {
  id: string
  username: string
  email?: string | null
  email_verified?: boolean
  auth_provider?: string
  display_name: string
  role: 'learner' | 'expert' | 'admin'
  cohort_type: 'pilot' | 'standard' | 'demo' | 'qa_internal'
  is_active: boolean
  last_login_at?: string | null
  created_at: string
}

export interface ModelDeleteResponse {
  deleted_model_id: string
  version_tag: string
  file_removed: boolean
}

export interface BlockedCleanupResponse {
  deleted_count: number
  deleted_versions: string[]
  files_removed: number
}

export interface UserDeleteResponse {
  deleted_user_id: string
  username: string
}

export interface AdminPilotLearnerCase {
  id: string
  username: string
  display_name: string
  cohort_type: string
  is_active: boolean
  active_goal_blueprint?: string | null
  goal_blueprints: string[]
  concepts_touched: number
  concepts_proficient?: number
  concepts_mastered: number
  avg_mastery: number
  attempts_count: number
  rl_decisions_count: number
  zpd_feedback: { just_right: number; too_hard: number; too_easy: number }
  created_at: string
}

export interface AdminPilotSummaryResponse {
  pilot_users_count: number
  demo_users_excluded: number
  qa_internal_users_excluded?: number
  standard_users_count: number
  avg_pilot_mastery: number
  total_pilot_attempts: number
  total_pilot_rl_decisions: number
  pilot_zpd_feedback: { just_right: number; too_hard: number; too_easy: number }
  case_studies: AdminPilotLearnerCase[]
}

export interface AdminRlAnalyticsDecisionItem {
  id: string
  user_id: string
  domain_slug: string
  recommended_concept_slug: string | null
  recommended_mode: string | null
  policy_source: string
  state_source: string
  guardrail_applied: boolean
  checkpoint_sha256: string
  created_at: string | null
}

export interface AdminRlAnalyticsResponse {
  total_recommendations: number
  guardrail_intervention_rate: number
  guardrail_real_intervention_rate?: number
  unmasked_policy_accuracy?: number
  fallback_rate: number
  redis_cache_hit_rate: number
  critic_explained_variance_r2?: number | null
  delayed_transfer_accuracy?: number | null
  follow_through_rate?: number | null
  available_domains?: string[]
  zpd_distribution?: {
    from_outcomes: { just_right: number; too_hard: number; too_easy: number; total: number; zpd_hit_rate: number }
    from_pilot_feedback: { just_right: number; too_hard: number; too_easy: number; total: number; just_right_rate: number }
    effective_zpd_rate?: number | null
    effective_source?: 'pilot_feedback' | 'outcomes' | 'none'
    effective_sample_count?: number
  }
  training_data_quality_gate_status?: {
    total_buffer_samples: number
    pilot_samples: number
    by_graph_version: Record<string, number>
    max_homogeneous_batch: number
    min_pilot_batch_size: number
    behavior_prob_valid_rate: number
    non_trivial_transition_rate: number
    retrain_recommended: boolean
    status: string
  }
  policy_source_counts?: Record<string, number>
  policy_source_distribution?: Record<string, number>
  by_mode: Array<{ mode: string; count: number; share_pct?: number; ratio?: number }>
  by_domain: Array<{ domain_slug: string; count: number; share_pct?: number; ratio?: number }>
  top_concepts: Array<{ concept_slug: string; title?: string; count: number; share_pct?: number }>
  recent_decisions: AdminRlAnalyticsDecisionItem[]
}

export interface AdminLlmRuntimeHealth {
  configured: boolean
  model_name: string
  grader_model: string
  copilot_model: string
  pregate_enabled: boolean
  timeout_s: number
  circuit_open: boolean
  circuit_cooldown_remaining_s: number
  consecutive_failures: number
  daily_requests_used: number
  daily_tokens_used: number
  daily_request_limit: number
  daily_token_limit: number
}

export interface AdminLlmSummaryMetrics {
  total_calls: number
  llm_ok_calls: number
  fallback_calls: number
  timeout_calls: number
  quota_exceeded_calls: number
  circuit_open_calls: number
  success_rate: number
  avg_latency_ms: number
  p95_latency_ms: number
  total_tokens: number
  estimated_cost_usd: number
  estimated_cost_vnd: number
}

export interface AdminLlmFeatureBreakdown {
  caller_feature: string
  total_calls: number
  llm_ok_calls: number
  fallback_calls: number
  total_tokens: number
  avg_latency_ms: number
  estimated_cost_usd: number
  estimated_cost_vnd: number
}

export interface AdminLlmLogItem {
  id: string
  created_at: string
  caller_feature: string
  model_name: string
  status: string
  latency_ms: number
  tokens_total: number
  error_summary?: string | null
}

export interface AdminLlmObservabilityResponse {
  runtime: AdminLlmRuntimeHealth
  summary_24h: AdminLlmSummaryMetrics
  summary_all: AdminLlmSummaryMetrics
  by_feature: AdminLlmFeatureBreakdown[]
  recent_logs: AdminLlmLogItem[]
  pricing_note: string
}

export interface AdminLlmPingResponse {
  ok: boolean
  status: string
  model_name: string
  latency_ms: number
  tokens_total: number
  error_summary?: string | null
  runtime: AdminLlmRuntimeHealth
}
