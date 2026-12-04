import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircleDot,
  Code2,
  GitMerge,
  History,
  Lock,
  ShieldCheck,
} from 'lucide-react'
import type { DomainRoadmapNode } from '../../types'
import { getDepthMeta } from '../../utils/learningUiFormatters'
import { ProgressBar } from '../ui/ProgressBar'

interface MultiDomainKgNodeCardProps {
  node: DomainRoadmapNode
  isRecommended?: boolean
  isInGoal?: boolean
  onOpenPlaybook?: (node: DomainRoadmapNode) => void
  onStartDepthProbe: (slug: string) => void
  onStartCodeSandbox: (slug: string) => void
  onStartReview: (slug: string) => void
  onFocusPrerequisite?: (prereqSlug: string) => void
}

type PrimaryStep = 'locked' | 'review' | 'playbook' | 'depth_probe' | 'engineering_lab' | 'done'

function getPrimaryStep(node: DomainRoadmapNode): PrimaryStep {
  if (!node.is_eligible) return 'locked'
  if (node.needs_review) return 'review'
  if (!node.playbook_completed && node.depth_level_norm < 0.25) return 'playbook'
  if (node.depth_level_norm < 0.75) return 'depth_probe'
  if (node.has_code_challenge && node.depth_level_norm < 1.0) return 'engineering_lab'
  return 'done'
}

