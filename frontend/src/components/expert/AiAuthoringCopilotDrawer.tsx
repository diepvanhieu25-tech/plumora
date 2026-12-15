import { useEffect, useState } from 'react'
import { Bot, CheckCircle2, Plus, RefreshCw, X } from 'lucide-react'
import { apiExpertCopilotDraftConcept } from '../../api/expertApi'
import type { ExpertCopilotDraftResponse } from '../../types/expert'

export type CopilotApplyMode = 'create_node' | 'overwrite_selected'

export interface CopilotApplyOptions {
  includeQuestionsAndLab?: boolean
}

interface AiAuthoringCopilotDrawerProps {
  open: boolean
  domainSlug: string
  selectedConceptSlug?: string | null
  onClose: () => void
  onApplyDraft: (
    draft: ExpertCopilotDraftResponse['draft'],
    mode: CopilotApplyMode,
    options?: CopilotApplyOptions,
  ) => void
}

export function AiAuthoringCopilotDrawer({
  open,
  domainSlug,
  selectedConceptSlug,
  onClose,
  onApplyDraft,
}: AiAuthoringCopilotDrawerProps) {
  const [title, setTitle] = useState('')
  const [tier, setTier] = useState(2)
  const [notes, setNotes] = useState('')
  const [includeQuestionsAndLab, setIncludeQuestionsAndLab] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ExpertCopilotDraftResponse | null>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setLoading(true)
    setError(null)
    try {
      const res = await apiExpertCopilotDraftConcept({
        domain_slug: domainSlug,
        sdlc_cluster: domainSlug,
        title: title.trim(),
        tier,
        notes: notes.trim() || undefined,
      })
      setResult(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi gọi AI Copilot')
    } finally {
      setLoading(false)
    }
  }

  const diagramNodesCount = Array.isArray(result?.draft.diagram_dsl_json?.nodes)
    ? result.draft.diagram_dsl_json.nodes.length
    : 0
  const labTitle =
    typeof result?.draft.engineering_lab?.title === 'string'
      ? result.draft.engineering_lab.title
      : null
  const microChecksCount = Array.isArray(result?.draft.diagram_dsl_json?.micro_checks)
    ? result.draft.diagram_dsl_json.micro_checks.length
    : 0
  const tierCoverageLabel = Array.isArray(result?.draft.questions)
    ? [1, 2, 3, 4, 5]
        .filter((t) =>
          result.draft.questions.some((q) => Number((q as Record<string, unknown>).depth_tier) === t),
        )
        .map((t) => `T${t}`)
        .join('/')
    : ''

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-inverse-surface/40 backdrop-blur-[1px]"
      onClick={onClose}
      data-testid="expert-copilot-drawer"
    >
      <div
        className="flex h-full w-full max-w-xl flex-col bg-surface-bright shadow-2xl border-l border-outline-variant bo-drawer-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-outline-variant px-5 py-4">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-primary" />
            <div>
              <h3 className="text-base font-semibold text-on-surface">
                AI Authoring Copilot (Human-in-the-Loop)
              </h3>
              <p className="text-xs text-outline">
                Sinh bản nháp Draft (Playbook + Diagram DSL + Câu hỏi) để chuyên gia kiểm duyệt.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng Copilot"
            className="rounded-lg p-1.5 text-outline hover:bg-surface-container-low cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <form onSubmit={handleGenerate} className="space-y-3">
            <label className="block text-xs font-medium text-on-surface-variant">
              Tên chủ đề SE mới cần soạn nháp
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="vd: Idempotency Keys & Distributed Locks"
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-sm text-on-surface"
                required
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-on-surface-variant">
                Tầng độ khó (Tier 1–4)
                <select
                  value={tier}
                  onChange={(e) => setTier(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-sm text-on-surface"
                >
                  <option value={1}>Tier 1 — Nền tảng</option>
                  <option value={2}>Tier 2 — Ứng dụng</option>
                  <option value={3}>Tier 3 — Kiến trúc</option>
                  <option value={4}>Tier 4 — Hệ thống quy mô lớn</option>
                </select>
              </label>
              <label className="block text-xs font-medium text-on-surface-variant">
                Cụm SDLC
                <input
                  type="text"
                  value={domainSlug}
                  disabled
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-outline"
                />
              </label>
            </div>
            <label className="block text-xs font-medium text-on-surface-variant">
              Ghi chú định hướng chuyên môn (tùy chọn)
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="vd: Nhấn mạnh sự cố timeout, retry storm và trade-off consistency"
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-xs text-on-surface"
              />
            </label>
            <button
              type="submit"
              disabled={loading || !title.trim()}
              data-testid="copilot-generate-btn"
              className="w-full rounded-xl bg-primary hover:bg-primary-dim text-on-primary transition-colors px-4 py-2 text-sm font-bold disabled:opacity-45 cursor-pointer"
            >
              {loading ? 'Đang tạo bản nháp...' : 'Sinh bản nháp Draft'}
            </button>
          </form>

          {error && (
            <div className="rounded-lg border border-error/35 bg-error-container p-3 text-xs font-semibold text-error">
              {error}
            </div>
          )}

          {result && (
            <div className="space-y-3 rounded-xl border border-primary/25 bg-primary-container/35 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-on-primary-container">
                  Bản nháp sẵn sàng ({result.draft.concept_slug})
                </span>
                <span className="rounded-full bg-surface-bright px-2 py-0.5 text-on-surface-variant border border-outline-variant font-mono text-[11px]">
                  {result.source} · {result.latency_ms}ms
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-md bg-surface-bright border border-outline-variant px-2 py-0.5 font-medium text-on-surface">
                  <CheckCircle2 className="h-3 w-3 text-secondary" />
                  Playbook: {result.draft.lesson_markdown.length} ký tự
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-surface-bright border border-outline-variant px-2 py-0.5 font-medium text-on-surface">
                  Sơ đồ DSL: {diagramNodesCount} nodes · {microChecksCount} micro-checks
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-surface-bright border border-outline-variant px-2 py-0.5 font-medium text-on-surface">
                  Câu hỏi gợi ý: {result.draft.questions.length} câu {tierCoverageLabel ? `(${tierCoverageLabel})` : ''}
                </span>
                {labTitle && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-surface-bright border border-outline-variant px-2 py-0.5 font-medium text-on-surface truncate max-w-xs">
                    Lab gợi ý: {labTitle}
                  </span>
                )}
              </div>

              <pre className="max-h-56 overflow-auto rounded-lg border border-outline-variant bg-surface-bright p-3 text-xs whitespace-pre-wrap text-on-surface">
                {result.draft.lesson_markdown}
              </pre>

              <div className="rounded-lg border border-ai-sunlit-border/50 bg-ai-sunlit-bg px-3 py-2 text-[11px] font-medium text-ai-sunlit-text">
                Bản nháp tạo từ AI Copilot luôn ở trạng thái <strong>Nháp (Ẩn khỏi web Learn)</strong> cho đến khi bạn kiểm duyệt đủ 5 trụ cột và bấm <strong>Kiểm duyệt &amp; Đưa lên Learn</strong>.
              </div>

              <label className="flex items-start gap-2 rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-xs text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeQuestionsAndLab}
                  onChange={(e) => setIncludeQuestionsAndLab(e.target.checked)}
                  className="mt-0.5 accent-primary"
                />
                <span>
                  Tạo kèm sẵn <strong>{result.draft.questions.length} câu hỏi (Tầng 1–5 + Rubric)</strong> &amp; <strong>Engineering Lab nháp</strong> lên server (vẫn giữ trạng thái Nháp ẩn với Learn)
                </span>
              </label>

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                {selectedConceptSlug && (
                  <button
                    type="button"
                    data-testid="copilot-apply-overwrite-btn"
                    onClick={() => {
                      onApplyDraft(result.draft, 'overwrite_selected', { includeQuestionsAndLab })
                      onClose()
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-bright px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-low cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Ghi đè nội dung vào &ldquo;{selectedConceptSlug}&rdquo;</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="copilot-apply-create-btn"
                  onClick={() => {
                    onApplyDraft(result.draft, 'create_node', { includeQuestionsAndLab })
                    onClose()
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tạo khái niệm Nháp từ bản nháp</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
