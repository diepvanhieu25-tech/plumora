import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react'
import type { DepthStepItem, TutorFeedbackOut } from '../../types'
import { InlineMarkdownText } from '../ui/MarkdownRenderer'

export interface DepthProbeSidebarProps {
  stepItem: DepthStepItem | null
  isMcq: boolean
  completedTiers: Array<{ tier: number; score: number }>
  tutorFeedback: TutorFeedbackOut | null
  onOpenTutorDrawer: () => void
}

export function DepthProbeSidebar({
  stepItem,
  isMcq,
  completedTiers,
  tutorFeedback,
  onOpenTutorDrawer,
}: DepthProbeSidebarProps) {
  const hasRubric = Boolean(!isMcq && stepItem?.rubric_summary && stepItem.rubric_summary.length > 0)

  // Deduplicate attempts per tier (keep the latest attempt outcome for each tier)
  const dedupedTiers = Array.from(
    completedTiers.reduce((map, item) => map.set(item.tier, item), new Map<number, { tier: number; score: number }>()).values(),
  )

  return (
    <aside className="lg:col-span-4">
      <div className="bg-surface-bright rounded-xl border border-outline-variant divide-y divide-outline-variant">
        {hasRubric && stepItem?.rubric_summary && (
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                <h2 className="text-xs font-semibold text-on-surface">
                  Tiêu chí chấm bài (Tầng {stepItem.depth_tier})
                </h2>
              </div>
              <span className="text-[11px] font-mono text-outline tabular-nums">
                {stepItem.rubric_summary.length} tiêu chí
              </span>
            </div>

            <p className="text-[11px] text-on-surface-variant leading-relaxed">
              Đảm bảo bài viết chạm tới các khía cạnh sau để đạt ngưỡng &ge; 75%:
            </p>

            <ul className="divide-y divide-outline-variant/60 border-t border-outline-variant/60">
              {stepItem.rubric_summary.map((c, idx) => {
                const weightPct = Math.round(c.weight * 100)
                return (
                  <li
                    key={`${c.name}-${idx}`}
                    className="py-2.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <span className="text-on-surface leading-snug">
                      <span className="font-mono text-outline mr-1.5">{idx + 1}.</span>
                      <InlineMarkdownText text={c.name} />
                    </span>
                    <span className="font-mono font-medium text-on-surface-variant shrink-0 tabular-nums">
                      {weightPct}%
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        <div className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-outline shrink-0" aria-hidden="true" />
            <h2 className="text-xs font-semibold text-on-surface">Tiến trình Phiên này</h2>
          </div>

          {dedupedTiers.length === 0 ? (
            <p className="text-xs text-outline">
              Chưa có bước nào hoàn tất trong phiên hiện tại.
            </p>
          ) : (
            <div className="divide-y divide-outline-variant/60 border-t border-outline-variant/60">
              {dedupedTiers.map((item) => {
                const passedStep = item.score >= 0.75
                return (
                  <div
                    key={item.tier}
                    className="flex items-center justify-between gap-2 py-2 text-xs"
                  >
                    <span className="flex items-center gap-2 font-medium text-on-surface">
                      {passedStep ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-error shrink-0" aria-hidden="true" />
                      )}
                      <span>Tầng {item.tier}</span>
                    </span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        passedStep ? 'text-primary' : 'text-error'
                      }`}
                    >
                      {Math.round(item.score * 100)}%
                    </span>
                  </div>
                )
              })}
            </div>
          )}

          {stepItem && tutorFeedback && (
            <button
              type="button"
              onClick={onOpenTutorDrawer}
              data-testid="sidebar-open-tutor-btn"
              className="w-full inline-flex items-center justify-between px-3 py-2 rounded-lg bg-surface-container-low hover:bg-surface-container border border-outline-variant text-xs font-medium text-on-surface transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <MessageSquare className="w-3.5 h-3.5 text-tertiary" aria-hidden="true" />
                <span>Mở lại Nhận xét Gia sư AI</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-outline" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}
