import type { PillSelectOption } from '../ui/PillSelectMenu'
import type { AdminUserItem } from '../../types/admin'

export const ROLE_AVATAR_STYLES: Record<AdminUserItem['role'], string> = {
  admin: 'bg-brand text-on-brand',
  expert: 'bg-primary-container text-on-primary-container border border-outline-variant',
  learner: 'bg-accent-soft text-on-accent border border-outline-variant',
}

export const ROLE_OPTIONS: ReadonlyArray<PillSelectOption> = [
  {
    value: 'learner',
    label: 'Learner',
    dotColor: 'var(--color-primary)',
    pillClass: 'bg-accent-soft text-on-accent border border-outline-variant',
  },
  {
    value: 'expert',
    label: 'Expert',
    dotColor: 'var(--color-chart-4)',
    pillClass: 'bg-primary-container text-on-primary-container border border-outline-variant',
  },
  {
    value: 'admin',
    label: 'Admin',
    dotColor: 'var(--color-brand)',
    pillClass: 'bg-brand text-on-brand',
  },
]

export const COHORT_OPTIONS: ReadonlyArray<PillSelectOption> = [
  {
    value: 'pilot',
    label: 'Pilot',
    dotColor: 'var(--color-primary)',
    pillClass: 'bg-accent-soft text-on-accent border border-outline-variant',
  },
  {
    value: 'standard',
    label: 'Standard',
    dotColor: 'var(--color-outline)',
    pillClass: 'bg-surface-container-low text-on-surface-variant border border-outline-variant',
  },
  {
    value: 'demo',
    label: 'Demo (Test)',
    dotColor: 'var(--color-tertiary)',
    pillClass: 'bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border/50',
  },
  {
    value: 'qa_internal',
    label: 'QA nội bộ',
    dotColor: 'var(--color-error)',
    pillClass: 'bg-error-container text-error border border-error/25',
  },
]

export function getUserInitials(name: string, username: string): string {
  const src = (name || username || '?').trim()
  const parts = src.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
  }
  return src.slice(0, 2).toUpperCase()
}
