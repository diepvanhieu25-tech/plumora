import { useState } from 'react'
import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { BookOpenText } from '@phosphor-icons/react/dist/csr/BookOpenText'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { ClockCountdown } from '@phosphor-icons/react/dist/csr/ClockCountdown'
import { Code } from '@phosphor-icons/react/dist/csr/Code'
import { GitMerge } from '@phosphor-icons/react/dist/csr/GitMerge'
import { Lock } from '@phosphor-icons/react/dist/csr/Lock'
import { Stack } from '@phosphor-icons/react/dist/csr/Stack'
import { CircleDot } from 'lucide-react'
import type { DomainRoadmapNode } from '../../types'
import { getDepthMeta } from '../../utils/learningUiFormatters'
import { ProgressBar } from '../ui/ProgressBar'
import { SlideActionButton } from '../ui/SlideActionButton'

interface MultiDomainKgNodeCardProps {
  node: DomainRoadmapNode
  isRecommended?: boolean
  isFocused?: boolean
  plannedOrder?: number
  isInGoal?: boolean
  showGoalBadge?: boolean
  isGoalLocked?: boolean
  onOpenPlaybook?: (node: DomainRoadmapNode) => void
  onStartDepthProbe: (slug: string) => void
  onStartCodeSandbox: (slug: string) => void
  onStartReview: (slug: string) => void
  onFocusPrerequisite?: (
    prereqSlug: string,
    lockedNodeTitle?: string,
    prereqTitles?: string[],
  ) => void
  onRequestSwitchGoal?: () => void
}

type PrimaryStep = 'locked' | 'review' | 'playbook' | 'depth_probe' | 'engineering_lab' | 'done'

function hasVerifiedLabUnlock(node: DomainRoadmapNode): boolean {
  return node.depth_level_norm >= 0.75 && (node.highest_verified_tier ?? 0) >= 5
}

function getPrimaryStep(node: DomainRoadmapNode): PrimaryStep {
  if (!node.is_eligible) return 'locked'
  if (node.needs_review) return 'review'
  if (!node.playbook_completed && node.depth_level_norm < 0.25) return 'playbook'
  if (node.depth_level_norm < 0.75) return 'depth_probe'
  if (node.has_code_challenge && node.depth_level_norm < 1.0) {
    return hasVerifiedLabUnlock(node) ? 'engineering_lab' : 'depth_probe'
  }
  return 'done'
}

