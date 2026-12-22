import { AlertTriangle, CheckCircle2, Layers, MessageSquare, Play, Terminal } from 'lucide-react'
import { useState } from 'react'

type StageTab = 'diagram' | 'depth' | 'lab'
type LabMode = 'code_fix' | 'pr_review' | 'incident_triage'

const DIAGRAM_STEPS = [
  {
    step: 'Bước 1',
    title: 'Phân giải DNS & Bắt tay TLS',
    metric: 'RTT 24ms · TLS 1.3',
    normalNote:
      'Trình duyệt phân giải IP qua DNS Cache rồi thiết lập phiên mã hóa TLS 1.3 một lần và giữ kết nối mở (Keep-Alive).',
    faultNote:
      'Nếu mở kết nối TCP/TLS mới cho mỗi lời gọi API, độ trễ bắt tay lặp lại khiến p95 tăng thêm hàng trăm mili-giây.',
  },
  {
    step: 'Bước 2',
    title: 'Định tuyến qua Pool Dịch vụ',
    metric: 'Pool 14/50 · Cache Hit 92%',
    normalNote:
      'Cổng định tuyến xác thực hợp lệ rồi tái sử dụng kết nối sẵn trong Connection Pool để xử lý nghiệp vụ.',
    faultNote:
      'Khi thiếu kiểm soát thời gian chờ, các yêu cầu kẹt làm cạn sạch 50/50 kết nối trong Pool.',
  },
  {
    step: 'Bước 3',
    title: 'Ghi Giao dịch ACID An toàn',
    metric: 'Lock Wait 2ms · Index Hit',
    normalNote:
      'Truy vấn đi đúng chỉ mục B-Tree Index và khóa dòng gọn nhẹ trong giao dịch trước khi phản hồi 200 OK.',
    faultNote:
      'Thiếu Index buộc CSDL quét toàn bảng và khóa diện rộng, khiến hàng đợi tăng theo cấp số nhân.',
  },
] as const

const DEPTH_LEVELS = [
  {
    tier: 'T1',
    name: 'Nhận diện bản chất',
    question: 'Vì sao giao dịch ACID không thể thay thế bằng kiểm tra điều kiện ở tầng ứng dụng?',
    tutor: 'Tầng 1 đạt 100%: Bạn đã phân biệt rõ vùng kiểm soát của ứng dụng và tính nguyên tử tại CSDL.',
  },
  {
    tier: 'T2',
    name: 'Cơ chế vận hành',
    question: 'Khóa dòng (Row Lock) và mức cô lập Read Committed phối hợp với nhau như thế nào?',
    tutor: 'Tầng 2 đạt 92%: Lập luận chính xác cơ chế chờ khóa khi hai giao dịch cập nhật cùng bản ghi.',
  },
  {
    tier: 'T3',
    name: 'Đọc dấu hiệu lỗi',
    question: 'Khi thấy log Deadlock detected giữa hai câu UPDATE đảo thứ tự khóa, nguyên nhân gốc là gì?',
    tutor: 'Tầng 3 đạt 86%: Bạn đã nhận ra thứ tự khóa không đồng nhất gây vòng chờ khóa chéo.',
  },
  {
    tier: 'T4',
    name: 'Đánh đổi thiết kế',
    question: 'Khi nào nên chọn Optimistic Locking (version column) thay cho Pessimistic SELECT FOR UPDATE?',
    tutor: 'Tầng 4 đạt 80%: Rõ đánh đổi giữa tỷ lệ xung đột ghi thấp và chi phí giữ khóa lâu.',
  },
  {
    tier: 'T5',
    name: 'Tình huống thực tế',
    question: 'Hệ thống flash-sale nhận 2.000 request/giây vào 10 ghế cuối: hãy thiết kế luồng xử lý không bán lố.',
    tutor: 'Phản hồi từ Gia sư gợi mở (Lượt 2/3): Bạn đã khóa đúng dòng ghế; hãy bổ sung điều kiện >= 1 ngay trong câu UPDATE và hoàn tiền nếu 0 dòng bị ảnh hưởng.',
  },
] as const

