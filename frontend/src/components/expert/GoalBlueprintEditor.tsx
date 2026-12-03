import { useState } from 'react'
import { Compass, Plus, Save } from 'lucide-react'
import type { ExpertGoalBlueprintItem, ExpertGoalBlueprintPayload } from '../../types/expert'

interface GoalBlueprintEditorProps {
  blueprints: ExpertGoalBlueprintItem[]
  availableConcepts: Array<{ slug: string; title: string }>
  currentDomainSlug: string
  onSaveBlueprint: (payload: ExpertGoalBlueprintPayload, isEdit: boolean) => Promise<void>
}

export function GoalBlueprintEditor({
  blueprints,
  availableConcepts,
  currentDomainSlug,
  onSaveBlueprint,
}: GoalBlueprintEditorProps) {
  const [editingSlug, setEditingSlug] = useState<string | null>(null)
  const [slug, setSlug] = useState('')
  const [title, setTitle] = useState('')
  const [targetRole, setTargetRole] = useState('Software Engineer')
  const [description, setDescription] = useState('')
  const [weeklyMinutes, setWeeklyMinutes] = useState(180)
  const [selectedGoals, setSelectedGoals] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const startCreate = () => {
    setEditingSlug(null)
    setSlug('')
    setTitle('')
    setTargetRole('Backend Engineer')
    setDescription('')
    setWeeklyMinutes(180)
    setSelectedGoals(availableConcepts.slice(0, 1).map((c) => c.slug))
  }

  const startEdit = (bp: ExpertGoalBlueprintItem) => {
    setEditingSlug(bp.slug)
    setSlug(bp.slug)
    setTitle(bp.title)
    setTargetRole(bp.target_role)
    setDescription(bp.description)
    setWeeklyMinutes(bp.default_weekly_minutes)
    setSelectedGoals(bp.goal_nodes)
  }

  const toggleGoal = (cSlug: string) => {
    setSelectedGoals((prev) =>
      prev.includes(cSlug) ? prev.filter((x) => x !== cSlug) : [...prev, cSlug],
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!slug.trim() || !title.trim() || selectedGoals.length === 0) return
    setSaving(true)
    try {
      await onSaveBlueprint(
        {
          slug: slug.trim(),
          title: title.trim(),
          description: description.trim(),
          target_role: targetRole.trim() || 'Software Engineer',
          primary_domain_slug: currentDomainSlug,
          goal_nodes: selectedGoals,
          default_weekly_minutes: weeklyMinutes,
          is_published: true,
        },
        editingSlug !== null,
      )
      startCreate()
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      className="rounded-xl border border-outline-variant bg-surface-bright p-5"
      data-testid="expert-goal-blueprint-editor"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/60 pb-3">
        <div className="flex items-center gap-2">
          <Compass className="h-5 w-5 text-secondary" />
          <div>
            <h3 className="text-base font-semibold text-on-surface">
              Khuôn mẫu mục tiêu SE (Goal Blueprints &amp; IS_GOAL_PATH)
            </h3>
            <p className="text-xs text-outline">
              Chọn các nút đích để hệ thống tự tính bao đóng tiên quyết tối thiểu cho GNN-PPO.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={startCreate}
          className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs font-medium text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Tạo mới
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-5">
          {blueprints.map((bp) => (
            <button
              key={bp.slug}
              type="button"
              onClick={() => startEdit(bp)}
              className={`w-full rounded-lg border p-3 text-left transition-colors duration-150 cursor-pointer ${
                editingSlug === bp.slug
                  ? 'border-primary bg-primary-container/35'
                  : 'border-outline-variant bg-background hover:border-primary/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-on-surface">{bp.title}</span>
                <span className="rounded-full bg-secondary-container px-2 py-0.5 text-[11px] font-medium text-secondary">
                  {bp.goal_subgraph_count} nút IS_GOAL_PATH
                </span>
              </div>
              <div className="mt-1 text-xs text-on-surface-variant">
                {bp.target_role} · {bp.default_weekly_minutes} phút/tuần
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {bp.goal_nodes.slice(0, 4).map((g) => (
                  <span
                    key={g}
                    className="rounded bg-surface-bright px-1.5 py-0.5 font-mono text-[10px] text-on-surface-variant border border-outline-variant"
                  >
                    {g}
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-outline-variant bg-background p-4 lg:col-span-7">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-on-surface-variant">
              Mã Blueprint (slug)
              <input
                type="text"
                value={slug}
                disabled={editingSlug !== null}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="vd: backend_scale_track"
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs text-on-surface disabled:bg-surface-container-low"
                required
              />
            </label>
            <label className="block text-xs font-medium text-on-surface-variant">
              Vai trò mục tiêu
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs text-on-surface"
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block text-xs font-medium text-on-surface-variant sm:col-span-2">
              Tên khuôn mẫu mục tiêu
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="vd: Backend System Design & Scale"
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs text-on-surface"
                required
              />
            </label>
            <label className="block text-xs font-medium text-on-surface-variant">
              Phút học / tuần
              <input
                type="number"
                min={30}
                max={2400}
                value={weeklyMinutes}
                onChange={(e) => setWeeklyMinutes(Number(e.target.value) || 180)}
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs text-on-surface"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-on-surface-variant">
            Mô tả ngắn
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs text-on-surface"
            />
          </label>

          <div>
            <div className="mb-1.5 text-xs font-medium text-on-surface-variant">
              Chọn các khái niệm đích ({selectedGoals.length} đã chọn)
            </div>
            <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-outline-variant bg-surface-bright p-2">
              {availableConcepts.map((c) => {
                const active = selectedGoals.includes(c.slug)
                return (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => toggleGoal(c.slug)}
                    className={`rounded-md px-2 py-1 text-xs transition-colors duration-150 cursor-pointer ${
                      active
                        ? 'bg-primary font-medium text-on-primary'
                        : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    {c.title}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || selectedGoals.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-dim disabled:opacity-45 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Đang lưu...' : editingSlug ? 'Cập nhật Blueprint' : 'Lưu Blueprint mới'}
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}
