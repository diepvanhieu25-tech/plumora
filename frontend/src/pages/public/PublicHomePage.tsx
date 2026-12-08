import { ArrowRight, ArrowUpRight, Compass, Layers, Sprout } from 'lucide-react'
import { useRef, useState } from 'react'
import { InteractiveEbbinghausCurve } from '../../components/ui/InteractiveEbbinghausCurve'
import { StoryJourneyShowcase } from '../../components/ui/StoryJourneyShowcase'
import { LEARNER_CHALLENGES } from '../../data/publicStoryData'
import { useLandingChoreography } from '../../hooks/useMotion'

interface PublicHomePageProps {
  onNavigatePath: (path: string) => void
}

const EDITORIAL_STORY_CARDS = [
  {
    id: 'roots',
    badge: 'Đúng gốc rễ',
    title: 'Bắt đầu từ đúng chỗ bạn đang đứng',
    summary: 'Nhận diện kiến thức đã vững để mở sẵn, tập trung đúng khoảng trống cốt lõi.',
    image: '/images/story-sprout-water.jpg',
    alt: 'Chồi cây xanh nảy mầm trong ly nước tinh khiết',
    tint: 'from-brand-deep/95 via-brand/75 to-transparent',
    icon: Sprout,
    path: '/how-it-works',
  },
  {
    id: 'flow',
    badge: 'Hiểu bản chất',
    title: 'Đối thoại & trực quan hóa mạch tư duy',
    summary: 'Nhìn thấu cơ chế hoạt động và rèn lập luận kỹ thuật qua câu hỏi gợi mở 5 tầng.',
    image: '/images/pub-story-dialogue.jpg',
    alt: 'Người học ghi chú và phân tích bài toán kỹ thuật trên sổ tay cạnh laptop',
    tint: 'from-brand/95 via-brand-soft/75 to-transparent',
    icon: Layers,
    path: '/how-it-works',
  },
  {
    id: 'craft',
    badge: 'Làm chủ thực tế',
    title: 'Thực hành xử lý sự cố như kỹ sư thật',
    summary: 'Mỗi chủ đề khép lại bằng bài toán thực tế cô lập, rèn phản xạ sửa lỗi bền vững.',
    image: '/images/pub-story-practice.jpg',
    alt: 'Bàn tay lập trình viên thực hành viết mã trên bàn làm việc',
    tint: 'from-brand-deep/95 via-brand-soft/70 to-transparent',
    icon: Compass,
    path: '/curriculum',
  },
] as const

