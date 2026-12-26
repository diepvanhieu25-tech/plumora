import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import { formatNextReviewCountdown, getDepthMeta } from '../../utils/learningUiFormatters'
import type {
  RemediationPlanOut,
  TutorFeedbackOut,
  UnlockedConceptRef,
  UpdatedCompetencyOut,
} from '../../types'
import { ConceptModeBanner } from '../learner/ConceptModeBanner'
import { QuickZpdFeedbackBar } from '../learner/QuickZpdFeedbackBar'
import { DepthProbeRemediationCard } from './DepthProbeRemediationCard'

interface DepthProbeSummaryCardProps {
  domainSlug: string
  recDomainSlug?: string
  conceptSlug: string
  conceptTitle: string
  sessionStatus: string
  isSpacedReview: boolean
  alreadyCompletedMode: boolean
  hasPausedPracticeSession?: boolean
  hasCodeChallenge: boolean
  lastScore: number
  lastAttemptId: string | null
  failedTier?: number
  remediationPlan?: RemediationPlanOut | null
  tutorFeedback: TutorFeedbackOut | null
  updatedComp: UpdatedCompetencyOut
  conceptCompletedNow: boolean
  sePhase1Completed?: boolean
  domainCompleted?: boolean
  unlockedConcepts: UnlockedConceptRef[]
  onOpenTutorDrawer: () => void
  onRestartPractice: () => void
  onRetryCeiling?: () => void
  onOpenConceptPlaybook?: (slug: string) => void
  onStartCodeSandbox?: (slug: string) => void
  onNavigateNextStep?: (slug: string, mode: string, targetDomainSlug?: string) => void
  onBackToRoadmap: () => void
  onProgressMutated?: () => void
}

/**
 * Single cohesive Tier-1/Tier-2 summary card for 5-Depth Probing & Spaced Review.
 * Flush corner-arc status pedestal, single metrics row, zero nested duplicate cards or raw slugs.
 */
