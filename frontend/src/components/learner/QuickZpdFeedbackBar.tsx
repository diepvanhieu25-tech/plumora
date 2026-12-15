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
  { value: 'just_right', label: 'Vừa sức (ZPD)', hint: 'Phù hợp vùng phát triển gần nhất' },
  { value: 'too_hard', label: 'Quá khó', hint: 'Cần thêm ví dụ & gợi ý nền' },
]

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
          ? 'rounded-lg border border-outline-variant/60 bg-surface-container-low/55 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5'
          : 'rounded-xl border border-outline-variant/50 bg-surface-bright p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3'
      } transition-colors ${className}`}
    >
      <div className="flex items-start gap-2 text-xs text-on-surface-variant">
        <Gauge className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <span className="font-semibold text-on-surface block">
            Độ khó bài vừa rồi với bạn thế nào?
          </span>
          {!compact && (
            <span className="text-[11px] text-on-surface-variant">
              Khảo sát tùy chọn (1 click) phục vụ thống kê nghiên cứu thử nghiệm
            </span>
          )}
        </div>
      </div>

      {saved ? (
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">
          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
          <span>Đã ghi nhận phản hồi!</span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              disabled={saving}
              onClick={() => void handleSelect(opt.value)}
              title={opt.hint}
              data-testid={`zpd-btn-${opt.value}`}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                selected === opt.value
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container-low text-on-surface border-outline-variant/60 hover:border-primary/50 hover:bg-primary-container/30'
              }`}
            >
              {opt.value === 'just_right' ? (
                <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : opt.value === 'too_hard' ? (
                <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />
              ) : null}
              <span>{opt.label}</span>
            </button>
          ))}
          {allowSkip && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSkip}
              data-testid="zpd-skip-btn"
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container cursor-pointer disabled:opacity-50"
            >
              Bỏ qua
            </button>
          )}
        </div>
      )}

      {err && <p className="text-[11px] text-error font-medium">{err}</p>}
    </div>
  )
}
