import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  Loader2,
  SkipForward,
  Target,
} from 'lucide-react'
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
import { SeCompetencyRadarChart } from '../../components/learner/SeCompetencyRadarChart'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'

interface OnboardingDiscoveryPageProps {
  onSkipToHub: () => void
  onSelectBlueprintForPlacement: (domainSlug: string, blueprintSlug: string) => void
  onOpenRoadmap: (domainSlug: string) => void
  onDiscoveryCompleted?: () => void
}

const INTEREST_OPTIONS = [
  { id: 'backend', label: 'Backend & Hệ thống API', desc: 'HTTP, Database, Caching, Security' },
  { id: 'frontend', label: 'Frontend & Kiến trúc Web', desc: 'DOM, State, Performance, XSS/CSRF' },
  { id: 'data_engineering', label: 'Data Engineering & Pipeline', desc: 'SQL nâng cao, Data Warehouse, ETL' },
  { id: 'testing_qa', label: 'Testing / QA & Độ tin cậy', desc: 'Contract Test, Load/Chaos, SLO' },
  { id: 'devops', label: 'DevOps & Hạ tầng Container', desc: 'Linux, Docker, CI/CD, Observability' },
  { id: 'unsure_core', label: 'Chưa rõ — Xây nền tảng SE toàn diện', desc: 'Trục SDLC cốt lõi cho người mới' },
]

const EXPERIENCE_OPTIONS: Array<{ id: 'beginner' | 'fresher' | 'junior_plus'; label: string }> = [
  { id: 'beginner', label: 'Sinh viên / Mới chuyển ngành' },
  { id: 'fresher', label: 'Fresher (0–1 năm kinh nghiệm)' },
  { id: 'junior_plus', label: 'Junior+ (Muốn đào sâu kiến trúc)' },
]

const WEEKLY_OPTIONS = [
  { minutes: 120, label: '2 giờ/tuần' },
  { minutes: 240, label: '4 giờ/tuần' },
  { minutes: 420, label: '7 giờ/tuần' },
]

