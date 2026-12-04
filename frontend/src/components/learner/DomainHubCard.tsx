import { ArrowRight, Clock, GitMerge } from 'lucide-react'
import type { DomainListItem } from '../../types'
import { DomainClusterArt } from './DomainClusterArt'

const DOMAIN_META: Record<
  string,
  { code: string; accentText: string; surfaceWash: string; barColor: string }
> = {
  backend: {
    code: 'BE',
    accentText: 'text-[#0D7AE0]',
    surfaceWash: 'bg-[#F0F7FF] hover:bg-[#E6F3FF]',
    barColor: 'bg-[#0D7AE0]',
  },
  frontend: {
    code: 'FE',
    accentText: 'text-[#1FA356]',
    surfaceWash: 'bg-[#EEFBF3] hover:bg-[#E4F7EB]',
    barColor: 'bg-[#1FA356]',
  },
  devops: {
    code: 'OPS',
    accentText: 'text-[#0891B2]',
    surfaceWash: 'bg-[#ECF9FC] hover:bg-[#E1F5FA]',
    barColor: 'bg-[#0891B2]',
  },
  data_engineering: {
    code: 'DE',
    accentText: 'text-[#168043]',
    surfaceWash: 'bg-[#F0FAF4] hover:bg-[#E4F7EB]',
    barColor: 'bg-[#28B857]',
  },
  testing_qa: {
    code: 'QA',
    accentText: 'text-[#C25E08]',
    surfaceWash: 'bg-[#FEF7EC] hover:bg-[#FCEFD9]',
    barColor: 'bg-[#D97706]',
  },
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
    surfaceWash: 'bg-white',
    barColor: 'bg-primary',
  }

  const pct = d.total_nodes > 0 ? Math.min(100, Math.round((deepAndMastery / d.total_nodes) * 100)) : 0

  return (
    <article
      data-stagger-card
      data-testid={`domain-card-${d.slug}`}
      className={`group rounded-[24px] p-5 flex items-center gap-4 border border-black/5 shadow-[0_10px_26px_-14px_rgba(14,47,35,0.12)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-16px_rgba(13,122,224,0.18)] ${meta.surfaceWash}`}
    >
      <DomainClusterArt slug={d.slug} />

      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className={`font-mono text-xs font-bold shrink-0 ${meta.accentText}`}>
              {meta.code}
            </span>
            <h2 className="font-semibold text-base text-on-surface leading-snug truncate">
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

        {/* Slender Smooth Progress Bar */}
        <div className="w-full h-1.5 rounded-full bg-white/90 overflow-hidden" aria-hidden="true">
          <div
            className={`h-full rounded-full transition-all duration-300 ${meta.barColor}`}
            style={{ width: `${Math.max(pct, learnedCount > 0 ? 8 : 0)}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
            {s.needs_review_count > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF4E4] text-[#9A4706] font-semibold">
                <Clock className="w-3 h-3" aria-hidden="true" />
                <span>{s.needs_review_count} cần ôn</span>
              </span>
            )}
            {d.shared_nodes_count > 0 && (
              <span className="inline-flex items-center gap-1 text-[#0D7AE0]">
                <GitMerge className="w-3 h-3" aria-hidden="true" />
                <span>{d.shared_nodes_count} liên thông</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSelectDomainRoadmap(d.slug)}
            className={`group/btn inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
              learnedCount > 0
                ? 'bg-[#1FA356] hover:bg-[#168043] text-white shadow-xs'
                : 'bg-white hover:bg-[#E3F2FD] text-on-surface shadow-2xs'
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
