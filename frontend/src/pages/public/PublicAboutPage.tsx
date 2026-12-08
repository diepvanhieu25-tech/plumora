import { ArrowRight, BookOpen, Droplets, Shield, Sprout, Users } from 'lucide-react'
import { useRef } from 'react'
import { ABOUT_MANIFESTO, ABOUT_PORTAL_ROLES } from '../../data/publicStoryData'
import { useLandingChoreography } from '../../hooks/useMotion'

interface PublicAboutPageProps {
  onNavigatePath: (path: string) => void
}

const ROLE_ICONS = [Users, BookOpen, Shield] as const

export function PublicAboutPage({ onNavigatePath }: PublicAboutPageProps) {
  const pageRef = useRef<HTMLDivElement | null>(null)
  useLandingChoreography(pageRef)

  return (
    <div ref={pageRef} data-testid="pub04-about-page" className="w-full">
      {/* Brand Story Hero */}
      <section className="bg-background border-b border-outline-variant py-14 lg:py-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div
              data-anim="hero-stagger"
              className="inline-flex items-center gap-2 text-xs font-medium text-primary"
            >
              <Sprout className="w-4 h-4" aria-hidden="true" />
              <span>Câu chuyện đằng sau Plumora</span>
            </div>
            <h1
              data-anim="hero-stagger"
              className="text-3xl sm:text-5xl font-semibold tracking-tight text-on-surface leading-[1.12]"
            >
              Từ chiếc chồi non đầu tiên đến{' '}
              <span className="font-editorial italic font-normal text-primary">
                cây tri thức vững chãi.
              </span>
            </h1>
            <p
              data-anim="hero-stagger"
              className="text-base sm:text-[17px] text-on-surface-variant leading-relaxed"
            >
              Tên gọi <strong>Plumora</strong> lấy cảm hứng từ <em>Plumule</em> — mầm chồi đầu tiên nhú lên khi được tưới bằng dòng nước sạch. Với chúng tôi, học kỹ thuật phần mềm cũng giống như vậy: không cần nhồi nhét hàng trăm bài giảng cùng lúc, chỉ cần đúng nền tảng, đúng thứ tự và đủ thực hành ở từng chặng.
            </p>
          </div>

          <div data-anim="hero-stagger" className="lg:col-span-6">
            <div className="overflow-hidden rounded-[26px] border border-outline-variant shadow-xl aspect-[16/10]">
              <img
                src="/images/story-sprout-water.jpg"
                alt="Chồi non mọc lên từ bình nước sạch trên nền đá sáng"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Deep Cypress Why Section */}
      <section className="bg-obsidian text-obsidian-ink border-b border-obsidian-border py-16 lg:py-20">
        <div
          data-anim="reveal"
          className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center"
        >
          <div className="lg:col-span-5 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-obsidian-accent">
              <Droplets className="w-4 h-4" aria-hidden="true" />
              <span>Lý do Plumora ra đời</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold leading-tight">
              Vì sao chúng tôi không xây thêm một kho video bài giảng?
            </h2>
          </div>

          <div className="lg:col-span-7 space-y-4 text-sm sm:text-base text-obsidian-muted leading-relaxed">
            <p>
              Video dài hàng chục giờ rất dễ tạo cảm giác mình đang tiến bộ, nhưng phần lớn người học vẫn chững lại khi phải tự tay phân tích một lỗi thực tế hay trả lời câu hỏi đào sâu "tại sao lại chọn cách này".
            </p>
            <p>
              Plumora được tạo ra trong đồ án tốt nghiệp ngành Kỹ thuật Phần mềm với mong muốn biến trải nghiệm tự học thành một hành trình có dẫn dắt: biết bạn đang đứng ở đâu, giải thích cặn kẽ bằng hình ảnh và đối thoại, rồi đưa ngay vào tình huống thực hành cô lập.
            </p>
          </div>
        </div>
      </section>

      {/* 3 Educational Principles */}
      <section className="bg-surface-bright border-b border-outline-variant py-16 lg:py-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div data-anim="reveal" className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-secondary">Ba nguyên tắc cốt lõi</p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-on-surface">
              Cách chúng tôi thiết kế từng bài học và bài đánh giá
            </h2>
          </div>

          <div
            data-anim="reveal"
            className="grid grid-cols-1 md:grid-cols-3 gap-5"
          >
            {ABOUT_MANIFESTO.map((item) => (
              <div
                key={item.number}
                className="p-6 sm:p-8 rounded-[24px] bg-surface-container-low/75 space-y-3"
              >
                <div className="text-xs font-mono font-semibold text-primary">
                  Nguyên tắc {item.number}
                </div>
                <h3 className="text-lg font-semibold text-on-surface leading-snug">
                  {item.title}
                </h3>
                <p className="text-sm text-on-surface-variant leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3 Role Entryways */}
      <section className="bg-background py-16 lg:py-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div data-anim="reveal" className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-primary">Cổng truy cập theo vai trò</p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-on-surface">
              Không gian riêng cho từng thành viên đồng hành
            </h2>
          </div>

          <div data-anim="reveal" className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {ABOUT_PORTAL_ROLES.map((card, idx) => {
              const Icon = ROLE_ICONS[idx] ?? Users
              const isPrimary = card.accent === 'primary'
              return (
                <div
                  key={card.role}
                  className="pl-surface-card p-6 flex flex-col justify-between gap-6"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                          isPrimary
                            ? 'bg-primary-container text-primary'
                            : 'bg-secondary-container text-secondary'
                        }`}
                      >
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <span className="text-xs font-medium text-outline">{card.role}</span>
                    </div>
                    <h3 className="text-lg font-semibold text-on-surface">{card.title}</h3>
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                      {card.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigatePath(card.ctaPath)}
                    className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-full text-sm font-semibold cursor-pointer ${
                      isPrimary ? 'pl-cta-lizard' : 'bg-surface-bright hover:bg-surface-container-low text-on-surface border border-outline-variant transition-colors'
                    }`}
                  >
                    <span>{card.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </section>
    </div>
  )
}
