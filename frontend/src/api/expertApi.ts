import type {
  CohortAnalyticsResponse,
  ExpertCodeChallengeWritePayload,
  ExpertCodeChallengeWriteResponse,
  ExpertCodeChallengesListResponse,
  ExpertConceptDeleteImpactResponse,
  ExpertConceptDeprecatePayload,
  ExpertConceptDeprecateResponse,
  ExpertCopilotDraftResponse,
  ExpertDomainCreatePayload,
  ExpertDomainCreateResponse,
  ExpertDomainGraphResponse,
  ExpertDomainReadinessResponse,
  ExpertDomainSummaryItem,
  ExpertDomainUpdatePayload,
  ExpertGoalBlueprintItem,
  ExpertGoalBlueprintPayload,
  ExpertGraphUpdateResponse,
  ExpertQuestionDeleteResponse,
  ExpertQuestionWritePayload,
  ExpertQuestionWriteResponse,
  ExpertQuestionsListResponse,
  ExpertRubricDryRunPayload,
  ExpertRubricDryRunResponse,
  ExpertShadowCheckResponse,
  ExpertUpdateGraphPayload,
} from '../types/expert'
import { requestJson } from './httpClient'

export async function apiExpertCreateDomain(
  payload: ExpertDomainCreatePayload,
): Promise<ExpertDomainCreateResponse> {
  return requestJson<ExpertDomainCreateResponse>(
    '/api/v2/expert/domains',
    { method: 'POST', body: JSON.stringify(payload) },
    'Không thể tạo lĩnh vực',
  )
}

export async function apiExpertUpdateDomain(
  domainSlug: string,
  payload: ExpertDomainUpdatePayload,
): Promise<ExpertDomainSummaryItem> {
  return requestJson<ExpertDomainSummaryItem>(
    `/api/v2/expert/domains/${encodeURIComponent(domainSlug)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    'Không thể cập nhật thông tin lĩnh vực',
  )
}

export async function apiExpertDeleteDraftDomain(
  domainSlug: string,
): Promise<{ deleted: boolean; slug: string }> {
  return requestJson<{ deleted: boolean; slug: string }>(
    `/api/v2/expert/domains/${encodeURIComponent(domainSlug)}`,
    { method: 'DELETE' },
    'Không thể xóa lĩnh vực nháp',
  )
}

export async function apiExpertGetDomainGraph(
  domainSlug: string,
): Promise<ExpertDomainGraphResponse> {
  return requestJson<ExpertDomainGraphResponse>(
    `/api/v2/expert/domains/${encodeURIComponent(domainSlug)}/graph`,
    {},
    'Không thể tải đồ thị kiến thức lĩnh vực',
  )
}

export async function apiExpertUpdateGraph(
  domainSlug: string,
  payload: ExpertUpdateGraphPayload,
): Promise<ExpertGraphUpdateResponse> {
  return requestJson<ExpertGraphUpdateResponse>(
    `/api/v2/expert/domains/${encodeURIComponent(domainSlug)}/graph`,
    { method: 'PUT', body: JSON.stringify(payload) },
    'Lỗi kiểm tra đồ thị DAG',
  )
}

export async function apiExpertListQuestions(
  conceptSlug: string,
): Promise<ExpertQuestionsListResponse> {
  return requestJson<ExpertQuestionsListResponse>(
    `/api/v2/expert/concepts/${encodeURIComponent(conceptSlug)}/questions`,
    {},
    'Không thể tải danh sách câu hỏi',
  )
}

export async function apiExpertCreateQuestion(
  conceptSlug: string,
  payload: ExpertQuestionWritePayload,
): Promise<ExpertQuestionWriteResponse> {
  return requestJson<ExpertQuestionWriteResponse>(
    `/api/v2/expert/concepts/${encodeURIComponent(conceptSlug)}/questions`,
    { method: 'POST', body: JSON.stringify(payload) },
    'Lỗi lưu câu hỏi & Rubric',
  )
}

export async function apiExpertUpdateQuestion(
  questionId: string,
  payload: ExpertQuestionWritePayload,
): Promise<ExpertQuestionWriteResponse> {
  return requestJson<ExpertQuestionWriteResponse>(
    `/api/v2/expert/questions/${encodeURIComponent(questionId)}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    'Lỗi cập nhật câu hỏi & Rubric',
  )
}

export async function apiExpertDeleteQuestion(
  questionId: string,
): Promise<ExpertQuestionDeleteResponse> {
  return requestJson<ExpertQuestionDeleteResponse>(
    `/api/v2/expert/questions/${encodeURIComponent(questionId)}`,
    { method: 'DELETE' },
    'Không thể xóa câu hỏi',
  )
}

