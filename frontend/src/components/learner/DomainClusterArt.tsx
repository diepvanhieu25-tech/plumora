interface DomainClusterArtProps {
  slug: string
}

/** Distinct SE specialty icon badge per domain (server/API, UI window, CI/CD container, ETL warehouse, QA shield). */
export function DomainClusterArt({ slug }: DomainClusterArtProps) {
  if (slug === 'backend') {
    return (
      <div
        aria-hidden="true"
        className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0D7AE0] to-[#075985] text-white shadow-[0_8px_18px_-8px_rgba(13,122,224,0.55)] flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="6" rx="1.5" />
          <rect x="3" y="14" width="18" height="6" rx="1.5" />
          <path d="M7 7h.01M7 17h.01M11 7h6M11 17h6" />
        </svg>
      </div>
    )
  }

  if (slug === 'frontend') {
    return (
      <div
        aria-hidden="true"
        className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#1FA356] to-[#15803D] text-white shadow-[0_8px_18px_-8px_rgba(31,163,86,0.55)] flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2.5" y="4" width="19" height="16" rx="2.5" />
          <path d="M2.5 9h19M9.5 14l-2-1.5 2-1.5M14.5 11l2 1.5-2 1.5" />
        </svg>
      </div>
    )
  }

  if (slug === 'devops') {
    return (
      <div
        aria-hidden="true"
        className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#334155] to-[#0F172A] text-white shadow-[0_8px_18px_-8px_rgba(15,23,42,0.55)] flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 12a8 8 0 0 1 13.7-5.6L19 8" />
          <path d="M20 12a8 8 0 0 1-13.7 5.6L5 16" />
          <path d="M19 4v4h-4M5 20v-4h4" />
        </svg>
      </div>
    )
  }

  if (slug === 'data_engineering') {
    return (
      <div
        aria-hidden="true"
        className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0D9488] to-[#0F766E] text-white shadow-[0_8px_18px_-8px_rgba(13,148,136,0.55)] flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="12" cy="5.5" rx="7.5" ry="2.5" />
          <path d="M4.5 5.5v6.5c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5V5.5" />
          <path d="M4.5 12v6.5c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5V12" />
        </svg>
      </div>
    )
  }

  return (
    <div
      aria-hidden="true"
      className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#D97706] to-[#B45309] text-white shadow-[0_8px_18px_-8px_rgba(217,119,6,0.5)] flex items-center justify-center shrink-0"
    >
      <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3l7 3.5v5c0 4.5-3 8.2-7 9.5-4-1.3-7-5-7-9.5v-5L12 3z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    </div>
  )
}
