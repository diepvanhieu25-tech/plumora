import { ArrowRight, CheckCircle2, Lock } from 'lucide-react'
import type { DomainRoadmapNode, ToastType } from '../../types'
import { getClusterDisplayName } from '../../utils/learningUiFormatters'
import { SE_CLUSTER_ORDER, type SeClusterKey } from '../../utils/seAdaptiveRoadmapHelpers'

interface SeRoadmapClusterTabsProps {
  activeCluster: SeClusterKey
  coreDone: number
  coreTotal: number
  coreRemaining: number
  isPhase2Locked: boolean
  isActiveClusterDone: boolean
  preferredClusterSlug?: string | null
  nextIncompleteCluster: (typeof SE_CLUSTER_ORDER)[number] | null
  clusterNodes: Record<(typeof SE_CLUSTER_ORDER)[number], DomainRoadmapNode[]>
  onSelectCluster: (cluster: SeClusterKey) => void
  onPinFocusCluster?: (clusterSlug: string) => void
  onNotify?: (message: string, type?: ToastType) => void
}

export function SeRoadmapClusterTabs({
  activeCluster,
  coreDone,
  coreTotal,
  coreRemaining,
  isPhase2Locked,
  isActiveClusterDone,
  preferredClusterSlug = null,
  nextIncompleteCluster,
  clusterNodes,
  onSelectCluster,
  onPinFocusCluster,
  onNotify,
}: SeRoadmapClusterTabsProps) {
  return (
    <>
      <div className="space-y-2">
        <div
          data-testid="se-cluster-switcher"
          role="tablist"
          aria-label="Chọn nhánh trong lộ trình SE Toàn diện"
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCluster === 'core'}
            data-testid="se-cluster-tab-core"
            onClick={() => {
              if (activeCluster !== 'core') onSelectCluster('core')
            }}
            className={`pl-press px-3.5 py-2 rounded-full text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
              activeCluster === 'core'
                ? 'bg-brand text-on-brand border-brand'
                : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:border-brand hover:text-on-surface'
            }`}
          >
            Trục nền Core ({coreDone}/{coreTotal})
          </button>
          {SE_CLUSTER_ORDER.map((cSlug) => {
            const items = clusterNodes[cSlug]
            const done = items.filter((n) =>
              n.has_code_challenge ? n.depth_level_norm >= 1.0 : n.depth_level_norm >= 0.75,
            ).length
            const active = activeCluster === cSlug
            const locked = Boolean(isPhase2Locked)
            return (
              <button
                key={cSlug}
                type="button"
                role="tab"
                aria-selected={active}
                aria-disabled={locked || undefined}
                aria-describedby={locked ? 'se-phase2-lock-hint' : undefined}
                data-locked={locked ? 'true' : undefined}
                data-testid={`se-cluster-tab-${cSlug}`}
                onClick={() => {
                  if (locked) {
                    onNotify?.(
                      `Hoàn thành thêm ${coreRemaining} chủ đề Core Spine để mở khóa nhánh ${getClusterDisplayName(cSlug)}.`,
                      'info',
                    )
                    return
                  }
                  if (activeCluster !== cSlug) onSelectCluster(cSlug)
                }}
                className={`pl-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap ${
                  locked
                    ? 'bg-surface-container-low/60 text-outline border-outline-variant/60 opacity-75 cursor-pointer'
                    : active
                      ? 'bg-brand text-on-brand border-brand cursor-pointer'
                      : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:border-brand hover:text-on-surface cursor-pointer'
                }`}
              >
                {locked && <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />}
                <span>
                  {getClusterDisplayName(cSlug)} ({done}/{items.length})
                  {preferredClusterSlug === cSlug ? ' · Ưu tiên' : ''}
                </span>
              </button>
            )
          })}
        </div>
        {!isPhase2Locked && activeCluster !== 'core' && !isActiveClusterDone && onPinFocusCluster && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-on-surface-variant">
              {preferredClusterSlug === activeCluster
                ? `Đang ưu tiên đào sâu nhánh ${getClusterDisplayName(activeCluster)} — khi hoàn thành 100% sẽ tự chuyển sang nhánh tiếp theo tới đủ 33 chủ đề.`
                : `Đang xem nhánh ${getClusterDisplayName(activeCluster)} trong SE Toàn diện.`}
            </span>
            {preferredClusterSlug !== activeCluster && (
              <button
                type="button"
                data-testid={`se-pin-focus-${activeCluster}`}
                onClick={() => onPinFocusCluster(activeCluster)}
                className="px-3 py-1 rounded-full border border-brand/40 bg-primary-container/50 hover:bg-primary-container text-on-primary-container font-semibold cursor-pointer transition-colors"
              >
                Ưu tiên học nhánh này trước
              </button>
            )}
          </div>
        )}
        {isPhase2Locked && (
          <p id="se-phase2-lock-hint" className="text-[11px] text-on-surface-variant">
            Hoàn thành {coreTotal}/{coreTotal} chủ đề Core Spine (còn {coreRemaining} bài) để mở khóa 5 nhánh chuyên sâu Pha 2.
          </p>
        )}
      </div>

      {isActiveClusterDone && (
        <div
          data-testid="se-cluster-completed-banner"
          className="rounded-2xl border border-primary/35 bg-primary-container/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <span className="inline-flex items-center gap-2 font-semibold text-on-primary-container">
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span>
              Chúc mừng! Bạn đã hoàn thành 100% cụm {getClusterDisplayName(activeCluster)}.
            </span>
          </span>
          {nextIncompleteCluster && (
            <button
              type="button"
              data-testid="se-cluster-next-incomplete-btn"
              onClick={() => {
                onSelectCluster(nextIncompleteCluster)
                onPinFocusCluster?.(nextIncompleteCluster)
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-brand hover:bg-brand-deep text-on-brand font-semibold cursor-pointer transition-colors"
            >
              <span>Sang cụm {getClusterDisplayName(nextIncompleteCluster)}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </>
  )
}
