import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { CircleNotch } from '@phosphor-icons/react/dist/csr/CircleNotch'
import { Clock } from '@phosphor-icons/react/dist/csr/Clock'
import { Compass } from '@phosphor-icons/react/dist/csr/Compass'
import { SlideActionButton } from '../ui/SlideActionButton'
import { DomainClusterArt } from './DomainClusterArt'

const INTEREST_OPTIONS = [
  { id: 'backend', label: 'Backend & Hệ thống API', desc: 'HTTP, Database, Caching, Security' },
  { id: 'frontend', label: 'Frontend & Kiến trúc Web', desc: 'DOM, State, Performance, XSS/CSRF' },
  { id: 'data_engineering', label: 'Data Engineering & Pipeline', desc: 'SQL nâng cao, Warehouse, ETL' },
  { id: 'testing_qa', label: 'Testing / QA & Độ tin cậy', desc: 'Contract Test, Load/Chaos, SLO' },
  { id: 'devops', label: 'DevOps & Hạ tầng Container', desc: 'Linux, Docker, CI/CD, Observability' },
  { id: 'unsure_core', label: 'Chưa rõ — Nền tảng SE toàn diện', desc: 'Trục SDLC cốt lõi cho người mới' },
]

const EXPERIENCE_OPTIONS: Array<{ id: 'beginner' | 'fresher' | 'junior_plus'; label: string }> = [
  { id: 'beginner', label: 'Sinh viên / Mới chuyển ngành' },
  { id: 'fresher', label: 'Fresher (0–1 năm kinh nghiệm)' },
  { id: 'junior_plus', label: 'Junior+ (Đào sâu kiến trúc)' },
]

const WEEKLY_OPTIONS = [
  { minutes: 120, label: '2 giờ / tuần' },
  { minutes: 240, label: '4 giờ / tuần' },
  { minutes: 420, label: '7 giờ / tuần' },
]

interface DiscoverySurveyPanelProps {
  interests: string[]
  experience: 'beginner' | 'fresher' | 'junior_plus'
  weeklyMinutes: number
  busy: boolean
  onToggleInterest: (id: string) => void
  onChangeExperience: (value: 'beginner' | 'fresher' | 'junior_plus') => void
  onChangeWeeklyMinutes: (minutes: number) => void
  onStartQuiz: () => void
}

/** Stage 1 Discovery Survey: custom IT cluster marks & unified tactile pill controls. */
export function DiscoverySurveyPanel({
  interests,
  experience,
  weeklyMinutes,
  busy,
  onToggleInterest,
  onChangeExperience,
  onChangeWeeklyMinutes,
  onStartQuiz,
}: DiscoverySurveyPanelProps) {
  return (
    <div key="disc-survey" className="pl-step-enter pl-bento-shell p-5 sm:p-7 space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm sm:text-[15px] font-headline font-semibold text-on-surface">
            1. Bạn quan tâm nhất tới hướng Kỹ sư Phần mềm nào?
          </h2>
          <span className="px-2.5 py-0.5 rounded-full bg-surface-container-low text-[11px] font-medium text-on-surface-variant">
            Chọn tối đa 2
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {INTEREST_OPTIONS.map((opt) => {
            const selected = interests.includes(opt.id)
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onToggleInterest(opt.id)}
                className={`text-left p-4 rounded-2xl border transition-[background-color,border-color,transform] duration-150 hover:-translate-y-[1px] cursor-pointer flex items-start gap-3 ${
                  selected
                    ? 'bg-primary-container/50 border-primary ring-2 ring-primary/20 shadow-xs'
                    : 'bg-surface-bright border-outline-variant hover:border-brand/45'
                }`}
              >
                <DomainClusterArt slug={opt.id} variant="pad" size="sm" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="text-xs font-semibold text-on-surface leading-snug">
                      {opt.label}
                    </span>
                    {selected && (
                      <CheckCircle className="w-4 h-4 text-primary shrink-0 mt-0.5" weight="fill" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant leading-snug">{opt.desc}</p>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Unified Selection System for Section 2 & Section 3 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
        <div className="space-y-2.5">
          <h2 className="text-sm font-headline font-semibold text-on-surface">
            2. Mức kinh nghiệm hiện tại
          </h2>
          <div className="space-y-2">
            {EXPERIENCE_OPTIONS.map((opt) => {
              const selected = experience === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onChangeExperience(opt.id)}
                  className={`w-full text-left px-4 py-3 rounded-2xl border text-xs font-semibold cursor-pointer transition-[background-color,border-color] duration-150 flex items-center justify-between gap-2 ${
                    selected
                      ? 'bg-brand text-on-brand border-brand'
                      : 'bg-surface-bright text-on-surface border-outline-variant hover:border-brand/45'
                  }`}
                >
                  <span>{opt.label}</span>
                  {selected && <CheckCircle className="w-4 h-4 text-on-brand shrink-0" weight="fill" aria-hidden="true" />}
                </button>
              )
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <h2 className="text-sm font-headline font-semibold text-on-surface">
            3. Quỹ thời gian học mỗi tuần
          </h2>
          <div className="space-y-2">
            {WEEKLY_OPTIONS.map((opt) => {
              const selected = weeklyMinutes === opt.minutes
              return (
                <button
                  key={opt.minutes}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onChangeWeeklyMinutes(opt.minutes)}
                  className={`w-full text-left px-4 py-3 rounded-2xl border text-xs font-semibold cursor-pointer transition-[background-color,border-color] duration-150 flex items-center justify-between gap-2 ${
                    selected
                      ? 'bg-brand text-on-brand border-brand'
                      : 'bg-surface-bright text-on-surface border-outline-variant hover:border-brand/45'
                  }`}
                >
                  <span>{opt.label}</span>
                  {selected ? (
                    <CheckCircle className="w-4 h-4 text-on-brand shrink-0" weight="fill" aria-hidden="true" />
                  ) : (
                    <Clock className="w-4 h-4 text-outline shrink-0" weight="regular" aria-hidden="true" />
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="pt-4 border-t border-outline-variant/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="text-xs text-on-surface-variant">
          {interests.length === 0
            ? 'Chọn ít nhất 1 định hướng quan tâm ở mục 1 để bắt đầu bài chẩn đoán.'
            : `Đã chọn ${interests.length} định hướng ưu tiên · ~3 phút hoàn thành.`}
        </span>
        <SlideActionButton
          variant="brand"
          disabled={busy || interests.length === 0}
          onClick={onStartQuiz}
          testId="start-discovery-quiz-btn"
          leadingIcon={
            busy ? (
              <CircleNotch className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Compass className="w-4 h-4 shrink-0" weight="regular" aria-hidden="true" />
            )
          }
          className="px-6 py-3 text-xs sm:text-sm"
        >
          Bắt đầu 10 câu Chẩn đoán Nhanh (3 phút)
        </SlideActionButton>
      </div>
    </div>
  )
}
