import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Code2,
  Layers,
  Lock,
  ShieldCheck,
} from 'lucide-react'
import { ApiDomainError, apiCompletePlaybook, apiGetConceptPlaybook } from '../../api'
import { ArchitectureMotionPlayer } from '../../components/learner/ArchitectureMotionPlayer'
import { ConceptWorkspaceBar } from '../../components/learner/ConceptWorkspaceBar'
import { ConceptModeBanner } from '../../components/learner/ConceptModeBanner'
import {
  PlaybookQuickCheckPanel,
  type QuickCheckErrorFeedback,
  type QuickCheckSelfReviewOutcome,
} from '../../components/learner/PlaybookQuickCheckPanel'
import { PlaybookReflectionCard } from '../../components/learner/PlaybookReflectionCard'
import { PlaybookTocCard } from '../../components/learner/PlaybookTocCard'
import { PortalTransitionLoader } from '../../components/learner/PortalTransitionLoader'
import { DepthBadge } from '../../components/ui/DepthBadge'
import { MarkdownRenderer } from '../../components/ui/MarkdownRenderer'
import { ProgressBar } from '../../components/ui/ProgressBar'
import { RetentionMeter } from '../../components/ui/RetentionMeter'
import { SlideActionButton } from '../../components/ui/SlideActionButton'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { useAsyncQuery } from '../../hooks/useAsyncQuery'
import type { DomainRoadmapNode } from '../../types'
import { extractReflectionHints, getDomainDisplayName } from '../../utils/learningUiFormatters'
import { generateSubmissionId } from '../../utils/submission'

interface LessonPlaybookPageProps {
  domainSlug: string
  conceptSlug: string
  initialNode?: DomainRoadmapNode | null
  onBackToRoadmap: () => void
  onStartDepthProbe: (slug: string) => void
  onStartCodeSandbox: (slug: string) => void
  onProgressMutated?: () => void
}