export function MultiDomainKgNodeCard({
  node,
  isRecommended = false,
  isFocused = false,
  plannedOrder,
  isInGoal = false,
  showGoalBadge = true,
  isGoalLocked = false,
  onOpenPlaybook,
  onStartDepthProbe,
  onStartCodeSandbox,
  onStartReview,
  onFocusPrerequisite,
  onRequestSwitchGoal,
}: MultiDomainKgNodeCardProps) {
  const [showAllPrereqs, setShowAllPrereqs] = useState(false)
  const depthMeta = getDepthMeta(node.depth_level_norm, node.is_eligible)
  const depthPct = Math.round(node.depth_level_norm * 100)
  const retentionPct = Math.round(node.retention_ebbinghaus * 100)
  const primaryStep = getPrimaryStep(node)
  const canReviewOutOfGoal = isGoalLocked && node.depth_level_norm >= 0.75
  const prereqItems =
    node.prerequisite_titles && node.prerequisite_titles.length > 0
      ? node.prerequisite_titles
      : node.prerequisites.map((slug) => ({ slug, title: slug }))

  const badges: Array<{ key: string; label: string; cls: string }> = []
  if (!isGoalLocked && isRecommended) {
    badges.push({
      key: 'rec',
      label: 'Plumi đề xuất',
      cls: 'pl-ai-pill font-semibold',
    })
  } else if (!isGoalLocked && node.needs_review) {
    badges.push({
      key: 'rev',
      label: 'Cần ôn tập',
      cls: 'bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border/50 font-semibold',
    })
  } else if (!isGoalLocked && plannedOrder && plannedOrder > 1 && badges.length < 2) {
    badges.push({
      key: 'plan',
      label: `Kế hoạch #${plannedOrder}`,
      cls: 'bg-info-container text-info-ink border border-info-border font-medium',
    })
  }
  if (showGoalBadge && isInGoal && !isGoalLocked && badges.length < 2) {
    badges.push({
      key: 'goal',
      label: 'Thuộc mục tiêu',
      cls: 'bg-surface-container-low text-on-surface-variant border border-outline-variant',
    })
  }

  return (
    <article
      data-stagger-card
      id={`concept-card-${node.slug}`}
      data-testid={`kg-node-${node.slug}`}
      className={`rounded-2xl border px-5 py-4 transition-[border-color,background-color,box-shadow,transform] duration-150 flex flex-col xl:flex-row xl:items-center justify-between gap-3.5 ${
        isFocused
          ? 'bg-ai-sunlit-bg/35 border-2 border-tertiary ring-2 ring-tertiary/30 shadow-md'
          : isGoalLocked
            ? 'bg-surface-container-low border-surface-container-high'
            : isRecommended
              ? 'group pl-row-hover bg-surface-bright border-2 border-brand border-l-[5px] border-l-primary shadow-md'
              : node.needs_review
                ? 'group pl-row-hover bg-surface-bright border-tertiary/60 border-l-[5px] border-l-tertiary shadow-sm'
                : node.depth_level_norm >= 0.75
                  ? 'group pl-row-hover pl-bento-card border-primary/50 hover:border-primary'
                  : node.is_eligible
                    ? 'group pl-row-hover pl-bento-card border-surface-container-high hover:border-brand'
                    : 'bg-surface-container-low border-surface-container-high'
      }`}
    >
      {/* Left: Status Icon, Title & Concise Context Line */}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {!node.is_eligible || isGoalLocked ? (
            <Lock className="w-4 h-4 text-outline shrink-0" weight="regular" aria-label="Chưa mở khóa" />
          ) : node.depth_level_norm >= 0.75 ? (
            <CheckCircle className="w-4 h-4 text-primary shrink-0" weight="regular" aria-label="Đã đạt chuẩn" />
          ) : (
            <CircleDot className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
          )}

          <h3 className="font-headline font-semibold text-sm text-on-surface leading-snug">
            {node.title}
          </h3>

          {isFocused && (
            <span
              data-testid="prereq-focus-pill"
              className="text-[10px] px-2.5 py-0.5 rounded-full bg-tertiary text-on-tertiary font-semibold"
            >
              Bài tiên quyết cần hoàn thành
            </span>
          )}

          {badges.map((b) => (
            <span key={b.key} className={`text-[10px] px-2.5 py-0.5 rounded-full ${b.cls}`}>
              {b.label}
            </span>
          ))}
        </div>

        <div className="pl-6 text-xs text-on-surface-variant flex flex-wrap items-center gap-x-2 gap-y-0.5">
          {!node.is_eligible && prereqItems.length > 0 ? (
            <span className="flex flex-wrap items-center gap-1">
              <span className="text-outline">Điều kiện mở:</span>
              {(showAllPrereqs || prereqItems.length === 1 ? prereqItems : [prereqItems[0]]).map(
                (p, idx, arr) => (
                  <span key={p.slug}>
                    {onFocusPrerequisite ? (
                      <button
                        type="button"
                        data-testid={`jump-prereq-${p.slug}`}
                        onClick={() =>
                          onFocusPrerequisite(
                            p.slug,
                            node.title,
                            prereqItems.map((item) => item.title),
                          )
                        }
                        className="text-primary hover:text-primary-dim hover:bg-primary-container/50 px-1 py-0.5 rounded font-medium cursor-pointer transition-colors"
                      >
                        {p.title}
                      </button>
                    ) : (
                      <span className="font-medium text-on-surface">{p.title}</span>
                    )}
                    {idx < arr.length - 1 ? ', ' : ''}
                  </span>
                ),
              )}
              {prereqItems.length > 1 && (
                <button
                  type="button"
                  data-testid={`expand-prereqs-${node.slug}`}
                  onClick={() => setShowAllPrereqs((v) => !v)}
                  className="ml-1 inline-flex items-center px-2 py-0.5 rounded-full bg-surface-bright border border-outline-variant text-[10px] font-semibold text-on-surface-variant hover:border-brand hover:text-on-surface cursor-pointer transition-colors"
                >
                  {showAllPrereqs ? 'Thu gọn' : `+${prereqItems.length - 1} bài khác`}
                </button>
              )}
            </span>
          ) : (
            <span className="inline-flex flex-wrap items-center gap-1.5">
            <span>
              {depthMeta.label}
              {node.placement_cleared && node.depth_level_norm < 0.75
                ? ' · Mở nhánh từ Định vị (50%)'
                : node.playbook_completed && node.depth_level_norm < 0.75
                  ? ' · Đã xong bài giảng'
                  : ''}
            </span>
            {node.is_shared && (
              <span className="inline-flex items-center gap-1 text-on-surface-variant font-medium">
                · <GitMerge className="w-3.5 h-3.5 text-info-ink" weight="regular" aria-hidden="true" /> Liên thông
              </span>
            )}
            </span>
          )}
        </div>
      </div>

      {/* Middle: Progress + Retention Readout */}
      <div className="w-full xl:w-44 shrink-0 pl-6 xl:pl-0 space-y-1">
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
          <span className={`font-semibold ${node.depth_level_norm >= 0.75 ? 'text-primary' : 'text-on-surface'}`}>
            {depthPct}% nắm vững
          </span>
          {node.depth_level_norm >= 0.5 && (
            <span className={node.needs_review ? 'font-semibold text-tertiary' : 'text-outline'}>
              Nhớ {retentionPct}%
            </span>
          )}
        </div>
        <ProgressBar
          ratio={Math.max(0.03, node.depth_level_norm)}
          colorClass={node.depth_level_norm >= 0.75 ? 'bg-primary' : 'bg-on-surface-variant'}
          heightClass="h-1.5"
        />
      </div>

      {/* Right: Quiet Progress Trail (unlocked only) + Single Clear Action */}
      <div className="flex flex-wrap items-center gap-3 pl-6 xl:pl-0 shrink-0">
        {node.is_eligible && !isGoalLocked && (
          <div className="inline-flex items-center gap-2 text-[11px] font-medium text-outline">
            {onOpenPlaybook && (
              primaryStep !== 'playbook' ? (
                <button
                  type="button"
                  onClick={() => onOpenPlaybook(node)}
                  data-testid={`open-playbook-${node.slug}`}
                  className={`inline-flex items-center gap-1 hover:text-on-surface cursor-pointer transition-colors ${
                    node.playbook_completed ? 'text-primary font-semibold' : ''
                  }`}
                >
                  <BookOpenText className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
                  <span>Lý thuyết</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-on-surface font-semibold">
                  <BookOpenText className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
                  <span>Lý thuyết</span>
                </span>
              )
            )}
            <span aria-hidden="true">·</span>
            {primaryStep !== 'depth_probe' && (node.playbook_completed || node.depth_level_norm >= 0.25) ? (
              <button
                type="button"
                onClick={() => onStartDepthProbe(node.slug)}
                className={`inline-flex items-center gap-1 hover:text-on-surface cursor-pointer transition-colors ${
                  hasVerifiedLabUnlock(node) ? 'text-primary font-semibold' : ''
                }`}
              >
                <Stack className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
                <span>5 tầng</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Stack className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
                <span>5 tầng</span>
              </span>
            )}
            {node.has_code_challenge && (
              <>
                <span aria-hidden="true">·</span>
                {primaryStep !== 'engineering_lab' && hasVerifiedLabUnlock(node) ? (
                  <button
                    type="button"
                    onClick={() => onStartCodeSandbox(node.slug)}
                    className={`inline-flex items-center gap-1 hover:text-on-surface cursor-pointer transition-colors ${
                      node.depth_level_norm >= 1.0 ? 'text-primary font-semibold' : ''
                    }`}
                  >
                    <Code className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
                    <span>Lab</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Code className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
                    <span>Lab</span>
                  </span>
                )}
              </>
            )}
          </div>
        )}

        {/* Single Action: Prominent SlideActionButton ONLY for Recommended Node; Out-of-goal review allowed when >= 75% */}
        {isGoalLocked && canReviewOutOfGoal ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {onOpenPlaybook && (
              <button
                type="button"
                onClick={() => onOpenPlaybook(node)}
                data-testid={`out-of-goal-playbook-${node.slug}`}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-outline-variant bg-surface-bright text-on-surface hover:border-brand text-xs font-medium cursor-pointer transition-colors"
              >
                <BookOpenText className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
                <span>Xem lại Playbook</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onStartReview(node.slug)}
              data-testid={`out-of-goal-review-${node.slug}`}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-outline-variant bg-surface-bright text-on-surface-variant hover:border-tertiary hover:text-tertiary text-xs font-medium cursor-pointer transition-colors"
            >
              <ClockCountdown className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
              <span>Ôn nhanh</span>
            </button>
          </div>
        ) : isGoalLocked ? (
          <button
            type="button"
            onClick={onRequestSwitchGoal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container text-on-surface-variant hover:text-primary text-xs font-medium cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
            <span>Ngoài mục tiêu</span>
          </button>
        ) : !node.is_eligible ? (
          onFocusPrerequisite && prereqItems.length > 0 ? (
            <button
              type="button"
              onClick={() =>
                onFocusPrerequisite(
                  prereqItems[0].slug,
                  node.title,
                  prereqItems.map((item) => item.title),
                )
              }
              title={`Chưa mở khóa: cần đạt >= 75% (hoặc qua Định vị) ở ${prereqItems.map((item) => item.title).join(', ')}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-bright hover:border-brand border border-surface-container-high text-on-surface-variant text-xs font-medium cursor-pointer transition-colors"
            >
              <Lock className="w-3.5 h-3.5 text-outline" weight="regular" aria-hidden="true" />
              <span>Xem bài tiên quyết</span>
            </button>
          ) : (
            <span
              title="Cần hoàn thành bài tiên quyết trước"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-low text-outline text-xs font-medium cursor-not-allowed"
            >
              <Lock className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
              <span>Đang khóa</span>
            </span>
          )
        ) : primaryStep === 'review' ? (
          <button
            type="button"
            onClick={() => onStartReview(node.slug)}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-[background-color,transform] duration-150 hover:-translate-y-[1px] motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
              isRecommended
                ? 'bg-tertiary hover:bg-tertiary-dim text-on-tertiary shadow-xs'
                : 'bg-ai-sunlit-bg border border-ai-sunlit-border/50 text-ai-sunlit-text hover:bg-tertiary hover:text-white'
            }`}
          >
            <ClockCountdown className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
            <span>Ôn tập ngay</span>
          </button>
        ) : primaryStep === 'playbook' && onOpenPlaybook ? (
          isRecommended ? (
            <SlideActionButton
              variant="ai"
              testId={`open-playbook-${node.slug}`}
              onClick={() => onOpenPlaybook(node)}
              leadingIcon={<BookOpenText className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />}
              className="px-4 py-2 text-xs"
            >
              Học Lý thuyết
            </SlideActionButton>
          ) : (
            <button
              type="button"
              onClick={() => onOpenPlaybook(node)}
              data-testid={`open-playbook-${node.slug}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-bright border border-outline-variant hover:border-brand hover:-translate-y-[1px] text-on-surface text-xs font-semibold cursor-pointer transition-[border-color,transform] duration-150 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            >
              <BookOpenText className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
              <span>Học Lý thuyết</span>
            </button>
          )
        ) : primaryStep === 'depth_probe' ? (
          isRecommended ? (
            <SlideActionButton
              variant="ai"
              testId={`start-probe-${node.slug}`}
              onClick={() => onStartDepthProbe(node.slug)}
              leadingIcon={<Stack className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />}
              className="px-4 py-2 text-xs"
            >
              Đào sâu 5 tầng
            </SlideActionButton>
          ) : (
            <button
              type="button"
              data-testid={`start-probe-${node.slug}`}
              onClick={() => onStartDepthProbe(node.slug)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-bright border border-outline-variant hover:border-brand hover:-translate-y-[1px] text-on-surface text-xs font-semibold cursor-pointer transition-[border-color,transform] duration-150 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            >
              <Stack className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
              <span>Đào sâu 5 tầng</span>
            </button>
          )
        ) : primaryStep === 'engineering_lab' ? (
          isRecommended ? (
            <SlideActionButton
              variant="ai"
              onClick={() => onStartCodeSandbox(node.slug)}
              leadingIcon={<Code className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />}
              className="px-4 py-2 text-xs"
            >
              Thực hành Lab
            </SlideActionButton>
          ) : (
            <button
              type="button"
              onClick={() => onStartCodeSandbox(node.slug)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-bright border border-outline-variant hover:border-brand hover:-translate-y-[1px] text-on-surface text-xs font-semibold cursor-pointer transition-[border-color,transform] duration-150 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            >
              <Code className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
              <span>Thực hành Lab</span>
            </button>
          )
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => (onOpenPlaybook ? onOpenPlaybook(node) : onStartDepthProbe(node.slug))}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-bright hover:bg-surface-container-low text-on-surface border border-outline-variant transition-colors text-xs font-medium cursor-pointer"
            >
              <span>Xem lại</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onStartReview(node.slug)}
              data-testid={`quick-review-${node.slug}`}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-outline-variant bg-surface-bright text-on-surface-variant hover:border-tertiary hover:text-tertiary text-xs font-medium cursor-pointer transition-colors"
            >
              <ClockCountdown className="w-3.5 h-3.5" weight="regular" aria-hidden="true" />
              <span>Ôn nhanh</span>
            </button>
          </div>
        )}
      </div>
    </article>
  )
}
