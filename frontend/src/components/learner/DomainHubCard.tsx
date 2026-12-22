import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { ClockCountdown } from '@phosphor-icons/react/dist/csr/ClockCountdown'
import { GitMerge } from '@phosphor-icons/react/dist/csr/GitMerge'
import { Lock } from '@phosphor-icons/react/dist/csr/Lock'
import { Target } from '@phosphor-icons/react/dist/csr/Target'
import type { DomainListItem } from '../../types'
import { SlideActionButton } from '../ui/SlideActionButton'
import { DomainClusterArt } from './DomainClusterArt'

const DOMAIN_META: Record<
  string,
  { code: string; codeBg: string; barColor: string; tags: string[] }
> = {
  backend: {
    code: 'BE',
    codeBg: 'bg-domain-be-ink text-on-brand',
    barColor: 'bg-domain-be-ink',
    tags: ['REST API', 'SQL', 'Redis'],
  },
  frontend: {
    code: 'FE',
    codeBg: 'bg-domain-fe-ink text-on-brand',
    barColor: 'bg-domain-fe-ink',
    tags: ['React', 'DOM', 'Async'],
  },
  devops: {
    code: 'OPS',
    codeBg: 'bg-domain-ops-ink text-on-brand',
    barColor: 'bg-domain-ops-ink',
    tags: ['Docker', 'K8s', 'CI/CD'],
  },
  data_engineering: {
    code: 'DE',
    codeBg: 'bg-domain-de-ink text-on-brand',
    barColor: 'bg-domain-de-ink',
    tags: ['ETL', 'Spark', 'Warehouse'],
  },
  testing_qa: {
    code: 'QA',
    codeBg: 'bg-domain-qa-ink text-on-brand',
    barColor: 'bg-domain-qa-ink',
    tags: ['Pytest', 'Load Test', 'SLO'],
  },
}

export interface DomainHubCardProps {
  domain: DomainListItem
  layout?: 'horizontal' | 'vertical'
  className?: string
  isActiveGoal?: boolean
  isLockedByGoal?: boolean
  onSelectDomainRoadmap: (domainSlug: string) => void
  onRequestSwitchGoal?: (domainSlug: string) => void
}

