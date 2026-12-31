import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  apiExpertGetDomainGraph,
  apiExpertGetDomainReadiness,
  apiExpertListDomains,
  apiExpertPatchDiagram,
  apiExpertPatchPlaybook,
  apiExpertPublishConcept,
  apiExpertUnpublishConcept,
} from '../api'
import { createExpertDomainCrudHandlers } from './useExpertDomainCrud'
import type {
  CopilotApplyActionResult,
  CopilotApplyMode,
  CopilotApplyOptions,
} from '../components/expert/AiAuthoringCopilotDrawer'
import type { CrossDomainConceptOption } from '../components/expert/GoalBlueprintEditor'
import { useOptionalBackOfficeStudio } from './useBackOfficeStudio'
import type { BackOfficeView, ExpertCopilotDraftResponse, ExpertDomainReadinessResponse } from '../types/expert'
import type { DomainListItem } from '../types/learnerV2'
import {
  fetchCrossDomainConcepts,
  formatCopilotSummary,
  mapExpertDomainsToListItems,
  persistNewDraftConcept,
  runCopilotApplyWorkflow,
  saveExpertDraftGraph,
} from '../utils/copilotBundle'
import { getCached, invalidateCache, isCacheFresh, setCached } from '../utils/backofficeCache'
import { useAutoRefresh } from './useAutoRefresh'
import { useDagTopologyEditor } from './useDagTopologyEditor'

export type StudioSubTab =
  | 'graph'
  | 'governance'
  | 'blueprints'
  | 'playbook'
  | 'diagram'
  | 'questions'
  | 'code'

const CMS_TAB_TO_VIEW: Record<StudioSubTab, BackOfficeView> = {
  graph: 'expert_domains',
  governance: 'expert_readiness',
  blueprints: 'expert_blueprints',
  playbook: 'expert_playbook',
  diagram: 'expert_diagram',
  questions: 'expert_questions',
  code: 'expert_code',
}

function isStudioSubTab(tab: StudioSubTab): boolean {
  return tab === 'playbook' || tab === 'diagram' || tab === 'questions' || tab === 'code'
}

export interface UseExpertCmsWorkspaceParams {
  initialTab?: StudioSubTab
  onNavigate: (view: BackOfficeView, params?: { domainSlug?: string; conceptSlug?: string }) => void
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
  onAuditTrigger?: () => void
}

