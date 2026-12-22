import { useState } from 'react'
import { Compass } from 'lucide-react'
import { apiPutLearningPath } from '../../api'
import type { SeGoalBlueprint } from '../../types'
import { getClusterDisplayName } from '../../utils/learningUiFormatters'
import { SlideActionButton } from '../ui/SlideActionButton'
import { BlueprintCard } from './BlueprintCard'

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
      className="pl-bento-shell p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full pl-ai-surface text-xs font-semibold">
            <Compass className="w-3.5 h-3.5 text-ai-ink" aria-hidden="true" />
            <span>Khởi tạo lộ trình kỹ sư phần mềm</span>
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
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                weeklyMinutes === p.minutes
                  ? 'bg-brand text-on-brand border-brand'
                  : 'bg-surface-container-low text-on-surface-variant border-outline-variant/70 hover:border-brand/40'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {blueprints.map((bp) => (
          <BlueprintCard
            key={bp.slug}
            variant="compact"
            blueprint={bp}
            selected={bp.slug === activeBp.slug}
            onSelect={() => setSelectedSlug(bp.slug)}
          />
        ))}
      </div>

      {error && <p className="text-xs text-error font-medium">{error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-surface-container">
        <p className="text-xs text-on-surface-variant">
          Cụm khởi điểm đề xuất:{' '}
          <strong className="text-on-surface">
            {activeBp.path_mode === 'se_adaptive' || activeBp.slug === 'fresher-se-core'
              ? 'SE Toàn diện · 5 cụm'
              : getClusterDisplayName(activeBp.primary_domain_slug)}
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
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-bright border border-outline-variant hover:border-brand text-on-surface text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
          >
            <Compass className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>Mở Lộ trình ngay</span>
          </button>
          <SlideActionButton
            disabled={saving}
            onClick={() => void handleApply('diagnostic')}
            testId="wizard-start-diagnostic-btn"
            className="px-5 py-2.5 text-xs"
          >
            {saving ? 'Đang thiết lập...' : 'Chẩn đoán Năng lực Đầu vào'}
          </SlideActionButton>
        </div>
      </div>
    </section>
  )
}
