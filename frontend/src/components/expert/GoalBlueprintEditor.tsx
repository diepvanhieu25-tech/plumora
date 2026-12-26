import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Compass, Plus, Save, Trash2 } from 'lucide-react'
import { useOptionalBackOfficeStudio } from '../../hooks/useBackOfficeStudio'
import type { ExpertGoalBlueprintItem, ExpertGoalBlueprintPayload } from '../../types/expert'
import { SafetyConfirmModal } from '../ui/SafetyConfirmModal'

export interface CrossDomainConceptOption {
  slug: string
  title: string
  domainSlug: string
}

interface GoalBlueprintEditorProps {
  blueprints: ExpertGoalBlueprintItem[]
  availableConcepts: Array<{ slug: string; title: string }>
  allDomains?: Array<{ slug: string; title: string }>
  allConcepts?: CrossDomainConceptOption[]
  currentDomainSlug: string
  onSaveBlueprint: (payload: ExpertGoalBlueprintPayload, isEdit: boolean) => Promise<void>
  onDeleteBlueprint?: (slug: string) => Promise<void>
}

function serializeBpSnapshot(state: {
  editingSlug: string | null; slug: string; title: string; targetRole: string;
  primaryDomainSlug: string; pathMode: 'focused_domain' | 'se_adaptive';
  isPublished: boolean; description: string; weeklyMinutes: number; selectedGoals: string[];
}): string {
  return JSON.stringify(state)
}

