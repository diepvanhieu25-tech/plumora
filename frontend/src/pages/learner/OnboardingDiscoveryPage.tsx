import { useCallback, useEffect, useState } from 'react'
import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { Compass } from '@phosphor-icons/react/dist/csr/Compass'
import { SkipForward } from '@phosphor-icons/react/dist/csr/SkipForward'
import { Target } from '@phosphor-icons/react/dist/csr/Target'
import {
  ApiDomainError,
  apiGetDiscoveryStatus,
  apiPutLearningPath,
  apiSkipDiscovery,
  apiStartDiscovery,
  apiSubmitDiscovery,
  type DiscoveryBlueprintRecommendation,
  type DiscoveryQuestionItem,
  type DiscoveryStatusResponse,
  type DiscoverySubmitResponse,
} from '../../api'
import { BlueprintCard } from '../../components/learner/BlueprintCard'
import { DiscoveryReadonlyPanel } from '../../components/learner/DiscoveryReadonlyPanel'
import { DiscoverySurveyPanel } from '../../components/learner/DiscoverySurveyPanel'
import { DomainClusterArt } from '../../components/learner/DomainClusterArt'
import { SeCompetencyRadarChart } from '../../components/learner/SeCompetencyRadarChart'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { SlideActionButton } from '../../components/ui/SlideActionButton'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { getClusterDisplayName } from '../../utils/learningUiFormatters'
import { getLearnVisualAsset } from '../../utils/learnVisualAssets'

interface OnboardingDiscoveryPageProps {
  onSkipToHub: () => void
  onSelectBlueprintForPlacement: (domainSlug: string, blueprintSlug: string) => void
  onOpenRoadmap: (domainSlug: string) => void
  onRequestSwitchGoal?: (preferredDomainSlug?: string) => void
  onDiscoveryCompleted?: () => void
}

const PREVIEW_CLUSTERS = ['backend', 'frontend', 'devops', 'data_engineering', 'testing_qa'] as const

const SCORE_WEIGHTS = [
  { label: 'Định hướng', pct: '40%' },
  { label: 'Vừa sức', pct: '35%' },
  { label: 'Nền tảng sẵn sàng', pct: '15%' },
  { label: 'Quỹ thời gian', pct: '10%' },
]

