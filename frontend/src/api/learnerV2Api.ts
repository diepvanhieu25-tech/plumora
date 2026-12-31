import type {
  ActiveLearningPathResponse,
  AssessmentAbandonResponse,
  AssessmentStartResponse,
  AssessmentSubmitResponse,
  CodeChallengeOut,
  CodeSandboxRunResponse,
  CodeSandboxSubmitResponse,
  ConceptPlaybookDetailResponse,
  DomainRoadmapResponse,
  DomainsListResponse,
  EngineeringLabReviewSubmitResponse,
  FitAdvisorResponse,
  LabHistoryResponse,
  PlacementAnswerResponse,
  PlacementStartResponse,
  PlaybookCompleteResponse,
  SeGoalBlueprint,
  UserLearningPathResponse,
  V2RecommendationResponse,
} from '../types'
import { requestJson } from './httpClient'

export async function apiGetDomains(signal?: AbortSignal): Promise<DomainsListResponse> {
  return requestJson('/api/v2/domains', { signal }, 'Không thể tải danh sách chuyên ngành')
}

export async function apiGetGoalBlueprints(
  signal?: AbortSignal,
): Promise<{ blueprints: SeGoalBlueprint[] }> {
  return requestJson('/api/v2/goal-blueprints', { signal }, 'Không thể tải mục tiêu lộ trình SE')
}

export async function apiGetLearningPath(
  domainSlug: string,
  signal?: AbortSignal,
): Promise<UserLearningPathResponse> {
  return requestJson(
    `/api/v2/domains/${encodeURIComponent(domainSlug)}/learning-path`,
    { signal },
    'Không thể tải cấu hình mục tiêu lộ trình',
  )
}

export async function apiGetActiveLearningPath(
  signal?: AbortSignal,
): Promise<ActiveLearningPathResponse> {
  return requestJson(
    '/api/v2/learning-paths/active',
    { signal },
    'Không thể tải mục tiêu lộ trình đang hoạt động',
  )
}

export async function apiPutLearningPath(
  domainSlug: string,
  payload: {
    goal_type: 'full_domain' | 'target_concept'
    goal_blueprint_slug?: string | null
    target_concept_slugs?: string[]
    weekly_minutes?: number
  },
): Promise<UserLearningPathResponse> {
  return requestJson(
    `/api/v2/domains/${encodeURIComponent(domainSlug)}/learning-path`,
    { method: 'PUT', body: JSON.stringify(payload) },
    'Không thể lưu mục tiêu lộ trình cá nhân',
  )
}

export async function apiSubmitZpdFeedback(
  attemptId: string,
  zpdFeedback: 'too_easy' | 'just_right' | 'too_hard',
): Promise<{ attempt_id: string; zpd_feedback: string }> {
  return requestJson(
    `/api/v2/attempts/${encodeURIComponent(attemptId)}/zpd-feedback`,
    { method: 'POST', body: JSON.stringify({ zpd_feedback: zpdFeedback }) },
    'Không thể gửi đánh giá độ phù hợp bài tập',
  )
}

export async function apiGetDomainRoadmap(
  domainSlug: string,
  signal?: AbortSignal,
): Promise<DomainRoadmapResponse> {
  return requestJson(
    `/api/v2/domains/${encodeURIComponent(domainSlug)}/roadmap`,
    { signal },
    'Không thể tải bản đồ lộ trình học tập',
  )
}

export async function apiGetConceptPlaybook(
  domainSlug: string,
  conceptSlug: string,
  signal?: AbortSignal,
): Promise<ConceptPlaybookDetailResponse> {
  return requestJson(
    `/api/v2/domains/${encodeURIComponent(domainSlug)}/concepts/${encodeURIComponent(conceptSlug)}`,
    { signal },
    'Không thể tải nội dung bài học',
  )
}

