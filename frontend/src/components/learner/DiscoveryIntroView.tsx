import { useState } from 'react'
import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { Compass } from '@phosphor-icons/react/dist/csr/Compass'
import { SkipForward } from '@phosphor-icons/react/dist/csr/SkipForward'
import { Target } from '@phosphor-icons/react/dist/csr/Target'
import type { SeGoalBlueprint } from '../../types'
import { getClusterDisplayName } from '../../utils/learningUiFormatters'
import { SlideActionButton } from '../ui/SlideActionButton'
import { DomainClusterArt } from './DomainClusterArt'

interface DiscoveryIntroViewProps {
  blueprints: SeGoalBlueprint[]
  heroImageUrl?: string | null
  busy: boolean
  onStartDiscovery: () => void
  onSelectDirectGoal: (blueprint: SeGoalBlueprint, weeklyMinutes: number) => void
  onSkipToHub: () => void
}

const WEEKLY_CHOICES = [
  { minutes: 120, label: '2 giờ/tuần' },
  { minutes: 240, label: '4 giờ/tuần' },
  { minutes: 420, label: '7 giờ/tuần' },
]

export function DiscoveryIntroView({
  blueprints,
  heroImageUrl,
  busy,
  onStartDiscovery,
  onSelectDirectGoal,
  onSkipToHub,
}: DiscoveryIntroViewProps) {
  const [showDirectPicker, setShowDirectPicker] = useState(false)
  const [selectedSlug, setSelectedSlug] = useState<string>('')
  const [weeklyMinutes, setWeeklyMinutes] = useState<number>(240)

  const selectedBp = blueprints.find((b) => b.slug === selectedSlug) ?? null

  return (
    <div className="space-y-5" data-testid="discovery-intro-view">
      {/* Dark Forest Hero Welcome (shown ONLY on Intro screen, hidden during quiz/survey) */}
      <div className="pl-bento-dark-hero relative p-6 sm:p-9 overflow-hidden min-h-[210px] flex items-center">
        {heroImageUrl && (
          <>
            <img
              src={heroImageUrl}
              alt="Không gian học tập kỹ sư phần mềm Plumora"
              decoding="async"
              className="hidden md:block absolute inset-0 w-full h-full object-cover object-right opacity-95 pointer-events-none select-none"
            />
            <div
              aria-hidden="true"
              className="hidden md:block absolute inset-0 bg-gradient-to-r from-brand-deep via-brand-deep/90 via-55% to-transparent pointer-events-none"
            />
          </>
        )}
        <div className="relative z-10 max-w-xl space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-bright text-brand text-xs font-semibold">
            <Compass className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
            <span>Bắt đầu cùng Plumora</span>
          </div>
          <h1 className="text-xl sm:text-2xl lg:text-[28px] font-semibold tracking-tight text-on-brand leading-snug">
            Hôm nay bạn muốn bắt đầu học như thế nào?
          </h1>
          <p className="text-xs sm:text-sm text-on-brand-muted leading-relaxed">
            Nếu đã biết chuyên ngành muốn theo, chọn ngay để kiểm tra nhanh trình độ. Còn đang phân vân? Trò chuyện nhanh cùng Plumi chưa tới 1 phút để tìm hướng đi hợp gu và vừa sức nhất.
          </p>
        </div>
      </div>

      {/* Two-Track Intent Selection Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          disabled={busy}
          onClick={() => setShowDirectPicker(true)}
          data-testid="intro-direct-goal-btn"
          className={`text-left pl-bento-shell p-6 transition-[border-color,transform] duration-150 hover:-translate-y-[1px] cursor-pointer space-y-3 ${
            showDirectPicker
              ? 'border-2 border-brand ring-2 ring-primary/15'
              : 'border border-outline-variant hover:border-brand/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="w-10 h-10 rounded-2xl bg-primary-container text-primary flex items-center justify-center shrink-0">
              <Target className="w-5 h-5" weight="regular" aria-hidden="true" />
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-surface-container-low text-[11px] font-semibold text-on-surface-variant">
              Đã có hướng đi · ~10 giây
            </span>
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-headline font-semibold text-on-surface">
              Tôi đã biết chuyên ngành muốn học
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Chọn thẳng lộ trình Kỹ sư Phần mềm Toàn diện hoặc 1 trong 5 chuyên ngành để vào ngay bước kiểm tra trình độ đầu vào (hoặc học từ nền tảng).
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
            <span>Chọn lộ trình ngay</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={onStartDiscovery}
          data-testid="intro-start-discovery-btn"
          className="text-left pl-bento-shell p-6 border border-outline-variant hover:border-brand/50 transition-[border-color,transform] duration-150 hover:-translate-y-[1px] cursor-pointer space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="w-10 h-10 rounded-2xl bg-ai-sunlit-bg text-tertiary flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" weight="regular" aria-hidden="true" />
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-surface-container-low text-[11px] font-semibold text-on-surface-variant">
              Nhờ Plumi gợi ý · ~30–90 giây
            </span>
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-headline font-semibold text-on-surface">
              Tôi chưa rõ mình hợp chuyên ngành nào
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Trả lời 4 câu ngắn cùng Plumi về gu công việc và trình độ hiện tại (thêm 5 câu nhanh nếu bạn đã có nền) để nhận lộ trình sát nhất.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
            <span>Trò chuyện cùng Plumi</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </button>
      </div>

      {/* Inline Direct Goal Picker (shown when Nhóm 1 is clicked) */}
      {showDirectPicker && (
        <div
          data-testid="intro-direct-goal-picker"
          className="pl-step-enter pl-bento-shell p-5 sm:p-6 space-y-5 border border-brand/30"
        >
          <div className="space-y-1">
            <h3 className="text-sm sm:text-base font-headline font-semibold text-on-surface">
              Chọn 1 mục tiêu lộ trình để bắt đầu
            </h3>
            <p className="text-xs text-on-surface-variant">
              Sau khi xác nhận, bạn sẽ chuyển thẳng sang Bước 2 (Định vị đầu vào nhanh — có thể bỏ qua).
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {blueprints.map((bp) => {
              const isSe = bp.path_mode === 'se_adaptive' || bp.slug === 'fresher-se-core'
              const selected = selectedSlug === bp.slug
              const artSlug = isSe ? 'unsure_core' : bp.primary_domain_slug
              return (
                <button
                  key={bp.slug}
                  type="button"
                  aria-pressed={selected}
                  data-testid={`direct-goal-card-${bp.slug}`}
                  onClick={() => setSelectedSlug(bp.slug)}
                  className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer flex items-start gap-3 ${
                    selected
                      ? 'bg-primary-container/55 border-primary ring-2 ring-primary/20'
                      : 'bg-surface-bright border-outline-variant hover:border-brand/45'
                  }`}
                >
                  <DomainClusterArt slug={artSlug} variant="pad" size="sm" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-xs font-semibold text-on-surface leading-snug">
                        {bp.title}
                      </span>
                      {selected && (
                        <CheckCircle className="w-4 h-4 text-primary shrink-0 mt-0.5" weight="fill" aria-hidden="true" />
                      )}
                    </div>
                    <span className="inline-block text-[11px] font-medium text-on-surface-variant">
                      {isSe ? '2 Pha · 6 Core Spine + 5 cụm' : getClusterDisplayName(bp.primary_domain_slug)}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-outline-variant/80">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-on-surface">Quỹ thời gian:</span>
              {WEEKLY_CHOICES.map((w) => (
                <button
                  key={w.minutes}
                  type="button"
                  aria-pressed={weeklyMinutes === w.minutes}
                  onClick={() => setWeeklyMinutes(w.minutes)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                    weeklyMinutes === w.minutes
                      ? 'bg-brand text-on-brand border-brand'
                      : 'bg-surface-bright text-on-surface-variant border-outline-variant hover:border-brand/45'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>

            <SlideActionButton
              variant="brand"
              disabled={busy || !selectedBp}
              onClick={() => selectedBp && onSelectDirectGoal(selectedBp, weeklyMinutes)}
              testId="confirm-direct-goal-btn"
              trailingIcon={<ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />}
              className="px-5 py-2.5 text-xs sm:text-sm shrink-0"
            >
              {busy ? 'Đang thiết lập...' : 'Tiếp tục tới Định vị đầu vào (Bước 2)'}
            </SlideActionButton>
          </div>
        </div>
      )}

      {/* Calm footer escape hatch */}
      <div className="flex justify-center pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={onSkipToHub}
          data-testid="skip-discovery-btn"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low cursor-pointer transition-colors disabled:opacity-50"
        >
          <SkipForward className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
          <span>Để sau, vào thẳng Trung tâm Học tập</span>
        </button>
      </div>
    </div>
  )
}
