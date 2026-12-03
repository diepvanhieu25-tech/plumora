import { useEffect, useState } from 'react'
import { Bot, X } from 'lucide-react'
import { apiExpertCopilotDraftConcept } from '../../api/expertApi'
import type { ExpertCopilotDraftResponse } from '../../types/expert'

interface AiAuthoringCopilotDrawerProps {
  open: boolean
  domainSlug: string
  onClose: () => void
  onApplyDraft: (draft: ExpertCopilotDraftResponse['draft']) => void
}

export function AiAuthoringCopilotDrawer({
  open,
  domainSlug,
  onClose,
  onApplyDraft,
}: AiAuthoringCopilotDrawerProps) {
  const [title, setTitle] = useState('')
  const [tier, setTier] = useState(2)
  const [notes, setNotes] = useState('')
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-inverse-surface/40 backdrop-blur-[1px]"
      onClick={onClose}
      data-testid="expert-copilot-drawer"
    >
      <div
        className="flex h-full w-full max-w-xl flex-col bg-surface-bright shadow-2xl border-l border-outline-variant"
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
              className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-dim disabled:opacity-45 cursor-pointer"
            >
              {loading ? 'Đang tạo bản nháp...' : 'Sinh bản nháp Draft'}
            </button>
          </form>

          {error && (
            <div className="rounded-lg border border-error/35 bg-error-container p-3 text-xs text-error">
              {error}
            </div>
          )}

          {result && (
            <div className="space-y-3 rounded-xl border border-primary/25 bg-primary-container/35 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-on-primary-container">
                  Bản nháp sẵn sàng ({result.draft.concept_slug})
                </span>
                <span className="rounded-full bg-surface-bright px-2 py-0.5 text-on-surface-variant border border-outline-variant">
                  Nguồn: {result.source} ({result.latency_ms}ms)
                </span>
              </div>
              <pre className="max-h-56 overflow-auto rounded-lg border border-outline-variant bg-surface-bright p-3 text-xs whitespace-pre-wrap text-on-surface">
                {result.draft.lesson_markdown}
              </pre>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onApplyDraft(result.draft)
                    onClose()
                  }}
                  className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:bg-primary-dim cursor-pointer"
                >
                  Áp dụng bản nháp vào Studio
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
