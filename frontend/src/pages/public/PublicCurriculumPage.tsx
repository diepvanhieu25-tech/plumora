import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Layers,
  Link2,
  Terminal,
} from 'lucide-react'
import { useRef, useState } from 'react'
import {
  PLAYBOOK_FIVE_SECTIONS,
  SHOWCASE_DOMAINS,
  TIER_LABELS,
} from '../../data/publicShowcaseData'
import type { ShowcaseDomain } from '../../data/publicShowcaseData'
import { useStaggerGrid } from '../../hooks/useMotion'

interface PublicCurriculumPageProps {
  onNavigatePath: (path: string) => void
}

export function PublicCurriculumPage({ onNavigatePath }: PublicCurriculumPageProps) {
  const [selectedSlug, setSelectedSlug] = useState<ShowcaseDomain['slug']>('backend')
  const gridRef = useRef<HTMLDivElement | null>(null)
  const activeDomain =
    SHOWCASE_DOMAINS.find((d) => d.slug === selectedSlug) ?? SHOWCASE_DOMAINS[0]

  useStaggerGrid(gridRef, '[data-stagger-card]', [selectedSlug])

  const tiers: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4]

  return (
    <div
      data-testid="pub03-curriculum-page"
      className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 space-y-14"
    >
      {/* Editorial Header */}
      <header className="max-w-3xl space-y-4">
        <p className="text-xs font-mono font-medium text-primary">
          Đồ thị tri thức đa lĩnh vực · 5 cụm SE
        </p>
        <h1 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-on-surface leading-[1.12]">
          5 Cụm Kỹ sư Phần mềm · 33 Khái niệm Liên thông
        </h1>
        <p className="text-base text-on-surface-variant leading-relaxed">
          Mỗi lĩnh vực được tổ chức thành Đồ thị có hướng không chu trình (DAG) gồm 4 tầng từ nền tảng đến sản xuất. Các khái niệm cốt lõi (Mạng, HTTP, REST API, SQL, Redis, Bảo mật) được đồng bộ tự động xuyên suốt các cụm ngành.
        </p>
      </header>

      {/* Interactive Domain Underline Tabs */}
      <section className="space-y-6">
        <div
          role="tablist"
          aria-label="Chọn lĩnh vực học tập"
          className="flex flex-wrap border-b border-outline-variant gap-1"
        >
          {SHOWCASE_DOMAINS.map((domain) => {
            const isActive = domain.slug === activeDomain.slug
            return (
              <button
                key={domain.slug}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`pub-curriculum-tab-${domain.slug}`}
                onClick={() => setSelectedSlug(domain.slug)}
                className={`px-4 py-3 min-h-[44px] text-sm font-semibold border-b-2 transition-colors cursor-pointer -mb-px ${
                  isActive
                    ? 'border-primary text-primary'
                    : 'border-transparent text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {domain.shortLabel}
              </button>
            )
          })}
        </div>

        {/* Active Domain Overview */}
        <div className="rounded-xl bg-surface-bright border border-outline-variant p-6 sm:p-8 space-y-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-outline-variant">
            <div className="space-y-1.5 max-w-2xl">
              <h2 className="font-editorial text-2xl font-semibold text-on-surface">
                {activeDomain.title}
              </h2>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                {activeDomain.summary}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-container-low border border-outline-variant text-xs font-mono font-semibold text-on-surface tabular-nums">
                <Layers className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                <span>{activeDomain.nodeCount} khái niệm</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-container-low border border-outline-variant text-xs font-mono font-semibold text-on-surface">
                <Terminal className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
                <span>Sandbox: {activeDomain.sandboxLanguages}</span>
              </span>
            </div>
          </div>

          {/* 4-Tier DAG Preview */}
          <div ref={gridRef} className="space-y-8">
            {tiers.map((tier) => {
              const tierNodes = activeDomain.nodes.filter((n) => n.tier === tier)
              if (tierNodes.length === 0) return null
              return (
                <div key={tier} className="space-y-3">
                  <div className="text-xs font-mono font-medium text-primary">
                    {TIER_LABELS[tier]}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {tierNodes.map((node) => (
                      <div
                        key={node.slug}
                        data-stagger-card
                        className="rounded-lg bg-background border border-outline-variant p-4 space-y-2.5 flex flex-col justify-between hover:border-primary/45 transition-colors"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono font-semibold text-on-surface-variant">
                              {node.slug}
                            </span>
                            {node.isShared && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-container-low border border-outline-variant text-on-surface-variant text-[11px] font-medium">
                                <Link2 className="w-3 h-3 text-shared-text" aria-hidden="true" />
                                <span>Liên thông</span>
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-semibold text-on-surface leading-snug">
                            {node.title}
                          </h3>
                        </div>
                        <div className="pt-2 border-t border-outline-variant text-xs text-outline font-mono">
                          {node.prerequisites.length === 0
                            ? 'Tiên quyết: Nút gốc (Mở sẵn)'
                            : `Tiên quyết: ${node.prerequisites.join(', ')}`}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Playbook 5 Parts & Dual-Pillar Mastery */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl bg-surface-bright border border-outline-variant p-6 sm:p-7 space-y-5">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-primary" aria-hidden="true" />
            <h2 className="font-editorial text-xl sm:text-2xl font-semibold text-on-surface">
              Cấu trúc Playbook 5 Phần chuẩn hóa
            </h2>
          </div>
          <div className="divide-y divide-outline-variant border-t border-outline-variant">
            {PLAYBOOK_FIVE_SECTIONS.map((sec) => (
              <div
                key={sec.index}
                className="flex items-start gap-4 py-3.5"
              >
                <span className="text-xs font-mono font-semibold text-primary pt-0.5 shrink-0">
                  {sec.index}
                </span>
                <div className="space-y-0.5 min-w-0">
                  <div className="text-sm font-semibold text-on-surface">{sec.title}</div>
                  <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                    {sec.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl bg-surface-bright border border-outline-variant p-6 sm:p-7 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-primary" aria-hidden="true" />
              <h2 className="font-editorial text-xl sm:text-2xl font-semibold text-on-surface">
                Chuẩn Thông thạo Kép (1.00 Mastery)
              </h2>
            </div>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              Để chống học tủ hoặc chỉ đọc lướt lý thuyết, hệ thống áp dụng bất biến tuần tự <span className="font-mono text-xs text-on-surface">INV-SEQ-01..04</span>:
            </p>
            <ul className="space-y-3 text-sm text-on-surface-variant">
              <li className="p-4 rounded-lg bg-surface-container-low/60 border border-outline-variant border-l-[3px] border-l-secondary">
                <div className="font-semibold text-on-surface text-xs mb-1">
                  Trụ cột 1 · Đào sâu 5 tầng (&gt;= 0.75)
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Vượt qua Tầng 3–5 để đạt mức 0.75 Deep Understanding và mở khóa các khái niệm tầng sau trên DAG.
                </p>
              </li>
              <li className="p-4 rounded-lg bg-surface-container-low/60 border border-outline-variant border-l-[3px] border-l-primary">
                <div className="font-semibold text-on-surface text-xs mb-1">
                  Trụ cột 2 · Code Sandbox (100% kiểm thử)
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Hoàn thành bài tập thực hành chạy trong môi trường cô lập để chốt mức thông thạo tối đa 1.00 Mastery.
                </p>
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => onNavigatePath('/register')}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-lg bg-primary hover:bg-primary-dim text-on-primary text-sm font-semibold transition-colors cursor-pointer"
          >
            <span>Khám phá lộ trình của bạn</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  )
}