const LAB_SNIPPETS: Record<
  LabMode,
  { label: string; countBadge: string; file: string; summary: string; code: string; checks: readonly string[] }
> = {
  code_fix: {
    label: 'Code Fix',
    countBadge: '15 bài',
    file: 'booking_tx.sql',
    summary: 'Sửa lỗi race-condition trừ tồn kho đồng thời bằng khóa dòng có điều kiện biên.',
    code: `BEGIN;
SELECT seats_left FROM events WHERE id = :id FOR UPDATE;
UPDATE events
SET seats_left = seats_left - 1
WHERE id = :id AND seats_left > 0;
COMMIT;`,
    checks: ['Kiểm thử 1: Đặt hợp lệ -> seats_left giảm 1', 'Kiểm thử 2: 20 luồng tranh 1 ghế -> chỉ 1 thành công'],
  },
  pr_review: {
    label: 'PR Review',
    countBadge: '10 bài',
    file: 'rate_limit_middleware.py',
    summary: 'Rà soát Pull Request phát hiện lỗi tin cậy giả mạo header X-Forwarded-For từ client.',
    code: `- client_ip = request.headers.get("X-Forwarded-For", request.client.host)
+ # Chỉ tin proxy nội bộ đã xác minh; không lấy thô header client tự gửi
+ client_ip = resolve_trusted_peer_ip(request)`,
    checks: ['Bắt lỗi 1: Chặn giả mạo IP vượt Rate Limit', 'Bắt lỗi 2: Khớp cấu hình proxy nội bộ tin cậy'],
  },
  incident_triage: {
    label: 'Incident Triage',
    countBadge: '8 bài',
    file: 'k8s_checkout_incident.log',
    summary: 'Đọc biểu đồ log & Readiness Probe để tìm gốc sự cố 502 Bad Gateway sau khi deploy.',
    code: `[POD checkout-7f9b] readinessProbe failed: HTTP 500 on /health/ready
[TRACE] Redis connection refused -> Upstream vẫn nhận traffic do Probe sai cấu hình
-> Khắc phục: Tách /health/live khỏi phụ thuộc Redis & kiểm chứng /health/ready`,
    checks: ['Xác định đúng nguyên nhân gây 502 lúc rolling update', 'Đề xuất tách Liveness và Readiness Probe chuẩn xác'],
  },
}

