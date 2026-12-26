import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { AiAuthoringCopilotDrawer } from '../../components/expert/AiAuthoringCopilotDrawer'
import { CreateConceptModal, CreateDomainModal } from '../../components/expert/CmsCreateModals'
import { ConceptAuthoringStepper } from '../../components/expert/ConceptAuthoringStepper'
import { ConceptDeprecateModal } from '../../components/expert/ConceptDeprecateModal'
import { ConceptPlaybookEditor } from '../../components/expert/ConceptPlaybookEditor'
import { DiagramDslEditor } from '../../components/expert/DiagramDslEditor'
import { DomainManageModal } from '../../components/expert/DomainManageModal'
import { ExpertDagCanvas } from '../../components/expert/ExpertDagCanvas'
import { ExpertDomainsToolbar } from '../../components/expert/ExpertDomainsToolbar'
import { ExpertGovernancePanel } from '../../components/expert/ExpertGovernancePanel'
import { ExpertNodeInspectorPanel } from '../../components/expert/ExpertNodeInspectorPanel'
import { SafetyConfirmModal } from '../../components/ui/SafetyConfirmModal'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import type { EditableGraphNode } from '../../hooks/useDagTopologyEditor'
import { type StudioSubTab, useExpertCmsWorkspace } from '../../hooks/useExpertCmsWorkspace'
import type { BackOfficeView } from '../../types/expert'
import { ExpertCodeChallengesPage } from './ExpertCodeChallengesPage'
import { ExpertQuestionsPage } from './ExpertQuestionsPage'

export interface ExpertDomainsPageProps {
  initialTab?: StudioSubTab
  onNavigate: (view: BackOfficeView, params?: { domainSlug?: string; conceptSlug?: string }) => void
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
  onAuditTrigger?: () => void
}

