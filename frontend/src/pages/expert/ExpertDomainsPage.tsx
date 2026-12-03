import { useState } from 'react'
import { Code2, Cpu, FileQuestion, GitBranch, ShieldCheck } from 'lucide-react'
import { AiAuthoringCopilotDrawer } from '../../components/expert/AiAuthoringCopilotDrawer'
import { CmsAuditSummaryStrip } from '../../components/expert/CmsAuditSummaryStrip'
import { CreateConceptModal, CreateDomainModal } from '../../components/expert/CmsCreateModals'
import { DiagramDslEditor } from '../../components/expert/DiagramDslEditor'
import { ExpertDagCanvas } from '../../components/expert/ExpertDagCanvas'
import { ExpertDomainsToolbar } from '../../components/expert/ExpertDomainsToolbar'
import { ExpertGovernancePanel } from '../../components/expert/ExpertGovernancePanel'
import { ExpertNodeInspectorPanel } from '../../components/expert/ExpertNodeInspectorPanel'
import { SafetyConfirmModal } from '../../components/ui/SafetyConfirmModal'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { SubTabBar } from '../../components/ui/SubTabBar'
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
  const [createConceptOpen, setCreateConceptOpen] = useState(false)
  const [confirmRemoveSlug, setConfirmRemoveSlug] = useState<string | null>(null)

  const cms = useExpertCmsWorkspace({
    initialTab,
    onNavigate,
    onNotify,
    onAuditTrigger,
  })
  const {
    nodes,
    serverSlugs,
    selectedNode,
    allEdges,
    outDegreeMap,
    cycleAnalysis,
    isDirty,
    removeNode,
    updateNode,
    togglePrereq,
    discardChanges,
  } = cms.editor

  return (
    <section className="w-full space-y-5 text-on-surface" data-testid="scr15-expert-domains">
      <ExpertDomainsToolbar
        domains={cms.domains}
        selectedDomain={cms.selectedDomain}
        graphVersion={cms.graphVersion}
        nodesCount={nodes.length}
        edgesCount={allEdges.length}
        sharedNodesCount={cms.sharedNodesCount}
        loadingGraph={cms.loadingGraph}
        submitting={cms.submitting}
        isDirty={isDirty}
        cycleAnalysis={cycleAnalysis}
        onSelectDomain={cms.handleSelectDomain}
        onOpenCopilot={() => setCopilotOpen(true)}
        onDiscardChanges={discardChanges}
        onSaveGraph={() => void cms.handleSaveGraph()}
        onOpenCreateDomain={() => setCreateDomainOpen(true)}
      />

      <CmsAuditSummaryStrip
        readiness={cms.readiness}
        onJumpToConcept={(slug) => {
          cms.handleSelectNode(slug)
          cms.setActiveSubTab('graph')
          cms.setInspectorTab('lesson')
        }}
        onOpenGovernance={() => cms.setActiveSubTab('governance')}
      />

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

      <SubTabBar<StudioSubTab>
        activeTab={cms.activeSubTab}
        onChange={(tab) => {
          cms.setActiveSubTab(tab)
          if (tab === 'questions') onNavigate('expert_questions')
          else if (tab === 'code') onNavigate('expert_code')
          else onNavigate('expert_domains')
        }}
        ariaLabel="Phân khu Quản lý Học liệu CMS"
        tabs={[
          {
            id: 'graph',
            label: 'Đồ thị & Bài giảng',
            badge: nodes.length,
            testId: 'expert-subtab-graph',
            icon: <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />,
          },
          {
            id: 'diagram',
            label: 'Sơ đồ Động (DSL)',
            badge: selectedNode?.diagram_dsl_json ? 'Có DSL' : 'Trống',
            testId: 'expert-subtab-diagram',
            icon: <Cpu className="w-3.5 h-3.5" aria-hidden="true" />,
          },
          {
            id: 'questions',
            label: 'Câu hỏi 5 Tầng',
            testId: 'expert-subtab-questions',
            icon: <FileQuestion className="w-3.5 h-3.5" aria-hidden="true" />,
          },
          {
            id: 'code',
            label: 'Bài tập Code Lab',
            testId: 'expert-subtab-code',
            icon: <Code2 className="w-3.5 h-3.5" aria-hidden="true" />,
          },
          {
            id: 'governance',
            label: 'Kiểm duyệt & Blueprints',
            badge: cms.readiness
              ? `${cms.readiness.ready_nodes_count}/${cms.readiness.total_active_nodes}`
              : undefined,
            testId: 'expert-subtab-governance',
            icon: <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />,
          },
        ]}
      />

      {cms.activeSubTab === 'graph' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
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
            inspectorTab={cms.inspectorTab}
            onInspectorTabChange={cms.setInspectorTab}
            onOpenDiagramTab={() => cms.setActiveSubTab('diagram')}
            onPublishConcept={(slug) => void cms.handlePublishConcept(slug)}
            onUnpublishConcept={(slug) => void cms.handleUnpublishConcept(slug)}
            savingPlaybook={cms.savingPlaybook}
            onQuickSavePlaybook={(slug, md) => void cms.handleQuickSavePlaybook(slug, md)}
            onUpdateNode={updateNode}
            onTogglePrereq={togglePrereq}
            onRequestRemoveNode={setConfirmRemoveSlug}
            onNavigate={cms.handleCmsNavigate}
          />
        </div>
      )}

      {cms.activeSubTab === 'diagram' &&
        (selectedNode ? (
          <DiagramDslEditor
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
                `Đã lưu Sơ đồ DSL vào bản nháp '${slug}'. Bấm 'Lưu bản nháp Đồ thị' để đồng bộ lên máy chủ.`,
              )
            }}
          />
        ) : (
          <div className="rounded-xl border border-dashed border-outline-variant bg-surface-bright p-8 text-center text-xs text-outline">
            Lĩnh vực chưa có khái niệm nào. Hãy bấm <strong>Thêm chủ đề</strong> hoặc dùng{' '}
            <strong>AI Copilot Draft</strong>.
          </div>
        ))}

      {cms.activeSubTab === 'questions' && (
        <ExpertQuestionsPage
          embedded
          onNavigate={cms.handleCmsNavigate}
          onNotify={onNotify}
          onDataMutated={cms.notifyMutated}
        />
      )}

      {cms.activeSubTab === 'code' && (
        <ExpertCodeChallengesPage
          embedded
          onNavigate={cms.handleCmsNavigate}
          onNotify={onNotify}
          onDataMutated={cms.notifyMutated}
        />
      )}

      {cms.activeSubTab === 'governance' && (
        <ExpertGovernancePanel
          domainSlug={cms.selectedDomain}
          nodes={nodes}
          readiness={cms.readiness}
          loadingReadiness={cms.loadingReadiness}
          onRefreshReadiness={() => {
            void cms.loadReadiness(cms.selectedDomain)
            onAuditTrigger?.()
          }}
          allDomains={cms.domains.map((d) => ({ slug: d.slug, title: d.title }))}
          allConcepts={cms.allConcepts}
          onSelectConcept={(slug) => {
            cms.handleSelectNode(slug)
            cms.setActiveSubTab('graph')
            cms.setInspectorTab('lesson')
          }}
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
      )}

      <CreateDomainModal
        isOpen={createDomainOpen}
        onClose={() => setCreateDomainOpen(false)}
        onCreate={cms.handleCreateDomain}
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
        selectedConceptSlug={selectedNode?.slug ?? null}
        onClose={() => setCopilotOpen(false)}
        onApplyDraft={(draft, mode, options) => void cms.handleApplyCopilotDraft(draft, mode, options)}
      />

      <SafetyConfirmModal
        isOpen={Boolean(confirmRemoveSlug)}
        variant="danger"
        title="Xác nhận xóa khái niệm khỏi đồ thị"
        description={`Khái niệm '${confirmRemoveSlug ?? ''}' và các cạnh tiên quyết liên kết sẽ bị gỡ khỏi bản nháp đồ thị.`}
        confirmLabel="Xác nhận xóa"
        onCancel={() => setConfirmRemoveSlug(null)}
        onConfirm={() => {
          if (confirmRemoveSlug) removeNode(confirmRemoveSlug)
          setConfirmRemoveSlug(null)
        }}
      />
    </section>
  )
}
