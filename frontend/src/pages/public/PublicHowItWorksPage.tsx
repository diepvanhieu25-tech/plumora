import { ArrowRight, CheckCircle2, Compass, Droplets, MessageCircle, Sprout } from 'lucide-react'
import { useRef, useState } from 'react'
import { InteractiveEbbinghausCurve } from '../../components/ui/InteractiveEbbinghausCurve'
import { ADAPTIVE_SITUATIONS, JOURNEY_CHAPTERS } from '../../data/publicStoryData'
import { useLandingChoreography } from '../../hooks/useMotion'

interface PublicHowItWorksPageProps {
  onNavigatePath: (path: string) => void
}

export function PublicHowItWorksPage({ onNavigatePath }: PublicHowItWorksPageProps) {
  const pageRef = useRef<HTMLDivElement | null>(null)
  const [situationId, setSituationId] = useState<'stuck' | 'rusty' | 'ready'>('stuck')
  useLandingChoreography(pageRef)

  const activeSituation =
    ADAPTIVE_SITUATIONS.find((s) => s.id === situationId) ?? ADAPTIVE_SITUATIONS[0]

  return (
    <div
      ref={pageRef}
      data-testid="pub02-how-it-works-page"
      className="w-full"
    >
      {/* Editorial Story Header */}
      <section className="bg-background border-b border-outline-variant py-14 lg:py-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div
              data-anim="hero-stagger"
              className="inline-flex items-center gap-2 text-xs font-medium text-secondary"
            >
              <Droplets className="w-4 h-4" aria-hidden="true" />
              <span>Phương pháp học thích ứng</span>
            </div>
            <h1
              data-anim="hero-stagger"
              className="text-3xl sm:text-5xl font-semibold tracking-tight text-on-surface leading-[1.12]"
            >
              Một lộ trình biết{' '}
              <span className="font-editorial italic font-normal text-primary">
                lắng nghe nhịp hiểu
              </span>{' '}
              của bạn.
            </h1>
            <p
              data-anim="hero-stagger"
              className="text-base sm:text-[17px] text-on-surface-variant leading-relaxed max-w-2xl"
            >
              Thay vì ép mọi người đọc chung một danh sách bài giảng từ đầu đến cuối, Plumora kết nối các khái niệm thành dòng chảy tự nhiên: phần nào đã vững sẽ mở sẵn, phần nào còn chênh vênh sẽ được bồi đắp vừa vặn trước khi đi tiếp.
            </p>
          </div>

          {/* Minimal Animated Water-to-Sprout Flow Visual */}
          <div data-anim="hero-stagger" className="lg:col-span-5">
            <div className="pl-surface-card p-6 space-y-4">
              <div className="flex items-center justify-between text-xs font-medium text-on-surface-variant">
                <span>Dòng chảy tiếp thu tự nhiên</span>
                <span className="text-primary font-semibold">Vững từng bước</span>
              </div>
              <svg viewBox="0 0 380 120" className="w-full h-auto block" aria-hidden="true">
                <path
                  d="M 48 60 C 110 60, 110 30, 175 30 C 240 30, 240 88, 332 60"
                  stroke="var(--color-primary)"
                  strokeWidth="2.5"
                  fill="none"
                  data-anim="draw-path"
                />
                <circle cx="48" cy="60" r="10" fill="var(--color-surface-container-low)" stroke="var(--color-primary)" strokeWidth="2" />
                <circle cx="175" cy="30" r="10" fill="var(--color-primary)" />
                <circle cx="255" cy="64" r="10" fill="var(--color-primary-container)" stroke="var(--color-brand)" strokeWidth="2" />
                <circle cx="332" cy="60" r="12" fill="var(--color-brand)" />

                <text x="48" y="92" textAnchor="middle" fontSize="10.5" fill="var(--color-outline)">Định vị</text>
                <text x="175" y="14" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="var(--color-primary)">Hiểu bản chất</text>
                <text x="255" y="92" textAnchor="middle" fontSize="10.5" fill="var(--color-outline)">Đối thoại sâu</text>
                <text x="332" y="92" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="var(--color-brand)">Làm chủ Lab</text>
              </svg>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Natural Learning Rhythms */}
      <section className="bg-surface-bright border-b border-outline-variant py-16 lg:py-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div data-anim="reveal" className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-primary">4 bước trưởng thành trọn vẹn</p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-on-surface">
              Mỗi chủ đề đều đi qua đủ độ sâu để bạn tự tin dùng được thật
            </h2>
          </div>

          <div
            data-anim="reveal"
            className="grid grid-cols-1 md:grid-cols-2 gap-5"
          >
            {JOURNEY_CHAPTERS.map((chap, idx) => (
              <div
                key={chap.id}
                className="p-6 sm:p-8 rounded-[24px] bg-background space-y-3"
              >
                <div
                  className={`text-xs font-mono font-semibold ${
                    idx % 2 === 0 ? 'text-secondary' : 'text-primary'
                  }`}
                >
                  {chap.step}
                </div>
                <h3 className="text-lg font-semibold text-on-surface">{chap.title}</h3>
                <p className="text-sm text-on-surface-variant leading-relaxed">
                  {chap.description}
                </p>
                <div className="pt-2 text-xs font-medium text-on-surface flex items-center gap-2">
                  <Sprout className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                  <span>{chap.takeaway}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Mentor Situations */}
      <section className="bg-obsidian text-obsidian-ink border-b border-obsidian-border py-16 lg:py-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div data-anim="reveal" className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-obsidian-accent">
              Thử cảm nhận cách đồng hành
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold">
              Plumora phản hồi ra sao trong từng tình huống thực tế của bạn?
            </h2>
          </div>

          <div data-anim="reveal" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5 space-y-2.5">
              {ADAPTIVE_SITUATIONS.map((sit) => {
                const selected = sit.id === activeSituation.id
                return (
                  <button
                    key={sit.id}
                    type="button"
                    onClick={() => setSituationId(sit.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-obsidian-surface border-accent text-obsidian-ink'
                        : 'bg-obsidian-surface/40 border-obsidian-border text-obsidian-muted hover:text-obsidian-ink'
                    }`}
                  >
                    <div className="text-sm font-semibold">{sit.label}</div>
                    <div className="text-xs opacity-80 mt-1">{sit.learnerSignal}</div>
                  </button>
                )
              })}
            </div>

            <div className="lg:col-span-7 rounded-2xl bg-obsidian-surface border border-obsidian-border p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-accent">
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Cách hệ thống phản hồi</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-semibold text-obsidian-ink">
                  {activeSituation.plumoraResponse}
                </h3>
              </div>

              <ul className="space-y-3">
                {activeSituation.nextSteps.map((step) => (
                  <li
                    key={step}
                    className="flex items-start gap-3 p-3.5 rounded-xl bg-obsidian/60 border border-obsidian-border text-sm text-obsidian-ink/90"
                  >
                    <CheckCircle2 className="w-4 h-4 text-obsidian-accent shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Memory Retention Story */}
      <section className="bg-surface-bright border-b border-outline-variant py-16 lg:py-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div data-anim="reveal" className="lg:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-primary">
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>Khoa học ghi nhớ ngắt quãng</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold text-on-surface leading-tight">
              Học ít lại nhưng nhớ lâu hơn theo đường cong Ebbinghaus
            </h2>
            <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
              Mỗi lần bạn giải thích lại hoặc vượt qua bài thực hành đúng hạn, thời gian kiến thức lưu lại trong trí nhớ dài hạn tự động nhân lên. Thay vì học dồn rồi quên sạch, bạn giữ phong độ ổn định với chỉ vài phút ôn tập mỗi tuần.
            </p>
          </div>
          <div data-anim="reveal" className="lg:col-span-7">
            <InteractiveEbbinghausCurve theme="light" />
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-background py-16">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          <div
            data-anim="reveal"
            className="pl-surface-card p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5"
          >
            <div className="space-y-1.5">
              <h2 className="text-2xl font-semibold text-on-surface">
                Sẵn sàng xem bản đồ lộ trình dành riêng cho từng hướng nghề?
              </h2>
              <p className="text-sm text-on-surface-variant">
                Khám phá 5 chuyên ngành từ nền tảng đến thực chiến hoặc bắt đầu ngay bài định vị đầu vào.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigatePath('/curriculum')}
                className="px-5 py-2.5 min-h-[44px] rounded-full bg-surface-bright hover:bg-surface-container-low text-on-surface border border-outline-variant transition-colors text-sm font-medium cursor-pointer"
              >
                Xem lộ trình học
              </button>
              <button
                type="button"
                onClick={() => onNavigatePath('/register')}
                className="inline-flex items-center gap-2.5 pl-5 pr-2 py-1.5 min-h-[44px] rounded-full pl-cta-lizard text-sm font-semibold cursor-pointer"
              >
                <span>Bắt đầu ngay</span>
                <span className="w-7 h-7 rounded-full bg-brand text-accent flex items-center justify-center">
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
