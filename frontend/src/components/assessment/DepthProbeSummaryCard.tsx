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
import { TopicCompletionCard } from '../learner/TopicCompletionCard'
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
  unlockedConcepts: UnlockedConceptRef[]
  onOpenTutorDrawer: () => void
  onRestartPractice: () => void
  onRetryCeiling?: () => void
  onOpenConceptPlaybook?: (slug: string) => void
  onStartCodeSandbox?: (slug: string) => void
  onNavigateNextStep?: (slug: string, mode: string, targetDomainSlug?: string) => void
  onBackToRoadmap: () => void
  onOpenHub?: () => void
  onProgressMutated?: () => void
}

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
  unlockedConcepts,
  onOpenTutorDrawer,
  onRestartPractice,
  onRetryCeiling,
  onOpenConceptPlaybook,
  onStartCodeSandbox,
  onBackToRoadmap,
  onOpenHub,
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

  return (
    <div
      key={`summary-${sessionStatus}-${alreadyCompletedMode ? 'done' : 'end'}`}
      role="status"
      aria-live="polite"
      className={`pl-step-enter rounded-xl border border-outline-variant border-l-[3px] bg-surface-bright p-5 sm:p-6 space-y-5 ${
        isWarningCard ? 'border-l-tertiary' : 'border-l-primary'
      }`}
      data-testid="assessment-session-summary"
    >
      {(alreadyCompletedMode || isPracticeEnded) && (
        <ConceptModeBanner
          bannerTestId="probe-completed-banner"
          detail="Đào sâu 5 tầng (5/5) · Mở khóa Thực hành Lab"
          retryLabel="Tự luyện lại"
          retryTestId="depth-probe-restart-practice-btn"
          onRetry={onRestartPractice}
        />
      )}

      {hasPausedPracticeSession && alreadyCompletedMode && (
        <p
          data-testid="paused-practice-closed-note"
          className="rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2 text-xs text-on-surface-variant"
        >
          Phiên tự luyện bỏ dở trước đó đã được đóng tự động; kết quả 5/5 tầng của bạn không bị ảnh hưởng.
        </p>
      )}

      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-start gap-2.5 font-semibold text-base text-on-surface">
          {sessionStatus === 'insufficient_evidence' ? (
            <>
              <AlertTriangle className="w-5 h-5 text-tertiary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span>Chưa đủ bằng chứng đánh giá (Insufficient Evidence)</span>
                <p className="text-xs font-normal text-on-surface-variant mt-1">
                  Phiên đã dừng trước khi hoàn thành đủ 2 bước kiểm chứng. Mức hiểu hiện tại của bạn được bảo lưu nguyên vẹn.
                </p>
              </div>
            </>
          ) : isCeilingNotPassed ? (
            <>
              <AlertTriangle className="w-5 h-5 text-tertiary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span>
                  Chưa vượt qua Tầng {failedTier} — Mức hiểu hiện tại{' '}
                  {Math.round(updatedComp.depth_level_norm * 100)}%
                </span>
                <p className="text-xs font-normal text-on-surface-variant mt-1">
                  Tiến độ các tầng đã vượt qua vẫn được bảo lưu. Bạn cần đạt tối thiểu 75% (hoàn tất Tầng 5) để mở khóa Engineering Lab và các chủ đề kế tiếp.
                </p>
              </div>
            </>
          ) : isPracticeEnded ? (
            <>
              <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span>Đã kết thúc phiên Tự luyện lại</span>
                <p className="text-xs font-normal text-on-surface-variant mt-1">
                  Kết quả Đào sâu 5/5 tầng ({Math.round(updatedComp.depth_level_norm * 100)}%) và quyền mở Thực hành Lab vẫn được bảo lưu nguyên vẹn.
                </p>
              </div>
            </>
          ) : alreadyCompletedMode ? (
            <>
              <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span>Mốc Đào sâu 5 tầng đã xác lập (5/5)</span>
                <p className="text-xs font-normal text-on-surface-variant mt-1">
                  Bạn có thể chuyển sang Thực hành Lab hoặc tự luyện lại mà không ảnh hưởng điểm đã đạt.
                </p>
              </div>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span>
                  {isSpacedReview
                    ? 'Đã hoàn tất ôn tập củng cố trí nhớ!'
                    : `Chúc mừng! Bạn đã hoàn tất Kiểm tra Đào sâu 5 tầng (${Math.round(lastScore * 100)} điểm ở bước cuối)`}
                </span>
              </div>
            </>
          )}
        </div>

        {tutorFeedback && (
          <button
            type="button"
            onClick={onOpenTutorDrawer}
            data-testid="summary-open-tutor-btn"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-bright border border-outline-variant text-xs font-medium text-on-surface hover:border-brand cursor-pointer shrink-0 transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5 text-tertiary" aria-hidden="true" />
            <span>Xem chi tiết nhận xét Gia sư AI</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-outline-variant rounded-lg border border-outline-variant bg-surface-container-low/45 text-xs">
        <div className="p-3.5">
          <span className="text-outline block">Mức hiểu xác lập</span>
          <strong className="text-on-surface flex items-center gap-1.5 mt-1 font-mono tabular-nums">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span>{depthMeta.label}</span>
          </strong>
        </div>
        <div className="p-3.5">
          <span className="text-outline block">Chu kỳ nhớ bền vững</span>
          <strong className="text-on-surface block mt-1 font-mono tabular-nums">
            {updatedComp.stability_s.toFixed(1)} ngày · {nextReviewHint}
          </strong>
        </div>
      </div>

      {isCeilingNotPassed && remediationPlan && (
        <DepthProbeRemediationCard
          plan={remediationPlan}
          onOpenConceptPlaybook={onOpenConceptPlaybook}
          onRetryCeiling={onRetryCeiling}
          onBackToRoadmap={onBackToRoadmap}
        />
      )}

      {updatedComp.depth_level_norm >= 0.75 &&
        !isCeilingNotPassed &&
        !alreadyCompletedMode &&
        !isPracticeEnded &&
        (updatedComp.depth_level_norm >= 1.0 || !hasCodeChallenge) &&
        (conceptCompletedNow ||
          unlockedConcepts.length > 0 ||
          updatedComp.depth_level_norm >= 1.0) && (
          <TopicCompletionCard
            conceptTitle={conceptTitle}
            masteryNorm={updatedComp.depth_level_norm}
            stabilityDays={updatedComp.stability_s}
            nextReviewDueAt={updatedComp.next_review_due_at}
            unlockedConcepts={unlockedConcepts}
            hideBackButton
            onOpenConcept={onOpenConceptPlaybook}
            onBackToRoadmap={onBackToRoadmap}
            onOpenHub={onOpenHub}
          />
        )}

      {updatedComp.depth_level_norm >= 0.75 &&
        updatedComp.depth_level_norm < 1.0 &&
        hasCodeChallenge &&
        !isCeilingNotPassed &&
        !alreadyCompletedMode &&
        !isPracticeEnded &&
        unlockedConcepts.length > 0 && (
          <div
            data-testid="depth-probe-unlocked-strip"
            className="rounded-xl border border-outline-variant bg-surface-container-low/60 p-4 space-y-2.5 text-xs"
          >
            <p className="font-semibold text-secondary flex items-center gap-1.5">
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>Chủ đề kế tiếp vừa được mở khóa ({unlockedConcepts.length})</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {unlockedConcepts.map((item) => (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => onOpenConceptPlaybook?.(item.slug)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:border-brand font-semibold text-on-surface cursor-pointer"
                >
                  <span>{item.title}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        )}

      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 pt-1">
        {isCeilingNotPassed && !remediationPlan && onRetryCeiling && (
          <button
            type="button"
            data-testid="retry-from-ceiling-btn"
            onClick={onRetryCeiling}
            className="inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-lg bg-primary hover:bg-primary-dim text-on-primary font-semibold text-sm cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Thử lại từ Tầng {failedTier}</span>
          </button>
        )}
        {showPendingLabPrimary && onStartCodeSandbox && (
          <button
            type="button"
            onClick={() => onStartCodeSandbox(conceptSlug)}
            className="py-2.5 px-5 rounded-lg bg-primary hover:bg-primary-dim text-on-primary font-semibold text-sm cursor-pointer transition-colors"
          >
            Sang Thực hành Lab để đạt Làm chủ (100%)
          </button>
        )}
        <button
          type="button"
          onClick={onBackToRoadmap}
          className={`py-2.5 px-5 rounded-lg font-semibold text-sm cursor-pointer transition-colors ${
            isCeilingNotPassed || showPendingLabPrimary
              ? 'bg-surface-bright border border-outline-variant text-on-surface hover:border-brand'
              : 'bg-primary text-on-primary hover:bg-primary-dim'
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
  )
}
