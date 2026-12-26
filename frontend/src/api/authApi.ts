import type { AuthProvidersStatus, LearnerUser, PortalKind, RegisterAuthResponse } from '../types'
import { buildHeaders, requestJson, setAuthToken } from './httpClient'
import { clearBackofficeCache } from '../utils/backofficeCache'
import { clearLearnerCache, setLearnerCacheScope } from '../utils/learnerQueryCache'

export async function apiGetAuthProviders(): Promise<AuthProvidersStatus> {
  try {
    return await requestJson<AuthProvidersStatus>(
      '/api/v1/auth/providers',
      {},
      'Không thể tải cấu hình đăng nhập',
    )
  } catch {
    return { google_enabled: false, github_enabled: false, smtp_enabled: false }
  }
}

export async function apiLogin(
  username: string,
  password: string,
  portal: PortalKind = 'learner',
): Promise<{ user: LearnerUser; access_token: string }> {
  const data = await requestJson<{ user: LearnerUser; access_token: string }>(
    '/api/v1/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ username, password, portal }),
    },
    'Đăng nhập thất bại. Vui lòng kiểm tra lại email/tên đăng nhập và mật khẩu.',
  )
  if (data.access_token) {
    setAuthToken(data.access_token)
  }
  return data
}

export async function apiRegister(
  identifier: string,
  displayName: string,
  password: string,
  pilotCode?: string,
): Promise<RegisterAuthResponse> {
  const trimmed = identifier.trim()
  const isEmail = trimmed.includes('@')
  const trimmedCode = pilotCode?.trim() || undefined
  const body = isEmail
    ? { email: trimmed, display_name: displayName, password, pilot_code: trimmedCode }
    : { username: trimmed, display_name: displayName, password, pilot_code: trimmedCode }
  const data = await requestJson<RegisterAuthResponse>(
    '/api/v1/auth/register',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    'Đăng ký thất bại. Vui lòng kiểm tra lại thông tin.',
  )
  if (data.access_token) {
    setAuthToken(data.access_token)
  }
  return data
}

export async function apiVerifyEmail(
  token: string,
): Promise<{ verified: boolean; user: LearnerUser; access_token: string; next_path: string }> {
  const data = await requestJson<{
    verified: boolean
    user: LearnerUser
    access_token: string
    next_path: string
  }>(
    '/api/v1/auth/verify-email',
    {
      method: 'POST',
      body: JSON.stringify({ token }),
    },
    'Liên kết xác thực không hợp lệ hoặc đã hết hạn.',
  )
  if (data.access_token) {
    setAuthToken(data.access_token)
  }
  return data
}

export async function apiVerifyEmailOtp(
  email: string,
  otpCode: string,
): Promise<{ verified: boolean; user: LearnerUser; access_token: string; next_path: string }> {
  const data = await requestJson<{
    verified: boolean
    user: LearnerUser
    access_token: string
    next_path: string
  }>(
    '/api/v1/auth/verify-email',
    {
      method: 'POST',
      body: JSON.stringify({ email, otp_code: otpCode }),
    },
    'Mã xác thực 6 số không đúng hoặc đã hết hạn.',
  )
  if (data.access_token) {
    setAuthToken(data.access_token)
  }
  return data
}

export async function apiResendVerification(
  email: string,
): Promise<{
  sent: boolean
  email_masked?: string
  resend_cooldown_s: number
  delivery_provider?: string | null
  message: string
}> {
  return requestJson(
    '/api/v1/auth/resend-verification',
    {
      method: 'POST',
      body: JSON.stringify({ email }),
    },
    'Không thể gửi lại email xác thực.',
  )
}

export async function apiLogout(): Promise<void> {
  try {
    await fetch('/api/v1/auth/logout', {
      method: 'POST',
      headers: buildHeaders(),
      credentials: 'include',
    })
  } catch {
    // Best-effort server logout; always clear client session even if network is offline
  } finally {
    setAuthToken(null)
  }
}

export async function apiGetMe(): Promise<LearnerUser | null> {
  try {
    const res = await fetch('/api/v1/auth/session-status', {
      headers: buildHeaders(),
      credentials: 'include',
    })
    if (!res.ok) {
      clearBackofficeCache()
      clearLearnerCache()
      return null
    }
    const data = (await res.json()) as { authenticated: boolean; user: LearnerUser | null }
    if (!data.authenticated) {
      clearBackofficeCache()
      clearLearnerCache()
      return null
    }
    setLearnerCacheScope(data.user?.id ?? null)
    return data.user
  } catch {
    return null
  }
}
