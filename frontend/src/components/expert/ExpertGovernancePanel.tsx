import { useCallback, useEffect, useState } from 'react'
import { Activity, ShieldCheck } from 'lucide-react'
import {
  apiExpertCreateGoalBlueprint,
  apiExpertGetDomainReadiness,
  apiExpertListGoalBlueprints,
  apiExpertPublishDomain,
  apiExpertShadowTopologyCheck,
  apiExpertUpdateGoalBlueprint,
} from '../../api/expertApi'
import type {
  ExpertDomainReadinessResponse,
  ExpertGoalBlueprintItem,
  ExpertGoalBlueprintPayload,
  ExpertShadowCheckResponse,
} from '../../types/expert'
import { type CrossDomainConceptOption, GoalBlueprintEditor } from './GoalBlueprintEditor'
import { ReadinessMatrixTable } from './ReadinessMatrixTable'
import { ShadowTopologyCheckModal } from './ShadowTopologyCheckModal'

interface ExpertGovernancePanelProps {
  domainSlug: string
  nodes: Array<{ slug: string; title: string }>
  readiness?: ExpertDomainReadinessResponse | null
  loadingReadiness?: boolean
  onRefreshReadiness?: () => void
  allDomains?: Array<{ slug: string; title: string }>
  allConcepts?: CrossDomainConceptOption[]
  onSelectConcept: (slug: string) => void
  onPublishConcept?: (slug: string) => void
  onGraphChanged: () => void
  onFeedback: (msg: string, isError?: boolean) => void
}

export function ExpertGovernancePanel({
  domainSlug,
  nodes,
  readiness: externalReadiness,
  loadingReadiness: externalLoading,
  onRefreshReadiness,
  allDomains,
  allConcepts,
  onSelectConcept,
  onPublishConcept,
  onGraphChanged,
  onFeedback,
}: ExpertGovernancePanelProps) {
  const [localReadiness, setLocalReadiness] = useState<ExpertDomainReadinessResponse | null>(null)
  const [localLoading, setLocalLoading] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [blueprints, setBlueprints] = useState<ExpertGoalBlueprintItem[]>([])
  const [shadowOpen, setShadowOpen] = useState(false)
  const [shadowLoading, setShadowLoading] = useState(false)
  const [shadowResult, setShadowResult] = useState<ExpertShadowCheckResponse | null>(null)
  const [shadowError, setShadowError] = useState<string | null>(null)

  const usesExternalReadiness = externalReadiness !== undefined

  const loadLocalReadiness = useCallback(async () => {
    if (usesExternalReadiness) return
    setLocalLoading(true)
    try {
      const data = await apiExpertGetDomainReadiness(domainSlug)
      setLocalReadiness(data)
    } catch {
      setLocalReadiness(null)
    } finally {
      setLocalLoading(false)
    }
  }, [domainSlug, usesExternalReadiness])

  const loadBlueprints = useCallback(async () => {
    try {
      const data = await apiExpertListGoalBlueprints()
      setBlueprints(data.blueprints)
    } catch {
      setBlueprints([])
    }
  }, [])

  useEffect(() => {
    void loadLocalReadiness()
  }, [loadLocalReadiness])

  useEffect(() => {
    void loadBlueprints()
  }, [loadBlueprints])

  const readiness = usesExternalReadiness ? externalReadiness : localReadiness
  const loadingReady = usesExternalReadiness ? Boolean(externalLoading) : localLoading
  const handleRefresh = () => {
    if (onRefreshReadiness) onRefreshReadiness()
    else void loadLocalReadiness()
  }

  const handlePublish = async () => {
    setPublishing(true)
    try {
      const res = await apiExpertPublishDomain(domainSlug)
      onFeedback(`Đã xuất bản toàn ngành '${res.domain_slug}' (graph v${res.graph_version}) lên web Learn.`)
      handleRefresh()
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

  return (
    <div className="space-y-5" data-testid="expert-v5-governance-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-bright px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary-container text-primary flex items-center justify-center shrink-0">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-on-surface">
              Kiểm duyệt đủ 5 trụ cột &amp; An toàn RL ({domainSlug})
            </h3>
            <p className="text-[11px] text-outline">
              Mỗi chủ đề phải đủ Playbook + Sơ đồ DSL + 5 tầng Câu hỏi + Rubric + Engineering Lab mới được mở lên Learn.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleRunShadow()}
          data-testid="expert-open-shadow-check-btn"
          className="inline-flex items-center gap-1.5 rounded-xl pl-btn-tactile-ghost px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
        >
          <Activity className="h-3.5 w-3.5 text-primary" />
          <span>Shadow Topology Check (30 ep)</span>
        </button>
      </div>

      <ReadinessMatrixTable
        readiness={readiness}
        loading={loadingReady}
        publishing={publishing}
        onRefresh={handleRefresh}
        onPublish={() => void handlePublish()}
        onSelectConcept={onSelectConcept}
        onPublishConcept={onPublishConcept}
      />

      <GoalBlueprintEditor
        blueprints={blueprints}
        availableConcepts={nodes.map((n) => ({ slug: n.slug, title: n.title }))}
        allDomains={allDomains}
        allConcepts={allConcepts}
        currentDomainSlug={domainSlug}
        onSaveBlueprint={handleSaveBlueprint}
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
