import { ArrowUpRight, CheckCircle2, Code2, Compass, MessageCircle, Sprout } from 'lucide-react'
import { useState } from 'react'
import { JOURNEY_CHAPTERS } from '../../data/publicStoryData'

/**
 * 4-Step Editorial Bento Process Grid (public.jpg DNA):
 * 3 airy borderless top bento cards + 1 wide Deep Emerald-Pine bottom Practice Bento.
 */
export function StoryJourneyShowcase() {
  const [showFaultTip, setShowFaultTip] = useState(false)
  const ch1 = JOURNEY_CHAPTERS[0]
  const ch2 = JOURNEY_CHAPTERS[1]
  const ch3 = JOURNEY_CHAPTERS[2]
  const ch4 = JOURNEY_CHAPTERS[3]

  return (
    <div className="space-y-5">
      {/* Top 3-Column Airy Bento Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Step 01: Discovery Portrait Bento */}
        <article className="pl-surface-card p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-mono text-secondary font-semibold">
              <span>{ch1.step}</span>
              <Compass className="w-4 h-4 text-secondary" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h3 className="text-lg font-semibold text-on-surface leading-snug">{ch1.title}</h3>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              {ch1.description}
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl bg-surface-container-low border border-outline-variant p-4 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-secondary">
              <span>Khảo sát 5 mảng kỹ năng</span>
              <span className="font-mono">3 phút</span>
            </div>
            {[
              { label: 'Nền tảng Mạng & Web', pct: 85, cls: 'bg-primary' },
              { label: 'Cơ sở dữ liệu & SQL', pct: 68, cls: 'bg-secondary' },
              { label: 'Kiến trúc Dịch vụ', pct: 32, cls: 'bg-secondary/70' },
            ].map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between text-[11px] text-on-surface-variant">
                  <span>{row.label}</span>
                  <span className="font-mono font-semibold">{row.pct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-white">
                  <div className={`h-1.5 rounded-full ${row.cls}`} style={{ width: `${row.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </article>

        {/* Step 02: Interactive Flow Toggle over Real Botanical Photo */}
        <article className="pl-surface-card p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-mono text-primary font-semibold">
              <span>{ch2.step}</span>
              <Sprout className="w-4 h-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h3 className="text-lg font-semibold text-on-surface leading-snug">{ch2.title}</h3>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              {ch2.description}
            </p>
          </div>

          <div className="relative overflow-hidden rounded-2xl min-h-[168px] flex flex-col justify-between p-4 bg-surface-container">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2.5 py-1 rounded-full bg-surface-bright text-[11px] font-semibold text-brand border border-outline-variant">
                {showFaultTip ? 'Mô phỏng sự cố' : 'Luồng chuẩn'}
              </span>
              <button
                type="button"
                onClick={() => setShowFaultTip((v) => !v)}
                className="px-3 py-1 rounded-full bg-brand text-on-brand text-[11px] font-semibold hover:bg-brand-soft transition-colors cursor-pointer"
              >
                {showFaultTip ? 'Khôi phục' : 'Bật sự cố'}
              </button>
            </div>
            <p className="text-xs leading-relaxed text-on-surface bg-surface-bright/95 rounded-xl p-3">
              {showFaultTip
                ? 'Khi truy vấn thiếu chỉ mục, bảng bị khóa ghi làm hàng chờ tăng vọt theo cấp số nhân.'
                : 'Người dùng gửi yêu cầu -> Máy chủ kiểm tra hợp lệ -> Cơ sở dữ liệu ghi an toàn trong giao dịch.'}
            </p>
          </div>
        </article>

        {/* Step 03: Socratic Dialogue Bento */}
        <article className="pl-surface-card p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-mono text-secondary font-semibold">
              <span>{ch3.step}</span>
              <MessageCircle className="w-4 h-4 text-secondary" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h3 className="text-lg font-semibold text-on-surface leading-snug">{ch3.title}</h3>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              {ch3.description}
            </p>
          </div>

          <div className="rounded-2xl bg-surface-container-low p-4 space-y-2.5 text-xs">
            <div className="rounded-xl bg-surface-bright p-3 text-on-surface shadow-2xs">
              <span className="font-semibold block text-[11px] text-secondary mb-0.5">
                Hỏi đào sâu
              </span>
              Vì sao cần khóa hàng dữ liệu trước khi trừ số lượng tồn kho?
            </div>
            <div className="rounded-xl bg-primary-container border border-outline-variant p-3 text-on-primary-container">
              <span className="font-semibold block text-[11px] mb-0.5">Gợi mở tư duy</span>
              Nếu hai yêu cầu đọc cùng số dư tại một thời điểm, điều gì xảy ra khi cả hai cùng ghi đè?
            </div>
          </div>
        </article>
      </div>

      {/* Bottom Wide Featured Bento Card: Step 04 Engineering Practice */}
      <article className="relative overflow-hidden rounded-[28px] bg-brand text-on-brand grid grid-cols-1 lg:grid-cols-12 items-center shadow-xl">
        <div className="lg:col-span-6 p-7 sm:p-10 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-soft border border-brand-border text-accent text-xs font-mono font-semibold">
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{ch4.step} · Chạm tay vào thực tế</span>
          </div>
          <h3 className="text-2xl sm:text-3xl font-semibold leading-tight">
            {ch4.title} —{' '}
            <span className="font-editorial italic font-normal text-accent">
              không bỏ dở giữa chừng.
            </span>
          </h3>
          <p className="text-sm text-on-brand-muted leading-relaxed max-w-xl">
            {ch4.description}
          </p>
          <div className="flex items-center gap-2 text-xs text-accent font-medium pt-1">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{ch4.takeaway}</span>
          </div>
        </div>

        <div className="lg:col-span-6 relative h-full min-h-[260px] p-6 sm:p-8 flex items-center justify-center">
          <img
            src="/images/pub-story-practice.jpg"
            alt="Thực hành lập trình giải quyết bài toán kỹ thuật thực tế"
            className="absolute inset-0 w-full h-full object-cover opacity-45"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-brand via-brand/70 to-brand/30"
          />

          <div className="relative z-10 w-full max-w-md rounded-2xl bg-brand-deep/90 backdrop-blur-md border border-brand-border p-5 font-mono text-xs space-y-3 shadow-2xl">
            <div className="flex items-center justify-between text-on-brand-muted">
              <span>Phòng thực hành cô lập</span>
              <span className="inline-flex items-center gap-1 text-accent font-semibold">
                <span>4/4 kiểm thử đạt</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </div>
            <pre className="leading-relaxed text-on-brand overflow-x-auto text-[11.5px]">
{`BEGIN;
SELECT seats_left FROM events
WHERE id = :id FOR UPDATE;
UPDATE events SET seats_left = seats_left - 1;
COMMIT;`}
            </pre>
          </div>
        </div>
      </article>
    </div>
  )
}