export function LessonPlaybookPage({
  domainSlug,
  conceptSlug,
  initialNode = null,
  onBackToRoadmap,
  onStartDepthProbe,
  onStartCodeSandbox,
  onProgressMutated,
}: LessonPlaybookPageProps) {
  const [completing, setCompleting] = useState(false)
  const [completeError, setCompleteError] = useState<string | null>(null)
  const [quickCheckError, setQuickCheckError] = useState<QuickCheckErrorFeedback | null>(null)
  const [quickCheckExplanations, setQuickCheckExplanations] = useState<Record<string, string>>({})
  const [selfReviewOutcome, setSelfReviewOutcome] = useState<QuickCheckSelfReviewOutcome | null>(null)
  const [selfReviewResetting, setSelfReviewResetting] = useState(false)
  const [cooldownSeconds, setCooldownSeconds] = useState(0)
  const [completedOverride, setCompletedOverride] = useState(false)
  const [selfCheckConfirmed, setSelfCheckConfirmed] = useState(false)
  const [microCheckAnswers, setMicroCheckAnswers] = useState<Record<string, string>>({})

  useEffect(() => {
    setCompletedOverride(false)
    setSelfReviewOutcome(null)
    setSelfReviewResetting(false)
    setMicroCheckAnswers({})
    setQuickCheckExplanations({})
    setQuickCheckError(null)
    setCompleteError(null)
    setSelfCheckConfirmed(false)
    setCooldownSeconds(0)
  }, [conceptSlug])

  useEffect(() => {
    if (cooldownSeconds <= 0) return
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldownSeconds])

  const { data, loading, errorMessage, refetch } = useAsyncQuery(
    (signal) => apiGetConceptPlaybook(domainSlug, conceptSlug, signal),
    [domainSlug, conceptSlug],
    {
      initialData:
        initialNode && initialNode.slug === conceptSlug
          ? { domain_slug: domainSlug, domain_title: domainSlug, node: initialNode }
          : null,
      cacheKey: `learner:playbook:${domainSlug}:${conceptSlug}`,
    },
  )

  const node = data?.node ?? (initialNode && initialNode.slug === conceptSlug ? initialNode : null)
  const domainTitle = data?.domain_title ?? getDomainDisplayName(domainSlug)
  const isPlaybookCompleted = Boolean(
    completedOverride || node?.playbook_completed || node?.placement_cleared,
  )
  const isQuickCheckCompleted = Boolean(
    !selfReviewResetting && (completedOverride || node?.playbook_explicitly_completed),
  )
  const microChecks = node?.diagram_dsl_json?.micro_checks ?? []
  const hasMicroChecks = microChecks.length > 0
  const showBottomCompletedBanner = Boolean(
    isPlaybookCompleted && !(node?.placement_cleared && !isQuickCheckCompleted && hasMicroChecks),
  )

  async function handleCompletePlaybook() {
    if (!node || completing || cooldownSeconds > 0) return
    setCompleting(true)
    setCompleteError(null)
    setQuickCheckError(null)
    try {
      const quickCheckPayload = Object.entries(microCheckAnswers).map(
        ([question_id, selected_option]) => ({ question_id, selected_option }),
      )
      const res = await apiCompletePlaybook(
        domainSlug,
        node.slug,
        generateSubmissionId(),
        quickCheckPayload,
        hasMicroChecks,
      )
      if (res.quick_check_explanations) {
        setQuickCheckExplanations(res.quick_check_explanations)
      }
      if (
        node.depth_level_norm >= 0.75 &&
        typeof res.quick_check_total === 'number' &&
        res.quick_check_total > 0 &&
        typeof res.quick_check_correct === 'number'
      ) {
        setSelfReviewOutcome({
          passed: Boolean(res.quick_check_passed),
          correct: res.quick_check_correct,
          total: res.quick_check_total,
          correctKeys: res.quick_check_correct_keys ?? {},
        })
      } else {
        setSelfReviewOutcome(null)
      }
      setSelfReviewResetting(false)
      setCompletedOverride(res.quick_check_passed !== false)
      onProgressMutated?.()
    } catch (err) {
      if (err instanceof ApiDomainError && err.errorCode === 'QUICK_CHECK_NOT_PASSED') {
        const rawSections = err.detail.review_sections
        const reviewSections = Array.isArray(rawSections)
          ? rawSections.map((item) => String(item))
          : []
        setQuickCheckError({
          message: err.message,
          correct: typeof err.detail.correct === 'number' ? err.detail.correct : undefined,
          total: typeof err.detail.total === 'number' ? err.detail.total : undefined,
          reviewSections,
        })
        const retryWait =
          typeof err.detail.retry_after_seconds === 'number' ? err.detail.retry_after_seconds : 20
        setCooldownSeconds(Math.max(5, Math.min(60, retryWait)))
      } else {
        setCompleteError(
          err instanceof Error ? err.message : 'Không thể ghi nhận hoàn thành bài giảng',
        )
      }
    } finally {
      setCompleting(false)
    }
  }

  const markdown =
    node?.lesson_markdown && node.lesson_markdown.trim().length > 0
      ? node.lesson_markdown
      : `## ${node?.title ?? conceptSlug}\n\nNội dung bài học lý thuyết đang được cập nhật.`

  const tocSections = markdown
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^##\s+\d+\.\s+/.test(l))
    .map((l) => {
      const m = l.match(/^##\s+(\d+)\.\s+(.*)$/)
      return { id: `playbook-sec-${m?.[1] ?? '1'}`, num: m?.[1] ?? '1', title: m?.[2] ?? l.slice(3) }
    })

  const reflectionIdx = markdown.indexOf('## 5.')
  const reflectionQuestions = (() => {
    if (reflectionIdx < 0) return []
    return markdown
      .slice(reflectionIdx)
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /^\d+\.\s+/.test(l))
      .map((l) => l.replace(/^\d+\.\s+/, ''))
  })()
  const bodyMarkdown =
    reflectionIdx >= 0 && reflectionQuestions.length > 0
      ? markdown.slice(0, reflectionIdx).trimEnd()
      : markdown
  const reflectionHints = extractReflectionHints(bodyMarkdown, node?.diagram_dsl_json)

  const estReadMinutes = Math.max(3, Math.round(markdown.split(/\s+/).length / 180))

  const prereqItems =
    node?.prerequisite_titles && node.prerequisite_titles.length > 0
      ? node.prerequisite_titles
      : (node?.prerequisites ?? []).map((slug) => ({ slug, title: slug }))

  return (
    <section
      className="w-full pb-10 space-y-6"
      data-testid={loading && !node ? 'lesson-playbook-loading' : 'lesson-playbook-page'}
    >
      <ConceptWorkspaceBar
        backLabel="Quay lại"
        backAriaLabel={`Quay lại lộ trình ${domainTitle}`}
        onBack={onBackToRoadmap}
        domainTitle={domainTitle}
        conceptLabel={node?.title ?? conceptSlug}
        currentStep="playbook"
        playbookCompleted={isPlaybookCompleted}
        depthNorm={node?.depth_level_norm ?? 0}
        highestVerifiedTier={node?.highest_verified_tier ?? 0}
        hasCodeChallenge={Boolean(node?.has_code_challenge)}
        showStepper={Boolean(node)}
        onSelectStep={(step) => {
          if (!node) return
          if (step === 'depth_probe') onStartDepthProbe(node.slug)
          if (step === 'engineering_lab') onStartCodeSandbox(node.slug)
        }}
        rightSlot={
          node ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary-container text-on-primary-container text-xs font-semibold">
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tầng {node.tier}</span>
              </span>
              <DepthBadge depthNorm={node.depth_level_norm} isEligible={node.is_eligible} />
            </div>
          ) : undefined
        }
      />

      {loading && !node && (
        <PortalTransitionLoader
          variant="inline"
          message="Plumi đang chuẩn bị bài giảng Playbook..."
          subtitle="Tải sơ đồ kiến trúc tương tác và câu hỏi kiểm tra nhanh."
        />
      )}

      {!loading && errorMessage && !node && (
        <StatusAlertBanner variant="error" message={errorMessage} onRetry={refetch} />
      )}

      {node && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Editorial Playbook Reader (8 cols) crisp card on sunlit paper canvas */}
          <article className="lg:col-span-8 pl-bento-shell p-6 sm:p-8 space-y-6">
            {!node.is_eligible && (
              <StatusAlertBanner
                variant="warning"
                title="Chủ đề này chưa mở khóa kiểm tra"
                message={`Bạn cần đạt mức Hiểu bản chất (75%) ở các bài tiên quyết (${prereqItems.map((p) => p.title).join(', ')}) trước khi làm bài đánh giá của chủ đề này.`}
                actionSlot={
                  <button
                    type="button"
                    onClick={onBackToRoadmap}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-tertiary text-white text-xs font-bold cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Về Lộ trình</span>
                  </button>
                }
              />
            )}

            <header className="pb-5 border-b border-outline-variant space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-outline">
                <span>Bước 1 · Lý thuyết &amp; Mô hình Tư duy</span>
                <span>·</span>
                <span className="tabular-nums">~{estReadMinutes} phút đọc</span>
                <span>·</span>
                <span>Tầng {node.tier}</span>
              </div>
              <h1 className="text-2xl sm:text-[28px] font-semibold text-on-surface tracking-tight leading-snug">
                {node.title}
              </h1>
            </header>

            {node.depth_level_norm >= 0.75 && (
              <ConceptModeBanner
                bannerTestId="playbook-reread-banner"
                detail={`Mastery ${Math.round(node.depth_level_norm * 100)}% · Xem lại không trừ điểm`}
              />
            )}

            {node.diagram_dsl_json && node.diagram_dsl_json.nodes?.length > 0 && (
              <ArchitectureMotionPlayer dsl={node.diagram_dsl_json} />
            )}

            <MarkdownRenderer markdown={bodyMarkdown} />

            {/* Interactive Section 5 Reflection & Comparison Card (#7) */}
            <PlaybookReflectionCard
              conceptSlug={conceptSlug}
              questions={reflectionQuestions}
              hints={reflectionHints}
            />

            {/* End-of-Lesson Quick Self-Check & Playbook Completion Gate (INV-SEQ-01) */}
            <div className="mt-8 pt-6 border-t border-surface-container space-y-4">
              {completeError && (
                <StatusAlertBanner variant="error" message={completeError} />
              )}

              {hasMicroChecks && (
                <PlaybookQuickCheckPanel
                  microChecks={microChecks}
                  selectedAnswers={microCheckAnswers}
                  onSelectAnswer={(qid, opt) => {
                    setMicroCheckAnswers((prev) => ({ ...prev, [qid]: opt }))
                    setQuickCheckError(null)
                  }}
                  isPlaybookCompleted={isQuickCheckCompleted}
                  placementCleared={Boolean(node.placement_cleared)}
                  depthLevelNorm={node.depth_level_norm}
                  onProceedToDepthProbe={
                    node.is_eligible ? () => onStartDepthProbe(node.slug) : undefined
                  }
                  explanations={quickCheckExplanations}
                  selfReviewOutcome={selfReviewOutcome}
                  onResetSelfReview={() => {
                    setSelfReviewOutcome(null)
                    setSelfReviewResetting(true)
                    setCompletedOverride(false)
                    setMicroCheckAnswers({})
                    setQuickCheckExplanations({})
                    setQuickCheckError(null)
                  }}
                  submitting={completing}
                  cooldownSeconds={cooldownSeconds}
                  errorFeedback={quickCheckError}
                  onSubmit={() => void handleCompletePlaybook()}
                />
              )}

              {showBottomCompletedBanner ? (
                <div
                  role="status"
                  aria-live="polite"
                  className={`${completedOverride ? 'pl-tab-panel-enter ' : ''}relative overflow-hidden p-5 sm:p-6 rounded-2xl pl-bento-card border flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
                >
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-0 w-11 h-10 rounded-br-[20px] bg-brand text-on-brand flex items-center justify-center pr-0.5 pb-0.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <div className="pl-9 text-xs sm:text-sm space-y-0.5">
                    <p className="font-semibold text-on-surface">
                      Đã hoàn thành bài giảng lý thuyết
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      Sẵn sàng bước sang Kiểm tra Đào sâu 5 tầng để kiểm chứng và nâng bậc năng lực.
                    </p>
                  </div>
                  <SlideActionButton
                    disabled={!node.is_eligible}
                    onClick={() => onStartDepthProbe(node.slug)}
                    className="px-5 py-2.5 text-xs sm:text-sm shrink-0"
                    testId="proceed-to-depth-probe-btn"
                  >
                    Vào Kiểm tra Đào sâu 5 tầng
                  </SlideActionButton>
                </div>
              ) : !hasMicroChecks ? (
                <div className="p-5 rounded-2xl bg-surface-container-low border border-outline-variant space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-sm font-bold text-on-surface">
                      Xác nhận nắm vững Lý thuyết trước khi kiểm tra
                    </h2>
                    <p className="text-xs text-on-surface-variant leading-relaxed">
                      Hãy đảm bảo bạn đã đọc kỹ cơ chế hoạt động, các ví dụ và cạm bẫy phổ biến ở trên trước khi bước vào đánh giá 5 tầng.
                    </p>
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-on-surface cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={selfCheckConfirmed}
                      onChange={(e) => setSelfCheckConfirmed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-primary rounded cursor-pointer"
                      data-testid="playbook-selfcheck-checkbox"
                    />
                    <span className="leading-relaxed font-medium">
                      Tôi đã nắm được khái niệm cốt lõi, cơ chế vận hành và các lưu ý thực tế của chủ đề{' '}
                      <strong>{node.title}</strong>.
                    </span>
                  </label>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={!node.is_eligible || completing || !selfCheckConfirmed}
                      onClick={() => void handleCompletePlaybook()}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary transition-colors text-xs sm:text-sm font-bold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                      data-testid="complete-playbook-btn"
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {completing ? 'Đang chấm & ghi nhận...' : 'Hoàn thành Bài học Lý thuyết'}
                      </span>
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </article>

          {/* Sticky Sidebar (4 cols) */}
          <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
            <PlaybookTocCard conceptSlug={conceptSlug} sections={tocSections} />

            <div className="pl-bento-card p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-primary" aria-hidden="true" />
                <h2 className="text-sm font-headline font-semibold text-on-surface">
                  Tiến độ &amp; Bước tiếp theo
                </h2>
              </div>

              <div className="py-3 border-y border-outline-variant space-y-3">
                <div className="space-y-1.5" data-testid="playbook-mastery-progress">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-on-surface-variant font-medium">Mức độ nắm vững</span>
                    <span className="font-mono font-semibold text-primary tabular-nums">
                      {Math.round(node.depth_level_norm * 100)}%
                    </span>
                  </div>
                  <ProgressBar
                    ratio={node.depth_level_norm}
                    colorClass="bg-primary"
                    trackClass="bg-surface-container"
                    heightClass="h-2"
                    ariaLabel="Mức độ nắm vững"
                  />
                </div>
                <RetentionMeter
                  retention={node.retention_ebbinghaus}
                  needsReview={node.needs_review}
                  active={node.depth_level_norm >= 0.5}
                  nextReviewDueAt={node.next_review_due_at}
                  showSchedule
                />
              </div>

              <div className="text-xs text-on-surface-variant space-y-1">
                <span className="font-semibold text-on-surface block">Kiến thức nền liên quan:</span>
                <p>
                  {prereqItems.length > 0
                    ? prereqItems.map((p) => p.title).join(', ')
                    : 'Chủ đề nền tảng gốc (không yêu cầu bài trước)'}
                </p>
              </div>

              <div className="pt-2 space-y-2.5">
                {node.is_eligible && !isPlaybookCompleted && (
                  <p className="text-[11px] font-medium text-tertiary">
                    Cần đọc và xác nhận hoàn thành Bài giảng Lý thuyết trước khi mở kiểm tra.
                  </p>
                )}
                <button
                  type="button"
                  disabled={!node.is_eligible || !isPlaybookCompleted}
                  onClick={() => onStartDepthProbe(node.slug)}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full text-xs sm:text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors ${
                    showBottomCompletedBanner
                      ? 'bg-surface-bright hover:bg-surface-container-low border border-outline-variant hover:border-brand text-on-surface'
                      : 'bg-brand hover:bg-brand-deep text-on-brand'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Kiểm tra Đào sâu 5 tầng</span>
                </button>
                {node.has_code_challenge && (
                  <button
                    type="button"
                    disabled={
                      !node.is_eligible ||
                      node.depth_level_norm < 0.75 ||
                      (node.highest_verified_tier ?? 0) < 5
                    }
                    onClick={() => onStartCodeSandbox(node.slug)}
                    title={
                      node.depth_level_norm < 0.75 || (node.highest_verified_tier ?? 0) < 5
                        ? 'Hoàn thành Kiểm tra Đào sâu 5 tầng (đạt Tầng 5 và >= 75%) để mở khóa Engineering Lab'
                        : 'Thực hành Engineering Lab'
                    }
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-bold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    {node.depth_level_norm < 0.75 || (node.highest_verified_tier ?? 0) < 5 ? (
                      <Lock className="w-4 h-4 text-outline" aria-hidden="true" />
                    ) : (
                      <Code2 className="w-4 h-4 text-primary" aria-hidden="true" />
                    )}
                    <span>
                      {node.depth_level_norm < 0.75 || (node.highest_verified_tier ?? 0) < 5
                        ? 'Engineering Lab (Mở ở Tầng 5)'
                        : 'Thực hành Lập trình'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onBackToRoadmap}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-surface-bright border border-outline-variant text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Quay về Bản đồ Lộ trình</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </section>
  )
}