export async function apiCompletePlaybook(
  domainSlug: string,
  conceptSlug: string,
  submissionId?: string,
  quickCheckAnswers: Array<Record<string, string>> = [],
  enforceQuickCheck: boolean = false,
): Promise<PlaybookCompleteResponse> {
  return requestJson(
    `/api/v2/domains/${encodeURIComponent(domainSlug)}/concepts/${encodeURIComponent(conceptSlug)}/playbook/complete`,
    {
      method: 'POST',
      body: JSON.stringify({
        submission_id: submissionId ?? null,
        quick_check_answers: quickCheckAnswers,
        enforce_quick_check: enforceQuickCheck,
      }),
    },
    'Không thể xác nhận hoàn thành bài học lý thuyết',
  )
}

export async function apiStartPlacement(domainSlug: string): Promise<PlacementStartResponse> {
  return requestJson(
    `/api/v2/domains/${encodeURIComponent(domainSlug)}/placement/start`,
    { method: 'POST' },
    'Không thể bắt đầu bài đánh giá định vị đầu vào',
  )
}

export async function apiSkipPlacement(
  domainSlug: string,
): Promise<{ domain_slug: string; status: string; placement_completed: boolean }> {
  return requestJson(
    `/api/v2/domains/${encodeURIComponent(domainSlug)}/placement/skip`,
    { method: 'POST' },
    'Không thể bỏ qua bài định vị đầu vào lúc này',
  )
}

export async function apiSubmitPlacementAnswer(
  domainSlug: string,
  sessionId: string,
  submissionId: string,
  questionId: string,
  selectedOption: string,
): Promise<PlacementAnswerResponse> {
  return requestJson(
    `/api/v2/domains/${encodeURIComponent(domainSlug)}/placement/${encodeURIComponent(sessionId)}/answer`,
    {
      method: 'POST',
      body: JSON.stringify({
        submission_id: submissionId,
        question_id: questionId,
        selected_option: selectedOption,
      }),
    },
    'Lỗi khi nộp câu trả lời định vị',
  )
}

export async function apiStartAssessmentV2(
  domainSlug: string,
  conceptSlug: string,
  sessionMode: 'depth_probe' | 'spaced_review',
  forceRestart = false,
): Promise<AssessmentStartResponse> {
  return requestJson(
    '/api/v2/assessments/start',
    {
      method: 'POST',
      body: JSON.stringify({
        domain_slug: domainSlug,
        concept_slug: conceptSlug,
        session_mode: sessionMode,
        force_restart: forceRestart,
      }),
    },
    'Không thể mở phiên đánh giá',
  )
}

export async function apiSubmitAssessmentV2(
  sessionId: string,
  payload: {
    submission_id: string
    question_id: string
    selected_option?: string | null
    written_explanation?: string | null
    latency_ms?: number
    hint_count?: number
  },
): Promise<AssessmentSubmitResponse> {
  return requestJson(
    `/api/v2/assessments/${encodeURIComponent(sessionId)}/submit`,
    { method: 'POST', body: JSON.stringify(payload) },
    'Lỗi khi nộp bước đánh giá',
  )
}

export async function apiAbandonAssessmentV2(
  sessionId: string,
): Promise<AssessmentAbandonResponse> {
  return requestJson(
    `/api/v2/assessments/${encodeURIComponent(sessionId)}/abandon`,
    { method: 'POST' },
    'Không thể dừng phiên đánh giá',
  )
}

export async function apiGetCodeChallenge(
  conceptSlug: string,
  domainSlug?: string,
  signal?: AbortSignal,
): Promise<CodeChallengeOut> {
  const query = domainSlug ? `?domain_slug=${encodeURIComponent(domainSlug)}` : ''
  return requestJson(
    `/api/v2/concepts/${encodeURIComponent(conceptSlug)}/code-challenge${query}`,
    { signal },
    'Chủ đề này chưa có bài tập thực hành lập trình',
  )
}

