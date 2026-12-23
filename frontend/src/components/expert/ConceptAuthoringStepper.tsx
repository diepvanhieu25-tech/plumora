import type { ReactNode } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  Code2,
  Cpu,
  EyeOff,
  FileQuestion,
  Lock,
  Rocket,
  Save,
} from 'lucide-react'
import type { StudioSubTab } from '../../hooks/useExpertCmsWorkspace'
import type { ExpertReadinessMatrixRow } from '../../types/expert'

interface ConceptSummary {
  slug: string
  title: string
  tier: number
  lifecycle_status?: string
}

interface ConceptAuthoringStepperProps {
  domainTitle?: string
  activeSubTab: StudioSubTab
  selectedNode: ConceptSummary | null
  nodes?: ConceptSummary[]
  isPersistedOnServer: boolean
  readinessRow?: ExpertReadinessMatrixRow | null
  publishingConcept?: boolean
  onSelectStep: (tab: StudioSubTab) => void
  onSelectConcept?: (slug: string) => void
  onPublishConcept?: (slug: string) => void
  onUnpublishConcept?: (slug: string) => void
  onSaveGraph?: () => void
  onOpenCopilot?: () => void
  children?: ReactNode
}

interface StudioPillarDef {
  id: 'playbook' | 'diagram' | 'questions' | 'code'
  label: string
  testId: string
  icon: typeof BookOpen
  requiresSavedNode?: boolean
}

const STUDIO_STEPS: ReadonlyArray<StudioPillarDef> = [
  { id: 'playbook', label: '1. Playbook', testId: 'expert-subtab-playbook', icon: BookOpen },
  {
    id: 'diagram',
    label: '2. Sơ đồ DSL',
    testId: 'expert-subtab-diagram',
    icon: Cpu,
    requiresSavedNode: true,
  },
  {
    id: 'questions',
    label: '3. Câu hỏi & Rubric',
    testId: 'expert-subtab-questions',
    icon: FileQuestion,
    requiresSavedNode: true,
  },
  {
    id: 'code',
    label: '4. Code Lab',
    testId: 'expert-subtab-code',
    icon: Code2,
    requiresSavedNode: true,
  },
]

function isPillarDone(
  id: StudioPillarDef['id'],
  isPersisted: boolean,
  row?: ExpertReadinessMatrixRow | null,
): boolean {
  if (!row) return false
  if (id === 'playbook') return isPersisted && row.has_playbook
  if (id === 'diagram') return row.has_diagram_dsl
  if (id === 'questions') return row.has_questions && row.has_rubrics
  return row.has_engineering_lab
}

function getPillarStatusText(
  id: StudioPillarDef['id'],
  isPersisted: boolean,
  row?: ExpertReadinessMatrixRow | null,
): string {
  if (!isPersisted && id !== 'playbook') return 'Cần lưu đồ thị trước'
  if (!row) return 'Đang đồng bộ...'
  if (id === 'playbook') return row.has_playbook ? 'Đạt chuẩn Playbook' : 'Cần >= 300 ký tự & >= 3 mục ##'
  if (id === 'diagram') return row.has_diagram_dsl ? 'Đã có sơ đồ DSL' : 'Chưa tạo sơ đồ'
  if (id === 'questions') {
    const tiers = row.question_tiers_count ?? 0
    return `${tiers}/5 tầng · Rubric ${row.has_rubrics ? 'đạt' : 'thiếu'}`
  }
  return row.has_engineering_lab ? 'Đã xuất bản Lab' : 'Chưa tạo Lab'
}

