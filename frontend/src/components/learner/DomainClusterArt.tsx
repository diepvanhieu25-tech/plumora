import { getLearnVisualAsset, type LearnVisualAssetKey } from '../../utils/learnVisualAssets'

interface DomainClusterArtProps {
  slug: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  variant?: 'pad' | 'stage'
  className?: string
}

const DOMAIN_ASSET_KEY: Record<string, LearnVisualAssetKey> = {
  backend: 'domain-backend',
  frontend: 'domain-frontend',
  devops: 'domain-devops',
  data_engineering: 'domain-data',
  testing_qa: 'domain-qa',
  unsure_core: 'domain-se-core',
}

const DOMAIN_STAGE_CLASS: Record<string, string> = {
  backend: 'bg-surface-bright border-outline-variant',
  frontend: 'bg-surface-bright border-outline-variant',
  devops: 'bg-surface-bright border-outline-variant',
  data_engineering: 'bg-surface-bright border-outline-variant',
  testing_qa: 'bg-surface-bright border-outline-variant',
  unsure_core: 'bg-surface-bright border-outline-variant',
}

/**
 * Sunlit Botanical 3D Domain Illustrations (`frontend/src/assets/learn/domain-*.webp`).
 * Supports `stage` (full-bleed showcase inside Domain cards) and `pad` (Discovery / Modal cards).
 */
