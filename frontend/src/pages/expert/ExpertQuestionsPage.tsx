import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import {
  apiExpertCreateQuestion,
  apiExpertDeleteQuestion,
  apiExpertListQuestions,
  apiExpertUpdateQuestion,
} from '../../api'
import { ExpertQuestionListSidebar } from '../../components/expert/ExpertQuestionListSidebar'
import {
  ExpertRubricEditorPanel,
  type RubricRow,
} from '../../components/expert/ExpertRubricEditorPanel'
import { SafetyConfirmModal } from '../../components/ui/SafetyConfirmModal'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import { useExpertDomainConcepts } from '../../hooks/useExpertDomainConcepts'
import type {
  ExpertQuestionItem,
  ExpertTaskType,
} from '../../types/expert'

export interface ExpertQuestionsPageProps {
  embedded?: boolean
  onDataMutated?: () => void
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

const DEPTH_TIER_META: Array<{
  tier: number
  short: string
  desc: string
  defaultTask: ExpertTaskType
}> = [
  { tier: 1, short: 'Tầng 1: What', desc: 'Khái niệm & Mô hình', defaultTask: 'mcq' },
  { tier: 2, short: 'Tầng 2: How', desc: 'Cơ chế Vận hành', defaultTask: 'mcq' },
  { tier: 3, short: 'Tầng 3: Pitfalls', desc: 'Sự cố & Code Review', defaultTask: 'troubleshooting' },
  {
    tier: 4,
    short: 'Tầng 4: Trade-offs',
    desc: 'Thay đổi Ràng buộc',
    defaultTask: 'constraint_shifting',
  },
  { tier: 5, short: 'Tầng 5: Internals', desc: 'Nội tại & Teach-back', defaultTask: 'teach_back' },
]

const TASK_TYPE_OPTIONS: Array<{ value: ExpertTaskType; label: string }> = [
  { value: 'mcq', label: 'Trắc nghiệm 4 phương án (Tầng 1–2)' },
  { value: 'troubleshooting', label: 'Xử lý sự cố (Troubleshooting)' },
  { value: 'code_review', label: 'Đánh giá mã nguồn (Code Review)' },
  { value: 'constraint_shifting', label: 'Thay đổi ràng buộc (Constraint Shifting)' },
  { value: 'teach_back', label: 'Giải thích ngược (Teach-back)' },
]

function defaultRubricRows(): RubricRow[] {
  return [
    { name: 'Xác định đúng nguyên nhân / cơ chế cốt lõi', weight: 0.5, keywords: '', socratic_hint: '' },
    { name: 'Đề xuất giải pháp & phân tích đánh đổi', weight: 0.5, keywords: '', socratic_hint: '' },
  ]
}

export function ExpertQuestionsPage({
  embedded = false,
  onDataMutated,
  onNotify,
}: ExpertQuestionsPageProps = {}) {
  const {
    studio,
    domains,
    selectedDomain,
    setSelectedDomain,
    conceptSlug,
    setConceptSlug,
    conceptQuery,
    setConceptQuery,
    matchingConcepts,
  } = useExpertDomainConcepts('net-internet', embedded)
  const [questions, setQuestions] = useState<ExpertQuestionItem[]>([])
  const [loadingQuestions, setLoadingQuestions] = useState(false)

  // Master-Detail Editing State (null => CREATE mode, string => EDIT mode)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingQuestion, setDeletingQuestion] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const [depthTier, setDepthTier] = useState<number>(studio?.selectedDepthTier ?? 3)
  const depthTierRef = useRef(depthTier)
  depthTierRef.current = depthTier
  const studioSetDepthTier = studio?.setSelectedDepthTier
  const [taskType, setTaskType] = useState<ExpertTaskType>('troubleshooting')
  const [prompt, setPrompt] = useState('')
  const [mcqOptions, setMcqOptions] = useState<{ A: string; B: string; C: string; D: string }>({
    A: '',
    B: '',
    C: '',
    D: '',
  })
  const [correctOptionKey, setCorrectOptionKey] = useState<'A' | 'B' | 'C' | 'D'>('A')
  const [criteria, setCriteria] = useState<RubricRow[]>(defaultRubricRows())
  const [refExp, setRefExp] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const resetToNewQuestion = useCallback(
    (tier: number) => {
      const meta = DEPTH_TIER_META.find((m) => m.tier === tier) ?? DEPTH_TIER_META[2]
      setEditingId(null)
      setDepthTier(tier)
      studioSetDepthTier?.(tier)
      setTaskType(meta.defaultTask)
      setPrompt('')
      setMcqOptions({ A: '', B: '', C: '', D: '' })
      setCorrectOptionKey('A')
      setCriteria(defaultRubricRows())
      setRefExp('')
      setStatusMsg(null)
      setErrorMsg(null)
    },
    [studioSetDepthTier],
  )

  const loadQuestionIntoEditor = useCallback(
    (q: ExpertQuestionItem) => {
      setEditingId(q.id)
      setDepthTier(q.depth_tier)
      studioSetDepthTier?.(q.depth_tier)
      setTaskType(q.task_type)
      setPrompt(q.prompt)
      setMcqOptions({
        A: q.options?.A ?? '',
        B: q.options?.B ?? '',
        C: q.options?.C ?? '',
        D: q.options?.D ?? '',
      })
      const key = (q.correct_option_key?.toUpperCase() ?? 'A') as 'A' | 'B' | 'C' | 'D'
      setCorrectOptionKey(['A', 'B', 'C', 'D'].includes(key) ? key : 'A')
      if (q.rubric && q.rubric.criteria.length > 0) {
        setCriteria(
          q.rubric.criteria.map((c) => ({
            name: c.name,
            weight: c.weight,
            keywords: (c.required_keywords || []).join(', '),
            socratic_hint: c.socratic_hint ?? '',
          })),
        )
        setRefExp(q.rubric.reference_explanation)
      } else {
        setCriteria(defaultRubricRows())
        setRefExp('')
      }
      setStatusMsg(null)
      setErrorMsg(null)
    },
    [studioSetDepthTier],
  )

  const handleSelectTier = useCallback(
    (nextTier: number, questionList: ExpertQuestionItem[] = questions) => {
      const firstInTier = questionList.find((q) => q.depth_tier === nextTier)
      if (firstInTier) {
        loadQuestionIntoEditor(firstInTier)
      } else {
        resetToNewQuestion(nextTier)
      }
    },
    [questions, loadQuestionIntoEditor, resetToNewQuestion],
  )

  const loadQuestions = useCallback(
    async (slug: string, silent = false, autoHydrateTier = false) => {
      if (!slug) return
      if (!silent) {
        setLoadingQuestions(true)
        setErrorMsg(null)
      }
      try {
        const res = await apiExpertListQuestions(slug)
        setQuestions(res.questions)
        if (autoHydrateTier) {
          const activeTier = depthTierRef.current
          const firstInTier = res.questions.find((q) => q.depth_tier === activeTier)
          if (firstInTier) {
            loadQuestionIntoEditor(firstInTier)
          } else {
            resetToNewQuestion(activeTier)
          }
        }
      } catch (err) {
        if (!silent) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải ngân hàng câu hỏi')
          setQuestions([])
        }
      } finally {
        if (!silent) setLoadingQuestions(false)
      }
    },
    [loadQuestionIntoEditor, resetToNewQuestion],
  )