export function PublicHomePage({ onNavigatePath }: PublicHomePageProps) {
  const pageRef = useRef<HTMLDivElement | null>(null)
  const [heroStageIdx, setHeroStageIdx] = useState(1)
  useLandingChoreography(pageRef)

  const heroStages = ['Định vị năng lực', 'Hiểu bản chất', 'Thực hành thật']

  return (
    <div ref={pageRef} data-testid="pub01-home-page" className="w-full">
      {/* SECTION 1: FULL-BLEED ROUNDED HERO WITH NESTED FLOATING PILL NAVBAR SPACE */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 pt-3 pb-14 lg:pb-16">
        <div className="relative overflow-hidden rounded-[30px] min-h-[600px] lg:min-h-[660px] pt-24 sm:pt-28 pb-10 sm:pb-14 px-6 sm:px-10 lg:px-14 shadow-2xl flex flex-col justify-end">
          <img
            src="/images/pub-hero-editorial.jpg"
            alt="Kỹ sư phần mềm làm việc tập trung với laptop và cây xanh bên cửa sổ nắng sáng"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-brand-deep/95 via-brand/80 to-brand/20"
          />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-7 space-y-6 text-on-brand">
              <div
                data-anim="hero-stagger"
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-soft/80 backdrop-blur-sm border border-brand-border text-xs font-medium text-accent-soft"
              >
                <span className="w-2 h-2 rounded-full bg-accent" />
                <span>Học Kỹ sư Phần mềm thích ứng từ nền tảng</span>
              </div>

              <h1
                data-anim="hero-stagger"
                className="text-3xl sm:text-5xl lg:text-[56px] font-semibold tracking-[-0.025em] leading-[1.08] text-on-brand"
              >
                Học lập trình từ gốc rễ,
                <br />
                <span className="font-editorial italic font-normal text-accent">
                  lớn lên theo nhịp riêng.
                </span>
              </h1>

              <p
                data-anim="hero-stagger"
                className="text-sm sm:text-[17px] text-on-brand-muted leading-relaxed max-w-xl"
              >
                Không ép đọc lại những gì bạn đã biết, cũng không để bạn nhảy cóc qua phần nền móng.
                Plumora dẫn dắt từng chặng bằng trực quan dòng chảy, đối thoại gợi mở và thực hành cô lập.
              </p>

              <div
                data-anim="hero-stagger"
                className="flex flex-wrap items-center gap-5 pt-2"
              >
                <button
                  type="button"
                  data-testid="pub-hero-cta-register"
                  onClick={() => onNavigatePath('/register')}
                  className="inline-flex items-center gap-3 pl-6 pr-2 py-2 min-h-[48px] rounded-full pl-cta-lizard text-sm sm:text-base font-semibold cursor-pointer"
                >
                  <span>Bắt đầu hành trình học</span>
                  <span className="w-8 h-8 rounded-full bg-brand text-accent flex items-center justify-center shrink-0">
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="pub-hero-cta-how-it-works"
                  onClick={() => onNavigatePath('/how-it-works')}
                  className="inline-flex items-center gap-1.5 text-sm sm:text-base font-medium text-on-brand hover:text-accent underline underline-offset-4 decoration-on-brand-muted/50 transition-colors cursor-pointer"
                >
                  <span>Xem phương pháp học</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Bottom-right Subtle Frosted Path Preview Pill Card */}
            <div className="lg:col-span-5 flex lg:justify-end" data-anim="hero-stagger">
              <div className="w-full sm:w-[340px] rounded-2xl bg-brand-deep/85 backdrop-blur-md border border-brand-border p-4 text-on-brand space-y-3 shadow-2xl">
                <div className="flex items-center justify-between text-[11px] text-on-brand-muted">
                  <span className="font-medium">Mạch học thích ứng</span>
                  <span className="inline-flex items-center gap-1 font-mono text-accent">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                    <span>Vững từng chặng</span>
                  </span>
                </div>

                <svg viewBox="0 0 300 58" className="w-full h-auto block" aria-hidden="true">
                  <defs>
                    <linearGradient id="heroPathGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="var(--color-primary)" />
                      <stop offset="55%" stopColor="var(--color-chart-3)" />
                      <stop offset="100%" stopColor="var(--color-accent)" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 24 38 C 76 38, 86 16, 148 22 C 206 28, 224 40, 276 18"
                    stroke="url(#heroPathGrad)"
                    strokeWidth="2.4"
                    fill="none"
                    className="pl-water-flow"
                  />
                  {[
                    { cx: 24, cy: 38, active: heroStageIdx === 0 },
                    { cx: 148, cy: 22, active: heroStageIdx === 1 },
                    { cx: 276, cy: 18, active: heroStageIdx === 2 },
                  ].map((pt, i) => (
                    <g key={i}>
                      {pt.active && (
                        <circle
                          cx={pt.cx}
                          cy={pt.cy}
                          r="9"
                          fill="var(--color-accent)"
                          fillOpacity={0.28}
                        />
                      )}
                      <circle
                        cx={pt.cx}
                        cy={pt.cy}
                        r={pt.active ? '5' : '3.8'}
                        fill={pt.active ? 'var(--color-accent)' : 'var(--color-on-brand-muted)'}
                        stroke="var(--color-on-brand)"
                        strokeWidth="1.5"
                      />
                    </g>
                  ))}
                </svg>

                <div className="grid grid-cols-3 gap-1 text-[10.5px]">
                  {heroStages.map((lbl, idx) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setHeroStageIdx(idx)}
                      className={`px-2 py-1 rounded-full font-medium truncate transition-colors cursor-pointer ${
                        heroStageIdx === idx
                          ? 'bg-accent text-on-accent font-semibold'
                          : 'bg-brand-soft/60 text-on-brand-muted hover:bg-brand-soft'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: QUIET EDITORIAL PHILOSOPHY BAND (public.jpg About Rhythm) */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-16 lg:pb-20">
        <div
          data-anim="reveal"
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start"
        >
          <div className="lg:col-span-4 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-primary">
              <span className="w-2 h-2 rounded-full bg-primary" />
              <span>Triết lý tự học từ gốc</span>
            </div>
            <div className="overflow-hidden rounded-2xl w-52 h-36 shadow-md">
              <img
                src="/images/story-sprout-water.jpg"
                alt="Mầm cây xanh vươn lên trong dòng nước sạch"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-8 space-y-6">
            <p className="text-xl sm:text-[26px] font-normal text-on-surface leading-[1.45]">
              Nhiều tài liệu hơn chưa bao giờ đồng nghĩa với việc hiểu sâu hơn.{' '}
              <span className="text-on-surface-variant">
                Plumora giúp bạn đi qua từng chặng đúng với năng lực thật — bồi đắp nền tảng vững vàng trước khi mở rộng sang 5 chuyên ngành Kỹ sư Phần mềm.
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigatePath('/curriculum')}
                className="inline-flex items-center gap-2.5 pl-5 pr-2 py-1.5 min-h-[42px] rounded-full pl-cta-lizard text-sm font-semibold cursor-pointer"
              >
                <span>Khám phá 5 lộ trình</span>
                <span className="w-7 h-7 rounded-full bg-brand text-accent flex items-center justify-center">
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </button>
              <button
                type="button"
                onClick={() => onNavigatePath('/about')}
                className="inline-flex items-center gap-1 text-sm font-medium text-on-surface hover:text-primary underline underline-offset-4 decoration-outline-variant cursor-pointer"
              >
                <span>Đọc câu chuyện Plumora</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: 3 TALL VERTICAL FULL-BLEED PHOTOGRAPHIC STORY CARDS */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-16 lg:pb-22 space-y-8">
        <div
          data-anim="reveal"
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
        >
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-secondary">
              <span className="w-2 h-2 rounded-full bg-secondary" />
              <span>Hành trình trưởng thành</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-on-surface leading-[1.15]">
              Hành trình{' '}
              <span className="font-editorial italic font-normal text-secondary">
                trưởng thành của bạn
              </span>
            </h2>
          </div>
          <p className="text-sm text-on-surface-variant max-w-md">
            Từ lúc nhận diện năng lực đến khi tự tay xử lý các tình huống kỹ thuật thực tế — mọi bước đều liền mạch và vừa sức.
          </p>
        </div>

        <div data-anim="reveal" className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {EDITORIAL_STORY_CARDS.map((card) => {
            const Icon = card.icon
            return (
              <article
                key={card.id}
                className="group relative overflow-hidden rounded-[26px] min-h-[410px] flex flex-col justify-between p-6 text-on-brand shadow-xl"
              >
                <img
                  src={card.image}
                  alt={card.alt}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className={`absolute inset-0 bg-gradient-to-t ${card.tint}`}
                />

                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span className="px-3 py-1 rounded-full bg-brand-soft/80 backdrop-blur-sm border border-brand-border text-[11px] font-semibold text-on-brand">
                    {card.badge}
                  </span>
                  <span className="w-9 h-9 rounded-full bg-surface-bright text-brand flex items-center justify-center shadow-sm">
                    <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                </div>

                <div className="relative z-10 space-y-3 pt-20">
                  <h3 className="text-xl font-semibold leading-snug">{card.title}</h3>
                  <p className="text-xs sm:text-sm text-on-brand-muted leading-relaxed">
                    {card.summary}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigatePath(card.path)}
                    className="inline-flex items-center gap-2 pl-4 pr-1.5 py-1.5 rounded-full bg-accent text-on-accent hover:bg-accent-hover text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <span>Khám phá</span>
                    <span className="w-6 h-6 rounded-full bg-brand text-accent flex items-center justify-center">
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      {/* SECTION 4: 4-STEP EDITORIAL BENTO PROCESS GRID (Replaces Old Box Diagrams) */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-16 lg:pb-22 space-y-8">
        <div
          data-anim="reveal"
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
        >
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-primary">
              <span className="w-2 h-2 rounded-full bg-primary" />
              <span>Quy trình 4 chặng liền mạch</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-on-surface leading-[1.15]">
              Từ lúc bắt đầu đến khi{' '}
              <span className="font-editorial italic font-normal text-primary">
                tự tay làm chủ
              </span>
            </h2>
          </div>
          <div className="text-xs sm:text-sm text-on-surface-variant max-w-sm">
            {LEARNER_CHALLENGES[0].title} · {LEARNER_CHALLENGES[1].title} · {LEARNER_CHALLENGES[2].title}
          </div>
        </div>

        <div data-anim="reveal">
          <StoryJourneyShowcase />
        </div>
      </section>

      {/* SECTION 5: INTERACTIVE RECHARTS EBBINGHAUS CURVE */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-16 lg:pb-20">
        <div
          data-anim="reveal"
          className="pl-surface-card p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
        >
          <div className="lg:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-primary">
              <span className="w-2 h-2 rounded-full bg-primary" />
              <span>Trí nhớ bền vững</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-on-surface leading-tight">
              Nhắc ôn đúng lúc,{' '}
              <span className="font-editorial italic font-normal text-secondary">
                giữ kiến thức ở lại lâu.
              </span>
            </h2>
            <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
              Thay vì đợi đến lúc quên sạch mới học lại từ đầu, Plumora ước lượng nhịp mờ dần của từng chủ đề qua thời gian. Chỉ một phiên ôn ngắn đúng nhịp sẽ kéo dài độ bền trí nhớ thêm gấp nhiều lần.
            </p>
            <p className="text-xs text-outline leading-relaxed">
              Kéo thanh trượt hoặc chạm lên đường cong Recharts bên cạnh để xem tỷ lệ ghi nhớ thực tế.
            </p>
          </div>

          <div className="lg:col-span-7">
            <InteractiveEbbinghausCurve theme="light" />
          </div>
        </div>
      </section>

      {/* SECTION 6: CLOSING INVITATION BAND */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <div
          data-anim="reveal"
          className="rounded-[30px] pl-brand-panel overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-center"
        >
          <div className="lg:col-span-7 p-8 sm:p-12 space-y-5">
            <p className="text-xs font-medium text-accent">
              Bắt đầu nhẹ nhàng chỉ trong vài phút
            </p>
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight leading-[1.15]">
              Hãy để buổi học đầu tiên bắt đầu{' '}
              <span className="font-editorial italic font-normal text-accent">
                đúng với năng lực hiện tại
              </span>{' '}
              của bạn.
            </h2>
            <p className="text-sm sm:text-base text-on-brand-muted leading-relaxed max-w-xl">
              Tạo tài khoản miễn phí, làm bài khám phá đầu vào ngắn gọn và nhận ngay bản đồ học tập riêng cho hướng đi bạn lựa chọn.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigatePath('/register')}
                className="inline-flex items-center justify-center gap-3 pl-6 pr-2 py-2 min-h-[46px] rounded-full pl-cta-lizard text-sm font-semibold cursor-pointer"
              >
                <span>Tạo tài khoản miễn phí</span>
                <span className="w-7 h-7 rounded-full bg-brand text-accent flex items-center justify-center">
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </button>
              <button
                type="button"
                onClick={() => onNavigatePath('/about')}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/15 text-sm font-medium transition-colors cursor-pointer"
              >
                <span>Tìm hiểu câu chuyện Plumora</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 h-64 lg:h-full min-h-[280px]">
            <img
              src="/images/story-sprout-water.jpg"
              alt="Chồi cây xanh nảy mầm trong ly nước tinh khiết trên nền đá sáng"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>
    </div>
  )
}
