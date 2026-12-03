import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Cpu,
  GitBranch,
  ShieldCheck,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { AnimatedCounter } from '../../components/ui/AnimatedCounter'
import { InteractiveEbbinghausCurve } from '../../components/ui/InteractiveEbbinghausCurve'
import { useLandingChoreography } from '../../hooks/useMotion'

interface PublicHomePageProps {
  onNavigatePath: (path: string) => void
}

type PreviewScenarioId = 'starter' | 'sql_ready' | 'api_ready'

interface PreviewScenario {
  id: PreviewScenarioId
  label: string
  recommendedSlug: string
  recommendedTitle: string
  reason: string
  plannedNext: string[]
  nodes: Array<{
    slug: string
    label: string
    status: 'mastered' | 'recommended' | 'unlocked' | 'locked'
  }>
}

const PREVIEW_SCENARIOS: PreviewScenario[] = [
  {
    id: 'starter',
    label: 'Mới bắt đầu',
    recommendedSlug: 'net-internet',
    recommendedTitle: 'Internet & Mô hình Mạng cơ bản',
    reason: 'Nút gốc Tầng 1 ưu tiên cao nhất, mở khóa trực tiếp HTTP/HTTPS và luồng API.',
    plannedNext: ['net-internet', 'web-http', 'api-rest'],
    nodes: [
      { slug: 'net-internet', label: 'Mạng & TCP/IP', status: 'recommended' },
      { slug: 'os-basics', label: 'Hệ điều hành', status: 'unlocked' },
      { slug: 'web-http', label: 'HTTP / HTTPS', status: 'locked' },
      { slug: 'db-relational', label: 'SQL Cơ bản', status: 'locked' },
    ],
  },
  {
    id: 'sql_ready',
    label: 'Đã vững SQL',
    recommendedSlug: 'db-transactions',
    recommendedTitle: 'Transaction (ACID) & Indexing',
    reason: 'Bạn đã đạt chuẩn SQL cơ bản; hoàn thành ACID sẽ mở khóa nhánh kết nối API-Database.',
    plannedNext: ['db-transactions', 'api-rest', 'api-data'],
    nodes: [
      { slug: 'os-basics', label: 'Hệ điều hành', status: 'mastered' },
      { slug: 'db-relational', label: 'SQL Cơ bản', status: 'mastered' },
      { slug: 'db-transactions', label: 'ACID & Index', status: 'recommended' },
      { slug: 'api-data', label: 'API + Database', status: 'locked' },
    ],
  },
  {
    id: 'api_ready',
    label: 'Chuẩn bị Tầng API',
    recommendedSlug: 'api-rest',
    recommendedTitle: 'Thiết kế RESTful API chuẩn',
    reason: 'Đã thông thạo HTTP/HTTPS; RESTful API là nút cầu nối liên thông giữa Backend và Frontend.',
    plannedNext: ['api-rest', 'api-validation', 'sec-authn'],
    nodes: [
      { slug: 'net-internet', label: 'Mạng & TCP/IP', status: 'mastered' },
      { slug: 'web-http', label: 'HTTP / HTTPS', status: 'mastered' },
      { slug: 'api-rest', label: 'RESTful API', status: 'recommended' },
      { slug: 'sec-authn', label: 'JWT & RBAC', status: 'locked' },
    ],
  },
]

const METRIC_COUNTERS = [
  { value: 5, suffix: ' + 1', label: 'Cụm SE & Đồ thị Zero-shot', detail: 'Backend, Frontend, DevOps, Data Eng, QA' },
  { value: 33, suffix: ' khái niệm', label: 'Đồ thị Tri thức DAG', detail: 'Liên thông tự động với 5 Goal Blueprints' },
  { value: 0.9572, decimals: 4, label: 'Critic R² (GNN-PPO v5.0)', detail: 'Vector 12 chiều · Zero-Leakage 3 seeds' },
  { value: 4, suffix: ' + 1', label: 'Microservices & Gateway', detail: '4 Schema PostgreSQL cô lập + Redis Streams' },
]

