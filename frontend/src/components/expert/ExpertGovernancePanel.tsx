import { useCallback, useEffect, useState } from 'react'
import { Activity, Layers, ShieldCheck } from 'lucide-react'
import {
  apiExpertCreateGoalBlueprint,
  apiExpertDeleteGoalBlueprint,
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
import { getCached, invalidateCache, isCacheFresh, setCached } from '../../utils/backofficeCache'
import { InfoTooltip } from '../ui/InfoTooltip'
import { ReadinessMatrixTable } from './ReadinessMatrixTable'
import { ShadowTopologyCheckModal } from './ShadowTopologyCheckModal'

interface ExpertGovernancePanelProps {
  domainSlug: string
  mode?: 'readiness' | 'blueprints'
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
  mode,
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
  const [govView, setGovView] = useState<'readiness' | 'blueprints'>('readiness')
  const [localReadiness, setLocalReadiness] = useState<ExpertDomainReadinessResponse | null>(() =>
    externalReadiness !== undefined
      ? null
      : getCached<ExpertDomainReadinessResponse>(`cms-readiness:${domainSlug}`),
  )
  const [localLoading, setLocalLoading] = useState(
    () =>
      externalReadiness === undefined &&
      !getCached<ExpertDomainReadinessResponse>(`cms-readiness:${domainSlug}`),
  )
  const [publishing, setPublishing] = useState(false)
  const [blueprints, setBlueprints] = useState<ExpertGoalBlueprintItem[]>(
    () => getCached<ExpertGoalBlueprintItem[]>('cms-blueprints') ?? [],
  )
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

  const loadBlueprints = useCallback(async (force = false) => {
    const cached = !force ? getCached<ExpertGoalBlueprintItem[]>('cms-blueprints') : null
    if (cached) {
      setBlueprints(cached)
      if (isCacheFresh('cms-blueprints', 15_000)) return
    }
    try {
      const data = await apiExpertListGoalBlueprints()
      setCached('cms-blueprints', data.blueprints)
      setBlueprints(data.blueprints)
    } catch {
      if (!cached) setBlueprints([])
    }
  }, [])

  const activeGovView = mode ?? govView

  useEffect(() => {
    void loadLocalReadiness()
  }, [loadLocalReadiness])

  useEffect(() => {
    if (!mode || activeGovView === 'blueprints') {
      void loadBlueprints()
    }
  }, [mode, activeGovView, loadBlueprints])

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
    invalidateCache('cms-blueprints')
    await loadBlueprints(true)
  }

  const handleDeleteBlueprint = async (slug: string) => {
    await apiExpertDeleteGoalBlueprint(slug)
    onFeedback(`Đã xóa Goal Blueprint '${slug}'.`)
    invalidateCache('cms-blueprints')
    await loadBlueprints(true)
  }

  return (
    <div className="space-y-5" data-testid="expert-v5-governance-panel">
      {!mode && (
        <div
          role="tablist"
          aria-label="Phân khu Kiểm duyệt và Blueprints"
          className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-bright p-1 text-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeGovView === 'readiness'}
            data-testid="gov-submode-readiness"
            onClick={() => setGovView('readiness')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
              activeGovView === 'readiness'
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Kiểm duyệt 5 trụ cột ({domainSlug})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeGovView === 'blueprints'}
            data-testid="gov-submode-blueprints"
            onClick={() => setGovView('blueprints')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
              activeGovView === 'blueprints'
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Khuôn mẫu Mục tiêu SE (Toàn hệ thống)</span>
          </button>
        </div>
      )}

      {activeGovView === 'readiness' ? (
        <>
          <div className="pl-surface-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-surface-container-low border border-outline-variant text-primary flex items-center justify-center shrink-0">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <h3 className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                <span>Kiểm duyệt đủ 5 trụ cột &amp; An toàn RL ({domainSlug})</span>
                <InfoTooltip text="Mỗi chủ đề phải đủ Playbook + Sơ đồ DSL + 5 tầng Câu hỏi + Rubric + Engineering Lab trước khi mở lên Learn." />
              </h3>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleRunShadow()}
                data-testid="expert-open-shadow-check-btn"
                className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-bright hover:bg-surface-container-low text-on-surface transition-colors px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <Activity className="h-3.5 w-3.5 text-primary" />
                <span>Kiểm tra tương thích AI (30 kịch bản)</span>
              </button>
              <InfoTooltip
                text="Mô phỏng nhanh 30 lộ trình học viên trên cấu trúc DAG hiện tại bằng chính sách GNN-PPO đang chạy để kiểm tra tỷ lệ hợp lệ trước khi tái huấn luyện (chỉ đọc)."
                align="right"
              />
            </div>
          </div>

          <ReadinessMatrixTable
            readiness={readiness}
            loading={loadingReady}
            publishing={publishing}
            onPublish={() => void handlePublish()}
            onSelectConcept={onSelectConcept}
            onPublishConcept={onPublishConcept}
          />
        </>
      ) : (
        <div className="space-y-4">
          <GoalBlueprintEditor
            blueprints={blueprints}
            availableConcepts={nodes.map((n) => ({ slug: n.slug, title: n.title }))}
            allDomains={allDomains}
            allConcepts={allConcepts}
            currentDomainSlug={domainSlug}
            onSaveBlueprint={handleSaveBlueprint}
            onDeleteBlueprint={handleDeleteBlueprint}
          />
        </div>
      )}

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
