import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Compass, Cpu, Database, Layout, Server, ShieldCheck } from 'lucide-react'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { CircleNotch } from '@phosphor-icons/react/dist/csr/CircleNotch'
import { Clock } from '@phosphor-icons/react/dist/csr/Clock'
import { SkipForward } from '@phosphor-icons/react/dist/csr/SkipForward'
import { PlumoraMascot } from '../ui/PlumoraMascot'
import { ProgressBar } from '../ui/ProgressBar'
import { SlideActionButton } from '../ui/SlideActionButton'

export type ChallengeReadinessLevel = 'steady' | 'balanced' | 'deep_dive'

const TRACK_CHOICES: Array<{
  key: string
  title: string
  hint: string
  icon: typeof Layout
}> = [
  {
    key: 'ui_craft',
    title: 'Xây giao diện & trải nghiệm người dùng',
    hint: 'Sản phẩm nhìn thấy và chạm vào trực tiếp trên trình duyệt',
    icon: Layout,
  },
  {
    key: 'backend_logic',
    title: 'Xây logic nghiệp vụ, API & cơ sở dữ liệu',
    hint: 'Bộ máy xử lý chịu tải đứng sau mọi ứng dụng',
    icon: Cpu,
  },
  {
    key: 'data_pipeline',
    title: 'Xử lý đường ống & phân tích dữ liệu lớn',
    hint: 'Biến dữ liệu thô thành báo cáo và hệ thống tin cậy',
    icon: Database,
  },
  {
    key: 'infra_ops',
    title: 'Vận hành máy chủ, container & tự động hóa',
    hint: 'Giữ toàn bộ hệ thống chạy ổn định 24/7',
    icon: Server,
  },
  {
    key: 'quality_reliability',
    title: 'Săn lỗi, kiểm thử tự động & đảm bảo chất lượng',
    hint: 'Chốt chặn tin cậy trước khi sản phẩm ra mắt',
    icon: ShieldCheck,
  },
  {
    key: 'unsure_core',
    title: 'Chưa rõ mảng nào — muốn chắc nền tảng chung trước',
    hint: 'Plumi sẽ gợi ý lộ trình toàn diện từ gốc để bạn dễ định hướng',
    icon: Compass,
  },
]

const CHALLENGE_OPTIONS: Array<{
  id: ChallengeReadinessLevel
  label: string
  desc: string
  reaction: string
}> = [
  {
    id: 'steady',
    label: 'Vững chắc từng bước',
    desc: 'Ưu tiên chủ đề dễ tiếp cận để tự tin và thấy kết quả sớm',
    reaction: 'Tuyệt vời! Plumi sẽ ưu tiên bước đệm chắc chắn trước khi tăng dần độ khó.',
  },
  {
    id: 'balanced',
    label: 'Cân bằng nền & sâu',
    desc: 'Học chắc nền tảng cốt lõi rồi mở dần các bài thực chiến khó hơn',
    reaction: 'Rất hợp lý! Nhịp học này giúp bạn đi xa mà không bị quá tải.',
  },
  {
    id: 'deep_dive',
    label: 'Sẵn sàng thử thách sâu',
    desc: 'Kiên trì theo đuổi mảng hạ tầng hoặc dữ liệu dù bắt đầu từ nền mới',
    reaction: 'Tinh thần đáng nể! Plumi vẫn mở các lộ trình thử thách kèm ước tính thời gian rõ ràng.',
  },
]

const WEEKLY_OPTIONS = [
  { minutes: 120, label: '2 giờ / tuần', desc: 'Nhẹ nhàng ~20 phút mỗi ngày' },
  { minutes: 240, label: '4 giờ / tuần', desc: 'Nhịp ổn định, tiến bộ rõ từng tuần' },
  { minutes: 420, label: '7 giờ / tuần', desc: 'Tăng tốc ~1 giờ mỗi ngày' },
]

const EXPERIENCE_OPTIONS: Array<{
  id: 'beginner' | 'fresher' | 'junior_plus'
  label: string
  desc: string
  badge: string
}> = [
  {
    id: 'beginner',
    label: 'Mới bắt đầu hoàn toàn',
    desc: 'Chưa từng làm dự án phần mềm hoặc mới tìm hiểu sơ lược.',
    badge: 'Gợi ý ngay, không cần làm test',
  },
  {
    id: 'fresher',
    label: 'Đã có nền cơ bản (Sinh viên / Fresher)',
    desc: 'Đã học qua lập trình, web hoặc cơ sở dữ liệu cơ bản.',
    badge: '+5 câu kiểm tra nhanh',
  },
  {
    id: 'junior_plus',
    label: 'Đã làm dự án thực tế (Junior+)',
    desc: 'Quen với xây dựng API, giao diện, CI/CD hoặc kiểm thử.',
    badge: '+5 câu kiểm tra nhanh',
  },
]

