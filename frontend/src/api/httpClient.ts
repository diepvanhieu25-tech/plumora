import { clearBackofficeCache } from '../utils/backofficeCache'
import { clearLearnerCache } from '../utils/learnerQueryCache'

let authToken: string | null = null
let unauthorizedHandler: ((url: string) => void) | null = null

export function setUnauthorizedHandler(handler: ((url: string) => void) | null): void {
  unauthorizedHandler = handler
}

function isAuthLifecycleEndpoint(url: string): boolean {
  return (
    url.includes('/api/v1/auth/login') ||
    url.includes('/api/v1/auth/me') ||
    url.includes('/api/v1/auth/logout') ||
    url.includes('/api/v1/auth/register')
  )
}

export interface ApiErrorDetail<T = Record<string, unknown>> {
  error_code?: string
  message?: string
  cycle_path?: string[]
  missing_prerequisites?: string[]
  test_results?: Array<Record<string, unknown>>
  details?: T
  [key: string]: unknown
}

export class ApiDomainError<T = Record<string, unknown>> extends Error {
  readonly status: number
  readonly errorCode: string
  readonly detail: ApiErrorDetail<T>

  constructor(
    status: number,
    errorCode: string,
    message: string,
    detail: ApiErrorDetail<T> = {},
  ) {
    super(message)
    this.name = 'ApiDomainError'
    this.status = status
    this.errorCode = errorCode
    this.detail = detail
  }
}

export function setAuthToken(token: string | null): void {
  // Every session boundary (login, register, logout) drops cached portal data.
  clearBackofficeCache()
  clearLearnerCache()
  authToken = token
}

export function buildHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`
  }
  return headers
}

const VALIDATION_FIELD_LABELS: Record<string, string> = {
  name: 'Tên tiêu chí',
  weight: 'Trọng số',
  required_keywords: 'Từ khóa bắt buộc',
  prompt: 'Nội dung câu hỏi',
  sample_answer: 'Câu trả lời mẫu',
  title: 'Tiêu đề',
  reference_explanation: 'Đáp án mẫu chuẩn',
  password: 'Mật khẩu',
  username: 'Tên đăng nhập',
  email: 'Địa chỉ Email',
  display_name: 'Tên hiển thị',
  written_explanation: 'Giải thích kỹ thuật',
  review_explanation: 'Giải pháp xử lý',
  notes: 'Ghi chú',
}

function formatValidationDetail(rawDetail: unknown): string | null {
  if (!Array.isArray(rawDetail) || rawDetail.length === 0) return null
  const first = rawDetail[0] as Record<string, unknown> | null
  if (!first || typeof first !== 'object') return null

  const loc = Array.isArray(first.loc) ? first.loc.map((x) => String(x)) : []
  const leaf = [...loc].reverse().find((seg) => !/^\d+$/.test(seg) && seg !== 'body') ?? ''
  const fieldLabel = VALIDATION_FIELD_LABELS[leaf] || leaf || 'Trường nhập'
  const errType = String(first.type ?? '')
  const ctx = (first.ctx && typeof first.ctx === 'object' ? first.ctx : {}) as Record<string, unknown>

  if (errType === 'string_too_long' && ctx.max_length !== undefined) {
    return `${fieldLabel} vượt quá tối đa ${String(ctx.max_length)} ký tự.`
  }
  if (errType === 'string_too_short' && ctx.min_length !== undefined) {
    return `${fieldLabel} cần tối thiểu ${String(ctx.min_length)} ký tự.`
  }
  if (errType === 'too_short' && ctx.min_length !== undefined) {
    return `${fieldLabel} cần ít nhất ${String(ctx.min_length)} phần tử.`
  }
  if (errType === 'greater_than' || errType === 'less_than_equal') {
    return `${fieldLabel} nằm ngoài phạm vi hợp lệ.`
  }
  const msg = typeof first.msg === 'string' ? first.msg : ''
  return msg ? `${fieldLabel}: ${msg}` : null
}

export async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  fallbackError: string = 'Lỗi kết nối máy chủ',
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...buildHeaders(),
      ...(options.headers ?? {}),
    },
    credentials: 'include',
  })

  let rawData: unknown = null
  const contentType = res.headers.get('content-type') || ''
  try {
    if (res.status !== 204) {
      if (contentType.includes('application/json')) {
        rawData = await res.json()
      } else {
        const text = await res.text()
        if (text) {
          try {
            rawData = JSON.parse(text)
          } catch {
            rawData = { message: text }
          }
        }
      }
    }
  } catch {
    rawData = null
  }

  if (!res.ok) {
    if (res.status === 401) {
      clearBackofficeCache()
      clearLearnerCache()
      if (!isAuthLifecycleEndpoint(url)) {
        unauthorizedHandler?.(url)
      }
    }
    const obj = (rawData && typeof rawData === 'object' ? rawData : {}) as Record<string, unknown>
    const rawDetail = obj.detail
    const validationMsg = formatValidationDetail(rawDetail)
    const detailObj: ApiErrorDetail =
      rawDetail && typeof rawDetail === 'object' && !Array.isArray(rawDetail)
        ? (rawDetail as ApiErrorDetail)
        : typeof rawDetail === 'string'
          ? { message: rawDetail }
          : {}

    const errorCode =
      (typeof detailObj.error_code === 'string' && detailObj.error_code) ||
      (typeof obj.error_code === 'string' && obj.error_code) ||
      `HTTP_${res.status}`

    const baseMessage =
      validationMsg ||
      (typeof detailObj.message === 'string' && detailObj.message) ||
      (typeof obj.message === 'string' && obj.message) ||
      (res.status === 502 || res.status === 503 || res.status === 504
        ? 'Hệ thống đang bận hoặc tạm thời gián đoạn. Vui lòng thử lại sau giây lát.'
        : fallbackError)

    throw new ApiDomainError(res.status, errorCode, baseMessage, {
      ...detailObj,
      ...(obj.details && typeof obj.details === 'object' && !Array.isArray(obj.details)
        ? { details: obj.details as Record<string, unknown> }
        : {}),
      error_code: errorCode,
      message: baseMessage,
    })
  }

  return rawData as T
}
