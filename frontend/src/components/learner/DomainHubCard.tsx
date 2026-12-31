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
  layout?: 'vertical'
  className?: string
  hasActiveGoal?: boolean
  isActiveGoal?: boolean
  isSeMember?: boolean
  isPreferredSeCluster?: boolean
  isLockedByGoal?: boolean
  onSelectDomainRoadmap: (domainSlug: string) => void
  onSelectSeCluster?: (domainSlug: string) => void
  onRequestSwitchGoal?: (domainSlug: string) => void
}

export function DomainHubCard({
  domain: d,
  className = '',
  hasActiveGoal = true,
  isActiveGoal = false,
  isSeMember = false,
  isPreferredSeCluster = false,
  isLockedByGoal = false,
  onSelectDomainRoadmap,
  onSelectSeCluster,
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
    ? 'pl-bento-card shadow-md'
    : 'pl-bento-card hover:border-surface-container-high'

  const actionButton = isSeMember ? (
    <button
      type="button"
      onClick={() =>
        onSelectSeCluster ? onSelectSeCluster(d.slug) : onSelectDomainRoadmap(d.slug)
      }
      data-testid={`open-se-cluster-${d.slug}`}
      className={`group/btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
        isPreferredSeCluster
          ? 'bg-brand text-on-brand hover:bg-brand-deep'
          : 'bg-surface-bright hover:bg-surface-container border border-surface-container-high hover:border-brand text-on-surface'
      }`}
    >
      <Target className={`w-3.5 h-3.5 ${isPreferredSeCluster ? 'text-on-brand' : 'text-brand'}`} weight="regular" aria-hidden="true" />
      <span>{isPreferredSeCluster ? 'Đang đào sâu nhánh' : 'Mở nhánh trên SE Toàn diện'}</span>
    </button>
  ) : isLockedByGoal ? (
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
  ) : isActiveGoal ? (
    <SlideActionButton
      variant="lime"
      onClick={() => onSelectDomainRoadmap(d.slug)}
      className="px-4 py-2 text-xs rounded-lg"
    >
      Tiếp tục Mục tiêu
    </SlideActionButton>
  ) : learnedCount > 0 && hasActiveGoal ? (
    <SlideActionButton
      onClick={() => onSelectDomainRoadmap(d.slug)}
      className="px-4 py-2 text-xs rounded-lg"
    >
      Chọn mục tiêu &amp; Mở
    </SlideActionButton>
  ) : (
    <button
      type="button"
      onClick={() => onSelectDomainRoadmap(d.slug)}
      className="group/btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-surface-bright border border-surface-container-high hover:border-brand hover:bg-brand hover:text-on-brand text-on-surface text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors duration-150"
    >
      <span>{hasActiveGoal ? 'Chọn mục tiêu & Mở' : 'Chọn làm mục tiêu'}</span>
      <ArrowRight
        className="w-3.5 h-3.5 transition-transform duration-150 group-hover/btn:translate-x-0.5"
        aria-hidden="true"
      />
    </button>
  )

  const statusMeta = (
    <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
      {!isLockedByGoal && s.needs_review_count > 0 && (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold ${
            isActiveGoal
              ? 'bg-surface-bright text-tertiary'
              : 'bg-ai-sunlit-bg border border-ai-sunlit-border text-ai-sunlit-text'
          }`}
        >
          <ClockCountdown className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
          <span>{s.needs_review_count} cần ôn</span>
        </span>
      )}
      {d.shared_nodes_count > 0 && (
        <span
          className={`inline-flex items-center gap-1 whitespace-nowrap ${
            isActiveGoal ? 'text-on-brand-muted' : 'text-on-surface-variant'
          }`}
        >
          <GitMerge
            className={`w-3.5 h-3.5 ${isActiveGoal ? 'text-gold-accent' : 'text-info-ink'}`}
            weight="regular"
            aria-hidden="true"
          />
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
          className={`shrink-0 px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold border ${
            isActiveGoal
              ? 'bg-on-brand/12 border-on-brand/20 text-on-brand'
              : 'bg-surface-bright border-outline-variant text-on-surface-variant'
          }`}
        >
          {tag}
        </span>
      ))}
    </div>
  )

  const progressBar = (
    <div
      className={`w-full h-1.5 rounded-full overflow-hidden ${
        isActiveGoal ? 'bg-on-brand/20' : 'bg-surface-container'
      }`}
      aria-hidden="true"
    >
      <div
        className={`h-full w-full origin-left rounded-full pl-progress-fill transition-transform duration-500 ease-out motion-reduce:transition-none ${
          isActiveGoal ? 'bg-gold-accent' : meta.barColor
        }`}
        style={{ transform: `scaleX(${Math.max(pct, learnedCount > 0 ? 8 : 0) / 100})` }}
      />
    </div>
  )

  return (
    <article
      data-stagger-card
      data-testid={`domain-card-${d.slug}`}
      className={`group pl-card-hover rounded-2xl overflow-hidden flex flex-col h-full ${cardSurface} ${className}`}
    >
      {/* Top Pure-White 3D Image Showcase with Flush Corner-Arc Tags */}
      <div className="relative h-[148px] bg-surface-bright shrink-0 overflow-hidden">
        <DomainClusterArt slug={d.slug} variant="stage" size="lg" />

        <span
          data-testid={`domain-corner-arc-${d.slug}`}
          className={`absolute top-0 left-0 px-4 py-2 min-w-[54px] text-center rounded-br-[22px] font-mono text-[13px] font-bold tracking-wider pointer-events-none ${meta.codeBg}`}
        >
          {meta.code}
        </span>

        <span
          data-testid={`domain-progress-arc-${d.slug}`}
          className="absolute top-0 right-0 px-3.5 py-2 rounded-bl-[22px] bg-surface-container-low border-b border-l border-outline-variant font-mono text-xs font-semibold tabular-nums text-on-surface pointer-events-none"
        >
          {deepAndMastery}/{d.total_nodes} vững
        </span>
      </div>

      {/* Bottom Info Panel (Inverted Deep Emerald when Active Goal, Calm Neutral otherwise) */}
      <div
        data-testid={`domain-info-panel-${d.slug}`}
        className={`p-5 flex-1 flex flex-col justify-between gap-3 min-w-0 border-t ${
          isActiveGoal
            ? 'bg-brand-deep text-on-brand border-brand-border/60'
            : 'bg-surface-container-low border-outline-variant'
        }`}
      >
        <div className="space-y-2 min-w-0">
          {(isActiveGoal || isSeMember || isLockedByGoal) && (
            <div>
              {isActiveGoal ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-on-brand/12 border border-on-brand/20 text-on-brand text-[10px] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold-accent shrink-0" aria-hidden="true" />
                  <span>Mục tiêu đang theo</span>
                </span>
              ) : isSeMember ? (
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                  isPreferredSeCluster
                    ? 'bg-brand text-on-brand'
                    : 'bg-primary-container/70 border border-primary/20 text-on-primary-container'
                }`}>
                  <span>{isPreferredSeCluster ? 'Đang ưu tiên đào sâu · SE Toàn diện' : 'Thuộc Pha 2 · SE Toàn diện'}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-surface-bright border border-outline-variant text-on-surface-variant text-[10px] font-medium">
                  <Lock className="w-3 h-3" weight="regular" aria-hidden="true" />
                  Ngoài mục tiêu
                </span>
              )}
            </div>
          )}
          <h2
            className={`font-semibold text-[15px] leading-snug ${
              isActiveGoal ? 'text-on-brand' : 'text-on-surface'
            }`}
          >
            {d.title}
          </h2>
          <p
            className={`text-xs leading-relaxed ${
              isActiveGoal ? 'text-on-brand-muted' : 'text-on-surface-variant'
            }`}
          >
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
