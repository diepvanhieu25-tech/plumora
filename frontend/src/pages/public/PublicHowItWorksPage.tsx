import { ArrowRight, CheckCircle2, Compass, MessageCircle } from 'lucide-react'
import { useRef, useState } from 'react'
import { InteractiveEbbinghausCurve } from '../../components/ui/InteractiveEbbinghausCurve'
import { StoryJourneyShowcase } from '../../components/ui/StoryJourneyShowcase'
import { ADAPTIVE_SITUATIONS } from '../../data/publicStoryData'
import { useLandingChoreography } from '../../hooks/useMotion'

interface PublicHowItWorksPageProps {
  onNavigatePath: (path: string) => void
}

const SEQUENTIAL_GATES = [
  {
    gate: '01 · Định vị',
    rule: 'Trần 50% năng lực',
    note: 'Mở sẵn nhánh đã vững để tiết kiệm thời gian, nhưng không cấp làm chủ ảo.',
  },
  {
    gate: '02 · Playbook',
    rule: 'Kiểm tra nhanh >= 80%',
    note: 'Đọc 5 khối bài toán doanh nghiệp + bấm sơ đồ SVG chuyển động trước khi kiểm sâu.',
  },
  {
    gate: '03 · Đào sâu',
    rule: 'Tầng 5 & điểm >= 75%',
    note: 'Tối đa 3 lượt cộng dồn cùng Gia sư gợi mở Socratic để rèn lập luận kỹ thuật.',
  },
  {
    gate: '04 · Thực hành',
    rule: '100% kiểm thử Lab',
    note: 'Chạy thử tách biệt với nộp bài trên 3 chế độ Code Fix · PR Review · Incident Triage.',
  },
] as const

