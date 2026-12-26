import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Bot, CheckCircle2, Loader2, Lock, Plus, RefreshCw, Sparkles, X } from 'lucide-react'
import { apiExpertCopilotDraftConcept } from '../../api'
import type { CopilotPillarId, ExpertCopilotDraftResponse } from '../../types/expert'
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

const PILLAR_KEYS: Record<CopilotPillarId, keyof ExpertCopilotDraftResponse['draft']> = {
  playbook: 'lesson_markdown',
  diagram: 'diagram_dsl_json',
  questions: 'questions',
  lab: 'engineering_lab',
}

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
  const [regeneratingPillar, setRegeneratingPillar] = useState<CopilotPillarId | null>(null)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [applyFeedback, setApplyFeedback] = useState<CopilotApplyActionResult | null>(null)
  const [result, setResult] = useState<ExpertCopilotDraftResponse | null>(null)
  const [editableDraft, setEditableDraft] = useState<ExpertCopilotDraftResponse['draft'] | null>(null)
  const [draftVersion, setDraftVersion] = useState(0)
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false)
  const lastPrefilledSlugRef = useRef<string | null>(null)

  const targetSlug = selectedNode?.slug ?? selectedConceptSlug ?? null
  const isTargetPublished = selectedNode?.lifecycle_status === 'published'
  const isBusy = loading || applying || Boolean(regeneratingPillar)

  useEffect(() => {
    setResult(null)
    setEditableDraft(null)
    setRegeneratingPillar(null)
    setError(null)
    setApplyFeedback(null)
    setSdlcCluster(domainSlug || 'backend')
  }, [domainSlug])

  useEffect(() => {
    if (!open) return
    setApplyFeedback(null)
    const nextDraftSlug =
      selectedNode && selectedNode.lifecycle_status !== 'published' ? selectedNode.slug : null
    if (lastPrefilledSlugRef.current !== nextDraftSlug) {
      lastPrefilledSlugRef.current = nextDraftSlug
      setTitle(nextDraftSlug && selectedNode ? selectedNode.title : '')
      setConceptSlugInput(nextDraftSlug ?? '')
      setResult(null)
      setEditableDraft(null)
      setError(null)
      setDraftVersion((v) => v + 1)
    }
  }, [open, selectedNode])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy && !confirmOverwriteOpen) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, isBusy, confirmOverwriteOpen, onClose])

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
      setEditableDraft(res.draft)
      setDraftVersion((v) => v + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi gọi AI Copilot')
    } finally {
      setLoading(false)
    }
  }

  const handleRegeneratePillar = async (pillar: CopilotPillarId, instruction?: string) => {
    if (!editableDraft || !result) return
    setRegeneratingPillar(pillar)
    setError(null)
    try {
      const res = await apiExpertCopilotDraftConcept({
        domain_slug: domainSlug,
        sdlc_cluster: sdlcCluster.trim() || domainSlug,
        concept_slug: editableDraft.concept_slug,
        title: editableDraft.title || title.trim(),
        tier,
        lab_type: labType,
        language: labType === 'code_fix' ? language : 'python',
        notes: notes.trim() || undefined,
        regenerate_pillar: pillar,
        existing_draft: editableDraft,
        pillar_instruction: instruction,
      })
      const targetKey = PILLAR_KEYS[pillar]
      setEditableDraft((prev) =>
        prev ? { ...prev, [targetKey]: res.draft[targetKey], lifecycle_status: 'draft' } : res.draft,
      )
      setResult((prev) => ({
        ...res,
        lab_validation_error:
          pillar === 'lab'
            ? (res.lab_validation_error ?? null)
            : (res.lab_validation_error ?? prev?.lab_validation_error ?? null),
      }))
      setDraftVersion((v) => v + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể sinh lại trụ cột đã chọn')
    } finally {
      setRegeneratingPillar(null)
    }
  }

  const executeApply = async (mode: CopilotApplyMode) => {
    if (!editableDraft) return
    setApplying(true)
    setApplyFeedback(null)
    try {
      const outcome = await onApplyDraft(editableDraft, mode, pillars)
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

  const modalContent = (
    <div
      data-portal="backoffice"
      className="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-5 bg-inverse-surface/50 backdrop-blur-[2px]"
      onClick={() => {
        if (!isBusy && !confirmOverwriteOpen) onClose()
      }}
      data-testid="expert-copilot-drawer"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="AI Authoring Copilot Staging Workspace"
        className="w-full max-w-[1360px] h-[min(92dvh,880px)] rounded-2xl bg-surface-bright shadow-2xl border border-outline-variant flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-outline-variant px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-primary-container/60 text-primary flex items-center justify-center shrink-0">
              <Bot className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-semibold text-on-surface truncate">
                AI Authoring Copilot · Staging Workspace 2 Cột
              </h3>
              <p className="text-xs text-outline truncate">
                Sinh bản nháp, chỉnh sửa trực tiếp 4 trụ cột, sinh lại từng phần &amp; Dry-Run trước khi lưu Nháp 1-Click.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Đóng Copilot"
            className="rounded-lg p-1.5 text-outline hover:bg-surface-container-low cursor-pointer disabled:opacity-40"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* 2-Column Staging Body */}
        <div
          data-testid="copilot-two-col-workspace"
          className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12"
        >
          {/* Left Column: Config Form + Status/Guards */}
          <div className="lg:col-span-4 lg:overflow-y-auto border-b lg:border-b-0 lg:border-r border-outline-variant p-4 sm:p-5 space-y-4 bg-background/60">
            <form onSubmit={handleGenerate} className="space-y-3">
              <label className="block text-xs font-semibold text-on-surface-variant">
                Tên chủ đề SE mới cần soạn nháp
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="vd: Idempotency Keys & Distributed Locks"
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-xs font-normal text-on-surface"
                  required
                />
              </label>

              <label className="block text-xs font-semibold text-on-surface-variant">
                Mã slug gợi ý (tùy chọn)
                <input
                  type="text"
                  value={conceptSlugInput}
                  onChange={(e) => setConceptSlugInput(e.target.value)}
                  placeholder="vd: idempotency-keys"
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 font-mono text-xs font-normal text-on-surface"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block text-xs font-semibold text-on-surface-variant">
                  Tầng DAG (1–4)
                  <select
                    value={tier}
                    onChange={(e) => setTier(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-2 text-xs font-normal text-on-surface"
                  >
                    <option value={1}>Tier 1 — Nền tảng</option>
                    <option value={2}>Tier 2 — Ứng dụng</option>
                    <option value={3}>Tier 3 — Kiến trúc</option>
                    <option value={4}>Tier 4 — Quy mô lớn</option>
                  </select>
                </label>
                <label className="block text-xs font-semibold text-on-surface-variant">
                  Cụm SDLC
                  <select
                    aria-label="Cụm SDLC Copilot"
                    value={sdlcCluster}
                    onChange={(e) => setSdlcCluster(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-2 text-xs font-normal text-on-surface"
                  >
                    {CLUSTER_OPTIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-on-surface-variant">
                  Dạng Engineering Lab
                  <select
                    aria-label="Loại Lab Copilot"
                    value={labType}
                    onChange={(e) =>
                      setLabType(e.target.value as 'code_fix' | 'pr_review' | 'incident_triage')
                    }
                    className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-2 text-xs font-normal text-on-surface"
                  >
                    <option value="code_fix">Code Sandbox (Fix)</option>
                    <option value="pr_review">PR Review Lab</option>
                    <option value="incident_triage">Incident Triage</option>
                  </select>
                </label>
                <label className="block text-xs font-semibold text-on-surface-variant">
                  Ngôn ngữ Lab
                  <select
                    aria-label="Ngôn ngữ Lab Copilot"
                    disabled={labType !== 'code_fix'}
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as 'python' | 'javascript' | 'sql')}
                    className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-2 text-xs font-mono font-normal text-on-surface disabled:opacity-50"
                  >
                    <option value="python">python</option>
                    <option value="javascript">javascript</option>
                    <option value="sql">sql</option>
                  </select>
                </label>
              </div>

              <label className="block text-xs font-semibold text-on-surface-variant">
                Ghi chú định hướng chuyên môn (tối đa 1000 ký tự)
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="vd: Nhấn mạnh sự cố timeout, retry storm và trade-off consistency"
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-xs font-normal text-on-surface"
                />
              </label>

              <button
                type="submit"
                disabled={isBusy || !title.trim()}
                data-testid="copilot-generate-btn"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary hover:bg-primary-dim text-on-primary transition-colors px-4 py-2.5 text-xs font-bold disabled:opacity-45 cursor-pointer"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{loading ? 'Đang sinh bản nháp 4 trụ cột...' : 'Sinh trọn bộ bản nháp Draft'}</span>
              </button>
            </form>

            {error && (
              <div className="rounded-xl border border-error/35 bg-error-container p-3 text-xs font-semibold text-error">
                {error}
              </div>
            )}

            {applyFeedback && (
              <div
                role="alert"
                data-testid="copilot-apply-feedback"
                className={`rounded-xl border p-3 text-xs space-y-1 ${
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

            {result && editableDraft && (
              <div className="space-y-2.5 rounded-xl border border-primary/25 bg-primary-container/20 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-on-primary-container flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span className="font-mono">{editableDraft.concept_slug}</span>
                  </span>
                  <span className="rounded-full bg-surface-bright px-2 py-0.5 text-on-surface-variant border border-outline-variant font-mono text-[10px]">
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

                {result.lab_validation_error && (
                  <div
                    data-testid="copilot-lab-validation-warning"
                    className="flex items-start gap-2 rounded-lg border border-error/35 bg-error-container px-3 py-2 text-[11px] text-error"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      <strong>Lab chưa đạt kiểm thử Sandbox:</strong> {result.lab_validation_error}. Hãy sửa ở tab <strong>Lab</strong> hoặc bấm <strong>Sinh lại trụ cột này</strong> trên tab Lab (hoặc bỏ tick Engineering Lab) trước khi lưu.
                    </span>
                  </div>
                )}

                {targetSlug && isTargetPublished && (
                  <div
                    data-testid="copilot-published-overwrite-block"
                    className="flex items-start gap-2 rounded-lg border border-error/35 bg-error-container px-3 py-2 text-[11px] font-medium text-error"
                  >
                    <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Chủ đề <strong>{targetSlug}</strong> đang mở công khai trên Learn (Published). Hệ thống chặn ghi đè trực tiếp — hãy chuyển về Nháp trước hoặc tạo chủ đề Nháp mới.
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Interactive 4-Pillar Staging Editor & Dry-Run */}
          <div className="lg:col-span-8 lg:overflow-y-auto p-4 sm:p-5">
            {editableDraft ? (
              <CopilotStagingPreviewTabs
                draft={editableDraft}
                draftVersionKey={draftVersion}
                pillars={pillars}
                onChangePillars={setPillars}
                onUpdateDraft={(updater) =>
                  setEditableDraft((prev) => (prev ? updater(prev) : prev))
                }
                regeneratingPillar={regeneratingPillar}
                onRegeneratePillar={(pillar, inst) => void handleRegeneratePillar(pillar, inst)}
              />
            ) : (
              <div className="h-full min-h-[280px] rounded-2xl border border-dashed border-outline-variant bg-surface-container-low/40 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <Sparkles className="h-8 w-8 text-primary" aria-hidden="true" />
                <h4 className="text-sm font-semibold text-on-surface">
                  Không gian kiểm duyệt 4 trụ cột sẵn sàng
                </h4>
                <p className="max-w-md text-xs text-outline leading-relaxed">
                  Điền tên chủ đề ở cột trái và bấm <strong>Sinh trọn bộ bản nháp Draft</strong>. Bạn có thể chỉnh sửa trực tiếp Playbook, Sơ đồ SVG, 5 câu hỏi Rubric, Engineering Lab và chạy Dry-Run ngay tại đây trước khi lưu 1-Click.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Pinned Footer */}
        <div className="border-t border-outline-variant px-5 py-3 bg-surface-bright flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-outline flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
            <span>Luôn lưu dưới trạng thái Bản nháp (Draft) — không tự động xuất bản lên Learn.</span>
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {targetSlug && editableDraft && (
              <button
                type="button"
                disabled={isBusy || isTargetPublished || !hasAnyPillar}
                data-testid="copilot-apply-overwrite-btn"
                onClick={() => setConfirmOverwriteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-bright px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-low disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ghi đè bản Nháp &ldquo;{targetSlug}&rdquo;</span>
              </button>
            )}
            <button
              type="button"
              disabled={!editableDraft || isBusy || !hasAnyPillar}
              data-testid="copilot-apply-create-btn"
              onClick={() => void executeApply('create_node')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary px-4 py-2 text-xs font-bold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {applying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{applying ? 'Đang lưu...' : 'Lưu chủ đề Nháp hoàn chỉnh (1-Click)'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <>
      {typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent}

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