const CORE_PILLARS = [
  {
    tag: '01 · CHÍNH SÁCH RL',
    title: 'Định tuyến GNN-PPO & Policy Guardrail',
    description:
      'Mạng nơ-ron đồ thị 3 lớp mã hóa trạng thái 12 chiều trên từng nút để chính sách PPO chọn cặp (Khái niệm, Chế độ học) tối ưu. PolicyGuardrail chặn 100% hành động vi phạm tiên quyết và công bố trước 3 chặng tiếp theo.',
  },
  {
    tag: '02 · ĐỘ BỀN TRÍ NHỚ',
    title: 'Mô hình Suy giảm Ebbinghaus R(t)',
    description:
      'Theo dõi độ bền ghi nhớ theo thời gian thực qua công thức R(t) = e^(-dt / S). Khi R(t) giảm xuống vùng cần củng cố, hệ thống tự động ưu tiên phiên ôn tập ngắt quãng trước khi kiến thức rơi rụng.',
  },
  {
    tag: '03 · ĐÁNH GIÁ SÂU',
    title: 'Kiểm tra Đào sâu 5 Tầng & Gia sư Socratic',
    description:
      'Vượt qua trắc nghiệm bề mặt với 5 tầng tư duy từ nhận diện đến xử lý sự cố sản xuất, chấm điểm tự luận theo Rubric (kèm fallback ngoại tuyến) và Gia sư Socratic gợi mở tư duy.',
  },
  {
    tag: '04 · THỰC HÀNH THẬT',
    title: 'Engineering Lab Cô lập & Chuẩn 1.00 Mastery',
    description:
      'Viết và chạy mã Python, JavaScript hoặc SQL trong container cô lập <= 3000ms. Mức thông thạo tối đa 1.00 chỉ mở khi học viên chinh phục cả lập luận 5 tầng lẫn 100% bộ kiểm thử biên.',
  },
] as const

const LEARNING_STEPS = [
  {
    step: '01',
    title: 'Khám phá & Định vị Đầu vào',
    description:
      'Đánh giá nhanh 2 bước trên đồ thị đa ngành để tìm đúng chuyên ngành phù hợp và bỏ qua phần đã vững.',
  },
  {
    step: '02',
    title: 'Đọc Playbook & Sơ đồ Động',
    description:
      'Nắm mô hình tư duy trong tài liệu 5 phần kèm sơ đồ cơ chế tương tác và kiểm tra nhanh chống nhảy cóc.',
  },
  {
    step: '03',
    title: 'Đào sâu 5 Tầng Tư duy',
    description:
      'Trả lời chuỗi câu hỏi tăng dần từ bản chất tới đánh đổi kiến trúc với phản hồi Rubric minh bạch.',
  },
  {
    step: '04',
    title: 'Thực hành SQL / Code Sandbox',
    description:
      'Chỉnh sửa mã nguồn và câu truy vấn trực tiếp trên trình soạn thảo có syntax highlight để chốt 1.00 Mastery.',
  },
] as const