export async function apiGetConceptLabHistory(
  conceptSlug: string,
  limit: number = 20,
  signal?: AbortSignal,
): Promise<LabHistoryResponse> {
  return requestJson(
    `/api/v2/concepts/${encodeURIComponent(conceptSlug)}/lab-history?limit=${limit}`,
    { signal },
    'Không thể tải lịch sử nộp bài Lab',
  )
}

export async function apiRunCodeSandbox(
  conceptSlug: string,
  payload: {
    challenge_id: string
    language: 'python' | 'sql' | 'javascript'
    source_code: string
  },
  domainSlug?: string,
): Promise<CodeSandboxRunResponse> {
  const query = domainSlug ? `?domain_slug=${encodeURIComponent(domainSlug)}` : ''
  return requestJson(
    `/api/v2/concepts/${encodeURIComponent(conceptSlug)}/code-sandbox/run${query}`,
    { method: 'POST', body: JSON.stringify(payload) },
    'Lỗi chạy thử bài tập lập trình',
  )
}

export async function apiSubmitCodeSandbox(
  conceptSlug: string,
  payload: {
    submission_id: string
    challenge_id: string
    language: 'python' | 'sql' | 'javascript'
    source_code: string
    latency_ms?: number
  },
  domainSlug?: string,
): Promise<CodeSandboxSubmitResponse> {
  const query = domainSlug ? `?domain_slug=${encodeURIComponent(domainSlug)}` : ''
  return requestJson(
    `/api/v2/concepts/${encodeURIComponent(conceptSlug)}/code-sandbox/submit${query}`,
    { method: 'POST', body: JSON.stringify(payload) },
    'Lỗi thực thi bài tập lập trình',
  )
}

export async function apiSubmitEngineeringLabReview(
  conceptSlug: string,
  payload: {
    submission_id: string
    challenge_id: string
    selected_lines: number[]
    selected_causes: string[]
    review_explanation: string
    latency_ms?: number
  },
  domainSlug?: string,
): Promise<EngineeringLabReviewSubmitResponse> {
  const query = domainSlug ? `?domain_slug=${encodeURIComponent(domainSlug)}` : ''
  return requestJson(
    `/api/v2/concepts/${encodeURIComponent(conceptSlug)}/engineering-lab/review-submit${query}`,
    { method: 'POST', body: JSON.stringify(payload) },
    'Lỗi khi chấm bài đánh giá Engineering Lab',
  )
}

export async function apiPatchSeFocusCluster(
  clusterSlug: string | null,
): Promise<UserLearningPathResponse> {
  return requestJson(
    '/api/v2/learning-paths/se-focus-cluster',
    {
      method: 'PATCH',
      body: JSON.stringify({ cluster_slug: clusterSlug }),
    },
    'Không thể cập nhật nhánh ưu tiên Pha 2 trên SE Toàn diện',
  )
}

export async function apiGetV2Recommendation(
  domainSlug: string,
  signal?: AbortSignal,
  preview?: boolean,
): Promise<V2RecommendationResponse> {
  return requestJson(
    '/api/v2/recommendations',
    {
      method: 'POST',
      body: JSON.stringify({ domain_slug: domainSlug, ...(preview ? { preview: true } : {}) }),
      signal,
    },
    'Không thể lấy gợi ý bước học tiếp theo',
  )
}


export interface DiscoveryQuestionItem {
  question_id: string
  cluster_slug: string
  concept_slug: string
  concept_title: string
  depth_tier: number
  prompt: string
  options: Record<string, string>
}

export interface DiscoveryBlueprintRecommendation {
  slug: string
  title: string
  description: string
  primary_domain_slug: string
  path_mode?: 'se_adaptive' | 'focused_domain'
  goal_nodes: string[]
  subgraph_size: number
  estimated_weeks: number
  fit_score: number
  challenge_track?: boolean
  score_breakdown: {
    interest: number
    zpd: number
    prereq_readiness: number
    time_fit: number
  }
  reasons: string[]
  guardrail_note?: string | null
}

