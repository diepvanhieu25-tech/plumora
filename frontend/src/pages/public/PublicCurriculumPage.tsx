import { ArrowRight, CheckCircle2, Droplets, GitMerge, Sprout } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  CAREER_TRACKS,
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

  useLandingChoreography(pageRef)
  useStaggerGrid(gridRef, '[data-stagger-card]', [selectedSlug])

  return (
    <div
      ref={pageRef}
      data-testid="pub03-curriculum-page"
      className="w-full"
    >
      {/* Header */}
      <section className="bg-background border-b border-outline-variant py-14 lg:py-18">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 max-w-3xl space-y-4">
          <div
            data-anim="hero-stagger"
            className="inline-flex items-center gap-2 text-xs font-medium text-primary"
          >
            <Sprout className="w-4 h-4" aria-hidden="true" />
            <span>Bản đồ trưởng thành 5 hướng nghề nghiệp</span>
          </div>
          <h1
            data-anim="hero-stagger"
            className="text-3xl sm:text-5xl font-semibold tracking-tight text-on-surface leading-[1.12]"
          >
            Chọn hướng đi bạn muốn theo đuổi,{' '}
            <span className="font-editorial italic font-normal text-secondary">
              lớn lên từ nền tảng chung.
            </span>
          </h1>
          <p
            data-anim="hero-stagger"
            className="text-base sm:text-[17px] text-on-surface-variant leading-relaxed max-w-2xl"
          >
            Năm chuyên ngành kỹ sư phần mềm không đứng tách rời nhau. Những kiến thức gốc rễ khi đã nắm vững sẽ tự động nối mạch sang các hướng đi khác, giúp bạn mở rộng nghề nghiệp mà không phải học lại từ đầu.
          </p>
        </div>
      </section>

      {/* Interactive 5 Career Tracks */}
      <section className="bg-surface-bright border-b border-outline-variant py-14 lg:py-16">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div
            role="tablist"
            aria-label="Chọn hướng nghề nghiệp"
            className="inline-flex flex-wrap p-1.5 rounded-full bg-surface-container-low gap-1"
          >
            {CAREER_TRACKS.map((track) => {
              const isActive = track.slug === activeTrack.slug
              return (
                <button
                  key={track.slug}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`pub-curriculum-tab-${track.slug}`}
                  onClick={() => setSelectedSlug(track.slug)}
                  className={`px-4 py-2 min-h-[40px] rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#103325] text-white shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {track.shortLabel}
                </button>
              )
            })}
          </div>

          <div className="pl-surface-card p-6 sm:p-8 space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-outline-variant">
              <div className="space-y-1.5 max-w-2xl">
                <h2 className="text-2xl font-semibold text-on-surface">
                  {activeTrack.title}
                </h2>
                <p className="text-sm text-on-surface-variant leading-relaxed">
                  {activeTrack.summary}
                </p>
              </div>
              <div className="rounded-xl bg-primary-container/80 border border-primary-fixed px-4 py-3 text-xs text-on-primary-container max-w-sm">
                <span className="font-semibold block mb-0.5">Đích đến của lộ trình</span>
                <span>{activeTrack.outcome}</span>
              </div>
            </div>

            {/* 4 Growth Stages */}
            <div ref={gridRef} className="space-y-8">
              {activeTrack.stages.map((st, sIdx) => (
                <div key={st.stage} className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-medium">
                    <span
                      className={`px-2 py-0.5 rounded font-mono font-semibold ${
                        sIdx < 2
                          ? 'bg-secondary-container text-on-secondary-container'
                          : 'bg-primary-container text-on-primary-container'
                      }`}
                    >
                      {st.stage}
                    </span>
                    <span className="text-on-surface font-semibold">{st.name}</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {st.concepts.map((c) => (
                      <div
                        key={c.title}
                        data-stagger-card
                        className="rounded-2xl bg-surface-container-low/60 p-4 space-y-2.5 flex flex-col justify-between hover:bg-secondary-container/40 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-on-surface leading-snug">
                            {c.title}
                          </h3>
                          {c.shared && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-secondary-container border border-secondary-fixed text-on-secondary-container text-[11px] font-medium shrink-0">
                              <GitMerge className="w-3 h-3 text-secondary" aria-hidden="true" />
                              <span>Liên thông</span>
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-on-surface-variant leading-relaxed">
                          {c.focus}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Cross-Track Knowledge Bridges */}
      <section className="bg-obsidian text-obsidian-ink border-b border-obsidian-border py-16 lg:py-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div data-anim="reveal" className="lg:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-obsidian-accent">
              <Droplets className="w-4 h-4" aria-hidden="true" />
              <span>Học một lần, mở khóa nhiều hướng đi</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold leading-tight">
              Kiến thức liên thông xuyên suốt các chuyên ngành
            </h2>
            <p className="text-sm text-obsidian-muted leading-relaxed">
              Khi bạn làm chủ một khái niệm nền tảng ở Backend, hệ thống tự động ghi nhận phần năng lực tương ứng khi bạn khám phá Frontend, DevOps hay Kiểm thử. Chọn một chủ đề gốc bên cạnh để xem những hướng đi được hưởng lợi.
            </p>
          </div>

          <div
            data-anim="reveal"
            className="lg:col-span-7 rounded-2xl bg-obsidian-surface border border-obsidian-border p-6 space-y-5"
          >
            <div className="flex flex-wrap gap-2">
              {SHARED_BRIDGE_TOPICS.map((topic) => {
                const selected = topic.id === activeBridge.id
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => setBridgeId(topic.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#0E6BA8] border-[#38BDF8] text-white font-semibold'
                        : 'bg-obsidian/50 border-obsidian-border text-obsidian-muted hover:text-obsidian-ink'
                    }`}
                  >
                    {topic.label}
                  </button>
                )
              })}
            </div>

            <p className="text-sm text-obsidian-ink/90 leading-relaxed">
              {activeBridge.note}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {CAREER_TRACKS.map((t) => {
                const connected = (activeBridge.tracks as readonly string[]).includes(t.shortLabel)
                return (
                  <div
                    key={t.slug}
                    className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center gap-2 transition-colors ${
                      connected
                        ? 'bg-[#114B29]/70 border-[#6EE7B7] text-[#EEF6F2] font-semibold'
                        : 'bg-obsidian/40 border-obsidian-border text-obsidian-muted opacity-55'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        connected ? 'text-[#6EE7B7]' : 'text-obsidian-muted'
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
      </section>

      {/* Bottom Invitation */}
      <section className="bg-background py-14">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-semibold text-on-surface">
              Chưa chắc mình hợp với hướng nghề nào nhất?
            </h2>
            <p className="text-sm text-on-surface-variant">
              Bài khám phá đầu vào 2 bước sẽ giúp bạn tìm ra lộ trình phù hợp chỉ trong 3 phút.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigatePath('/register')}
            className="inline-flex items-center gap-2.5 pl-6 pr-2 py-2 min-h-[46px] rounded-full bg-[#103325] hover:bg-[#174633] text-white text-sm font-semibold transition-colors cursor-pointer shrink-0"
          >
            <span>Làm bài khám phá đầu vào</span>
            <span className="w-7 h-7 rounded-full bg-[#4FD165] text-[#0A2518] flex items-center justify-center">
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </button>
        </div>
      </section>
    </div>
  )
}
