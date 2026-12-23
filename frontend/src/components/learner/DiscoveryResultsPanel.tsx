import { Target } from '@phosphor-icons/react/dist/csr/Target'
import type {
  DiscoveryBlueprintRecommendation,
  DiscoverySubmitResponse,
} from '../../api'
import { getClusterDisplayName } from '../../utils/learningUiFormatters'
import { PlumoraMascot } from '../ui/PlumoraMascot'
import { SlideActionButton } from '../ui/SlideActionButton'
import { BlueprintCard } from './BlueprintCard'
import { SeCompetencyRadarChart } from './SeCompetencyRadarChart'

const SCORE_WEIGHTS_WITH_QUIZ = [
  { label: 'Sở thích công việc', pct: '35%' },
  { label: 'Năng lực 5 câu nhanh', pct: '30%' },
  { label: 'Độ sẵn sàng nền', pct: '20%' },
  { label: 'Nhịp học & Quỹ giờ', pct: '15%' },
]

const SCORE_WEIGHTS_BEGINNER = [
  { label: 'Sở thích công việc', pct: '45%' },
  { label: 'Vừa sức người mới', pct: '25%' },
  { label: 'Độ mở nền tảng', pct: '15%' },
  { label: 'Nhịp học & Quỹ giờ', pct: '15%' },
]

interface DiscoveryResultsPanelProps {
  result: DiscoverySubmitResponse
  weeklyMinutes: number
  applyingSlug: string | null
  onChooseBlueprint: (
    bp: DiscoveryBlueprintRecommendation,
    mode: 'placement' | 'roadmap',
    shouldMarkSkipPlacement?: boolean,
  ) => void
}

export function DiscoveryResultsPanel({
  result,
  weeklyMinutes,
  applyingSlug,
  onChooseBlueprint,
}: DiscoveryResultsPanelProps) {
  const isBeginnerResult = result.answered_count === 0
  const scoreWeights = isBeginnerResult ? SCORE_WEIGHTS_BEGINNER : SCORE_WEIGHTS_WITH_QUIZ

  return (
    <div
      key="disc-results"
      className="pl-step-enter space-y-5 max-w-4xl mx-auto"
      data-testid="discovery-results-panel"
    >
      {isBeginnerResult ? (
        <div className="pl-bento-shell p-5 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <div className="w-20 h-20 rounded-3xl bg-primary-container/55 border border-primary/20 flex items-center justify-center shrink-0">
            <PlumoraMascot mood="celebrating" size="lg" className="!w-16 !h-16" />
          </div>
          <div className="min-w-0 flex-1 space-y-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-container text-on-primary-container text-xs font-semibold">
              <Target className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
              <span>Gợi ý cá nhân hóa từ Plumi</span>
            </span>
            <h2 className="text-lg sm:text-xl font-headline font-semibold text-on-surface">
              Top 3 Lộ trình Phù hợp nhất với Bạn
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Dựa trên sở thích công việc, nhịp học mong muốn và quỹ {Math.round(weeklyMinutes / 60)} giờ/tuần — bạn chưa cần làm bài kiểm tra đầu vào nếu muốn học ngay từ gốc:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {scoreWeights.map((w) => (
                <div
                  key={w.label}
                  className="rounded-2xl bg-surface-container-low/80 border border-outline-variant/80 px-3 py-2 text-center"
                >
                  <span className="block font-mono text-sm font-semibold text-primary tabular-nums">
                    {w.pct}
                  </span>
                  <span className="block text-[10px] font-medium text-on-surface-variant mt-0.5">
                    {w.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="pl-bento-shell p-5 sm:p-7 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-5">
            <SeCompetencyRadarChart radar={result.cluster_scores} />
          </div>
          <div className="md:col-span-7 space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-ai-container border border-ai-border text-on-ai-container text-xs font-semibold">
              <Target className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
              <span>Hồ sơ năng lực 5 cụm SE</span>
            </span>
            <h2 className="text-lg sm:text-xl font-headline font-semibold text-on-surface">
              Top 3 Lộ trình Phù hợp nhất với Bạn
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Tính điểm minh bạch dựa trên sở thích công việc, năng lực 5 câu nhanh, độ sẵn sàng nền và nhịp học:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {scoreWeights.map((w) => (
                <div
                  key={w.label}
                  className="rounded-2xl bg-surface-container-low/80 border border-outline-variant/80 px-3 py-2 text-center"
                >
                  <span className="block font-mono text-sm font-semibold text-primary tabular-nums">
                    {w.pct}
                  </span>
                  <span className="block text-[10px] font-medium text-on-surface-variant mt-0.5">
                    {w.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4">
        {result.recommended_blueprints.map((bp, idx) => {
          const isSeBp = bp.path_mode === 'se_adaptive' || bp.slug === 'fresher-se-core'
          const relevantScore = isSeBp
            ? result.core_readiness
            : (result.cluster_scores[bp.primary_domain_slug] ?? 0)
          const hasFoundation = relevantScore >= 0.4

          return (
            <BlueprintCard
              key={bp.slug}
              variant="detailed"
              blueprint={{
                slug: bp.slug,
                title: bp.title,
                description: bp.description,
                target_role: isSeBp ? 'Software Engineer' : getClusterDisplayName(bp.primary_domain_slug),
                primary_domain_slug: bp.primary_domain_slug,
                path_mode: bp.path_mode,
                goal_nodes: bp.goal_nodes,
                default_weekly_minutes: weeklyMinutes,
              }}
              rankIndex={idx}
              fitScorePct={bp.fit_score}
              subgraphSize={bp.subgraph_size}
              estimatedWeeks={bp.estimated_weeks}
              reasons={
                bp.challenge_track
                  ? ['Lộ trình Thử thách — Khởi đầu từ Nền tảng', ...bp.reasons]
                  : bp.reasons
              }
              guardrailNote={bp.guardrail_note}
              actionsSlot={
                hasFoundation ? (
                  <>
                    <SlideActionButton
                      variant="brand"
                      disabled={applyingSlug !== null}
                      onClick={() => onChooseBlueprint(bp, 'placement')}
                      testId={`discovery-choose-placement-${bp.slug}`}
                      className="px-5 py-2.5 text-xs"
                    >
                      {applyingSlug === bp.slug
                        ? 'Đang thiết lập...'
                        : 'Chọn lộ trình & Định vị Đầu vào'}
                    </SlideActionButton>
                    <button
                      type="button"
                      disabled={applyingSlug !== null}
                      onClick={() => onChooseBlueprint(bp, 'roadmap', true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-container-low hover:bg-surface-container text-on-surface-variant hover:text-on-surface text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      <span>Bỏ qua Định vị, học từ đầu</span>
                    </button>
                  </>
                ) : (
                  <>
                    <SlideActionButton
                      variant="brand"
                      disabled={applyingSlug !== null}
                      onClick={() => onChooseBlueprint(bp, 'roadmap', true)}
                      testId={`discovery-choose-placement-${bp.slug}`}
                      className="px-5 py-2.5 text-xs"
                    >
                      {applyingSlug === bp.slug ? 'Đang thiết lập...' : 'Bắt đầu học từ nền tảng'}
                    </SlideActionButton>
                    <button
                      type="button"
                      disabled={applyingSlug !== null}
                      onClick={() => onChooseBlueprint(bp, 'placement')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-container-low hover:bg-surface-container text-on-surface-variant hover:text-on-surface text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      <span>Tôi vẫn muốn làm Định vị Đầu vào</span>
                    </button>
                  </>
                )
              }
            />
          )
        })}
      </div>
    </div>
  )
}