export function PublicHomePage({ onNavigatePath }: PublicHomePageProps) {
  const pageRef = useRef<HTMLDivElement | null>(null)
  const [scenarioId, setScenarioId] = useState<PreviewScenarioId>('sql_ready')
  const activeScenario =
    PREVIEW_SCENARIOS.find((s) => s.id === scenarioId) ?? PREVIEW_SCENARIOS[1]

  useLandingChoreography(pageRef)

  return (
    <div ref={pageRef} data-testid="pub01-home-page" className="w-full">
      {/* HERO SECTION — Warm Paper Editorial + Architectural Still-Life + Live GNN-PPO Blueprint */}
      <section className="border-b border-outline-variant bg-background">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Editorial Copy */}
          <div className="lg:col-span-6 space-y-6 min-w-0">
            <p
              data-anim="hero-stagger"
              className="inline-flex items-center px-3 py-1 rounded-full bg-primary-container text-on-primary-container text-xs font-bold"
            >
              Hệ thống học tập thích ứng · GNN-PPO v6.3
            </p>

            <h1
              data-anim="hero-stagger"
              className="font-headline text-4xl sm:text-5xl lg:text-[48px] font-bold tracking-tight text-on-surface leading-[1.1]"
            >
              Học bản chất Kỹ sư Phần mềm qua lộ trình trực quan, không học vẹt.
            </h1>

            <p
              data-anim="hero-stagger"
              className="text-base sm:text-[17px] text-on-surface-variant leading-relaxed max-w-xl"
            >
              Plumora kết hợp Đồ thị tri thức 33 nút, chính sách Học tăng cường GNN-PPO có lớp bảo vệ tiên quyết, chấm đào sâu 5 tầng và phòng thực hành SQL/Code cô lập.
            </p>

            <div
              data-anim="hero-stagger"
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1"
            >
              <button
                type="button"
                data-testid="pub-hero-cta-register"
                onClick={() => onNavigatePath('/register')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-xl pl-btn-tactile text-sm sm:text-base font-bold cursor-pointer"
              >
                <span>Bắt đầu học miễn phí</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="pub-hero-cta-how-it-works"
                onClick={() => onNavigatePath('/how-it-works')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-xl pl-btn-tactile-ghost text-sm sm:text-base font-semibold cursor-pointer"
              >
                <Cpu className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>Xem cách AI hoạt động</span>
              </button>
            </div>

            <div
              data-anim="hero-stagger"
              className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-on-surface-variant border-t border-outline-variant/80"
            >
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                <span>Bảo toàn 100% điều kiện tiên quyết DAG</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
                <span>Giải thích minh bạch 3 chặng kế tiếp</span>
              </span>
            </div>
          </div>

          {/* Right Brilliant Interactive Path Blueprint Card */}
          <div className="lg:col-span-6 min-w-0 space-y-4">
            <div className="rounded-2xl bg-surface-bright border-2 border-outline-variant shadow-[0_18px_40px_-22px_rgba(37,99,235,0.22)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-outline-variant">
                <div className="flex items-center gap-2 min-w-0">
                  <GitBranch className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  <span className="text-sm font-bold text-on-surface truncate">
                    Lộ trình thích ứng GNN-PPO
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container text-[11px] font-mono font-bold shrink-0">
                  R² = 0.9572
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chọn trạng thái mẫu">
                {PREVIEW_SCENARIOS.map((sc) => {
                  const selected = sc.id === activeScenario.id
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setScenarioId(sc.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {sc.label}
                    </button>
                  )
                })}
              </div>

              {/* Interactive SVG 4-Node Flow Diagram */}
              <svg viewBox="0 0 440 205" className="w-full h-auto block" aria-hidden="true">
                <defs>
                  <linearGradient id="plHeroActiveGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#2563EB" />
                    <stop offset="100%" stopColor="#10B981" />
                  </linearGradient>
                </defs>
                <path
                  d="M 145 44 C 175 44, 175 102, 200 102"
                  stroke={activeScenario.nodes[0]?.status === 'mastered' ? '#10B981' : '#3B82F6'}
                  strokeWidth="2.5"
                  fill="none"
                />
                <path
                  d="M 145 156 C 175 156, 175 102, 200 102"
                  stroke="#3B82F6"
                  strokeWidth="2.5"
                  strokeDasharray={activeScenario.nodes[1]?.status === 'mastered' ? undefined : '6 4'}
                  fill="none"
                />
                <path d="M 332 102 L 358 102" stroke="#CBD5E1" strokeWidth="2.5" fill="none" />

                {(() => {
                  const n0 = activeScenario.nodes[0]
                  const n1 = activeScenario.nodes[1]
                  const n2 = activeScenario.nodes[2]
                  const n3 = activeScenario.nodes[3]
                  const styleOf = (st?: string) =>
                    st === 'mastered'
                      ? { fill: '#ECFDF5', stroke: '#10B981', text: '#065F46' }
                      : st === 'recommended'
                        ? { fill: '#EFF6FF', stroke: '#2563EB', text: '#1E40AF' }
                        : { fill: '#F8FAFC', stroke: '#CBD5E1', text: '#475569' }
                  const c0 = styleOf(n0?.status)
                  const c1 = styleOf(n1?.status)
                  const c2 = styleOf(n2?.status)
                  const c3 = styleOf(n3?.status)
                  return (
                    <>
                      <rect x="8" y="20" width="136" height="48" rx="12" fill={c0.fill} stroke={c0.stroke} strokeWidth="2" />
                      <text x="76" y="48" textAnchor="middle" fontSize="11.5" fontWeight="700" fill={c0.text}>
                        {n0?.label ?? ''}
                      </text>
                      <rect x="8" y="132" width="136" height="48" rx="12" fill={c1.fill} stroke={c1.stroke} strokeWidth="2" />
                      <text x="76" y="160" textAnchor="middle" fontSize="11.5" fontWeight="700" fill={c1.text}>
                        {n1?.label ?? ''}
                      </text>
                      <rect
                        x="200"
                        y="70"
                        width="134"
                        height="64"
                        rx="14"
                        fill={n2?.status === 'recommended' ? 'url(#plHeroActiveGrad)' : c2.fill}
                        stroke={n2?.status === 'recommended' ? '#1D4ED8' : c2.stroke}
                        strokeWidth="2"
                      />
                      <text
                        x="267"
                        y="98"
                        textAnchor="middle"
                        fontSize="12"
                        fontWeight="700"
                        fill={n2?.status === 'recommended' ? '#FFFFFF' : c2.text}
                      >
                        {n2?.label ?? ''}
                      </text>
                      <text
                        x="267"
                        y="116"
                        textAnchor="middle"
                        fontSize="10"
                        fill={n2?.status === 'recommended' ? '#DBEAFE' : '#64748B'}
                      >
                        {n2?.status === 'recommended' ? 'RL đề xuất tiếp theo' : n2?.slug}
                      </text>
                      <rect x="358" y="76" width="76" height="52" rx="12" fill={c3.fill} stroke={c3.stroke} strokeWidth="2" />
                      <text x="396" y="106" textAnchor="middle" fontSize="10.5" fontWeight="600" fill={c3.text}>
                        {n3?.label ?? ''}
                      </text>
                    </>
                  )
                })()}
              </svg>

              {/* Recommendation Caption */}
              <div className="rounded-xl bg-primary-container/60 border border-primary/20 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">
                    <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{activeScenario.recommendedTitle}</span>
                  </span>
                  <span className="text-[11px] font-mono text-primary">
                    {activeScenario.recommendedSlug}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  {activeScenario.reason}
                </p>
                <div className="pt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-on-surface-variant">
                  {activeScenario.plannedNext.map((slug, i) => (
                    <span key={slug} className="inline-flex items-center gap-1">
                      <span className="px-2 py-0.5 rounded-md bg-surface-bright border border-outline-variant text-on-surface font-semibold">
                        {slug}
                      </span>
                      {i < activeScenario.plannedNext.length - 1 && (
                        <ArrowRight className="w-3 h-3 text-primary" aria-hidden="true" />
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* EDITORIAL METRICS BAR (Hairline Divided, Animated Counters) */}
      <section className="border-b border-outline-variant bg-surface-bright">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-outline-variant">
            {METRIC_COUNTERS.map((m) => (
              <div key={m.label} className="py-6 sm:px-6 first:sm:pl-0 last:sm:pr-0 space-y-1">
                <div className="text-2xl sm:text-3xl font-bold font-mono text-primary">
                  <AnimatedCounter
                    value={m.value}
                    decimals={m.decimals ?? 0}
                    suffix={m.suffix ?? ''}
                  />
                </div>
                <div className="text-sm font-semibold text-on-surface">{m.label}</div>
                <div className="text-xs text-on-surface-variant">{m.detail}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FOREST OBSIDIAN STORY BAND — ScrollTrigger + Parallax Artwork + Hairline Pillars */}
      <section className="bg-obsidian text-obsidian-ink border-b border-obsidian-border py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div data-anim="reveal" className="lg:col-span-5 space-y-4">
              <p className="text-xs font-mono font-medium text-obsidian-accent">
                Kiến trúc sư phạm &amp; học tăng cường
              </p>
              <h2 className="font-headline text-3xl sm:text-4xl font-bold tracking-tight text-obsidian-ink leading-tight">
                Thiết kế cho sự hiểu sâu, không học vẹt
              </h2>
              <p className="text-sm sm:text-base text-obsidian-muted leading-relaxed">
                Mỗi quyết định gợi ý và chấm điểm đều dựa trên trạng thái tri thức 12 chiều, độ bền trí nhớ Ebbinghaus và chuẩn thực hành trên sandbox cô lập.
              </p>
              <div className="overflow-hidden rounded-xl border border-obsidian-border bg-obsidian-surface aspect-[16/9] mt-2">
                <img
                  data-anim="parallax"
                  src="/images/hero-canopy-graph.webp"
                  alt="Mô hình đồ thị tri thức bằng gốm trắng"
                  className="w-full h-[112%] -mt-[4%] object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-7" data-anim="reveal">
              <InteractiveEbbinghausCurve theme="dark" />
            </div>
          </div>

          <div
            data-anim="reveal"
            className="grid grid-cols-1 md:grid-cols-2 border-t border-l border-obsidian-border"
          >
            {CORE_PILLARS.map((pillar) => (
              <div
                key={pillar.tag}
                className="p-6 sm:p-8 border-r border-b border-obsidian-border space-y-2.5"
              >
                <div className="text-xs font-mono text-obsidian-accent">{pillar.tag}</div>
                <h3 className="text-lg font-semibold text-obsidian-ink">{pillar.title}</h3>
                <p className="text-sm text-obsidian-muted leading-relaxed">{pillar.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4-STEP SEQUENTIAL LEARNING FLOW */}
      <section className="bg-background py-16 lg:py-20 border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div
            data-anim="reveal"
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
          >
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-mono font-medium text-primary">
                Vòng lặp tuần tự INV-SEQ-01..04
              </p>
              <h2 className="font-headline text-2xl sm:text-3xl font-bold tracking-tight text-on-surface">
                4 bước chinh phục trọn vẹn mỗi khái niệm
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigatePath('/curriculum')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary-dim transition-colors self-start sm:self-auto cursor-pointer"
            >
              <span>Xem toàn bộ 5 cụm chuyên ngành</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div
            data-anim="reveal"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-l border-outline-variant bg-surface-bright"
          >
            {LEARNING_STEPS.map((item) => (
              <div
                key={item.step}
                className="p-6 border-r border-b border-outline-variant space-y-3"
              >
                <div className="text-xs font-mono font-semibold text-primary">
                  BƯỚC {item.step}
                </div>
                <h3 className="text-base font-semibold text-on-surface">{item.title}</h3>
                <p className="text-sm text-on-surface-variant leading-relaxed">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CLOSING EDITORIAL CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-16">
        <div
          data-anim="reveal"
          className="rounded-2xl bg-surface-bright border-2 border-outline-variant p-8 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6"
        >
          <div className="space-y-2 max-w-2xl">
            <h2 className="font-headline text-2xl sm:text-3xl font-bold tracking-tight text-on-surface">
              Sẵn sàng bắt đầu lộ trình cá nhân hóa của bạn?
            </h2>
            <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
              Tạo tài khoản học viên để làm bài khám phá đầu vào 2 bước và nhận lộ trình đề xuất trực tiếp từ mô hình GNN-PPO.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto shrink-0">
            <button
              type="button"
              onClick={() => onNavigatePath('/register')}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-xl pl-btn-tactile text-sm font-bold cursor-pointer"
            >
              <span>Tạo tài khoản ngay</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigatePath('/about')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl pl-btn-tactile-ghost text-sm font-semibold cursor-pointer"
            >
              <span>Xem Kiến trúc Hệ thống</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