export function DomainHubCard({
  domain: d,
  layout = 'vertical',
  className = '',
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
    codeBg: 'bg-domain-se-ink text-on-brand',
    barColor: 'bg-domain-se-ink',
    tags: [],
  }

  const pct = d.total_nodes > 0 ? Math.min(100, Math.round((deepAndMastery / d.total_nodes) * 100)) : 0

  const cardSurface = isActiveGoal
    ? 'pl-bento-card border-2 border-brand'
    : 'pl-bento-card hover:border-surface-container-high'

  const actionButton = isLockedByGoal ? (
    <button
      type="button"
      onClick={() =>
        onRequestSwitchGoal
          ? onRequestSwitchGoal(d.slug)
          : onSelectDomainRoadmap(d.slug)
      }
      data-testid={`switch-goal-${d.slug}`}
      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-surface-bright hover:bg-surface-container border border-surface-container-high hover:border-brand text-on-surface text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
    >
      <Target className="w-3.5 h-3.5 text-brand" weight="regular" aria-hidden="true" />
      <span>Đổi sang mục tiêu này</span>
    </button>
  ) : isActiveGoal || learnedCount > 0 ? (
    <SlideActionButton
      onClick={() => onSelectDomainRoadmap(d.slug)}
      className="px-4 py-2 text-xs rounded-lg"
    >
      {isActiveGoal ? 'Tiếp tục Mục tiêu' : 'Chọn mục tiêu & Mở'}
    </SlideActionButton>
  ) : (
    <button
      type="button"
      onClick={() => onSelectDomainRoadmap(d.slug)}
      className="group/btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-surface-bright border border-surface-container-high hover:border-brand hover:bg-brand hover:text-on-brand text-on-surface text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors duration-150"
    >
      <span>Chọn mục tiêu &amp; Mở</span>
      <ArrowRight
        className="w-3.5 h-3.5 transition-transform duration-150 group-hover/btn:translate-x-0.5"
        aria-hidden="true"
      />
    </button>
  )

  const statusMeta = (
    <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
      {!isLockedByGoal && s.needs_review_count > 0 && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-ai-sunlit-bg border border-ai-sunlit-border text-ai-sunlit-text font-semibold">
          <ClockCountdown className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
          <span>{s.needs_review_count} cần ôn</span>
        </span>
      )}
      {d.shared_nodes_count > 0 && (
        <span className="inline-flex items-center gap-1 text-on-surface-variant whitespace-nowrap">
          <GitMerge className="w-3.5 h-3.5 text-info-ink" weight="regular" aria-hidden="true" />
          <span>{d.shared_nodes_count} liên thông</span>
        </span>
      )}
    </div>
  )

  const tagsRow = meta.tags.length > 0 && (
    <div className="flex flex-wrap items-center gap-1.5" data-testid={`domain-tags-${d.slug}`}>
      {meta.tags.map((tag) => (
        <span
          key={tag}
          className="shrink-0 px-2 py-0.5 rounded-md bg-surface-bright border border-outline-variant text-[11px] font-mono font-semibold text-on-surface-variant"
        >
          {tag}
        </span>
      ))}
    </div>
  )

  const progressBar = (
    <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden" aria-hidden="true">
      <div
        className={`h-full rounded-full transition-[width] duration-300 ${meta.barColor}`}
        style={{ width: `${Math.max(pct, learnedCount > 0 ? 8 : 0)}%` }}
      />
    </div>
  )

  if (layout === 'horizontal') {
    return (
      <article
        data-stagger-card
        data-testid={`domain-card-${d.slug}`}
        className={`group pl-card-hover rounded-2xl overflow-hidden flex flex-col h-full ${cardSurface} ${className}`}
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 flex-1">
          {/* Left Highlighted Info Column */}
          <div className="sm:col-span-7 p-5 flex flex-col justify-between gap-3.5 min-w-0 bg-surface-container-low">
            <div className="space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`px-2.5 py-0.5 rounded-md font-mono text-[10px] font-bold shrink-0 ${meta.codeBg}`}>
                  {meta.code}
                </span>
                <span className="font-mono text-xs font-semibold shrink-0 tabular-nums text-on-surface">
                  {deepAndMastery}/{d.total_nodes} vững
                </span>
                {isActiveGoal && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand text-on-brand text-[10px] font-semibold shrink-0">
                    <Target className="w-3 h-3" weight="regular" aria-hidden="true" />
                    Đang theo
                  </span>
                )}
                {isLockedByGoal && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-bright border border-outline-variant text-on-surface-variant text-[10px] font-medium shrink-0">
                    <Lock className="w-3 h-3" weight="regular" aria-hidden="true" />
                    Ngoài mục tiêu
                  </span>
                )}
              </div>

              <div className="space-y-1.5 min-w-0">
                <h2 className="font-semibold text-base text-on-surface leading-snug">
                  {d.title}
                </h2>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  {d.description}
                </p>
              </div>

              {tagsRow}
            </div>

            <div className="space-y-2.5 mt-auto pt-1">
              {progressBar}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {statusMeta}
                {actionButton}
              </div>
            </div>
          </div>

          {/* Right Pure-White 3D Visual Stage */}
          <div className="sm:col-span-5 min-h-[156px] sm:min-h-full order-first sm:order-last bg-surface-bright border-b sm:border-b-0 sm:border-l border-outline-variant">
            <DomainClusterArt slug={d.slug} variant="stage" size="xl" />
          </div>
        </div>
      </article>
    )
  }

  return (
    <article
      data-stagger-card
      data-testid={`domain-card-${d.slug}`}
      className={`group pl-card-hover rounded-2xl overflow-hidden flex flex-col h-full ${cardSurface} ${className}`}
    >
      {/* Top Pure-White 3D Image Showcase (no colored top line) */}
      <div className="relative h-[148px] bg-surface-bright shrink-0">
        <DomainClusterArt slug={d.slug} variant="stage" size="lg" />

        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
          <span className={`px-2.5 py-0.5 rounded-md font-mono text-[10px] font-bold tracking-wide ${meta.codeBg}`}>
            {meta.code}
          </span>
          <span className="px-2.5 py-0.5 rounded-md bg-surface-container-low border border-outline-variant font-mono text-[11px] font-semibold tabular-nums text-on-surface">
            {deepAndMastery}/{d.total_nodes} vững
          </span>
        </div>

        {(isActiveGoal || isLockedByGoal) && (
          <div className="absolute bottom-2.5 left-3 pointer-events-none">
            {isActiveGoal ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand text-on-brand text-[10px] font-semibold">
                <Target className="w-3 h-3" weight="regular" aria-hidden="true" />
                Mục tiêu đang theo
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-container-low border border-outline-variant text-on-surface-variant text-[10px] font-medium">
                <Lock className="w-3 h-3" weight="regular" aria-hidden="true" />
                Ngoài mục tiêu
              </span>
            )}
          </div>
        )}
      </div>

      {/* Bottom Highlighted Calm Info Panel */}
      <div className="p-5 flex-1 flex flex-col justify-between gap-3 min-w-0 bg-surface-container-low border-t border-outline-variant">
        <div className="space-y-2 min-w-0">
          <h2 className="font-semibold text-[15px] text-on-surface leading-snug">
            {d.title}
          </h2>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            {d.description}
          </p>
          {tagsRow}
        </div>

        <div className="space-y-2.5 mt-auto pt-1">
          {progressBar}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {statusMeta}
            {actionButton}
          </div>
        </div>
      </div>
    </article>
  )
}
