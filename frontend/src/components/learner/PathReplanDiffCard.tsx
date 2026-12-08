import { useState } from 'react'
import { CheckCircle2, Compass, RotateCcw, Target } from 'lucide-react'
import { apiPutLearningPath } from '../../api'
import type { DomainRoadmapNode, UserLearningPathResponse } from '../../types'

interface PathReplanDiffCardProps {
  domainSlug: string
  learningPath: UserLearningPathResponse | null
  nodes: DomainRoadmapNode[]
  onPathUpdated: (next: UserLearningPathResponse) => void
}

export function PathReplanDiffCard({
  domainSlug,
  learningPath,
  nodes,
  onPathUpdated,
}: PathReplanDiffCardProps) {
  const [selectedTarget, setSelectedTarget] = useState<string>(
    learningPath?.target_concept_slugs[0] ?? '',
  )
  const [confirmPendingTarget, setConfirmPendingTarget] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const tierHighNodes = nodes.filter((n) => n.tier >= 3)
  const targetOptions = tierHighNodes.length > 0 ? tierHighNodes : nodes

  async function executeSaveTarget(targetSlug: string) {
    setSaving(true)
    setErr(null)
    try {
      const updated = await apiPutLearningPath(domainSlug, {
        goal_type: targetSlug ? 'target_concept' : 'full_domain',
        target_concept_slugs: targetSlug ? [targetSlug] : [],
        weekly_minutes: learningPath?.weekly_minutes ?? 180,
      })
      setConfirmPendingTarget(null)
      onPathUpdated(updated)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không thể cập nhật mục tiêu lộ trình')
    } finally {
      setSaving(false)
    }
  }

  function handleRequestSaveTarget(targetSlug: string) {
    if (learningPath?.goal_blueprint_slug) {
      setConfirmPendingTarget(targetSlug)
      return
    }
    void executeSaveTarget(targetSlug)
  }

  const isTargeted = learningPath?.goal_type === 'target_concept'
  const subgraphCount = learningPath?.goal_subgraph_slugs.length ?? nodes.length

  return (
    <div
      data-testid="path-replan-diff-card"
      className="bg-white rounded-xl p-4 sm:p-5 border border-outline-variant space-y-3"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary-container text-primary flex items-center justify-center shrink-0 mt-0.5">
            <Target className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-headline font-bold text-on-surface">
                Mục tiêu Lộ trình Cá nhân
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-surface-container text-[11px] font-mono font-bold text-primary">
                {isTargeted
                  ? `Nhánh mục tiêu: ${subgraphCount}/${nodes.length} chủ đề`
                  : `Toàn bộ cụm: ${nodes.length} chủ đề`}
              </span>
            </div>
            <p className="text-xs text-on-surface-variant">
              AI RL chỉ ưu tiên tối ưu các chủ đề nằm trên nhánh mục tiêu của bạn (Goal-Conditioned Subgraph).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Chọn chủ đề đích"
            value={selectedTarget}
            onChange={(e) => setSelectedTarget(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-outline-variant bg-surface-container-low text-xs font-medium text-on-surface max-w-[240px]"
          >
            <option value="">Toàn bộ chuyên ngành ({nodes.length} chủ đề)</option>
            {targetOptions.map((n) => (
              <option key={n.slug} value={n.slug}>
                Đích: {n.title} (Tầng {n.tier})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleRequestSaveTarget(selectedTarget)}
            data-testid="save-goal-target-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors"
          >
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{saving ? 'Đang cập nhật...' : 'Áp dụng mục tiêu'}</span>
          </button>

          {isTargeted && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setSelectedTarget('')
                handleRequestSaveTarget('')
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface-variant cursor-pointer"
              title="Quay lại toàn bộ chuyên ngành"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mặc định</span>
            </button>
          )}
        </div>
      </div>

      {confirmPendingTarget !== null && (
        <div
          data-testid="confirm-override-blueprint-box"
          className="rounded-xl border border-tertiary-fixed/45 bg-tertiary-container/80 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-on-tertiary-container"
        >
          <span>
            Bạn đang theo Blueprint <strong>{learningPath?.goal_blueprint_slug}</strong>. Thay đổi
            này sẽ chuyển sang nhánh tùy chỉnh (Mastery đã đạt vẫn giữ nguyên).
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmPendingTarget(null)}
              className="rounded-lg border border-tertiary-fixed bg-surface-bright px-2.5 py-1 font-semibold text-on-tertiary-container cursor-pointer"
            >
              Giữ Blueprint
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void executeSaveTarget(confirmPendingTarget)}
              data-testid="confirm-override-blueprint-btn"
              className="rounded-lg bg-tertiary hover:bg-tertiary-dim px-3 py-1 font-bold text-on-tertiary cursor-pointer disabled:opacity-50"
            >
              Xác nhận đổi nhánh
            </button>
          </div>
        </div>
      )}

      {learningPath && (
        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-surface-container text-xs text-on-surface-variant">
          <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
            <CheckCircle2 className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            Tiến độ mục tiêu:{' '}
            <strong className="font-mono text-primary">{learningPath.progress_pct}%</strong> (
            {learningPath.goal_nodes_mastered}/{learningPath.goal_nodes_total} Làm chủ)
          </span>
          <span>Quỹ thời gian: {learningPath.weekly_minutes} phút/tuần</span>
        </div>
      )}

      {err && <p className="text-xs text-error font-medium">{err}</p>}
    </div>
  )
}