export async function apiExpertRubricDryRun(
  payload: ExpertRubricDryRunPayload,
): Promise<ExpertRubricDryRunResponse> {
  return requestJson<ExpertRubricDryRunResponse>(
    '/api/v2/expert/rubric/dry-run',
    { method: 'POST', body: JSON.stringify(payload) },
    'Không thể chạy thử bộ chấm Rubric',
  )
}

export async function apiExpertListCodeChallenges(
  conceptSlug: string,
): Promise<ExpertCodeChallengesListResponse> {
  return requestJson<ExpertCodeChallengesListResponse>(
    `/api/v2/expert/concepts/${encodeURIComponent(conceptSlug)}/code-challenges`,
    {},
    'Không thể tải danh sách bài tập Code Sandbox',
  )
}

export async function apiExpertPublishCodeChallenge(
  conceptSlug: string,
  payload: ExpertCodeChallengeWritePayload,
): Promise<ExpertCodeChallengeWriteResponse> {
  return requestJson<ExpertCodeChallengeWriteResponse>(
    `/api/v2/expert/concepts/${encodeURIComponent(conceptSlug)}/code-challenges`,
    { method: 'PUT', body: JSON.stringify(payload) },
    'Lỗi kiểm chứng & xuất bản bài tập Code Sandbox',
  )
}

export async function apiExpertArchiveCodeChallenge(
  conceptSlug: string,
  challengeId: string,
): Promise<{ archived: boolean; item_id: string; concept_slug: string }> {
  return requestJson<{ archived: boolean; item_id: string; concept_slug: string }>(
    `/api/v2/expert/concepts/${encodeURIComponent(conceptSlug)}/code-challenges/${encodeURIComponent(challengeId)}`,
    { method: 'DELETE' },
    'Không thể lưu trữ bài tập Engineering Lab',
  )
}

export async function apiExpertGetCohortAnalytics(
  domainSlug: string,
): Promise<CohortAnalyticsResponse> {
  return requestJson<CohortAnalyticsResponse>(
    `/api/v2/expert/analytics/cohort?domain_slug=${encodeURIComponent(domainSlug)}`,
    {},
    'Không thể tải dữ liệu phân tích nhóm học viên',
  )
}


export async function apiExpertPatchPlaybook(
  conceptSlug: string,
  lessonMarkdown: string,
): Promise<{
  concept_slug: string
  updated_domains_count: number
  affected_domains: string[]
  markdown_length: number
}> {
  return requestJson(
    `/api/v2/expert/concepts/${encodeURIComponent(conceptSlug)}/playbook`,
    {
      method: 'PATCH',
      body: JSON.stringify({ lesson_markdown: lessonMarkdown }),
    },
    'Không thể lưu nội dung Playbook',
  )
}

export async function apiExpertDryRunCodeChallenge(
  payload: ExpertCodeChallengeWritePayload,
): Promise<{
  verified: boolean
  solution_passed: boolean
  starter_failed: boolean
  runtime_ms: number
  memory_kb: number
  passed_tests: number
  total_tests: number
  test_results: Array<{ name: string; passed: boolean; error?: string | null }>
}> {
  return requestJson(
    '/api/v2/expert/code-challenges/dry-run',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    'Lỗi chạy thử Code Sandbox (Dry-Run)',
  )
}

export async function apiExpertListDomains(): Promise<{ domains: ExpertDomainSummaryItem[] }> {
  return requestJson('/api/v2/expert/domains', {}, 'Không thể tải danh sách lĩnh vực (Draft & Published)')
}

export async function apiExpertGetDomainReadiness(
  domainSlug: string,
): Promise<ExpertDomainReadinessResponse> {
  return requestJson(
    `/api/v2/expert/domains/${encodeURIComponent(domainSlug)}/readiness`,
    {},
    'Không thể tải bảng kiểm duyệt Readiness Matrix',
  )
}

export async function apiExpertPublishDomain(
  domainSlug: string,
): Promise<{ domain_slug: string; lifecycle_status: string; is_published: boolean; graph_version: number }> {
  return requestJson(
    `/api/v2/expert/domains/${encodeURIComponent(domainSlug)}/publish`,
    { method: 'PATCH' },
    'Chưa đủ điều kiện xuất bản lĩnh vực',
  )
}

export async function apiExpertPublishConcept(
  domainSlug: string,
  conceptSlug: string,
): Promise<{ domain_slug: string; concept_slug: string; lifecycle_status: string; graph_version: number }> {
  return requestJson(
    `/api/v2/expert/domains/${encodeURIComponent(domainSlug)}/concepts/${encodeURIComponent(conceptSlug)}/publish`,
    { method: 'PATCH' },
    'Khái niệm chưa đủ 5 trụ cột để xuất bản lên Learn',
  )
}

