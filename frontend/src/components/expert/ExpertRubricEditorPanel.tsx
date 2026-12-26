import { useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react'
import { apiExpertRubricDryRun } from '../../api'
import type { ExpertRubricDryRunResponse, ExpertTaskType } from '../../types/expert'
import { RubricDryRunPanel } from './RubricDryRunPanel'

export interface RubricRow {
  name: string
  weight: number
  keywords: string
  socratic_hint: string
}

export interface ExpertRubricEditorPanelProps {
  conceptSlug: string
  depthTier: number
  editingId: string | null
  taskType: ExpertTaskType
  prompt: string
  onPromptChange: (val: string) => void
  mcqOptions: { A: string; B: string; C: string; D: string }
  onMcqOptionsChange: Dispatch<SetStateAction<{ A: string; B: string; C: string; D: string }>>
  correctOptionKey: 'A' | 'B' | 'C' | 'D'
  onCorrectOptionKeyChange: (val: 'A' | 'B' | 'C' | 'D') => void
  criteria: RubricRow[]
  onCriteriaChange: Dispatch<SetStateAction<RubricRow[]>>
  refExp: string
  onRefExpChange: (val: string) => void
  totalWeight: number
  isWeightValid: boolean
  isMcqValid: boolean
  hasAllKeywords: boolean
  submitting: boolean
  statusMsg: string | null
  errorMsg: string | null
  onError: (msg: string | null) => void
  onResetToNew: () => void
  onSave: () => void
  buildRubricPayload: () => {
    criteria: Array<{
      name: string
      weight: number
      required_keywords: string[]
      socratic_hint: string | null
    }>
    reference_explanation: string
  }
  dryRunResetKey: string
}

export function ExpertRubricEditorPanel({
  conceptSlug,
  depthTier,
  editingId,
  taskType,
  prompt,
  onPromptChange,
  mcqOptions,
  onMcqOptionsChange,
  correctOptionKey,
  onCorrectOptionKeyChange,
  criteria,
  onCriteriaChange,
  refExp,
  onRefExpChange,
  totalWeight,
  isWeightValid,
  isMcqValid,
  hasAllKeywords,
  submitting,
  statusMsg,
  errorMsg,
  onError,
  onResetToNew,
  onSave,
  buildRubricPayload,
  dryRunResetKey,
}: ExpertRubricEditorPanelProps) {
  const [sampleAnswer, setSampleAnswer] = useState('')
  const [dryRunning, setDryRunning] = useState(false)
  const [dryRunResult, setDryRunResult] = useState<ExpertRubricDryRunResponse | null>(null)
  const [copiedRef, setCopiedRef] = useState(false)

  const disabledSaveReason = !prompt.trim()
    ? 'Cần nhập nội dung câu hỏi (tối thiểu 5 ký tự).'
    : taskType === 'mcq' && !isMcqValid
      ? 'Cần điền đủ cả 4 phương án A, B, C, D.'
      : taskType !== 'mcq' && !isWeightValid
        ? `Tổng trọng số Rubric hiện là ${totalWeight} (cần đúng = 1.0).`
        : taskType !== 'mcq' && !hasAllKeywords
          ? 'Mỗi tiêu chí Rubric cần có tên và ít nhất 1 từ khóa bắt buộc.'
          : taskType !== 'mcq' && !refExp.trim()
            ? 'Cần nhập Đáp án mẫu chuẩn (Reference Answer).'
            : null

  const copyRefTimerRef = useRef<number | null>(null)

  useEffect(() => () => {
    if (copyRefTimerRef.current !== null) window.clearTimeout(copyRefTimerRef.current)
  }, [])

  useEffect(() => {
    setDryRunResult(null)
    setCopiedRef(false)
  }, [dryRunResetKey])

  function handleCopyReference() {
    const text = refExp.trim()
    if (!text) return
    void navigator.clipboard?.writeText(text).catch(() => {})
    setCopiedRef(true)
    if (copyRefTimerRef.current !== null) window.clearTimeout(copyRefTimerRef.current)
    copyRefTimerRef.current = window.setTimeout(() => {
      copyRefTimerRef.current = null
      setCopiedRef(false)
    }, 1800)
  }

  async function handleDryRunRubric() {
    if (taskType === 'mcq' || !sampleAnswer.trim() || !isWeightValid || !hasAllKeywords) return
    setDryRunning(true)
    onError(null)
    try {
      const res = await apiExpertRubricDryRun({
        prompt: prompt.trim() || 'Câu hỏi đánh giá tự luận',
        sample_answer: sampleAnswer.trim(),
        rubric: buildRubricPayload(),
      })
      setDryRunResult(res)
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Lỗi chạy thử bộ chấm Rubric')
    } finally {
      setDryRunning(false)
    }
  }

  return (
    <div className="lg:col-span-8 space-y-5">
      <div className="bg-surface-bright rounded-xl border border-outline-variant p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-outline-variant/60">
          <div className="flex items-center flex-wrap gap-2">
            <h2 className="text-sm font-semibold text-on-surface">
              {editingId ? 'Chỉnh sửa câu hỏi hiện có' : 'Soạn câu hỏi mới'} ·{' '}
              <code className="font-mono text-primary">{conceptSlug}</code> (Tầng {depthTier})
            </h2>
            <span
              data-testid="question-editor-mode-badge"
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                editingId
                  ? 'bg-secondary-container text-secondary'
                  : 'bg-primary-container text-primary'
              }`}
            >
              {editingId ? 'Đang sửa' : 'Chế độ tạo mới'}
            </span>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={onResetToNew}
              className="text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              Chuyển sang tạo câu mới
            </button>
          )}
        </div>

        {/* Prompt Input */}
        <div>
          <label
            htmlFor="scr16-prompt-textarea"
            className="block text-xs font-bold text-on-surface mb-1.5"
          >
            Nội dung câu hỏi / Tình huống kỹ thuật
          </label>
          <textarea
            id="scr16-prompt-textarea"
            rows={4}
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            placeholder="Nhập câu hỏi, tình huống sự cố, đoạn code cần review hoặc yêu cầu giải thích..."
            className="w-full rounded-xl border border-outline-variant bg-background p-3 text-xs text-on-surface focus:bg-surface-bright focus:border-primary focus:outline-none leading-relaxed"
          />
        </div>

        {taskType === 'mcq' ? (
          <div className="p-4 rounded-xl bg-background border border-outline-variant space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>4 Phương án Trắc nghiệm (A, B, C, D)</span>
              </span>
              <div className="flex items-center gap-2">
                <label htmlFor="mcq-correct-key" className="text-outline">
                  Đáp án đúng:
                </label>
                <select
                  id="mcq-correct-key"
                  value={correctOptionKey}
                  onChange={(e) =>
                    onCorrectOptionKeyChange(e.target.value as 'A' | 'B' | 'C' | 'D')
                  }
                  className="rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1 text-xs font-mono font-bold text-primary"
                >
                  {(['A', 'B', 'C', 'D'] as const).map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {(['A', 'B', 'C', 'D'] as const).map((k) => (
                <div
                  key={k}
                  className={`flex items-start gap-2 p-2.5 rounded-xl border bg-surface-bright ${
                    correctOptionKey === k ? 'border-primary' : 'border-outline-variant'
                  }`}
                >
                  <span
                    className={`w-6 h-6 mt-0.5 rounded-md flex items-center justify-center text-xs font-bold shrink-0 ${
                      correctOptionKey === k
                        ? 'bg-primary text-on-primary'
                        : 'bg-background text-on-surface'
                    }`}
                  >
                    {k}
                  </span>
                  <textarea
                    rows={2}
                    value={mcqOptions[k]}
                    onChange={(e) =>
                      onMcqOptionsChange((prev) => ({ ...prev, [k]: e.target.value }))
                    }
                    placeholder={`Nội dung phương án ${k}`}
                    className="flex-1 min-w-0 text-xs bg-transparent leading-relaxed focus:outline-none resize-y"
                  />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Reference Explanation placed ABOVE Rubric table to prevent copying Rubric hints by mistake */}
            <div className="p-3.5 rounded-xl bg-primary-container/40 border border-primary/30 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="scr16-ref-exp"
                  className="block text-xs font-bold text-on-primary-container"
                >
                  Đáp án mẫu chuẩn (Reference Answer — dùng để chấm đối chiếu)
                </label>
                {refExp.trim() && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="copy-ref-answer-btn"
                      onClick={handleCopyReference}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary text-on-primary text-[11px] font-bold hover:bg-primary-dim cursor-pointer"
                    >
                      {copiedRef ? (
                        <Check className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      )}
                      <span>{copiedRef ? 'Đã sao chép!' : 'Sao chép Đáp án mẫu'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="copy-ref-to-dry-run-btn"
                      onClick={() => setSampleAnswer(refExp.trim())}
                      className="px-2.5 py-1 rounded-lg bg-surface-bright border border-primary/30 text-[11px] font-bold text-primary hover:bg-primary-container cursor-pointer"
                    >
                      Dán vào ô Chạy thử Bộ chấm
                    </button>
                  </div>
                )}
              </div>
              <p className="text-[11px] text-on-surface-variant">
                Dùng nội dung ô này khi cần kiểm thử đáp án chuẩn (không sao chép bảng tiêu chí/gợi ý bên dưới vì AI sẽ đánh dấu keyword stuffing).
              </p>
              <textarea
                id="scr16-ref-exp"
                rows={4}
                value={refExp}
                onChange={(e) => onRefExpChange(e.target.value)}
                placeholder="Nhập lời giải thích kỹ thuật hoàn chỉnh dùng làm đáp án mẫu chuẩn..."
                className="w-full rounded-xl border border-primary/35 bg-surface-bright p-2.5 text-xs leading-relaxed focus:border-primary focus:outline-none resize-y"
              />
            </div>

            {/* Structured Rubric Criteria */}
            <div className="p-4 rounded-xl bg-background border border-outline-variant space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                <span>Bảng Tiêu chí Rubric (Tổng trọng số = 1.0)</span>
                <div className="flex items-center gap-3">
                  <span
                    className={`font-mono ${isWeightValid ? 'text-primary' : 'text-error'}`}
                  >
                    Tổng: {totalWeight}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (criteria.length === 0) return
                      const base = Math.floor(100 / criteria.length) / 100
                      const rem = Math.round((1.0 - base * criteria.length) * 100) / 100
                      onCriteriaChange((prev) =>
                        prev.map((c, idx) => ({
                          ...c,
                          weight: idx === 0 ? Number((base + rem).toFixed(2)) : base,
                        })),
                      )
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary-container border border-primary/30 text-on-primary-container text-[11px] font-bold cursor-pointer"
                  >
                    <span>Tự cân bằng = 1.0</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCriteriaChange((prev) => [
                        ...prev,
                        { name: `Tiêu chí ${prev.length + 1}`, weight: 0, keywords: '', socratic_hint: '' },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-bright border border-outline-variant text-primary cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Thêm tiêu chí</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {criteria.map((row, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-surface-bright border border-outline-variant space-y-2.5 text-xs"
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="flex-1 min-w-0 space-y-1">
                        <span className="block text-[11px] font-semibold text-outline">
                          Tiêu chí #{idx + 1}
                        </span>
                        <textarea
                          rows={2}
                          value={row.name}
                          onChange={(e) =>
                            onCriteriaChange((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)),
                            )
                          }
                          placeholder="Tên tiêu chí đánh giá"
                          className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-1.5 text-xs leading-relaxed focus:bg-surface-bright focus:border-primary focus:outline-none resize-y"
                        />
                      </div>
                      <div className="w-24 shrink-0 space-y-1">
                        <span className="block text-[11px] font-semibold text-outline">
                          Trọng số
                        </span>
                        <input
                          type="number"
                          step="0.05"
                          min="0"
                          max="1"
                          value={row.weight}
                          onChange={(e) =>
                            onCriteriaChange((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, weight: Number(e.target.value) } : r,
                              ),
                            )
                          }
                          aria-label={`Trọng số tiêu chí ${idx + 1}`}
                          className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-1.5 font-mono text-xs"
                        />
                      </div>
                      <div className="pt-5 shrink-0">
                        <button
                          type="button"
                          disabled={criteria.length <= 1}
                          onClick={() =>
                            onCriteriaChange((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1.5 rounded-lg text-error hover:bg-error-container disabled:opacity-30 cursor-pointer"
                          title="Xóa tiêu chí"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <span className="block text-[11px] font-semibold text-outline">
                        Từ khóa bắt buộc
                      </span>
                      <textarea
                        rows={2}
                        value={row.keywords}
                        onChange={(e) =>
                          onCriteriaChange((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, keywords: e.target.value } : r,
                            ),
                          )
                        }
                        placeholder="Từ khóa bắt buộc (phân tách bằng dấu phẩy, vd: index, b-tree, scan)"
                        className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-1.5 font-mono text-[11px] leading-relaxed focus:bg-surface-bright focus:border-primary focus:outline-none resize-y"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-[11px] font-semibold text-outline">
                        Gợi ý Socratic (tùy chọn)
                      </span>
                      <textarea
                        rows={2}
                        value={row.socratic_hint}
                        onChange={(e) =>
                          onCriteriaChange((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, socratic_hint: e.target.value } : r,
                            ),
                          )
                        }
                        placeholder="Gợi ý Socratic khi học viên thiếu tiêu chí này (tùy chọn)"
                        className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-1.5 text-[11px] leading-relaxed focus:bg-surface-bright focus:border-primary focus:outline-none resize-y"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <RubricDryRunPanel
              depthTier={depthTier}
              sampleAnswer={sampleAnswer}
              onSampleAnswerChange={setSampleAnswer}
              dryRunning={dryRunning}
              canRun={Boolean(sampleAnswer.trim() && isWeightValid && hasAllKeywords)}
              dryRunResult={dryRunResult}
              onRun={() => void handleDryRunRubric()}
              onClearResult={() => setDryRunResult(null)}
            />
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-error-container border border-error/30 text-xs font-bold text-error flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusMsg && (
          <div className="p-3 rounded-xl bg-primary-container border border-primary/25 text-xs font-bold text-on-primary-container flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Save Footer */}
        <div className="pt-3 border-t border-outline-variant flex flex-wrap items-center justify-between gap-3">
          <span className={`text-xs ${disabledSaveReason ? 'text-ai-sunlit-text font-medium' : 'text-outline'}`}>
            {disabledSaveReason ?? 'Cấu trúc câu hỏi hợp lệ để lưu lên máy chủ.'}
          </span>
          <button
            type="button"
            disabled={submitting || Boolean(disabledSaveReason)}
            onClick={onSave}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dim disabled:opacity-45 text-on-primary text-xs font-bold cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>
              {submitting
                ? 'Đang lưu...'
                : editingId
                  ? 'Cập nhật Câu hỏi & Rubric'
                  : 'Lưu Câu hỏi & Rubric'}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
