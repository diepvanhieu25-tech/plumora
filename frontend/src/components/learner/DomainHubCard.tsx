import { ArrowRight, Clock, GitMerge } from 'lucide-react'
import type { DomainListItem } from '../../types'
import { DomainClusterArt } from './DomainClusterArt'

const DOMAIN_META: Record<string, { code: string; accentText: string }> = {
  backend: { code: 'BE', accentText: 'text-primary' },
  frontend: { code: 'FE', accentText: 'text-secondary' },
  devops: { code: 'OPS', accentText: 'text-tertiary' },
  data_engineering: { code: 'DE', accentText: 'text-shared-text' },
  testing_qa: { code: 'QA', accentText: 'text-error' },
}

export interface DomainHubCardProps {
  domain: DomainListItem
  onSelectDomainRoadmap: (domainSlug: string) => void
  onStartPlacement?: (domainSlug: string) => void
}

export function DomainHubCard({
  domain: d,
  onSelectDomainRoadmap,
  onStartPlacement,
}: DomainHubCardProps) {
  void onStartPlacement
  const s = d.user_summary
  const learnedCount = s.surface_count + s.applied_count + s.deep_count + s.mastery_count
  const deepAndMastery = s.deep_count + s.mastery_count
  const meta = DOMAIN_META[d.slug] ?? {
    code: d.slug.slice(0, 3).toUpperCase(),
    accentText: 'text-primary',
  }

  const segmentCount = Math.min(8, Math.max(5, d.total_nodes))
  const masterySlots =
    d.total_nodes > 0 ? Math.round((s.mastery_count / d.total_nodes) * segmentCount) : 0
  const activeSlots =
    d.total_nodes > 0
      ? Math.round(((s.deep_count + s.applied_count) / d.total_nodes) * segmentCount)
      : 0

  return (
    <article
      data-stagger-card
      data-testid={`domain-card-${d.slug}`}
      className="group pl-card-brilliant p-5 flex items-center gap-4"
    >
      <DomainClusterArt slug={d.slug} />

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className={`font-mono text-xs font-bold shrink-0 ${meta.accentText}`}>
              {meta.code}
            </span>
            <h2 className="font-headline font-bold text-base text-on-surface leading-snug truncate">
              {d.title}
            </h2>
          </div>
          <span className={`font-mono text-xs font-bold shrink-0 tabular-nums ${meta.accentText}`}>
            {deepAndMastery}/{d.total_nodes}
          </span>
        </div>

        <p className="text-xs text-on-surface-variant leading-relaxed line-clamp-1">
          {d.description}
        </p>

        {/* Tactile Multi-Dot Progress Strip */}
        <div className="flex items-center gap-1.5 pt-0.5" aria-hidden="true">
          {Array.from({ length: segmentCount }, (_, idx) => {
            const cls =
              idx < masterySlots
                ? 'bg-secondary-fixed-dim'
                : idx < masterySlots + activeSlots
                  ? 'bg-primary'
                  : 'bg-surface-container'
            return <span key={idx} className={`h-2 flex-1 rounded-full ${cls}`} />
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
            {s.needs_review_count > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-tertiary-container text-on-tertiary-container font-semibold">
                <Clock className="w-3 h-3" aria-hidden="true" />
                <span>{s.needs_review_count} cần ôn</span>
              </span>
            )}
            {d.shared_nodes_count > 0 && (
              <span className="inline-flex items-center gap-1 text-shared-text">
                <GitMerge className="w-3 h-3" aria-hidden="true" />
                <span>{d.shared_nodes_count} liên thông</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSelectDomainRoadmap(d.slug)}
            className={`group/btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
              learnedCount > 0 ? 'pl-btn-tactile' : 'pl-btn-tactile-ghost'
            }`}
          >
            <span>{learnedCount > 0 ? 'Tiếp tục Lộ trình' : 'Mở Lộ trình'}</span>
            <ArrowRight
              className="w-3.5 h-3.5 transition-transform duration-150 group-hover/btn:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </article>
  )
}