export function MultiDomainKgNodeCard({
  node,
  isRecommended = false,
  isInGoal = false,
  onOpenPlaybook,
  onStartDepthProbe,
  onStartCodeSandbox,
  onStartReview,
  onFocusPrerequisite,
}: MultiDomainKgNodeCardProps) {
  const depthMeta = getDepthMeta(node.depth_level_norm, node.is_eligible)
  const depthPct = Math.round(node.depth_level_norm * 100)
  const retentionPct = Math.round(node.retention_ebbinghaus * 100)
  const primaryStep = getPrimaryStep(node)
  const prereqItems =
    node.prerequisite_titles && node.prerequisite_titles.length > 0
      ? node.prerequisite_titles
      : node.prerequisites.map((slug) => ({ slug, title: slug }))

  return (
    <article
      data-stagger-card
      id={`concept-card-${node.slug}`}
      data-testid={`kg-node-${node.slug}`}
      className={`px-4 py-3.5 transition-colors flex flex-col xl:flex-row xl:items-center justify-between gap-3.5 ${
        isRecommended
          ? 'bg-ai-sunlit-bg/35 border-l-[3px] border-l-ai-sunlit-border'
          : node.needs_review
            ? 'bg-surface-bright border-l-[3px] border-l-tertiary'
            : node.is_eligible
              ? 'bg-surface-bright hover:bg-surface-container-low/45'
              : 'bg-surface-container-low/65 opacity-75'
      }`}
    >
      {/* Left: Status Icon, Title & Concise Context Line */}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {!node.is_eligible ? (
            <Lock className="w-4 h-4 text-outline shrink-0" aria-label="Chưa mở khóa" />
          ) : node.depth_level_norm >= 0.75 ? (
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-label="Đã đạt chuẩn" />
          ) : (
            <CircleDot className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
          )}

          <span className="text-[11px] font-mono text-outline shrink-0">
            [T{node.tier}]
          </span>

          <h3 className="font-headline font-semibold text-sm text-on-surface leading-snug">
            {node.title}
          </h3>

          {isRecommended && (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border/40">
              AI đề xuất
            </span>
          )}

          {!isRecommended && node.needs_review && (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border/40">
              Cần ôn tập
            </span>
          )}

          {isInGoal && (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-primary-container text-on-primary-container border border-primary-fixed">
              Thuộc mục tiêu
            </span>
          )}

          {node.is_shared && (
            <span
              className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded bg-surface-container-low border border-outline-variant text-on-surface-variant"
              title="Kiến thức dùng chung giữa các chuyên ngành"
            >
              <GitMerge className="w-3 h-3 text-shared-text" aria-hidden="true" />
              <span>Liên thông</span>
            </span>
          )}
        </div>

        <div className="pl-6 text-xs text-on-surface-variant flex flex-wrap items-center gap-x-2 gap-y-0.5">
          {!node.is_eligible && prereqItems.length > 0 ? (
            <span className="flex flex-wrap items-center gap-1">
              <span className="text-outline">Cần đạt 75%:</span>
              {prereqItems.map((p, idx) => (
                <span key={p.slug}>
                  {onFocusPrerequisite ? (
                    <button
                      type="button"
                      onClick={() => onFocusPrerequisite(p.slug)}
                      className="text-primary hover:underline font-medium cursor-pointer"
                    >
                      {p.title}
                    </button>
                  ) : (
                    <span className="font-medium text-on-surface">{p.title}</span>
                  )}
                  {idx < prereqItems.length - 1 ? ', ' : ''}
                </span>
              ))}
            </span>
          ) : (
            <span>
              {depthMeta.label}
              {node.playbook_completed && node.depth_level_norm < 0.75
                ? ' · Đã xong bài giảng'
                : ''}
            </span>
          )}
        </div>
      </div>

      {/* Middle: Single Clean Progress + Retention Readout */}
      <div className="w-full xl:w-44 shrink-0 pl-6 xl:pl-0 space-y-1">
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
          <span className="font-semibold text-primary">{depthPct}% nắm vững</span>
          {node.depth_level_norm >= 0.5 && (
            <span className={node.needs_review ? 'font-semibold text-tertiary' : 'text-outline'}>
              Nhớ {retentionPct}%
            </span>
          )}
        </div>
        <ProgressBar
          ratio={Math.max(0.03, node.depth_level_norm)}
          colorClass={depthMeta.barClass}
          heightClass="h-1.5"
        />
      </div>

      {/* Right: 3 Compact Stage Pills + 1 Prominent Tactile Primary CTA */}
      <div className="flex flex-wrap items-center gap-2 pl-6 xl:pl-0 shrink-0">
        {/* Compact Sequential Stage Trail */}
        <div className="inline-flex items-center gap-1 bg-surface-container-low border border-outline-variant rounded-xl p-1 text-[11px] font-semibold">
          {onOpenPlaybook && (
            <button
              type="button"
              disabled={!node.is_eligible}
              onClick={() => onOpenPlaybook(node)}
              data-testid={primaryStep === 'playbook' ? undefined : `open-playbook-${node.slug}`}
              aria-label="Bài giảng Playbook"
              title={node.playbook_completed ? 'Xem lại Bài giảng Playbook' : 'Mở Bài giảng Playbook'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md disabled:opacity-40 cursor-pointer transition-colors ${
                node.playbook_completed
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-on-surface-variant hover:bg-surface-bright'
              }`}
            >
              <BookOpen className="w-3 h-3" aria-hidden="true" />
              <span>1·Bài</span>
            </button>
          )}
          <button
            type="button"
            disabled={!node.is_eligible || (!node.playbook_completed && node.depth_level_norm < 0.25)}
            onClick={() => onStartDepthProbe(node.slug)}
            aria-label="Kiểm tra 5 tầng"
            title="Kiểm tra Đào sâu 5 tầng"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md disabled:opacity-40 cursor-pointer transition-colors ${
              node.depth_level_norm >= 0.75
                ? 'bg-primary-container text-on-primary-container'
                : 'text-on-surface-variant hover:bg-surface-bright'
            }`}
          >
            <ShieldCheck className="w-3 h-3" aria-hidden="true" />
            <span>2·5 tầng</span>
          </button>
          {node.has_code_challenge && (
            <button
              type="button"
              disabled={!node.is_eligible || node.depth_level_norm < 0.75}
              onClick={() => onStartCodeSandbox(node.slug)}
              aria-label="Engineering Lab"
              title={
                node.depth_level_norm < 0.75
                  ? 'Đạt Hiểu bản chất (75%) ở Kiểm tra 5 tầng để mở khóa Lab'
                  : 'Thực hành Engineering Lab'
              }
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md disabled:opacity-40 cursor-pointer transition-colors ${
                node.depth_level_norm >= 1.0
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-on-surface-variant hover:bg-surface-bright'
              }`}
            >
              {node.depth_level_norm < 0.75 ? (
                <Lock className="w-3 h-3" aria-hidden="true" />
              ) : (
                <Code2 className="w-3 h-3" aria-hidden="true" />
              )}
              <span>3·Lab</span>
            </button>
          )}
        </div>

        {/* Single Prominent Tactile Primary Action */}
        {!node.is_eligible ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-container text-outline text-xs font-semibold">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Đang khóa</span>
          </span>
        ) : primaryStep === 'review' ? (
          <button
            type="button"
            onClick={() => onStartReview(node.slug)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl pl-btn-tactile-amber text-xs font-bold cursor-pointer"
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ôn tập ngay</span>
          </button>
        ) : primaryStep === 'playbook' && onOpenPlaybook ? (
          <button
            type="button"
            onClick={() => onOpenPlaybook(node)}
            data-testid={`open-playbook-${node.slug}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl pl-btn-tactile text-xs font-bold cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Học Bài giảng</span>
          </button>
        ) : primaryStep === 'depth_probe' ? (
          <button
            type="button"
            onClick={() => onStartDepthProbe(node.slug)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl pl-btn-tactile text-xs font-bold cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Thử thách 5 tầng</span>
          </button>
        ) : primaryStep === 'engineering_lab' ? (
          <button
            type="button"
            onClick={() => onStartCodeSandbox(node.slug)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl pl-btn-tactile-emerald text-xs font-bold cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mở Lab</span>
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => (onOpenPlaybook ? onOpenPlaybook(node) : onStartDepthProbe(node.slug))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl pl-btn-tactile-ghost text-xs font-semibold cursor-pointer"
            >
              <span>Xem lại</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onStartReview(node.slug)}
              data-testid={`quick-review-${node.slug}`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ôn nhanh</span>
            </button>
          </div>
        )}
      </div>
    </article>
  )
}
