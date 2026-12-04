import { Award, Layers, Lock, ShieldCheck, Wrench } from 'lucide-react'

export interface DepthMeta {
  label: string
  shortLabel: string
  bgClass: string
  barClass: string
  Icon: typeof Award
}

export function getDepthMeta(depthNorm: number, isEligible: boolean = true): DepthMeta {
  if (depthNorm >= 1.0) {
    return {
      label: 'Làm chủ (100%)',
      shortLabel: 'Làm chủ',
      bgClass: 'bg-secondary-container text-on-secondary-container border border-secondary/30',
      barClass: 'bg-secondary-fixed-dim',
      Icon: Award,
    }
  }
  if (depthNorm >= 0.75) {
    return {
      label: 'Hiểu bản chất (75%)',
      shortLabel: 'Hiểu bản chất',
      bgClass: 'bg-secondary-container/70 text-on-secondary-container border border-secondary/25',
      barClass: 'bg-secondary-fixed-dim',
      Icon: ShieldCheck,
    }
  }
  if (depthNorm >= 0.5) {
    return {
      label: 'Biết áp dụng (50%)',
      shortLabel: 'Biết áp dụng',
      bgClass: 'bg-primary-container text-on-primary-container border border-primary/25',
      barClass: 'bg-primary',
      Icon: Wrench,
    }
  }
  if (depthNorm >= 0.25) {
    return {
      label: 'Nắm khái niệm (25%)',
      shortLabel: 'Nắm khái niệm',
      bgClass: 'bg-surface-container text-on-surface-variant border border-outline-variant/60',
      barClass: 'bg-outline',
      Icon: Layers,
    }
  }
  return {
    label: isEligible ? 'Sẵn sàng học' : 'Chưa mở khóa',
    shortLabel: isEligible ? 'Mới mở' : 'Đang khóa',
    bgClass: 'bg-surface-container text-on-surface-variant border border-outline-variant/50',
    barClass: 'bg-outline-variant',
    Icon: isEligible ? Layers : Lock,
  }
}

const LATEX_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\\rightarrow|\\to\b/g, '→'],
  [/\\leftarrow/g, '←'],
  [/\\leftrightarrow/g, '↔'],
  [/\\ge\b|\\geq\b/g, '≥'],
  [/\\le\b|\\leq\b/g, '≤'],
  [/\\neq\b/g, '≠'],
  [/\\approx\b/g, '≈'],
  [/\\times\b/g, '×'],
  [/\\cdot\b/g, '·'],
  [/\\Delta\b/g, 'Δ'],
  [/\\alpha\b/g, 'α'],
  [/\\gamma\b/g, 'γ'],
  [/\\phi\b/g, 'φ'],
  [/\\delta\b/g, 'δ'],
  [/\\log\b/g, 'log'],
  [/\\textunderscore/g, '_'],
  [/\\text\{([^}]+)\}/g, '$1'],
  [/S_0/g, 'S₀'],
  [/S_\{new\}/g, 'S_new'],
  [/S_\{old\}/g, 'S_old'],
  [/\\_/g, '_'],
]

export function cleanMathText(raw: string): string {
  // Replace inline $...$ blocks with clean readable mathematical typography
  return raw.replace(/\$([^$]+)\$/g, (_match, inner: string) => {
    let cleaned = inner
    for (const [pat, rep] of LATEX_REPLACEMENTS) {
      cleaned = cleaned.replace(pat, rep)
    }
    return cleaned.replace(/[{}]/g, '').trim()
  })
}

export function formatNextReviewCountdown(
  nextReviewDueAt?: string | null,
  needsReview: boolean = false,
): string {
  if (needsReview) return 'Đến hạn ôn tập ngay'
  if (!nextReviewDueAt) return 'Chưa có lịch ôn tập'

  const dueMs = new Date(nextReviewDueAt).getTime()
  if (Number.isNaN(dueMs)) return 'Chưa có lịch ôn tập'

  const diffMs = dueMs - Date.now()
  if (diffMs <= 0) return 'Đến hạn ôn tập ngay'

  const diffHours = Math.ceil(diffMs / (1000 * 60 * 60))
  if (diffHours < 24) {
    return `Ôn lại sau ~${diffHours} giờ`
  }
  const diffDays = Math.ceil(diffHours / 24)
  return `Ôn lại sau ${diffDays} ngày`
}