export function ExpertDomainsPage({
  initialTab = 'graph',
  onNavigate,
  onNotify,
  onAuditTrigger,
}: ExpertDomainsPageProps) {
  const [copilotOpen, setCopilotOpen] = useState(false)
  const [createDomainOpen, setCreateDomainOpen] = useState(false)
  const [manageDomainOpen, setManageDomainOpen] = useState(false)
  const [confirmDeleteDomainOpen, setConfirmDeleteDomainOpen] = useState(false)
  const [createConceptOpen, setCreateConceptOpen] = useState(false)
  const [confirmRemoveSlug, setConfirmRemoveSlug] = useState<string | null>(null)
  const [confirmUnpublishSlug, setConfirmUnpublishSlug] = useState<string | null>(null)
  const [undoDeleteSnapshot, setUndoDeleteSnapshot] = useState<{
    domainSlug: string
    slug: string
    nodes: EditableGraphNode[]
  } | null>(null)

  const cms = useExpertCmsWorkspace({
    initialTab,
    onNavigate,
    onNotify,
    onAuditTrigger,
  })
  const selectedDomainKey = cms.selectedDomain
  useEffect(() => {
    setUndoDeleteSnapshot(null)
  }, [selectedDomainKey])
  const {
    nodes,
    serverSlugs,
    selectedNode,
    allEdges,
    outDegreeMap,
    cycleAnalysis,
    isDirty,
    removeNode,
    restoreNodes,
    updateNode,
    togglePrereq,
    discardChanges,
  } = cms.editor

  const isStudioMode =
    cms.activeSubTab === 'playbook' ||
    cms.activeSubTab === 'diagram' ||
    cms.activeSubTab === 'questions' ||
    cms.activeSubTab === 'code'
  const selectedDomainObj = cms.domains.find((d) => d.slug === cms.selectedDomain) ?? null
  const selectedDomainTitle = selectedDomainObj?.title ?? cms.selectedDomain
  const selectedDomainPublished = cms.readiness?.is_published ?? !selectedDomainTitle.includes('[Draft]')
  const guardAction = (fn: () => void) => {
    if (cms.studio) cms.studio.requestGuardedAction(fn)
    else fn()
  }
  const readinessSummary = cms.readiness
    ? `${cms.readiness.ready_nodes_count}/${cms.readiness.total_active_nodes}`
    : undefined

  const activeStudioEditor =
    cms.activeSubTab === 'playbook' ? (
      selectedNode ? (
        <ConceptPlaybookEditor
          selectedNode={selectedNode}
          isPersistedOnServer={serverSlugs.has(selectedNode.slug)}
          savingPlaybook={cms.savingPlaybook}
          onQuickSavePlaybook={(slug, md) => void cms.handleQuickSavePlaybook(slug, md)}
          onUpdateNode={updateNode}
        />
      ) : (
        <div className="rounded-xl border border-dashed border-outline-variant bg-surface-bright p-8 text-center text-xs text-outline">
          Lĩnh vực chưa có khái niệm nào. Hãy bấm <strong>Thêm chủ đề</strong> hoặc dùng{' '}
          <strong>AI Copilot</strong> ở tab Bản đồ DAG.
        </div>
      )
    ) : cms.activeSubTab === 'diagram' ? (
      selectedNode ? (
        <DiagramDslEditor
          embedded
          conceptSlug={selectedNode.slug}
          initialDsl={selectedNode.diagram_dsl_json}
          isPersistedOnServer={serverSlugs.has(selectedNode.slug)}
          conceptOptions={nodes.map((n) => ({
            slug: n.slug,
            title: n.title,
            tier: n.tier,
            hasDsl: Boolean(n.diagram_dsl_json),
          }))}
          onSelectConcept={cms.handleSelectNode}
          onSaveDiagram={cms.handleSaveDiagram}
          onApplyDraftLocally={(slug, dsl) => {
            updateNode(slug, { diagram_dsl_json: dsl })
            cms.reportSuccess(
              `Đã lưu Sơ đồ DSL vào bản nháp '${slug}'. Bấm 'Lưu Đồ thị' để đồng bộ lên máy chủ.`,
            )
          }}
        />
      ) : (
        <div className="rounded-xl border border-dashed border-outline-variant bg-surface-bright p-8 text-center text-xs text-outline">
          Lĩnh vực chưa có khái niệm nào. Hãy bấm <strong>Thêm chủ đề</strong> hoặc dùng{' '}
          <strong>AI Copilot</strong>.
        </div>
      )
    ) : cms.activeSubTab === 'questions' ? (
      selectedNode && serverSlugs.has(selectedNode.slug) ? (
        <ExpertQuestionsPage
          embedded
          onNotify={onNotify}
          onDataMutated={cms.notifyMutated}
        />
      ) : (
        <div
          data-testid="cms-questions-unsaved-placeholder"
          className="rounded-xl border border-dashed border-outline-variant bg-surface-bright p-8 text-center text-xs text-outline"
        >
          Chủ đề này chưa được lưu lên máy chủ. Vui lòng lưu cấu trúc Đồ thị trước khi biên soạn{' '}
          <strong>Câu hỏi 5 Tầng</strong>.
        </div>
      )
    ) : selectedNode && serverSlugs.has(selectedNode.slug) ? (
      <ExpertCodeChallengesPage
        embedded
        onNotify={onNotify}
        onDataMutated={cms.notifyMutated}
      />
    ) : (
      <div
        data-testid="cms-code-unsaved-placeholder"
        className="rounded-xl border border-dashed border-outline-variant bg-surface-bright p-8 text-center text-xs text-outline"
      >
        Chủ đề này chưa được lưu lên máy chủ. Vui lòng lưu cấu trúc Đồ thị trước khi biên soạn{' '}
        <strong>Engineering Code Lab</strong>.
      </div>
    )

  return (
    <section className="w-full space-y-5 text-on-surface" data-testid="scr15-expert-domains">
      {!isStudioMode && (
        <ExpertDomainsToolbar
          activeSubTab={cms.activeSubTab}
          domains={cms.domains}
          selectedDomain={cms.selectedDomain}
          graphVersion={cms.graphVersion}
          nodesCount={nodes.length}
          edgesCount={allEdges.length}
          sharedNodesCount={cms.sharedNodesCount}
          readinessSummary={readinessSummary}
          submitting={cms.submitting}
          isDirty={isDirty}
          cycleAnalysis={cycleAnalysis}
          onSelectDomain={cms.handleSelectDomain}
          onSelectSubTab={(tab) => guardAction(() => cms.setActiveSubTab(tab))}
          onOpenCopilot={() => setCopilotOpen(true)}
          onDiscardChanges={discardChanges}
          onSaveGraph={() => void cms.handleSaveGraph()}
          onOpenCreateDomain={() => setCreateDomainOpen(true)}
          onOpenManageDomain={() => setManageDomainOpen(true)}
          selectedDomainIsDraft={!selectedDomainPublished}
          onRequestDeleteDraftDomain={() => setConfirmDeleteDomainOpen(true)}
        />
      )}

      {cms.errorMsg && (
        <StatusAlertBanner
          variant="error"
          message={cms.errorMsg}
          onDismiss={() => cms.setErrorMsg(null)}
        />
      )}

      {cms.statusMsg && (
        <StatusAlertBanner
          variant="success"
          message={cms.statusMsg}
          onDismiss={() => cms.setStatusMsg(null)}
        />
      )}

      {undoDeleteSnapshot && undoDeleteSnapshot.domainSlug === cms.selectedDomain && (
        <div
          data-testid="draft-delete-undo-bar"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ai-sunlit-border/50 bg-ai-sunlit-bg px-4 py-2.5 text-xs text-ai-sunlit-text"
        >
          <span>
            Đã gỡ chủ đề nháp <strong className="font-mono">{undoDeleteSnapshot.slug}</strong> khỏi đồ thị (chưa lưu lên máy chủ).
          </span>
          <button
            type="button"
            data-testid="draft-delete-undo-btn"
            onClick={() => {
              restoreNodes(undoDeleteSnapshot.nodes, undoDeleteSnapshot.slug)
              setUndoDeleteSnapshot(null)
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-ai-sunlit-border bg-surface-bright px-3 py-1 font-bold text-on-surface hover:bg-surface-container-low cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Hoàn tác xóa
          </button>
        </div>
      )}

      {isStudioMode && (
        <div key="cms-space-studio" className="bo-subtab-enter">
          <ConceptAuthoringStepper
            domainTitle={selectedDomainTitle}
            activeSubTab={cms.activeSubTab}
            selectedNode={
              selectedNode
                ? {
                    slug: selectedNode.slug,
                    title: selectedNode.title,
                    tier: selectedNode.tier,
                    lifecycle_status: selectedNode.lifecycle_status,
                  }
                : null
            }
            nodes={nodes.map((n) => ({
              slug: n.slug,
              title: n.title,
              tier: n.tier,
              lifecycle_status: n.lifecycle_status,
            }))}
            isPersistedOnServer={Boolean(selectedNode && serverSlugs.has(selectedNode.slug))}
            readinessRow={cms.selectedReadinessRow}
            publishingConcept={cms.publishingConcept}
            onSelectStep={(tab) => guardAction(() => cms.setActiveSubTab(tab))}
            onSelectConcept={(slug) => guardAction(() => cms.handleSelectNode(slug))}
            onPublishConcept={(slug) => void cms.handlePublishConcept(slug)}
            onUnpublishConcept={(slug) => setConfirmUnpublishSlug(slug)}
            onSaveGraph={() => void cms.handleSaveGraph()}
            onOpenCopilot={() => setCopilotOpen(true)}
          >
            <div key={`${cms.activeSubTab}:${selectedNode?.slug ?? 'none'}`} className="bo-subtab-enter">
              {activeStudioEditor}
            </div>
          </ConceptAuthoringStepper>
        </div>
      )}

      {cms.activeSubTab === 'graph' && (
        <div key="cms-space-graph" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start bo-subtab-enter">
          <ExpertDagCanvas
            selectedDomain={cms.selectedDomain}
            nodes={nodes}
            selectedNodeSlug={selectedNode?.slug ?? null}
            allEdges={allEdges}
            outDegreeMap={outDegreeMap}
            cycleAnalysis={cycleAnalysis}
            sharedNodesCount={cms.sharedNodesCount}
            loadingGraph={cms.loadingGraph}
            onSelectNode={cms.handleSelectNode}
            onOpenStudio={(slug) =>
              guardAction(() => {
                cms.handleSelectNode(slug)
                cms.setActiveSubTab('playbook')
              })
            }
            onOpenCreateConcept={() => setCreateConceptOpen(true)}
            onTogglePrereq={togglePrereq}
          />
          <ExpertNodeInspectorPanel
            selectedDomain={cms.selectedDomain}
            nodes={nodes}
            selectedNode={selectedNode}
            isPersistedOnServer={Boolean(selectedNode && serverSlugs.has(selectedNode.slug))}
            readinessRow={cms.selectedReadinessRow}
            publishingConcept={cms.publishingConcept}
            cycleAnalysis={cycleAnalysis}
            onOpenPlaybookTab={() => cms.setActiveSubTab('playbook')}
            onOpenDiagramTab={() => cms.setActiveSubTab('diagram')}
            onPublishConcept={(slug) => void cms.handlePublishConcept(slug)}
            onUnpublishConcept={(slug) => setConfirmUnpublishSlug(slug)}
            onUpdateNode={updateNode}
            onTogglePrereq={togglePrereq}
            onRequestRemoveNode={setConfirmRemoveSlug}
            onNavigate={cms.handleCmsNavigate}
          />
        </div>
      )}

      {(cms.activeSubTab === 'governance' || cms.activeSubTab === 'blueprints') && (
        <div key={cms.activeSubTab} className="bo-subtab-enter">
          <ExpertGovernancePanel
            domainSlug={cms.selectedDomain}
            mode={cms.activeSubTab === 'blueprints' ? 'blueprints' : 'readiness'}
            nodes={nodes}
            readiness={cms.readiness}
            loadingReadiness={cms.loadingReadiness}
            onRefreshReadiness={() => {
              void cms.loadReadiness(cms.selectedDomain)
              onAuditTrigger?.()
            }}
            allDomains={cms.domains.map((d) => ({ slug: d.slug, title: d.title }))}
            allConcepts={cms.allConcepts}
            onSelectConcept={(slug) =>
              guardAction(() => {
                cms.handleSelectNode(slug)
                cms.setActiveSubTab('playbook')
              })
            }
            onPublishConcept={(slug) => void cms.handlePublishConcept(slug)}
            onGraphChanged={() => {
              void cms.loadDomainGraph(cms.selectedDomain, selectedNode?.slug)
              if (cms.studio) void cms.studio.refreshDomains()
              onAuditTrigger?.()
            }}
            onFeedback={(msg, isErr) => {
              if (isErr) cms.reportError(msg)
              else cms.reportSuccess(msg)
            }}
          />
        </div>
      )}

      <CreateDomainModal
        isOpen={createDomainOpen}
        onClose={() => setCreateDomainOpen(false)}
        onCreate={cms.handleCreateDomain}
      />

      <DomainManageModal
        isOpen={manageDomainOpen}
        domain={selectedDomainObj}
        isPublished={selectedDomainPublished}
        onClose={() => setManageDomainOpen(false)}
        onUpdate={cms.handleUpdateDomain}
        onDeleteDraft={cms.handleDeleteDraftDomain}
      />

      <SafetyConfirmModal
        isOpen={confirmDeleteDomainOpen}
        variant="danger"
        title={`Xóa lĩnh vực nháp '${cms.selectedDomain}'?`}
        description="Toàn bộ các chủ đề nháp thuộc lĩnh vực này sẽ bị xóa vĩnh viễn khỏi cơ sở dữ liệu."
        confirmLabel="Xác nhận xóa lĩnh vực nháp"
        isSubmitting={cms.submitting}
        onCancel={() => setConfirmDeleteDomainOpen(false)}
        onConfirm={() => {
          setConfirmDeleteDomainOpen(false)
          void cms.handleDeleteDraftDomain(cms.selectedDomain)
        }}
      />

      <SafetyConfirmModal
        isOpen={Boolean(confirmUnpublishSlug)}
        variant="warning"
        title={`Chuyển chủ đề '${confirmUnpublishSlug ?? ''}' về trạng thái Nháp?`}
        description="Chủ đề sẽ bị ẩn khỏi trang Học tập (Learn) ngay lập tức cho đến khi bạn kiểm duyệt và xuất bản lại."
        confirmLabel="Xác nhận chuyển về Nháp"
        isSubmitting={cms.publishingConcept}
        onCancel={() => setConfirmUnpublishSlug(null)}
        onConfirm={() => {
          const slug = confirmUnpublishSlug
          setConfirmUnpublishSlug(null)
          if (slug) void cms.handleUnpublishConcept(slug)
        }}
      />

      <CreateConceptModal
        isOpen={createConceptOpen}
        domainSlug={cms.selectedDomain}
        existingSlugs={nodes.map((n) => n.slug)}
        onClose={() => setCreateConceptOpen(false)}
        onCreate={cms.handleAddNode}
        onSwitchToCopilot={() => setCopilotOpen(true)}
      />

      <AiAuthoringCopilotDrawer
        open={copilotOpen}
        domainSlug={cms.selectedDomain}
        selectedNode={
          selectedNode
            ? {
                slug: selectedNode.slug,
                title: selectedNode.title,
                lifecycle_status: selectedNode.lifecycle_status,
              }
            : null
        }
        selectedConceptSlug={selectedNode?.slug ?? null}
        onClose={() => setCopilotOpen(false)}
        onApplyDraft={(draft, mode, options) => cms.handleApplyCopilotDraft(draft, mode, options)}
      />

      <ConceptDeprecateModal
        isOpen={Boolean(confirmRemoveSlug)}
        domainSlug={cms.selectedDomain}
        conceptSlug={confirmRemoveSlug}
        isPersistedOnServer={Boolean(confirmRemoveSlug && serverSlugs.has(confirmRemoveSlug))}
        allNodes={nodes}
        onClose={() => setConfirmRemoveSlug(null)}
        onDeleteDraftConfirm={(slug) => {
          setUndoDeleteSnapshot({ domainSlug: cms.selectedDomain, slug, nodes: JSON.parse(JSON.stringify(nodes)) as EditableGraphNode[] })
          removeNode(slug)
        }}
        onDeprecated={(res) => {
          setUndoDeleteSnapshot(null)
          cms.reportSuccess(
            `Đã ngưng dùng (archived) '${res.concept_slug}' và nối lại cạnh (graph v${res.graph_version}).`,
          )
          void cms.loadDomainGraph(cms.selectedDomain, null)
          onAuditTrigger?.()
        }}
      />
    </section>
  )
}