export interface DiscoveryStatusResponse {
  completed: boolean
  skipped: boolean
  should_prompt_discovery: boolean
  completed_at?: string | null
  profile: {
    interest_tracks: string[]
    experience_level: string
    weekly_minutes: number
    cluster_scores: Record<string, number>
    recommended_blueprints: DiscoveryBlueprintRecommendation[]
    answered_count: number
  } | null
}

export interface DiscoverySubmitResponse {
  cluster_scores: Record<string, number>
  core_readiness: number
  answered_count: number
  recommended_blueprints: DiscoveryBlueprintRecommendation[]
}

export async function apiGetDiscoveryStatus(
  signal?: AbortSignal,
): Promise<DiscoveryStatusResponse> {
  return requestJson(
    '/api/v2/onboarding/discover/status',
    { signal },
    'Không thể kiểm tra trạng thái chẩn đoán đầu vào',
  )
}

export async function apiStartDiscovery(): Promise<{
  total_questions: number
  clusters: string[]
  questions: DiscoveryQuestionItem[]
}> {
  return requestJson(
    '/api/v2/onboarding/discover/start',
    { method: 'POST' },
    'Không thể khởi tạo bài chẩn đoán năng lực cá nhân',
  )
}

export async function apiSubmitDiscovery(payload: {
  interest_tracks: string[]
  riasec_scores?: Record<string, number>
  challenge_readiness?: 'steady' | 'balanced' | 'deep_dive'
  experience_level: 'beginner' | 'fresher' | 'junior_plus'
  weekly_minutes: number
  answers: Array<{
    question_id: string
    cluster_slug: string
    concept_slug: string
    selected_option: string
  }>
}): Promise<DiscoverySubmitResponse> {
  return requestJson(
    '/api/v2/onboarding/discover/submit',
    { method: 'POST', body: JSON.stringify(payload) },
    'Không thể phân tích kết quả chẩn đoán năng lực',
  )
}

export async function apiSkipDiscovery(): Promise<{ skipped: boolean }> {
  return requestJson(
    '/api/v2/onboarding/discover/skip',
    { method: 'POST' },
    'Không thể bỏ qua bước chẩn đoán',
  )
}

export interface UserNotificationItem {
  id: string
  category: string
  severity: 'info' | 'success' | 'warning' | 'error' | string
  title: string
  body: string
  action_url?: string | null
  is_read: boolean
  created_at: string
}

export async function apiGetNotifications(
  limit: number = 20,
): Promise<{ unread_count: number; total: number; notifications: UserNotificationItem[] }> {
  return requestJson(
    `/api/v2/notifications?limit=${limit}`,
    {},
    'Không thể tải danh sách thông báo',
  )
}

export async function apiMarkNotificationRead(notificationId: string): Promise<{ is_read: boolean }> {
  return requestJson(
    `/api/v2/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: 'PATCH' },
    'Không thể đánh dấu đã đọc',
  )
}

export async function apiMarkAllNotificationsRead(): Promise<{ marked_all_read: boolean }> {
  return requestJson(
    '/api/v2/notifications/read-all',
    { method: 'POST' },
    'Không thể đánh dấu tất cả đã đọc',
  )
}

export async function apiSnoozeConceptReview(
  conceptSlug: string,
  hours = 24,
): Promise<{ concept_slug: string; snoozed_until: string; hours: number }> {
  return requestJson(
    `/api/v2/concepts/${encodeURIComponent(conceptSlug)}/snooze-review`,
    { method: 'POST', body: JSON.stringify({ hours }) },
    'Không thể tạm hoãn nhắc ôn tập',
  )
}

export async function apiGetFitAdvisor(signal?: AbortSignal): Promise<FitAdvisorResponse> {
  return requestJson(
    '/api/v2/learning-paths/fit-advisor',
    { signal },
    'Không thể tải gợi ý độ phù hợp lộ trình',
  )
}
