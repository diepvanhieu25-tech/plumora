import { useState } from 'react'
import { ArrowRight, CheckCircle2, Clock, Compass, Target } from 'lucide-react'
import { apiPutLearningPath } from '../../api'
import type { SeGoalBlueprint } from '../../types'

interface ColdStartGoalWizardProps {
  blueprints: SeGoalBlueprint[]
  onStartDiagnostic: (domainSlug: string) => void
  onOpenRoadmap: (domainSlug: string) => void
}

const WEEKLY_PRESETS = [
  { minutes: 120, label: '2 giờ/tuần' },
  { minutes: 240, label: '4 giờ/tuần' },
  { minutes: 420, label: '7 giờ/tuần' },
]

export function ColdStartGoalWizard({
  blueprints,
  onStartDiagnostic,
  onOpenRoadmap,
}: ColdStartGoalWizardProps) {
  const [selectedSlug, setSelectedSlug] = useState<string>(blueprints[0]?.slug ?? '')
  const [weeklyMinutes, setWeeklyMinutes] = useState<number>(240)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (blueprints.length === 0) return null

  const activeBp = blueprints.find((b) => b.slug === selectedSlug) ?? blueprints[0]

  async function handleApply(nextAction: 'diagnostic' | 'roadmap') {
    if (!activeBp || saving) return
    setSaving(true)
    setError(null)
    try {
      await apiPutLearningPath(activeBp.primary_domain_slug, {
        goal_type: 'target_concept',
        goal_blueprint_slug: activeBp.slug,
        target_concept_slugs: activeBp.goal_nodes,
        weekly_minutes: weeklyMinutes,
      })
      if (nextAction === 'diagnostic') {
        onStartDiagnostic(activeBp.primary_domain_slug)
      } else {
        onOpenRoadmap(activeBp.primary_domain_slug)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể khởi tạo lộ trình mục tiêu')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      data-testid="cold-start-goal-wizard"
      className="bg-white rounded-xl p-5 sm:p-6 border border-outline-variant space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container text-xs font-medium">
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Khởi tạo lộ trình kỹ sư phần mềm (Cold-Start Goal)</span>
          </div>
          <h2 className="text-base sm:text-lg font-headline font-semibold text-on-surface">
            Chọn mục tiêu nghề nghiệp SE · Lọc đồ thị kiến thức
          </h2>
          <p className="text-xs text-on-surface-variant max-w-2xl">
            Thay vì tự chọn rời rạc từng môn, hãy chọn mục tiêu hệ thống bạn muốn làm chủ. Plumora sẽ trích xuất nhánh tiên quyết tối ưu và đề xuất bài định vị đầu vào phù hợp.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {WEEKLY_PRESETS.map((p) => (
            <button
              key={p.minutes}
              type="button"
              onClick={() => setWeeklyMinutes(p.minutes)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                weeklyMinutes === p.minutes
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container-low text-on-surface-variant border-outline-variant/60 hover:bg-surface-container'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
        {blueprints.map((bp) => {
          const isSelected = bp.slug === activeBp.slug
          return (
            <button
              key={bp.slug}
              type="button"
              onClick={() => setSelectedSlug(bp.slug)}
              data-testid={`goal-blueprint-${bp.slug}`}
              className={`text-left p-3.5 rounded-xl border transition-colors duration-150 cursor-pointer flex flex-col justify-between gap-2.5 ${
                isSelected
                  ? 'bg-primary-container/35 border-2 border-primary'
                  : 'bg-surface-container-low border-outline-variant hover:border-primary/40'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <Target
                    className={`w-4 h-4 shrink-0 ${isSelected ? 'text-primary' : 'text-outline'}`}
                    aria-hidden="true"
                  />
                  {isSelected && (
                    <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  )}
                </div>
                <p className="text-xs font-headline font-bold text-on-surface leading-snug">
                  {bp.title}
                </p>
                <p className="text-[11px] text-on-surface-variant line-clamp-2 leading-relaxed">
                  {bp.description}
                </p>
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono text-on-surface-variant pt-1.5 border-t border-outline-variant/30">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" aria-hidden="true" />
                  {Math.round(bp.default_weekly_minutes / 60)}h/tuần
                </span>
                <span>{bp.goal_nodes.length} đích</span>
              </div>
            </button>
          )
        })}
      </div>

      {error && <p className="text-xs text-error font-medium">{error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-surface-container">
        <p className="text-xs text-on-surface-variant">
          Cụm khởi điểm đề xuất:{' '}
          <strong className="text-on-surface">
            {activeBp.path_mode === 'se_adaptive' || activeBp.slug === 'fresher-se-core'
              ? 'SE Toàn diện · 5 cụm (Adaptive)'
              : activeBp.primary_domain_slug}
          </strong>{' '}
          • Mục tiêu:{' '}
          <strong className="text-primary">{activeBp.title}</strong>
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleApply('roadmap')}
            data-testid="wizard-open-roadmap-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Compass className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>Mở Lộ trình ngay</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleApply('diagnostic')}
            data-testid="wizard-start-diagnostic-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
          >
            <span>{saving ? 'Đang thiết lập...' : 'Chẩn đoán Năng lực Đầu vào'}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  )
}
