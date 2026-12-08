import type { AdminUserItem } from '../../types/admin'

export function UserProvenanceBadge({ user }: { user: AdminUserItem }) {
  if (user.role === 'admin' || user.role === 'expert') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-primary-container text-on-primary-container border border-outline-variant text-[10px] font-medium">
        Nội bộ · Staff
      </span>
    )
  }
  if (user.auth_provider === 'google' || user.auth_provider === 'github') {
    const providerLabel = user.auth_provider === 'google' ? 'Google OAuth' : 'GitHub OAuth'
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-surface-container-low text-on-surface-variant text-[10px] font-medium">
        {providerLabel}
        {user.email ? ` · ${user.email}` : ''}
      </span>
    )
  }
  if (user.email && user.email_verified) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-surface-container-low text-on-surface-variant text-[10px] font-medium">
        Email xác thực · {user.email}
      </span>
    )
  }
  if (user.email) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-ai-sunlit-bg text-ai-sunlit-text text-[10px] font-medium">
        Chưa xác thực · {user.email}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded bg-surface-container-low text-outline text-[10px] font-medium">
      Đăng ký trực tiếp
    </span>
  )
}
