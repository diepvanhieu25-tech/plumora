import { ArrowDown, ArrowUp, CheckSquare, Plus, Trash2 } from 'lucide-react'
import type { DiagramMicroCheck } from '../../types/learnerV2'

interface PlaybookMicroChecksEditorProps {
  microChecks: DiagramMicroCheck[]
  onChangeMicroChecks: (next: DiagramMicroCheck[]) => void
}

const OPTION_KEYS = ['A', 'B', 'C', 'D'] as const

function normalizeCheck(raw: DiagramMicroCheck, index: number): DiagramMicroCheck {
  const { question: legacyQuestion, ...rest } = raw
  const promptText = raw.prompt?.trim() ? raw.prompt : (legacyQuestion ?? '')
  return {
    ...rest,
    id: raw.id || `mc-${index + 1}`,
    prompt: promptText,
    options: {
      A: raw.options?.A ?? '',
      B: raw.options?.B ?? '',
      C: raw.options?.C ?? '',
      D: raw.options?.D ?? '',
    },
    correct_key: raw.correct_key ?? 'A',
    explanation: raw.explanation ?? '',
    review_section: raw.review_section ?? '',
  }
}

export function PlaybookMicroChecksEditor({
  microChecks,
  onChangeMicroChecks,
}: PlaybookMicroChecksEditorProps) {
  const normalized = microChecks.map((mc, idx) => normalizeCheck(mc, idx))

  const updateAt = (index: number, patch: Partial<DiagramMicroCheck>) => {
    const next = normalized.map((item, i) => (i === index ? { ...item, ...patch } : item))
    onChangeMicroChecks(next)
  }

  const updateOption = (index: number, key: (typeof OPTION_KEYS)[number], val: string) => {
    const target = normalized[index]
    if (!target) return
    updateAt(index, { options: { ...target.options, [key]: val } })
  }

  const addCheck = () => {
    const idx = normalized.length + 1
    onChangeMicroChecks([
      ...normalized,
      {
        id: `mc-${Date.now()}-${idx}`,
        prompt: '',
        options: { A: '', B: '', C: '', D: '' },
        correct_key: 'A',
        explanation: '',
      },
    ])
  }

  const removeAt = (index: number) => {
    onChangeMicroChecks(normalized.filter((_, i) => i !== index))
  }

  const moveAt = (index: number, dir: -1 | 1) => {
    const swapIdx = index + dir
    if (swapIdx < 0 || swapIdx >= normalized.length) return
    const copy = [...normalized]
    const tmp = copy[index]
    copy[index] = copy[swapIdx]
    copy[swapIdx] = tmp
    onChangeMicroChecks(copy)
  }

  return (
    <div
      className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-low p-3.5"
      data-testid="playbook-micro-checks-editor"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <CheckSquare className="h-4 w-4 text-primary" aria-hidden="true" />
          <div>
            <h4 className="text-xs font-bold text-on-surface">
              Câu hỏi kiểm nhanh cuối Playbook ({normalized.length} câu)
            </h4>
            <p className="text-[11px] text-outline">
              Gắn trực tiếp vào bài giảng (khuyến nghị &ge; 2 câu để khóa cổng Mở khóa Tầng Sâu).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={addCheck}
          data-testid="add-micro-check-btn"
          className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-surface-bright px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary-container/40 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Thêm câu kiểm nhanh</span>
        </button>
      </div>

      {normalized.length === 0 ? (
        <p className="rounded-lg border border-dashed border-outline-variant bg-surface-bright px-3 py-2 text-[11px] text-outline">
          Chưa có câu hỏi kiểm nhanh. Bấm &ldquo;Thêm câu kiểm nhanh&rdquo; để soạn thảo.
        </p>
      ) : (
        <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
          {normalized.map((mc, idx) => (
            <div
              key={mc.id}
              data-testid={`micro-check-card-${idx}`}
              className="rounded-lg border border-outline-variant bg-surface-bright p-3 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold text-primary">
                  Câu #{idx + 1}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveAt(idx, -1)}
                    aria-label={`Đưa câu ${idx + 1} lên`}
                    className="rounded p-1 text-outline hover:bg-surface-container-low disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === normalized.length - 1}
                    onClick={() => moveAt(idx, 1)}
                    aria-label={`Đưa câu ${idx + 1} xuống`}
                    className="rounded p-1 text-outline hover:bg-surface-container-low disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeAt(idx)}
                    aria-label={`Xóa câu kiểm nhanh ${idx + 1}`}
                    className="rounded p-1 text-error hover:bg-error-container cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <textarea
                rows={2}
                aria-label={`Nội dung câu kiểm nhanh ${idx + 1}`}
                value={mc.prompt ?? ''}
                onChange={(e) => updateAt(idx, { prompt: e.target.value })}
                placeholder="Nhập câu hỏi kiểm nhanh..."
                className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-1.5 text-xs text-on-surface leading-relaxed focus:bg-surface-bright focus:border-primary focus:outline-none resize-y"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {OPTION_KEYS.map((key) => (
                  <label key={key} className="flex items-start gap-1.5 text-[11px]">
                    <span className="font-mono font-bold text-primary w-4 pt-1 shrink-0">{key}.</span>
                    <textarea
                      rows={2}
                      aria-label={`Đáp án ${key} câu ${idx + 1}`}
                      value={mc.options[key] ?? ''}
                      onChange={(e) => updateOption(idx, key, e.target.value)}
                      placeholder={`Phương án ${key}`}
                      className="flex-1 min-w-0 rounded-lg border border-outline-variant bg-background px-2 py-1 text-[11px] leading-relaxed focus:bg-surface-bright focus:border-primary focus:outline-none resize-y"
                    />
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                <label className="text-[11px] font-medium text-on-surface-variant">
                  Đáp án đúng
                  <select
                    aria-label={`Đáp án đúng câu ${idx + 1}`}
                    value={mc.correct_key ?? 'A'}
                    onChange={(e) => updateAt(idx, { correct_key: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-2 py-1.5 text-[11px] font-bold"
                  >
                    {OPTION_KEYS.map((k) => (
                      <option key={k} value={k}>
                        Phương án {k}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="sm:col-span-2 text-[11px] font-medium text-on-surface-variant">
                  Giải thích ngắn (khi học viên trả lời)
                  <textarea
                    rows={2}
                    aria-label={`Giải thích câu ${idx + 1}`}
                    value={mc.explanation ?? ''}
                    onChange={(e) => updateAt(idx, { explanation: e.target.value })}
                    placeholder="Lý do phương án đúng..."
                    className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-2.5 py-1.5 text-[11px] leading-relaxed focus:bg-surface-bright focus:border-primary focus:outline-none resize-y"
                  />
                </label>
              </div>
              <label className="block text-[11px] font-medium text-on-surface-variant">
                Mục ôn tập liên quan (review_section)
                <input
                  type="text"
                  aria-label={`Mục ôn tập câu ${idx + 1}`}
                  value={mc.review_section ?? ''}
                  onChange={(e) => updateAt(idx, { review_section: e.target.value })}
                  placeholder="vd: 2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc"
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-2.5 py-1 text-[11px] text-on-surface focus:bg-surface-bright focus:border-primary focus:outline-none"
                />
              </label>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
