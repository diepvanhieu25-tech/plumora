import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  apiExpertCreateDomain,
  apiExpertGetDomainGraph,
  apiExpertGetDomainReadiness,
  apiExpertPatchDiagram,
  apiExpertPatchPlaybook,
  apiExpertPublishConcept,
  apiExpertUnpublishConcept,
  apiGetDomains,
} from '../api'
import type { CopilotApplyMode, CopilotApplyOptions } from '../components/expert/AiAuthoringCopilotDrawer'
import type { CrossDomainConceptOption } from '../components/expert/GoalBlueprintEditor'
import { useOptionalBackOfficeStudio } from '../shells/BackOfficeStudioContext'
import type {
  BackOfficeView,
  ExpertCopilotDraftResponse,
  ExpertDomainReadinessResponse,
} from '../types/expert'
import type { DomainListItem } from '../types/learnerV2'
import {
  buildDraftNodeFromCopilot,
  fetchCrossDomainConcepts,
  persistCopilotDraftBundle,
  saveExpertDraftGraph,
} from '../utils/copilotBundle'
import { useAutoRefresh } from './useAutoRefresh'
import { useDagTopologyEditor } from './useDagTopologyEditor'

export type StudioSubTab = 'graph' | 'diagram' | 'questions' | 'code' | 'governance'