export function ConceptAuthoringStepper({
  domainTitle = 'Bản đồ DAG',
  activeSubTab,
  selectedNode,
  nodes = [],
  isPersistedOnServer,
  readinessRow,
  publishingConcept = false,
  onSelectStep,
  onSelectConcept,
  onPublishConcept,
  onUnpublishConcept,
  onSaveGraph,
  onOpenCopilot,
  children,
}: ConceptAuthoringStepperProps) {
  const showUnsavedGuard = Boolean(
    selectedNode &&
      !isPersistedOnServer &&
      (activeSubTab === 'diagram' || activeSubTab === 'questions' || activeSubTab === 'code'),
  )
  const isPublished = selectedNode?.lifecycle_status === 'published'
  const ready = Boolean(readinessRow?.is_ready)

  const totalChecklistDone = readinessRow
    ? [
        readinessRow.has_playbook,
        readinessRow.has_diagram_dsl,
        readinessRow.has_questions,
        readinessRow.has_rubrics,
        readinessRow.has_engineering_lab,
      ].filter(Boolean).length
    : 0

  return (
    <div className="space-y-4" data-testid="cms-authoring-stepper">
      {/* Studio Top Bar: Back to Domain | Quick Concept Switcher | Publish */}
      <div
        data-testid="cms-studio-context-bar"
        className="pl-surface-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <button
            type="button"
            data-testid="cms-back-to-dag-btn"
            onClick={() => onSelectStep('graph')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:bg-surface-container-low text-xs font-medium text-on-surface transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{domainTitle}</span>
          </button>

          <span className="text-outline">/</span>

          {nodes.length > 0 && selectedNode && onSelectConcept && (
            <select
              aria-label="Chọn chủ đề biên soạn"
              data-testid="cms-studio-concept-select"
              value={selectedNode.slug}
              onChange={(e) => onSelectConcept(e.target.value)}
              className="rounded-lg border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs font-semibold text-on-surface max-w-[280px] truncate focus:border-primary focus:outline-none cursor-pointer"
            >
              {nodes.map((n) => (
                <option key={n.slug} value={n.slug}>
                  [T{n.tier}] {n.title}
                </option>
              ))}
            </select>
          )}

          {selectedNode && (
            <span
              data-testid="concept-lifecycle-badge"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container-low border border-outline-variant text-[11px] font-medium text-on-surface"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${isPublished ? 'bg-primary' : 'bg-outline/50'}`}
              />
              <span>{isPublished ? 'Đang mở trên Learn' : 'Bản nháp'}</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenCopilot && (
            <button
              type="button"
              data-testid="studio-open-copilot-btn"
              onClick={onOpenCopilot}
              className="inline-flex items-center gap-1.5 rounded-lg border border-primary/35 bg-primary-container/30 hover:bg-primary-container/50 px-3 py-1.5 text-xs font-semibold text-on-primary-container cursor-pointer transition-colors"
            >
              <Bot className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              <span>AI Copilot</span>
            </button>
          )}
          {!isPersistedOnServer && onSaveGraph && (
            <button
              type="button"
              data-testid="cms-save-graph-inline-btn"
              onClick={onSaveGraph}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary hover:bg-primary-dim text-on-primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Lưu Đồ thị để mở bước 2–4</span>
            </button>
          )}

          {selectedNode && isPublished && onUnpublishConcept && (
            <button
              type="button"
              disabled={publishingConcept}
              onClick={() => onUnpublishConcept(selectedNode.slug)}
              data-testid="unpublish-concept-btn"
              className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-bright hover:bg-surface-container-low px-3 py-1.5 text-xs font-medium text-on-surface cursor-pointer disabled:opacity-45"
            >
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{publishingConcept ? 'Đang ẩn...' : 'Chuyển về Nháp'}</span>
            </button>
          )}

          {selectedNode && !isPublished && onPublishConcept && (
            <button
              type="button"
              disabled={!isPersistedOnServer || !ready || publishingConcept}
              onClick={() => onPublishConcept(selectedNode.slug)}
              data-testid="publish-concept-btn"
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand hover:bg-brand-soft text-on-brand px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {isPersistedOnServer && ready ? (
                <Rocket className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{publishingConcept ? 'Đang duyệt...' : 'Xuất bản lên Learn'}</span>
            </button>
          )}
        </div>
      </div>

      {showUnsavedGuard && selectedNode && (
        <div
          role="alert"
          data-testid="cms-unsaved-dag-guard"
          className="rounded-xl border border-ai-sunlit-border/50 bg-ai-sunlit-bg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-ai-sunlit-text"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Chủ đề nháp <strong className="font-mono">{selectedNode.slug}</strong> chưa lưu lên máy chủ. Hãy lưu Đồ thị trước khi gắn DSL / Câu hỏi / Code Lab.
            </span>
          </span>
          {onSaveGraph && (
            <button
              type="button"
              onClick={onSaveGraph}
              className="rounded-lg border border-ai-sunlit-border bg-surface-bright hover:bg-surface-container-low px-3 py-1 font-semibold text-on-surface cursor-pointer shrink-0"
            >
              Lưu cấu trúc đồ thị
            </button>
          )}
        </div>
      )}

      {/* 2-Column Focus Studio: Fixed 224px Left Checklist Rail + Full-Width Active Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-[224px_minmax(0,1fr)] gap-5 items-start">
        <aside
          aria-label="Checklist 4 trụ cột Studio"
          data-testid="cms-studio-checklist-rail"
          className="pl-surface-card p-3 space-y-2.5 lg:sticky lg:top-20"
        >
          <div className="rounded-xl bg-brand text-on-brand p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
              <span className="font-sans font-semibold text-on-brand-muted">Tiến độ xuất bản</span>
              <span className="font-semibold text-accent">{totalChecklistDone}/5</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-brand-soft overflow-hidden">
              <div
                className="h-full rounded-full pl-gradient-bar transition-[width] duration-300 ease-out"
                style={{ width: `${(totalChecklistDone / 5) * 100}%` }}
              />
            </div>
          </div>

          <div role="tablist" aria-label="Các bước Studio Chủ đề" className="space-y-1">
            {STUDIO_STEPS.map((step) => {
              const Icon = step.icon
              const active = activeSubTab === step.id
              const done = selectedNode ? isPillarDone(step.id, isPersistedOnServer, readinessRow) : false
              const needsSaveFirst = Boolean(step.requiresSavedNode && selectedNode && !isPersistedOnServer)
              const statusText = selectedNode
                ? getPillarStatusText(step.id, isPersistedOnServer, readinessRow)
                : ''

              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={step.testId}
                  onClick={() => onSelectStep(step.id)}
                  className={`w-full text-left rounded-xl px-2.5 py-2 bo-btn-press cursor-pointer border flex items-start gap-2.5 ${
                    active
                      ? 'bg-primary-container border-brand text-on-surface'
                      : 'bg-surface-bright border-transparent hover:bg-surface-container-low text-on-surface-variant'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                      done
                        ? 'bg-accent text-on-accent'
                        : active
                          ? 'bg-brand text-on-brand'
                          : 'bg-surface-container-low text-outline'
                    }`}
                  >
                    {done ? (
                      <Check className="w-3 h-3" aria-hidden="true" />
                    ) : needsSaveFirst ? (
                      <Lock className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <Icon className="w-3 h-3" aria-hidden="true" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-xs leading-tight ${active ? 'font-semibold text-on-surface' : 'font-medium'}`}>
                      {step.label}
                    </span>
                    <span className="block text-[10px] font-mono text-outline mt-0.5 truncate">
                      {statusText}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>

          {selectedNode && (
            <div className="pt-2 border-t border-outline-variant px-1.5 text-[11px] text-outline">
              {ready
                ? 'Đủ điều kiện mở trên Web Learn.'
                : `Còn thiếu ${Math.max(0, 5 - totalChecklistDone)} mục để xuất bản.`}
            </div>
          )}
        </aside>

        <div className="min-w-0">{children}</div>
      </div>
    </div>
  )
}
