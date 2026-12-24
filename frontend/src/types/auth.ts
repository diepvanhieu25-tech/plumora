export type PortalKind = 'learner' | 'expert' | 'admin'

export interface LearnerUser {
  id: string
  username: string
  email?: string | null
  email_verified?: boolean
  auth_provider?: string
  avatar_url?: string | null
  display_name: string
  role?: 'learner' | 'expert' | 'admin'
  state_version: number
}

export interface AuthProvidersStatus {
  google_enabled: boolean
  github_enabled: boolean
  smtp_enabled: boolean
  local_register_enabled?: boolean
  require_pilot_invite_code?: boolean
}

export interface RegisterAuthResponse {
  status?: 'verification_required' | 'authenticated'
  verification_required?: boolean
  email_masked?: string
  resend_cooldown_s?: number
  delivered?: boolean
  delivery_provider?: string
  user: LearnerUser
  access_token?: string
}

export type ActiveView =
  | 'onboarding_discover'
  | 'domains'
  | 'placement'
  | 'se_roadmap'
  | 'domain_roadmap'
  | 'playbook'
  | 'depth_probe'
  | 'code_sandbox'
  | 'expert_domains'
  | 'expert_readiness'
  | 'expert_blueprints'
  | 'expert_playbook'
  | 'expert_diagram'
  | 'expert_questions'
  | 'expert_code'
  | 'expert_cohort'
  | 'backoffice_notifications'
  | 'admin_rl_observability'
  | 'admin_online_rl'
  | 'admin_registry'
  | 'admin_llm_monitor'
  | 'admin_users'
  | 'admin_pilot'

export type ToastType = 'success' | 'info' | 'warning' | 'error'

export interface ToastNotification {
  id?: string
  title?: string
  message: string
  type: ToastType
  actionLabel?: string
  onAction?: () => void
  dedupeKey?: string
}

export function defaultViewForRole(role?: LearnerUser['role']): ActiveView {
  if (role === 'admin') return 'admin_rl_observability'
  if (role === 'expert') return 'expert_domains'
  return 'domains'
}
