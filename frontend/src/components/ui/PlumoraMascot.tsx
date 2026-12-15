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
  sm: 'w-9 h-9',
  md: 'w-12 h-12',
  lg: 'w-20 h-20',
  xl: 'w-16 h-16 sm:w-[74px] sm:h-[74px]',
}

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
  const isSupporting = mood === 'supporting'
  const isCelebrating = mood === 'celebrating'
  const isLoading = mood === 'loading'

  const bodyFill = isOnBrand
    ? 'var(--color-brand-soft)'
    : isReminding
      ? 'var(--color-ai-sunlit-bg)'
      : 'var(--color-primary-container)'
  const bodyStroke = isReminding
    ? 'var(--color-tertiary)'
    : isOnBrand
      ? 'var(--color-accent)'
      : 'var(--color-brand)'
  const leafFill = isReminding
    ? 'var(--color-tertiary)'
    : isOnBrand || isCelebrating
      ? 'var(--color-accent)'
      : 'var(--color-primary)'
  const visorFill = isOnBrand ? 'var(--color-obsidian)' : 'var(--color-brand-deep)'
  const eyeFill = isReminding ? 'var(--color-tertiary-fixed)' : 'var(--color-accent)'
  const orbitStroke = isReminding
    ? 'var(--color-tertiary)'
    : isOnBrand
      ? 'var(--color-on-brand-muted)'
      : 'var(--color-primary)'

  return (
    <span
      data-testid="plumora-mascot"
      data-mood={mood}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]} ${
        floating || isCelebrating || isLoading ? 'pl-mascot-float' : ''
      } ${className}`}
    >
      <svg viewBox="0 0 64 68" className="w-full h-full overflow-visible">
        {/* Soft Floating Ground Shadow (Brilliant-style hover depth) */}
        {floating && (
          <ellipse
            cx="32"
            cy="61"
            rx="14.5"
            ry="3.2"
            fill="var(--color-brand-deep)"
            fillOpacity="0.2"
          />
        )}

        {/* GNN Orbital Graph Ring */}
        <g className={isLoading ? 'pl-mascot-orbit' : ''}>
          <ellipse
            cx="32"
            cy="38"
            rx="25"
            ry="11"
            fill="none"
            stroke={orbitStroke}
            strokeWidth="1.4"
            strokeDasharray="3 3"
            strokeOpacity="0.65"
            transform="rotate(-14 32 38)"
          />
          <circle cx="9.5" cy="43.5" r="2.7" fill={leafFill} />
          <circle cx="54.5" cy="32.5" r="2.7" fill={eyeFill} stroke={bodyStroke} strokeWidth="1" />
        </g>

        {/* Botanical Twin Leaves (Plumora Brand Sprout) */}
        <path
          d="M32 22 C31 13.5, 22.5 9.5, 17.5 13 C19.5 19, 25.5 22, 32 22 Z"
          fill={leafFill}
          stroke={bodyStroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M21 15 Q26 17 30.5 20.5"
          fill="none"
          stroke="var(--color-surface-bright)"
          strokeWidth="1"
          strokeOpacity="0.45"
          strokeLinecap="round"
        />
        <path
          d="M32 22 C33 12.5, 41.5 8, 46.5 12 C44.5 18.5, 38.5 22, 32 22 Z"
          fill={leafFill}
          stroke={bodyStroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M43 14 Q38 16.5 33.5 20.5"
          fill="none"
          stroke="var(--color-surface-bright)"
          strokeWidth="1"
          strokeOpacity="0.45"
          strokeLinecap="round"
        />
        <path
          d="M32 20 L32 25"
          stroke={bodyStroke}
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Geometric Sprout-Orb Chassis with top specular highlight */}
        <rect
          x="15"
          y="24"
          width="34"
          height="27.5"
          rx="13.75"
          fill={bodyFill}
          stroke={bodyStroke}
          strokeWidth="2"
        />
        <path
          d="M21 27.5 Q32 25 43 27.5"
          fill="none"
          stroke="var(--color-surface-bright)"
          strokeWidth="1.4"
          strokeOpacity="0.55"
          strokeLinecap="round"
        />

        {/* Dark Slate Visor */}
        <rect x="20" y="30" width="24" height="14.5" rx="7.25" fill={visorFill} />

        {/* Expressive Eyes & Mouth by RL Mood */}
        {isCelebrating ? (
          <>
            <path
              d="M24 37.2 Q26.5 33.5 29 37.2"
              fill="none"
              stroke={eyeFill}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path
              d="M35 37.2 Q37.5 33.5 40 37.2"
              fill="none"
              stroke={eyeFill}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path
              d="M29 40.8 Q32 43.2 35 40.8"
              fill="none"
              stroke={eyeFill}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </>
        ) : isReminding ? (
          <>
            <circle cx="26.5" cy="36.8" r="2.2" fill={eyeFill} />
            <circle cx="37.5" cy="36.8" r="2.2" fill={eyeFill} />
            <path d="M24 33 L29 34.2" stroke={eyeFill} strokeWidth="1.5" strokeLinecap="round" />
            <path d="M35 34.2 L40 33" stroke={eyeFill} strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="52" cy="14" r="4.2" fill="var(--color-tertiary)" />
            <text
              x="52"
              y="16.3"
              textAnchor="middle"
              fontSize="6.5"
              fontWeight="800"
              fill="var(--color-on-tertiary)"
            >
              !
            </text>
          </>
        ) : isSupporting ? (
          <>
            <circle cx="26.5" cy="36.8" r="2.1" fill={eyeFill} />
            <circle cx="37.5" cy="36.8" r="2.1" fill={eyeFill} />
            <path
              d="M29.5 40.4 Q32 42.2 34.5 40.4"
              fill="none"
              stroke={eyeFill}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </>
        ) : isLoading ? (
          <>
            <rect x="24" y="35.5" width="5" height="2.6" rx="1.3" fill={eyeFill} />
            <rect x="35" y="35.5" width="5" height="2.6" rx="1.3" fill={eyeFill} />
            <circle cx="32" cy="40.8" r="1.2" fill={eyeFill} />
          </>
        ) : (
          <>
            <circle cx="26.5" cy="36.8" r="2.3" fill={eyeFill} />
            <circle cx="37.5" cy="36.8" r="2.3" fill={eyeFill} />
            <circle cx="27.2" cy="35.9" r="0.7" fill="var(--color-surface-bright)" />
            <circle cx="38.2" cy="35.9" r="0.7" fill="var(--color-surface-bright)" />
            <path
              d="M30 40.5 Q32 42 34 40.5"
              fill="none"
              stroke={eyeFill}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <polygon
              points="52,13 53.5,17 57.5,18.5 53.5,20 52,24 50.5,20 46.5,18.5 50.5,17"
              fill="var(--color-accent)"
            />
          </>
        )}
      </svg>
    </span>
  )
}
