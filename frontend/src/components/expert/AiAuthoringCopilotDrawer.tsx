import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Bot, CheckCircle2, Loader2, Lock, Plus, RefreshCw, X } from 'lucide-react'
import { apiExpertCopilotDraftConcept } from '../../api'
import type { ExpertCopilotDraftResponse } from '../../types/expert'
import { SafetyConfirmModal } from '../ui/SafetyConfirmModal'
import {
  type CopilotApplyOptions,
  CopilotStagingPreviewTabs,
} from './CopilotStagingPreviewTabs'

export type CopilotApplyMode = 'create_node' | 'overwrite_selected'
export type { CopilotApplyOptions }

export interface CopilotApplyActionResult {
  ok: boolean
  message: string
  warnings: string[]
}

const CLUSTER_OPTIONS = ['backend', 'frontend', 'devops', 'data_engineering', 'testing_qa'] as const

interface AiAuthoringCopilotDrawerProps {
  open: boolean
  domainSlug: string
  selectedNode?: { slug: string; title: string; lifecycle_status?: string } | null
  selectedConceptSlug?: string | null
  onClose: () => void
  onApplyDraft: (
    draft: ExpertCopilotDraftResponse['draft'],
    mode: CopilotApplyMode,
    options: CopilotApplyOptions,
  ) => Promise<CopilotApplyActionResult>
}

