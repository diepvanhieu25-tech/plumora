import { Search } from 'lucide-react'
import { DEPTH_TIER_META, TASK_TYPE_OPTIONS } from './questionEditorMeta'
import type { ExpertTaskType } from '../../types/expert'
import type { DomainListItem } from '../../types/learnerV2'

interface ExpertQuestionsTopBarProps {
  embedded: boolean
  domains: DomainListItem[]
  selectedDomain: string
  onSelectDomain: (domain: string) => void
  conceptSlug: string
  onSelectConcept: (slug: string) => void
  conceptQuery: string
  onConceptQueryChange: (q: string) => void
  matchingConcepts: Array<{ slug: string; title: string; tier: number }>
  taskType: ExpertTaskType
  onTaskTypeChange: (t: ExpertTaskType) => void
  depthTier: number
  tierCounts: Record<number, number>
  onSelectTier: (tier: number) => void
}

export function ExpertQuestionsTopBar({
  embedded,
  domains,
  selectedDomain,
  onSelectDomain,
  conceptSlug,
  onSelectConcept,
  conceptQuery,
  onConceptQueryChange,
  matchingConcepts,
  taskType,
  onTaskTypeChange,
  depthTier,
  tierCounts,
  onSelectTier,
}: ExpertQuestionsTopBarProps) {
  return (
    <div className="pb-4 border-b border-outline-variant space-y-4">
      {!embedded && (
        <div>
          <h1 className="text-xl font-bold text-on-surface tracking-tight">
            Ngân hàng Câu hỏi 5 Tầng &amp; Kiểm thử Rubric
          </h1>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Quản lý toàn bộ câu hỏi hiện có của khái niệm, chỉnh sửa tiêu chí chấm và chạy thử bộ chấm trực tiếp.
          </p>
        </div>
      )}

      <div className={`grid grid-cols-1 sm:grid-cols-2 ${embedded ? 'lg:grid-cols-1' : 'lg:grid-cols-3'} gap-3`}>
        {!embedded && (
          <>
            <div className="bg-background p-3 rounded-xl border border-outline-variant">
              <label htmlFor="scr16-select-domain" className="block text-xs font-medium text-outline mb-1">
                Lĩnh vực
              </label>
              <select
                id="scr16-select-domain"
                value={selectedDomain}
                onChange={(e) => onSelectDomain(e.target.value)}
                className="w-full text-xs font-bold text-on-surface bg-transparent focus:outline-none cursor-pointer"
              >
                {domains.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.title} ({d.total_nodes} nodes)
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-background p-3 rounded-xl border border-outline-variant space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="scr16-select-concept" className="text-xs font-medium text-outline">
                  Khái niệm mục tiêu
                </label>
                <div className="relative w-32">
                  <Search className="w-3 h-3 text-outline absolute left-2 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="search"
                    value={conceptQuery}
                    onChange={(e) => onConceptQueryChange(e.target.value)}
                    data-testid="expert-questions-concept-search"
                    placeholder="Tìm chủ đề..."
                    aria-label="Tìm nhanh chủ đề"
                    className="w-full pl-6 pr-1.5 py-0.5 rounded border border-outline-variant bg-surface-bright text-[11px] focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
              <select
                id="scr16-select-concept"
                value={conceptSlug}
                onChange={(e) => onSelectConcept(e.target.value)}
                className="w-full text-xs font-bold font-mono text-on-surface bg-transparent focus:outline-none cursor-pointer"
              >
                {matchingConcepts.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    [T{c.tier}] {c.title} ({c.slug})
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        <div className="bg-background p-3 rounded-xl border border-outline-variant">
          <label htmlFor="scr16-select-tasktype" className="block text-xs font-medium text-outline mb-1">
            Dạng bài đánh giá
          </label>
          <select
            id="scr16-select-tasktype"
            value={taskType}
            onChange={(e) => onTaskTypeChange(e.target.value as ExpertTaskType)}
            className="w-full text-xs font-bold text-on-surface bg-transparent focus:outline-none cursor-pointer"
          >
            {TASK_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {DEPTH_TIER_META.map((item) => {
          const count = tierCounts[item.tier] ?? 0
          const active = depthTier === item.tier
          return (
            <button
              key={item.tier}
              type="button"
              data-testid={`scr16-tier-btn-${item.tier}`}
              onClick={() => onSelectTier(item.tier)}
              className={`p-2.5 rounded-xl border text-left bo-btn-press cursor-pointer ${
                active
                  ? 'bg-primary-container/60 border-primary ring-1 ring-primary/25'
                  : 'bg-surface-bright border-outline-variant hover:bg-background'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-bold text-on-surface min-w-0 truncate" title={item.short}>
                  {item.short}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold whitespace-nowrap shrink-0 ${
                    count === 0
                      ? 'bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border/50'
                      : 'bg-primary-container text-on-primary-container'
                  }`}
                >
                  {count === 0 ? 'Thiếu' : `${count} câu`}
                </span>
              </div>
              <p className="text-[10px] text-outline truncate mt-0.5">{item.desc}</p>
            </button>
          )
        })}
      </div>
    </div>
  )
}
