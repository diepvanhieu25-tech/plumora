import { useState } from 'react'
import { ChevronDown, ChevronUp, Lightbulb } from 'lucide-react'
import { cleanMathText } from '../../utils/learningUiFormatters'

interface PlaybookReflectionCardProps {
  conceptSlug: string
  questions: string[]
  hints?: string[]
  referenceHint?: string | null
}

export function PlaybookReflectionCard({
  conceptSlug,
  questions,
  hints = [],
  referenceHint,
}: PlaybookReflectionCardProps) {
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})

  if (questions.length === 0) return null

  return (
    <div
      id="playbook-sec-5"
      className="mt-6 rounded-2xl bg-surface-container-low border border-outline-variant p-5 space-y-2 scroll-mt-24"
    >
      <div className="space-y-1">
        <h2 className="text-sm font-headline font-semibold text-on-surface">
          5. Tự suy ngẫm &amp; đối chiếu tư duy trước khi luyện tập
        </h2>
        <p className="text-xs text-on-surface-variant">
          Thử tự diễn đạt ngắn gọn cơ chế hoặc lý do trước khi mở gợi ý đối chiếu, sau đó hoàn thành Kiểm tra nhanh bên dưới.
        </p>
      </div>

      <div className="divide-y divide-outline-variant/60">
        {questions.map((q, idx) => {
          const key = `${conceptSlug}:${idx}`
          const isOpen = Boolean(revealed[key])
          const noteVal = notes[key] ?? ''
          return (
            <div
              key={key}
              data-testid="playbook-reflection-card"
              className="py-4 first:pt-2 last:pb-1 space-y-2.5"
            >
              <p className="text-xs sm:text-sm text-on-surface font-medium leading-relaxed">
                <span className="font-mono font-semibold text-outline mr-1.5 tabular-nums">
                  Q{idx + 1}.
                </span>
                {cleanMathText(q)}
              </p>

              <textarea
                rows={2}
                value={noteVal}
                onChange={(e) => setNotes((prev) => ({ ...prev, [key]: e.target.value }))}
                placeholder="Ghi chú nhanh ý hiểu của bạn (tùy chọn, giúp ghi nhớ sâu hơn)..."
                aria-label={`Ghi chú suy ngẫm cho câu ${idx + 1}`}
                className="w-full rounded-xl border border-outline-variant bg-surface-bright px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:border-brand"
              />

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setRevealed((prev) => ({ ...prev, [key]: !prev[key] }))}
                  aria-expanded={isOpen}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border border-outline-variant bg-surface-bright text-on-surface-variant hover:border-brand hover:text-on-surface cursor-pointer transition-colors"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-tertiary" aria-hidden="true" />
                  <span>{isOpen ? 'Ẩn gợi ý đối chiếu' : 'Xem gợi ý đối chiếu'}</span>
                  {isOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>

              {isOpen && (
                <div className="rounded-lg bg-surface-container-low border border-outline-variant px-3 py-2.5 text-xs text-on-surface-variant leading-relaxed">
                  {hints[idx] || hints[0] || referenceHint ? (
                    <p>{cleanMathText(hints[idx] || hints[0] || referenceHint || '')}</p>
                  ) : (
                    <p>
                      Hãy đối chiếu câu trả lời của bạn với <strong>Cơ chế cốt lõi</strong> và{' '}
                      <strong>Bẫy sản xuất phổ biến</strong> ở các mục trên: câu trả lời tốt cần nêu rõ cơ chế gốc, điều kiện kích hoạt lỗi và cách xử lý an toàn.
                    </p>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
