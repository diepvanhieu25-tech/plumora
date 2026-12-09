import { AlertTriangle, ArrowRight, CheckCircle2, Compass, ShieldCheck } from 'lucide-react'
import type { PlacementInitializedNode } from '../../types'
import { AdaptiveNextStepCard } from './AdaptiveNextStepCard'
import { SeCompetencyRadarChart } from './SeCompetencyRadarChart'

interface PlacementLockedCardProps {
  domainSlug: string
  lockMessage: string
  onFinished: (domainSlug: string) => void
  onBack: () => void
}

export function PlacementLockedCard({
  domainSlug,
  lockMessage,
  onFinished,
  onBack,
}: PlacementLockedCardProps) {
  return (
    <div
      data-testid="placement-locked-card"
      className="p-6 rounded-xl bg-primary-container/70 border border-primary-fixed space-y-4"
    >
      <div className="flex items-start gap-3">
        <CheckCircle2 className="w-6 h-6 text-primary shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-on-surface">
            Đã hoàn thành Định vị Năng lực Chuyên ngành
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">{lockMessage}</p>
          <p className="text-xs text-outline">
            Mỗi chuyên ngành chỉ thực hiện định vị một lần để giữ nguyên tính nhất quán của hồ sơ
            năng lực. Hãy tiếp tục học và làm Kiểm tra 5 tầng ngay trên lộ trình.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => onFinished(domainSlug)}
          data-testid="placement-locked-roadmap-btn"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary hover:bg-primary-dim text-on-primary transition-colors text-xs font-semibold cursor-pointer"
        >
          <span>Mở Lộ trình học tập</span>
          <ArrowRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2.5 rounded-lg bg-surface-bright hover:bg-surface-container-low text-on-surface border border-outline-variant transition-colors text-xs font-medium cursor-pointer"
        >
          Về Trung tâm Học tập
        </button>
      </div>
    </div>
  )
}

interface PlacementResultSummaryProps {
  domainSlug: string
  initializedNodes: PlacementInitializedNode[]
  seRadar: Record<string, number>
  onFinished: (domainSlug: string) => void
}

export function PlacementResultSummary({
  domainSlug,
  initializedNodes,
  seRadar,
  onFinished,
}: PlacementResultSummaryProps) {
  return (
    <div key="placement-completed" className="pl-step-enter space-y-5" role="status" aria-live="polite">
      {initializedNodes.some((n) => n.depth_level_norm >= 0.5) ? (
        <div className="p-4 rounded-xl bg-primary-container/35 border border-primary/30 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-base font-headline font-semibold text-on-primary-container">
              Đã hoàn tất định vị năng lực đầu vào
            </h2>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Các chủ đề bạn đã vượt qua định vị được khởi tạo ở mức <strong>Vận dụng (50%)</strong> và
              tự động mở khóa các nhánh tiếp theo trên lộ trình. Để đạt <strong>100% Nắm vững</strong> và
              mở Engineering Lab, bạn sẽ làm Kiểm tra Đào sâu 5 tầng cho từng chủ đề.
            </p>
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-ai-sunlit-bg border border-ai-sunlit-border/40 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-tertiary shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-base font-headline font-bold text-ai-sunlit-text">
              Sẵn sàng bắt đầu từ nền tảng Tầng 1
            </h2>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Bạn sẽ bắt đầu lộ trình từ các chủ đề nền tảng Tầng 1 để xây dựng kiến thức vững chắc
              ngay từ đầu.
            </p>
          </div>
        </div>
      )}

      {initializedNodes.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-on-surface-variant">
            Các chủ đề đã được đánh giá ({initializedNodes.length})
          </h3>
          {initializedNodes.map((n) => (
            <div
              key={n.concept_slug}
              className="flex items-center justify-between p-3.5 rounded-xl bg-surface-container-low text-xs"
            >
              <span className="font-semibold text-on-surface flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                <span>{n.concept_title || n.concept_slug}</span>
                {n.placement_cleared && (
                  <span className="px-2 py-0.5 rounded-full bg-primary-container text-primary text-[10px] font-bold">
                    Đã mở nhánh
                  </span>
                )}
              </span>
              <span className="font-mono font-bold text-primary shrink-0">
                Mức khởi tạo: {Math.round(n.depth_level_norm * 100)}%
              </span>
            </div>
          ))}
        </div>
      )}

      {Object.keys(seRadar).length > 0 && <SeCompetencyRadarChart radar={seRadar} />}

      <AdaptiveNextStepCard
        domainSlug={domainSlug}
        onAction={() => onFinished(domainSlug)}
      />

      <button
        type="button"
        onClick={() => onFinished(domainSlug)}
        className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-primary hover:bg-primary-dim text-on-primary font-bold text-sm cursor-pointer shadow-sm transition-colors"
      >
        <Compass className="w-4 h-4" aria-hidden="true" />
        <span>Mở Bản đồ Lộ trình của Bạn</span>
      </button>
    </div>
  )
}
