import { ArrowRight, ArrowUpRight, CheckCircle2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { PublicProductStage } from '../../components/ui/PublicProductStage'
import {
  CAREER_TRACKS,
  FRESHER_CORE_TRACK,
  PUBLIC_METRICS,
} from '../../data/publicStoryData'
import { useLandingChoreography } from '../../hooks/useMotion'

interface PublicHomePageProps {
  onNavigatePath: (path: string) => void
}

type HomeTrackItem = {
  id: string
  index: string
  shortLabel: string
  title: string
  tagline: string
  conceptCount: string
  labSummary: string
  highlights: readonly string[]
  outcome: string
  ctaPath: string
}

const HOME_TRACK_ITEMS: HomeTrackItem[] = [
  {
    id: FRESHER_CORE_TRACK.id,
    index: '01',
    shortLabel: FRESHER_CORE_TRACK.shortLabel,
    title: FRESHER_CORE_TRACK.title,
    tagline: FRESHER_CORE_TRACK.tagline,
    conceptCount: '33 chủ đề tổng hợp',
    labSummary: FRESHER_CORE_TRACK.labSummary,
    highlights: FRESHER_CORE_TRACK.highlights,
    outcome: FRESHER_CORE_TRACK.outcome,
    ctaPath: '/curriculum',
  },
  ...CAREER_TRACKS.map((track, idx) => ({
    id: track.slug,
    index: `0${idx + 2}`,
    shortLabel: track.shortLabel,
    title: track.title,
    tagline: track.tagline,
    conceptCount: `${track.stages.reduce((acc, st) => acc + st.concepts.length, 0)} chủ đề`,
    labSummary: track.labSummary,
    highlights: track.highlights,
    outcome: track.outcome,
    ctaPath: '/curriculum',
  })),
]

const MILESTONE_VIEWS = [
  {
    id: 'placement',
    step: '01 · Định vị thông minh',
    title: 'Không phải học lại những gì bạn đã biết',
    summary:
      'Khảo sát nhanh mở sẵn các nhánh kiến thức bạn đã có nền tảng ở mức tối đa 50% để rút ngắn lộ trình nhưng vẫn giữ chặt chất lượng đầu ra.',
    bars: [
      { label: 'Mạng & Giao thức HTTP', pct: 50, state: 'Đã định vị · Cần đào sâu' },
      { label: 'CSDL Quan hệ & SQL', pct: 45, state: 'Mở khóa nhánh con' },
      { label: 'Thiết kế REST API', pct: 25, state: 'Đề xuất học tiếp' },
    ],
    badge: 'Định vị trần 50%',
  },
  {
    id: 'depth',
    step: '02 · Hiểu sâu 5 tầng',
    title: 'Trả lời được chữ "Tại sao" trước khi viết mã',
    summary:
      'Vượt qua kiểm tra nhanh 80% trên Playbook, bạn đi qua 5 mức đào sâu cùng Gia sư gợi mở (3 lượt cộng dồn) để rèn tư duy phản biện thực tế.',
    bars: [
      { label: 'Đọc Playbook 5 khối & Sơ đồ', pct: 100, state: 'Kiểm tra nhanh 90%' },
      { label: 'Phân tích 5 tầng (T1 → T5)', pct: 82, state: 'Mở khóa phòng Lab' },
      { label: 'Mức độ nắm vững hiện tại', pct: 75, state: 'Sẵn sàng thực hành' },
    ],
    badge: 'Tầng 5 >= 75%',
  },
  {
    id: 'mastery',
    step: '03 · Lab 100% & Nhắc ôn bền vững',
    title: 'Vượt qua kiểm thử thật mới mở sáng nhánh mới',
    summary:
      'Hoàn thành bài Lab cô lập (Code Fix / PR Review / Incident Triage) giúp mở khóa đồng thời các chuyên ngành liên thông và kích hoạt nhắc ôn ngắt quãng.',
    bars: [
      { label: 'Engineering Lab cô lập', pct: 100, state: '4/4 kiểm thử biên đạt' },
      { label: 'Độ bền trí nhớ Ebbinghaus', pct: 94, state: 'Nhắc ôn sau 14 ngày' },
      { label: 'Chuyên ngành hưởng lợi liên thông', pct: 100, state: 'Backend · Frontend · DevOps' },
    ],
    badge: 'Làm chủ 100%',
  },
] as const

export function PublicHomePage({ onNavigatePath }: PublicHomePageProps) {
  const pageRef = useRef<HTMLDivElement | null>(null)
  const [selectedTrackId, setSelectedTrackId] = useState<string>('fresher')
  const [milestoneIdx, setMilestoneIdx] = useState(0)
  useLandingChoreography(pageRef)

  const activeTrack =
    HOME_TRACK_ITEMS.find((t) => t.id === selectedTrackId) ?? HOME_TRACK_ITEMS[0]
  const activeMilestone = MILESTONE_VIEWS[milestoneIdx] ?? MILESTONE_VIEWS[0]

  return (
    <div ref={pageRef} data-testid="pub01-home-page" className="w-full">
      {/* SECTION 1: FULL-BLEED EDITORIAL SCENE HERO ON DEEP EMERALD */}
      <section className="relative overflow-hidden bg-pub-woods text-pub-paper border-b border-pub-genever/50">
        <img
          src="/images/pub-hero-scene.webp"
          alt="Sổ tay thiết kế kiến trúc phần mềm cùng nhành lá xanh trên bàn làm việc tối"
          className="absolute inset-0 w-full h-full object-cover object-left lg:object-right scale-[1.14] origin-top-left"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-pub-woods/95 via-pub-woods/85 lg:via-pub-woods/55 to-pub-woods/15"
        />

        <div className="relative z-10 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
          <div className="max-w-xl space-y-6">
            <p
              data-anim="hero-stagger"
              className="inline-flex items-center gap-2 text-sm font-medium text-pub-cricket"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-gold-accent shrink-0" aria-hidden="true" />
              <span>Lộ trình Kỹ sư Phần mềm thích ứng</span>
            </p>

            <h1
              data-anim="hero-stagger"
              className="text-4xl sm:text-5xl lg:text-[54px] font-semibold tracking-[-0.025em] leading-[1.08] text-pub-paper"
            >
              Học lập trình từ gốc rễ, vững bản chất để làm việc thật.
            </h1>

            <p
              data-anim="hero-stagger"
              className="text-base sm:text-[17px] text-pub-eggs/90 leading-relaxed"
            >
              Không ép học lại phần bạn đã biết, cũng không cho phép nhảy cóc qua nền móng. Plumora dẫn dắt từng chặng bằng sơ đồ dòng chảy, đối thoại 5 tầng và phòng Lab xử lý sự cố thực tế.
            </p>

            <div data-anim="hero-stagger" className="flex flex-wrap items-center gap-6 pt-1">
              <button
                type="button"
                data-testid="pub-hero-cta-register"
                aria-label="Bắt đầu miễn phí"
                onClick={() => onNavigatePath('/register')}
                className="pl-btn-slide inline-flex items-center justify-center px-6 py-3 min-h-[46px] rounded-full bg-surface-bright hover:bg-pub-eggs text-pub-woods text-sm sm:text-base font-semibold transition-colors duration-200 cursor-pointer shadow-sm"
              >
                <span className="pl-btn-slide-slot">
                  <span className="pl-btn-slide-primary">
                    <span>Bắt đầu miễn phí</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="pl-btn-slide-alt" aria-hidden="true">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </span>
              </button>

              <button
                type="button"
                data-testid="pub-hero-cta-how-it-works"
                onClick={() => onNavigatePath('/how-it-works')}
                className="group inline-flex items-center gap-1.5 text-sm sm:text-base font-medium text-pub-paper hover:text-pub-cricket underline underline-offset-4 decoration-pub-watercolour/60 transition-colors cursor-pointer"
              >
                <span>Xem phương pháp học</span>
                <ArrowUpRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </button>
            </div>

            <div
              data-anim="hero-stagger"
              className="grid grid-cols-2 sm:grid-cols-4 gap-5 pt-7 border-t border-pub-genever/55"
            >
              {PUBLIC_METRICS.map((m) => (
                <div key={m.label} className="space-y-0.5">
                  <div
                    data-count-to={/^\d+$/.test(m.value) ? m.value : undefined}
                    className="text-lg sm:text-xl font-semibold font-mono text-pub-paper tabular-nums"
                  >
                    {m.value}
                  </div>
                  <div className="text-xs text-pub-eggs/85 leading-snug">{m.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: INTERACTIVE EDITORIAL CURRICULUM INDEX (ASYMMETRIC 2-COL, ZERO REPETITIVE CARD GRID) */}
      <section className="bg-pub-paper border-b border-outline-variant py-18 lg:py-22">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div
            data-anim="reveal"
            className="flex flex-col md:flex-row md:items-end justify-between gap-4"
          >
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold text-pub-genever">
                Chương trình đào tạo theo đồ thị liên thông
              </p>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-on-surface">
                Chọn hướng sự nghiệp bạn muốn chinh phục
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onNavigatePath('/curriculum')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-pub-zucchini hover:text-pub-woods transition-colors cursor-pointer shrink-0"
            >
              <span>Xem đầy đủ 33 chủ đề</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div data-anim="reveal" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Index List */}
            <div className="lg:col-span-5 border-t border-b border-outline-variant divide-y divide-outline-variant/80">
              {HOME_TRACK_ITEMS.map((item) => {
                const selected = item.id === activeTrack.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`pub-home-track-${item.id}`}
                    onClick={() => setSelectedTrackId(item.id)}
                    className={`w-full text-left px-4 py-4 flex items-center justify-between gap-3 transition-colors cursor-pointer border-l-2 ${
                      selected
                        ? 'bg-pub-stone border-l-pub-zucchini text-on-surface'
                        : 'border-l-transparent text-pub-ink-muted hover:bg-pub-stone/70 hover:text-on-surface'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs text-pub-genever shrink-0">
                        {item.index}
                      </span>
                      <span className={`text-sm sm:text-base truncate ${selected ? 'font-semibold text-on-surface' : 'font-medium'}`}>
                        {item.shortLabel}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-pub-genever tabular-nums shrink-0">
                      {item.conceptCount}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Right Expanded Editorial Spotlight Panel */}
            <div
              key={activeTrack.id}
              className="lg:col-span-7 lg:min-h-[544px] flex flex-col justify-between pl-step-enter rounded-2xl bg-pub-stone border border-outline-variant shadow-xs p-6 sm:p-9 gap-6"
            >
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-pub-genever">
                  <span>{activeTrack.index} · {activeTrack.conceptCount}</span>
                  <span>{activeTrack.labSummary}</span>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-2xl sm:text-3xl font-semibold text-on-surface leading-snug">
                    {activeTrack.title}
                  </h3>
                  <p className="text-sm sm:text-base text-pub-ink-muted leading-relaxed">
                    {activeTrack.tagline}
                  </p>
                </div>

                <div className="border-t border-outline-variant pt-5 space-y-3">
                  <div className="text-xs font-semibold text-pub-zucchini">
                    Trọng tâm làm chủ trong lộ trình
                  </div>
                  <ul data-anim="reveal-stagger" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {activeTrack.highlights.map((skill) => (
                      <li
                        key={skill}
                        className="pl-card-hover min-h-[64px] rounded-lg bg-surface-bright border border-outline-variant px-3.5 py-2.5 text-xs font-medium text-on-surface flex items-start gap-2"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-pub-genever shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{skill}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl bg-surface-bright border border-outline-variant p-4 text-xs sm:text-sm text-pub-ink-muted">
                  <strong className="text-on-surface font-semibold">Đầu ra: </strong>
                  {activeTrack.outcome}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <button
                  type="button"
                  aria-label="Xem lộ trình"
                  onClick={() => onNavigatePath(activeTrack.ctaPath)}
                  className="pl-btn-slide inline-flex items-center justify-center px-5 py-2.5 min-h-[42px] rounded-full bg-pub-zucchini hover:bg-pub-woods text-pub-paper text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span className="pl-btn-slide-slot">
                    <span className="pl-btn-slide-primary">
                      <span>Xem lộ trình</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <span className="pl-btn-slide-alt" aria-hidden="true">
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigatePath('/register')}
                  className="text-sm font-medium text-on-surface hover:text-pub-genever underline underline-offset-4 decoration-outline-variant cursor-pointer"
                >
                  Bắt đầu định vị đầu vào
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: FULL-WIDTH PRODUCT PROOF THEATRE */}
      <section className="bg-pub-stone border-b border-outline-variant py-18 lg:py-22">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div
            data-anim="reveal"
            className="flex flex-col md:flex-row md:items-end justify-between gap-4"
          >
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold text-pub-genever">Bên trong không gian học tập</p>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-on-surface">
                Quan sát dòng chảy, phản biện 5 tầng và sửa lỗi thực tế
              </h2>
            </div>
            <p className="text-sm text-pub-ink-muted max-w-md">
              Thử chuyển đổi trực tiếp giữa 3 công cụ học tập cốt lõi mà mọi học viên sử dụng cho từng chủ đề.
            </p>
          </div>

          <div data-anim="reveal">
            <PublicProductStage />
          </div>
        </div>
      </section>

      {/* SECTION 4: INTERACTIVE PROGRESS & RETENTION RHYTHM */}
      <section className="bg-pub-paper border-b border-outline-variant py-18 lg:py-22">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div data-anim="reveal" className="lg:col-span-5 space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-pub-genever">Nhịp học tạo tiến bộ thật</p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-on-surface">
                Mỗi cột mốc đều được kiểm chứng độc lập
              </h2>
            </div>

            <div className="border-t border-b border-outline-variant divide-y divide-outline-variant/80">
              {MILESTONE_VIEWS.map((mv, idx) => {
                const active = milestoneIdx === idx
                return (
                  <button
                    key={mv.id}
                    type="button"
                    onClick={() => setMilestoneIdx(idx)}
                    className={`w-full text-left px-4 py-4 transition-colors cursor-pointer border-l-2 ${
                      active
                        ? 'bg-pub-stone border-l-pub-zucchini text-on-surface'
                        : 'border-l-transparent text-pub-ink-muted hover:text-on-surface hover:bg-pub-stone/60'
                    }`}
                  >
                    <div className="text-xs font-mono font-medium text-pub-genever">{mv.step}</div>
                    <div className="text-sm font-semibold text-on-surface mt-0.5">{mv.title}</div>
                  </button>
                )
              })}
            </div>
          </div>

          <div data-anim="reveal" className="lg:col-span-7">
            <div
              key={activeMilestone.id}
              className="pl-step-enter min-h-[340px] flex flex-col justify-between rounded-2xl bg-pub-woods text-pub-paper border border-pub-genever/70 p-6 sm:p-8 gap-6"
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-mono text-pub-cricket font-semibold">
                    {activeMilestone.step}
                  </span>
                  <span className="text-xs font-mono text-pub-eggs/90">
                    {activeMilestone.badge}
                  </span>
                </div>

                <p className="text-sm sm:text-base text-pub-eggs leading-relaxed">
                  {activeMilestone.summary}
                </p>
              </div>

              <div className="space-y-4 pt-1">
                {activeMilestone.bars.map((bar) => (
                  <div key={bar.label} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-pub-paper">{bar.label}</span>
                      <span className="font-mono text-pub-cricket tabular-nums">
                        {bar.state} · {bar.pct}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-pub-zucchini overflow-hidden border border-pub-genever/50">
                      <div
                        className="h-full rounded-full bg-pub-cricket transition-[width] duration-500 ease-out"
                        style={{ width: `${bar.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: CRISP CLOSING SCENE BANNER */}
      <section className="relative overflow-hidden bg-pub-stone text-on-surface border-t border-outline-variant">
        <img
          src="/images/pub-closing-scene.webp"
          alt="Máy tính xách tay, sổ tay kiến trúc và bóng lá ban mai trên bàn đá sáng"
          className="absolute inset-0 w-full h-full object-cover object-left lg:object-right scale-[1.14] origin-top-left"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-pub-stone/95 via-pub-stone/90 lg:via-pub-stone/75 to-pub-stone/15"
        />

        <div
          data-anim="reveal"
          className="relative z-10 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-24"
        >
          <div className="max-w-xl space-y-5">
            <p className="text-sm font-medium text-pub-genever">
              Bắt đầu nhẹ nhàng chỉ trong vài phút
            </p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.15] text-on-surface">
              Hãy để buổi học đầu tiên bắt đầu đúng với năng lực thật của bạn.
            </h2>
            <p className="text-sm sm:text-base text-pub-ink-muted leading-relaxed">
              Tạo tài khoản miễn phí, hoàn thành bài định vị đầu vào ngắn gọn và nhận ngay bản đồ học tập riêng cho hướng nghề bạn lựa chọn.
            </p>
            <div className="flex flex-wrap items-center gap-5 pt-1">
              <button
                type="button"
                aria-label="Tạo tài khoản"
                onClick={() => onNavigatePath('/register')}
                className="pl-btn-slide inline-flex items-center justify-center px-6 py-3 min-h-[46px] rounded-full bg-pub-zucchini hover:bg-pub-woods text-pub-paper text-sm sm:text-base font-semibold transition-colors cursor-pointer"
              >
                <span className="pl-btn-slide-slot">
                  <span className="pl-btn-slide-primary">
                    <span>Tạo tài khoản</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="pl-btn-slide-alt" aria-hidden="true">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => onNavigatePath('/about')}
                className="text-sm sm:text-base font-medium text-on-surface hover:text-pub-genever underline underline-offset-4 decoration-pub-irish cursor-pointer"
              >
                Đọc câu chuyện Plumora
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
