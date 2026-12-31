import type {
  AdminLlmObservabilityResponse,
  AdminLlmPingResponse,
  AdminLlmRuntimeHealth,
  AdminPilotLearnerCase,
  AdminPilotSummaryResponse,
  AdminRlAnalyticsResponse,
  AdminUserItem,
  BlockedCleanupResponse,
  MicroBatchTrainResponse,
  ModelDeleteResponse,
  ModelSwitchResponse,
  OnlineRlBufferSummaryResponse,
  OnlineRlStatusResponse,
  PolicyInspectRequestPayload,
  PolicyInspectResponse,
  PolicySanityChecksResponse,
  UserDeleteResponse,
} from '../types/admin'
import { requestJson } from './httpClient'

export async function apiAdminGetOnlineRlStatus(): Promise<OnlineRlStatusResponse> {
  return requestJson<OnlineRlStatusResponse>(
    '/api/v2/admin/online-rl/status',
    {},
    'Không thể tải trạng thái Online RL',
  )
}

export async function apiAdminGetBufferSummary(
  recentLimit: number = 20,
): Promise<OnlineRlBufferSummaryResponse> {
  return requestJson<OnlineRlBufferSummaryResponse>(
    `/api/v2/admin/online-rl/buffer-summary?recent_limit=${recentLimit}`,
    {},
    'Không thể tải thống kê Kho Kinh nghiệm (Experience Buffer)',
  )
}

export async function apiAdminInspectPolicy(
  payload: PolicyInspectRequestPayload,
): Promise<PolicyInspectResponse> {
  return requestJson<PolicyInspectResponse>(
    '/api/v2/admin/online-rl/policy-inspect',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    'Không thể kiểm tra phân phối chính sách mô hình',
  )
}

export async function apiAdminRunMicroBatch(
  batchSize: number = 128,
  klTargetMax: number = 0.02,
): Promise<MicroBatchTrainResponse> {
  return requestJson<MicroBatchTrainResponse>(
    '/api/v2/admin/online-rl/micro-batch',
    {
      method: 'POST',
      body: JSON.stringify({ batch_size: batchSize, kl_target_max: klTargetMax }),
    },
    'Không thể chạy lô tinh chỉnh Online RL',
  )
}

export async function apiAdminActivateModel(
  modelId: string,
  reason: string = 'Admin verified via Safety Gate',
): Promise<ModelSwitchResponse> {
  return requestJson<ModelSwitchResponse>(
    `/api/v2/admin/models/${encodeURIComponent(modelId)}/activate`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
    'Không thể kích hoạt mô hình',
  )
}

export async function apiAdminStartOnlineRlJob(
  batchSize = 128,
  klTargetMax = 0.02,
): Promise<import('../types/admin').OnlineRlJobResponse> {
  return requestJson(
    '/api/v2/admin/online-rl/jobs',
    {
      method: 'POST',
      body: JSON.stringify({ batch_size: batchSize, kl_target_max: klTargetMax }),
    },
    'Không thể khởi chạy tiến trình tinh chỉnh Online RL',
  )
}

export async function apiAdminGetLatestOnlineRlJob(): Promise<{
  job: import('../types/admin').OnlineRlJobResponse | null
}> {
  return requestJson(
    '/api/v2/admin/online-rl/jobs/latest',
    {},
    'Không thể kiểm tra tiến trình Online RL gần nhất',
  )
}

export async function apiAdminGetOnlineRlJob(
  jobId: string,
): Promise<import('../types/admin').OnlineRlJobResponse> {
  return requestJson(
    `/api/v2/admin/online-rl/jobs/${encodeURIComponent(jobId)}`,
    {},
    'Không thể cập nhật tiến độ tiến trình Online RL',
  )
}

export async function apiAdminRollbackModel(
  reason: string = 'Rollback from Admin Console',
): Promise<ModelSwitchResponse> {
  return requestJson<ModelSwitchResponse>(
    '/api/v2/admin/models/rollback',
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
    'Không thể khôi phục phiên bản trước',
  )
}

export async function apiAdminDeleteModel(modelId: string): Promise<ModelDeleteResponse> {
  return requestJson<ModelDeleteResponse>(
    `/api/v2/admin/models/${encodeURIComponent(modelId)}`,
    { method: 'DELETE' },
    'Không thể xóa phiên bản mô hình',
  )
}

export async function apiAdminCleanupBlockedModels(): Promise<BlockedCleanupResponse> {
  return requestJson<BlockedCleanupResponse>(
    '/api/v2/admin/models/cleanup-blocked',
    { method: 'POST' },
    'Không thể dọn các phiên bản bị chặn',
  )
}

