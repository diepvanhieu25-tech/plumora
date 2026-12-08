import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  BarChart3,
  Search,
} from 'lucide-react'
import type { CohortConceptMetric } from '../../types/expert'

interface CohortConceptMatrixTableProps {
  concepts: CohortConceptMetric[]
  totalDomainConcepts: number
  conceptQuery: string
  onConceptQueryChange: (query: string) => void
  onJumpToConceptStudio: (conceptSlug: string) => void
}

type SortKey = 'tier' | 'strong' | 'review' | 'bottleneck'

export function CohortConceptMatrixTable({
  concepts,
  totalDomainConcepts,
  conceptQuery,
  onConceptQueryChange,
  onJumpToConceptStudio,
}: CohortConceptMatrixTableProps) {
  const [tableFilter, setTableFilter] = useState<'all' | 'bottleneck' | 'review'>('all')
  const [sortBy, setSortBy] = useState<SortKey>('tier')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')

  const matrixConcepts = useMemo(() => {
    const base =
      tableFilter === 'bottleneck'
        ? concepts.filter((c) => c.bottleneck_events > 0)
        : tableFilter === 'review'
          ? concepts.filter((c) => c.needs_review_count > 0)
          : concepts
    const mul = sortDir === 'asc' ? 1 : -1
    const pct = (m: CohortConceptMetric) => {
      const t = m.surface_count + m.applied_count + m.deep_count + m.mastery_count
      return t > 0 ? (m.deep_count + m.mastery_count) / t : -1
    }
    return [...base].sort((a, b) => {
      if (sortBy === 'strong') return (pct(a) - pct(b)) * mul
      if (sortBy === 'review') return (a.needs_review_count - b.needs_review_count) * mul
      if (sortBy === 'bottleneck') return (a.bottleneck_events - b.bottleneck_events) * mul
      return (a.tier - b.tier || a.title.localeCompare(b.title, 'vi')) * mul
    })
  }, [concepts, tableFilter, sortBy, sortDir])

  const toggleSort = (col: SortKey) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortBy(col)
      setSortDir(col === 'tier' ? 'asc' : 'desc')
    }
  }

  const sortIcon = (col: SortKey) =>
    sortBy !== col
      ? <ArrowUpDown className="w-3 h-3 opacity-45" aria-hidden="true" />
      : sortDir === 'asc'
        ? <ArrowUp className="w-3 h-3 text-on-surface" aria-hidden="true" />
        : <ArrowDown className="w-3 h-3 text-on-surface" aria-hidden="true" />

  return (
    <div className="pl-surface-card p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-bold text-on-surface">
            Bản đồ Nhiệt Năng lực 4 Bậc &amp; Độ nhớ Ebbinghaus ({matrixConcepts.length}/{totalDomainConcepts} khái niệm)
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-lg bg-surface-container-low p-1 border border-outline-variant text-[11px] font-semibold"
            role="group"
            aria-label="Lọc nhanh bảng phân tích khái niệm"
          >
            {[
              { id: 'all' as const, label: 'Tất cả' },
              { id: 'bottleneck' as const, label: 'Có điểm nghẽn' },
              { id: 'review' as const, label: 'Cần ôn tập' },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setTableFilter(pill.id)}
                className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                  tableFilter === pill.id
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-outline absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={conceptQuery}
              onChange={(e) => onConceptQueryChange(e.target.value)}
              data-testid="cohort-concept-search"
              placeholder="Tìm chủ đề..."
              aria-label="Tìm chủ đề trong bảng"
              className="rounded-full border border-outline-variant bg-surface-container-low pl-8 pr-3.5 py-1.5 text-xs w-48 focus:bg-surface-bright focus:border-primary focus:outline-none transition-colors"
            />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="pl-data-table min-w-[780px] text-left text-xs tabular-nums">
          <thead>
            <tr>
              <th>
                <button type="button" onClick={() => toggleSort('tier')} className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer">
                  <span>Khái niệm</span>
                  {sortIcon('tier')}
                </button>
              </th>
              <th className="min-w-[205px]">Phân bố 4 bậc (S · A · D · M)</th>
              <th className="text-center whitespace-nowrap">
                <button type="button" onClick={() => toggleSort('strong')} className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer">
                  <span>Đạt vững (&ge;75%)</span>
                  {sortIcon('strong')}
                </button>
              </th>
              <th className="text-center whitespace-nowrap">
                <button type="button" onClick={() => toggleSort('review')} className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer">
                  <span>Trí nhớ Ebbinghaus</span>
                  {sortIcon('review')}
                </button>
              </th>
              <th className="text-center whitespace-nowrap">
                <button type="button" onClick={() => toggleSort('bottleneck')} className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer">
                  <span>Điểm nghẽn</span>
                  {sortIcon('bottleneck')}
                </button>
              </th>
              <th className="text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {matrixConcepts.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center text-xs text-outline">
                  Không tìm thấy chủ đề nào khớp bộ lọc hiện tại.
                </td>
              </tr>
            ) : (
              matrixConcepts.map((c) => {
                const total = c.surface_count + c.applied_count + c.deep_count + c.mastery_count
                const strongCount = c.deep_count + c.mastery_count
                const strongPct = total > 0 ? Math.round((strongCount / total) * 100) : null
                return (
                  <tr
                    key={c.concept_slug}
                    className={c.bottleneck_events > 0 ? 'pl-data-row-danger' : ''}
                  >
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-surface-container-low text-on-surface font-mono text-[10px] font-bold shrink-0">
                          T{c.tier}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-on-surface">{c.title}</div>
                          <div className="font-mono text-[11px] text-outline">{c.concept_slug}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="space-y-1.5">
                        <div className="h-2 w-full rounded-full bg-surface-container overflow-hidden flex gap-0.5">
                          {total > 0 && (
                            <>
                              {c.surface_count > 0 && (
                                <div style={{ width: `${(c.surface_count / total) * 100}%`, backgroundColor: 'var(--color-outline-variant)' }} />
                              )}
                              {c.applied_count > 0 && (
                                <div style={{ width: `${(c.applied_count / total) * 100}%`, backgroundColor: 'var(--color-chart-3)' }} />
                              )}
                              {c.deep_count > 0 && (
                                <div style={{ width: `${(c.deep_count / total) * 100}%`, backgroundColor: 'var(--color-chart-4)' }} />
                              )}
                              {c.mastery_count > 0 && (
                                <div style={{ width: `${(c.mastery_count / total) * 100}%`, backgroundColor: 'var(--color-primary)' }} />
                              )}
                            </>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-on-surface-variant">
                          S:{c.surface_count} · A:{c.applied_count} · D:{c.deep_count} · M:{c.mastery_count}
                        </div>
                      </div>
                    </td>
                    <td className="text-center font-mono">
                      {strongPct !== null ? (
                        <span className={`font-bold ${strongPct >= 60 ? 'text-primary' : 'text-secondary'}`}>
                          {strongPct}%
                        </span>
                      ) : (
                        <span className="text-outline">--</span>
                      )}
                    </td>
                    <td className="text-center">
                      {c.needs_review_count > 0 ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-ai-sunlit-bg text-ai-sunlit-text font-mono text-[11px] font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
                          {c.needs_review_count} cần ôn
                        </span>
                      ) : (
                        <span className="inline-flex px-2.5 py-0.5 rounded-full bg-primary-container text-primary text-[11px] font-medium">
                          Ổn định
                        </span>
                      )}
                    </td>
                    <td className="text-center font-mono">
                      {c.bottleneck_events > 0 ? (
                        <span className="inline-flex px-2.5 py-0.5 rounded-full bg-error-container text-error text-[11px] font-bold">
                          Tầng {c.bottleneck_tier ?? 1} · {c.bottleneck_events} lượt
                        </span>
                      ) : (
                        <span className="inline-flex px-2.5 py-0.5 rounded-full bg-surface-container-low text-outline text-[11px]">
                          Không nghẽn
                        </span>
                      )}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => onJumpToConceptStudio(c.concept_slug)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-surface-container-low text-on-surface hover:bg-primary hover:text-on-primary font-semibold transition-colors cursor-pointer"
                      >
                        <span>Studio</span>
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
