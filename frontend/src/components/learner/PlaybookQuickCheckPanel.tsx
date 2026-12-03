import { AlertCircle, BookOpen, CheckCircle2, Clock, ShieldCheck } from 'lucide-react'
import type { DiagramMicroCheck } from '../../types'

export interface QuickCheckErrorFeedback {
  message: string
  correct?: number
  total?: number
  reviewSections?: string[]
}

interface PlaybookQuickCheckPanelProps {
  microChecks: DiagramMicroCheck[]
  selectedAnswers: Record<string, string>
  onSelectAnswer: (questionId: string, optionKey: string) => void
  isPlaybookCompleted: boolean
  explanations?: Record<string, string>
  submitting: boolean
  cooldownSeconds: number
  errorFeedback: QuickCheckErrorFeedback | null
  onSubmit: () => void
}

export function PlaybookQuickCheckPanel({
  microChecks,
  selectedAnswers,
  onSelectAnswer,
  isPlaybookCompleted,
  explanations = {},
  submitting,
  cooldownSeconds,
  errorFeedback,
  onSubmit,
}: PlaybookQuickCheckPanelProps) {
  if (microChecks.length === 0) return null

  const answeredCount = microChecks.filter((mc) => Boolean(selectedAnswers[mc.id])).length
  const allAnswered = answeredCount === microChecks.length

  return (
    <section
      data-testid="playbook-quick-check-panel"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-teal-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Kiểm tra nhanh cuối bài ({microChecks.length} câu · chấm điểm phía máy chủ)
          </span>
          <h3 className="mt-2 text-lg font-bold text-slate-900">
            Xác nhận hiểu đúng bản chất trước khi mở Kiểm tra 5 Tầng
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Chọn phương án đúng nhất cho từng tình huống rồi nhấn nút Xác nhận bên dưới. Đáp án
            chỉ được chấm và giải thích sau khi bạn nộp bài.
          </p>
        </div>
        <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">
          Đã chọn {answeredCount}/{microChecks.length}
        </span>
      </div>

      <div className="mt-5 space-y-5">
        {microChecks.map((mc, idx) => {
          const picked = selectedAnswers[mc.id] ?? ''
          const promptText = mc.prompt ?? mc.question ?? 'Câu hỏi kiểm tra nhanh'
          const explanationText = explanations[mc.id] || mc.explanation

          return (
            <div
              key={mc.id}
              data-testid={`micro-check-${mc.id}`}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">
                  Câu {idx + 1}: {promptText}
                </p>
                {mc.review_section && (
                  <span className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200">
                    Liên quan: {mc.review_section}
                  </span>
                )}
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {Object.entries(mc.options).map(([key, label]) => {
                  const active = picked === key
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={isPlaybookCompleted}
                      onClick={() => onSelectAnswer(mc.id, key)}
                      data-testid={`micro-check-opt-${mc.id}-${key}`}
                      className={`rounded-xl border px-3.5 py-2.5 text-left text-xs leading-relaxed transition ${
                        active
                          ? 'border-teal-700 bg-teal-50 font-semibold text-teal-950 ring-2 ring-teal-500/20'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      } disabled:cursor-default`}
                    >
                      <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-slate-100 font-bold text-slate-800">
                        {key}
                      </span>
                      {label}
                    </button>
                  )
                })}
              </div>

              {isPlaybookCompleted && explanationText && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                  <span>{explanationText}</span>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {errorFeedback && !isPlaybookCompleted && (
        <div
          data-testid="quick-check-error-banner"
          className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
            <div className="space-y-2">
              <p className="font-semibold">
                {errorFeedback.message}
                {typeof errorFeedback.correct === 'number' &&
                typeof errorFeedback.total === 'number'
                  ? ` (${errorFeedback.correct}/${errorFeedback.total} câu đúng)`
                  : ''}
              </p>
              {errorFeedback.reviewSections && errorFeedback.reviewSections.length > 0 && (
                <div>
                  <p className="flex items-center gap-1.5 font-medium text-rose-800">
                    <BookOpen className="h-3.5 w-3.5" />
                    Mục cần đọc kỹ lại trong Playbook trước khi thử lại:
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {errorFeedback.reviewSections.map((sec) => (
                      <span
                        key={sec}
                        className="rounded-md border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-900"
                      >
                        {sec}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {!isPlaybookCompleted && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="text-xs text-slate-500">
            {cooldownSeconds > 0 ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                <Clock className="h-4 w-4" />
                Vui lòng đọc lại phần gợi ý trong {cooldownSeconds}s trước khi nộp lại...
              </span>
            ) : (
              <span>Yêu cầu đạt tối thiểu 80% số câu để hoàn tất Playbook.</span>
            )}
          </div>
          <button
            type="button"
            disabled={!allAnswered || submitting || cooldownSeconds > 0}
            onClick={onSubmit}
            data-testid="complete-playbook-btn"
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {submitting
              ? 'Đang chấm điểm...'
              : cooldownSeconds > 0
                ? `Đọc lại (${cooldownSeconds}s)`
                : 'Nộp kiểm tra nhanh & Hoàn thành Lý thuyết'}
          </button>
        </div>
      )}
    </section>
  )
}