export async function apiAdminGetRlAnalytics(params?: {
  domainSlug?: string
  userId?: string
  limit?: number
}): Promise<AdminRlAnalyticsResponse> {
  const qs = new URLSearchParams()
  if (params?.domainSlug) qs.set('domain_slug', params.domainSlug)
  if (params?.userId) qs.set('user_id', params.userId)
  if (params?.limit) qs.set('limit', String(params.limit))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return requestJson<AdminRlAnalyticsResponse>(
    `/api/v2/admin/rl-analytics${suffix}`,
    {},
    'Không thể tải dữ liệu giám sát RL Production',
  )
}

export async function apiAdminRunSanityChecks(payload?: {
  domain_slug?: string
  checkpoint_model_id?: string | null
}): Promise<PolicySanityChecksResponse> {
  return requestJson<PolicySanityChecksResponse>(
    '/api/v2/admin/policy-inspector/sanity-checks',
    { method: 'POST', body: JSON.stringify(payload ?? { domain_slug: 'backend' }) },
    'Không thể chạy 5 bài kiểm thử đơn điệu sư phạm',
  )
}

export async function apiAdminListUsers(params?: {
  role?: string
  cohort_type?: string
  q?: string
}): Promise<{ total: number; users: AdminUserItem[] }> {
  const qs = new URLSearchParams()
  if (params?.role) qs.set('role', params.role)
  if (params?.cohort_type) qs.set('cohort_type', params.cohort_type)
  if (params?.q && params.q.trim()) qs.set('q', params.q.trim())
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return requestJson(`/api/v2/admin/users${suffix}`, {}, 'Không thể tải danh sách tài khoản')
}

export async function apiAdminCreateStaffUser(payload: {
  username: string
  display_name: string
  email?: string
  password: string
  role: 'expert' | 'admin'
  cohort_type?: 'pilot' | 'standard' | 'demo' | 'qa_internal'
}): Promise<{ user: AdminUserItem }> {
  return requestJson<{ user: AdminUserItem }>(
    '/api/v2/admin/users',
    { method: 'POST', body: JSON.stringify(payload) },
    'Không thể tạo tài khoản nhân sự (Staff)',
  )
}

export async function apiAdminPatchUser(
  userId: string,
  payload: { role?: string; cohort_type?: string; is_active?: boolean; reason?: string },
): Promise<{
  user: AdminUserItem
  changes: Record<string, unknown>
  cohort_synced?: boolean
  cohort_sync_warning?: string | null
}> {
  return requestJson(
    `/api/v2/admin/users/${encodeURIComponent(userId)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    'Không thể cập nhật quyền/trạng thái tài khoản',
  )
}

export async function apiAdminDeleteUser(userId: string): Promise<UserDeleteResponse> {
  return requestJson<UserDeleteResponse>(
    `/api/v2/admin/users/${encodeURIComponent(userId)}`,
    { method: 'DELETE' },
    'Không thể xóa tài khoản',
  )
}

export async function apiAdminListLearners(
  cohortType?: string,
): Promise<{ total: number; learners: AdminPilotLearnerCase[] }> {
  const qs = cohortType ? `?cohort_type=${encodeURIComponent(cohortType)}` : ''
  return requestJson(`/api/v2/admin/learners${qs}`, {}, 'Không thể tải danh sách học viên')
}

export async function apiAdminGetPilotSummary(): Promise<AdminPilotSummaryResponse> {
  return requestJson<AdminPilotSummaryResponse>(
    '/api/v2/admin/pilot/summary',
    {},
    'Không thể tải báo cáo nhóm Pilot Study',
  )
}

export async function apiAdminGetLlmObservability(
  limit: number = 40,
): Promise<AdminLlmObservabilityResponse> {
  return requestJson<AdminLlmObservabilityResponse>(
    `/api/v2/admin/llm-observability?limit=${limit}`,
    {},
    'Không thể tải dữ liệu giám sát LLM bên thứ 3',
  )
}

export async function apiAdminResetLlmCircuit(): Promise<{
  reset: boolean
  runtime: AdminLlmRuntimeHealth
}> {
  return requestJson<{ reset: boolean; runtime: AdminLlmRuntimeHealth }>(
    '/api/v2/admin/llm-observability/reset-circuit',
    { method: 'POST' },
    'Không thể đặt lại Circuit Breaker LLM',
  )
}

export async function apiAdminPingLlmGateway(): Promise<AdminLlmPingResponse> {
  return requestJson<AdminLlmPingResponse>(
    '/api/v2/admin/llm-observability/ping',
    { method: 'POST' },
    'Không thể kiểm tra kết nối LLM',
  )
}
