import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Network,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import {
  apiExpertCreateDomain,
  apiExpertGetDomainGraph,
  apiExpertPatchPlaybook,
  apiExpertUpdateGraph,
  apiGetDomains,
} from '../../api'
import { ExpertDagCanvas } from '../../components/expert/ExpertDagCanvas'
import { ExpertGovernancePanel } from '../../components/expert/ExpertGovernancePanel'
import { ExpertNodeInspectorPanel } from '../../components/expert/ExpertNodeInspectorPanel'
import { useDagTopologyEditor } from '../../hooks/useDagTopologyEditor'
import { useOptionalBackOfficeStudio } from '../../shells/BackOfficeStudioContext'
import type { BackOfficeView } from '../../types/expert'
import type { DomainListItem } from '../../types/learnerV2'

export interface ExpertDomainsPageProps {
  onNavigate: (view: BackOfficeView, params?: { domainSlug?: string; conceptSlug?: string }) => void
}

export function ExpertDomainsPage({ onNavigate }: ExpertDomainsPageProps) {
  const studio = useOptionalBackOfficeStudio()
  const [localDomains, setLocalDomains] = useState<DomainListItem[]>([])
  const [localSelectedDomain, setLocalSelectedDomain] = useState('backend')

  const domains = studio ? studio.domains : localDomains
  const selectedDomain = studio ? studio.selectedDomainSlug : localSelectedDomain
  const setSelectedDomain = studio ? studio.setSelectedDomainSlug : setLocalSelectedDomain

  const [graphVersion, setGraphVersion] = useState<number>(1)
  const [loadingGraph, setLoadingGraph] = useState(false)
  const [inspectorTab, setInspectorTab] = useState<'meta' | 'lesson'>('meta')

  // New domain form
  const [showNewDomainForm, setShowNewDomainForm] = useState(false)
  const [newSlug, setNewSlug] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [creatingDomain, setCreatingDomain] = useState(false)

  // Confirmation modal for destructive node removal
  const [confirmRemoveSlug, setConfirmRemoveSlug] = useState<string | null>(null)

  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [savingPlaybook, setSavingPlaybook] = useState(false)

  async function handleQuickSavePlaybook(slug: string, markdown: string) {
    setSavingPlaybook(true)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const res = await apiExpertPatchPlaybook(slug, markdown)
      setStatusMsg(
        `Đã lưu nhanh Playbook '${res.concept_slug}' (${res.markdown_length} ký tự, đồng bộ ${res.updated_domains_count} ngành).`,
      )
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Không thể lưu Playbook')
    } finally {
      setSavingPlaybook(false)
    }
  }

  const editor = useDagTopologyEditor()
  const {
    nodes,
    selectedNode,
    allEdges,
    outDegreeMap,
    cycleAnalysis,
    isDirty,
    loadFromServer,
    selectNode,
    addNode,
    removeNode,
    updateNode,
    togglePrereq,
    discardChanges,
    commitSnapshot,
  } = editor

  useEffect(() => {
    studio?.setIsDirty(isDirty)
    return () => studio?.setIsDirty(false)
  }, [isDirty, studio])

  useEffect(() => {
    if (selectedNode && studio) {
      studio.setSelectedConceptSlug(selectedNode.slug)
    }
  }, [selectedNode, studio])

  const loadDomainGraph = useCallback(
    async (slug: string, preferredConcept?: string | null) => {
      setLoadingGraph(true)
      setErrorMsg(null)
      try {
        const graph = await apiExpertGetDomainGraph(slug)
        setGraphVersion(graph.graph_version)
        loadFromServer(graph.nodes, preferredConcept ?? studio?.selectedConceptSlug)
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Không thể tải đồ thị lĩnh vực')
        loadFromServer([])
      } finally {
        setLoadingGraph(false)
      }
    },
    [loadFromServer, studio?.selectedConceptSlug],
  )

  const loadDomainsList = useCallback(async () => {
    if (studio) {
      const list = await studio.refreshDomains()
      if (list.length > 0) {
        const target = list.some((d) => d.slug === selectedDomain) ? selectedDomain : list[0].slug
        setSelectedDomain(target)
        await loadDomainGraph(target)
      }
      return
    }
    try {
      const res = await apiGetDomains()
      setLocalDomains(res.domains)
      if (res.domains.length > 0) {
        const target = res.domains.some((d) => d.slug === selectedDomain)
          ? selectedDomain
          : res.domains[0].slug
        setLocalSelectedDomain(target)
        await loadDomainGraph(target)
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách lĩnh vực')
    }
  }, [studio, selectedDomain, setSelectedDomain, loadDomainGraph])

  useEffect(() => {
    void loadDomainsList()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleSelectDomain(slug: string) {
    const proceed = () => {
      setSelectedDomain(slug)
      setStatusMsg(null)
      void loadDomainGraph(slug, null)
    }
    if (studio) {
      studio.requestGuardedAction(proceed)
    } else {
      proceed()
    }
  }

  async function handleCreateDomain(e: React.FormEvent) {
    e.preventDefault()
    if (!newSlug.trim() || !newTitle.trim()) return
    setCreatingDomain(true)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const created = await apiExpertCreateDomain({
        slug: newSlug.trim(),
        title: newTitle.trim(),
        description: newDesc.trim() || `Lộ trình ${newTitle.trim()}`,
      })
      setNewSlug('')
      setNewTitle('')
      setNewDesc('')
      setShowNewDomainForm(false)
      setStatusMsg(`Đã tạo lĩnh vực mới '${created.title}' (${created.slug}).`)
      if (studio) {
        await studio.refreshDomains()
      } else {
        const res = await apiGetDomains()
        setLocalDomains(res.domains)
      }
      setSelectedDomain(created.slug)
      setGraphVersion(created.graph_version)
      loadFromServer([])
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tạo lĩnh vực mới')
    } finally {
      setCreatingDomain(false)
    }
  }

  function handleAddNode(input: {
    slug: string
    title: string
    tier: number
    isShared: boolean
  }): boolean {
    const cleanSlug = input.slug.trim()
    if (!cleanSlug || !input.title.trim()) return false
    if (nodes.some((n) => n.slug === cleanSlug)) {
      setErrorMsg(`Khái niệm '${cleanSlug}' đã tồn tại trong đồ thị.`)
      return false
    }
    setErrorMsg(null)
    addNode({
      slug: cleanSlug,
      title: input.title.trim(),
      tier: input.tier,
      is_shared: input.isShared,
      lesson_markdown: `## ${input.title.trim()}\n\n### 1. Bản chất & Mục tiêu\nNhập nội dung bài giảng tại đây.\n`,
      prerequisites: [],
      question_counts_by_tier: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
      has_code_challenge: false,
    })
    setInspectorTab('lesson')
    return true
  }

  async function handlePublish() {
    if (!selectedDomain || cycleAnalysis.hasCycle) return
    setSubmitting(true)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const edges = nodes.flatMap((n) =>
        n.prerequisites.map((p) => ({ concept_slug: n.slug, prereq_slug: p })),
      )
      const res = await apiExpertUpdateGraph(selectedDomain, {
        nodes: nodes.map((n) => ({
          slug: n.slug,
          title: n.title,
          tier: n.tier,
          is_shared: n.is_shared,
          lesson_markdown: n.lesson_markdown,
        })),
        edges,
      })
      setGraphVersion(res.graph_version)
      commitSnapshot()
      setStatusMsg(
        `Đã xuất bản đồ thị '${res.domain_slug}' phiên bản v${res.graph_version} (${res.total_nodes} khái niệm, ${edges.length} cạnh tiên quyết).`,
      )
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kiểm tra đồ thị DAG')
    } finally {
      setSubmitting(false)
    }
  }

  const sharedNodesCount = useMemo(() => nodes.filter((n) => n.is_shared).length, [nodes])

  return (
    <section
      className="w-full space-y-5 text-on-surface"
      data-testid="scr15-expert-domains"
    >
      {/* Flat Top Control Bar */}
      <div className="pb-4 border-b border-outline-variant space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-background border border-outline-variant">
              <Network className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-outline">
                  Lĩnh vực đang biên tập
                </span>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Chọn lĩnh vực DAG"
                    value={selectedDomain}
                    onChange={(e) => handleSelectDomain(e.target.value)}
                    className="font-bold text-sm text-on-surface bg-transparent focus:outline-none cursor-pointer"
                  >
                    {domains.map((d) => (
                      <option key={d.slug} value={d.slug}>
                        {d.title} ({d.slug})
                      </option>
                    ))}
                  </select>
                  <span className="text-[11px] font-mono text-outline bg-surface-bright border border-outline-variant px-2 py-0.5 rounded">
                    v{graphVersion} • {nodes.length} nodes • {allEdges.length} edges
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadDomainGraph(selectedDomain)}
                className="p-1.5 rounded-lg text-outline hover:text-primary hover:bg-surface-bright cursor-pointer"
                title="Tải lại đồ thị từ máy chủ"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingGraph ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowNewDomainForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary-container/50 border border-primary/30 hover:bg-primary-container text-on-primary-container text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Tạo Lĩnh vực Mới</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDirty && (
              <button
                type="button"
                onClick={discardChanges}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-background border border-outline-variant hover:bg-surface-bright text-xs font-semibold text-on-surface-variant cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hoàn tác thay đổi</span>
              </button>
            )}
            <button
              type="button"
              disabled={submitting || nodes.length === 0 || cycleAnalysis.hasCycle}
              onClick={() => void handlePublish()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl pl-btn-tactile disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold cursor-pointer"
              data-testid="expert-publish-dag-btn"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Đang xuất bản đồ thị...'
                  : cycleAnalysis.hasCycle
                    ? 'Đang có chu trình — Không thể xuất bản'
                    : 'Kiểm tra Chu trình & Xuất bản Đồ thị'}
              </span>
            </button>
          </div>
        </div>

        {/* Collapsible Create Domain Form */}
        {showNewDomainForm && (
          <form
            onSubmit={handleCreateDomain}
            className="p-4 rounded-xl bg-background border border-outline-variant grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
          >
            <input
              value={newSlug}
              onChange={(e) => setNewSlug(e.target.value)}
              placeholder="Mã slug (vd: data-engineering)"
              className="sm:col-span-3 rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-xs font-mono focus:border-primary focus:outline-none"
              required
            />
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Tên lĩnh vực (vd: Kỹ thuật Dữ liệu)"
              className="sm:col-span-4 rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-xs focus:border-primary focus:outline-none"
              required
            />
            <input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Mô tả lộ trình..."
              className="sm:col-span-3 rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-xs focus:border-primary focus:outline-none"
            />
            <div className="sm:col-span-2 flex items-center gap-1.5">
              <button
                type="submit"
                disabled={creatingDomain}
                className="flex-1 py-2 px-3 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary-dim cursor-pointer"
              >
                {creatingDomain ? 'Đang tạo...' : 'Tạo'}
              </button>
              <button
                type="button"
                onClick={() => setShowNewDomainForm(false)}
                className="p-2 rounded-lg bg-surface-bright border border-outline-variant text-outline cursor-pointer"
                title="Đóng"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </form>
        )}

        {/* Real-time Client-side Kahn/DFS Validation Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant/60 text-xs">
          {cycleAnalysis.hasCycle ? (
            <div
              role="alert"
              data-testid="live-dag-cycle-alert"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-error-container border border-error/35 text-error font-bold"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Phát hiện chu trình DAG: {cycleAnalysis.cyclePath.join(' -> ')}
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary-container/50 border border-primary/30 text-on-primary-container font-semibold">
              <CheckCircle2 className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>
                Đồ thị hợp lệ (Không chu trình) • {sharedNodesCount} khái niệm liên thông đa lĩnh vực
              </span>
            </div>
          )}

          {isDirty && (
            <span className="text-[11px] font-semibold text-ai-sunlit-text">
              Có thay đổi chưa xuất bản lên hệ thống học viên
            </span>
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-error-container border border-error/35 text-xs font-bold text-error flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-primary-container/50 border border-primary/40 text-xs font-bold text-on-primary-container flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Two-Column Workspace: Left DAG Canvas (7 cols) + Right Node & Lesson Inspector (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <ExpertDagCanvas
          selectedDomain={selectedDomain}
          nodes={nodes}
          selectedNodeSlug={selectedNode?.slug ?? null}
          allEdges={allEdges}
          outDegreeMap={outDegreeMap}
          cycleAnalysis={cycleAnalysis}
          sharedNodesCount={sharedNodesCount}
          loadingGraph={loadingGraph}
          onSelectNode={selectNode}
          onAddNode={handleAddNode}
          onTogglePrereq={togglePrereq}
        />

        <ExpertNodeInspectorPanel
          selectedDomain={selectedDomain}
          nodes={nodes}
          selectedNode={selectedNode}
          cycleAnalysis={cycleAnalysis}
          inspectorTab={inspectorTab}
          onInspectorTabChange={setInspectorTab}
          savingPlaybook={savingPlaybook}
          onQuickSavePlaybook={(slug, md) => void handleQuickSavePlaybook(slug, md)}
          onUpdateNode={updateNode}
          onTogglePrereq={togglePrereq}
          onRequestRemoveNode={setConfirmRemoveSlug}
          onNavigate={onNavigate}
        />
      </div>

      <ExpertGovernancePanel
        domainSlug={selectedDomain}
        nodes={nodes}
        selectedConceptSlug={selectedNode?.slug ?? studio?.selectedConceptSlug ?? ''}
        onSelectConcept={(slug) => selectNode(slug)}
        onGraphChanged={() => void loadDomainGraph(selectedDomain)}
        onApplyCopilotDraft={(draft) => {
          if (selectedNode) {
            updateNode(selectedNode.slug, { lesson_markdown: draft.lesson_markdown })
            setStatusMsg(`Đã áp dụng Playbook nháp từ AI Copilot cho '${selectedNode.slug}'.`)
          }
        }}
        onFeedback={(msg, isErr) => {
          if (isErr) setErrorMsg(msg)
          else setStatusMsg(msg)
        }}
      />

      {/* Confirm Remove Node Modal */}
      {confirmRemoveSlug && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmRemoveSlug(null)}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-bright max-w-md w-full rounded-xl border border-outline-variant p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-error-container border border-error/35 flex items-center justify-center text-error">
                <Trash2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-on-surface">
                  Xác nhận xóa khái niệm khỏi đồ thị
                </h3>
                <p className="text-xs text-outline">
                  Khái niệm <code className="font-mono font-bold">{confirmRemoveSlug}</code> và các
                  cạnh tiên quyết liên kết sẽ bị gỡ khỏi bản nháp đồ thị.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRemoveSlug(null)}
                className="px-4 py-2 rounded-lg bg-background border border-outline-variant text-xs font-semibold text-on-surface cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={() => {
                  removeNode(confirmRemoveSlug)
                  setConfirmRemoveSlug(null)
                }}
                className="px-4 py-2 rounded-lg bg-error hover:bg-error-dim text-xs font-bold text-white cursor-pointer"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