export function AiAuthoringCopilotDrawer({
  open,
  domainSlug,
  selectedNode,
  selectedConceptSlug,
  onClose,
  onApplyDraft,
}: AiAuthoringCopilotDrawerProps) {
  const [title, setTitle] = useState('')
  const [conceptSlugInput, setConceptSlugInput] = useState('')
  const [tier, setTier] = useState(2)
  const [sdlcCluster, setSdlcCluster] = useState(domainSlug || 'backend')
  const [labType, setLabType] = useState<'code_fix' | 'pr_review' | 'incident_triage'>('code_fix')
  const [language, setLanguage] = useState<'python' | 'javascript' | 'sql'>('python')
  const [notes, setNotes] = useState('')
  const [pillars, setPillars] = useState<CopilotApplyOptions>({
    applyPlaybook: true,
    applyDiagram: true,
    applyQuestions: true,
    applyLab: true,
  })
  const [loading, setLoading] = useState(false)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [applyFeedback, setApplyFeedback] = useState<CopilotApplyActionResult | null>(null)
  const [result, setResult] = useState<ExpertCopilotDraftResponse | null>(null)
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false)

  const targetSlug = selectedNode?.slug ?? selectedConceptSlug ?? null
  const isTargetPublished = selectedNode?.lifecycle_status === 'published'

  useEffect(() => {
    setResult(null)
    setError(null)
    setApplyFeedback(null)
    setSdlcCluster(domainSlug || 'backend')
  }, [domainSlug])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading && !applying && !confirmOverwriteOpen) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, loading, applying, confirmOverwriteOpen, onClose])

  if (!open) return null

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setLoading(true)
    setError(null)
    setApplyFeedback(null)
    try {
      const res = await apiExpertCopilotDraftConcept({
        domain_slug: domainSlug,
        sdlc_cluster: sdlcCluster.trim() || domainSlug,
        concept_slug: conceptSlugInput.trim() || undefined,
        title: title.trim(),
        tier,
        lab_type: labType,
        language: labType === 'code_fix' ? language : 'python',
        notes: notes.trim() || undefined,
      })
      setResult(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi gọi AI Copilot')
    } finally {
      setLoading(false)
    }
  }

  const executeApply = async (mode: CopilotApplyMode) => {
    if (!result) return
    setApplying(true)
    setApplyFeedback(null)
    try {
      const outcome = await onApplyDraft(result.draft, mode, pillars)
      setConfirmOverwriteOpen(false)
      if (outcome.ok && outcome.warnings.length === 0) {
        onClose()
        return
      }
      setApplyFeedback(outcome)
    } catch (err) {
      setConfirmOverwriteOpen(false)
      setApplyFeedback({
        ok: false,
        message: err instanceof Error ? err.message : 'Không thể áp dụng bản nháp Copilot',
        warnings: [],
      })
    } finally {
      setApplying(false)
    }
  }

  const hasAnyPillar =
    pillars.applyPlaybook || pillars.applyDiagram || pillars.applyQuestions || pillars.applyLab

  const drawerContent = (
    <div
      data-portal="backoffice"
      className="fixed inset-0 z-[70] flex items-center justify-end bg-inverse-surface/40 backdrop-blur-[1px]"
      onClick={() => {
        if (!loading && !applying && !confirmOverwriteOpen) onClose()
      }}
      data-testid="expert-copilot-drawer"
    >
        <div
          className="flex h-full w-full max-w-3xl flex-col bg-surface-bright shadow-2xl border-l border-outline-variant bo-drawer-enter"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-outline-variant px-5 py-4">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-primary" aria-hidden="true" />
              <div>
                <h3 className="text-base font-semibold text-on-surface">
                  AI Authoring Copilot · Không gian Kiểm duyệt Bản nháp
                </h3>
                <p className="text-xs text-outline">
                  Xem trước Playbook, Sơ đồ SVG, 5 Câu hỏi Rubric &amp; Lab trước khi lưu vào Bản nháp.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng Copilot"
              className="rounded-lg p-1.5 text-outline hover:bg-surface-container-low cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            <form onSubmit={handleGenerate} className="space-y-3 rounded-xl border border-outline-variant bg-background p-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block text-xs font-medium text-on-surface-variant sm:col-span-2">
                  Tên chủ đề SE mới cần soạn nháp
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="vd: Idempotency Keys & Distributed Locks"
                    className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs text-on-surface"
                    required
                  />
                </label>
                <label className="block text-xs font-medium text-on-surface-variant">
                  Mã slug gợi ý (tùy chọn)
                  <input
                    type="text"
                    value={conceptSlugInput}
                    onChange={(e) => setConceptSlugInput(e.target.value)}
                    placeholder="vd: idempotency-keys"
                    className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 font-mono text-xs text-on-surface"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="block text-xs font-medium text-on-surface-variant">
                  Tầng DAG (1–4)
                  <select
                    value={tier}
                    onChange={(e) => setTier(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1.5 text-xs text-on-surface"
                  >
                    <option value={1}>Tier 1 — Nền tảng</option>
                    <option value={2}>Tier 2 — Ứng dụng</option>
                    <option value={3}>Tier 3 — Kiến trúc</option>
                    <option value={4}>Tier 4 — Quy mô lớn</option>
                  </select>
                </label>
                <label className="block text-xs font-medium text-on-surface-variant">
                  Cụm SDLC
                  <select
                    aria-label="Cụm SDLC Copilot"
                    value={sdlcCluster}
                    onChange={(e) => setSdlcCluster(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1.5 text-xs text-on-surface"
                  >
                    {CLUSTER_OPTIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-medium text-on-surface-variant">
                  Dạng Engineering Lab
                  <select
                    aria-label="Loại Lab Copilot"
                    value={labType}
                    onChange={(e) => setLabType(e.target.value as 'code_fix' | 'pr_review' | 'incident_triage')}
                    className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1.5 text-xs text-on-surface"
                  >
                    <option value="code_fix">Code Sandbox (Fix)</option>
                    <option value="pr_review">PR Review Lab</option>
                    <option value="incident_triage">Incident Triage</option>
                  </select>
                </label>
                <label className="block text-xs font-medium text-on-surface-variant">
                  Ngôn ngữ Lab
                  <select
                    aria-label="Ngôn ngữ Lab Copilot"
                    disabled={labType !== 'code_fix'}
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as 'python' | 'javascript' | 'sql')}
                    className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1.5 text-xs font-mono text-on-surface disabled:opacity-50"
                  >
                    <option value="python">python</option>
                    <option value="javascript">javascript</option>
                    <option value="sql">sql</option>
                  </select>
                </label>
              </div>

              <label className="block text-xs font-medium text-on-surface-variant">
                Ghi chú định hướng chuyên môn (tối đa 1000 ký tự)
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="vd: Nhấn mạnh sự cố timeout, retry storm và trade-off consistency"
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs text-on-surface"
                />
              </label>

              <button
                type="submit"
                disabled={loading || applying || !title.trim()}
                data-testid="copilot-generate-btn"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary hover:bg-primary-dim text-on-primary transition-colors px-4 py-2 text-xs font-bold disabled:opacity-45 cursor-pointer"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{loading ? 'Đang sinh bản nháp kiểm duyệt...' : 'Sinh bản nháp Draft'}</span>
              </button>
            </form>

            {error && (
              <div className="rounded-lg border border-error/35 bg-error-container p-3 text-xs font-semibold text-error">
                {error}
              </div>
            )}

            {applyFeedback && (
              <div
                role="alert"
                data-testid="copilot-apply-feedback"
                className={`rounded-lg border p-3 text-xs space-y-1 ${
                  applyFeedback.ok
                    ? 'border-ai-sunlit-border/50 bg-ai-sunlit-bg text-ai-sunlit-text'
                    : 'border-error/35 bg-error-container text-error'
                }`}
              >
                <div className="font-semibold">{applyFeedback.message}</div>
                {applyFeedback.warnings.length > 0 && (
                  <ul className="list-disc pl-4 text-[11px]">
                    {applyFeedback.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {result && (
              <div className="space-y-3 rounded-xl border border-primary/25 bg-primary-container/25 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-on-primary-container flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>Bản nháp sẵn sàng ({result.draft.concept_slug})</span>
                  </span>
                  <span className="rounded-full bg-surface-bright px-2.5 py-0.5 text-on-surface-variant border border-outline-variant font-mono text-[11px]">
                    {result.source} · {result.model_name || 'fallback'} · {result.latency_ms}ms
                  </span>
                </div>

                {result.source !== 'llm' && (
                  <div
                    data-testid="copilot-fallback-banner"
                    className="flex items-start gap-2 rounded-lg border border-ai-sunlit-border/50 bg-ai-sunlit-bg px-3 py-2 text-[11px] text-ai-sunlit-text"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Đang dùng bản khung dự phòng (Fallback){result.fallback_reason ? `: ${result.fallback_reason}` : '.'} Vui lòng rà soát trước khi lưu.
                    </span>
                  </div>
                )}

                <CopilotStagingPreviewTabs
                  draft={result.draft}
                  pillars={pillars}
                  onChangePillars={setPillars}
                />

                {targetSlug && isTargetPublished && (
                  <div
                    data-testid="copilot-published-overwrite-block"
                    className="flex items-start gap-2 rounded-lg border border-error/35 bg-error-container px-3 py-2 text-[11px] font-medium text-error"
                  >
                    <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Chủ đề <strong>{targetSlug}</strong> đang mở công khai trên Learn (Published). Hệ thống chặn ghi đè trực tiếp từ Copilot — hãy chuyển về Nháp trước hoặc tạo khái niệm Nháp mới.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  {targetSlug && (
                    <button
                      type="button"
                      disabled={applying || isTargetPublished || !hasAnyPillar}
                      data-testid="copilot-apply-overwrite-btn"
                      onClick={() => setConfirmOverwriteOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-bright px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-low disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ghi đè vào bản Nháp &ldquo;{targetSlug}&rdquo;</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={applying || !hasAnyPillar}
                    data-testid="copilot-apply-create-btn"
                    onClick={() => void executeApply('create_node')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary px-4 py-2 text-xs font-bold disabled:opacity-45 cursor-pointer"
                  >
                    {applying ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span>{applying ? 'Đang áp dụng...' : 'Tạo khái niệm Nháp từ bản nháp'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
  )

  return (
    <>
      {typeof document !== 'undefined' ? createPortal(drawerContent, document.body) : drawerContent}

      <SafetyConfirmModal
        isOpen={confirmOverwriteOpen}
        variant="warning"
        title={`Ghi đè nội dung nháp vào '${targetSlug ?? ''}'?`}
        description="Các trụ cột bạn đã chọn sẽ cập nhật bản nháp hiện có của chủ đề (câu hỏi theo từng tầng sẽ được cập nhật thay vì nhân bản trùng)."
        confirmLabel="Xác nhận ghi đè bản Nháp"
        isSubmitting={applying}
        onCancel={() => setConfirmOverwriteOpen(false)}
        onConfirm={() => void executeApply('overwrite_selected')}
      />
    </>
  )
}
