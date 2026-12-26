import type {
  TutorFeedbackOut,
  UnlockedConceptRef,
  UpdatedCompetencyOut,
} from './learnerV2'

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

export interface CodeSandboxTestResult {
  name: string
  passed: boolean
  is_hidden?: boolean
  call?: string
  actual?: unknown
  expected?: unknown
  stdout?: string
  error?: string
}

export interface LastPassedCodeResultOut {
  attempt_id: string
  passed_tests: number
  total_tests: number
  code_score: number
  runtime_ms: number
  memory_kb: number
  test_results: CodeSandboxTestResult[]
}

export interface LabHistoryItemOut {
  attempt_id: string
  attempt_type: 'code_sandbox' | 'engineering_lab_review' | string
  passed: boolean
  score: number
  created_at: string
  runtime_ms?: number | null
  memory_kb?: number | null
  passed_tests?: number | null
  total_tests?: number | null
  submitted_code?: string | null
  test_results?: CodeSandboxTestResult[]
  submitted_lines?: number[]
  submitted_causes?: string[]
  submitted_explanation?: string | null
  line_score?: number | null
  cause_score?: number | null
  rubric_score?: number | null
  tutor_feedback?: TutorFeedbackOut | null
  line_feedback?: { matched?: number[]; missed?: number[]; extra?: number[] }
  cause_feedback?: { matched?: string[]; missed?: string[]; extra?: string[] }
}

export interface LabHistoryResponse {
  concept_slug: string
  attempts: LabHistoryItemOut[]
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
  last_passed_result?: LastPassedCodeResultOut | null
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
  test_results: CodeSandboxTestResult[]
  updated_competency: UpdatedCompetencyOut
  unlocked_concepts?: UnlockedConceptRef[]
  concept_completed_now?: boolean
  domain_completed?: boolean
  se_phase1_completed?: boolean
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
  test_results: CodeSandboxTestResult[]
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
  domain_completed?: boolean
  se_phase1_completed?: boolean
  attempts_used_at_tier?: number
  max_attempts_at_tier?: number
}
