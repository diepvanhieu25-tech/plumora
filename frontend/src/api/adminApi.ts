import type {
  AdminLlmMonitorResponse,
  AdminPilotLearnerCase,
  AdminPilotSummaryResponse,
  AdminRlAnalyticsResponse,
  AdminUserItem,
  ManualOutboxRelayResponse,
  MicroBatchTrainResponse,
  ModelSwitchResponse,
  OnlineRlBufferSummaryResponse,
  OnlineRlStatusResponse,
  PolicyInspectRequestPayload,
  PolicyInspectResponse,
  PolicySanityChecksResponse,
  StreamsDlqResponse,
  SystemHealthResponse,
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

export async function apiAdminTriggerOutboxRelay(): Promise<ManualOutboxRelayResponse> {
  return requestJson<ManualOutboxRelayResponse>(
    '/api/v2/admin/outbox/relay',
    { method: 'POST' },
    'Không thể kích hoạt đồng bộ hàng đợi Outbox',
  )
}

export async function apiAdminGetStreamsDlq(limit: number = 50): Promise<StreamsDlqResponse> {
  return requestJson<StreamsDlqResponse>(
    `/api/v2/admin/streams/dlq?limit=${limit}`,
    {},
    'Không thể tải hàng đợi lỗi Dead-Letter Queue',
  )
}

export async function apiAdminGetSystemHealth(): Promise<SystemHealthResponse> {
  return requestJson<SystemHealthResponse>(
    '/api/v2/admin/system-health',
    {},
    'Không thể tải sức khỏe cụm dịch vụ',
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
    'Không thể chạy 3 bài kiểm thử đơn điệu sư phạm',
  )
}

export async function apiAdminGetLlmMonitor(): Promise<AdminLlmMonitorResponse> {
  return requestJson<AdminLlmMonitorResponse>(
    '/api/v2/admin/llm-monitor',
    {},
    'Không thể tải trạng thái LLM Gateway Monitor',
  )
}

export async function apiAdminPingLlmGateway(): Promise<{
  ok: boolean
  status: string
  model_name: string
  latency_ms: number
  message: string
}> {
  return requestJson(
    '/api/v2/admin/llm-monitor/ping',
    { method: 'POST' },
    'Lỗi kiểm tra kết nối LLM Gateway',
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

export async function apiAdminPatchUser(
  userId: string,
  payload: { role?: string; cohort_type?: string; is_active?: boolean; reason?: string },
): Promise<{ user: AdminUserItem; changes: Record<string, unknown> }> {
  return requestJson(
    `/api/v2/admin/users/${encodeURIComponent(userId)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    'Không thể cập nhật quyền/trạng thái tài khoản',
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
