import { ArrowRight, CheckCircle2, GitMerge } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  CAREER_TRACKS,
  FRESHER_CORE_TRACK,
  LAB_KIND_LABELS,
  SHARED_BRIDGE_TOPICS,
  type CareerTrackStory,
} from '../../data/publicStoryData'
import { useLandingChoreography, useStaggerGrid } from '../../hooks/useMotion'

interface PublicCurriculumPageProps {
  onNavigatePath: (path: string) => void
}

export function PublicCurriculumPage({ onNavigatePath }: PublicCurriculumPageProps) {
  const [selectedSlug, setSelectedSlug] = useState<CareerTrackStory['slug']>('backend')
  const [bridgeId, setBridgeId] = useState<string>(SHARED_BRIDGE_TOPICS[0].id)
  const pageRef = useRef<HTMLDivElement | null>(null)
  const gridRef = useRef<HTMLDivElement | null>(null)

  const activeTrack =
    CAREER_TRACKS.find((t) => t.slug === selectedSlug) ?? CAREER_TRACKS[0]
  const activeBridge =
    SHARED_BRIDGE_TOPICS.find((b) => b.id === bridgeId) ?? SHARED_BRIDGE_TOPICS[0]
  const activeConceptCount = activeTrack.stages.reduce((acc, st) => acc + st.concepts.length, 0)

  useLandingChoreography(pageRef)
  useStaggerGrid(gridRef, '[data-stagger-card]', [selectedSlug])

  return (
    <div
      ref={pageRef}
      data-testid="pub03-curriculum-page"
      className="w-full"
    >
      {/* Nightly Woods Editorial Header + Fresher SE Core Band */}
      <section className="bg-pub-woods text-pub-paper border-b border-pub-genever/50 py-14 lg:py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-3xl space-y-4">
            <p data-anim="hero-stagger" className="text-sm font-medium text-pub-cricket">
              Bản đồ 33 khái niệm cốt lõi · 5 chuyên ngành &amp; Fresher SE Core
            </p>
            <h1
              data-anim="hero-stagger"
              className="text-3xl sm:text-5xl font-semibold tracking-tight text-pub-paper leading-[1.12]"
            >
              Chọn hướng đi bạn muốn theo đuổi, lớn lên từ nền tảng chung.
            </h1>
            <p
              data-anim="hero-stagger"
              className="text-base text-pub-eggs/85 leading-relaxed max-w-2xl"
            >
              Năm chuyên ngành Kỹ sư Phần mềm dùng chung 6 chủ đề Lõi. Khi đã làm chủ một chủ đề nền tảng, tiến độ tự động mở khóa sang các hướng nghề nghiệp liên quan.
            </p>
          </div>

          <div
            data-anim="hero-stagger"
            className="rounded-2xl border border-pub-genever/70 bg-pub-zucchini/60 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="space-y-1.5 max-w-2xl">
              <div className="text-xs font-mono font-semibold text-pub-cricket">
                Lộ trình thứ 6 · Đa chuyên ngành thích ứng
              </div>
              <h2 className="text-lg font-semibold text-pub-paper">{FRESHER_CORE_TRACK.title}</h2>
              <p className="text-sm text-pub-eggs/85 leading-relaxed">
                {FRESHER_CORE_TRACK.summary}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              {FRESHER_CORE_TRACK.highlights.map((item) => (
                <span
                  key={item}
                  className="px-3 py-1.5 rounded-lg bg-pub-woods/70 border border-pub-genever/65 text-xs font-medium text-pub-eggs"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Clean Editorial Underline Tab Bar + 4-Tier Concept Grid */}
      <section className="bg-pub-paper border-b border-outline-variant py-14 lg:py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div
            role="tablist"
            aria-label="Chọn hướng nghề nghiệp"
            className="flex items-center gap-6 border-b border-outline-variant overflow-x-auto max-w-full"
          >
            {CAREER_TRACKS.map((track) => {
              const isActive = track.slug === activeTrack.slug
              const count = track.stages.reduce((acc, st) => acc + st.concepts.length, 0)
              return (
                <button
                  key={track.slug}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`pub-curriculum-tab-${track.slug}`}
                  onClick={() => setSelectedSlug(track.slug)}
                  className={`inline-flex items-center gap-2 py-3 text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-pub-zucchini text-on-surface font-semibold'
                      : 'border-transparent text-pub-ink-muted font-medium hover:text-on-surface'
                  }`}
                >
                  <span>{track.shortLabel}</span>
                  <span className="font-mono text-xs text-pub-genever tabular-nums">
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="lg:min-h-[820px] rounded-2xl border border-outline-variant bg-surface-bright shadow-xs p-5 sm:p-8 space-y-8">
            <div className="lg:min-h-[118px] flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-outline-variant">
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-semibold text-pub-genever">
                  <span>{activeTrack.shortLabel} · {activeConceptCount} chủ đề</span>
                  <span className="text-outline">·</span>
                  <span>{activeTrack.labSummary}</span>
                </div>
                <h2 className="text-2xl font-semibold text-on-surface">
                  {activeTrack.title}
                </h2>
                <p className="text-sm text-pub-ink-muted leading-relaxed">
                  {activeTrack.summary}
                </p>
              </div>
              <div className="rounded-xl bg-pub-stone border border-outline-variant px-4 py-3 text-xs text-on-surface max-w-sm">
                <span className="font-semibold block mb-0.5 text-pub-zucchini">
                  Đích đến của lộ trình
                </span>
                <span>{activeTrack.outcome}</span>
              </div>
            </div>

            {/* 4 Growth Tiers */}
            <div ref={gridRef} className="space-y-8">
              {activeTrack.stages.map((st, sIdx) => (
                <div key={st.stage} className="space-y-3">
                  <div className="flex items-center gap-2.5 text-xs">
                    <span
                      className={`px-2.5 py-0.5 rounded-md font-mono font-semibold border ${
                        sIdx < 2
                          ? 'bg-pub-stone border-outline-variant text-on-surface'
                          : 'bg-pub-eggs border-pub-watercolour text-pub-woods'
                      }`}
                    >
                      {st.stage}
                    </span>
                    <span className="text-on-surface font-semibold text-sm">{st.name}</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {st.concepts.map((c) => (
                      <div
                        key={c.title}
                        data-stagger-card
                        className="pl-card-lift rounded-xl border border-outline-variant bg-pub-stone/70 p-4 space-y-3 flex flex-col justify-between"
                      >
                        <div className="space-y-1.5">
                          <h3 className="text-sm font-semibold text-on-surface leading-snug">
                            {c.title}
                          </h3>
                          <p className="text-xs text-pub-ink-muted leading-relaxed">
                            {c.focus}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                          <span className="font-mono font-medium text-pub-genever bg-surface-bright border border-outline-variant px-2 py-0.5 rounded-md">
                            {LAB_KIND_LABELS[c.labType]}
                          </span>
                          {c.shared && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-pub-eggs border border-pub-watercolour text-pub-woods font-medium">
                              <GitMerge className="w-3 h-3 text-pub-zucchini" aria-hidden="true" />
                              <span>Liên thông</span>
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 6-Core-Spine Cross-Track Bridges */}
      <section className="bg-pub-woods text-pub-paper border-b border-pub-genever/50 py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div data-anim="reveal" className="lg:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-pub-cricket">
              <GitMerge className="w-4 h-4" aria-hidden="true" />
              <span>6 Chủ đề Lõi Liên thông (Core Spine)</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold leading-tight">
              Học một lần ở gốc rễ, mở khóa đồng thời nhiều chuyên ngành
            </h2>
            <p className="text-sm text-pub-eggs/85 leading-relaxed">
              Khi bạn làm chủ một chủ đề Lõi ở chuyên ngành đang học, hệ thống tự động đồng bộ phần năng lực tương ứng sang các hướng nghề nghiệp dùng chung nền tảng đó.
            </p>
          </div>

          <div
            data-anim="reveal"
            className="lg:col-span-7 min-h-[300px] rounded-2xl bg-pub-zucchini/55 border border-pub-genever/70 p-6 space-y-5"
          >
            <div className="flex flex-wrap gap-2">
              {SHARED_BRIDGE_TOPICS.map((topic) => {
                const selected = topic.id === activeBridge.id
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => setBridgeId(topic.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-pub-cricket border-pub-cricket text-pub-woods font-semibold'
                        : 'bg-pub-woods/70 border-pub-genever/70 text-pub-eggs/85 hover:text-pub-paper'
                    }`}
                  >
                    {topic.label}
                  </button>
                )
              })}
            </div>

            <div key={activeBridge.id} className="pl-step-enter space-y-4">
              <p className="min-h-[48px] text-sm text-pub-eggs leading-relaxed">
                {activeBridge.note}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {CAREER_TRACKS.map((t) => {
                  const connected = (activeBridge.tracks as readonly string[]).includes(t.shortLabel)
                  return (
                    <div
                      key={t.slug}
                      className={`px-3.5 py-2.5 rounded-lg border text-xs flex items-center gap-2 transition-colors ${
                        connected
                          ? 'bg-pub-woods border-pub-cricket text-pub-paper font-semibold'
                          : 'bg-pub-woods/55 border-pub-genever/55 text-pub-eggs/85'
                      }`}
                    >
                      <CheckCircle2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          connected ? 'text-pub-cricket' : 'text-pub-eggs/75'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{t.shortLabel}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Invitation */}
      <section className="bg-pub-stone border-t border-outline-variant py-14">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-semibold text-on-surface">
              Chưa chắc mình hợp với hướng nghề nào nhất?
            </h2>
            <p className="text-sm text-pub-ink-muted">
              Khảo sát đầu vào và định vị năng lực sẽ giúp bạn chọn đúng điểm khởi đầu chỉ trong vài phút.
            </p>
          </div>
          <button
            type="button"
            aria-label="Khám phá ngay"
            onClick={() => onNavigatePath('/register')}
            className="pl-btn-slide inline-flex items-center justify-center px-6 py-2.5 min-h-[44px] rounded-full bg-pub-zucchini hover:bg-pub-woods text-pub-paper text-sm font-semibold transition-colors cursor-pointer shrink-0"
          >
            <span className="pl-btn-slide-slot">
              <span className="pl-btn-slide-primary">
                <span>Khám phá ngay</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="pl-btn-slide-alt" aria-hidden="true">
                <ArrowRight className="w-4 h-4" />
              </span>
            </span>
          </button>
        </div>
      </section>
    </div>
  )
}