export function PublicHowItWorksPage({ onNavigatePath }: PublicHowItWorksPageProps) {
  const pageRef = useRef<HTMLDivElement | null>(null)
  const [selectedGateIdx, setSelectedGateIdx] = useState(0)
  const [situationId, setSituationId] = useState<'stuck' | 'rusty' | 'ready' | 'fatigue'>('stuck')
  useLandingChoreography(pageRef)

  const activeGate = SEQUENTIAL_GATES[selectedGateIdx] ?? SEQUENTIAL_GATES[0]
  const activeSituation =
    ADAPTIVE_SITUATIONS.find((s) => s.id === situationId) ?? ADAPTIVE_SITUATIONS[0]

  return (
    <div
      ref={pageRef}
      data-testid="pub02-how-it-works-page"
      className="w-full"
    >
      {/* Clean Flat Nightly Woods Header with 4-Gate Hairline Switcher */}
      <section className="bg-pub-woods text-pub-paper border-b border-pub-genever/50 py-16 lg:py-20">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <p data-anim="hero-stagger" className="text-sm font-medium text-pub-cricket">
              Phương pháp học tuần tự &amp; thích ứng
            </p>
            <h1
              data-anim="hero-stagger"
              className="text-3xl sm:text-5xl font-semibold tracking-tight text-pub-paper leading-[1.1]"
            >
              Một lộ trình biết lắng nghe nhịp hiểu của bạn.
            </h1>
            <p
              data-anim="hero-stagger"
              className="text-base text-pub-eggs/85 leading-relaxed max-w-xl"
            >
              Thay vì ép mọi người xem chung một danh sách bài giảng dài, Plumora nối các khái niệm thành đồ thị có cổng kiểm chứng: phần đã vững mở sẵn trong ngưỡng an toàn, phần còn hổng được bồi đắp đúng lúc trước khi bước vào Lab.
            </p>
          </div>

          <div data-anim="hero-stagger" className="lg:col-span-6">
            <div className="rounded-2xl border border-pub-genever/65 bg-pub-zucchini/55 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between text-xs text-pub-watercolour">
                <span className="font-semibold text-pub-paper">4 Cổng Kiểm chứng Tuần tự</span>
                <span className="font-mono text-pub-cricket">Chọn từng cổng để xem</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {SEQUENTIAL_GATES.map((g, idx) => {
                  const active = selectedGateIdx === idx
                  return (
                    <button
                      key={g.gate}
                      type="button"
                      onClick={() => setSelectedGateIdx(idx)}
                      className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer space-y-1 ${
                        active
                          ? 'bg-pub-woods border-pub-cricket text-pub-paper'
                          : 'bg-pub-woods/55 border-pub-genever/60 text-pub-eggs/80 hover:text-pub-paper'
                      }`}
                    >
                      <div className="text-[11px] font-mono font-semibold text-pub-cricket">
                        {g.gate}
                      </div>
                      <div className="text-xs sm:text-sm font-semibold">{g.rule}</div>
                    </button>
                  )
                })}
              </div>

              <div
                key={activeGate.gate}
                className="pl-step-enter min-h-[112px] rounded-xl bg-pub-woods border border-pub-genever/60 p-4 space-y-1"
              >
                <div className="text-xs font-mono text-pub-cricket font-semibold">
                  {activeGate.gate} — {activeGate.rule}
                </div>
                <p className="text-xs sm:text-sm text-pub-eggs/90 leading-relaxed">
                  {activeGate.note}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Sequential Stages Showcase */}
      <section className="bg-surface-bright border-b border-outline-variant py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div data-anim="reveal" className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold text-pub-genever">Quy trình 4 chặng liền mạch</p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-on-surface">
              Mỗi chủ đề đều đi qua đủ độ sâu để bạn tự tin dùng được thật
            </h2>
          </div>

          <div data-anim="reveal">
            <StoryJourneyShowcase />
          </div>
        </div>
      </section>

      {/* Interactive Adaptive Situations */}
      <section className="bg-pub-woods text-pub-paper border-b border-pub-genever/50 py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div data-anim="reveal" className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold text-pub-cricket">
              Cơ chế điều phối thích ứng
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
                        ? 'bg-pub-zucchini border-pub-cricket text-pub-paper'
                        : 'bg-pub-zucchini/40 border-pub-genever/60 text-pub-eggs/80 hover:text-pub-paper'
                    }`}
                  >
                    <div className="text-sm font-semibold">{sit.label}</div>
                    <div className="text-xs text-pub-eggs mt-1">{sit.learnerSignal}</div>
                  </button>
                )
              })}
            </div>

            <div
              key={activeSituation.id}
              className="lg:col-span-7 lg:min-h-[360px] pl-step-enter rounded-2xl bg-pub-zucchini/55 border border-pub-genever/65 p-6 sm:p-8 flex flex-col justify-between gap-6"
            >
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-pub-cricket">
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Cách hệ thống phản hồi</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-semibold text-pub-paper">
                  {activeSituation.plumoraResponse}
                </h3>
              </div>

              <ul className="space-y-3">
                {activeSituation.nextSteps.map((step) => (
                  <li
                    key={step}
                    className="flex items-start gap-3 p-3.5 rounded-xl bg-pub-woods/70 border border-pub-genever/60 text-sm text-pub-eggs/90"
                  >
                    <CheckCircle2 className="w-4 h-4 text-pub-cricket shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Ebbinghaus Spaced Repetition Curve */}
      <section className="bg-pub-paper border-b border-outline-variant py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div data-anim="reveal" className="lg:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-pub-genever">
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>Khoa học ghi nhớ ngắt quãng</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold text-on-surface leading-tight">
              Nhắc ôn đúng lúc theo đường cong suy giảm trí nhớ Ebbinghaus
            </h2>
            <p className="text-sm sm:text-base text-pub-ink-muted leading-relaxed">
              Mỗi lần bạn giải thích lại hoặc vượt qua bài thực hành đúng hạn, độ bền ghi nhớ tự động nhân lên. Kéo thanh trượt trên biểu đồ tương tác để quan sát chênh lệch giữa không ôn tập và ôn tập ngắt quãng.
            </p>
          </div>
          <div data-anim="reveal" className="lg:col-span-7">
            <InteractiveEbbinghausCurve theme="light" />
          </div>
        </div>
      </section>

      {/* Warm Green Eggs Closing Strip */}
      <section className="bg-pub-stone border-t border-outline-variant py-14">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <h2 className="text-xl sm:text-2xl font-semibold text-on-surface">
              Sẵn sàng xem bản đồ lộ trình dành riêng cho từng hướng nghề?
            </h2>
            <p className="text-sm text-pub-ink-muted">
              Khám phá đầy đủ 33 khái niệm qua 5 chuyên ngành hoặc bắt đầu ngay bài định vị đầu vào.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigatePath('/curriculum')}
              className="px-5 py-2.5 min-h-[44px] rounded-full bg-surface-bright hover:bg-pub-eggs/50 text-on-surface border border-outline-variant transition-colors text-sm font-medium cursor-pointer"
            >
              Xem lộ trình học
            </button>
            <button
              type="button"
              aria-label="Bắt đầu ngay"
              onClick={() => onNavigatePath('/register')}
              className="pl-btn-slide inline-flex items-center justify-center px-6 py-2.5 min-h-[44px] rounded-full bg-pub-zucchini hover:bg-pub-woods text-pub-paper text-sm font-semibold transition-colors cursor-pointer"
            >
              <span className="pl-btn-slide-slot">
                <span className="pl-btn-slide-primary">
                  <span>Bắt đầu ngay</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="pl-btn-slide-alt" aria-hidden="true">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
