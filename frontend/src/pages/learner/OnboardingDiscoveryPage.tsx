import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft } from '@phosphor-icons/react/dist/csr/ArrowLeft'
import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { SkipForward } from '@phosphor-icons/react/dist/csr/SkipForward'
import {
  ApiDomainError,
  apiGetDiscoveryStatus,
  apiGetGoalBlueprints,
  apiPutLearningPath,
  apiSkipDiscovery,
  apiSkipPlacement,
  apiStartDiscovery,
  apiSubmitDiscovery,
  type DiscoveryBlueprintRecommendation,
  type DiscoveryQuestionItem,
  type DiscoveryStatusResponse,
  type DiscoverySubmitResponse,
} from '../../api'
import { DiscoveryIntroView } from '../../components/learner/DiscoveryIntroView'
import { DiscoveryReadonlyPanel } from '../../components/learner/DiscoveryReadonlyPanel'
import { DiscoveryResultsPanel } from '../../components/learner/DiscoveryResultsPanel'
import {
  type ChallengeReadinessLevel,
  DiscoverySurveyPanel,
} from '../../components/learner/DiscoverySurveyPanel'
import { PlumoraMascot } from '../../components/ui/PlumoraMascot'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { SlideActionButton } from '../../components/ui/SlideActionButton'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import type { SeGoalBlueprint, UserLearningPathResponse } from '../../types'
import { getClusterDisplayName } from '../../utils/learningUiFormatters'
import { getLearnVisualAsset } from '../../utils/learnVisualAssets'

interface OnboardingDiscoveryPageProps {
  onSkipToHub: () => void
  onSelectBlueprintForPlacement: (domainSlug: string, blueprintSlug: string) => void
  onOpenRoadmap: (domainSlug: string) => void
  onGoalSaved?: (savedPath: UserLearningPathResponse, opts?: { skipPlacement?: boolean }) => void
  onRequestSwitchGoal?: (preferredDomainSlug?: string) => void
  onDiscoveryCompleted?: () => void
}

const TRACK_TO_DOMAIN: Record<string, string> = {
  ui_craft: 'frontend',
  backend_logic: 'backend',
  data_pipeline: 'data_engineering',
  infra_ops: 'devops',
  quality_reliability: 'testing_qa',
}

