interface DomainClusterArtProps {
  slug: string
}

/** Geometric vector illustration badge per SE cluster (decorative, zero role="img"). */
export function DomainClusterArt({ slug }: DomainClusterArtProps) {
  if (slug === 'backend') {
    return (
      <div
        aria-hidden="true"
        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-blue-100 to-blue-50 border border-blue-200/80 flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 44 44" className="w-10 h-10" fill="none">
          <rect x="6" y="8" width="32" height="10" rx="4" fill="#2563EB" />
          <rect x="6" y="24" width="32" height="10" rx="4" fill="#60A5FA" />
          <circle cx="13" cy="13" r="2" fill="#FFFFFF" />
          <circle cx="13" cy="29" r="2" fill="#FFFFFF" />
          <path d="M22 18v6" stroke="#1D4ED8" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </div>
    )
  }

  if (slug === 'frontend') {
    return (
      <div
        aria-hidden="true"
        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-emerald-100 to-emerald-50 border border-emerald-200/80 flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 44 44" className="w-10 h-10" fill="none">
          <rect x="6" y="8" width="14" height="28" rx="4" fill="#10B981" />
          <rect x="24" y="8" width="14" height="12" rx="4" fill="#34D399" />
          <rect x="24" y="24" width="14" height="12" rx="4" fill="#059669" />
        </svg>
      </div>
    )
  }

  if (slug === 'devops') {
    return (
      <div
        aria-hidden="true"
        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-amber-100 to-amber-50 border border-amber-200/80 flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 44 44" className="w-10 h-10" fill="none">
          <polygon
            points="22,5 38,14 38,30 22,39 6,30 6,14"
            fill="#F59E0B"
            fillOpacity="0.22"
            stroke="#D97706"
            strokeWidth="2.4"
          />
          <circle cx="22" cy="22" r="6" fill="#D97706" />
        </svg>
      </div>
    )
  }

  if (slug === 'data_engineering') {
    return (
      <div
        aria-hidden="true"
        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-indigo-100 to-indigo-50 border border-indigo-200/80 flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 44 44" className="w-10 h-10" fill="none">
          <circle cx="12" cy="22" r="5" fill="#4F46E5" />
          <circle cx="32" cy="12" r="5" fill="#6366F1" />
          <circle cx="32" cy="32" r="5" fill="#4338CA" />
          <path d="M16 20 L27 14 M16 24 L27 30" stroke="#4F46E5" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </div>
    )
  }

  return (
    <div
      aria-hidden="true"
      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-rose-100 to-rose-50 border border-rose-200/80 flex items-center justify-center shrink-0"
    >
      <svg viewBox="0 0 44 44" className="w-10 h-10" fill="none">
        <path
          d="M22 6L35 12v10c0 8.5-5.6 14.8-13 17-7.4-2.2-13-8.5-13-17V12l13-6Z"
          fill="#E11D48"
          fillOpacity="0.16"
          stroke="#E11D48"
          strokeWidth="2.2"
        />
        <path
          d="M16 22l4 4 8-8"
          stroke="#E11D48"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}
