import { useEffect, useRef, useState } from 'react'
import { BookOpen, Check } from 'lucide-react'

export interface PlaybookTocSection {
  id: string
  num: string
  title: string
}

interface PlaybookTocCardProps {
  conceptSlug: string
  sections: PlaybookTocSection[]
}

const ACTIVE_SECTION_OFFSET_PX = 140
const BOTTOM_THRESHOLD_PX = 48

export function PlaybookTocCard({ conceptSlug, sections }: PlaybookTocCardProps) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [progressPct, setProgressPct] = useState(0)
  const [atBottom, setAtBottom] = useState(false)
  const sectionsRef = useRef(sections)
  sectionsRef.current = sections
  const sectionCount = sections.length

  useEffect(() => {
    setActiveIndex(0)
    setProgressPct(0)
    setAtBottom(false)
    if (sectionCount === 0) return

    const updateScrollSpy = () => {
      const currentSections = sectionsRef.current
      const doc = document.documentElement
      const scrollable = Math.max(0, doc.scrollHeight - window.innerHeight)
      const scrollY = Math.max(0, window.scrollY)
      const rawPct = scrollable > 0 ? Math.min(1, scrollY / scrollable) : 0
      const reachedBottom = scrollable > 0 && scrollY >= scrollable - BOTTOM_THRESHOLD_PX

      let nextActive = 0
      if (reachedBottom) {
        nextActive = currentSections.length - 1
      } else if (scrollY > 8) {
        currentSections.forEach((sec, idx) => {
          const el = document.getElementById(sec.id)
          if (el && el.getBoundingClientRect().top <= ACTIVE_SECTION_OFFSET_PX) {
            nextActive = idx
          }
        })
      }

      setAtBottom(reachedBottom)
      setActiveIndex(nextActive)
      setProgressPct(reachedBottom ? 100 : Math.round(rawPct * 100))
    }

    updateScrollSpy()
    window.addEventListener('scroll', updateScrollSpy, { passive: true })
    window.addEventListener('resize', updateScrollSpy)
    return () => {
      window.removeEventListener('scroll', updateScrollSpy)
      window.removeEventListener('resize', updateScrollSpy)
    }
  }, [conceptSlug, sectionCount])

  if (sections.length === 0) return null

  const completedCount = atBottom ? sections.length : Math.min(activeIndex + 1, sections.length)
  const barWidthPct = progressPct > 0 ? Math.max(progressPct, 4) : 0

  return (
    <nav
      aria-label="Mục lục Playbook"
      data-testid="playbook-toc"
      className="pl-bento-card p-4 space-y-3"
    >
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-xs font-headline font-semibold text-on-surface truncate">
              Mục lục Playbook
            </h2>
          </div>
          <span
            data-testid="playbook-toc-progress-label"
            className="font-mono text-[11px] font-semibold text-brand tabular-nums shrink-0"
          >
            {completedCount}/{sections.length} phần · {progressPct}%
          </span>
        </div>

        <div
          role="progressbar"
          aria-label="Tiến độ đọc bài lý thuyết"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          data-testid="playbook-toc-progress-bar"
          className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden"
        >
          <div
            className="h-full rounded-full bg-brand transition-[width] duration-200 ease-out"
            style={{ width: `${barWidthPct}%` }}
          />
        </div>
      </div>

      <ol className="relative space-y-1">
        {sections.map((sec, idx) => {
          const isPassed = atBottom || idx < activeIndex
          const isActive = !atBottom && idx === activeIndex
          const state = isPassed ? 'passed' : isActive ? 'active' : 'upcoming'
          const isLast = idx === sections.length - 1

          return (
            <li key={sec.id} className="relative">
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={`absolute left-[19px] top-6 bottom-[-4px] w-px transition-colors duration-200 ${
                    isPassed ? 'bg-brand/45' : 'bg-outline-variant'
                  }`}
                />
              )}
              <a
                href={`#${sec.id}`}
                data-testid={`playbook-toc-item-${sec.num}`}
                data-state={state}
                aria-current={isActive ? 'location' : undefined}
                onClick={(e) => {
                  const target = document.getElementById(sec.id)
                  if (target) {
                    e.preventDefault()
                    target.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                }}
                className={`relative flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs transition-colors duration-150 ${
                  isActive
                    ? 'bg-primary-container/60 text-brand font-semibold'
                    : isPassed
                      ? 'text-on-surface hover:bg-surface-container-low hover:text-brand font-medium'
                      : 'text-on-surface-variant hover:bg-surface-container-low hover:text-brand font-medium'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full font-mono text-[10px] font-bold flex items-center justify-center shrink-0 transition-colors duration-200 ${
                    isPassed
                      ? 'bg-brand text-on-brand'
                      : isActive
                        ? 'bg-brand text-on-brand ring-4 ring-primary-container'
                        : 'bg-surface-container-low text-outline border border-outline-variant'
                  }`}
                >
                  {isPassed ? (
                    <Check className="w-3 h-3" strokeWidth={2.75} aria-hidden="true" />
                  ) : (
                    sec.num
                  )}
                </span>
                <span className="truncate">{sec.title}</span>
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
