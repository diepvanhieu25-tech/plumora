import { useCallback, useEffect, useState } from 'react'
import { Activity, Bot } from 'lucide-react'
import {
  apiExpertCreateGoalBlueprint,
  apiExpertGetDomainReadiness,
  apiExpertListGoalBlueprints,
  apiExpertPatchDiagram,
  apiExpertPublishDomain,
  apiExpertShadowTopologyCheck,
  apiExpertUpdateGoalBlueprint,
} from '../../api/expertApi'
import type {
  ExpertCopilotDraftResponse,
  ExpertDomainReadinessResponse,
  ExpertGoalBlueprintItem,
  ExpertGoalBlueprintPayload,
  ExpertShadowCheckResponse,
} from '../../types/expert'
import { AiAuthoringCopilotDrawer } from './AiAuthoringCopilotDrawer'
import { DiagramDslEditor } from './DiagramDslEditor'
import { GoalBlueprintEditor } from './GoalBlueprintEditor'
import { ReadinessMatrixTable } from './ReadinessMatrixTable'
import { ShadowTopologyCheckModal } from './ShadowTopologyCheckModal'

interface ExpertGovernancePanelProps {
  domainSlug: string
  nodes: Array<{ slug: string; title: string; diagram_dsl_json?: Record<string, unknown> | null }>
  selectedConceptSlug: string
  onSelectConcept: (slug: string) => void
  onGraphChanged: () => void
  onApplyCopilotDraft: (draft: ExpertCopilotDraftResponse['draft']) => void
  onFeedback: (msg: string, isError?: boolean) => void
}

export function ExpertGovernancePanel({
  domainSlug,
  nodes,
  selectedConceptSlug,
  onSelectConcept,
  onGraphChanged,
  onApplyCopilotDraft,
  onFeedback,
}: ExpertGovernancePanelProps) {
  const [activeTab, setActiveTab] = useState<'readiness' | 'blueprints' | 'diagram'>('readiness')
  const [readiness, setReadiness] = useState<ExpertDomainReadinessResponse | null>(null)
  const [loadingReady, setLoadingReady] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [blueprints, setBlueprints] = useState<ExpertGoalBlueprintItem[]>([])
  const [copilotOpen, setCopilotOpen] = useState(false)
  const [shadowOpen, setShadowOpen] = useState(false)
  const [shadowLoading, setShadowLoading] = useState(false)
  const [shadowResult, setShadowResult] = useState<ExpertShadowCheckResponse | null>(null)
  const [shadowError, setShadowError] = useState<string | null>(null)

  const loadReadiness = useCallback(async () => {
    setLoadingReady(true)
    try {
      const data = await apiExpertGetDomainReadiness(domainSlug)
      setReadiness(data)
    } catch {
      setReadiness(null)
    } finally {
      setLoadingReady(false)
    }
  }, [domainSlug])

  const loadBlueprints = useCallback(async () => {
    try {
      const data = await apiExpertListGoalBlueprints()
      setBlueprints(data.blueprints)
    } catch {
      setBlueprints([])
    }
  }, [])

  useEffect(() => {
    void loadReadiness()
    void loadBlueprints()
  }, [loadReadiness, loadBlueprints])

  const handlePublish = async () => {
    setPublishing(true)
    try {
      const res = await apiExpertPublishDomain(domainSlug)
      onFeedback(`Đã xuất bản lĩnh vực ${res.domain_slug} (graph v${res.graph_version}).`)
      await loadReadiness()
      onGraphChanged()
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Chưa đủ điều kiện xuất bản', true)
    } finally {
      setPublishing(false)
    }
  }

  const handleRunShadow = async () => {
    setShadowOpen(true)
    setShadowLoading(true)
    setShadowError(null)
    try {
      const res = await apiExpertShadowTopologyCheck(domainSlug, 30)
      setShadowResult(res)
    } catch (err) {
      setShadowError(err instanceof Error ? err.message : 'Lỗi chạy Shadow Topology Check')
    } finally {
      setShadowLoading(false)
    }
  }

  const handleSaveBlueprint = async (payload: ExpertGoalBlueprintPayload, isEdit: boolean) => {
    if (isEdit) {
      await apiExpertUpdateGoalBlueprint(payload.slug, payload)
      onFeedback(`Đã cập nhật Goal Blueprint '${payload.title}'.`)
    } else {
      await apiExpertCreateGoalBlueprint(payload)
      onFeedback(`Đã tạo Goal Blueprint '${payload.title}'.`)
    }
    await loadBlueprints()
  }

  const handleSaveDiagram = async (conceptSlug: string, dsl: Record<string, unknown>) => {
    await apiExpertPatchDiagram(conceptSlug, dsl)
    onFeedback(`Đã lưu Sơ đồ Kiến trúc Động cho '${conceptSlug}'.`)
    await loadReadiness()
    onGraphChanged()
  }

  const selectedNode = nodes.find((n) => n.slug === selectedConceptSlug) ?? nodes[0]

  return (
    <div className="space-y-4" data-testid="expert-v5-governance-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-outline-variant bg-surface-bright px-4 py-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'readiness', label: 'Readiness & Xuất bản' },
            { id: 'blueprints', label: `Goal Blueprints (${blueprints.length})` },
            { id: 'diagram', label: 'Sơ đồ Động (DSL)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as 'readiness' | 'blueprints' | 'diagram')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleRunShadow()}
            data-testid="expert-open-shadow-check-btn"
            className="inline-flex items-center gap-1.5 rounded-xl pl-btn-tactile-ghost px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <Activity className="h-3.5 w-3.5 text-primary" />
            Shadow Topology Check
          </button>
          <button
            type="button"
            onClick={() => setCopilotOpen(true)}
            data-testid="expert-open-copilot-btn"
            className="inline-flex items-center gap-1.5 rounded-xl pl-btn-tactile px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            <Bot className="h-3.5 w-3.5" />
            AI Copilot Draft
          </button>
        </div>
      </div>

      {activeTab === 'readiness' && (
        <ReadinessMatrixTable
          readiness={readiness}
          loading={loadingReady}
          publishing={publishing}
          onRefresh={() => void loadReadiness()}
          onPublish={() => void handlePublish()}
          onSelectConcept={onSelectConcept}
        />
      )}

      {activeTab === 'blueprints' && (
        <GoalBlueprintEditor
          blueprints={blueprints}
          availableConcepts={nodes.map((n) => ({ slug: n.slug, title: n.title }))}
          currentDomainSlug={domainSlug}
          onSaveBlueprint={handleSaveBlueprint}
        />
      )}

      {activeTab === 'diagram' && selectedNode && (
        <DiagramDslEditor
          conceptSlug={selectedNode.slug}
          initialDsl={selectedNode.diagram_dsl_json}
          onSaveDiagram={handleSaveDiagram}
        />
      )}

      <AiAuthoringCopilotDrawer
        open={copilotOpen}
        domainSlug={domainSlug}
        onClose={() => setCopilotOpen(false)}
        onApplyDraft={onApplyCopilotDraft}
      />

      <ShadowTopologyCheckModal
        open={shadowOpen}
        loading={shadowLoading}
        result={shadowResult}
        error={shadowError}
        onClose={() => setShadowOpen(false)}
        onRunAgain={() => void handleRunShadow()}
      />
    </div>
  )
}
