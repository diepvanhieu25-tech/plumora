import { getLearnVisualAsset, type LearnVisualAssetKey } from '../../utils/learnVisualAssets'

export type MascotMood = 'loading' | 'guiding' | 'reminding' | 'supporting' | 'celebrating'

interface PlumoraMascotProps {
  mood?: MascotMood
  size?: 'sm' | 'md' | 'lg' | 'xl'
  tone?: 'light' | 'on-brand'
  floating?: boolean
  className?: string
  label?: string
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'w-7 h-7',
  md: 'w-11 h-11',
  lg: 'w-20 h-20',
  xl: 'w-24 h-24 sm:w-28 sm:h-28',
}

function resolveMoodAssetKey(mood: MascotMood): LearnVisualAssetKey {
  if (mood === 'celebrating') return 'plumi-celebrating'
  if (mood === 'reminding' || mood === 'supporting' || mood === 'loading') return 'plumi-thinking'
  return 'plumi-guiding'
}

/**
 * Option 6A Hybrid Plumi Mascot:
 * - Auto-loads Google Flow `.webp` assets from `src/assets/learn/` across all sizes (`sm|md|lg|xl`)
 *   with `mix-blend-multiply` so light studio backgrounds melt seamlessly.
 * - Falls back cleanly to a minimalist SVG silhouette when an asset is absent.
 */
