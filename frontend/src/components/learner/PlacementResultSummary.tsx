import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { Compass } from '@phosphor-icons/react/dist/csr/Compass'
import { ShieldCheck } from '@phosphor-icons/react/dist/csr/ShieldCheck'
import { WarningCircle } from '@phosphor-icons/react/dist/csr/WarningCircle'
import type { PlacementInitializedNode } from '../../types'
import { getLearnVisualAsset } from '../../utils/learnVisualAssets'
import { PlumoraMascot } from '../ui/PlumoraMascot'
import { SlideActionButton } from '../ui/SlideActionButton'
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
      className="p-6 rounded-3xl bg-primary-container/55 border border-primary/25 space-y-4"
    >
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-2xl bg-surface-bright text-primary flex items-center justify-center shrink-0">
          <CheckCircle className="w-6 h-6" weight="regular" aria-hidden="true" />
        </span>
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
        <SlideActionButton
          variant="brand"
          onClick={() => onFinished(domainSlug)}
          testId="placement-locked-roadmap-btn"
          trailingIcon={<ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
          className="px-5 py-2.5 text-xs"
        >
          Mở Lộ trình học tập
        </SlideActionButton>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2.5 rounded-full bg-surface-bright hover:bg-surface-container-low text-on-surface border border-outline-variant transition-colors text-xs font-semibold cursor-pointer"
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
  const hasPassed = initializedNodes.some((n) => n.depth_level_norm >= 0.5)
  const masteryBadgeUrl = getLearnVisualAsset('learn-mastery-badge')

  return (
    <div key="placement-completed" className="pl-step-enter space-y-5" role="status" aria-live="polite">
      <div
        className={`p-5 rounded-3xl border flex flex-col sm:flex-row sm:items-center gap-4 ${
          hasPassed
            ? 'bg-primary-container/50 border-primary/30'
            : 'bg-ai-sunlit-bg border-ai-sunlit-border'
        }`}
      >
        <div className="shrink-0">
          {masteryBadgeUrl && hasPassed ? (
            <img src={masteryBadgeUrl} alt="" decoding="async" className="w-16 h-16 object-contain mix-blend-multiply" />
          ) : hasPassed ? (
            <PlumoraMascot mood="celebrating" size="md" className="!w-14 !h-14" />
          ) : (
            <span className="w-12 h-12 rounded-2xl bg-surface-bright text-tertiary flex items-center justify-center">
              <WarningCircle className="w-6 h-6" weight="regular" aria-hidden="true" />
            </span>
          )}
        </div>
        <div className="space-y-1 min-w-0">
          <h2 className="text-base sm:text-lg font-headline font-semibold text-on-surface">
            {hasPassed ? 'Đã hoàn tất định vị năng lực đầu vào' : 'Sẵn sàng bắt đầu từ nền tảng Tầng 1'}
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
            {hasPassed ? (
              <>
                Các chủ đề vượt qua định vị được khởi tạo ở mức <strong>Vận dụng (50%)</strong> và
                mở nhánh kế tiếp. Hoàn thành <strong>Đào sâu 5 tầng</strong> để đạt 100% Nắm vững.
              </>
            ) : (
              'Bạn sẽ bắt đầu lộ trình từ các chủ đề nền tảng Tầng 1 để xây dựng kiến thức vững chắc ngay từ đầu.'
            )}
          </p>
        </div>
      </div>

      {initializedNodes.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-on-surface-variant">
            Các chủ đề đã được đánh giá ({initializedNodes.length})
          </h3>
          {initializedNodes.map((n) => (
            <div
              key={n.concept_slug}
              className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-2xl bg-surface-container-low/80 text-xs"
            >
              <span className="font-semibold text-on-surface flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0" weight="regular" aria-hidden="true" />
                <span className="truncate">{n.concept_title || n.concept_slug}</span>
                {n.placement_cleared && (
                  <span className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container text-[10px] font-semibold shrink-0">
                    Đã mở nhánh
                  </span>
                )}
              </span>
              <span className="font-mono font-semibold text-primary shrink-0 tabular-nums">
                {Math.round(n.depth_level_norm * 100)}%
              </span>
            </div>
          ))}
        </div>
      )}

      {Object.keys(seRadar).length > 0 && <SeCompetencyRadarChart radar={seRadar} />}

      <SlideActionButton
        variant="brand"
        onClick={() => onFinished(domainSlug)}
        leadingIcon={<Compass className="w-4 h-4 shrink-0" weight="regular" aria-hidden="true" />}
        className="w-full py-3.5 px-5 text-sm"
      >
        Mở Bản đồ Lộ trình của Bạn
      </SlideActionButton>
    </div>
  )
}
