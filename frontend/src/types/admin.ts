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
  scenario_a_known_domains: Record<string, BenchmarkPolicyMetrics>
  scenario_b_zero_shot_transfer: Record<string, BenchmarkPolicyMetrics>
}

export interface OnlineRlStatusResponse {
  buffer_count: number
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

export interface AdminLlmMonitorResponse {
  runtime: {
    configured: boolean
    model_name: string
    timeout_s: number
    circuit_open: boolean
    consecutive_failures: number
    daily_requests_used: number
    daily_tokens_used: number
    daily_request_limit: number
    daily_token_limit: number
  }
  telemetry: {
    total_calls: number
    llm_ok_count: number
    fallback_count: number
    timeout_count: number
    llm_success_rate: number
    fallback_rate: number
    p95_latency_ms: number
    tokens_logged: number
  }
  recent_logs: Array<{
    id: string
    caller_feature: string
    model_name: string
    status: string
    latency_ms: number
    tokens_total: number
    created_at: string
  }>
}

export interface AdminUserItem {
  id: string
  username: string
  display_name: string
  role: 'learner' | 'expert' | 'admin'
  cohort_type: 'pilot' | 'standard' | 'demo'
  is_active: boolean
  created_at: string
}

export interface AdminPilotLearnerCase {
  id: string
  username: string
  display_name: string
  cohort_type: string
  is_active: boolean
  goal_blueprints: string[]
  concepts_touched: number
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
  standard_users_count: number
  avg_pilot_mastery: number
  total_pilot_attempts: number
  total_pilot_rl_decisions: number
  pilot_zpd_feedback: { just_right: number; too_hard: number; too_easy: number }
  case_studies: AdminPilotLearnerCase[]
}

export interface ManualOutboxRelayResponse {
  status: string
  relayed: number
  consumed: number
  acked: number
  reclaimed: number
  dlq: number
  transient_errors: number
}

export interface StreamDlqEntry {
  stream: string
  msg_id: string
  fields: Record<string, string>
}

export interface StreamsDlqResponse {
  redis_connected: boolean
  dlq_count: number
  entries: StreamDlqEntry[]
}

export interface SystemHealthResponse {
  mode?: string
  db_dialect?: string
  services: Record<string, string>
  postgres_connected?: boolean
  rl_checkpoint_verified?: boolean
  schemas_isolated: boolean
  outbox_pending_count: number
  outbox_pending_by_event_type?: Record<string, number>
  stream_lengths_by_event_type?: Record<string, number>
  dlq_count?: number
  redis_connected: boolean
  redis_stream_lag_ms: number
  redis_stream_pending_age_ms?: number | null
  outbox_commit_to_consume_last_ms?: number | null
  outbox_commit_to_consume_p95_ms?: number | null
  outbox_commit_to_consume_samples?: number
  consumer_group_active?: boolean
  redis_stream_pending?: number
  graph_cache_hit_rate: number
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
  top_concepts: Array<{ concept_slug: string; count: number; share_pct?: number }>
  recent_decisions: AdminRlAnalyticsDecisionItem[]
}