  useEffect(() => {
    void loadQuestions(conceptSlug, false, true)
  }, [conceptSlug, loadQuestions])

  useAutoRefresh(
    () => {
      if (conceptSlug) void loadQuestions(conceptSlug, true, false)
    },
    { intervalMs: 45_000, enabled: Boolean(conceptSlug) && !editingId && !prompt.trim() && !submitting },
  )

  const tierCounts = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    for (const q of questions) {
      counts[q.depth_tier] = (counts[q.depth_tier] ?? 0) + 1
    }
    return counts
  }, [questions])

  const filteredTierQuestions = useMemo(
    () => questions.filter((q) => q.depth_tier === depthTier),
    [questions, depthTier],
  )

  const totalWeight = Number(
    criteria.reduce((sum, c) => sum + Number(c.weight || 0), 0).toFixed(4),
  )
  const isWeightValid = taskType === 'mcq' || Math.abs(totalWeight - 1.0) <= 0.001
  const isMcqValid =
    taskType !== 'mcq' ||
    (['A', 'B', 'C', 'D'] as const).every((k) => mcqOptions[k].trim().length > 0)
  const hasAllKeywords =
    taskType === 'mcq' ||
    criteria.every(
      (c) =>
        c.name.trim().length > 0 &&
        c.keywords
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean).length > 0,
    )

  function buildRubricPayload() {
    return {
      criteria: criteria.map((c) => ({
        name: c.name.trim(),
        weight: Number(c.weight),
        required_keywords: c.keywords
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        socratic_hint: c.socratic_hint.trim() || null,
      })),
      reference_explanation: refExp.trim() || 'Giải thích tham chiếu chuẩn theo tiêu chí Rubric.',
    }
  }

  async function handleSave() {
    setErrorMsg(null)
    setStatusMsg(null)
    setSubmitting(true)
    try {
      const payload = {
        depth_tier: depthTier,
        task_type: taskType,
        prompt: prompt.trim(),
        options:
          taskType === 'mcq'
            ? {
                A: mcqOptions.A.trim(),
                B: mcqOptions.B.trim(),
                C: mcqOptions.C.trim(),
                D: mcqOptions.D.trim(),
              }
            : null,
        correct_option_key: taskType === 'mcq' ? correctOptionKey : null,
        rubric: taskType === 'mcq' ? null : buildRubricPayload(),
        is_active: true,
      }
      if (editingId) {
        const res = await apiExpertUpdateQuestion(editingId, payload)
        const msg = `Đã cập nhật câu hỏi thành công (v${res.version}).`
        setStatusMsg(msg)
        onNotify?.(msg, 'success')
      } else {
        const res = await apiExpertCreateQuestion(conceptSlug, payload)
        const msg = `Đã tạo câu hỏi mới thành công (v${res.version}).`
        setStatusMsg(msg)
        onNotify?.(msg, 'success')
        setEditingId(res.item_id)
      }
      await loadQuestions(conceptSlug)
      onDataMutated?.()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể lưu câu hỏi'
      setErrorMsg(msg)
      onNotify?.(msg, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleConfirmDelete(id: string) {
    setErrorMsg(null)
    setStatusMsg(null)
    setDeleteError(null)
    setDeletingQuestion(true)
    try {
      await apiExpertDeleteQuestion(id)
      setConfirmDeleteId(null)
      if (editingId === id) {
        resetToNewQuestion(depthTier)
      }
      const msg = 'Đã xóa câu hỏi khỏi ngân hàng đề đang hoạt động.'
      setStatusMsg(msg)
      onNotify?.(msg, 'success')
      await loadQuestions(conceptSlug)
      onDataMutated?.()
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Không thể xóa câu hỏi')
    } finally {
      setDeletingQuestion(false)
    }
  }

  return (
    <section
      className="w-full space-y-5 text-on-surface"
      data-testid="scr16-expert-questions"
    >
      {/* Flat Top Selection Bar */}
      <div className="pb-4 border-b border-outline-variant space-y-4">
        {!embedded && (
          <div>
            <h1 className="text-xl font-bold text-on-surface tracking-tight">
              Ngân hàng Câu hỏi 5 Tầng &amp; Kiểm thử Rubric
            </h1>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Quản lý toàn bộ câu hỏi hiện có của khái niệm, chỉnh sửa tiêu chí chấm và chạy thử bộ chấm trực tiếp.
            </p>
          </div>
        )}

        <div className={`grid grid-cols-1 sm:grid-cols-2 ${embedded ? 'lg:grid-cols-1' : 'lg:grid-cols-3'} gap-3`}>
          {!embedded && (
            <>
              <div className="bg-background p-3 rounded-xl border border-outline-variant">
                <label
                  htmlFor="scr16-select-domain"
                  className="block text-xs font-medium text-outline mb-1"
                >
                  Lĩnh vực
                </label>
                <select
                  id="scr16-select-domain"
                  value={selectedDomain}
                  onChange={(e) => setSelectedDomain(e.target.value)}
                  className="w-full text-xs font-bold text-on-surface bg-transparent focus:outline-none cursor-pointer"
                >
                  {domains.map((d) => (
                    <option key={d.slug} value={d.slug}>
                      {d.title} ({d.total_nodes} nodes)
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-background p-3 rounded-xl border border-outline-variant space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="scr16-select-concept"
                    className="text-xs font-medium text-outline"
                  >
                    Khái niệm mục tiêu
                  </label>
                  <div className="relative w-32">
                    <Search className="w-3 h-3 text-outline absolute left-2 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input
                      type="search"
                      value={conceptQuery}
                      onChange={(e) => setConceptQuery(e.target.value)}
                      data-testid="expert-questions-concept-search"
                      placeholder="Tìm chủ đề..."
                      aria-label="Tìm nhanh chủ đề"
                      className="w-full pl-6 pr-1.5 py-0.5 rounded border border-outline-variant bg-surface-bright text-[11px] focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>
                <select
                  id="scr16-select-concept"
                  value={conceptSlug}
                  onChange={(e) => {
                    setConceptSlug(e.target.value)
                    setEditingId(null)
                  }}
                  className="w-full text-xs font-bold font-mono text-on-surface bg-transparent focus:outline-none cursor-pointer"
                >
                  {matchingConcepts.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      [T{c.tier}] {c.title} ({c.slug})
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="bg-background p-3 rounded-xl border border-outline-variant">
            <label
              htmlFor="scr16-select-tasktype"
              className="block text-xs font-medium text-outline mb-1"
            >
              Dạng bài đánh giá
            </label>
            <select
              id="scr16-select-tasktype"
              value={taskType}
              onChange={(e) => setTaskType(e.target.value as ExpertTaskType)}
              className="w-full text-xs font-bold text-on-surface bg-transparent focus:outline-none cursor-pointer"
            >
              {TASK_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 5-Depth Coverage Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {DEPTH_TIER_META.map((item) => {
            const count = tierCounts[item.tier] ?? 0
            const active = depthTier === item.tier
            return (
              <button
                key={item.tier}
                type="button"
                data-testid={`scr16-tier-btn-${item.tier}`}
                onClick={() => handleSelectTier(item.tier)}
                className={`p-2.5 rounded-xl border text-left bo-btn-press cursor-pointer ${
                  active
                    ? 'bg-primary-container/60 border-primary ring-1 ring-primary/25'
                    : 'bg-surface-bright border-outline-variant hover:bg-background'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] font-bold text-on-surface min-w-0 truncate" title={item.short}>
                    {item.short}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold whitespace-nowrap shrink-0 ${
                      count === 0
                        ? 'bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border/50'
                        : 'bg-primary-container text-on-primary-container'
                    }`}
                  >
                    {count === 0 ? 'Thiếu' : `${count} câu`}
                  </span>
                </div>
                <p className="text-[10px] text-outline truncate mt-0.5">{item.desc}</p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Master-Detail Layout */}
      <div
        key={`${conceptSlug}:${depthTier}`}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start bo-subtab-enter"
      >
        <ExpertQuestionListSidebar
          conceptSlug={conceptSlug}
          depthTier={depthTier}
          questions={filteredTierQuestions}
          loading={loadingQuestions}
          editingId={editingId}
          onCreateNew={() => resetToNewQuestion(depthTier)}
          onSelectQuestion={loadQuestionIntoEditor}
          onRequestDelete={(id) => {
            setDeleteError(null)
            setConfirmDeleteId(id)
          }}
        />

        <ExpertRubricEditorPanel
          conceptSlug={conceptSlug}
          depthTier={depthTier}
          editingId={editingId}
          taskType={taskType}
          prompt={prompt}
          onPromptChange={setPrompt}
          mcqOptions={mcqOptions}
          onMcqOptionsChange={setMcqOptions}
          correctOptionKey={correctOptionKey}
          onCorrectOptionKeyChange={setCorrectOptionKey}
          criteria={criteria}
          onCriteriaChange={setCriteria}
          refExp={refExp}
          onRefExpChange={setRefExp}
          totalWeight={totalWeight}
          isWeightValid={isWeightValid}
          isMcqValid={isMcqValid}
          hasAllKeywords={hasAllKeywords}
          submitting={submitting}
          statusMsg={statusMsg}
          errorMsg={errorMsg}
          onError={setErrorMsg}
          onResetToNew={() => resetToNewQuestion(depthTier)}
          onSave={() => void handleSave()}
          buildRubricPayload={buildRubricPayload}
          dryRunResetKey={`${conceptSlug}:${editingId ?? 'new'}:${depthTier}`}
        />
      </div>

      <SafetyConfirmModal
        isOpen={Boolean(confirmDeleteId)}
        variant="danger"
        title="Xác nhận gỡ câu hỏi khỏi ngân hàng đề"
        description="Câu hỏi sẽ được đánh dấu ngừng hoạt động (soft-delete) để không ảnh hưởng lịch sử làm bài cũ của học viên."
        confirmLabel="Xác nhận xóa"
        errorMessage={deleteError}
        isSubmitting={deletingQuestion}
        onCancel={() => {
          setDeleteError(null)
          setConfirmDeleteId(null)
        }}
        onConfirm={() => {
          if (confirmDeleteId) void handleConfirmDelete(confirmDeleteId)
        }}
      />
    </section>
  )
}
