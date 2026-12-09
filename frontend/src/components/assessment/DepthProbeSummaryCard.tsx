import {
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import type {
  RemediationPlanOut,
  TutorFeedbackOut,
  UnlockedConceptRef,
  UpdatedCompetencyOut,
} from '../../types'
import { AdaptiveNextStepCard } from '../learner/AdaptiveNextStepCard'
import { QuickZpdFeedbackBar } from '../learner/QuickZpdFeedbackBar'
import { TopicCompletionCard } from '../learner/TopicCompletionCard'
import { DepthProbeRemediationCard } from './DepthProbeRemediationCard'

interface DepthProbeSummaryCardProps {
  domainSlug: string
  conceptSlug: string
  conceptTitle: string
  sessionStatus: string
  isSpacedReview: boolean
  alreadyCompletedMode: boolean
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
  onNavigateNextStep?: (slug: string, mode: string) => void
  onBackToRoadmap: () => void
  onOpenHub?: () => void
}

export function DepthProbeSummaryCard({
  domainSlug,
  conceptSlug,
  conceptTitle,
  sessionStatus,
  isSpacedReview,
  alreadyCompletedMode,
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
  onNavigateNextStep,
  onBackToRoadmap,
  onOpenHub,
}: DepthProbeSummaryCardProps) {
  const isCeilingNotPassed =
    sessionStatus === 'ceiling_reached' ||
    (sessionStatus !== 'completed' && !isSpacedReview && updatedComp.depth_level_norm < 0.75)
  const isWarningCard = sessionStatus === 'insufficient_evidence' || isCeilingNotPassed
  const labUnlocked =
    updatedComp.depth_level_norm >= 0.75 && (updatedComp.highest_verified_tier ?? 0) >= 5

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
          ) : alreadyCompletedMode ? (
            <>
              <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span>Bạn đã hoàn thành Kiểm tra Đào sâu 5 tầng (5/5)</span>
                <p className="text-xs font-normal text-on-surface-variant mt-1">
                  Mốc Hiểu bản chất của chủ đề này đã được ghi nhận và bảo lưu. Bạn có thể chuyển sang Engineering Lab hoặc tự luyện lại.
                </p>
              </div>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span>
                  {sessionStatus === 'ceiling_reached'
                    ? 'Đã xác lập Mốc Năng lực Hiện tại — Điểm xuất phát tối ưu tiếp theo'
                    : isSpacedReview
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

      {tutorFeedback && !alreadyCompletedMode && (
        <div
          data-testid="summary-inline-tutor-preview"
          className="rounded-lg border border-outline-variant bg-surface-container-low/75 px-4 py-3 text-xs text-on-surface-variant leading-relaxed"
        >
          <span className="font-semibold text-on-surface block mb-1">
            Tóm tắt nhận xét Gia sư AI:
          </span>
          <p>{tutorFeedback.summary}</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-outline-variant rounded-lg border border-outline-variant bg-surface-container-low/45 text-xs">
        <div className="p-3.5">
          <span className="text-outline block">Mức hiểu xác lập</span>
          <strong className="text-on-surface flex items-center gap-1.5 mt-1 font-mono tabular-nums">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span>
              {updatedComp.depth_label} ({Math.round(updatedComp.depth_level_norm * 100)}%)
            </span>
          </strong>
        </div>
        <div className="p-3.5">
          <span className="text-outline block">Độ bền ghi nhớ</span>
          <strong className="text-on-surface block mt-1 font-mono tabular-nums">
            {Math.round(updatedComp.retention_ebbinghaus * 100)}%
          </strong>
        </div>
        <div className="p-3.5">
          <span className="text-outline block">Chu kỳ nhớ bền vững</span>
          <strong className="text-on-surface block mt-1 font-mono tabular-nums">
            {updatedComp.stability_s.toFixed(1)} ngày
          </strong>
        </div>
      </div>

      {lastAttemptId && !alreadyCompletedMode && (
        <QuickZpdFeedbackBar attemptId={lastAttemptId} allowSkip />
      )}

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
        (conceptCompletedNow ||
          unlockedConcepts.length > 0 ||
          updatedComp.depth_level_norm >= 1.0) && (
          <TopicCompletionCard
            conceptTitle={conceptTitle}
            masteryNorm={updatedComp.depth_level_norm}
            stabilityDays={updatedComp.stability_s}
            nextReviewDueAt={updatedComp.next_review_due_at}
            unlockedConcepts={unlockedConcepts}
            onOpenConcept={onOpenConceptPlaybook}
            onBackToRoadmap={onBackToRoadmap}
            onOpenHub={onOpenHub}
          />
        )}

      {!isCeilingNotPassed && (
        <AdaptiveNextStepCard
          domainSlug={domainSlug}
          onAction={(slug, mode) => {
            if (onNavigateNextStep) {
              onNavigateNextStep(slug, mode)
            } else if (mode === 'Code_Practice' && onStartCodeSandbox) {
              onStartCodeSandbox(slug)
            } else {
              onBackToRoadmap()
            }
          }}
        />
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
        {labUnlocked &&
          updatedComp.depth_level_norm < 1.0 &&
          hasCodeChallenge &&
          onStartCodeSandbox && (
            <button
              type="button"
              onClick={() => onStartCodeSandbox(conceptSlug)}
              className="py-2.5 px-5 rounded-lg bg-primary hover:bg-primary-dim text-on-primary font-semibold text-sm cursor-pointer transition-colors"
            >
              Sang Engineering Lab để đạt Làm chủ (100%)
            </button>
          )}
        <button
          type="button"
          onClick={onBackToRoadmap}
          className={`py-2.5 px-5 rounded-lg font-semibold text-sm cursor-pointer transition-colors ${
            isCeilingNotPassed ||
            (labUnlocked &&
              updatedComp.depth_level_norm < 1.0 &&
              hasCodeChallenge &&
              onStartCodeSandbox)
              ? 'bg-surface-bright border border-outline-variant text-on-surface hover:border-brand'
              : 'bg-accent text-on-accent hover:bg-accent-hover'
          }`}
        >
          Quay về Bản đồ Lộ trình
        </button>
        {alreadyCompletedMode && (
          <button
            type="button"
            data-testid="depth-probe-restart-practice-btn"
            onClick={onRestartPractice}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-surface-bright border border-outline-variant text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:border-brand cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tự luyện lại từ đầu (giữ nguyên điểm đã đạt)</span>
          </button>
        )}
      </div>
    </div>
  )
}