export function DomainClusterArt({
  slug,
  size = 'md',
  variant = 'pad',
  className = '',
}: DomainClusterArtProps) {
  const assetKey = DOMAIN_ASSET_KEY[slug] ?? 'domain-se-core'
  const stageClass = DOMAIN_STAGE_CLASS[slug] ?? DOMAIN_STAGE_CLASS.unsure_core
  const assetUrl = getLearnVisualAsset(assetKey)

  if (assetUrl && variant === 'stage') {
    const imgSizeCls =
      size === 'xl'
        ? 'w-[128px] h-[128px]'
        : size === 'lg'
          ? 'w-[112px] h-[112px]'
          : 'w-[96px] h-[96px]'
    return (
      <div
        aria-hidden="true"
        data-domain-art={assetKey}
        className={`w-full h-full flex items-center justify-center p-3 overflow-hidden ${stageClass} ${className}`}
      >
        <img
          src={assetUrl}
          alt=""
          decoding="async"
          className={`${imgSizeCls} max-w-full max-h-full object-contain mix-blend-multiply select-none transition-transform duration-300 group-hover:scale-[1.06]`}
        />
      </div>
    )
  }

  if (assetUrl) {
    const imgBoxCls =
      size === 'xl'
        ? 'w-24 h-24 rounded-3xl p-2'
        : size === 'lg'
          ? 'w-20 h-20 rounded-2xl p-1.5'
          : size === 'md'
            ? 'w-16 h-16 rounded-2xl p-1'
            : 'w-14 h-14 rounded-2xl p-1'
    return (
      <div
        aria-hidden="true"
        data-domain-art={assetKey}
        className={`${imgBoxCls} border flex items-center justify-center shrink-0 overflow-hidden ${stageClass} ${className}`}
      >
        <img
          src={assetUrl}
          alt=""
          decoding="async"
          className="w-full h-full object-contain mix-blend-multiply select-none"
        />
      </div>
    )
  }

  const boxCls = size === 'sm' ? 'w-10 h-10 rounded-xl' : 'w-12 h-12 rounded-2xl'
  const svgCls = size === 'sm' ? 'w-5 h-5' : 'w-7 h-7'

  if (slug === 'backend') {
    return (
      <div
        aria-hidden="true"
        className={`${boxCls} bg-chart-tint-1 border border-primary/25 flex items-center justify-center shrink-0`}
      >
        <svg viewBox="0 0 28 28" className={svgCls} fill="none">
          <rect
            x="4"
            y="5"
            width="20"
            height="7.5"
            rx="2.2"
            fill="var(--color-primary-container)"
            stroke="var(--color-brand)"
            strokeWidth="1.9"
          />
          <rect
            x="4"
            y="15.5"
            width="20"
            height="7.5"
            rx="2.2"
            fill="var(--color-primary-container)"
            stroke="var(--color-brand)"
            strokeWidth="1.9"
          />
          <circle cx="8.5" cy="8.75" r="1.5" fill="var(--color-primary)" />
          <circle cx="8.5" cy="19.25" r="1.5" fill="var(--color-primary)" />
          <path d="M12.5 8.75H20" stroke="var(--color-brand)" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M12.5 19.25H20" stroke="var(--color-brand)" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M14 12.5V15.5" stroke="var(--color-primary)" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
    )
  }

  if (slug === 'frontend') {
    return (
      <div
        aria-hidden="true"
        className={`${boxCls} bg-primary-container/85 border border-primary/30 flex items-center justify-center shrink-0`}
      >
        <svg viewBox="0 0 28 28" className={svgCls} fill="none">
          <rect
            x="3.5"
            y="5"
            width="21"
            height="18"
            rx="3"
            fill="var(--color-surface-bright)"
            stroke="var(--color-primary)"
            strokeWidth="1.9"
          />
          <path d="M3.5 10H24.5" stroke="var(--color-primary)" strokeWidth="1.7" />
          <circle cx="7.2" cy="7.5" r="1.15" fill="var(--color-primary)" />
          <circle cx="10.8" cy="7.5" r="1.15" fill="var(--color-brand)" />
          <path
            d="M10.4 13.8L7.6 16.5L10.4 19.2"
            stroke="var(--color-brand)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M17.6 13.8L20.4 16.5L17.6 19.2"
            stroke="var(--color-brand)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M15.1 13.2L12.9 19.8" stroke="var(--color-primary)" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      </div>
    )
  }

  if (slug === 'devops') {
    // Clean bold CI/CD Infinity Loop (zero cluttered inner dots/squares)
    return (
      <div
        aria-hidden="true"
        className={`${boxCls} bg-chart-tint-4 border border-chart-4/30 flex items-center justify-center shrink-0`}
      >
        <svg viewBox="0 0 28 28" className={svgCls} fill="none">
          <path
            d="M18.6 9.5C21.6 9.5 24 11.5 24 14C24 16.5 21.6 18.5 18.6 18.5C15.8 18.5 14 14 14 14C14 14 12.2 9.5 9.4 9.5C6.4 9.5 4 11.5 4 14C4 16.5 6.4 18.5 9.4 18.5C11.4 18.5 12.7 16.8 13.4 15.4"
            stroke="var(--color-chart-4)"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M17.5 6.8L20.3 9.5L17.5 12.2"
            stroke="var(--color-chart-4)"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    )
  }

  if (slug === 'data_engineering') {
    // Clean Database Cylinder + Pipeline Flow Arrow
    return (
      <div
        aria-hidden="true"
        className={`${boxCls} bg-info-container border border-info-border flex items-center justify-center shrink-0`}
      >
        <svg viewBox="0 0 28 28" className={svgCls} fill="none">
          <ellipse
            cx="12.5"
            cy="7.5"
            rx="7"
            ry="2.8"
            fill="var(--color-info-border)"
            stroke="var(--color-info-ink)"
            strokeWidth="1.9"
          />
          <path
            d="M5.5 7.5V14C5.5 15.55 8.6 16.8 12.5 16.8C16.4 16.8 19.5 15.55 19.5 14V7.5"
            stroke="var(--color-info-ink)"
            strokeWidth="1.9"
          />
          <path
            d="M5.5 14V20.5C5.5 22.05 8.6 23.3 12.5 23.3C14.7 23.3 16.6 22.9 17.9 22.2"
            stroke="var(--color-info-ink)"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M17.5 18.8H24M24 18.8L21.3 16.1M24 18.8L21.3 21.5"
            stroke="var(--color-info-ink)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    )
  }

  if (slug === 'testing_qa') {
    // Quality Assurance Shield + Checkmark (replaces warning-like triangle)
    return (
      <div
        aria-hidden="true"
        className={`${boxCls} bg-ai-sunlit-bg border border-ai-sunlit-border flex items-center justify-center shrink-0`}
      >
        <svg viewBox="0 0 28 28" className={svgCls} fill="none">
          <path
            d="M14 4L22.5 7.4V13.6C22.5 18.8 18.8 22.6 14 24.2C9.2 22.6 5.5 18.8 5.5 13.6V7.4L14 4Z"
            fill="var(--color-tertiary-fixed)"
            fillOpacity="0.65"
            stroke="var(--color-tertiary)"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M10.2 14.1L12.9 16.8L18.1 11.4"
            stroke="var(--color-tertiary)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    )
  }

  // Default: SE Core Spine — Hub & Spoke Knowledge Graph DAG
  return (
    <div
      aria-hidden="true"
      className={`${boxCls} bg-ai-container border border-ai-border flex items-center justify-center shrink-0`}
    >
      <svg viewBox="0 0 28 28" className={svgCls} fill="none">
        <path
          d="M14 14L7.2 7.8M14 14L20.8 7.8M14 14L7.5 20.5M14 14L20.5 20.5"
          stroke="var(--color-ai-accent)"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <circle cx="7.2" cy="7.8" r="2.3" fill="var(--color-surface-bright)" stroke="var(--color-ai-ink)" strokeWidth="1.8" />
        <circle cx="20.8" cy="7.8" r="2.3" fill="var(--color-surface-bright)" stroke="var(--color-ai-ink)" strokeWidth="1.8" />
        <circle cx="7.5" cy="20.5" r="2.3" fill="var(--color-surface-bright)" stroke="var(--color-ai-ink)" strokeWidth="1.8" />
        <circle cx="20.5" cy="20.5" r="2.3" fill="var(--color-surface-bright)" stroke="var(--color-ai-ink)" strokeWidth="1.8" />
        <circle cx="14" cy="14" r="3.4" fill="var(--color-ai-accent)" stroke="var(--color-surface-bright)" strokeWidth="1.4" />
      </svg>
    </div>
  )
}