interface DiscoverySurveyPanelProps {
  primaryTrack: string
  challengeReadiness: ChallengeReadinessLevel
  experience: 'beginner' | 'fresher' | 'junior_plus'
  weeklyMinutes: number
  initialStep?: 0 | 1 | 2 | 3
  busy: boolean
  onSelectPrimaryTrack: (key: string) => void
  onChangeChallengeReadiness: (value: ChallengeReadinessLevel) => void
  onChangeExperience: (value: 'beginner' | 'fresher' | 'junior_plus') => void
  onChangeWeeklyMinutes: (minutes: number) => void
  onFinishBeginner: () => void
  onStartQuiz: () => void
  onSkip?: () => void
}

/** Single-flow adaptive Plumi Q&A (4 crisp 1-question-per-screen prompts; branches cleanly on Q4). */
export function DiscoverySurveyPanel({
  primaryTrack,
  challengeReadiness,
  experience,
  weeklyMinutes,
  initialStep = 0,
  busy,
  onSelectPrimaryTrack,
  onChangeChallengeReadiness,
  onChangeExperience,
  onChangeWeeklyMinutes,
  onFinishBeginner,
  onStartQuiz,
  onSkip,
}: DiscoverySurveyPanelProps) {
  const [step, setStep] = useState<0 | 1 | 2 | 3>(initialStep)

  useEffect(() => {
    setStep(initialStep)
  }, [initialStep])

  const activeChallenge =
    CHALLENGE_OPTIONS.find((c) => c.id === challengeReadiness) ?? CHALLENGE_OPTIONS[1]
  const totalShownSteps = experience === 'beginner' ? 4 : 9
  const canAdvance = step === 0 ? Boolean(primaryTrack) : true

  const mascotMood =
    step === 0
      ? primaryTrack
        ? 'celebrating'
        : 'guiding'
      : step === 1
        ? challengeReadiness === 'deep_dive'
          ? 'celebrating'
          : 'supporting'
        : 'guiding'

  const plumiPrompt = (() => {
    const selectedTrack = TRACK_CHOICES.find((t) => t.key === primaryTrack)
    if (step === 0) {
      return 'Khi cùng nhóm làm một sản phẩm phần mềm, phần việc nào khiến bạn hào hứng nhất?'
    }
    if (step === 1) {
      return selectedTrack
        ? `Hay quá! Với mảng «${selectedTrack.title}», khi gặp phần kỹ thuật mới hoặc hơi khoai, bạn muốn đi theo nhịp học nào?`
        : 'Khi gặp một mảng kỹ thuật mới hoặc hơi khoai, bạn muốn đi theo nhịp học nào?'
    }
    if (step === 2) {
      return 'Mỗi tuần bạn có thể dành khoảng bao nhiêu thời gian để giữ nhịp học đều đặn?'
    }
    return 'Câu cuối của phần hỏi nhanh — hiện tại bạn đang ở mức nào trong lập trình / kỹ thuật phần mềm?'
  })()

  const q1Reaction = (() => {
    const selected = TRACK_CHOICES.find((t) => t.key === primaryTrack)
    if (!selected) return null
    return `Rất rõ hướng! Plumi sẽ ưu tiên nhóm bài gần với «${selected.title}» trong gợi ý lộ trình của bạn.`
  })()

  const q3Reaction =
    weeklyMinutes <= 180
      ? 'Mỗi ngày khoảng 20–25 phút là quá đẹp — Plumi sẽ chia nhỏ bước học để bạn không bị ngợp.'
      : weeklyMinutes <= 360
        ? 'Nhịp 4–6 giờ/tuần rất bền vững! Đủ để bạn vừa nắm lý thuyết vừa hoàn thiện đều bài Lab.'
        : 'Tốc độ tăng tốc tốt đấy — Plumi sẽ nối mạch các bài bản lề giúp bạn tiến nhanh mà vẫn chắc nền.'

  const q4Reaction =
    experience === 'beginner'
      ? 'Hoàn toàn ổn! Mình bỏ qua bài kiểm nhanh và gợi ý ngay 3 lộ trình dễ khởi động nhất cho bạn.'
      : 'Tuyệt! Ngay sau bước này mình làm 5 câu nhanh để đo chính xác điểm xuất phát phù hợp nhất.'

  return (
    <div
      key="disc-survey"
      data-testid="plumi-discovery-dialogue"
      className="pl-step-enter pl-bento-shell p-5 sm:p-7 space-y-6 max-w-4xl mx-auto"
    >
      {/* Unified Plumi Speech Bubble & Progress */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row items-start gap-4 rounded-2xl bg-primary-container/40 border border-primary/20 p-4 sm:p-5">
          <div className="w-16 h-16 rounded-2xl bg-surface-bright border border-primary/20 flex items-center justify-center shrink-0 shadow-2xs">
            <PlumoraMascot mood={mascotMood} size="md" className="!w-14 !h-14" />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-primary">Plumi · Trợ lý định hướng</span>
              <span
                data-testid="survey-dialogue-step-badge"
                className="px-2.5 py-0.5 rounded-full bg-surface-bright border border-outline-variant text-[11px] font-mono font-semibold text-on-surface-variant tabular-nums"
              >
                Câu {step + 1}/{totalShownSteps}
              </span>
            </div>
            <p className="text-sm sm:text-base font-medium text-on-surface leading-relaxed">
              {plumiPrompt}
            </p>
          </div>
        </div>
        <ProgressBar ratio={(step + 1) / totalShownSteps} heightClass="h-1.5" />
      </div>

      {/* Q1: Single-select product work preference */}
      {step === 0 && (
        <div className="space-y-4 pl-step-enter">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {TRACK_CHOICES.map((item) => {
              const Icon = item.icon
              const selected = primaryTrack === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={selected}
                  data-testid={`discovery-track-card-${item.key}`}
                  onClick={() => onSelectPrimaryTrack(item.key)}
                  className={`text-left p-4 rounded-2xl border flex items-start gap-3 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-primary-container/50 border-primary ring-2 ring-primary/15'
                      : 'bg-surface-bright border-outline-variant hover:border-brand/45'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      selected ? 'bg-brand text-on-brand' : 'bg-surface-container-low text-primary'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-on-surface leading-snug">
                        {item.title}
                      </span>
                      {selected && (
                        <CheckCircle className="w-4 h-4 text-primary shrink-0 mt-0.5" weight="fill" aria-hidden="true" />
                      )}
                    </div>
                    <span className="block text-[11px] text-on-surface-variant leading-snug">
                      {item.hint}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
          {q1Reaction && (
            <div data-testid="discovery-q1-reaction" className="rounded-2xl bg-surface-container-low/80 border border-outline-variant/80 px-4 py-3 text-xs text-on-surface-variant">
              <strong className="text-primary">Plumi:</strong> {q1Reaction}
            </div>
          )}
        </div>
      )}

      {/* Q2: Pace & persistence preference */}
      {step === 1 && (
        <div className="space-y-4 pl-step-enter">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {CHALLENGE_OPTIONS.map((c) => {
              const active = challengeReadiness === c.id
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={active}
                  data-testid={`challenge-readiness-${c.id}`}
                  onClick={() => onChangeChallengeReadiness(c.id)}
                  className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer space-y-1.5 ${
                    active
                      ? 'bg-primary-container/55 border-primary ring-2 ring-primary/15'
                      : 'bg-surface-bright border-outline-variant hover:border-brand/45'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-on-surface">{c.label}</span>
                    {active && <CheckCircle className="w-4 h-4 text-primary shrink-0" weight="fill" aria-hidden="true" />}
                  </div>
                  <p className="text-[11px] text-on-surface-variant leading-relaxed">{c.desc}</p>
                </button>
              )
            })}
          </div>
          <div className="rounded-2xl bg-surface-container-low/80 border border-outline-variant/80 px-4 py-3 text-xs text-on-surface-variant">
            <strong className="text-primary">Plumi:</strong> {activeChallenge.reaction}
          </div>
        </div>
      )}

      {/* Q3: Weekly time budget */}
      {step === 2 && (
        <div className="space-y-4 pl-step-enter">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {WEEKLY_OPTIONS.map((w) => {
              const active = weeklyMinutes === w.minutes
              return (
                <button
                  key={w.minutes}
                  type="button"
                  aria-pressed={active}
                  data-testid={`weekly-minutes-${w.minutes}`}
                  onClick={() => onChangeWeeklyMinutes(w.minutes)}
                  className={`text-left p-5 rounded-2xl border transition-colors cursor-pointer space-y-2 ${
                    active
                      ? 'bg-primary-container/55 border-primary ring-2 ring-primary/15'
                      : 'bg-surface-bright border-outline-variant hover:border-brand/45'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                        active ? 'bg-brand text-on-brand' : 'bg-surface-container-low text-primary'
                      }`}
                    >
                      <Clock className="w-4 h-4" weight="regular" aria-hidden="true" />
                    </span>
                    {active && <CheckCircle className="w-4 h-4 text-primary shrink-0" weight="fill" aria-hidden="true" />}
                  </div>
                  <div className="text-sm font-semibold text-on-surface">{w.label}</div>
                  <p className="text-xs text-on-surface-variant leading-snug">{w.desc}</p>
                </button>
              )
            })}
          </div>
          <div data-testid="discovery-q3-reaction" className="rounded-2xl bg-surface-container-low/80 border border-outline-variant/80 px-4 py-3 text-xs text-on-surface-variant">
            <strong className="text-primary">Plumi:</strong> {q3Reaction}
          </div>
        </div>
      )}

      {/* Q4: Experience level (branches cleanly between instant suggestion vs +5 quick questions) */}
      {step === 3 && (
        <div className="grid grid-cols-1 gap-3 pl-step-enter">
          {EXPERIENCE_OPTIONS.map((opt) => {
            const active = experience === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                data-testid={`discovery-exp-${opt.id}`}
                onClick={() => onChangeExperience(opt.id)}
                className={`text-left p-4 sm:p-5 rounded-2xl border transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  active
                    ? 'bg-primary-container/50 border-primary ring-2 ring-primary/15'
                    : 'bg-surface-bright border-outline-variant hover:border-brand/45'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-on-surface">{opt.label}</span>
                    {active && <CheckCircle className="w-4 h-4 text-primary shrink-0" weight="fill" aria-hidden="true" />}
                  </div>
                  <p className="text-xs text-on-surface-variant leading-relaxed">{opt.desc}</p>
                </div>
                <span
                  className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                    opt.id === 'beginner'
                      ? 'bg-primary-container text-on-primary-container'
                      : 'bg-surface-container-low text-on-surface-variant border border-outline-variant'
                  }`}
                >
                  {opt.badge}
                </span>
              </button>
            )
          })}
          <div data-testid="discovery-q4-reaction" className="rounded-2xl bg-surface-container-low/80 border border-outline-variant/80 px-4 py-3 text-xs text-on-surface-variant">
            <strong className="text-primary">Plumi:</strong> {q4Reaction}
          </div>
        </div>
      )}

      {/* Dialogue navigation footer */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-outline-variant/75">
        <div className="flex items-center gap-2">
          {step > 0 && (
            <button
              type="button"
              disabled={busy}
              data-testid="survey-prev-step-btn"
              onClick={() => setStep((s) => (s > 0 ? ((s - 1) as 0 | 1 | 2 | 3) : 0))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface cursor-pointer transition-colors disabled:opacity-50"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Câu trước</span>
            </button>
          )}
          {onSkip && (
            <button
              type="button"
              disabled={busy}
              data-testid="survey-skip-discovery-btn"
              onClick={onSkip}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low cursor-pointer transition-colors disabled:opacity-50"
            >
              <SkipForward className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
              <span>Bỏ qua bước này</span>
            </button>
          )}
        </div>

        {step < 3 ? (
          <SlideActionButton
            variant="brand"
            disabled={!canAdvance || busy}
            onClick={() => setStep((s) => (s < 3 ? ((s + 1) as 0 | 1 | 2 | 3) : 3))}
            testId="survey-next-step-btn"
            trailingIcon={<ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
            className="w-full sm:w-auto px-6 py-2.5 text-sm"
          >
            Tiếp tục
          </SlideActionButton>
        ) : experience === 'beginner' ? (
          <SlideActionButton
            variant="brand"
            disabled={busy}
            onClick={onFinishBeginner}
            testId="start-discovery-quiz-btn"
            leadingIcon={busy ? <CircleNotch className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" /> : undefined}
            trailingIcon={<ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
            className="w-full sm:w-auto px-6 py-2.5 text-sm"
          >
            {busy ? 'Đang phân tích...' : 'Xem gợi ý lộ trình ngay'}
          </SlideActionButton>
        ) : (
          <SlideActionButton
            variant="brand"
            disabled={busy}
            onClick={onStartQuiz}
            testId="start-discovery-quiz-btn"
            leadingIcon={busy ? <CircleNotch className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" /> : undefined}
            trailingIcon={<ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
            className="w-full sm:w-auto px-6 py-2.5 text-sm"
          >
            {busy ? 'Đang chuẩn bị...' : 'Tiếp tục 5 câu kiểm tra nhanh'}
          </SlideActionButton>
        )}
      </div>
    </div>
  )
}
