import {
  Activity,
  AlertCircle,
  ArrowRight,
  RotateCcw,
} from 'lucide-react'
import { useRef } from 'react'
import { InteractiveEbbinghausCurve } from '../../components/ui/InteractiveEbbinghausCurve'
import { useLandingChoreography } from '../../hooks/useMotion'

interface PublicHowItWorksPageProps {
  onNavigatePath: (path: string) => void
}

const RL_PIPELINE_STAGES = [
  {
    index: '01',
    title: 'Mã hóa Trạng thái Đồ thị (12 Chiều / Node)',
    detail:
      'Mỗi khái niệm trên DAG được biểu diễn bằng vector 12 đặc trưng: mức thông thạo lý thuyết, độ tự tin, trí nhớ Ebbinghaus R(t), trạng thái mở khóa tiên quyết, nhu cầu ôn tập, độ khó tầng, điểm Engineering Lab, đường đi mục tiêu (IS_GOAL_PATH), lõi liên ngành, chuỗi sai liên tiếp, ma sát gợi ý và cờ bài Lab.',
  },
  {
    index: '02',
    title: 'Suy luận GNN-PPO v5.0 (Zero-Torch Kernel)',
    detail:
      'Mạng 3-Layer Directed GNN có Residual Gating được xuất sang gói lõi plumora_rl không phụ thuộc PyTorch (khớp số học <= 1e-5), cho phép suy luận nhanh trên đồ thị kích thước bất kỳ và phóng chiếu 3 chặng học tập liên tiếp.',
  },
  {
    index: '03',
    title: 'Soft Priority Policy Guardrail & Luật Tuần tự (INV-SEQ-02)',
    detail:
      'Lớp Guardrail chặn mọi hành động vi phạm tiên quyết DAG, khóa cứng Engineering Lab khi depth < 0.75, ép ôn tập khi quên sâu (R < 0.45) và nhường vùng ôn chủ động (0.45..0.85) cho GNN-PPO tự tối ưu kèm giải thích sư phạm.',
  },
  {
    index: '04',
    title: 'Cập nhật Mastery & Ebbinghaus R(t)',
    detail:
      'Mọi lượt nộp bài 5 tầng và Code Sandbox cập nhật điểm thông thạo và kéo dài hằng số ổn định trí nhớ S. Theo thời gian dt, công thức R(t) = e^(-dt / S) giúp phát hiện sớm kiến thức có nguy cơ quên.',
  },
] as const

const ONLINE_RL_GUARDS = [
  {
    title: 'TD Critic Advantage',
    description:
      'Ước lượng lợi thế hành động từ tập tương tác thực tế tích lũy trong micro-batch thay vì cập nhật mù quáng theo từng mẫu đơn lẻ.',
  },
  {
    title: 'Trust-Region KL Guard',
    description:
      'Giới hạn độ lệch phân phối KL-divergence giữa chính sách mới và chính sách đang chạy để ngăn sụp đổ chính sách (policy collapse).',
  },
  {
    title: 'Safety Evaluation Gate',
    description:
      'Mọi checkpoint ứng viên bắt buộc vượt qua bộ đánh giá định lượng trên simulator 60 bước chuẩn trước khi được phép kích hoạt.',
  },
  {
    title: '1-Click Rollback',
    description:
      'Lưu trữ bền vững mọi phiên bản ứng viên (plumora_rl_candidates) giúp Quản trị viên quay lui về checkpoint ổn định chỉ với 1 thao tác.',
  },
] as const