export function PlumoraMascot({
  mood = 'guiding',
  size = 'md',
  tone = 'light',
  floating = false,
  className = '',
  label,
}: PlumoraMascotProps) {
  const isOnBrand = tone === 'on-brand'
  const isReminding = mood === 'reminding'
  const isCelebrating = mood === 'celebrating'
  const isLoading = mood === 'loading'
  const isSupporting = mood === 'supporting'
  const isMini = size === 'sm'

  const assetUrl = getLearnVisualAsset(resolveMoodAssetKey(mood))

  const headFill = isOnBrand
    ? 'var(--color-brand-soft)'
    : isReminding
      ? 'var(--color-tertiary-container)'
      : 'var(--color-primary-container)'
  const headStroke = isReminding
    ? 'var(--color-tertiary)'
    : isOnBrand
      ? 'var(--color-accent)'
      : 'var(--color-brand)'
  const leafFill = isReminding
    ? 'var(--color-tertiary)'
    : isCelebrating || isOnBrand
      ? 'var(--color-accent)'
      : 'var(--color-primary)'
  const eyeFill = isReminding ? 'var(--color-tertiary)' : isOnBrand ? 'var(--color-accent)' : 'var(--color-brand-deep)'
  const visorFill = isOnBrand ? 'var(--color-brand-deep)' : 'var(--color-surface-bright)'

  const animClass = isLoading
    ? !isMini
      ? 'pl-mascot-float'
      : ''
    : floating && !isMini
      ? 'pl-mascot-float'
      : 'pl-mascot-alive'

  return (
    <span
      data-testid="plumora-mascot"
      data-mood={mood}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]} ${animClass} ${className}`}
    >
      {assetUrl ? (
        <img
          src={assetUrl}
          alt={label ?? ''}
          decoding="async"
          className={
            isMini
              ? 'w-full h-full object-cover scale-[1.22] mix-blend-multiply'
              : 'w-full h-full object-contain mix-blend-multiply rounded-2xl'
          }
        />
      ) : isMini ? (
        <svg viewBox="0 0 40 40" className="w-full h-full">
          {/* Minimal bold twin sprout leaves */}
          <path
            d="M20 12C18.5 6.5 13 4.5 10.5 7C11.8 11 16 12.2 20 12Z"
            fill={leafFill}
            stroke={headStroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M20 12C21.5 6 27 4.2 29.5 6.8C28.2 10.8 24 12.2 20 12Z"
            fill={leafFill}
            stroke={headStroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Rounded seed head */}
          <rect
            x="5.5"
            y="12"
            width="29"
            height="23"
            rx="11.5"
            fill={headFill}
            stroke={headStroke}
            strokeWidth="2.1"
          />
          {/* Expressive oversized eyes */}
          {isCelebrating ? (
            <>
              <path d="M12.5 23.5Q15.2 19.2 18 23.5" fill="none" stroke={eyeFill} strokeWidth="2.4" strokeLinecap="round" />
              <path d="M22 23.5Q24.8 19.2 27.5 23.5" fill="none" stroke={eyeFill} strokeWidth="2.4" strokeLinecap="round" />
            </>
          ) : isLoading ? (
            <>
              <rect x="12" y="21.5" width="6" height="3.2" rx="1.6" fill={eyeFill} />
              <rect x="22" y="21.5" width="6" height="3.2" rx="1.6" fill={eyeFill} />
            </>
          ) : (
            <>
              <circle cx="15" cy="23" r="3" fill={eyeFill} />
              <circle cx="25" cy="23" r="3" fill={eyeFill} />
              <circle cx="16" cy="21.8" r="1.05" fill="var(--color-surface-bright)" />
              <circle cx="26" cy="21.8" r="1.05" fill="var(--color-surface-bright)" />
            </>
          )}
          <path
            d={isSupporting ? 'M17 29.2Q20 28 23 29.2' : 'M16.5 28.4Q20 31.4 23.5 28.4'}
            fill="none"
            stroke={eyeFill}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 64 64" className="w-full h-full overflow-visible">
          {/* Soft ground shadow */}
          <ellipse cx="32" cy="57" rx="15" ry="3.2" fill="var(--color-brand-deep)" fillOpacity="0.14" />

          {/* Botanical twin sprout */}
          <path
            d="M32 20C30.2 10.5 20.5 6.8 15.8 11C18.2 17.6 25 20.4 32 20Z"
            fill={leafFill}
            stroke={headStroke}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M32 20C33.8 10 43.5 6.5 48.2 10.8C45.8 17.4 39 20.4 32 20Z"
            fill={leafFill}
            stroke={headStroke}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path d="M32 18V23" stroke={headStroke} strokeWidth="2.2" strokeLinecap="round" />

          {/* Clean Flat-3D Rounded Body */}
          <rect
            x="12"
            y="21"
            width="40"
            height="32"
            rx="16"
            fill={headFill}
            stroke={headStroke}
            strokeWidth="2.1"
          />
          {/* Specular top highlight */}
          <path
            d="M21 25.5Q32 22.8 43 25.5"
            fill="none"
            stroke="var(--color-surface-bright)"
            strokeWidth="2.2"
            strokeOpacity="0.6"
            strokeLinecap="round"
          />

          {/* Soft inner face plate */}
          <rect x="18" y="29" width="28" height="17" rx="8.5" fill={visorFill} fillOpacity="0.92" />

          {/* Expressive cheeks */}
          <ellipse cx="21.5" cy="40.5" rx="2.6" ry="1.4" fill="var(--color-accent)" fillOpacity="0.55" />
          <ellipse cx="42.5" cy="40.5" rx="2.6" ry="1.4" fill="var(--color-accent)" fillOpacity="0.55" />

          {isCelebrating ? (
            <>
              <path d="M23.5 37.8Q26.5 32.5 29.5 37.8" fill="none" stroke={eyeFill} strokeWidth="2.4" strokeLinecap="round" />
              <path d="M34.5 37.8Q37.5 32.5 40.5 37.8" fill="none" stroke={eyeFill} strokeWidth="2.4" strokeLinecap="round" />
              <path d="M28.5 41.2Q32 44.5 35.5 41.2" fill="none" stroke={eyeFill} strokeWidth="1.9" strokeLinecap="round" />
            </>
          ) : isLoading ? (
            <>
              <rect x="23" y="35.2" width="6.5" height="3.4" rx="1.7" fill={eyeFill} />
              <rect x="34.5" y="35.2" width="6.5" height="3.4" rx="1.7" fill={eyeFill} />
              <circle cx="32" cy="41.5" r="1.4" fill={eyeFill} />
            </>
          ) : isReminding ? (
            <>
              <circle cx="26.5" cy="37" r="2.8" fill={eyeFill} />
              <circle cx="37.5" cy="37" r="2.8" fill={eyeFill} />
              <path d="M23.5 32.6L29.2 33.8" stroke={eyeFill} strokeWidth="1.8" strokeLinecap="round" />
              <path d="M34.8 33.8L40.5 32.6" stroke={eyeFill} strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="51" cy="14" r="5" fill="var(--color-tertiary)" />
              <text x="51" y="16.8" textAnchor="middle" fontSize="8" fontWeight="800" fill="var(--color-on-tertiary)">
                !
              </text>
            </>
          ) : (
            <>
              <circle cx="26.5" cy="37" r="3" fill={eyeFill} />
              <circle cx="37.5" cy="37" r="3" fill={eyeFill} />
              <circle cx="27.5" cy="35.8" r="1.1" fill="var(--color-surface-bright)" />
              <circle cx="38.5" cy="35.8" r="1.1" fill="var(--color-surface-bright)" />
              <path
                d={isSupporting ? 'M29.2 41.6Q32 40.4 34.8 41.6' : 'M28.6 41.2Q32 44 35.4 41.2'}
                fill="none"
                stroke={eyeFill}
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </>
          )}
        </svg>
      )}
    </span>
  )
}