export function OnboardingDiscoveryPage({
  onSkipToHub,
  onSelectBlueprintForPlacement,
  onOpenRoadmap,
  onGoalSaved,
  onRequestSwitchGoal,
  onDiscoveryCompleted,
}: OnboardingDiscoveryPageProps) {
  const [stage, setStage] = useState<'intro' | 'survey' | 'quiz' | 'results' | 'readonly'>('intro')
  const [blueprints, setBlueprints] = useState<SeGoalBlueprint[]>([])
  const [savedProfile, setSavedProfile] = useState<DiscoveryStatusResponse['profile']>(null)
  const [completedAt, setCompletedAt] = useState<string | null>(null)
  const [primaryTrack, setPrimaryTrack] = useState<string>('')
  const [surveyInitialStep, setSurveyInitialStep] = useState<0 | 1 | 2 | 3>(0)
  const [challengeReadiness, setChallengeReadiness] = useState<ChallengeReadinessLevel>('balanced')
  const [experience, setExperience] = useState<'beginner' | 'fresher' | 'junior_plus'>('beginner')
  const [weeklyMinutes, setWeeklyMinutes] = useState<number>(240)

  const [questions, setQuestions] = useState<DiscoveryQuestionItem[]>([])
  const [qIdx, setQIdx] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [result, setResult] = useState<DiscoverySubmitResponse | null>(null)
  const [resultPersisted, setResultPersisted] = useState(false)

  const [busy, setBusy] = useState(false)
  const [applyingSlug, setApplyingSlug] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const heroImageUrl = getLearnVisualAsset('learn-discovery-hero')

  const loadCompletedProfile = useCallback(async () => {
    try {
      const [st, bpRes] = await Promise.all([
        apiGetDiscoveryStatus(),
        apiGetGoalBlueprints().catch(() => ({ blueprints: [] as SeGoalBlueprint[] })),
      ])
      setBlueprints(bpRes.blueprints ?? [])
      if (st.completed && st.profile) {
        setSavedProfile(st.profile)
        setCompletedAt(st.completed_at ?? null)
        setStage('readonly')
      }
    } catch {
      // keep intro fallback when status cannot be fetched
    }
  }, [])

  useEffect(() => {
    void loadCompletedProfile()
  }, [loadCompletedProfile])

  async function handleSkip() {
    setBusy(true)
    try {
      await apiSkipDiscovery()
    } catch {
      // ignore and still navigate cleanly
    } finally {
      setBusy(false)
      onSkipToHub()
    }
  }

  async function handleDirectGoal(bp: SeGoalBlueprint, chosenWeeklyMinutes: number) {
    setBusy(true)
    setError(null)
    try {
      await apiSkipDiscovery().catch(() => null)
      const savedPath = await apiPutLearningPath(bp.primary_domain_slug, {
        goal_type: 'target_concept',
        goal_blueprint_slug: bp.slug,
        target_concept_slugs: bp.goal_nodes,
        weekly_minutes: chosenWeeklyMinutes,
      })
      onGoalSaved?.(savedPath)
      const isSe = bp.path_mode === 'se_adaptive' || bp.slug === 'fresher-se-core'
      onSelectBlueprintForPlacement(isSe ? 'se_adaptive' : bp.primary_domain_slug, bp.slug)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu mục tiêu lộ trình')
    } finally {
      setBusy(false)
    }
  }

  async function handleStartQuiz() {
    setBusy(true)
    setError(null)
    try {
      const res = await apiStartDiscovery()
      setQuestions(res.questions)
      setQIdx(0)
      setAnswers({})
      setStage('quiz')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải câu hỏi chẩn đoán')
    } finally {
      setBusy(false)
    }
  }

  function buildPreferencePayload() {
    const isFocused = primaryTrack && primaryTrack !== 'unsure_core' && TRACK_TO_DOMAIN[primaryTrack]
    return {
      interest_tracks: isFocused ? [TRACK_TO_DOMAIN[primaryTrack]] : ['unsure_core'],
      riasec_scores: isFocused ? { [primaryTrack]: 2 } : {},
      challenge_readiness: challengeReadiness,
      experience_level: experience,
      weekly_minutes: weeklyMinutes,
    }
  }

  async function submitDiscovery(
    payloadAnswers: Array<{
      question_id: string
      cluster_slug: string
      concept_slug: string
      selected_option: string
    }>,
  ) {
    setBusy(true)
    setError(null)
    try {
      const res = await apiSubmitDiscovery({
        ...buildPreferencePayload(),
        answers: payloadAnswers,
      })
      setResult(res)
      setResultPersisted(true)
      setStage('results')
      onDiscoveryCompleted?.()
    } catch (err) {
      if (
        err instanceof ApiDomainError &&
        (err.status === 409 || err.errorCode === 'DISCOVERY_ALREADY_COMPLETED')
      ) {
        await loadCompletedProfile()
      } else {
        setError(err instanceof Error ? err.message : 'Không thể phân tích kết quả định hướng')
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleSubmitQuiz() {
    const payloadAnswers = questions.map((q) => ({
      question_id: q.question_id,
      cluster_slug: q.cluster_slug,
      concept_slug: q.concept_slug,
      selected_option: answers[q.question_id] || 'UNSURE',
    }))
    await submitDiscovery(payloadAnswers)
  }

  async function handleChooseBlueprint(
    bp: DiscoveryBlueprintRecommendation,
    mode: 'placement' | 'roadmap',
    shouldMarkSkipPlacement = false,
  ) {
    setApplyingSlug(bp.slug)
    setError(null)
    try {
      const savedPath = await apiPutLearningPath(bp.primary_domain_slug, {
        goal_type: 'target_concept',
        goal_blueprint_slug: bp.slug,
        target_concept_slugs: bp.goal_nodes,
        weekly_minutes: weeklyMinutes,
      })
      const isSe = bp.path_mode === 'se_adaptive' || bp.slug === 'fresher-se-core'
      const targetSlug = isSe ? 'se_adaptive' : bp.primary_domain_slug
      if (mode === 'placement') {
        onGoalSaved?.(savedPath, { skipPlacement: false })
        onSelectBlueprintForPlacement(targetSlug, bp.slug)
      } else {
        if (shouldMarkSkipPlacement) {
          await apiSkipPlacement(targetSlug).catch(() => null)
        }
        onGoalSaved?.(savedPath, { skipPlacement: shouldMarkSkipPlacement })
        onOpenRoadmap(targetSlug)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu lộ trình mục tiêu')
    } finally {
      setApplyingSlug(null)
    }
  }

  const currentQ = questions[qIdx] ?? null
  const answeredCount = Object.keys(answers).length
  const totalAdaptiveQuestions = 4 + questions.length

  return (
    <section className="w-full mx-auto py-2 space-y-5" data-testid="onboarding-discovery-page">
      {error && <StatusAlertBanner variant="error" message={error} />}

      {stage === 'intro' && (
        <DiscoveryIntroView
          blueprints={blueprints}
          heroImageUrl={heroImageUrl}
          busy={busy}
          onStartDiscovery={() => {
            setSurveyInitialStep(0)
            setStage('survey')
          }}
          onSelectDirectGoal={(bp, mins) => void handleDirectGoal(bp, mins)}
          onSkipToHub={() => void handleSkip()}
        />
      )}

      {(stage === 'survey' || stage === 'quiz' || stage === 'results') && (
        <div
          data-testid="discovery-step-progress"
          className="pl-bento-card px-4 py-3 flex flex-wrap items-center justify-between gap-2 max-w-4xl mx-auto"
        >
          {!(stage === 'results' && resultPersisted) ? (
            <button
              type="button"
              onClick={() => setStage('intro')}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Chọn lại hướng</span>
            </button>
          ) : (
            <span className="text-xs font-medium text-on-surface-variant">
              Kết quả chẩn đoán đã được lưu vào hồ sơ của bạn
            </span>
          )}
          <span className="px-3 py-1 rounded-full bg-primary-container/60 text-on-primary-container text-xs font-semibold">
            {stage === 'results' ? 'Gợi ý lộ trình dành riêng cho bạn' : 'Trò chuyện cùng Plumi'}
          </span>
        </div>
      )}

      {stage === 'readonly' && savedProfile && (
        <DiscoveryReadonlyPanel
          profile={savedProfile}
          completedAt={completedAt}
          onSkipToHub={onSkipToHub}
          onOpenRoadmap={onOpenRoadmap}
          onRequestSwitchGoal={onRequestSwitchGoal}
        />
      )}

      {stage === 'survey' && (
        <DiscoverySurveyPanel
          primaryTrack={primaryTrack}
          challengeReadiness={challengeReadiness}
          experience={experience}
          weeklyMinutes={weeklyMinutes}
          initialStep={surveyInitialStep}
          busy={busy}
          onSelectPrimaryTrack={setPrimaryTrack}
          onChangeChallengeReadiness={setChallengeReadiness}
          onChangeExperience={setExperience}
          onChangeWeeklyMinutes={setWeeklyMinutes}
          onFinishBeginner={() => void submitDiscovery([])}
          onStartQuiz={() => void handleStartQuiz()}
          onSkip={() => void handleSkip()}
        />
      )}

      {stage === 'quiz' && currentQ && (
        <div
          key={`disc-quiz-${currentQ.question_id}`}
          data-testid="plumi-adaptive-quiz"
          className="pl-step-enter max-w-4xl mx-auto pl-bento-shell p-5 sm:p-7 space-y-5"
        >
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row items-start gap-4 rounded-2xl bg-primary-container/40 border border-primary/20 p-4 sm:p-5">
              <div className="w-14 h-14 rounded-2xl bg-surface-bright border border-primary/20 flex items-center justify-center shrink-0">
                <PlumoraMascot mood="supporting" size="sm" className="!w-12 !h-12" />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-primary">
                    Plumi · Kiểm tra nhanh · {getClusterDisplayName(currentQ.cluster_slug)}
                  </span>
                  <span
                    data-testid="quiz-dialogue-step-badge"
                    className="px-2.5 py-0.5 rounded-full bg-surface-bright border border-outline-variant text-[11px] font-mono font-semibold text-on-surface-variant tabular-nums"
                  >
                    Câu {4 + qIdx + 1}/{totalAdaptiveQuestions}
                  </span>
                </div>
                <p className="text-sm sm:text-base font-medium text-on-surface leading-snug">
                  {currentQ.prompt}
                </p>
              </div>
            </div>
            <ProgressBar ratio={(4 + qIdx + 1) / Math.max(1, totalAdaptiveQuestions)} heightClass="h-1.5" />
          </div>

          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span className="font-semibold text-primary">{currentQ.concept_title}</span>
            <span className="font-mono tabular-nums">
              Đã trả lời {answeredCount}/{questions.length} câu kỹ thuật
            </span>
          </div>

          <div className="space-y-2.5">
            {Object.entries(currentQ.options).map(([k, v]) => {
              const chosen = answers[currentQ.question_id] === k
              const isUnsure = k === 'UNSURE'
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={chosen}
                  onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.question_id]: k }))}
                  className={`pl-press w-full text-left p-4 rounded-2xl border text-xs sm:text-sm min-w-0 transition-colors cursor-pointer flex items-start gap-3 ${
                    chosen
                      ? isUnsure
                        ? 'bg-ai-sunlit-bg border-tertiary ring-2 ring-tertiary/20 font-semibold'
                        : 'bg-primary-container/50 border-primary ring-2 ring-primary/20 font-semibold'
                      : isUnsure
                        ? 'bg-surface-container-low/60 border-dashed border-outline-variant hover:border-brand/45'
                        : 'bg-surface-bright border-outline-variant hover:border-brand/45'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-xl font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                      chosen
                        ? isUnsure
                          ? 'bg-tertiary text-on-tertiary'
                          : 'bg-primary text-on-primary'
                        : 'bg-surface-container-low text-on-surface'
                    }`}
                  >
                    {isUnsure ? '?' : k}
                  </span>
                  <span className="text-on-surface leading-relaxed min-w-0 flex-1 break-words [overflow-wrap:anywhere] pt-0.5">
                    {v}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant/75">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (qIdx === 0) {
                    setSurveyInitialStep(3)
                    setStage('survey')
                  } else {
                    setQIdx((i) => Math.max(0, i - 1))
                  }
                }}
                className="px-4 py-2 rounded-full bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface cursor-pointer transition-colors"
              >
                Câu trước
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSkip()}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low cursor-pointer transition-colors"
              >
                <SkipForward className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
                <span>Để sau</span>
              </button>
            </div>
            {qIdx < questions.length - 1 ? (
              <SlideActionButton
                variant="brand"
                disabled={!answers[currentQ.question_id]}
                onClick={() => setQIdx((i) => i + 1)}
                trailingIcon={<ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
                className="px-5 py-2.5 text-xs"
              >
                Câu tiếp theo
              </SlideActionButton>
            ) : (
              <SlideActionButton
                variant="brand"
                disabled={busy}
                onClick={() => void handleSubmitQuiz()}
                testId="submit-discovery-quiz-btn"
                trailingIcon={<ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
                className="px-5 py-2.5 text-xs"
              >
                {busy ? 'Đang phân tích...' : 'Xem kết quả & Gợi ý Lộ trình'}
              </SlideActionButton>
            )}
          </div>
        </div>
      )}

      {stage === 'results' && result && (
        <DiscoveryResultsPanel
          result={result}
          weeklyMinutes={weeklyMinutes}
          applyingSlug={applyingSlug}
          onChooseBlueprint={(bp, mode, shouldMarkSkip) =>
            void handleChooseBlueprint(bp, mode, shouldMarkSkip)
          }
        />
      )}
    </section>
  )
}