export async function apiExpertUnpublishConcept(
  domainSlug: string,
  conceptSlug: string,
): Promise<{ domain_slug: string; concept_slug: string; lifecycle_status: string; graph_version: number }> {
  return requestJson(
    `/api/v2/expert/domains/${encodeURIComponent(domainSlug)}/concepts/${encodeURIComponent(conceptSlug)}/unpublish`,
    { method: 'PATCH' },
    'Không thể chuyển khái niệm về Nháp',
  )
}

export async function apiExpertShadowTopologyCheck(
  domainSlug: string,
  episodes: number = 30,
): Promise<ExpertShadowCheckResponse> {
  return requestJson(
    `/api/v2/expert/domains/${encodeURIComponent(domainSlug)}/shadow-topology-check`,
    { method: 'POST', body: JSON.stringify({ episodes }) },
    'Lỗi chạy Shadow Topology Check',
  )
}

export async function apiExpertListGoalBlueprints(): Promise<{
  blueprints: ExpertGoalBlueprintItem[]
  total: number
}> {
  return requestJson('/api/v2/expert/goal-blueprints', {}, 'Không thể tải khuôn mẫu mục tiêu SE')
}

export async function apiExpertCreateGoalBlueprint(
  payload: ExpertGoalBlueprintPayload,
): Promise<ExpertGoalBlueprintItem> {
  return requestJson(
    '/api/v2/expert/goal-blueprints',
    { method: 'POST', body: JSON.stringify(payload) },
    'Không thể tạo khuôn mẫu mục tiêu SE',
  )
}

export async function apiExpertUpdateGoalBlueprint(
  slug: string,
  payload: ExpertGoalBlueprintPayload,
): Promise<ExpertGoalBlueprintItem> {
  return requestJson(
    `/api/v2/expert/goal-blueprints/${encodeURIComponent(slug)}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    'Không thể cập nhật khuôn mẫu mục tiêu SE',
  )
}

export async function apiExpertDeleteGoalBlueprint(
  slug: string,
): Promise<{ deleted: boolean; slug: string }> {
  return requestJson<{ deleted: boolean; slug: string }>(
    `/api/v2/expert/goal-blueprints/${encodeURIComponent(slug)}`,
    { method: 'DELETE' },
    'Không thể xóa khuôn mẫu mục tiêu SE',
  )
}

export async function apiExpertCopilotDraftConcept(payload: {
  domain_slug: string
  sdlc_cluster: string
  concept_slug?: string
  title: string
  tier: number
  lab_type?: 'code_fix' | 'pr_review' | 'incident_triage'
  language?: 'python' | 'javascript' | 'sql'
  notes?: string
  regenerate_pillar?: 'playbook' | 'diagram' | 'questions' | 'lab'
  existing_draft?: ExpertCopilotDraftResponse['draft']
  pillar_instruction?: string
}): Promise<ExpertCopilotDraftResponse> {
  return requestJson(
    '/api/v2/expert/copilot/draft-concept',
    { method: 'POST', body: JSON.stringify(payload) },
    'Không thể sinh bản nháp từ AI Authoring Copilot',
  )
}

export async function apiExpertPatchDiagram(
  conceptSlug: string,
  diagramDslJson: Record<string, unknown>,
): Promise<{ concept_slug: string; nodes_count: number }> {
  return requestJson(
    `/api/v2/expert/concepts/${encodeURIComponent(conceptSlug)}/diagram`,
    { method: 'PATCH', body: JSON.stringify({ diagram_dsl_json: diagramDslJson }) },
    'Không thể lưu sơ đồ kiến trúc động (DSL)',
  )
}

export async function apiExpertGetDeleteImpact(
  domainSlug: string,
  conceptSlug: string,
): Promise<ExpertConceptDeleteImpactResponse> {
  return requestJson(
    `/api/v2/expert/domains/${encodeURIComponent(domainSlug)}/concepts/${encodeURIComponent(conceptSlug)}/delete-impact`,
    { method: 'GET' },
    'Không thể kiểm tra tác động khi xóa khái niệm',
  )
}

export async function apiExpertDeprecateConcept(
  domainSlug: string,
  conceptSlug: string,
  payload: ExpertConceptDeprecatePayload,
): Promise<ExpertConceptDeprecateResponse> {
  return requestJson(
    `/api/v2/expert/domains/${encodeURIComponent(domainSlug)}/concepts/${encodeURIComponent(conceptSlug)}/deprecate`,
    { method: 'POST', body: JSON.stringify(payload) },
    'Không thể ngưng dùng (deprecate) và nối lại cạnh tiên quyết cho khái niệm',
  )
}