export function PublicHowItWorksPage({ onNavigatePath }: PublicHowItWorksPageProps) {
  const pageRef = useRef<HTMLDivElement | null>(null)
  useLandingChoreography(pageRef)

  return (
    <div
      ref={pageRef}
      data-testid="pub02-how-it-works-page"
      className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 space-y-16"
    >
      {/* Editorial Header */}
      <header className="max-w-3xl space-y-4">
        <p data-anim="hero-stagger" className="text-xs font-mono font-medium text-primary">
          Học tăng cường &amp; ràng buộc sư phạm
        </p>
        <h1
          data-anim="hero-stagger"
          className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-on-surface leading-[1.12]"
        >
          Định tuyến lộ trình học tập minh bạch bằng GNN-PPO
        </h1>
        <p
          data-anim="hero-stagger"
          className="text-base text-on-surface-variant leading-relaxed"
        >
          Thay vì áp đặt một danh sách bài học cố định cho mọi người, Plumora mô hình hóa quá trình học tập như một bài toán ra quyết định tuần tự trên Đồ thị tri thức (DAG) có ràng buộc sư phạm nghiêm ngặt.
        </p>
      </header>

      {/* Closed-loop 4-Stage Pipeline */}
      <section className="space-y-6">
        <div data-anim="reveal" className="space-y-1">
          <h2 className="font-editorial text-2xl font-semibold text-on-surface">
            Vòng lặp Thích ứng Khép kín 4 Giai đoạn
          </h2>
          <p className="text-sm text-on-surface-variant">
            Từ trạng thái năng lực hiện tại đến đề xuất bài học cụ thể kèm giải thích.
          </p>
        </div>

        <div
          data-anim="reveal"
          className="grid grid-cols-1 md:grid-cols-2 border-t border-l border-outline-variant bg-surface-bright"
        >
          {RL_PIPELINE_STAGES.map((stage) => (
            <div
              key={stage.index}
              className="p-6 sm:p-7 border-r border-b border-outline-variant space-y-2.5"
            >
              <div className="text-xs font-mono font-semibold text-primary">
                STAGE {stage.index}
              </div>
              <h3 className="text-base sm:text-lg font-semibold text-on-surface">
                {stage.title}
              </h3>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                {stage.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Forest Obsidian Experimental Setup & Scientific Honesty */}
      <section className="rounded-xl bg-obsidian text-obsidian-ink border border-obsidian-border p-6 sm:p-8 space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div data-anim="reveal" className="lg:col-span-6 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-obsidian-accent">
              <Activity className="w-4 h-4" aria-hidden="true" />
              <span>Thiết kế thực nghiệm &amp; đối chứng mô hình</span>
            </div>
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-obsidian-ink leading-tight">
              Huấn luyện Công bằng &amp; Khả năng Tổng quát hóa Zero-shot
            </h2>
            <p className="text-xs font-mono text-obsidian-muted">
              120,000 steps / seed · Critic R² = 0.9572 · Zero-Leakage
            </p>
          </div>

          <div className="lg:col-span-6">
            <InteractiveEbbinghausCurve theme="dark" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 border-t border-l border-obsidian-border">
          <div className="p-5 border-r border-b border-obsidian-border space-y-1.5">
            <div className="text-xs font-mono font-semibold text-obsidian-accent">
              MÔI TRƯỜNG MÔ PHỎNG
            </div>
            <div className="text-sm font-semibold text-obsidian-ink">
              Student Simulator 60 bước
            </div>
            <p className="text-xs text-obsidian-muted leading-relaxed">
              Mô phỏng 15 ngày học tập trung (dt = 0.25 ngày/bước, S0 = 3.0 ngày) với 30% tập khởi tạo từ trạng thái Placement / Shared-node.
            </p>
          </div>
          <div className="p-5 border-r border-b border-obsidian-border space-y-1.5">
            <div className="text-xs font-mono font-semibold text-obsidian-accent">
              ĐỐI CHỨNG ĐA CẤP
            </div>
            <div className="text-sm font-semibold text-obsidian-ink">
              So sánh 4 Nhóm Chính sách
            </div>
            <p className="text-xs text-obsidian-muted leading-relaxed">
              Đánh giá GNN-PPO trên 3 hạt giống ngẫu nhiên (101, 202, 303) đối chứng cùng Heuristic DAG, Random hợp lệ và các biến thể Ablation.
            </p>
          </div>
          <div className="p-5 border-r border-b border-obsidian-border space-y-1.5">
            <div className="text-xs font-mono font-semibold text-obsidian-accent">
              ZERO-SHOT TRANSFER
            </div>
            <div className="text-sm font-semibold text-obsidian-ink">
              heldout_data_eng_graph (10 node)
            </div>
            <p className="text-xs text-obsidian-muted leading-relaxed">
              Nhờ kiến trúc GNN bất biến kích thước đồ thị, mô hình suy luận trực tiếp trên đồ thị Data Engineering chưa từng xuất hiện lúc huấn luyện.
            </p>
          </div>
        </div>

        {/* Scientific Disclaimer per rl-evidence.md */}
        <div className="rounded-lg bg-obsidian-surface border border-obsidian-border border-l-[3px] border-l-tertiary-fixed p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-tertiary-fixed shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs sm:text-sm text-obsidian-ink/90 leading-relaxed">
            <strong className="font-semibold text-obsidian-ink">Lưu ý minh bạch khoa học:</strong> Toàn bộ kết quả huấn luyện và đối chứng GNN-PPO được đo đạc trên môi trường mô phỏng người học (Student Simulator) có kiểm soát. Kết quả mô phỏng chứng minh tính nhất quán và an toàn của thuật toán, không thay thế bằng chứng thực nghiệm dài hạn trên quần thể người học thật.
          </div>
        </div>
      </section>

      {/* Safe Micro-batch Online RL */}
      <section data-anim="reveal" className="space-y-6">
        <div className="flex items-center gap-2.5">
          <RotateCcw className="w-5 h-5 text-primary" aria-hidden="true" />
          <h2 className="font-editorial text-2xl font-semibold text-on-surface">
            An toàn Vận hành với Safe Micro-batch Online RL
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-l border-outline-variant bg-surface-bright">
          {ONLINE_RL_GUARDS.map((guard) => (
            <div
              key={guard.title}
              className="p-5 border-r border-b border-outline-variant space-y-2"
            >
              <h3 className="text-sm font-semibold font-mono text-primary">{guard.title}</h3>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                {guard.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom CTA */}
      <section
        data-anim="reveal"
        className="rounded-xl bg-surface-bright border border-outline-variant p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <h2 className="font-editorial text-2xl font-semibold text-on-surface">
            Trải nghiệm trực tiếp vòng lặp GNN-PPO
          </h2>
          <p className="text-sm text-on-surface-variant">
            Xem danh sách 33 khái niệm trên 5 cụm SE hoặc tạo tài khoản để bắt đầu đánh giá đầu vào.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigatePath('/curriculum')}
            className="px-5 py-2.5 min-h-[44px] rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-sm font-semibold hover:bg-surface-container transition-colors cursor-pointer"
          >
            Xem Lộ trình &amp; Lĩnh vực
          </button>
          <button
            type="button"
            onClick={() => onNavigatePath('/register')}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-primary hover:bg-primary-dim text-on-primary text-sm font-semibold transition-colors cursor-pointer"
          >
            <span>Thử kiểm tra đầu vào</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  )
}
