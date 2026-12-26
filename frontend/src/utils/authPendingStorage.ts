import type { VerificationPendingInfo } from '../pages/auth/LearnerAuthPage'

const PENDING_VERIF_STORAGE_KEY = 'plumora_pending_email_verification'

export function readPendingVerification(): VerificationPendingInfo | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage?.getItem(PENDING_VERIF_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<VerificationPendingInfo> | null
    if (parsed && typeof parsed.email === 'string' && parsed.email.includes('@')) {
      return {
        email: parsed.email,
        emailMasked: typeof parsed.emailMasked === 'string' ? parsed.emailMasked : parsed.email,
        cooldownS: typeof parsed.cooldownS === 'number' ? parsed.cooldownS : 0,
        deliveryProvider: parsed.deliveryProvider ?? null,
      }
    }
  } catch {
    // ignore storage errors
  }
  return null
}

export function writePendingVerification(info: VerificationPendingInfo | null): void {
  if (typeof window === 'undefined') return
  try {
    if (info) {
      window.sessionStorage?.setItem(PENDING_VERIF_STORAGE_KEY, JSON.stringify(info))
    } else {
      window.sessionStorage?.removeItem(PENDING_VERIF_STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}