export function useExpertCmsWorkspace({
  initialTab = 'graph',
  onNavigate,
  onNotify,
  onAuditTrigger,
}: {
  initialTab?: StudioSubTab
  onNavigate: (view: BackOfficeView, params?: { domainSlug?: string; conceptSlug?: string }) => void
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
  onAuditTrigger?: () => void
}) {
  const studio = useOptionalBackOfficeStudio()
  const [localDomains, setLocalDomains] = useState<DomainListItem[]>([])
  const [localSelectedDomain, setLocalSelectedDomain] = useState('backend')

  const domains = studio ? studio.domains : localDomains
  const selectedDomain = studio ? studio.selectedDomainSlug : localSelectedDomain
  const setSelectedDomain = studio ? studio.setSelectedDomainSlug : setLocalSelectedDomain

  const [activeSubTab, setActiveSubTab] = useState<StudioSubTab>(initialTab)
  const [graphVersion, setGraphVersion] = useState<number>(1)
  const [loadingGraph, setLoadingGraph] = useState(false)
  const [readiness, setReadiness] = useState<ExpertDomainReadinessResponse | null>(null)
  const [loadingReadiness, setLoadingReadiness] = useState(false)
  const [inspectorTab, setInspectorTab] = useState<'meta' | 'lesson'>('meta')
  const [allConcepts, setAllConcepts] = useState<CrossDomainConceptOption[]>([])
  const studioRef = useRef(studio)
  studioRef.current = studio
  const selectedConceptRef = useRef<string>(studio?.selectedConceptSlug ?? '')
  const lastExternalSlugRef = useRef<string | null>(studio?.selectedConceptSlug ?? null)
  const loadedDomainsKeyRef = useRef<string>('')
  const loadedDomainRef = useRef<string>('')
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [savingPlaybook, setSavingPlaybook] = useState(false)
  const [publishingConcept, setPublishingConcept] = useState(false)

  const editor = useDagTopologyEditor()
  const {
    nodes,
    selectedNode,
    isDirty,
    cycleAnalysis,
    loadFromServer,
    selectNode,
    addNode,
    updateNode,
    syncNodeSnapshot,
    commitSnapshot,
  } = editor

  const reportSuccess = useCallback(
    (msg: string) => {
      onNotify?.(msg, 'success')
      if (!onNotify) setStatusMsg(msg)
    },
    [onNotify],
  )
  const reportError = useCallback(
    (msg: string) => {
      setErrorMsg(msg)
      onNotify?.(msg, 'error')
    },
    [onNotify],
  )

  useEffect(() => {
    setActiveSubTab(initialTab)
  }, [initialTab])

  useEffect(() => {
    studio?.setIsDirty(isDirty)
    return () => studio?.setIsDirty(false)
  }, [isDirty, studio])

  const loadReadiness = useCallback(async (slug: string) => {
    setLoadingReadiness(true)
    try {
      const data = await apiExpertGetDomainReadiness(slug)
      setReadiness(data)
    } catch {
      setReadiness(null)
    } finally {
      setLoadingReadiness(false)
    }
  }, [])

  const loadDomainGraph = useCallback(
    async (slug: string, preferredConcept?: string | null, silent = false) => {
      loadedDomainRef.current = slug
      if (!silent) {
        setLoadingGraph(true)
        setErrorMsg(null)
      }
      try {
        const graph = await apiExpertGetDomainGraph(slug)
        setGraphVersion(graph.graph_version)
        const targetConcept =
          preferredConcept === undefined ? selectedConceptRef.current || null : preferredConcept
        const resolvedSlug =
          targetConcept && graph.nodes.some((n) => n.slug === targetConcept)
            ? targetConcept
            : (graph.nodes[0]?.slug ?? null)
        selectedConceptRef.current = resolvedSlug ?? ''
        lastExternalSlugRef.current = resolvedSlug
        loadFromServer(graph.nodes, resolvedSlug)
        if (
          resolvedSlug &&
          studioRef.current &&
          studioRef.current.selectedConceptSlug !== resolvedSlug
        ) {
          studioRef.current.setSelectedConceptSlug(resolvedSlug)
        }
      } catch (err) {
        if (!silent) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải đồ thị lĩnh vực')
          loadFromServer([])
        }
      } finally {
        if (!silent) setLoadingGraph(false)
      }
      void loadReadiness(slug)
    },
    [loadFromServer, loadReadiness],
  )

  const handleSelectNode = useCallback(
    (slug: string) => {
      selectedConceptRef.current = slug
      lastExternalSlugRef.current = slug
      selectNode(slug)
      studioRef.current?.setSelectedConceptSlug(slug)
    },
    [selectNode],
  )

  useEffect(() => {
    let active = true
    async function init() {
      if (studio) {
        if (studio.domains.length > 0) {
          const target = studio.domains.some((d) => d.slug === selectedDomain)
            ? selectedDomain
            : studio.domains[0].slug
          if (target !== selectedDomain) setSelectedDomain(target)
          await loadDomainGraph(target)
          return
        }
        const list = await studio.refreshDomains()
        if (!active || list.length === 0) return
        const target = list.some((d) => d.slug === selectedDomain) ? selectedDomain : list[0].slug
        setSelectedDomain(target)
        await loadDomainGraph(target)
        return
      }
      try {
        const res = await apiGetDomains()
        if (!active) return
        setLocalDomains(res.domains)
        if (res.domains.length > 0) {
          const target = res.domains.some((d) => d.slug === selectedDomain)
            ? selectedDomain
            : res.domains[0].slug
          setLocalSelectedDomain(target)
          await loadDomainGraph(target)
        }
      } catch (err) {
        if (active) setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách lĩnh vực')
      }
    }
    void init()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!loadedDomainRef.current || selectedDomain === loadedDomainRef.current) return
    void loadDomainGraph(selectedDomain, selectedConceptRef.current || null)
  }, [selectedDomain, loadDomainGraph])

  useEffect(() => {
    const extSlug = studio?.selectedConceptSlug ?? null
    if (!extSlug || extSlug === lastExternalSlugRef.current) return
    lastExternalSlugRef.current = extSlug
    selectedConceptRef.current = extSlug
    if (nodes.some((n) => n.slug === extSlug)) {
      selectNode(extSlug)
    }
  }, [studio?.selectedConceptSlug, nodes, selectNode])

  useAutoRefresh(
    () => {
      if (!isDirty && selectedDomain) {
        void loadDomainGraph(selectedDomain, selectedConceptRef.current || null, true)
      }
    },
    { intervalMs: 45_000, enabled: !isDirty && Boolean(selectedDomain) },
  )

  useEffect(() => {
    if (activeSubTab !== 'governance' || domains.length === 0) return
    const key = domains.map((d) => `${d.slug}:${d.graph_version}`).join('|')
    if (loadedDomainsKeyRef.current === key) return
    loadedDomainsKeyRef.current = key

    let cancelled = false
    void fetchCrossDomainConcepts(domains).then((list) => {
      if (!cancelled) setAllConcepts(list)
    })
    return () => {
      cancelled = true
    }
  }, [activeSubTab, domains])

  const notifyMutated = useCallback(() => {
    void loadDomainGraph(selectedDomain, selectedNode?.slug)
    onAuditTrigger?.()
  }, [loadDomainGraph, selectedDomain, selectedNode?.slug, onAuditTrigger])

  function handleSelectDomain(slug: string) {
    const proceed = () => {
      setSelectedDomain(slug)
      setStatusMsg(null)
      void loadDomainGraph(slug, null)
    }
    if (studio) studio.requestGuardedAction(proceed)
    else proceed()
  }

  async function handleCreateDomain(input: { slug: string; title: string; description: string }) {
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const created = await apiExpertCreateDomain(input)
      reportSuccess(`Đã tạo lĩnh vực nháp '${created.title}' (${created.slug}).`)
      loadedDomainRef.current = created.slug
      if (studio) await studio.refreshDomains()
      else setLocalDomains((await apiGetDomains()).domains)
      setSelectedDomain(created.slug)
      setGraphVersion(created.graph_version)
      loadFromServer([])
      void loadReadiness(created.slug)
      onAuditTrigger?.()
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Không thể tạo lĩnh vực mới')
      throw err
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
      lifecycle_status: 'draft',
      lesson_markdown: `## ${input.title.trim()}\n\n### 1. Bản chất & Mục tiêu\nNhập nội dung bài giảng tại đây.\n`,
      diagram_dsl_json: null,
      prerequisites: [],
      question_counts_by_tier: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
      has_code_challenge: false,
    })
    setInspectorTab('lesson')
    return true
  }

  async function handleQuickSavePlaybook(slug: string, markdown: string) {
    setSavingPlaybook(true)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const res = await apiExpertPatchPlaybook(slug, markdown)
      syncNodeSnapshot(slug, { lesson_markdown: markdown.trim() })
      void loadReadiness(selectedDomain)
      onAuditTrigger?.()
      reportSuccess(
        `Đã lưu nhanh Playbook '${res.concept_slug}' (${res.markdown_length} ký tự, đồng bộ ${res.updated_domains_count} ngành).`,
      )
    } catch (e) {
      reportError(e instanceof Error ? e.message : 'Không thể lưu Playbook')
    } finally {
      setSavingPlaybook(false)
    }
  }

  async function handleSaveDiagram(conceptSlug: string, dsl: Record<string, unknown>) {
    await apiExpertPatchDiagram(conceptSlug, dsl)
    syncNodeSnapshot(conceptSlug, { diagram_dsl_json: dsl })
    void loadReadiness(selectedDomain)
    onAuditTrigger?.()
    reportSuccess(`Đã lưu Sơ đồ Kiến trúc Động cho '${conceptSlug}' và đồng bộ bản xem trước.`)
    setErrorMsg(null)
  }

  async function handleSaveGraph() {
    if (!selectedDomain || cycleAnalysis.hasCycle) return
    setSubmitting(true)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const res = await saveExpertDraftGraph(selectedDomain, nodes)
      setGraphVersion(res.graph_version)
      commitSnapshot()
      await loadDomainGraph(selectedDomain, selectedNode?.slug)
      onAuditTrigger?.()
      reportSuccess(
        `Đã lưu bản nháp đồ thị '${res.domain_slug}' v${res.graph_version} (${res.total_nodes} chủ đề — chủ đề mới vẫn giữ trạng thái Nháp).`,
      )
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Lỗi kiểm tra đồ thị DAG')
    } finally {
      setSubmitting(false)
    }
  }

  async function handlePublishConcept(conceptSlug: string) {
    setPublishingConcept(true)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const res = await apiExpertPublishConcept(selectedDomain, conceptSlug)
      await loadDomainGraph(selectedDomain, conceptSlug)
      onAuditTrigger?.()
      reportSuccess(`Đã kiểm duyệt đủ 5/5 trụ cột và đưa chủ đề '${res.concept_slug}' lên web Learn!`)
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Chủ đề chưa đạt đủ 5 trụ cột để xuất bản')
    } finally {
      setPublishingConcept(false)
    }
  }

  async function handleUnpublishConcept(conceptSlug: string) {
    setPublishingConcept(true)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const res = await apiExpertUnpublishConcept(selectedDomain, conceptSlug)
      await loadDomainGraph(selectedDomain, conceptSlug)
      onAuditTrigger?.()
      reportSuccess(`Đã chuyển chủ đề '${res.concept_slug}' về Nháp (ẩn khỏi web Learn).`)
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Không thể chuyển chủ đề về Nháp')
    } finally {
      setPublishingConcept(false)
    }
  }

  async function handleApplyCopilotDraft(
    draft: ExpertCopilotDraftResponse['draft'],
    mode: CopilotApplyMode,
    options?: CopilotApplyOptions,
  ) {
    setErrorMsg(null)
    if (mode === 'create_node') {
      const newDraftNode = buildDraftNodeFromCopilot(draft, nodes)
      const candidate = newDraftNode.slug
      setActiveSubTab('graph')
      setInspectorTab('lesson')

      if (options?.includeQuestionsAndLab && !cycleAnalysis.hasCycle) {
        setSubmitting(true)
        try {
          const stats = await persistCopilotDraftBundle({
            domainSlug: selectedDomain,
            existingNodes: nodes,
            newNode: newDraftNode,
            draft,
          })
          await loadDomainGraph(selectedDomain, candidate)
          onAuditTrigger?.()
          reportSuccess(
            `Đã lưu chủ đề NHÁP '${candidate}' (ẩn khỏi Learn) cùng ${stats.questionsSaved} câu hỏi và ${stats.labSaved ? '1 Engineering Lab' : '0 Lab'}.`,
          )
        } catch (err) {
          addNode(newDraftNode)
          reportError(err instanceof Error ? err.message : 'Không thể tạo trọn gói Copilot lên server')
        } finally {
          setSubmitting(false)
        }
        return
      }

      addNode(newDraftNode)
      reportSuccess(
        `Đã tạo chủ đề NHÁP '${candidate}' (Playbook + DSL) ở cục bộ. Bấm 'Lưu bản nháp Đồ thị' rồi hoàn thiện 5/5 bước trước khi đưa lên Learn.`,
      )
      return
    }

    if (selectedNode) {
      updateNode(selectedNode.slug, {
        lesson_markdown: draft.lesson_markdown,
        diagram_dsl_json: draft.diagram_dsl_json,
      })
      reportSuccess(
        `Đã ghi đè Playbook & Sơ đồ DSL từ AI Copilot vào '${selectedNode.slug}' (bấm Lưu bản nháp để ghi vào CSDL).`,
      )
    }
  }

  function handleCmsNavigate(
    view: BackOfficeView,
    params?: { domainSlug?: string; conceptSlug?: string },
  ) {
    if (params?.domainSlug) setSelectedDomain(params.domainSlug)
    if (params?.conceptSlug && studio) studio.setSelectedConceptSlug(params.conceptSlug)
    if (view === 'expert_questions') {
      setActiveSubTab('questions')
      return
    }
    if (view === 'expert_code') {
      setActiveSubTab('code')
      return
    }
    onNavigate(view, params)
  }

  const sharedNodesCount = useMemo(() => nodes.filter((n) => n.is_shared).length, [nodes])
  const selectedReadinessRow = useMemo(
    () => readiness?.matrix.find((r) => r.concept_slug === selectedNode?.slug) ?? null,
    [readiness, selectedNode?.slug],
  )

  return {
    studio,
    domains,
    selectedDomain,
    activeSubTab,
    setActiveSubTab,
    graphVersion,
    loadingGraph,
    readiness,
    loadingReadiness,
    loadReadiness,
    inspectorTab,
    setInspectorTab,
    allConcepts,
    statusMsg,
    setStatusMsg,
    errorMsg,
    setErrorMsg,
    submitting,
    savingPlaybook,
    publishingConcept,
    sharedNodesCount,
    selectedReadinessRow,
    editor,
    reportSuccess,
    reportError,
    loadDomainGraph,
    handleSelectNode,
    notifyMutated,
    handleSelectDomain,
    handleCreateDomain,
    handleAddNode,
    handleQuickSavePlaybook,
    handleSaveDiagram,
    handleSaveGraph,
    handlePublishConcept,
    handleUnpublishConcept,
    handleApplyCopilotDraft,
    handleCmsNavigate,
  }
}
