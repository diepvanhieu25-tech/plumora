import type { ReactNode } from 'react'
import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { CalendarCheck } from '@phosphor-icons/react/dist/csr/CalendarCheck'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { Compass } from '@phosphor-icons/react/dist/csr/Compass'
import { Trophy } from '@phosphor-icons/react/dist/csr/Trophy'
import type { UnlockedConceptRef } from '../../types'
import { PlumoraMascot } from '../ui/PlumoraMascot'

interface TopicCompletionCardProps {
  conceptTitle: string
  masteryNorm: number
  stabilityDays: number
  nextReviewDueAt?: string | null
  unlockedConcepts?: UnlockedConceptRef[]
  pathCompleted?: boolean
  phase1Completed?: boolean
  hideBackButton?: boolean
  eyebrowLabel?: string
  headerAction?: ReactNode
  footerSlot?: ReactNode
  onOpenConcept?: (conceptSlug: string) => void
  onBackToRoadmap: () => void
  onChooseNextGoal?: () => void
  onOpenHub?: () => void
}

/**
 * Tier-2 Completion Card (2-Zone Soft Bento: pure white top + calm neutral lower band).
 * Zero raw technical slugs exposed to learners; zero nested duplicate headers.
 */
export function TopicCompletionCard({
  conceptTitle,
  masteryNorm,
  stabilityDays,
  nextReviewDueAt,
  unlockedConcepts = [],
  pathCompleted = false,
  phase1Completed = false,
  hideBackButton = false,
  eyebrowLabel = 'Hoàn thành chủ đề',
  headerAction,
  footerSlot,
  onOpenConcept,
  onBackToRoadmap,
  onChooseNextGoal,
  onOpenHub,
}: TopicCompletionCardProps) {
  const masteryPct = Math.round(masteryNorm * 100)
  const nextReviewDate = nextReviewDueAt
    ? new Date(nextReviewDueAt).toLocaleDateString('vi-VN')
    : null
  const hasLowerContent =
    unlockedConcepts.length > 0 || pathCompleted || phase1Completed || Boolean(footerSlot)
  const hasLowerZone = hasLowerContent || !hideBackButton

  return (
    <section
      data-testid="topic-completion-card"
      className="pl-bento-card relative overflow-hidden rounded-3xl border border-outline-variant bg-surface-bright"
    >
      {/* Top Pure-White Zone with Flush Corner-Arc Check Pedestal */}
      <div className="relative p-5 sm:p-6 space-y-5">
        <span
          aria-hidden="true"
          className="absolute top-0 left-0 w-12 h-11 rounded-br-[22px] bg-brand text-on-brand flex items-center justify-center pr-0.5 pb-0.5"
        >
          <CheckCircle className="w-5 h-5" weight="regular" />
        </span>

        <div className="pl-11 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface-container-low border border-outline-variant">
              <PlumoraMascot mood="celebrating" size="md" className="!w-10 !h-10" />
            </span>
            <div className="min-w-0 space-y-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-container px-2.5 py-0.5 text-[11px] font-semibold text-on-primary-container">
                {eyebrowLabel}
              </span>
              <h3 className="text-lg sm:text-xl font-headline font-semibold text-on-surface leading-snug break-words">
                {conceptTitle}
              </h3>
            </div>
          </div>

          {headerAction && <div className="flex items-center gap-2 shrink-0">{headerAction}</div>}
        </div>

        {/* Clean 2-Column Tabular Metrics Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-surface-container-low px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-on-surface-variant">Mức độ làm chủ</span>
            <span className="font-mono text-lg font-bold text-primary tabular-nums">
              {masteryPct}%
            </span>
          </div>
          <div className="rounded-2xl bg-surface-container-low px-4 py-3 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
              <CalendarCheck className="h-4 w-4 text-info-ink shrink-0" weight="regular" aria-hidden="true" />
              <span>Chu kỳ nhớ Ebbinghaus</span>
            </span>
            <span className="text-right">
              <strong className="font-mono text-sm font-bold text-on-surface tabular-nums block leading-tight">
                {stabilityDays.toFixed(1)} ngày
              </strong>
              {nextReviewDate && (
                <span className="text-[10px] text-outline block">Dự kiến ôn {nextReviewDate}</span>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Calm Surface Zone: Unlocked Topics (Vietnamese titles only) + Path Milestone + Footer */}
      {hasLowerZone && (
        <div className="border-t border-outline-variant bg-surface-container-low p-5 sm:px-6 space-y-4">
          {unlockedConcepts.length > 0 && (
            <div className="space-y-2.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                <Compass className="h-4 w-4 text-brand shrink-0" weight="regular" aria-hidden="true" />
                <span>Chủ đề kế tiếp vừa mở khóa ({unlockedConcepts.length})</span>
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {unlockedConcepts.map((item) => (
                  <div
                    key={item.slug}
                    className="flex items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-bright px-4 py-3"
                  >
                    <p className="text-sm font-semibold text-on-surface leading-snug min-w-0">
                      {item.title}
                    </p>
                    {onOpenConcept && (
                      <button
                        type="button"
                        onClick={() => onOpenConcept(item.slug)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand hover:bg-brand-deep text-on-brand transition-colors px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        <span>Học ngay</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {phase1Completed && !pathCompleted && (
            <div
              data-testid="phase1-completion-banner"
              className="rounded-2xl pl-bento-spotlight p-4 text-on-brand"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Trophy className="w-5 h-5 text-gold-accent shrink-0 mt-0.5" weight="regular" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      Hoàn thành Pha 1 (6/6 Core Spine) · Mở khóa Pha 2
                    </p>
                    <p className="mt-0.5 text-xs text-on-brand-muted">
                      Cả 5 nhánh chuyên sâu đã mở khóa! Quay về lộ trình để chọn hướng đào sâu phù hợp nhất.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onBackToRoadmap}
                  className="inline-flex items-center gap-1.5 rounded-full bg-accent hover:bg-accent-hover px-4 py-2 text-xs font-semibold text-on-accent cursor-pointer transition-colors"
                >
                  <Compass className="h-4 w-4" weight="regular" aria-hidden="true" />
                  <span>Chọn nhánh chuyên sâu Pha 2</span>
                </button>
              </div>
            </div>
          )}

          {pathCompleted && (
            <div
              data-testid="path-completion-banner"
              className="rounded-2xl pl-bento-spotlight p-4 text-on-brand"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Trophy className="w-5 h-5 text-gold-accent shrink-0 mt-0.5" weight="regular" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      Hoàn thành 100% mục tiêu lộ trình hiện tại
                    </p>
                    <p className="mt-0.5 text-xs text-on-brand-muted">
                      Đã chuyển sang chế độ Duy trì trí nhớ Ebbinghaus định kỳ.
                    </p>
                  </div>
                </div>
                {(onChooseNextGoal || onOpenHub) && (
                  <button
                    type="button"
                    onClick={onChooseNextGoal ?? onOpenHub}
                    className="inline-flex items-center gap-1.5 rounded-full bg-accent hover:bg-accent-hover px-4 py-2 text-xs font-semibold text-on-accent cursor-pointer transition-colors"
                  >
                    <Compass className="h-4 w-4" weight="regular" aria-hidden="true" />
                    <span>Chọn mục tiêu tiếp theo</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {footerSlot}

          {!hideBackButton && (
            <div className={`flex justify-end ${hasLowerContent ? 'pt-3 border-t border-outline-variant/60' : ''}`}>
              <button
                type="button"
                onClick={onBackToRoadmap}
                data-testid="topic-completion-back-roadmap-btn"
                className="rounded-full bg-brand hover:bg-brand-deep text-on-brand transition-colors px-5 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Về bản đồ lộ trình
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
