import { useEffect, useState } from 'react'
import { CheckCircle2, Gauge, ThumbsDown, ThumbsUp } from 'lucide-react'
import { ApiDomainError, apiSubmitZpdFeedback } from '../../api'

export type ZpdFeedbackChoice = 'too_easy' | 'just_right' | 'too_hard' | 'skipped'

interface QuickZpdFeedbackBarProps {
  attemptId: string
  className?: string
  allowSkip?: boolean
  compact?: boolean
  onResolved?: (choice: ZpdFeedbackChoice) => void
}

const OPTIONS: Array<{
  value: 'too_easy' | 'just_right' | 'too_hard'
  label: string
  hint: string
}> = [
  { value: 'too_easy', label: 'Quá dễ', hint: 'Cần nâng độ khó nhanh hơn' },
  { value: 'just_right', label: 'Vừa sức', hint: 'Phù hợp với mức độ hiện tại của bạn' },
  { value: 'too_hard', label: 'Quá khó', hint: 'Cần thêm ví dụ & gợi ý nền' },
]

const ADAPTIVE_FEEDBACK: Record<'too_easy' | 'just_right' | 'too_hard', string> = {
  too_easy: 'Đã ghi nhận! Plumora sẽ ưu tiên tăng tốc sang tình huống thử thách hơn ở bước tiếp theo.',
  just_right: 'Tuyệt vời! Plumora sẽ giữ nguyên nhịp độ và mức thử thách tối ưu này cho bạn.',
  too_hard: 'Đã ghi nhận! Plumora sẽ bổ sung ví dụ nền và chia nhỏ gợi ý hơn ở bài kế tiếp.',
}

export function QuickZpdFeedbackBar({
  attemptId,
  className = '',
  allowSkip = false,
  compact = false,
  onResolved,
}: QuickZpdFeedbackBarProps) {
  const [selected, setSelected] = useState<'too_easy' | 'just_right' | 'too_hard' | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [skipped, setSkipped] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    setSelected(null)
    setSaving(false)
    setSaved(false)
    setSkipped(false)
    setErr(null)
  }, [attemptId])

  async function handleSelect(val: 'too_easy' | 'just_right' | 'too_hard') {
    if (saving || saved || skipped) return
    setSelected(val)
    setSaving(true)
    setErr(null)
    try {
      await apiSubmitZpdFeedback(attemptId, val)
      setSaved(true)
      onResolved?.(val)
    } catch (e) {
      const isNotFound =
        (e instanceof ApiDomainError && e.status === 404) ||
        (e instanceof Error && e.message.toLowerCase().includes('not found'))
      setErr(
        isNotFound
          ? 'Phiên làm bài đã thay đổi hoặc hết hạn — hãy tải lại trang để tiếp tục.'
          : e instanceof Error
            ? e.message
            : 'Không thể lưu phản hồi',
      )
      setSelected(null)
    } finally {
      setSaving(false)
    }
  }

  function handleSkip() {
    if (saving || saved || skipped) return
    setSkipped(true)
    setErr(null)
    onResolved?.('skipped')
  }

  if (skipped) return null

  return (
    <div
      data-testid="quick-zpd-feedback-bar"
      className={`${
        compact
          ? 'rounded-2xl border border-outline-variant/80 bg-surface-bright px-4 py-3.5 flex flex-col gap-3'
          : 'pl-bento-card p-4 flex flex-col gap-3'
      } transition-colors ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1 text-xs text-on-surface-variant">
          <Gauge className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <span className="font-semibold text-on-surface block leading-snug">
              Độ khó bài vừa rồi với bạn thế nào?
            </span>
            <span className="text-[11px] text-on-surface-variant block leading-relaxed mt-0.5">
              {compact
                ? 'Giúp điều chỉnh độ khó bài tiếp theo phù hợp hơn với bạn'
                : 'Giúp Plumora tinh chỉnh nhịp độ và độ sâu gợi ý ở các bài tiếp theo cho vừa sức bạn'}
            </span>
          </div>
        </div>

        {allowSkip && !saved && (
          <button
            type="button"
            disabled={saving}
            onClick={handleSkip}
            data-testid="zpd-skip-btn"
            className="shrink-0 whitespace-nowrap px-2.5 py-1 rounded-lg text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
          >
            Bỏ qua
          </button>
        )}
      </div>

      {saved ? (
        <div
          data-testid="zpd-adaptive-response"
          className="flex items-start gap-2 rounded-xl bg-primary-container/45 px-3.5 py-2.5 text-xs font-medium text-on-primary-container leading-relaxed"
        >
          <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
          <span>{ADAPTIVE_FEEDBACK[selected ?? 'just_right']}</span>
        </div>
      ) : (
        <div data-testid="zpd-options-grid" className="grid grid-cols-3 gap-2">
          {OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              disabled={saving}
              onClick={() => void handleSelect(opt.value)}
              title={opt.hint}
              data-testid={`zpd-btn-${opt.value}`}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 ${
                selected === opt.value
                  ? 'bg-brand text-on-brand border-brand'
                  : 'bg-surface-container-low text-on-surface border-outline-variant/70 hover:border-brand/50 hover:bg-chart-tint-1'
              }`}
            >
              {opt.value === 'just_right' ? (
                <ThumbsUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : opt.value === 'too_hard' ? (
                <ThumbsDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : null}
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      )}

      {err && <p className="text-[11px] text-error font-medium leading-snug">{err}</p>}
    </div>
  )
}
