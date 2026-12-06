import { ArrowRight, Clock, GitMerge, Lock, Target } from 'lucide-react'
import type { DomainListItem } from '../../types'
import { DomainClusterArt } from './DomainClusterArt'

const DOMAIN_META: Record<
  string,
  { code: string; accentText: string; badgeBg: string; barColor: string; tags: string[] }
> = {
  backend: {
    code: 'BE',
    accentText: 'text-secondary',
    badgeBg: 'bg-secondary-container text-on-secondary-container',
    barColor: 'bg-primary',
    tags: ['REST API', 'SQL', 'Redis'],
  },
  frontend: {
    code: 'FE',
    accentText: 'text-primary',
    badgeBg: 'bg-primary-container text-on-primary-container',
    barColor: 'bg-primary',
    tags: ['React', 'DOM', 'Async'],
  },
  devops: {
    code: 'OPS',
    accentText: 'text-on-surface-variant',
    badgeBg: 'bg-surface-container text-on-surface',
    barColor: 'bg-primary',
    tags: ['Docker', 'K8s', 'CI/CD'],
  },
  data_engineering: {
    code: 'DE',
    accentText: 'text-primary',
    badgeBg: 'bg-primary-container text-on-primary-container',
    barColor: 'bg-primary',
    tags: ['ETL', 'Spark', 'Warehouse'],
  },
  testing_qa: {
    code: 'QA',
    accentText: 'text-tertiary',
    badgeBg: 'bg-ai-sunlit-bg text-ai-sunlit-text',
    barColor: 'bg-primary',
    tags: ['Pytest', 'Load Test', 'SLO'],
  },
}

export interface DomainHubCardProps {
  domain: DomainListItem
  isActiveGoal?: boolean
  isLockedByGoal?: boolean
  onSelectDomainRoadmap: (domainSlug: string) => void
  onRequestSwitchGoal?: (domainSlug: string) => void
}

export function DomainHubCard({
  domain: d,
  isActiveGoal = false,
  isLockedByGoal = false,
  onSelectDomainRoadmap,
  onRequestSwitchGoal,
}: DomainHubCardProps) {
  const s = d.user_summary
  const learnedCount = s.surface_count + s.applied_count + s.deep_count + s.mastery_count
  const deepAndMastery = s.deep_count + s.mastery_count
  const meta = DOMAIN_META[d.slug] ?? {
    code: d.slug.slice(0, 3).toUpperCase(),
    accentText: 'text-primary',
    badgeBg: 'bg-primary-container text-on-primary-container',
    barColor: 'bg-primary',
    tags: [],
  }

  const pct = d.total_nodes > 0 ? Math.min(100, Math.round((deepAndMastery / d.total_nodes) * 100)) : 0

  return (
    <article
      data-stagger-card
      data-testid={`domain-card-${d.slug}`}
      className={`group rounded-2xl p-5 flex items-center gap-4 border transition-colors duration-150 ${
        isActiveGoal
          ? 'bg-surface-bright border-primary/50 border-l-[3px] border-l-primary shadow-[0_1px_3px_rgba(17,28,23,0.06)]'
          : isLockedByGoal
            ? 'bg-surface-container-low/75 border-outline-variant opacity-90'
            : 'bg-surface-bright border-outline-variant hover:border-[#111c17]/35 shadow-[0_1px_2px_rgba(17,28,23,0.04)]'
      }`}
    >
      <DomainClusterArt slug={d.slug} />

      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold shrink-0 ${meta.badgeBg}`}>
              {meta.code}
            </span>
            <h2 className="font-semibold text-base text-on-surface leading-snug truncate">
              {d.title}
            </h2>
            {isActiveGoal && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary-container text-on-primary-container text-[10px] font-semibold shrink-0">
                <Target className="w-3 h-3" aria-hidden="true" />
                Mục tiêu đang theo
              </span>
            )}
            {isLockedByGoal && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant text-[10px] font-medium shrink-0">
                <Lock className="w-3 h-3" aria-hidden="true" />
                Ngoài mục tiêu
              </span>
            )}
          </div>
          <span className="font-mono text-xs font-semibold shrink-0 tabular-nums text-on-surface">
            {deepAndMastery}/{d.total_nodes} vững
          </span>
        </div>

        <p className="text-xs text-on-surface-variant leading-relaxed line-clamp-1">
          {d.description}
        </p>

        {meta.tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" data-testid={`domain-tags-${d.slug}`}>
            {meta.tags.map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded-md bg-surface-container-low border border-outline-variant text-[10px] font-mono font-medium text-on-surface-variant"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden" aria-hidden="true">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${meta.barColor}`}
            style={{ width: `${Math.max(pct, learnedCount > 0 ? 8 : 0)}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
            {!isLockedByGoal && s.needs_review_count > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-ai-sunlit-bg text-ai-sunlit-text font-semibold">
                <Clock className="w-3 h-3" aria-hidden="true" />
                <span>{s.needs_review_count} cần ôn</span>
              </span>
            )}
            {d.shared_nodes_count > 0 && (
              <span className="inline-flex items-center gap-1 text-on-surface-variant">
                <GitMerge className="w-3 h-3" aria-hidden="true" />
                <span>{d.shared_nodes_count} liên thông</span>
              </span>
            )}
          </div>

          {isLockedByGoal ? (
            <button
              type="button"
              onClick={() =>
                onRequestSwitchGoal
                  ? onRequestSwitchGoal(d.slug)
                  : onSelectDomainRoadmap(d.slug)
              }
              data-testid={`switch-goal-${d.slug}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-bright hover:bg-surface-container-low border border-outline-variant text-on-surface text-xs font-medium cursor-pointer whitespace-nowrap transition-colors"
            >
              <Target className="w-3.5 h-3.5 text-on-surface-variant" aria-hidden="true" />
              <span>Đổi sang mục tiêu này</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectDomainRoadmap(d.slug)}
              className={`group/btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                isActiveGoal || learnedCount > 0
                  ? 'bg-primary hover:bg-primary-dim text-on-primary'
                  : 'bg-surface-bright border border-outline-variant hover:border-[#111c17] text-on-surface'
              }`}
            >
              <span>
                {isActiveGoal ? 'Tiếp tục Mục tiêu' : 'Chọn mục tiêu & Mở'}
              </span>
              <ArrowRight
                className="w-3.5 h-3.5 transition-transform duration-150 group-hover/btn:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </div>
    </article>
  )
}