export function GoalBlueprintEditor({
  blueprints, availableConcepts, allDomains, allConcepts,
  currentDomainSlug, onSaveBlueprint, onDeleteBlueprint,
}: GoalBlueprintEditorProps) {
  const studio = useOptionalBackOfficeStudio()
  const [editingSlug, setEditingSlug] = useState<string | null>(null)
  const [slug, setSlug] = useState('')
  const [title, setTitle] = useState('')
  const [targetRole, setTargetRole] = useState('Software Engineer')
  const [primaryDomainSlug, setPrimaryDomainSlug] = useState(currentDomainSlug)
  const [pathMode, setPathMode] = useState<'focused_domain' | 'se_adaptive'>('focused_domain')
  const [isPublished, setIsPublished] = useState(true)
  const [description, setDescription] = useState('')
  const [weeklyMinutes, setWeeklyMinutes] = useState(180)
  const [selectedGoals, setSelectedGoals] = useState<string[]>([])
  const [conceptDomainFilter, setConceptDomainFilter] = useState<string>('all')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [pendingSwitch, setPendingSwitch] = useState<(() => void) | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const slugInputRef = useRef<HTMLInputElement>(null)

  const defaultSnapshot = useMemo(
    () =>
      serializeBpSnapshot({
        editingSlug: null, slug: '', title: '', targetRole: 'Software Engineer',
        primaryDomainSlug: currentDomainSlug, pathMode: 'focused_domain',
        isPublished: true, description: '', weeklyMinutes: 180, selectedGoals: [],
      }),
    [currentDomainSlug],
  )
  const [baselineSnapshot, setBaselineSnapshot] = useState(defaultSnapshot)

  const currentSnapshot = useMemo(
    () =>
      serializeBpSnapshot({
        editingSlug, slug, title, targetRole, primaryDomainSlug,
        pathMode, isPublished, description, weeklyMinutes, selectedGoals,
      }),
    [editingSlug, slug, title, targetRole, primaryDomainSlug, pathMode, isPublished, description, weeklyMinutes, selectedGoals],
  )
  const isDirty = currentSnapshot !== baselineSnapshot
  const studioSetIsDirty = studio?.setIsDirty
  const studioRequestGuard = studio?.requestGuardedAction

  useEffect(() => {
    studioSetIsDirty?.(isDirty)
    return () => studioSetIsDirty?.(false)
  }, [isDirty, studioSetIsDirty])

  const guardAction = useCallback(
    (action: () => void) => {
      if (!isDirty) {
        action()
        return
      }
      if (studioRequestGuard) {
        studioRequestGuard(action)
        return
      }
      setPendingSwitch(() => action)
    },
    [isDirty, studioRequestGuard],
  )

  const domainOptions = useMemo(() => {
    if (allDomains && allDomains.length > 0) return allDomains
    return [{ slug: currentDomainSlug, title: currentDomainSlug }]
  }, [allDomains, currentDomainSlug])

  const mergedConcepts = useMemo<CrossDomainConceptOption[]>(() => {
    const bySlug = new Map<string, CrossDomainConceptOption>()
    for (const c of allConcepts ?? []) {
      bySlug.set(c.slug, c)
    }
    for (const c of availableConcepts) {
      if (!bySlug.has(c.slug)) {
        bySlug.set(c.slug, { slug: c.slug, title: c.title, domainSlug: currentDomainSlug })
      }
    }
    return Array.from(bySlug.values())
  }, [allConcepts, availableConcepts, currentDomainSlug])

  const displayedConcepts = useMemo(() => {
    return mergedConcepts.filter(
      (c) =>
        conceptDomainFilter === 'all' ||
        c.domainSlug === conceptDomainFilter ||
        selectedGoals.includes(c.slug),
    )
  }, [mergedConcepts, conceptDomainFilter, selectedGoals])

  const applyResetState = () => {
    const nextGoals = availableConcepts.slice(0, 1).map((c) => c.slug)
    setEditingSlug(null)
    setSlug('')
    setTitle('')
    setTargetRole('Software Engineer')
    setPrimaryDomainSlug(currentDomainSlug)
    setPathMode('focused_domain')
    setIsPublished(true)
    setDescription('')
    setWeeklyMinutes(180)
    setSelectedGoals(nextGoals)
    setFormError(null)
    setBaselineSnapshot(
      serializeBpSnapshot({
        editingSlug: null, slug: '', title: '', targetRole: 'Software Engineer',
        primaryDomainSlug: currentDomainSlug, pathMode: 'focused_domain',
        isPublished: true, description: '', weeklyMinutes: 180, selectedGoals: nextGoals,
      }),
    )
  }

  const focusTimerRef = useRef<number | null>(null)
  useEffect(() => () => { if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current) }, [])
  const startCreate = () => guardAction(() => {
    applyResetState()
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current)
    focusTimerRef.current = window.setTimeout(() => { focusTimerRef.current = null; slugInputRef.current?.focus() }, 0)
  })

  const startEdit = (bp: ExpertGoalBlueprintItem) =>
    guardAction(() => {
      const nextMode = bp.path_mode ?? (bp.slug === 'fresher-se-core' ? 'se_adaptive' : 'focused_domain')
      setEditingSlug(bp.slug)
      setSlug(bp.slug)
      setTitle(bp.title)
      setTargetRole(bp.target_role)
      setPrimaryDomainSlug(bp.primary_domain_slug)
      setPathMode(nextMode)
      setIsPublished(bp.is_published)
      setDescription(bp.description)
      setWeeklyMinutes(bp.default_weekly_minutes)
      setSelectedGoals(bp.goal_nodes)
      setFormError(null)
      setBaselineSnapshot(
        serializeBpSnapshot({
          editingSlug: bp.slug, slug: bp.slug, title: bp.title, targetRole: bp.target_role,
          primaryDomainSlug: bp.primary_domain_slug, pathMode: nextMode,
          isPublished: bp.is_published, description: bp.description,
          weeklyMinutes: bp.default_weekly_minutes, selectedGoals: bp.goal_nodes,
        }),
      )
    })

  const toggleGoal = (cSlug: string) => {
    setSelectedGoals((prev) =>
      prev.includes(cSlug) ? prev.filter((x) => x !== cSlug) : [...prev, cSlug],
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanSlug = slug.trim()
    if (!cleanSlug || !title.trim() || selectedGoals.length === 0) return
    if (!/^[a-z0-9_-]{2,64}$/.test(cleanSlug)) {
      setFormError('Mã Blueprint phải từ 2–64 ký tự và chỉ gồm chữ thường a-z, số 0-9, "-" hoặc "_".')
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      await onSaveBlueprint(
        {
          slug: cleanSlug,
          title: title.trim(),
          description: description.trim(),
          target_role: targetRole.trim() || 'Software Engineer',
          primary_domain_slug: primaryDomainSlug || currentDomainSlug,
          path_mode: pathMode,
          goal_nodes: selectedGoals,
          default_weekly_minutes: Math.min(1200, Math.max(30, weeklyMinutes)),
          is_published: isPublished,
        },
        editingSlug !== null,
      )
      applyResetState()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu Goal Blueprint.')
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!editingSlug || !onDeleteBlueprint) return
    setDeleting(true)
    setFormError(null)
    try {
      await onDeleteBlueprint(editingSlug)
      setConfirmDeleteOpen(false)
      applyResetState()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể xóa Goal Blueprint.')
      setConfirmDeleteOpen(false)
    } finally {
      setDeleting(false)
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
              Lộ trình mục tiêu SE (Goal Blueprints)
            </h3>
            <p className="text-xs text-outline">
              Chọn các chủ đề đích để hệ thống tự gom toàn bộ bài tiên quyết cần học cho học viên.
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
              data-testid={`blueprint-item-${bp.slug}`}
              className={`w-full rounded-lg border p-3 text-left transition-colors duration-150 cursor-pointer ${
                editingSlug === bp.slug
                  ? 'border-primary bg-primary-container/35'
                  : 'border-outline-variant bg-background hover:border-primary/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-on-surface">{bp.title}</span>
                <span className="rounded-full bg-secondary-container px-2 py-0.5 text-[11px] font-medium text-secondary shrink-0">
                  {bp.goal_subgraph_count} chủ đề (khớp Learn)
                </span>
              </div>
              <div className="mt-1 text-xs text-on-surface-variant">
                <span className="font-mono text-primary mr-1.5">
                  [{bp.path_mode === 'se_adaptive' || bp.slug === 'fresher-se-core' ? 'SE Toàn diện · 5 cụm (Adaptive)' : bp.primary_domain_slug}]
                </span>
                {bp.target_role} · {bp.default_weekly_minutes} phút/tuần
              </div>
              {bp.goal_subgraph_slugs && bp.goal_subgraph_slugs.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1" data-testid={`blueprint-subgraph-${bp.slug}`}>
                  {bp.goal_subgraph_slugs.slice(0, 6).map((nodeSlug) => (
                    <span key={nodeSlug} className="rounded bg-surface-container-low px-1.5 py-0.5 font-mono text-[10px] text-on-surface-variant">
                      {nodeSlug}
                    </span>
                  ))}
                  {bp.goal_subgraph_slugs.length > 6 && (
                    <span className="rounded bg-surface-container-low px-1.5 py-0.5 font-mono text-[10px] text-outline">
                      +{bp.goal_subgraph_slugs.length - 6} chủ đề
                    </span>
                  )}
                </div>
              )}
              <div className="mt-1.5 flex flex-wrap gap-1">
                {bp.goal_nodes.slice(0, 4).map((g) => (
                  <span key={g} className="rounded bg-surface-bright px-1.5 py-0.5 font-mono text-[10px] text-on-surface-variant border border-outline-variant">
                    {g}
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-lg border border-outline-variant bg-background p-4 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/60">
            <span
              data-testid="blueprint-form-mode-badge"
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                editingSlug
                  ? 'bg-secondary-container text-secondary'
                  : 'bg-primary-container text-primary'
              }`}
            >
              {editingSlug ? `Đang chỉnh sửa: ${editingSlug}` : 'Chế độ tạo lộ trình mới'}
            </span>
          </div>
          {formError && (
            <div
              role="alert"
              data-testid="blueprint-form-error"
              className="flex items-center gap-2 rounded-lg border border-error/35 bg-error-container px-3 py-2 text-xs font-semibold text-error"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block text-xs font-medium text-on-surface-variant">
              Mã Blueprint (a-z, 0-9, -, _)
              <input
                ref={slugInputRef}
                type="text"
                value={slug}
                disabled={editingSlug !== null}
                onChange={(e) => {
                  setSlug(e.target.value)
                  setFormError(null)
                }}
                placeholder="vd: backend_scale_track"
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 font-mono text-xs text-on-surface disabled:bg-surface-container-low"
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
            <label className="block text-xs font-medium text-on-surface-variant">
              Ngành chính (primary)
              <select
                aria-label="Ngành chính Blueprint"
                value={primaryDomainSlug}
                onChange={(e) => setPrimaryDomainSlug(e.target.value)}
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs text-on-surface"
              >
                {domainOptions.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.slug} — {d.title}
                  </option>
                ))}
              </select>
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
                max={1200}
                value={weeklyMinutes}
                onChange={(e) => setWeeklyMinutes(Number(e.target.value) || 180)}
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs text-on-surface"
              />
            </label>
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-medium text-on-surface-variant">
              Mô tả ngắn
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mô tả mục tiêu năng lực và đầu ra của lộ trình..."
                className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs text-on-surface leading-relaxed focus:border-primary focus:outline-none resize-y"
              />
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
              <label className="block text-xs font-medium text-on-surface-variant">
                Chế độ lộ trình
                <select
                  aria-label="Chế độ lộ trình Blueprint"
                  value={pathMode}
                  onChange={(e) =>
                    setPathMode(e.target.value === 'se_adaptive' ? 'se_adaptive' : 'focused_domain')
                  }
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-1.5 text-xs text-on-surface"
                >
                  <option value="focused_domain">Chuyên sâu 1 ngành</option>
                  <option value="se_adaptive">Thích ứng SE (5 cụm)</option>
                </select>
              </label>
              <label className="flex items-center gap-2 py-1.5 text-xs font-medium text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="accent-primary"
                />
                <span>Xuất bản lên Learn</span>
              </label>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-on-surface-variant">
                Chọn các khái niệm đích ({selectedGoals.length} đã chọn)
              </span>
              <select
                aria-label="Lọc khái niệm theo ngành"
                value={conceptDomainFilter}
                onChange={(e) => setConceptDomainFilter(e.target.value)}
                className="rounded-md border border-outline-variant bg-surface-bright px-2 py-1 text-[11px] text-on-surface"
              >
                <option value="all">Tất cả ngành ({mergedConcepts.length})</option>
                {domainOptions.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.slug}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-outline-variant bg-surface-bright p-2">
              {displayedConcepts.map((c) => {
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
                    <span className="font-mono text-[10px] opacity-75 mr-1">[{c.domainSlug}]</span>
                    {c.title}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {editingSlug && onDeleteBlueprint ? (
              <button
                type="button"
                disabled={saving || deleting}
                data-testid="delete-blueprint-btn"
                onClick={() => setConfirmDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-error/35 bg-surface-bright hover:bg-error-container text-error px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xóa Blueprint</span>
              </button>
            ) : (
              <span className="text-[11px] text-outline">
                {selectedGoals.length === 0
                  ? 'Hãy chọn ít nhất 1 chủ đề đích để bật nút Lưu.'
                  : !slug.trim() || !title.trim()
                    ? 'Cần nhập đầy đủ Mã và Tên lộ trình mục tiêu.'
                    : ''}
              </span>
            )}
            <button
              type="submit"
              disabled={saving || selectedGoals.length === 0 || !slug.trim() || !title.trim()}
              data-testid="save-blueprint-btn"
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary px-4 py-1.5 text-xs font-bold disabled:opacity-45 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Đang lưu...' : editingSlug ? 'Cập nhật Blueprint' : 'Lưu Blueprint mới'}
            </button>
          </div>
        </form>
      </div>

      <SafetyConfirmModal
        isOpen={confirmDeleteOpen}
        variant="danger"
        title={`Xóa khuôn mẫu mục tiêu '${editingSlug ?? ''}'?`}
        description="Học viên sẽ không thể chọn khuôn mẫu mục tiêu này ở bước Discovery hoặc thay đổi lộ trình mới."
        confirmLabel="Xác nhận xóa Blueprint"
        isSubmitting={deleting}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      />

      <SafetyConfirmModal
        isOpen={pendingSwitch !== null}
        variant="warning"
        title="Bạn có thay đổi Blueprint chưa lưu"
        description="Nếu chuyển sang Blueprint khác, các thay đổi hiện tại sẽ bị hủy bỏ."
        cancelLabel="Ở lại chỉnh sửa"
        confirmLabel="Hủy thay đổi & Chuyển"
        onCancel={() => setPendingSwitch(null)}
        onConfirm={() => {
          const fn = pendingSwitch
          setPendingSwitch(null)
          fn?.()
        }}
      />
    </section>
  )
}
