import { useEffect, useState } from 'react'
import { Sparkles, X } from 'lucide-react'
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
      className="fixed inset-0 z-50 flex items-center justify-end bg-stone-900/40 backdrop-blur-[1px]"
      onClick={onClose}
      data-testid="expert-copilot-drawer"
    >
      <div
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-emerald-700" />
            <div>
              <h3 className="text-base font-semibold text-stone-900">
                AI Authoring Copilot (Human-in-the-Loop)
              </h3>
              <p className="text-xs text-stone-500">
                Sinh bản nháp Draft (Playbook + Diagram DSL + Câu hỏi) để Chuyên gia kiểm duyệt.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng Copilot"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <form onSubmit={handleGenerate} className="space-y-3">
            <label className="block text-xs font-medium text-stone-700">
              Tên chủ đề SE mới cần soạn nháp
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="vd: Idempotency Keys & Distributed Locks"
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900"
                required
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-stone-700">
                Tầng độ khó (Tier 1–4)
                <select
                  value={tier}
                  onChange={(e) => setTier(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value={1}>Tier 1 — Nền tảng</option>
                  <option value={2}>Tier 2 — Ứng dụng</option>
                  <option value={3}>Tier 3 — Kiến trúc</option>
                  <option value={4}>Tier 4 — Hệ thống quy mô lớn</option>
                </select>
              </label>
              <label className="block text-xs font-medium text-stone-700">
                Cụm SDLC
                <input
                  type="text"
                  value={domainSlug}
                  disabled
                  className="mt-1 w-full rounded-lg border border-stone-200 bg-stone-100 px-3 py-2 text-sm text-stone-600"
                />
              </label>
            </div>
            <label className="block text-xs font-medium text-stone-700">
              Ghi chú định hướng chuyên môn (tùy chọn)
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="vd: Nhấn mạnh sự cố timeout, retry storm và trade-off consistency"
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-xs text-stone-900"
              />
            </label>
            <button
              type="submit"
              disabled={loading || !title.trim()}
              className="w-full rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:bg-stone-300"
            >
              {loading ? 'Đang tạo bản nháp...' : 'Sinh bản nháp Draft'}
            </button>
          </form>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              {error}
            </div>
          )}

          {result && (
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-emerald-900">
                  Bản nháp sẵn sàng ({result.draft.concept_slug})
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-stone-600 ring-1 ring-stone-200">
                  Nguồn: {result.source} ({result.latency_ms}ms)
                </span>
              </div>
              <pre className="max-h-56 overflow-auto rounded-lg border border-stone-200 bg-white p-3 text-xs whitespace-pre-wrap text-stone-800">
                {result.draft.lesson_markdown}
              </pre>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onApplyDraft(result.draft)
                    onClose()
                  }}
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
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