export function useExpertCmsWorkspace({
  initialTab = 'graph',
  onNavigate,
  onNotify,
  onAuditTrigger,
}: UseExpertCmsWorkspaceParams) {
  const studio = useOptionalBackOfficeStudio()
  const [localDomains, setLocalDomains] = useState<DomainListItem[]>([])
  const [localSelectedDomain, setLocalSelectedDomain] = useState('backend')

  const domains = studio ? studio.domains : localDomains
  const selectedDomain = studio ? studio.selectedDomainSlug : localSelectedDomain
  const setSelectedDomain = studio ? studio.setSelectedDomainSlug : setLocalSelectedDomain

  const [activeSubTab, setActiveSubTabState] = useState<StudioSubTab>(initialTab)
  const [prevInitialTab, setPrevInitialTab] = useState<StudioSubTab>(initialTab)
  if (prevInitialTab !== initialTab) {
    setPrevInitialTab(initialTab)
    setActiveSubTabState(initialTab)
  }
  const activeSubTabRef = useRef<StudioSubTab>(activeSubTab)
  activeSubTabRef.current = activeSubTab
  const setActiveSubTab = useCallback(
    (tab: StudioSubTab) => {
      const proceed = () => {
        setActiveSubTabState(tab)
        onNavigate(CMS_TAB_TO_VIEW[tab], {
          domainSlug: loadedDomainRef.current || selectedDomain,
          conceptSlug: selectedConceptRef.current || undefined,
        })
      }
      if (studioRef.current) studioRef.current.requestGuardedAction(proceed)
      else proceed()
    },
    [onNavigate, selectedDomain],
  )
  const [initialGraphCache] = useState(() =>
    getCached<Awaited<ReturnType<typeof apiExpertGetDomainGraph>>>(`cms-graph:${selectedDomain}`),
  )
  const [graphVersion, setGraphVersion] = useState<number>(() => initialGraphCache?.graph_version ?? 1)
  const [loadingGraph, setLoadingGraph] = useState<boolean>(() => !initialGraphCache)
  const [readiness, setReadiness] = useState<ExpertDomainReadinessResponse | null>(() =>
    getCached<ExpertDomainReadinessResponse>(`cms-readiness:${selectedDomain}`),
  )
  const [loadingReadiness, setLoadingReadiness] = useState(false)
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

  const editor = useDagTopologyEditor(initialGraphCache?.nodes, studio?.selectedConceptSlug)
  const { nodes, selectedNode, isDirty, cycleAnalysis, loadFromServer, selectNode, updateNode, syncNodeSnapshot, commitSnapshot } = editor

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

  const studioSetDirtySource = studio?.setDirtySource
  const studioSetIsDirty = studio?.setIsDirty
  const studioRegisterDiscard = studio?.registerDiscardHandler
  const editorDiscard = editor.discardChanges
  useEffect(() => {
    if (studioSetDirtySource) {
      studioSetDirtySource('dag', isDirty)
      return () => studioSetDirtySource('dag', false)
    }
    studioSetIsDirty?.(isDirty)
    return () => studioSetIsDirty?.(false)
  }, [isDirty, studioSetDirtySource, studioSetIsDirty])
  useEffect(() => {
    if (!studioRegisterDiscard) return
    return studioRegisterDiscard('dag', editorDiscard)
  }, [studioRegisterDiscard, editorDiscard])

  const loadReadiness = useCallback(async (slug: string, useCache = true) => {
    const key = `cms-readiness:${slug}`
    const cached = useCache ? getCached<ExpertDomainReadinessResponse>(key) : null
    if (cached) {
      setReadiness(cached)
      setLoadingReadiness(false)
      if (isCacheFresh(key, 15_000)) return
    } else setLoadingReadiness(true)
    try {
      const data = await apiExpertGetDomainReadiness(slug)
      setCached(key, data)
      setReadiness(data)
    } catch {
      if (!cached) setReadiness(null)
    } finally {
      setLoadingReadiness(false)
    }
  }, [])

  const loadDomainGraph = useCallback(
    async (slug: string, preferredConcept?: string | null, silent = false) => {
      loadedDomainRef.current = slug
      const graphKey = `cms-graph:${slug}`
      const applyGraph = (graph: Awaited<ReturnType<typeof apiExpertGetDomainGraph>>) => {
        setGraphVersion(graph.graph_version)
        const tgt = preferredConcept === undefined ? selectedConceptRef.current || null : preferredConcept
        const res = tgt && graph.nodes.some((n) => n.slug === tgt) ? tgt : (graph.nodes[0]?.slug ?? null)
        selectedConceptRef.current = res ?? ''
        lastExternalSlugRef.current = res
        loadFromServer(graph.nodes, res)
        if (res && studioRef.current && studioRef.current.selectedConceptSlug !== res) {
          studioRef.current.setSelectedConceptSlug(res)
        }
      }
      const cached = !silent
        ? getCached<Awaited<ReturnType<typeof apiExpertGetDomainGraph>>>(graphKey)
        : null
      if (cached) {
        applyGraph(cached)
        setLoadingGraph(false)
        if (isCacheFresh(graphKey, 15_000)) {
          void loadReadiness(slug, true)
          return
        }
      } else if (!silent) {
        setLoadingGraph(true)
        setErrorMsg(null)
      }
      try {
        const [graph] = await Promise.all([
          apiExpertGetDomainGraph(slug),
          loadReadiness(slug, !silent),
        ])
        setCached(graphKey, graph)
        applyGraph(graph)
      } catch (err) {
        if (!silent && !cached) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải đồ thị lĩnh vực')
          loadFromServer([])
        }
      } finally {
        if (!silent) setLoadingGraph(false)
      }
    },
    [loadFromServer, loadReadiness],
  )

  function syncConceptContext(slug: string) {
    lastExternalSlugRef.current = slug
    selectedConceptRef.current = slug
    studioRef.current?.setSelectedConceptSlug(slug)
  }

  const handleSelectNode = useCallback(
    (slug: string) => {
      const proceed = () => {
        syncConceptContext(slug)
        selectNode(slug)
        if (isStudioSubTab(activeSubTabRef.current)) {
          onNavigate(CMS_TAB_TO_VIEW[activeSubTabRef.current], {
            domainSlug: loadedDomainRef.current || selectedDomain,
            conceptSlug: slug,
          })
        }
      }
      if (studioRef.current && isStudioSubTab(activeSubTabRef.current)) {
        studioRef.current.requestGuardedAction(proceed)
      } else proceed()
    },
    [onNavigate, selectNode, selectedDomain],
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
        const res = await apiExpertListDomains()
        if (!active) return
        const mapped = mapExpertDomainsToListItems(res.domains)
        setLocalDomains(mapped)
        if (mapped.length > 0) {
          const target = mapped.some((d) => d.slug === selectedDomain)
            ? selectedDomain
            : mapped[0].slug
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
    void loadDomainGraph(selectedDomain, studioRef.current?.selectedConceptSlug || null)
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
      if (!isDirty && !studioRef.current?.isDirty && selectedDomain) {
        void loadDomainGraph(selectedDomain, selectedConceptRef.current || null, true)
      }
    },
    { intervalMs: 45_000, enabled: !isDirty && !studio?.isDirty && Boolean(selectedDomain) },
  )

  useEffect(() => {
    if ((activeSubTab !== 'governance' && activeSubTab !== 'blueprints') || domains.length === 0) return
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
    invalidateCache('cms-')
    void loadDomainGraph(selectedDomain, selectedNode?.slug, true)
    onAuditTrigger?.()
  }, [loadDomainGraph, selectedDomain, selectedNode?.slug, onAuditTrigger])

  function handleSelectDomain(slug: string) {
    const proceed = () => {
      const nextTab: StudioSubTab = isStudioSubTab(activeSubTabRef.current) ? 'graph' : activeSubTabRef.current
      if (nextTab !== activeSubTabRef.current) setActiveSubTabState(nextTab)
      selectedConceptRef.current = ''
      lastExternalSlugRef.current = null
      studioRef.current?.setSelectedConceptSlug('')
      setSelectedDomain(slug)
      setStatusMsg(null)
      onNavigate(CMS_TAB_TO_VIEW[nextTab], { domainSlug: slug, conceptSlug: undefined })
      void loadDomainGraph(slug, null)
    }
    if (studio) studio.requestGuardedAction(proceed)
    else proceed()
  }

  const { handleCreateDomain, handleUpdateDomain, handleDeleteDraftDomain } =
    createExpertDomainCrudHandlers({
      studio,
      setLocalDomains,
      setSelectedDomain,
      setGraphVersion,
      setLoadedDomain: (slug) => {
        loadedDomainRef.current = slug
      },
      loadFromServer,
      loadReadiness,
      loadDomainGraph,
      setErrorMsg,
      setStatusMsg,
      reportSuccess,
      reportError,
      onInvalidateCrossDomain: () => {
        loadedDomainsKeyRef.current = ''
      },
      onAuditTrigger,
    })

  async function handleAddNode(input: { slug: string; title: string; tier: number; isShared: boolean }): Promise<boolean> {
    const cleanSlug = input.slug.trim(), cleanTitle = input.title.trim()
    if (!cleanSlug || !cleanTitle) return false
    if (nodes.some((n) => n.slug === cleanSlug)) { setErrorMsg(`Khái niệm '${cleanSlug}' đã tồn tại trong đồ thị.`); return false }
    setErrorMsg(null)
    try {
      const res = await persistNewDraftConcept(selectedDomain, { slug: cleanSlug, title: cleanTitle, tier: input.tier, isShared: input.isShared })
      invalidateCache('cms-'); loadedDomainsKeyRef.current = ''; syncConceptContext(cleanSlug)
      await loadDomainGraph(selectedDomain, cleanSlug, true)
      void studioRef.current?.refreshDomains()
      onAuditTrigger?.()
      reportSuccess(`Đã tạo chủ đề Nháp '${cleanSlug}' (graph v${res.graph_version}). Bạn có thể mở Studio biên soạn ngay cả 4 bước.`)
      return true
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Không thể tạo chủ đề nháp lên máy chủ')
      throw err
    }
  }

  async function handleQuickSavePlaybook(slug: string, markdown: string) {
    setSavingPlaybook(true)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const currentDsl = nodes.find((n) => n.slug === slug)?.diagram_dsl_json ?? null
      const res = await apiExpertPatchPlaybook(slug, markdown)
      syncNodeSnapshot(slug, { lesson_markdown: markdown.trim() })
      if (currentDsl && typeof currentDsl === 'object' && Array.isArray(currentDsl.nodes) && currentDsl.nodes.length > 0) {
        await apiExpertPatchDiagram(slug, currentDsl)
        syncNodeSnapshot(slug, { diagram_dsl_json: currentDsl })
      }
      invalidateCache('cms-')
      void loadReadiness(selectedDomain, false)
      onAuditTrigger?.()
      reportSuccess(
        `Đã lưu Playbook & kiểm tra nhanh '${res.concept_slug}' (${res.markdown_length} ký tự, đồng bộ ${res.updated_domains_count} ngành).`,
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
    invalidateCache('cms-')
    void loadReadiness(selectedDomain, false)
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
      invalidateCache('cms-')
      loadedDomainsKeyRef.current = ''
      await loadDomainGraph(selectedDomain, selectedNode?.slug, true)
      void studioRef.current?.refreshDomains()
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
      invalidateCache('cms-')
      loadedDomainsKeyRef.current = ''
      await loadDomainGraph(selectedDomain, conceptSlug, true)
      void studioRef.current?.refreshDomains()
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
      invalidateCache('cms-')
      loadedDomainsKeyRef.current = ''
      await loadDomainGraph(selectedDomain, conceptSlug, true)
      void studioRef.current?.refreshDomains()
      onAuditTrigger?.()
      reportSuccess(`Đã chuyển chủ đề '${res.concept_slug}' về Nháp (ẩn khỏi web Learn).`)
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Không thể chuyển chủ đề về Nháp')
    } finally {
      setPublishingConcept(false)
    }
  }

  const reportCopilotResult = (h: string, s: Parameters<typeof formatCopilotSummary>[1]) => {
    const out = formatCopilotSummary(h, s)
    if (out.hasWarnings) reportError(out.text); else reportSuccess(out.text)
  }

  async function handleApplyCopilotDraft(
    draft: ExpertCopilotDraftResponse['draft'], mode: CopilotApplyMode, options: CopilotApplyOptions,
  ): Promise<CopilotApplyActionResult> {
    setErrorMsg(null); setSubmitting(true)
    try {
      return await runCopilotApplyWorkflow({
        mode, domainSlug: selectedDomain, selectedNode, existingNodes: nodes,
        isServerPersisted: Boolean(selectedNode && editor.serverSlugs.has(selectedNode.slug)),
        draft, options, onUpdateNodeLocal: updateNode,
        onReload: async (slug) => {
          invalidateCache('cms-'); loadedDomainsKeyRef.current = ''
          await loadDomainGraph(selectedDomain, slug, true)
          void studioRef.current?.refreshDomains(); setActiveSubTab('playbook'); onAuditTrigger?.()
        },
        onAfterSave: reportCopilotResult,
        onLocalSuccess: (msg) => { setActiveSubTab('playbook'); reportSuccess(msg) },
        onFail: reportError,
      })
    } finally { setSubmitting(false) }
  }

  function handleCmsNavigate(view: BackOfficeView, params?: { domainSlug?: string; conceptSlug?: string }) {
    if (params?.domainSlug) setSelectedDomain(params.domainSlug)
    if (params?.conceptSlug && studio) studio.setSelectedConceptSlug(params.conceptSlug)
    if (view === 'expert_questions') return setActiveSubTab('questions')
    if (view === 'expert_code') return setActiveSubTab('code')
    onNavigate(view, params)
  }

  const sharedNodesCount = useMemo(() => nodes.filter((n) => n.is_shared).length, [nodes])
  const selectedReadinessRow = useMemo(
    () => readiness?.matrix.find((r) => r.concept_slug === selectedNode?.slug) ?? null,
    [readiness, selectedNode?.slug],
  )

  return {
    studio, domains, selectedDomain, activeSubTab, setActiveSubTab,
    graphVersion, loadingGraph, readiness, loadingReadiness, loadReadiness,
    allConcepts, statusMsg, setStatusMsg, errorMsg, setErrorMsg,
    submitting, savingPlaybook, publishingConcept, sharedNodesCount,
    selectedReadinessRow, editor, reportSuccess, reportError,
    loadDomainGraph, handleSelectNode, notifyMutated, handleSelectDomain,
    handleCreateDomain, handleUpdateDomain, handleDeleteDraftDomain, handleAddNode, handleQuickSavePlaybook,
    handleSaveDiagram, handleSaveGraph, handlePublishConcept,
    handleUnpublishConcept, handleApplyCopilotDraft, handleCmsNavigate,
  }
}
