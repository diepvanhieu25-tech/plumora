import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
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
import {
  PlaybookQuickCheckPanel,
  type QuickCheckErrorFeedback,
} from '../../components/learner/PlaybookQuickCheckPanel'
import { DepthBadge } from '../../components/ui/DepthBadge'
import { MarkdownRenderer } from '../../components/ui/MarkdownRenderer'
import { RetentionMeter } from '../../components/ui/RetentionMeter'
import { StatusAlertBanner } from '../../components/ui/StatusAlertBanner'
import { useAsyncQuery } from '../../hooks/useAsyncQuery'
import type { DomainRoadmapNode } from '../../types'
import { cleanMathText } from '../../utils/learningUiFormatters'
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
  const [cooldownSeconds, setCooldownSeconds] = useState(0)
  const [completedOverride, setCompletedOverride] = useState(false)
  const [selfCheckConfirmed, setSelfCheckConfirmed] = useState(false)
  const [checkedReflections, setCheckedReflections] = useState<Record<string, boolean>>({})
  const [microCheckAnswers, setMicroCheckAnswers] = useState<Record<string, string>>({})
  const [readProgress, setReadProgress] = useState(0.08)

  useEffect(() => {
    if (cooldownSeconds <= 0) return
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldownSeconds])

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement
      const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight)
      setReadProgress(Math.min(1, Math.max(0.08, window.scrollY / scrollable)))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [conceptSlug])

  const { data, loading, errorMessage, refetch } = useAsyncQuery(
    (signal) => apiGetConceptPlaybook(domainSlug, conceptSlug, signal),
    [domainSlug, conceptSlug],
    {
      initialData:
        initialNode && initialNode.slug === conceptSlug
          ? { domain_slug: domainSlug, domain_title: domainSlug, node: initialNode }
          : null,
    },
  )

  const node = data?.node ?? (initialNode && initialNode.slug === conceptSlug ? initialNode : null)
  const domainTitle = data?.domain_title ?? domainSlug
  const isPlaybookCompleted = Boolean(completedOverride || node?.playbook_completed)
  const microChecks = node?.diagram_dsl_json?.micro_checks ?? []
  const hasMicroChecks = microChecks.length > 0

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
      setCompletedOverride(true)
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

  const reflectionQuestions = (() => {
    const idx = markdown.indexOf('## 5.')
    if (idx < 0) return []
    return markdown
      .slice(idx)
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /^\d+\.\s+/.test(l))
      .map((l) => l.replace(/^\d+\.\s+/, ''))
  })()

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
        backLabel={`Lộ trình (${domainTitle})`}
        onBack={onBackToRoadmap}
        domainTitle={domainTitle}
        conceptLabel={node?.title ?? conceptSlug}
        currentStep="playbook"
        playbookCompleted={isPlaybookCompleted}
        depthNorm={node?.depth_level_norm ?? 0}
        highestVerifiedTier={node?.highest_verified_tier ?? 0}
        hasCodeChallenge={Boolean(node?.has_code_challenge)}
        showStepper={Boolean(node)}
        readingProgress={node ? readProgress : undefined}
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-96 rounded-xl bg-surface-bright border border-outline-variant" />
          <div className="lg:col-span-4 h-64 rounded-xl bg-surface-bright border border-outline-variant" />
        </div>
      )}

      {!loading && errorMessage && !node && (
        <StatusAlertBanner variant="error" message={errorMessage} onRetry={refetch} />
      )}

      {node && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Playbook Reader (8 cols) */}
          <article className="lg:col-span-8 bg-surface-bright rounded-xl border border-outline-variant p-6 sm:p-8 space-y-6">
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
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Mục tiêu chặng này: nắm chắc mô hình tư duy, cơ chế tầng sâu và các đánh đổi kiến trúc để tự tin bước vào luyện tập thích ứng 5 cấp độ &amp; Engineering Lab.
              </p>
            </header>

            {node.depth_level_norm >= 0.75 && (
              <div
                data-testid="playbook-reread-banner"
                className="rounded-lg border border-outline-variant border-l-[3px] border-l-primary bg-surface-container-low px-4 py-3 text-xs leading-relaxed text-on-surface-variant"
              >
                <strong className="text-on-surface">
                  Chế độ Xem lại Playbook (Mastery {Math.round(node.depth_level_norm * 100)}%):
                </strong>{' '}
                Đọc lại lý thuyết không làm thay đổi hay trừ điểm Mastery đã đạt. Khi muốn làm mới
                chu kỳ ghi nhớ Ebbinghaus, hãy chọn Kiểm tra Đào sâu / Ôn tập.
              </div>
            )}

            {node.diagram_dsl_json && node.diagram_dsl_json.nodes?.length > 0 && (
              <ArchitectureMotionPlayer dsl={node.diagram_dsl_json} />
            )}

            <MarkdownRenderer markdown={markdown} />

            {/* Interactive Section 5 Reflection Cards (D-38) */}
            {reflectionQuestions.length > 0 && (
              <div className="mt-6 pt-5 border-t border-outline-variant space-y-3">
                <h2 className="text-sm font-headline font-semibold text-on-surface">
                  Tự kiểm chứng nhanh trước khi sang bước luyện tập
                </h2>
                <div className="divide-y divide-outline-variant border-t border-b border-outline-variant">
                  {reflectionQuestions.map((q, idx) => {
                    const reflectionKey = `${conceptSlug}:${idx}`
                    const checked = Boolean(checkedReflections[reflectionKey])
                    return (
                      <div
                        key={reflectionKey}
                        data-testid="playbook-reflection-card"
                        className={`py-3 px-2 transition-colors ${
                          checked ? 'bg-primary-container/25' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-xs sm:text-sm text-on-surface font-medium leading-relaxed">
                            <span className="font-mono font-semibold text-outline mr-1.5 tabular-nums">
                              Q{idx + 1}.
                            </span>
                            {cleanMathText(q)}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setCheckedReflections((prev) => ({
                                ...prev,
                                [reflectionKey]: !prev[reflectionKey],
                              }))
                            }
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold shrink-0 cursor-pointer transition-colors ${
                              checked
                                ? 'bg-brand text-on-brand'
                                : 'bg-surface-bright border border-outline-variant text-on-surface-variant hover:border-brand'
                            }`}
                          >
                            {checked ? 'Đã suy ngẫm' : 'Đánh dấu'}
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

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
                  isPlaybookCompleted={isPlaybookCompleted}
                  explanations={quickCheckExplanations}
                  submitting={completing}
                  cooldownSeconds={cooldownSeconds}
                  errorFeedback={quickCheckError}
                  onSubmit={() => void handleCompletePlaybook()}
                />
              )}

              {isPlaybookCompleted ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="p-5 rounded-xl bg-primary-container/40 border border-primary/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="text-xs sm:text-sm space-y-0.5">
                      <p className="font-semibold text-on-primary-container">
                        Đã hoàn thành bài giảng lý thuyết.
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        Sẵn sàng bước sang Kiểm tra Đào sâu 5 tầng để kiểm chứng và nâng bậc năng lực.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!node.is_eligible}
                    onClick={() => onStartDepthProbe(node.slug)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary hover:bg-primary-dim text-on-primary transition-colors text-xs sm:text-sm font-bold disabled:opacity-45 cursor-pointer shrink-0"
                    data-testid="proceed-to-depth-probe-btn"
                  >
                    <span>Vào Kiểm tra Đào sâu 5 tầng</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ) : !hasMicroChecks ? (
                <div className="p-5 rounded-xl bg-surface-container-low border border-outline-variant space-y-4">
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
          <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-20">
            {tocSections.length > 0 && (
              <nav
                aria-label="Mục lục Playbook 5 phần"
                data-testid="playbook-toc"
                className="bg-surface-bright rounded-xl border border-outline-variant p-5 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-primary" aria-hidden="true" />
                  <h2 className="text-xs font-headline font-semibold text-on-surface">
                    Mục lục Playbook ({tocSections.length} phần)
                  </h2>
                </div>
                <ol className="space-y-1.5">
                  {tocSections.map((sec) => (
                    <li key={sec.id}>
                      <a
                        href={`#${sec.id}`}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-on-surface-variant hover:bg-primary-container/35 hover:text-primary transition-colors"
                      >
                        <span className="w-5 h-5 rounded-full bg-surface-container text-primary font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                          {sec.num}
                        </span>
                        <span className="truncate">{sec.title}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            )}

            <div className="bg-surface-bright rounded-xl border border-outline-variant p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-primary" aria-hidden="true" />
                <h2 className="text-sm font-headline font-semibold text-on-surface">
                  Tiến độ &amp; Bước tiếp theo
                </h2>
              </div>

              <div className="py-3 border-y border-outline-variant space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-on-surface-variant font-medium">Mức độ nắm vững</span>
                  <span className="font-mono font-semibold text-on-surface tabular-nums">
                    {Math.round(node.depth_level_norm * 100)}%
                  </span>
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
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs sm:text-sm font-bold shadow-sm disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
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
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-bold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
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
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-outline-variant text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer transition-colors"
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
