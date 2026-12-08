import { Lock, Target } from 'lucide-react'

interface RoadmapGoalLockBannerProps {
  activeDomainSlug: string
  domainTitle: string
  onBackToHub: () => void
  onRequestSwitchGoal: () => void
}

export function RoadmapGoalLockBanner({
  activeDomainSlug,
  domainTitle,
  onBackToHub,
  onRequestSwitchGoal,
}: RoadmapGoalLockBannerProps) {
  return (
    <div
      data-testid="roadmap-goal-locked-banner"
      className="rounded-xl border-2 border-ai-sunlit-border/60 bg-ai-sunlit-bg/85 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-xl bg-tertiary text-white flex items-center justify-center shrink-0 mt-0.5">
          <Lock className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="space-y-1 text-xs sm:text-sm">
          <p className="font-semibold text-on-surface">
            Chuyên ngành này đang khóa (ngoài mục tiêu chính hiện tại: {activeDomainSlug})
          </p>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            Để tránh học lan man, hệ thống yêu cầu bạn xác nhận đổi mục tiêu chính sang{' '}
            <strong>{domainTitle}</strong> trước khi bắt đầu học mới tại đây. Mọi điểm Mastery và lịch ôn Ebbinghaus cũ đều được bảo toàn.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onBackToHub}
          className="px-3.5 py-2 rounded-lg bg-surface-bright hover:bg-surface-container-low text-on-surface border border-outline-variant transition-colors text-xs font-semibold cursor-pointer"
        >
          Về mục tiêu đang học
        </button>
        <button
          type="button"
          onClick={onRequestSwitchGoal}
          data-testid="roadmap-switch-goal-btn"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary hover:bg-primary-dim text-on-primary transition-colors text-xs font-semibold cursor-pointer"
        >
          <Target className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Đổi mục tiêu sang ngành này</span>
        </button>
      </div>
    </div>
  )
}
