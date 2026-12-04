import { CheckCircle2, EyeOff, Lock, Rocket, XCircle } from 'lucide-react'
import type { ExpertReadinessMatrixRow } from '../../types/expert'

interface ConceptPublishChecklistCardProps {
  conceptSlug: string
  lifecycleStatus: string
  isPersistedOnServer: boolean
  readinessRow?: ExpertReadinessMatrixRow | null
  publishing?: boolean
  onOpenLessonTab: () => void
  onOpenDiagramTab: () => void
  onOpenQuestions: () => void
  onOpenCodeLab: () => void
  onPublishConcept: (slug: string) => void
  onUnpublishConcept: (slug: string) => void
}

export function ConceptPublishChecklistCard({
  conceptSlug,
  lifecycleStatus,
  isPersistedOnServer,
  readinessRow,
  publishing = false,
  onOpenLessonTab,
  onOpenDiagramTab,
  onOpenQuestions,
  onOpenCodeLab,
  onPublishConcept,
  onUnpublishConcept,
}: ConceptPublishChecklistCardProps) {
  const isPublished = lifecycleStatus === 'published'
  const ready = Boolean(readinessRow?.is_ready)

  const steps = [
    {
      label: '1. Bài giảng Playbook (>= 40 ký tự)',
      ok: Boolean(readinessRow?.has_playbook),
      actionLabel: 'Soạn bài',
      onJump: onOpenLessonTab,
    },
    {
      label: '2. Sơ đồ Kiến trúc Động (DSL)',
      ok: Boolean(readinessRow?.has_diagram_dsl),
      actionLabel: 'Sửa DSL',
      onJump: onOpenDiagramTab,
    },
    {
      label: `3. Câu hỏi 5 tầng (${readinessRow?.question_tiers_count ?? 0}/5 tầng)`,
      ok: Boolean(readinessRow?.has_questions),
      actionLabel: 'Soạn đề',
      onJump: onOpenQuestions,
    },
    {
      label: '4. Rubric chấm tự luận (Tầng 3–5)',
      ok: Boolean(readinessRow?.has_rubrics),
      actionLabel: 'Sửa Rubric',
      onJump: onOpenQuestions,
    },
    {
      label: '5. Bài tập Engineering Lab',
      ok: Boolean(readinessRow?.has_engineering_lab),
      actionLabel: 'Tạo Lab',
      onJump: onOpenCodeLab,
    },
  ]

  const completedCount = steps.filter((s) => s.ok).length

  return (
    <div
      className="rounded-2xl border border-[#E4EFE9] bg-[#F4F8F6] p-4 space-y-2.5"
      data-testid="concept-publish-checklist"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-on-surface">
              Quy trình Đưa chủ đề lên Learn
            </span>
            <span
              data-testid="concept-lifecycle-badge"
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                isPublished
                  ? 'bg-[#E4F7EB] text-[#15803D]'
                  : 'bg-ai-sunlit-bg border border-ai-sunlit-border/50 text-ai-sunlit-text'
              }`}
            >
              {isPublished ? 'Đang hiện trên web Learn' : 'Nháp · Ẩn với web Learn'}
            </span>
          </div>
          <p className="text-[11px] text-outline mt-0.5">
            Đạt {completedCount}/5 trụ cột bắt buộc ({conceptSlug})
          </p>
        </div>

        {isPublished ? (
          <button
            type="button"
            disabled={publishing}
            onClick={() => onUnpublishConcept(conceptSlug)}
            data-testid="unpublish-concept-btn"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE8E2] bg-white hover:bg-[#EDF5F1] px-3.5 py-1.5 text-[11px] font-semibold text-on-surface disabled:opacity-45 transition-colors cursor-pointer"
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span>{publishing ? 'Đang ẩn...' : 'Chuyển về Nháp (Ẩn Learn)'}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={!isPersistedOnServer || !ready || publishing}
            onClick={() => onPublishConcept(conceptSlug)}
            data-testid="publish-concept-btn"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#28B857] hover:bg-[#1E9645] text-white px-3.5 py-1.5 text-[11px] font-bold disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {isPersistedOnServer && ready ? (
              <Rocket className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            <span>{publishing ? 'Đang kiểm duyệt...' : 'Kiểm duyệt & Đưa lên Learn'}</span>
          </button>
        )}
      </div>

      {!isPersistedOnServer ? (
        <p className="text-[11px] font-medium text-ai-sunlit-text">
          Chủ đề mới chưa lưu xuống máy chủ — bấm <strong>Lưu bản nháp Đồ thị</strong> trước, sau đó hoàn thiện đủ 5 bước bên dưới để xuất bản lên Learn.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {steps.map((s) => (
              <div
              key={s.label}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-[11px] ${
                s.ok
                  ? 'border-[#C6EED3] bg-white text-[#14532D]'
                  : 'border-ai-sunlit-border/40 bg-ai-sunlit-bg/70 text-ai-sunlit-text'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 font-medium truncate">
                {s.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-secondary shrink-0" />
                ) : (
                  <XCircle className="h-3.5 w-3.5 text-tertiary shrink-0" />
                )}
                <span className="truncate">{s.label}</span>
              </span>
              <button
                type="button"
                onClick={s.onJump}
                className="text-[10px] font-bold underline hover:opacity-80 shrink-0 cursor-pointer"
              >
                {s.actionLabel}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
