import { Award, Layers, Lock, ShieldCheck, Wrench } from 'lucide-react'
import type { DiagramDsl } from '../types'

const DOMAIN_DISPLAY_NAMES: Record<string, string> = {
  backend: 'Backend Engineering',
  frontend: 'Frontend Engineering',
  devops: 'DevOps & Cloud',
  data_engineering: 'Kỹ thuật Dữ liệu',
  testing_qa: 'Kiểm thử & QA',
  se_adaptive: 'Nền tảng SE Toàn diện (6 Core Spine)',
  core: 'Nền tảng SE Cốt lõi',
}

export const CLUSTER_LABELS: Record<string, string> = {
  core: 'Nền tảng SE',
  backend: 'Backend',
  frontend: 'Frontend',
  devops: 'DevOps & Cloud',
  data_engineering: 'Kỹ thuật Dữ liệu',
  testing_qa: 'Kiểm thử & QA',
  se_adaptive: 'SE Toàn diện (5 cụm)',
}

export function getClusterDisplayName(slug?: string | null): string {
  if (!slug) return 'Nền tảng SE'
  return CLUSTER_LABELS[slug] ?? DOMAIN_DISPLAY_NAMES[slug] ?? slug
}

export function formatBlueprintScopeSummary(bp: {
  slug: string
  path_mode?: string
  goal_nodes?: string[]
  subgraph_size?: number
}): string {
  const milestones = bp.goal_nodes?.length ?? 0
  if (bp.path_mode === 'se_adaptive' || bp.slug === 'fresher-se-core') {
    const topicCount = bp.subgraph_size ?? 24
    return `${milestones} cột mốc cốt lõi · ${topicCount} chủ đề lộ trình`
  }
  if (bp.subgraph_size && bp.subgraph_size > 0) {
    return `${bp.subgraph_size} chủ đề lộ trình`
  }
  return `${milestones} chủ đề đích`
}

export function getDomainDisplayName(slug?: string | null): string {
  if (!slug) return 'Lộ trình SE'
  return DOMAIN_DISPLAY_NAMES[slug] ?? slug
}

export function extractReflectionHints(
  bodyMarkdown: string,
  diagramDsl?: DiagramDsl | null,
): string[] {
  const hints: string[] = []
  const cleanedLines = bodyMarkdown
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s+/.test(line))
    .map((line) => line.replace(/^[-*]\s+/, '').replace(/\*\*/g, '').trim())
    .filter((line) => line.length >= 24)

  if (cleanedLines.length > 0) {
    hints.push(`Trọng tâm cơ chế: ${cleanedLines.slice(0, 2).join(' · ')}`)
  }
  const mitigation = diagramDsl?.failure_scenario?.mitigation?.trim()
  if (mitigation) {
    hints.push(`Hướng xử lý thực tế: ${mitigation}`)
  }
  const stepCaptions = (diagramDsl?.steps ?? [])
    .map((s) => (s.title || s.caption || s.description || '').trim())
    .filter(Boolean)
  if (stepCaptions.length > 0) {
    hints.push(`Chuỗi vận hành cốt lõi: ${stepCaptions.slice(0, 3).join(' → ')}`)
  }
  return hints
}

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

export function formatAssessmentStartError(err: unknown): {
  message: string
  needsPlaybook: boolean
} {
  const raw = err instanceof Error ? err.message : ''
  const lower = raw.toLowerCase()
  if (lower.includes('playbook') || lower.includes('playbook_required')) {
    return {
      message: 'Bạn cần hoàn thành bài học Lý thuyết (Playbook) trước khi vào Kiểm tra Đào sâu 5 tầng.',
      needsPlaybook: true,
    }
  }
  return {
    message: raw || 'Không thể khởi tạo phiên đánh giá',
    needsPlaybook: false,
  }
}

/** Display rounded percentage capped at 99% until backend reports full 100% mastery. */
export function formatGoalProgressPct(pct: number): number {
  if (!Number.isFinite(pct) || pct <= 0) return 0
  if (pct >= 100) return 100
  return Math.min(99, Math.round(pct))
}

export interface GoalProgressInput {
  path_mode?: 'se_adaptive' | 'focused_domain'
  goal_blueprint_slug?: string | null
  goal_nodes_total: number
  goal_nodes_deep_or_more: number
  goal_nodes_mastered: number
  progress_pct: number
  se_phase?: 'core_spine' | 'specialization' | null
  phase_nodes_total?: number | null
  phase_nodes_deep_or_more?: number | null
  phase_progress_pct?: number | null
}

export interface ResolvedGoalProgressDisplay {
  isPhase1: boolean
  pct: number
  headingLabel: string
  counterLabel: string
  helperNote: string
  footerLabel: string
  bannerSummary: string
}

/** Resolve consistent Phase 1 (Core Spine /6) vs full SE (/33) progress copy across Hub widgets. */
export function resolveGoalProgressDisplay(
  path: GoalProgressInput,
  goalTitle?: string | null,
): ResolvedGoalProgressDisplay {
  const isSe =
    path.path_mode === 'se_adaptive' || path.goal_blueprint_slug === 'fresher-se-core'
  const isPhase1 =
    isSe &&
    path.se_phase === 'core_spine' &&
    typeof path.phase_nodes_total === 'number' &&
    path.phase_nodes_total > 0

  if (isPhase1) {
    const pTotal = path.phase_nodes_total as number
    const pDeep = path.phase_nodes_deep_or_more ?? 0
    const pct = formatGoalProgressPct(path.phase_progress_pct ?? 0)
    return {
      isPhase1: true,
      pct,
      headingLabel: 'Tiến độ Pha 1 · Core Spine',
      counterLabel: `${pDeep}/${pTotal} vững`,
      helperNote: `${goalTitle ? `${goalTitle} · ` : ''}Pha 1/2 · Tổng SE ${path.goal_nodes_mastered}/${path.goal_nodes_total} làm chủ`,
      footerLabel: `${pDeep}/${pTotal} nền tảng Pha 1`,
      bannerSummary: `Pha 1 · ${pDeep}/${pTotal} vững · ${pct}%`,
    }
  }

  const pct = formatGoalProgressPct(path.progress_pct)
  const hasDeepPending = path.goal_nodes_deep_or_more > path.goal_nodes_mastered
  return {
    isPhase1: false,
    pct,
    headingLabel: 'Tiến độ mục tiêu',
    counterLabel: `${path.goal_nodes_mastered}/${path.goal_nodes_total} làm chủ`,
    helperNote: hasDeepPending
      ? `${goalTitle ? `${goalTitle} · ` : ''}Đã vững ${path.goal_nodes_deep_or_more}/${path.goal_nodes_total}`
      : goalTitle || 'Hoàn thành Depth >= 75% và Lab để đạt vững.',
    footerLabel: `${path.goal_nodes_mastered}/${path.goal_nodes_total} hoàn thành`,
    bannerSummary: `${path.goal_nodes_mastered}/${path.goal_nodes_total} làm chủ${
      hasDeepPending ? ` · ${path.goal_nodes_deep_or_more} vững` : ''
    } · ${pct}%`,
  }
}