export function DepthProbeSummaryCard({
  conceptSlug,
  conceptTitle,
  sessionStatus,
  isSpacedReview,
  alreadyCompletedMode,
  hasPausedPracticeSession = false,
  hasCodeChallenge,
  lastScore,
  lastAttemptId,
  failedTier = 5,
  remediationPlan = null,
  tutorFeedback,
  updatedComp,
  conceptCompletedNow,
  sePhase1Completed = false,
  domainCompleted = false,
  unlockedConcepts,
  onOpenTutorDrawer,
  onRestartPractice,
  onRetryCeiling,
  onOpenConceptPlaybook,
  onStartCodeSandbox,
  onBackToRoadmap,
  onProgressMutated,
}: DepthProbeSummaryCardProps) {
  const alreadyVerified =
    updatedComp.depth_level_norm >= 0.75 && (updatedComp.highest_verified_tier ?? 0) >= 5
  const isPracticeEnded = sessionStatus === 'practice_ended'
  const isCeilingNotPassed =
    !alreadyVerified &&
    !isPracticeEnded &&
    (sessionStatus === 'ceiling_reached' ||
      (sessionStatus !== 'completed' && !isSpacedReview && updatedComp.depth_level_norm < 0.75))
  const isWarningCard = sessionStatus === 'insufficient_evidence' || isCeilingNotPassed
  const labUnlocked = alreadyVerified
  const showPendingLabPrimary = Boolean(
    labUnlocked && updatedComp.depth_level_norm < 1.0 && hasCodeChallenge && onStartCodeSandbox,
  )
  const depthMeta = getDepthMeta(updatedComp.depth_level_norm)
  const nextReviewHint = formatNextReviewCountdown(updatedComp.next_review_due_at)
  const isFullTopicMastered = Boolean(
    updatedComp.depth_level_norm >= 0.75 &&
      !isCeilingNotPassed &&
      !alreadyCompletedMode &&
      !isPracticeEnded &&
      (updatedComp.depth_level_norm >= 1.0 || !hasCodeChallenge) &&
      (conceptCompletedNow || unlockedConcepts.length > 0 || updatedComp.depth_level_norm >= 1.0),
  )

  return (
    <div
      key={`summary-${sessionStatus}-${alreadyCompletedMode ? 'done' : 'end'}`}
      role="status"
      aria-live="polite"
      className="pl-step-enter pl-bento-card relative overflow-hidden rounded-3xl border border-outline-variant bg-surface-bright"
      data-testid="assessment-session-summary"
    >
      {/* Flush Corner-Arc Status Badge */}
      <span
        aria-hidden="true"
        className={`absolute top-0 left-0 w-12 h-11 rounded-br-[22px] flex items-center justify-center pr-0.5 pb-0.5 ${
          isWarningCard ? 'bg-tertiary text-on-tertiary' : 'bg-brand text-on-brand'
        }`}
      >
        {isWarningCard ? (
          <AlertTriangle className="w-5 h-5" />
        ) : (
          <CheckCircle2 className="w-5 h-5" />
        )}
      </span>

      <div className="p-5 sm:p-6 space-y-5">
        {(alreadyCompletedMode || isPracticeEnded) && (
          <div className="pl-11">
            <ConceptModeBanner
              bannerTestId="probe-completed-banner"
              detail="Đào sâu 5 tầng (5/5) · Mở khóa Thực hành Lab"
              retryLabel="Tự luyện lại"
              retryTestId="depth-probe-restart-practice-btn"
              onRetry={onRestartPractice}
            />
          </div>
        )}

        {hasPausedPracticeSession && alreadyCompletedMode && (
          <p
            data-testid="paused-practice-closed-note"
            className="rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2 text-xs text-on-surface-variant"
          >
            Phiên tự luyện bỏ dở trước đó đã được đóng tự động; kết quả 5/5 tầng của bạn không bị ảnh hưởng.
          </p>
        )}

        <div className="pl-11 flex items-start justify-between gap-3 flex-wrap">
          <div className="space-y-1 min-w-0 flex-1">
            {sessionStatus === 'insufficient_evidence' ? (
              <>
                <h3 className="font-semibold text-base sm:text-lg text-on-surface">
                  Chưa đủ bằng chứng đánh giá
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Phiên đã dừng trước khi hoàn thành đủ 2 bước kiểm chứng. Mức hiểu hiện tại của bạn được bảo lưu nguyên vẹn.
                </p>
              </>
            ) : isCeilingNotPassed ? (
              <>
                <h3 className="font-semibold text-base sm:text-lg text-on-surface">
                  Chưa vượt qua Tầng {failedTier} ({Math.round(updatedComp.depth_level_norm * 100)}%)
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Tiến độ các tầng đã đạt vẫn được bảo lưu. Hoàn tất Tầng 5 (&ge; 75%) để mở khóa Engineering Lab và các chủ đề kế tiếp.
                </p>
              </>
            ) : isPracticeEnded ? (
              <>
                <h3 className="font-semibold text-base sm:text-lg text-on-surface">
                  Đã kết thúc phiên Tự luyện lại
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Kết quả Đào sâu 5/5 tầng ({Math.round(updatedComp.depth_level_norm * 100)}%) và quyền mở Thực hành Lab vẫn được bảo lưu.
                </p>
              </>
            ) : alreadyCompletedMode ? (
              <>
                <h3 className="font-semibold text-base sm:text-lg text-on-surface">
                  Mốc Đào sâu 5 tầng đã xác lập (5/5)
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Bạn có thể chuyển sang Thực hành Lab hoặc tự luyện lại mà không ảnh hưởng điểm đã đạt.
                </p>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-container px-2.5 py-0.5 text-[11px] font-semibold text-on-primary-container">
                  {isSpacedReview
                    ? 'Hoàn tất ôn tập'
                    : isFullTopicMastered
                      ? `Hoàn thành chủ đề · ${Math.round(updatedComp.depth_level_norm * 100)}%`
                      : `Đào sâu 5 tầng · ${Math.round(lastScore * 100)} điểm`}
                </span>
                <h3 className="font-headline font-semibold text-lg sm:text-xl text-on-surface leading-snug">
                  {conceptTitle}
                </h3>
              </>
            )}
          </div>

          {tutorFeedback && (
            <button
              type="button"
              onClick={onOpenTutorDrawer}
              data-testid="summary-open-tutor-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-bright border border-outline-variant text-xs font-medium text-on-surface hover:border-brand cursor-pointer shrink-0 transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>Xem nhận xét Gia sư AI</span>
            </button>
          )}
        </div>

        {/* Single Metrics Row (no duplicate Ebbinghaus strip) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-2xl bg-surface-container-low px-4 py-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-on-surface-variant font-medium">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              <span>Mức hiểu xác lập</span>
            </span>
            <strong className="text-on-surface font-mono font-bold tabular-nums">
              {depthMeta.label}
            </strong>
          </div>
          <div className="rounded-2xl bg-surface-container-low px-4 py-3 flex items-center justify-between gap-2">
            <span className="text-on-surface-variant font-medium">Chu kỳ nhớ bền vững</span>
            <span className="text-right">
              <strong className="text-on-surface font-mono font-bold tabular-nums block leading-tight">
                {updatedComp.stability_s.toFixed(1)} ngày
              </strong>
              <span className="text-[10px] text-outline block">{nextReviewHint}</span>
            </span>
          </div>
        </div>

        {sePhase1Completed && !domainCompleted && !isCeilingNotPassed && !alreadyCompletedMode && !isPracticeEnded && (
          <div
            data-testid="depth-phase1-celebration-banner"
            className="rounded-2xl pl-bento-spotlight p-4 text-on-brand flex flex-wrap items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold">
                Hoàn thành Pha 1 (6/6 Core Spine) · Mở khóa Pha 2
              </p>
              <p className="text-xs text-on-brand-muted">
                Cả 5 nhánh chuyên sâu đã mở khóa! Quay về lộ trình để chọn hướng đào sâu phù hợp nhất.
              </p>
            </div>
            <button
              type="button"
              onClick={onBackToRoadmap}
              className="inline-flex items-center gap-1.5 rounded-full bg-accent hover:bg-accent-hover px-4 py-2 text-xs font-semibold text-on-accent cursor-pointer transition-colors shrink-0"
            >
              Mở lộ trình &amp; Chọn nhánh Pha 2
            </button>
          </div>
        )}

        {isCeilingNotPassed && remediationPlan && (
          <DepthProbeRemediationCard
            plan={remediationPlan}
            onOpenConceptPlaybook={onOpenConceptPlaybook}
            onRetryCeiling={onRetryCeiling}
            onBackToRoadmap={onBackToRoadmap}
          />
        )}
      </div>

      {/* Lower Calm Zone: Unlocked Topics (Vietnamese titles only) + Actions */}
      <div className="border-t border-outline-variant bg-surface-container-low p-5 sm:px-6 space-y-4">
        {!isCeilingNotPassed &&
          !alreadyCompletedMode &&
          !isPracticeEnded &&
          unlockedConcepts.length > 0 && (
            <div
              data-testid={isFullTopicMastered ? 'topic-completion-card' : 'depth-probe-unlocked-strip'}
              className="space-y-2.5 text-xs"
            >
              <p className="font-semibold text-on-surface flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                <span>Chủ đề kế tiếp vừa mở khóa ({unlockedConcepts.length})</span>
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {unlockedConcepts.map((item) => (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => onOpenConceptPlaybook?.(item.slug)}
                    className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl border border-outline-variant bg-surface-bright hover:border-brand font-semibold text-on-surface text-left cursor-pointer transition-colors"
                  >
                    <span className="leading-snug min-w-0">{item.title}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          )}

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
          {isCeilingNotPassed && !remediationPlan && onRetryCeiling && (
            <button
              type="button"
              data-testid="retry-from-ceiling-btn"
              onClick={onRetryCeiling}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-full bg-brand hover:bg-brand-deep text-on-brand font-semibold text-sm cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Thử lại từ Tầng {failedTier}</span>
            </button>
          )}
          {showPendingLabPrimary && onStartCodeSandbox && (
            <button
              type="button"
              onClick={() => onStartCodeSandbox(conceptSlug)}
              className="py-2.5 px-5 rounded-full bg-brand hover:bg-brand-deep text-on-brand font-semibold text-sm cursor-pointer transition-colors"
            >
              Sang Thực hành Lab để đạt 100%
            </button>
          )}
          <button
            type="button"
            onClick={onBackToRoadmap}
            className={`py-2.5 px-5 rounded-full font-semibold text-sm cursor-pointer transition-colors ${
              isCeilingNotPassed || showPendingLabPrimary
                ? 'bg-surface-bright border border-outline-variant text-on-surface hover:border-brand'
                : 'bg-brand text-on-brand hover:bg-brand-deep'
            }`}
          >
            Quay về Bản đồ Lộ trình
          </button>
        </div>

        {lastAttemptId && !alreadyCompletedMode && !isPracticeEnded && (
          <QuickZpdFeedbackBar
            attemptId={lastAttemptId}
            allowSkip
            compact
            onResolved={() => onProgressMutated?.()}
          />
        )}
      </div>
    </div>
  )
}
