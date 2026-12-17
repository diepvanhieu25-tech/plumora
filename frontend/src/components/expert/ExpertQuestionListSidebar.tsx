import { FileQuestion, Plus, Trash2 } from 'lucide-react'
import type { ExpertQuestionItem } from '../../types/expert'

export interface ExpertQuestionListSidebarProps {
  conceptSlug: string
  depthTier: number
  questions: ExpertQuestionItem[]
  loading: boolean
  editingId: string | null
  onCreateNew: () => void
  onSelectQuestion: (q: ExpertQuestionItem) => void
  onRequestDelete: (id: string) => void
}

export function ExpertQuestionListSidebar({
  conceptSlug,
  depthTier,
  questions,
  loading,
  editingId,
  onCreateNew,
  onSelectQuestion,
  onRequestDelete,
}: ExpertQuestionListSidebarProps) {
  return (
    <div className="lg:col-span-4 lg:sticky lg:top-20 bg-surface-bright rounded-xl border border-outline-variant p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-outline-variant/60">
        <div className="flex items-center gap-1.5">
          <FileQuestion className="w-4 h-4 text-primary" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-on-surface">
            Câu hỏi Tầng {depthTier} ({questions.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-accent hover:bg-accent-hover text-on-accent text-[11px] font-bold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Tạo mới</span>
        </button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-16 rounded-xl bg-surface-container-low animate-pulse" />
          ))}
        </div>
      ) : questions.length === 0 ? (
        <div className="p-4 rounded-xl bg-tertiary-container border border-tertiary-fixed/50 text-xs text-on-tertiary-container space-y-1">
          <div className="font-bold">Chưa có câu hỏi nào ở Tầng {depthTier}</div>
          <p className="text-[11px]">
            Hãy soạn ít nhất 1 câu hỏi cho tầng này để hoàn thiện chuỗi đào sâu 5 tầng của khái niệm{' '}
            <code className="font-mono font-bold">{conceptSlug}</code>.
          </p>
        </div>
      ) : (
        <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
          {questions.map((q) => {
            const isSelected = editingId === q.id
            return (
              <div
                key={q.id}
                className={`p-3 rounded-xl border transition-colors duration-150 ${
                  isSelected
                    ? 'bg-primary-container/40 border-primary'
                    : 'bg-background border-outline-variant hover:border-primary/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectQuestion(q)}
                    className="text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-outline mb-1">
                      <span className="px-1.5 py-0.5 rounded bg-surface-bright border border-outline-variant font-bold text-primary">
                        {q.task_type}
                      </span>
                      <span>v{q.version}</span>
                    </div>
                    <p className="text-xs font-semibold text-on-surface line-clamp-2">
                      {q.prompt}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDelete(q.id)}
                    className="p-1.5 rounded-lg text-outline hover:text-error hover:bg-error-container cursor-pointer shrink-0"
                    title="Xóa câu hỏi"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
