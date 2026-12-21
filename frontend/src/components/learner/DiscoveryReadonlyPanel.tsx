import { ArrowRight } from 'lucide-react'
import type { DiscoveryStatusResponse } from '../../api'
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
      <div className="rounded-xl border border-primary-fixed bg-primary-container/70 p-4 text-xs text-on-primary-container flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="font-semibold text-sm">
            Hồ sơ Năng lực Đầu vào (Chỉ đọc — Đã hoàn thành Chẩn đoán)
          </p>
          <p>
            Bài chẩn đoán đầu vào chỉ thực hiện 1 lần để giữ mốc xuất phát nhất quán
            {completedAt ? ` (hoàn tất ${new Date(completedAt).toLocaleDateString('vi-VN')})` : ''}.
          </p>
        </div>
        <button
          type="button"
          onClick={onSkipToHub}
          className="rounded-lg bg-primary hover:bg-primary-dim text-on-primary transition-colors px-4 py-2 text-xs font-semibold cursor-pointer"
        >
          Về Trung tâm Học tập
        </button>
      </div>

      <div className="bg-surface-bright rounded-xl border border-outline-variant p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7">
          <SeCompetencyRadarChart radar={profile.cluster_scores} />
        </div>
        <div className="lg:col-span-5 space-y-3 text-xs text-on-surface-variant">
          <h2 className="text-base font-semibold text-on-surface">Tổng quan Năng lực 5 Cụm SE</h2>
          <p>
            Quỹ thời gian cam kết:{' '}
            <strong className="text-on-surface">{profile.weekly_minutes} phút/tuần</strong> · Đã trả lời{' '}
            <strong className="text-on-surface">{profile.answered_count}</strong> câu chẩn đoán gốc.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {profile.recommended_blueprints.map((bp) => (
              <button
                key={bp.slug}
                type="button"
                onClick={() =>
                  onRequestSwitchGoal
                    ? onRequestSwitchGoal(bp.primary_domain_slug)
                    : onOpenRoadmap(bp.primary_domain_slug)
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs font-semibold text-on-surface hover:border-secondary cursor-pointer transition-colors"
              >
                <span>
                  {bp.title} ({bp.fit_score}%)
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-secondary" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
