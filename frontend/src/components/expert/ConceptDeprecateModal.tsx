import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Archive, Link2, Loader2, Trash2, X } from 'lucide-react'
import { apiExpertDeprecateConcept, apiExpertGetDeleteImpact } from '../../api/expertApi'
import type {
  ExpertConceptDeleteImpactResponse,
  ExpertConceptDeprecateResponse,
} from '../../types/expert'

export interface ConceptCandidateNode {
  slug: string
  title: string
  tier: number
  lifecycle_status?: string
  prerequisites: string[]
}

interface ConceptDeprecateModalProps {
  isOpen: boolean
  domainSlug: string
  conceptSlug: string | null
  isPersistedOnServer: boolean
  allNodes: ConceptCandidateNode[]
  onClose: () => void
  onDeleteDraftConfirm: (slug: string) => void
  onDeprecated: (res: ExpertConceptDeprecateResponse) => void
}

export function ConceptDeprecateModal({
  isOpen,
  domainSlug,
  conceptSlug,
  isPersistedOnServer,
  allNodes,
  onClose,
  onDeleteDraftConfirm,
  onDeprecated,
}: ConceptDeprecateModalProps) {
  const [loadingImpact, setLoadingImpact] = useState(false)
  const [impact, setImpact] = useState<ExpertConceptDeleteImpactResponse | null>(null)
  const [impactError, setImpactError] = useState<string | null>(null)
  const [rewireEdges, setRewireEdges] = useState<Record<string, string[]>>({})
  const [reason, setReason] = useState('Ngưng dùng chủ đề cũ và nối lại cạnh tiên quyết kế thừa')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const targetNode = allNodes.find((n) => n.slug === conceptSlug) ?? null
  const isPublished = targetNode?.lifecycle_status === 'published'
  const allNodesRef = useRef(allNodes)
  allNodesRef.current = allNodes
  const targetNodeRef = useRef(targetNode)
  targetNodeRef.current = targetNode

  useEffect(() => {
    if (!isOpen || !conceptSlug) return
    const currentNodes = allNodesRef.current
    const currentTarget = targetNodeRef.current
    setImpact(null)
    setImpactError(null)
    setSubmitError(null)
    setReason('Ngưng dùng chủ đề cũ và nối lại cạnh tiên quyết kế thừa')

    const draftChildren = currentNodes
      .filter((n) => n.prerequisites.includes(conceptSlug))
      .map((n) => n.slug)
    const fallbackRewire: Record<string, string[]> = {}
    const parentPrereqs = currentTarget?.prerequisites.filter((p) => p !== conceptSlug) ?? []
    for (const childSlug of draftChildren) {
      fallbackRewire[childSlug] = [...parentPrereqs]
    }
    setRewireEdges(fallbackRewire)

    if (!isPersistedOnServer) {
      setImpact({
        domain_slug: domainSlug,
        concept_slug: conceptSlug,
        title: currentTarget?.title ?? conceptSlug,
        lifecycle_status: 'draft',
        dependent_child_slugs: draftChildren,
        referencing_blueprint_slugs: [],
        active_learner_count: 0,
        requires_deprecate_rewire: false,
      })
      return
    }

    let cancelled = false
    setLoadingImpact(true)
    void apiExpertGetDeleteImpact(domainSlug, conceptSlug)
      .then((res) => {
        if (cancelled) return
        setImpact(res)
        const nextRewire: Record<string, string[]> = {}
        for (const childSlug of res.dependent_child_slugs) {
          nextRewire[childSlug] = [...parentPrereqs]
        }
        setRewireEdges(nextRewire)
      })
      .catch((err) => {
        if (!cancelled) {
          setImpactError(
            err instanceof Error ? err.message : 'Không thể tải báo cáo tác động xóa chủ đề',
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingImpact(false)
      })
    return () => {
      cancelled = true
    }
  }, [isOpen, conceptSlug, domainSlug, isPersistedOnServer])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, submitting, onClose])

  if (!isOpen || !conceptSlug) return null

  const mustDeprecate = Boolean(impact?.requires_deprecate_rewire || isPublished)
  const children = impact?.dependent_child_slugs ?? []
  const candidateParents = allNodes.filter((n) => n.slug !== conceptSlug)

  const toggleRewireParent = (childSlug: string, parentSlug: string) => {
    setRewireEdges((prev) => {
      const current = prev[childSlug] ?? []
      const next = current.includes(parentSlug)
        ? current.filter((p) => p !== parentSlug)
        : [...current, parentSlug]
      return { ...prev, [childSlug]: next }
    })
  }

  const handleDeprecateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reason.trim() || reason.trim().length < 5) {
      setSubmitError('Vui lòng nhập lý do ngưng dùng tối thiểu 5 ký tự để ghi Audit Log.')
      return
    }
    setSubmitting(true)
    setSubmitError(null)
    try {
      const res = await apiExpertDeprecateConcept(domainSlug, conceptSlug, {
        rewire_edges: rewireEdges,
        reason: reason.trim(),
      })
      onDeprecated(res)
      onClose()
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Lỗi khi ngưng dùng khái niệm')
    } finally {
      setSubmitting(false)
    }
  }

  const modalContent = (
    <div
      data-portal="backoffice"
      className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deprecate-modal-title"
      data-testid="concept-deprecate-modal"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-outline-variant bg-surface-bright shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant px-5 py-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className={`h-5 w-5 shrink-0 mt-0.5 ${mustDeprecate ? 'text-tertiary' : 'text-error'}`}
            />
            <div>
              <h3 id="deprecate-modal-title" className="text-sm font-bold text-on-surface">
                {mustDeprecate
                  ? `Ngưng dùng (Deprecate) & Nối lại cạnh: ${conceptSlug}`
                  : `Xác nhận xóa bản nháp khái niệm: ${conceptSlug}`}
              </h3>
              <p className="text-xs text-on-surface-variant mt-0.5">
                {mustDeprecate
                  ? 'Chủ đề đã xuất bản không cho phép xóa thẳng để bảo toàn lịch sử học viên & DAG.'
                  : 'Chủ đề đang ở trạng thái Nháp (Draft). Sau khi xóa vẫn có thể Hoàn tác (Undo) trước khi lưu.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại xóa chủ đề"
            className="rounded-lg p-1 text-outline hover:bg-surface-container-low cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
          {loadingImpact && (
            <div className="flex items-center gap-2 text-on-surface-variant py-4 justify-center">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>Đang phân tích đồ thị tiên quyết &amp; tác động học viên...</span>
            </div>
          )}

          {impactError && (
            <div className="rounded-lg border border-error/35 bg-error-container p-3 text-error font-semibold">
              {impactError}
            </div>
          )}

          {impact && (
            <div className="grid grid-cols-3 gap-2.5 rounded-lg border border-outline-variant bg-surface-container-low p-3">
              <div>
                <p className="text-[11px] text-outline">Nút con phụ thuộc</p>
                <p className="text-sm font-bold font-mono text-on-surface">
                  {impact.dependent_child_slugs.length}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-outline">Goal Blueprints trỏ tới</p>
                <p className="text-sm font-bold font-mono text-on-surface">
                  {impact.referencing_blueprint_slugs.length}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-outline">Học viên có tiến độ</p>
                <p className="text-sm font-bold font-mono text-on-surface">
                  {impact.active_learner_count}
                </p>
              </div>
            </div>
          )}

          {impact && mustDeprecate ? (
            <form onSubmit={handleDeprecateSubmit} className="space-y-3">
              {children.length > 0 && (
                <div className="space-y-2 rounded-lg border border-outline-variant bg-background p-3">
                  <div className="flex items-center gap-1.5 font-semibold text-on-surface">
                    <Link2 className="h-3.5 w-3.5 text-primary" />
                    <span>Nối lại cạnh tiên quyết cho {children.length} chủ đề con:</span>
                  </div>
                  {children.map((childSlug) => {
                    const selectedParents = rewireEdges[childSlug] ?? []
                    return (
                      <div
                        key={childSlug}
                        className="rounded-md border border-outline-variant/70 bg-surface-bright p-2.5 space-y-1.5"
                      >
                        <p className="font-mono font-semibold text-on-surface">
                          Con: {childSlug}{' '}
                          <span className="font-sans font-normal text-outline">
                            ({selectedParents.length} tiên quyết thay thế)
                          </span>
                        </p>
                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                          {candidateParents
                            .filter((p) => p.slug !== childSlug)
                            .map((parent) => {
                              const picked = selectedParents.includes(parent.slug)
                              return (
                                <button
                                  key={parent.slug}
                                  type="button"
                                  onClick={() => toggleRewireParent(childSlug, parent.slug)}
                                  className={`px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer transition-colors ${
                                    picked
                                      ? 'bg-primary text-on-primary font-semibold'
                                      : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
                                  }`}
                                >
                                  T{parent.tier}·{parent.slug}
                                </button>
                              )
                            })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              <label className="block space-y-1">
                <span className="font-semibold text-on-surface">
                  Lý do ngưng dùng (bắt buộc ghi Audit Log)
                </span>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-xs text-on-surface"
                  required
                />
              </label>

              {submitError && (
                <div className="rounded-lg border border-error/35 bg-error-container p-2.5 text-error font-semibold">
                  {submitError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="rounded-lg border border-outline-variant px-3.5 py-2 font-semibold text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting || loadingImpact}
                  data-testid="confirm-deprecate-concept-btn"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-tertiary px-4 py-2 font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  <Archive className="h-3.5 w-3.5" />
                  <span>{submitting ? 'Đang xử lý...' : 'Ngưng dùng & Nối lại cạnh'}</span>
                </button>
              </div>
            </form>
          ) : (
            impact && (
              <div className="space-y-3">
                {children.length > 0 && (
                  <p className="rounded-lg bg-ai-sunlit-bg border border-ai-sunlit-border/40 px-3 py-2 text-ai-sunlit-text">
                    Lưu ý: Gỡ chủ đề này cũng sẽ gỡ liên kết tiên quyết tới:{' '}
                    <span className="font-mono font-semibold">{children.join(', ')}</span>.
                  </p>
                )}
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-outline-variant px-3.5 py-2 font-semibold text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    data-testid="confirm-delete-draft-concept-btn"
                    onClick={() => {
                      onDeleteDraftConfirm(conceptSlug)
                      onClose()
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-error px-4 py-2 font-bold text-white hover:opacity-90 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Xác nhận xóa bản nháp</span>
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent
}
