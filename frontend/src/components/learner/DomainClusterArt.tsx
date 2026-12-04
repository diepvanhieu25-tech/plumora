interface DomainClusterArtProps {
  slug: string
}

/** Crisp color-rich icon badge per SE cluster (Botanical Vitality v8.0: vibrant Sprout & Water strokes). */
export function DomainClusterArt({ slug }: DomainClusterArtProps) {
  if (slug === 'backend') {
    return (
      <div
        aria-hidden="true"
        className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0D7AE0] to-[#085AB0] text-white shadow-[0_8px_18px_-8px_rgba(13,122,224,0.55)] flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="12" cy="5" rx="8" ry="3" />
          <path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
          <path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
        </svg>
      </div>
    )
  }

  if (slug === 'frontend') {
    return (
      <div
        aria-hidden="true"
        className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#1FA356] to-[#137C3F] text-white shadow-[0_8px_18px_-8px_rgba(31,163,86,0.55)] flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <path d="M9 4v16M3 9h18" />
        </svg>
      </div>
    )
  }

  if (slug === 'devops') {
    return (
      <div
        aria-hidden="true"
        className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0891B2] to-[#0E6A85] text-white shadow-[0_8px_18px_-8px_rgba(8,145,178,0.55)] flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l7 4v10l-7 4-7-4V7l7-4z" />
          <path d="M12 12l7-4M12 12v9M12 12L5 8" />
        </svg>
      </div>
    )
  }

  if (slug === 'data_engineering') {
    return (
      <div
        aria-hidden="true"
        className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#28B857] to-[#0D7AE0] text-white shadow-[0_8px_18px_-8px_rgba(36,145,84,0.5)] flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="6" cy="12" r="2.5" />
          <circle cx="18" cy="6" r="2.5" />
          <circle cx="18" cy="18" r="2.5" />
          <path d="M8.3 10.9L15.7 7.1M8.3 13.1l7.4 3.8" />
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
