import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  FileQuestion,
  Search,
  TableProperties,
} from 'lucide-react'
import type { CohortConceptMetric, CohortFailureHotspot } from '../../types/expert'

interface CohortConceptMatrixTableProps {
  concepts: CohortConceptMetric[]
  failureHotspots?: CohortFailureHotspot[]
  totalDomainConcepts: number
  conceptQuery: string
  onConceptQueryChange: (query: string) => void
  onEditPlaybook: (conceptSlug: string) => void
  onEditQuestions: (conceptSlug: string) => void
}

type SortKey = 'tier' | 'strong' | 'review' | 'bottleneck'
type FilterMode = 'all' | 'priority' | 'bottleneck' | 'review'

export function CohortConceptMatrixTable({
  concepts,
  failureHotspots,
  totalDomainConcepts,
  conceptQuery,
  onConceptQueryChange,
  onEditPlaybook,
  onEditQuestions,
}: CohortConceptMatrixTableProps) {
  const [tableFilter, setTableFilter] = useState<FilterMode>('all')
  const [sortBy, setSortBy] = useState<SortKey>('tier')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')

  const hotspotMap = useMemo(() => {
    const map = new Map<string, CohortFailureHotspot>()
    for (const h of failureHotspots ?? []) {
      map.set(h.concept_slug, h)
    }
    return map
  }, [failureHotspots])

  const priorityCount = useMemo(
    () =>
      concepts.filter(
        (c) =>
          c.bottleneck_events > 0 ||
          c.needs_review_count > 0 ||
          hotspotMap.has(c.concept_slug),
      ).length,
    [concepts, hotspotMap],
  )

  const matrixConcepts = useMemo(() => {
    const base =
      tableFilter === 'priority'
        ? concepts.filter(
            (c) =>
              c.bottleneck_events > 0 ||
              c.needs_review_count > 0 ||
              hotspotMap.has(c.concept_slug),
          )
        : tableFilter === 'bottleneck'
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
  }, [concepts, tableFilter, sortBy, sortDir, hotspotMap])

  const toggleSort = (col: SortKey) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortBy(col)
      setSortDir(col === 'tier' ? 'asc' : 'desc')
    }
  }

  const sortIcon = (col: SortKey) =>
    sortBy !== col ? (
      <ArrowUpDown className="w-3 h-3 opacity-45" aria-hidden="true" />
    ) : sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-on-surface" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-3 h-3 text-on-surface" aria-hidden="true" />
    )

  return (
    <div className="pl-surface-card p-6 space-y-4" data-testid="cohort-concept-matrix-table">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <TableProperties className="w-4 h-4 text-primary" aria-hidden="true" />
            <h2 className="text-sm font-bold text-on-surface">
              Chi tiết từng Chủ đề &amp; Điểm cần cải thiện ({matrixConcepts.length}/{totalDomainConcepts})
            </h2>
          </div>
          <p className="text-[11px] text-outline">
            Gộp phân bố 4 bậc hiểu biết, tầng hay bị vấp và áp lực trượt trong 30 ngày gần nhất để nhảy thẳng sang sửa học liệu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex flex-wrap items-center rounded-lg bg-surface-container-low p-1 border border-outline-variant text-[11px] font-semibold"
            role="group"
            aria-label="Lọc nhanh bảng phân tích chủ đề"
          >
            {[
              { id: 'all' as const, label: 'Tất cả' },
              { id: 'priority' as const, label: `Ưu tiên cải thiện (${priorityCount})` },
              { id: 'bottleneck' as const, label: 'Có điểm nghẽn' },
              { id: 'review' as const, label: 'Cần ôn tập' },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                data-testid={`cohort-filter-${pill.id}`}
                onClick={() => setTableFilter(pill.id)}
                className={`px-3 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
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
            <Search
              className="w-3.5 h-3.5 text-outline absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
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
        <table className="pl-data-table min-w-[820px] text-left text-xs tabular-nums">
          <thead>
            <tr>
              <th>
                <button
                  type="button"
                  onClick={() => toggleSort('tier')}
                  className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer"
                >
                  <span>Chủ đề</span>
                  {sortIcon('tier')}
                </button>
              </th>
              <th className="min-w-[215px]">Phân bố (Cơ bản · Áp dụng · Hiểu sâu · Làm chủ)</th>
              <th className="text-center whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort('strong')}
                  className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer"
                >
                  <span>Đạt vững (&ge;75%)</span>
                  {sortIcon('strong')}
                </button>
              </th>
              <th className="text-center whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort('review')}
                  className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer"
                >
                  <span>Ôn Ebbinghaus</span>
                  {sortIcon('review')}
                </button>
              </th>
              <th className="text-center whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort('bottleneck')}
                  className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer"
                >
                  <span>Nghẽn &amp; Áp lực trượt</span>
                  {sortIcon('bottleneck')}
                </button>
              </th>
              <th className="text-right whitespace-nowrap">Sửa nhanh học liệu</th>
            </tr>
          </thead>
          <tbody>
            {matrixConcepts.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center text-xs text-outline">
                  Không có chủ đề nào khớp bộ lọc hiện tại.
                </td>
              </tr>
            ) : (
              matrixConcepts.map((c) => {
                const total = c.surface_count + c.applied_count + c.deep_count + c.mastery_count
                const strongCount = c.deep_count + c.mastery_count
                const strongPct = total > 0 ? Math.round((strongCount / total) * 100) : null
                const hotspot = hotspotMap.get(c.concept_slug)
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
                                <div
                                  style={{
                                    width: `${(c.surface_count / total) * 100}%`,
                                    backgroundColor: 'var(--color-outline-variant)',
                                  }}
                                />
                              )}
                              {c.applied_count > 0 && (
                                <div
                                  style={{
                                    width: `${(c.applied_count / total) * 100}%`,
                                    backgroundColor: 'var(--color-chart-3)',
                                  }}
                                />
                              )}
                              {c.deep_count > 0 && (
                                <div
                                  style={{
                                    width: `${(c.deep_count / total) * 100}%`,
                                    backgroundColor: 'var(--color-chart-4)',
                                  }}
                                />
                              )}
                              {c.mastery_count > 0 && (
                                <div
                                  style={{
                                    width: `${(c.mastery_count / total) * 100}%`,
                                    backgroundColor: 'var(--color-primary)',
                                  }}
                                />
                              )}
                            </>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-on-surface-variant">
                          {c.surface_count} · {c.applied_count} · {c.deep_count} · {c.mastery_count}
                        </div>
                      </div>
                    </td>
                    <td className="text-center font-mono">
                      {strongPct !== null ? (
                        <span
                          className={`font-bold ${strongPct >= 60 ? 'text-primary' : 'text-secondary'}`}
                        >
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
                        <div className="space-y-0.5">
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-error-container text-error text-[11px] font-bold">
                            Tầng {c.bottleneck_tier ?? 1} · {c.bottleneck_events} lượt
                          </span>
                          {hotspot && (
                            <div className="text-[10px] text-outline">
                              Áp lực trượt {Math.round(hotspot.fail_pressure * 100)}%
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-surface-container-low text-outline text-[11px]">
                            Không nghẽn
                          </span>
                          {hotspot && hotspot.fail_pressure > 0 && (
                            <div className="text-[10px] font-semibold text-ai-sunlit-text">
                              Áp lực trượt {Math.round(hotspot.fail_pressure * 100)}%
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onEditPlaybook(c.concept_slug)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-outline-variant bg-surface-bright text-on-surface hover:border-primary hover:text-primary font-semibold transition-colors cursor-pointer"
                        >
                          <BookOpen className="w-3 h-3" aria-hidden="true" />
                          <span>Playbook</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditQuestions(c.concept_slug)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-container-low text-on-surface hover:bg-primary hover:text-on-primary font-semibold transition-colors cursor-pointer"
                        >
                          <FileQuestion className="w-3 h-3" aria-hidden="true" />
                          <span>Sửa Đề</span>
                        </button>
                      </div>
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
