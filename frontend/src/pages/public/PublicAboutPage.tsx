import { ArrowRight, BookOpen } from 'lucide-react'
import { useRef } from 'react'
import { ABOUT_MANIFESTO } from '../../data/publicStoryData'
import { useLandingChoreography } from '../../hooks/useMotion'

interface PublicAboutPageProps {
  onNavigatePath: (path: string) => void
}

export function PublicAboutPage({ onNavigatePath }: PublicAboutPageProps) {
  const pageRef = useRef<HTMLDivElement | null>(null)
  useLandingChoreography(pageRef)

  return (
    <div ref={pageRef} data-testid="pub04-about-page" className="w-full">
      {/* Brand Story Hero with User Studio Still-Life Image */}
      <section className="bg-pub-paper border-b border-outline-variant py-14 lg:py-20">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-5">
            <p data-anim="hero-stagger" className="text-sm font-medium text-pub-genever">
              Câu chuyện đằng sau Plumora
            </p>
            <h1
              data-anim="hero-stagger"
              className="text-3xl sm:text-5xl font-semibold tracking-tight text-on-surface leading-[1.12]"
            >
              Từ chiếc chồi non đầu tiên đến cây tri thức vững chãi.
            </h1>
            <p
              data-anim="hero-stagger"
              className="text-base text-pub-ink-muted leading-relaxed"
            >
              Tên gọi <strong>Plumora</strong> lấy cảm hứng từ <em>Plumule</em> — mầm chồi đầu tiên nhú lên từ nền đất vững. Học kỹ thuật phần mềm cũng như vậy: không cần nhồi nhét hàng trăm video cùng lúc, chỉ cần đúng nền tảng, đúng thứ tự liên thông và đủ thực hành kiểm chứng ở từng chặng.
            </p>
          </div>

          <div data-anim="hero-stagger" className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-outline-variant bg-pub-stone aspect-[16/10]">
              <img
                src="/images/pub-about-story.webp"
                alt="Mầm chồi xanh mọc lên từ khối kiến trúc đá và thủy tinh trên nền sáng dịu"
                className="w-full h-full object-cover object-center scale-[1.12] origin-top-left"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Why Not Another Video Library */}
      <section className="bg-pub-woods text-pub-paper border-b border-pub-genever/50 py-16">
        <div
          data-anim="reveal"
          className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center"
        >
          <div className="lg:col-span-5 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-pub-cricket">
              <BookOpen className="w-4 h-4" aria-hidden="true" />
              <span>Lý do Plumora ra đời</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold leading-tight">
              Vì sao chúng tôi không xây thêm một kho video bài giảng?
            </h2>
          </div>

          <div className="lg:col-span-7 space-y-4 text-sm sm:text-base text-pub-eggs/85 leading-relaxed">
            <p>
              Video dài hàng chục giờ rất dễ tạo cảm giác mình đang tiến bộ, nhưng phần lớn người học vẫn chững lại khi phải tự tay đọc log sự cố, rà soát Pull Request có bẫy ẩn hoặc giải thích đánh đổi kiến trúc bằng lời của chính mình.
            </p>
            <p>
              Plumora được phát triển trong đồ án tốt nghiệp ngành Kỹ thuật Phần mềm với mục tiêu biến việc tự học thành một lộ trình có dẫn dắt rõ ràng: định vị đúng điểm xuất phát, trực quan hóa bản chất bằng sơ đồ, đối thoại 5 tầng và kiểm chứng trong phòng Lab độc lập.
            </p>
          </div>
        </div>
      </section>

      {/* 3 Editorial Principles (Hairline Top-Rule Columns, No Heavy Box Grid) */}
      <section className="bg-surface-bright border-b border-outline-variant py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div data-anim="reveal" className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold text-pub-genever">Ba nguyên tắc cốt lõi</p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-on-surface">
              Cách chúng tôi thiết kế từng bài học và bài kiểm chứng
            </h2>
          </div>

          <div data-anim="reveal-stagger" className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {ABOUT_MANIFESTO.map((item) => (
              <div
                key={item.number}
                className="pt-5 border-t-2 border-pub-zucchini space-y-3"
              >
                <div className="text-xs font-mono font-semibold text-pub-genever">
                  Nguyên tắc {item.number}
                </div>
                <h3 className="text-lg font-semibold text-on-surface leading-snug">
                  {item.title}
                </h3>
                <p className="text-sm text-pub-ink-muted leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Focused Learner CTA */}
      <section className="bg-pub-stone border-t border-outline-variant py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div
            data-anim="reveal"
            className="flex flex-col lg:flex-row lg:items-center justify-between gap-6"
          >
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold text-pub-genever">Bắt đầu học cùng Plumora</p>
              <h2 className="text-2xl font-semibold text-on-surface">
                Khám phá lộ trình kỹ thuật phù hợp với nền tảng hiện tại của bạn
              </h2>
              <p className="text-sm text-pub-ink-muted leading-relaxed">
                Đăng ký tài khoản học viên miễn phí để mở bản đồ 33 khái niệm liên thông, sơ đồ kiến trúc động và 33 phòng Lab thực chiến.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 shrink-0">
              <button
                type="button"
                aria-label="Tạo tài khoản"
                onClick={() => onNavigatePath('/register')}
                className="pl-btn-slide inline-flex items-center justify-center px-6 py-2.5 min-h-[44px] rounded-full bg-pub-zucchini hover:bg-pub-woods text-pub-paper text-sm font-semibold transition-colors cursor-pointer"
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
                onClick={() => onNavigatePath('/login')}
                className="text-sm font-medium text-on-surface hover:text-pub-genever underline underline-offset-4 decoration-pub-irish cursor-pointer"
              >
                Đăng nhập Học viên
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
