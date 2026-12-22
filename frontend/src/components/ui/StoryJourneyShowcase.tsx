import { CheckCircle2, Code2, Compass, Layers, MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { JOURNEY_CHAPTERS } from '../../data/publicStoryData'

const LAB_PREVIEW_MODES = [
  {
    id: 'code_fix',
    label: '15 Code Fix',
    file: 'tx_booking.sql',
    snippet: `BEGIN;
SELECT seats_left FROM events
WHERE id = :id FOR UPDATE;
UPDATE events SET seats_left = seats_left - 1;
COMMIT;`,
    badge: '4/4 kiểm thử đạt',
  },
  {
    id: 'pr_review',
    label: '10 PR Review',
    file: 'session_middleware.py',
    snippet: `- token = request.cookies.get("session")
+ if not hmac.compare_digest(sig, expected_sig):
+     raise HTTPException(status_code=401)`,
    badge: 'Phát hiện 2/2 bẫy PR',
  },
  {
    id: 'incident_triage',
    label: '8 Incident Triage',
    file: 'ingress_metrics.log',
    snippet: `p99_latency=2140ms upstream_connect_timeout=true
pool_exhausted=64/64 -> Cô lập nhánh query thiếu Index`,
    badge: 'Khoanh vùng đúng gốc lỗi',
  },
] as const

export function StoryJourneyShowcase() {
  const [showFaultTip, setShowFaultTip] = useState(false)
  const [activeLabIdx, setActiveLabIdx] = useState(0)
  const ch1 = JOURNEY_CHAPTERS[0]
  const ch2 = JOURNEY_CHAPTERS[1]
  const ch3 = JOURNEY_CHAPTERS[2]
  const ch4 = JOURNEY_CHAPTERS[3]
  const activeLab = LAB_PREVIEW_MODES[activeLabIdx] ?? LAB_PREVIEW_MODES[0]

  return (
    <div className="space-y-6">
      {/* Top 3-Column Sequential Gates */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Step 01: Placement with 50% Cap */}
        <article className="rounded-2xl border border-outline-variant bg-pub-stone/65 p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-pub-genever font-semibold">
              <span>{ch1.step}</span>
              <Compass className="w-4 h-4 text-pub-irish" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h3 className="text-lg font-semibold text-on-surface leading-snug">{ch1.title}</h3>
            <p className="text-xs sm:text-sm text-pub-ink-muted leading-relaxed">
              {ch1.description}
            </p>
          </div>

          <div className="rounded-xl bg-surface-bright border border-outline-variant p-4 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-on-surface">
              <span>Kết quả định vị 5 mảng</span>
              <span className="font-mono text-pub-genever">Trần 50%</span>
            </div>
            {[
              { label: 'Mạng & HTTP', pct: 50, cls: 'bg-pub-zucchini' },
              { label: 'CSDL Quan hệ', pct: 46, cls: 'bg-pub-genever' },
              { label: 'Bảo mật Dịch vụ', pct: 24, cls: 'bg-pub-watercolour' },
            ].map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between text-[11px] text-pub-ink-muted">
                  <span>{row.label}</span>
                  <span className="font-mono font-semibold tabular-nums">{row.pct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-pub-stone">
                  <div className={`h-1.5 rounded-full ${row.cls}`} style={{ width: `${row.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </article>

        {/* Step 02: Playbook + SVG Diagram + Quick Check 80% */}
        <article className="rounded-2xl border border-outline-variant bg-pub-stone/65 p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-pub-genever font-semibold">
              <span>{ch2.step}</span>
              <Layers className="w-4 h-4 text-pub-irish" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h3 className="text-lg font-semibold text-on-surface leading-snug">{ch2.title}</h3>
            <p className="text-xs sm:text-sm text-pub-ink-muted leading-relaxed">
              {ch2.description}
            </p>
          </div>

          <div className="rounded-xl border border-outline-variant bg-surface-bright p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${
                  showFaultTip
                    ? 'bg-error-container border-error/30 text-error'
                    : 'bg-pub-eggs border-pub-watercolour text-pub-woods'
                }`}
              >
                {showFaultTip ? 'Chế độ Sự cố' : 'Luồng chuẩn'}
              </span>
              <button
                type="button"
                onClick={() => setShowFaultTip((v) => !v)}
                className="px-2.5 py-1 rounded-md bg-pub-stone border border-outline-variant text-on-surface text-[11px] font-medium hover:bg-pub-eggs transition-colors cursor-pointer"
              >
                {showFaultTip ? 'Khôi phục' : 'Bật sự cố'}
              </button>
            </div>
            <p className="min-h-[72px] text-xs leading-relaxed text-pub-ink-muted bg-pub-stone/60 border border-outline-variant rounded-lg p-2.5">
              {showFaultTip
                ? 'Khi truy vấn thiếu chỉ mục, bảng bị khóa ghi làm hàng chờ tăng vọt theo cấp số nhân.'
                : 'Client gửi yêu cầu -> Máy chủ xác thực -> Giao dịch CSDL ghi an toàn kèm kiểm tra nhanh >= 80%.'}
            </p>
          </div>
        </article>

        {/* Step 03: 5-Depth Socratic Dialogue */}
        <article className="rounded-2xl border border-outline-variant bg-pub-stone/65 p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-pub-genever font-semibold">
              <span>{ch3.step}</span>
              <MessageCircle className="w-4 h-4 text-pub-irish" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h3 className="text-lg font-semibold text-on-surface leading-snug">{ch3.title}</h3>
            <p className="text-xs sm:text-sm text-pub-ink-muted leading-relaxed">
              {ch3.description}
            </p>
          </div>

          <div className="rounded-xl bg-surface-bright border border-outline-variant p-4 space-y-2.5 text-xs">
            <div className="rounded-lg bg-pub-stone/60 border border-outline-variant p-2.5 text-on-surface">
              <span className="font-semibold block text-[11px] text-pub-genever mb-0.5">
                Đào sâu Tầng 5 · Lượt 2/3
              </span>
              Vì sao cần khóa hàng dữ liệu trước khi trừ số lượng tồn kho?
            </div>
            <div className="rounded-lg bg-pub-eggs border border-pub-watercolour p-2.5 text-pub-woods">
              <span className="font-semibold block text-[11px] text-pub-zucchini mb-0.5">
                Gia sư gợi mở
              </span>
              Nếu hai yêu cầu đọc cùng số dư tại một thời điểm, điều gì xảy ra khi cả hai cùng ghi đè?
            </div>
          </div>
        </article>
      </div>

      {/* Step 04: Nightly Woods Engineering Lab */}
      <article className="rounded-2xl bg-pub-woods text-pub-paper border border-pub-genever/70 grid grid-cols-1 lg:grid-cols-12 items-center overflow-hidden">
        <div className="lg:col-span-6 p-6 sm:p-9 space-y-4">
          <div className="text-xs font-mono font-semibold text-pub-cricket flex items-center gap-2">
            <Code2 className="w-4 h-4" aria-hidden="true" />
            <span>{ch4.step} · {ch4.subtitle}</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-semibold leading-tight">
            {ch4.title}
          </h3>
          <p className="text-sm text-pub-eggs/85 leading-relaxed max-w-xl">
            {ch4.description}
          </p>
          <div className="flex items-center gap-2 text-xs text-pub-cricket font-medium pt-1">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{ch4.takeaway}</span>
          </div>
        </div>

        <div className="lg:col-span-6 p-6 sm:p-8 bg-pub-zucchini/45 border-t lg:border-t-0 lg:border-l border-pub-genever/60 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono text-pub-cricket">{activeLab.file}</span>
            <div className="flex items-center gap-1 rounded-lg bg-pub-woods border border-pub-genever/70 p-0.5">
              {LAB_PREVIEW_MODES.map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActiveLabIdx(idx)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    activeLabIdx === idx
                      ? 'bg-pub-cricket text-pub-woods font-semibold'
                      : 'text-pub-watercolour hover:text-pub-paper'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <pre className="min-h-[128px] rounded-xl bg-pub-woods border border-pub-genever/65 p-4 leading-relaxed text-pub-eggs overflow-x-auto text-xs font-mono flex items-center">
            {activeLab.snippet}
          </pre>

          <div className="flex items-center justify-between text-xs font-mono text-pub-cricket">
            <span>{activeLab.badge}</span>
            <span className="text-pub-watercolour">Chạy tách biệt khỏi điểm nộp bài</span>
          </div>
        </div>
      </article>
    </div>
  )
}