export function PublicProductStage() {
  const [activeTab, setActiveTab] = useState<StageTab>('diagram')
  const [faultMode, setFaultMode] = useState(false)
  const [stepIdx, setStepIdx] = useState(0)
  const [depthIdx, setDepthIdx] = useState(4)
  const [labMode, setLabMode] = useState<LabMode>('code_fix')

  const currentStep = DIAGRAM_STEPS[stepIdx] ?? DIAGRAM_STEPS[0]
  const currentDepth = DEPTH_LEVELS[depthIdx] ?? DEPTH_LEVELS[4]
  const activeLab = LAB_SNIPPETS[labMode]

  return (
    <div
      data-testid="pub-product-stage"
      className="rounded-2xl border border-outline-variant bg-surface-bright shadow-xs overflow-hidden"
    >
      {/* Clean Flat Workspace Chrome */}
      <div className="px-4 sm:px-6 py-3.5 bg-pub-paper border-b border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs font-mono font-medium text-pub-genever">
          Không gian học tập Plumora
        </div>

        <div
          role="tablist"
          aria-label="Xem trước tính năng Plumora"
          className="grid grid-cols-3 sm:flex items-center gap-1 rounded-lg bg-pub-stone border border-outline-variant p-1 w-full sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'diagram'}
            data-testid="pub-stage-tab-diagram"
            onClick={() => setActiveTab('diagram')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'diagram'
                ? 'bg-pub-zucchini text-pub-paper font-semibold'
                : 'text-pub-ink-muted hover:text-pub-woods'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Sơ đồ<span className="hidden sm:inline"> Kiến trúc</span></span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'depth'}
            data-testid="pub-stage-tab-depth"
            onClick={() => setActiveTab('depth')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'depth'
                ? 'bg-pub-zucchini text-pub-paper font-semibold'
                : 'text-pub-ink-muted hover:text-pub-woods'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span><span className="hidden sm:inline">Đào sâu </span>5 tầng</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'lab'}
            data-testid="pub-stage-tab-lab"
            onClick={() => setActiveTab('lab')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'lab'
                ? 'bg-pub-woods text-pub-paper font-semibold'
                : 'text-pub-ink-muted hover:text-pub-woods'
            }`}
          >
            <Terminal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span><span className="hidden sm:inline">Engineering </span>Lab</span>
          </button>
        </div>
      </div>

      {/* Stage 1: Animated Botanical SVG Architecture Theatre */}
      {activeTab === 'diagram' && (
        <div className="min-h-[380px] lg:min-h-[396px] p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {DIAGRAM_STEPS.map((s, idx) => (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => setStepIdx(idx)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      stepIdx === idx
                        ? 'bg-pub-zucchini text-pub-paper border-pub-zucchini font-semibold'
                        : 'bg-pub-paper text-pub-ink-muted border-outline-variant hover:text-on-surface'
                    }`}
                  >
                    {s.step}
                  </button>
                ))}
              </div>

              <button
                type="button"
                data-testid="pub-stage-fault-toggle"
                onClick={() => setFaultMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  faultMode
                    ? 'bg-error-container border-error/40 text-error'
                    : 'bg-pub-eggs border-pub-watercolour text-pub-woods hover:bg-pub-cricket/45'
                }`}
              >
                {faultMode ? (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Đang mô phỏng sự cố</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Mô phỏng sự cố</span>
                  </>
                )}
              </button>
            </div>

            <div className="rounded-xl border border-outline-variant bg-pub-stone/50 p-4 sm:p-5">
              <svg
                viewBox="0 0 640 184"
                className="w-full h-auto block"
                role="img"
                aria-label="Sơ đồ chuyển động luồng yêu cầu từ trình duyệt tới cơ sở dữ liệu"
              >
                <path
                  d="M 134 92 L 194 48"
                  fill="none"
                  stroke={stepIdx === 0 ? 'var(--color-pub-genever)' : 'var(--color-pub-cricket)'}
                  strokeWidth={stepIdx === 0 ? '2.6' : '1.6'}
                  className={stepIdx === 0 ? 'pl-water-flow' : undefined}
                />
                <path
                  d="M 134 92 L 194 136"
                  fill="none"
                  stroke={stepIdx <= 1 ? 'var(--color-pub-zucchini)' : 'var(--color-pub-cricket)'}
                  strokeWidth={stepIdx === 1 ? '2.8' : '1.8'}
                  className={stepIdx <= 1 ? 'pl-water-flow' : undefined}
                />
                <path
                  d="M 336 136 L 392 92"
                  fill="none"
                  stroke={
                    faultMode
                      ? 'var(--color-error)'
                      : stepIdx === 1
                        ? 'var(--color-pub-zucchini)'
                        : 'var(--color-pub-cricket)'
                  }
                  strokeWidth="2.4"
                  className="pl-water-flow"
                />
                <path
                  d="M 508 92 L 542 92"
                  fill="none"
                  stroke={
                    faultMode
                      ? 'var(--color-error)'
                      : stepIdx === 2
                        ? 'var(--color-pub-zucchini)'
                        : 'var(--color-pub-cricket)'
                  }
                  strokeWidth="2.6"
                  className="pl-water-flow"
                />

                <rect x="16" y="64" width="118" height="56" rx="10" fill="var(--color-pub-eggs)" stroke="var(--color-pub-genever)" strokeWidth="1.5" />
                <text x="75" y="88" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--color-pub-woods)">Trình duyệt</text>
                <text x="75" y="106" textAnchor="middle" fontSize="10" fill="var(--color-pub-genever)">Client TLS 1.3</text>

                <rect
                  x="194"
                  y="20"
                  width="142"
                  height="52"
                  rx="10"
                  fill={stepIdx === 0 ? 'var(--color-pub-eggs)' : 'var(--color-surface-bright)'}
                  stroke={stepIdx === 0 ? 'var(--color-pub-zucchini)' : 'var(--color-pub-cricket)'}
                  strokeWidth="1.5"
                />
                <text x="265" y="42" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--color-pub-woods)">DNS Resolver</text>
                <text x="265" y="59" textAnchor="middle" fontSize="10" fill="var(--color-pub-genever)">Phân giải IP</text>

                <rect
                  x="194"
                  y="110"
                  width="142"
                  height="52"
                  rx="10"
                  fill={stepIdx === 1 ? 'var(--color-pub-eggs)' : 'var(--color-surface-bright)'}
                  stroke={stepIdx === 1 ? 'var(--color-pub-zucchini)' : 'var(--color-pub-cricket)'}
                  strokeWidth="1.5"
                />
                <text x="265" y="132" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--color-pub-woods)">Cổng định tuyến</text>
                <text x="265" y="149" textAnchor="middle" fontSize="10" fill="var(--color-pub-genever)">Keep-Alive &amp; Pool</text>

                <rect
                  x="392"
                  y="64"
                  width="116"
                  height="56"
                  rx="10"
                  fill={faultMode ? 'var(--color-error-container)' : 'var(--color-surface-bright)'}
                  stroke={faultMode ? 'var(--color-error)' : 'var(--color-pub-genever)'}
                  strokeWidth="1.5"
                />
                <text x="450" y="88" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--color-pub-woods)">Dịch vụ Web</text>
                <text x="450" y="106" textAnchor="middle" fontSize="10" fill={faultMode ? 'var(--color-error)' : 'var(--color-pub-genever)'}>
                  {faultMode ? 'Cạn Pool 50/50' : 'Xử lý Nghiệp vụ'}
                </text>

                <rect
                  x="542"
                  y="64"
                  width="84"
                  height="56"
                  rx="10"
                  fill={
                    faultMode
                      ? 'var(--color-error-container)'
                      : stepIdx === 2
                        ? 'var(--color-pub-eggs)'
                        : 'var(--color-surface-bright)'
                  }
                  stroke={
                    faultMode
                      ? 'var(--color-error)'
                      : stepIdx === 2
                        ? 'var(--color-pub-zucchini)'
                        : 'var(--color-pub-cricket)'
                  }
                  strokeWidth="1.5"
                />
                <text x="584" y="88" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--color-pub-woods)">CSDL</text>
                <text x="584" y="106" textAnchor="middle" fontSize="10" fill={faultMode ? 'var(--color-error)' : 'var(--color-pub-genever)'}>
                  {faultMode ? 'Khoá hàng' : 'ACID Ghi'}
                </text>
              </svg>
            </div>
          </div>

          {/* Right Live Inspector Panel */}
          <div
            key={`${stepIdx}-${faultMode}`}
            className="lg:col-span-4 min-h-[252px] flex flex-col justify-between pl-step-enter rounded-xl border border-outline-variant bg-pub-stone/60 p-5 gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="font-semibold text-pub-zucchini">{currentStep.step}</span>
                <span className="text-pub-genever tabular-nums">{currentStep.metric}</span>
              </div>
              <h3 className="text-base font-semibold text-on-surface">{currentStep.title}</h3>
              <p className="text-sm text-pub-ink-muted leading-relaxed">
                {faultMode ? currentStep.faultNote : currentStep.normalNote}
              </p>
            </div>
            <div
              className={`rounded-lg border px-3 py-2.5 text-xs font-medium ${
                faultMode
                  ? 'bg-error-container border-error/30 text-on-error-container'
                  : 'bg-pub-eggs border-pub-watercolour text-pub-woods'
              }`}
            >
              {faultMode
                ? 'Nhận diện sớm điểm nghẽn trước khi bước vào phòng Lab.'
                : '33/33 chủ đề đều có Sơ đồ Luồng Kiến trúc riêng & bài kiểm tra nhanh 80%.'}
            </div>
          </div>
        </div>
      )}

      {/* Stage 2: Interactive 5-Depth Probing & Socratic Tutor */}
      {activeTab === 'depth' && (
        <div className="min-h-[380px] lg:min-h-[396px] p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 divide-y divide-outline-variant border border-outline-variant rounded-xl overflow-hidden bg-pub-paper">
            {DEPTH_LEVELS.map((lvl, idx) => (
              <button
                key={lvl.tier}
                type="button"
                onClick={() => setDepthIdx(idx)}
                className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  depthIdx === idx
                    ? 'bg-pub-stone text-on-surface font-semibold border-l-2 border-l-pub-zucchini'
                    : 'text-pub-ink-muted hover:text-on-surface hover:bg-pub-stone/60'
                }`}
              >
                <span className="text-xs sm:text-sm">
                  <strong className="font-mono text-pub-zucchini mr-2">{lvl.tier}</strong>
                  {lvl.name}
                </span>
                <CheckCircle2 className="w-4 h-4 text-pub-genever shrink-0" aria-hidden="true" />
              </button>
            ))}
          </div>

          <div
            key={currentDepth.tier}
            className="lg:col-span-7 min-h-[276px] flex flex-col justify-between pl-step-enter rounded-xl border border-outline-variant bg-pub-stone/60 p-5 sm:p-6 gap-4"
          >
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="font-semibold text-pub-zucchini">
                {currentDepth.tier} · {currentDepth.name}
              </span>
              <span className="text-pub-genever font-semibold">Mở Lab ở Tầng 5 (&ge; 75%)</span>
            </div>

            <div className="rounded-xl bg-surface-bright border border-outline-variant p-4 space-y-1.5">
              <div className="text-xs font-semibold text-pub-genever">Câu hỏi kiểm chứng</div>
              <p className="text-sm font-medium text-on-surface leading-relaxed">
                {currentDepth.question}
              </p>
            </div>

            <div className="rounded-xl bg-pub-eggs border border-pub-watercolour p-4 text-pub-woods space-y-1.5">
              <div className="text-xs font-semibold text-pub-zucchini">Phản hồi từ Gia sư gợi mở</div>
              <p className="text-xs sm:text-sm leading-relaxed">{currentDepth.tutor}</p>
            </div>
          </div>
        </div>
      )}

      {/* Stage 3: Nightly Woods Engineering Lab IDE */}
      {activeTab === 'lab' && (
        <div className="min-h-[380px] lg:min-h-[396px] flex flex-col justify-between bg-pub-woods text-pub-paper p-5 sm:p-8 gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-h-[42px]">
              <div className="text-sm font-semibold font-mono text-pub-cricket">{activeLab.file}</div>
              <div className="text-xs text-pub-watercolour">{activeLab.summary}</div>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-pub-zucchini/80 border border-pub-genever/70 p-1">
              {(['code_fix', 'pr_review', 'incident_triage'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setLabMode(mode)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    labMode === mode
                      ? 'bg-pub-cricket text-pub-woods font-semibold'
                      : 'text-pub-paper hover:bg-pub-woods/40'
                  }`}
                >
                  {LAB_SNIPPETS[mode].label} ({LAB_SNIPPETS[mode].countBadge})
                </button>
              ))}
            </div>
          </div>

          <pre
            key={labMode}
            className="min-h-[156px] rounded-xl bg-pub-zucchini/55 border border-pub-genever/65 p-4 sm:p-5 text-xs sm:text-[13px] font-mono leading-relaxed text-pub-eggs overflow-x-auto flex items-center"
          >
            {activeLab.code}
          </pre>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
            {activeLab.checks.map((chk) => (
              <div
                key={chk}
                className="rounded-lg bg-pub-zucchini/65 border border-pub-genever/65 px-3.5 py-2.5 flex items-center gap-2 text-pub-cricket"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{chk}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