export function OnboardingDiscoveryPage({
  onSkipToHub,
  onSelectBlueprintForPlacement,
  onOpenRoadmap,
  onDiscoveryCompleted,
}: OnboardingDiscoveryPageProps) {
  const [stage, setStage] = useState<'survey' | 'quiz' | 'results' | 'readonly'>('survey')
  const [savedProfile, setSavedProfile] = useState<DiscoveryStatusResponse['profile']>(null)
  const [completedAt, setCompletedAt] = useState<string | null>(null)
  const [interests, setInterests] = useState<string[]>(['backend'])
  const [experience, setExperience] = useState<'beginner' | 'fresher' | 'junior_plus'>('beginner')
  const [weeklyMinutes, setWeeklyMinutes] = useState<number>(240)

  const [questions, setQuestions] = useState<DiscoveryQuestionItem[]>([])
  const [qIdx, setQIdx] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [result, setResult] = useState<DiscoverySubmitResponse | null>(null)

  const [busy, setBusy] = useState(false)
  const [applyingSlug, setApplyingSlug] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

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
      if (id === 'unsure_core') return ['unsure_core']
      const withoutUnsure = prev.filter((x) => x !== 'unsure_core')
      if (withoutUnsure.includes(id)) {
        const next = withoutUnsure.filter((x) => x !== id)
        return next.length > 0 ? next : ['unsure_core']
      }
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
    <section className="w-full mx-auto py-4 space-y-6" data-testid="onboarding-discovery-page">
      {/* Top Banner + Skip Button */}
      <div className="bg-surface-bright rounded-xl border border-outline-variant p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-secondary-container text-on-secondary-container text-xs font-medium">
            <Compass className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
            <span>Bước 1 / 2 · Chẩn đoán năng lực &amp; Gợi ý lộ trình</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-on-surface">
            Khám phá điểm mạnh &amp; chọn lộ trình Kỹ sư Phần mềm phù hợp
          </h1>
        </div>
        {stage !== 'readonly' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSkip()}
            data-testid="skip-discovery-btn"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-surface-container-low hover:bg-surface-container border border-outline-variant text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer shrink-0 transition-colors duration-150"
          >
            <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Bỏ qua, tự chọn chuyên ngành</span>
          </button>
        )}
      </div>

      {error && <StatusAlertBanner variant="error" message={error} />}

      {stage === 'readonly' && savedProfile && (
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
              <SeCompetencyRadarChart radar={savedProfile.cluster_scores} />
            </div>
            <div className="lg:col-span-5 space-y-3 text-xs text-on-surface-variant">
              <h2 className="text-base font-semibold text-on-surface">Tổng quan Năng lực 5 Cụm SE</h2>
              <p>
                Quỹ thời gian cam kết: <strong className="text-on-surface">{savedProfile.weekly_minutes} phút/tuần</strong> · Đã
                trả lời <strong className="text-on-surface">{savedProfile.answered_count}</strong> câu chẩn đoán gốc.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {savedProfile.recommended_blueprints.map((bp) => (
                  <button
                    key={bp.slug}
                    type="button"
                    onClick={() => onOpenRoadmap(bp.primary_domain_slug)}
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
      )}

      {/* STAGE 1: SURVEY */}
      {stage === 'survey' && (
        <div key="disc-survey" className="pl-step-enter bg-surface-bright rounded-xl border border-outline-variant p-6 space-y-6">
          <div className="space-y-2.5">
            <h2 className="text-sm font-headline font-bold text-on-surface">
              1. Bạn quan tâm nhất tới hướng Kỹ sư Phần mềm nào? (chọn tối đa 2)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {INTEREST_OPTIONS.map((opt) => {
                const selected = interests.includes(opt.id)
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleInterest(opt.id)}
                    className={`text-left p-3.5 rounded-xl border transition-colors duration-150 cursor-pointer space-y-1 ${
                      selected
                        ? 'bg-primary-container/60 border-primary ring-1 ring-primary/25'
                        : 'bg-surface-container-low border-outline-variant hover:border-primary/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-on-surface">{opt.label}</span>
                      {selected && <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />}
                    </div>
                    <p className="text-[11px] text-on-surface-variant">{opt.desc}</p>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-2">
              <h2 className="text-sm font-headline font-bold text-on-surface">
                2. Mức kinh nghiệm hiện tại của bạn
              </h2>
              <div className="space-y-2">
                {EXPERIENCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setExperience(opt.id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                      experience === opt.id
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-low text-on-surface border-outline-variant/50 hover:border-primary/40'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-sm font-headline font-bold text-on-surface">
                3. Quỹ thời gian học dự kiến mỗi tuần
              </h2>
              <div className="space-y-2">
                {WEEKLY_OPTIONS.map((opt) => (
                  <button
                    key={opt.minutes}
                    type="button"
                    onClick={() => setWeeklyMinutes(opt.minutes)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer flex items-center justify-between ${
                      weeklyMinutes === opt.minutes
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-low text-on-surface border-outline-variant/50 hover:border-primary/40'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <Clock className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-surface-container flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartQuiz()}
              data-testid="start-discovery-quiz-btn"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs sm:text-sm font-bold shadow-sm cursor-pointer disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Compass className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Bắt đầu 10 câu Chẩn đoán Nhanh (3 phút)</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* STAGE 2: 10-QUESTION MULTI-CLUSTER QUIZ */}
      {stage === 'quiz' && currentQ && (
        <div key={`disc-quiz-${currentQ.question_id}`} className="pl-step-enter bg-surface-bright rounded-xl border border-outline-variant p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-primary bg-primary-container px-3 py-1 rounded-md">
              Câu {qIdx + 1} / {questions.length} · Cụm {currentQ.cluster_slug}
            </span>
            <span className="text-xs font-mono text-on-surface-variant tabular-nums">
              Đã trả lời: {answeredCount}/{questions.length}
            </span>
          </div>
          <ProgressBar ratio={(qIdx + 1) / Math.max(1, questions.length)} heightClass="h-1.5" />

          <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/50 space-y-1.5">
            <span className="text-[11px] font-bold text-secondary">{currentQ.concept_title}</span>
            <p className="text-sm font-bold text-on-surface leading-relaxed">{currentQ.prompt}</p>
          </div>

          <div className="space-y-2">
            {Object.entries(currentQ.options).map(([k, v]) => {
              const chosen = answers[currentQ.question_id] === k
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.question_id]: k }))}
                  className={`w-full text-left p-3.5 rounded-xl border text-xs min-w-0 transition-colors duration-150 cursor-pointer flex items-start gap-2.5 ${
                    chosen
                      ? 'bg-primary-container/30 border-2 border-primary font-semibold'
                      : 'bg-surface-bright border-outline-variant/60 hover:border-primary/40'
                  }`}
                >
                  <span className="font-mono font-bold text-primary shrink-0">{k === 'UNSURE' ? '?' : k}.</span>
                  <span className="text-on-surface leading-relaxed min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{v}</span>
                </button>
              )
            })}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-surface-container">
            <button
              type="button"
              disabled={qIdx === 0}
              onClick={() => setQIdx((i) => Math.max(0, i - 1))}
              className="px-4 py-2 rounded-xl bg-surface-container-low text-xs font-bold text-on-surface disabled:opacity-40 cursor-pointer"
            >
              Câu trước
            </button>
            {qIdx < questions.length - 1 ? (
              <button
                type="button"
                disabled={!answers[currentQ.question_id]}
                onClick={() => setQIdx((i) => i + 1)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dim disabled:opacity-45 text-on-primary text-xs font-bold cursor-pointer"
              >
                <span>Câu tiếp theo</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSubmitQuiz()}
                data-testid="submit-discovery-quiz-btn"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dim disabled:opacity-45 text-on-primary text-xs font-bold cursor-pointer"
              >
                <span>{busy ? 'Đang phân tích...' : 'Xem kết quả & Gợi ý Lộ trình'}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* STAGE 3: TRANSPARENT TOP 3 RECOMMENDATIONS */}
      {stage === 'results' && result && (
        <div key="disc-results" className="pl-step-enter space-y-5" data-testid="discovery-results-panel">
          <div className="bg-white rounded-xl border border-outline-variant p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-5">
              <SeCompetencyRadarChart radar={result.cluster_scores} />
            </div>
            <div className="md:col-span-7 space-y-2.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container text-xs font-medium">
                <Target className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hồ sơ năng lực 5 cụm SE</span>
              </span>
              <h2 className="text-lg font-headline font-semibold text-on-surface">
                Top 3 Lộ trình Phù hợp nhất với Bạn
              </h2>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Hệ thống tính điểm minh bạch dựa trên 4 yếu tố: <strong>Định hướng (40%)</strong>,{' '}
                <strong>Vùng Phát triển Gần ZPD (35%)</strong>,{' '}
                <strong>Sẵn sàng Tiên quyết trên DAG (15%)</strong> và{' '}
                <strong>Quỹ thời gian (10%)</strong>. Chọn 1 lộ trình để chuyển sang{' '}
                <strong>Bước 2: Định vị Ban đầu cho mô hình RL</strong> (không hỏi lại các câu bạn vừa làm).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {result.recommended_blueprints.map((bp, idx) => (
              <article
                key={bp.slug}
                className={`bg-white rounded-xl p-5 border space-y-3 ${
                  idx === 0 ? 'border-2 border-primary' : 'border-outline-variant'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full bg-primary text-on-primary text-[11px] font-bold">
                        #{idx + 1} • Phù hợp {bp.fit_score}%
                      </span>
                      <span className="text-xs font-mono text-on-surface-variant">
                        {bp.subgraph_size} chủ đề • ~{bp.estimated_weeks} tuần
                      </span>
                    </div>
                    <h3 className="text-base font-headline font-semibold text-on-surface">
                      {bp.title}
                    </h3>
                    <p className="text-xs text-on-surface-variant">{bp.description}</p>
                  </div>
                </div>

                <ul className="space-y-1 text-xs text-on-surface">
                  {bp.reasons.map((r, rIdx) => (
                    <li key={rIdx} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>

                {bp.guardrail_note && (
                  <div className="p-2.5 rounded-xl bg-ai-sunlit-bg border border-ai-sunlit-border/40 text-xs text-ai-sunlit-text flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-tertiary shrink-0 mt-0.5" />
                    <span>{bp.guardrail_note}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-surface-container">
                  <button
                    type="button"
                    disabled={applyingSlug !== null}
                    onClick={() => void handleChooseBlueprint(bp, 'placement')}
                    data-testid={`discovery-choose-placement-${bp.slug}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <span>
                      {applyingSlug === bp.slug
                        ? 'Đang thiết lập...'
                        : 'Chọn lộ trình & Định vị Đầu vào (Bước 2)'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={applyingSlug !== null}
                    onClick={() => void handleChooseBlueprint(bp, 'roadmap')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-on-surface-variant hover:text-on-surface hover:bg-surface-container text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    <span>Bỏ qua Định vị, vào thẳng Lộ trình</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
