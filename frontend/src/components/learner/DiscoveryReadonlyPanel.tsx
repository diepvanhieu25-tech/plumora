import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import type { DiscoveryStatusResponse } from '../../api'
import { SlideActionButton } from '../ui/SlideActionButton'
import { SeCompetencyRadarChart } from './SeCompetencyRadarChart'

interface DiscoveryReadonlyPanelProps {
  profile: NonNullable<DiscoveryStatusResponse['profile']>
  completedAt: string | null
  onSkipToHub: () => void
  onOpenRoadmap: (domainSlug: string) => void
  onRequestSwitchGoal?: (domainSlug: string) => void
}

export function DiscoveryReadonlyPanel({
  profile,
  completedAt,
  onSkipToHub,
  onOpenRoadmap,
  onRequestSwitchGoal,
}: DiscoveryReadonlyPanelProps) {
  return (
    <div key="disc-readonly" className="space-y-5" data-testid="discovery-readonly-profile">
      <div className="rounded-3xl border border-primary/25 bg-primary-container/60 p-5 text-xs text-on-primary-container flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded-2xl bg-surface-bright text-primary flex items-center justify-center shrink-0">
            <CheckCircle className="w-5 h-5" weight="regular" aria-hidden="true" />
          </span>
          <div className="space-y-0.5">
            <p className="font-semibold text-sm text-on-surface">
              Hồ sơ Năng lực Đầu vào (Chỉ đọc — Đã hoàn thành Chẩn đoán)
            </p>
            <p className="text-on-surface-variant">
              Bài chẩn đoán đầu vào chỉ thực hiện 1 lần để giữ mốc xuất phát nhất quán
              {completedAt ? ` (hoàn tất ${new Date(completedAt).toLocaleDateString('vi-VN')})` : ''}.
            </p>
          </div>
        </div>
        <SlideActionButton variant="brand" onClick={onSkipToHub} className="px-5 py-2.5 text-xs shrink-0">
          Về Trung tâm Học tập
        </SlideActionButton>
      </div>

      <div className="pl-bento-shell p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7">
          <SeCompetencyRadarChart radar={profile.cluster_scores} />
        </div>
        <div className="lg:col-span-5 space-y-4 text-xs text-on-surface-variant">
          <h2 className="text-base sm:text-lg font-semibold text-on-surface">
            Tổng quan Năng lực 5 Cụm SE
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-surface-container-low/80 px-3.5 py-2.5">
              <span className="block text-[10px] text-outline">Cam kết học tập</span>
              <span className="font-mono text-sm font-semibold text-on-surface tabular-nums">
                {profile.weekly_minutes} phút/tuần
              </span>
            </div>
            <div className="rounded-2xl bg-surface-container-low/80 px-3.5 py-2.5">
              <span className="block text-[10px] text-outline">Câu chẩn đoán gốc</span>
              <span className="font-mono text-sm font-semibold text-on-surface tabular-nums">
                {profile.answered_count} câu
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-2 pt-1">
            {profile.recommended_blueprints.map((bp) => {
              const isSe = bp.path_mode === 'se_adaptive' || bp.slug === 'fresher-se-core'
              const targetSlug = isSe ? 'se_adaptive' : bp.primary_domain_slug
              return (
                <button
                  key={bp.slug}
                  type="button"
                  onClick={() =>
                    onRequestSwitchGoal
                      ? onRequestSwitchGoal(targetSlug)
                      : onOpenRoadmap(targetSlug)
                  }
                  className="inline-flex items-center justify-between gap-2 rounded-2xl border border-outline-variant bg-surface-bright px-4 py-2.5 text-xs font-semibold text-on-surface hover:border-brand cursor-pointer transition-colors"
                >
                  <span className="truncate">
                    {bp.title} ({bp.fit_score}%)
                  </span>
                  <ArrowRight className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