export function OnboardingDiscoveryPage({
  onSkipToHub,
  onSelectBlueprintForPlacement,
  onOpenRoadmap,
  onRequestSwitchGoal,
  onDiscoveryCompleted,
}: OnboardingDiscoveryPageProps) {
  const [stage, setStage] = useState<'survey' | 'quiz' | 'results' | 'readonly'>('survey')
  const [savedProfile, setSavedProfile] = useState<DiscoveryStatusResponse['profile']>(null)
  const [completedAt, setCompletedAt] = useState<string | null>(null)
  const [interests, setInterests] = useState<string[]>([])
  const [experience, setExperience] = useState<'beginner' | 'fresher' | 'junior_plus'>('beginner')
  const [weeklyMinutes, setWeeklyMinutes] = useState<number>(240)

  const [questions, setQuestions] = useState<DiscoveryQuestionItem[]>([])
  const [qIdx, setQIdx] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [result, setResult] = useState<DiscoverySubmitResponse | null>(null)

  const [busy, setBusy] = useState(false)
  const [applyingSlug, setApplyingSlug] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const heroImageUrl = getLearnVisualAsset('learn-discovery-hero')

  const loadCompletedProfile = useCallback(async () => {
    try {
      const st = await apiGetDiscoveryStatus()
      if (st.completed && st.profile) {
        setSavedProfile(st.profile)
        setCompletedAt(st.completed_at ?? null)
        setStage('readonly')
      }
    } catch {
      // keep survey fallback when status cannot be fetched
    }
  }, [])

  useEffect(() => {
    void loadCompletedProfile()
  }, [loadCompletedProfile])

  function toggleInterest(id: string) {
    setInterests((prev) => {
      if (id === 'unsure_core') return prev.includes('unsure_core') ? [] : ['unsure_core']
      const withoutUnsure = prev.filter((x) => x !== 'unsure_core')
      if (withoutUnsure.includes(id)) return withoutUnsure.filter((x) => x !== id)
      return [...withoutUnsure.slice(-1), id]
    })
  }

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

  async function handleSubmitQuiz() {
    setBusy(true)
    setError(null)
    try {
      const payloadAnswers = questions.map((q) => ({
        question_id: q.question_id,
        cluster_slug: q.cluster_slug,
        concept_slug: q.concept_slug,
        selected_option: answers[q.question_id] || 'UNSURE',
      }))
      const res = await apiSubmitDiscovery({
        interest_tracks: interests,
        experience_level: experience,
        weekly_minutes: weeklyMinutes,
        answers: payloadAnswers,
      })
      setResult(res)
      setStage('results')
      onDiscoveryCompleted?.()
    } catch (err) {
      if (
        err instanceof ApiDomainError &&
        (err.status === 409 || err.errorCode === 'DISCOVERY_ALREADY_COMPLETED')
      ) {
        await loadCompletedProfile()
      } else {
        setError(err instanceof Error ? err.message : 'Không thể phân tích kết quả chẩn đoán')
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleChooseBlueprint(
    bp: DiscoveryBlueprintRecommendation,
    mode: 'placement' | 'roadmap',
  ) {
    setApplyingSlug(bp.slug)
    setError(null)
    try {
      await apiPutLearningPath(bp.primary_domain_slug, {
        goal_type: 'target_concept',
        goal_blueprint_slug: bp.slug,
        target_concept_slugs: bp.goal_nodes,
        weekly_minutes: weeklyMinutes,
      })
      if (mode === 'placement') {
        onSelectBlueprintForPlacement(bp.primary_domain_slug, bp.slug)
      } else {
        onOpenRoadmap(bp.primary_domain_slug)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu lộ trình mục tiêu')
    } finally {
      setApplyingSlug(null)
    }
  }

  const currentQ = questions[qIdx] ?? null
  const answeredCount = Object.keys(answers).length

  return (
    <section className="w-full mx-auto py-2 space-y-5" data-testid="onboarding-discovery-page">
      {/* Option 3A Dark Forest Hero Banner with full-bleed Google Flow artwork */}
      <div className="pl-bento-dark-hero relative p-6 sm:p-8 overflow-hidden min-h-[224px] flex items-center">
        {heroImageUrl && (
          <>
            <img
              src={heroImageUrl}
              alt="Không gian học tập kỹ sư phần mềm Plumora"
              decoding="async"
              className="hidden md:block absolute inset-0 w-full h-full object-cover object-right opacity-95 pointer-events-none select-none"
            />
            <div
              aria-hidden="true"
              className="hidden md:block absolute inset-0 bg-gradient-to-r from-brand-deep via-brand-deep/90 via-55% to-transparent pointer-events-none"
            />
          </>
        )}
        <div className="relative z-10 w-full grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className={`${heroImageUrl ? 'lg:col-span-7 max-w-xl' : 'lg:col-span-8'} space-y-3`}>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-bright text-brand text-xs font-semibold">
              <Compass className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
              <span>Bước 1 / 2 · Chẩn đoán năng lực &amp; Gợi ý lộ trình</span>
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-[26px] font-semibold tracking-tight text-on-brand leading-snug">
              Khám phá điểm mạnh &amp; chọn lộ trình Kỹ sư Phần mềm phù hợp
            </h1>
            <p className="text-xs sm:text-sm text-on-brand-muted leading-relaxed max-w-xl">
              Chỉ mất 3 phút khảo sát nhanh để hệ thống đo xuất phát điểm trên 5 cụm SE và đề xuất
              thứ tự học vừa sức nhất cho bạn.
            </p>
            {stage !== 'readonly' && (
              <div className="pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSkip()}
                  data-testid="skip-discovery-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-on-brand/12 hover:bg-on-brand/20 border border-on-brand/25 text-xs font-semibold text-on-brand cursor-pointer transition-colors"
                >
                  <SkipForward className="w-3.5 h-3.5 text-on-brand" weight="regular" aria-hidden="true" />
                  <span>Bỏ qua, tự chọn chuyên ngành</span>
                </button>
              </div>
            )}
          </div>

          {!heroImageUrl && (
            <div className="lg:col-span-4 flex justify-start lg:justify-end">
              <div className="rounded-2xl bg-on-brand/10 border border-on-brand/20 p-4 w-full max-w-[300px] space-y-2.5">
                <span className="text-[11px] font-semibold text-on-brand block">
                  5 cụm chuyên ngành liên thông
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {PREVIEW_CLUSTERS.map((slug) => (
                    <DomainClusterArt key={slug} slug={slug} size="sm" />
                  ))}
                </div>
                <p className="text-[11px] text-on-brand-muted">
                  33 chủ đề cốt lõi · Đồ thị tiên quyết DAG · 33 Engineering Labs
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Crisp 3-Step Segmented Progress Bar */}
      {stage !== 'readonly' && (
        <div
          data-testid="discovery-step-progress"
          className="grid grid-cols-3 gap-2 rounded-full border border-outline-variant bg-surface-container-low p-1.5 text-[11px] sm:text-xs"
        >
          {(
            [
              { id: 'survey', label: '1. Khảo sát mục tiêu' },
              { id: 'quiz', label: '2. 10 câu chẩn đoán' },
              { id: 'results', label: '3. Gợi ý lộ trình' },
            ] as const
          ).map((step, idx) => {
            const stageOrder = stage === 'survey' ? 0 : stage === 'quiz' ? 1 : 2
            const active = idx === stageOrder
            const done = idx < stageOrder
            return (
              <div
                key={step.id}
                className={`px-2.5 sm:px-3 py-2 rounded-full text-center font-semibold truncate transition-colors ${
                  active
                    ? 'bg-brand text-on-brand'
                    : done
                      ? 'bg-primary-container text-on-primary-container'
                      : 'text-on-surface-variant'
                }`}
              >
                {step.label}
              </div>
            )
          })}
        </div>
      )}

      {error && <StatusAlertBanner variant="error" message={error} />}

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
          interests={interests}
          experience={experience}
          weeklyMinutes={weeklyMinutes}
          busy={busy}
          onToggleInterest={toggleInterest}
          onChangeExperience={setExperience}
          onChangeWeeklyMinutes={setWeeklyMinutes}
          onStartQuiz={() => void handleStartQuiz()}
        />
      )}

      {/* Stage 2: Centered 10-Question Interactive Option Cards */}
      {stage === 'quiz' && currentQ && (
        <div
          key={`disc-quiz-${currentQ.question_id}`}
          className="pl-step-enter max-w-3xl mx-auto pl-bento-shell p-5 sm:p-8 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-on-primary-container bg-primary-container px-3 py-1 rounded-full">
              Câu {qIdx + 1} / {questions.length} · {getClusterDisplayName(currentQ.cluster_slug)}
            </span>
            <span className="text-xs font-mono font-semibold text-on-surface-variant tabular-nums">
              Đã chọn {answeredCount}/{questions.length}
            </span>
          </div>
          <ProgressBar ratio={(qIdx + 1) / Math.max(1, questions.length)} heightClass="h-2" />

          <div className="space-y-1.5 pt-1">
            <span className="text-xs font-semibold text-primary">{currentQ.concept_title}</span>
            <h2 className="text-base sm:text-lg font-headline font-semibold text-on-surface leading-snug">
              {currentQ.prompt}
            </h2>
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
                  className={`w-full text-left p-4 rounded-2xl border text-xs sm:text-sm min-w-0 transition-[background-color,border-color,transform] duration-150 cursor-pointer flex items-start gap-3 ${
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

          <div className="flex items-center justify-between pt-3 border-t border-outline-variant/75">
            <button
              type="button"
              disabled={qIdx === 0}
              onClick={() => setQIdx((i) => Math.max(0, i - 1))}
              className="px-4 py-2 rounded-full bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface disabled:opacity-40 cursor-pointer transition-colors"
            >
              Câu trước
            </button>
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

      {/* Stage 3: Soft Bento Results + Transparent 4-Weight Breakdown */}
      {stage === 'results' && result && (
        <div key="disc-results" className="pl-step-enter space-y-5" data-testid="discovery-results-panel">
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
                Hệ thống tính điểm minh bạch dựa trên 4 trọng số để bạn chọn đúng xuất phát điểm:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SCORE_WEIGHTS.map((w) => (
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

          <div className="grid grid-cols-1 gap-4">
            {result.recommended_blueprints.map((bp, idx) => {
              const isSeBp = bp.path_mode === 'se_adaptive' || bp.slug === 'fresher-se-core'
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
                  reasons={bp.reasons}
                  guardrailNote={bp.guardrail_note}
                  actionsSlot={
                    isSeBp ? (
                      <SlideActionButton
                        variant="brand"
                        disabled={applyingSlug !== null}
                        onClick={() => void handleChooseBlueprint(bp, 'roadmap')}
                        testId={`discovery-choose-placement-${bp.slug}`}
                        className="px-5 py-2.5 text-xs"
                      >
                        {applyingSlug === bp.slug ? 'Đang thiết lập...' : 'Bắt đầu Lộ trình SE Toàn diện'}
                      </SlideActionButton>
                    ) : (
                      <>
                        <SlideActionButton
                          variant="brand"
                          disabled={applyingSlug !== null}
                          onClick={() => void handleChooseBlueprint(bp, 'placement')}
                          testId={`discovery-choose-placement-${bp.slug}`}
                          className="px-5 py-2.5 text-xs"
                        >
                          {applyingSlug === bp.slug
                            ? 'Đang thiết lập...'
                            : 'Chọn lộ trình & Định vị Đầu vào (Bước 2)'}
                        </SlideActionButton>
                        <button
                          type="button"
                          disabled={applyingSlug !== null}
                          onClick={() => void handleChooseBlueprint(bp, 'roadmap')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-container-low hover:bg-surface-container text-on-surface-variant hover:text-on-surface text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          <span>Bỏ qua Định vị, vào thẳng Lộ trình</span>
                        </button>
                      </>
                    )
                  }
                />
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
