import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import {
  DEPTH_TIER_META,
  defaultRubricRows,
  serializeQuestionSnapshot,
} from '../../components/expert/questionEditorMeta'
import { ExpertQuestionsTopBar } from '../../components/expert/ExpertTierCoverageStrip'
import { SafetyConfirmModal } from '../../components/ui/SafetyConfirmModal'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import { useExpertDomainConcepts } from '../../hooks/useExpertDomainConcepts'
import { getCached, invalidateCache, isCacheFresh, setCached } from '../../utils/backofficeCache'
import type {
  ExpertQuestionItem,
  ExpertTaskType,
} from '../../types/expert'

export interface ExpertQuestionsPageProps {
  embedded?: boolean
  onDataMutated?: () => void
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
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
  const [questions, setQuestions] = useState<ExpertQuestionItem[]>(
    () => (conceptSlug ? getCached<ExpertQuestionItem[]>(`cms-questions:${conceptSlug}`) : null) ?? [],
  )
  const [loadingQuestions, setLoadingQuestions] = useState(
    () => Boolean(conceptSlug) && !getCached<ExpertQuestionItem[]>(`cms-questions:${conceptSlug}`),
  )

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
  const [baselineSnapshot, setBaselineSnapshot] = useState('')
  const [pendingSwitchAction, setPendingSwitchAction] = useState<(() => void) | null>(null)

  const currentSnapshot = useMemo(
    () =>
      serializeQuestionSnapshot({
        depthTier,
        taskType,
        prompt,
        mcqOptions,
        correctOptionKey,
        criteria,
        refExp,
      }),
    [depthTier, taskType, prompt, mcqOptions, correctOptionKey, criteria, refExp],
  )
  const isDirty = Boolean(baselineSnapshot) && currentSnapshot !== baselineSnapshot
  const studioSetIsDirty = studio?.setIsDirty
  const studioRequestGuard = studio?.requestGuardedAction

  useEffect(() => {
    studioSetIsDirty?.(isDirty)
    return () => studioSetIsDirty?.(false)
  }, [isDirty, studioSetIsDirty])

  const guardQuestionAction = useCallback(
    (action: () => void) => {
      if (!isDirty) {
        action()
        return
      }
      if (studioRequestGuard) {
        studioRequestGuard(action)
        return
      }
      setPendingSwitchAction(() => action)
    },
    [isDirty, studioRequestGuard],
  )

  const resetToNewQuestion = useCallback(
    (tier: number, shouldFocus = false) => {
      const meta = DEPTH_TIER_META.find((m) => m.tier === tier) ?? DEPTH_TIER_META[2]
      const emptyCriteria = defaultRubricRows()
      const emptyMcq = { A: '', B: '', C: '', D: '' }
      setEditingId(null)
      setDepthTier(tier)
      studioSetDepthTier?.(tier)
      setTaskType(meta.defaultTask)
      setPrompt('')
      setMcqOptions(emptyMcq)
      setCorrectOptionKey('A')
      setCriteria(emptyCriteria)
      setRefExp('')
      setStatusMsg(null)
      setErrorMsg(null)
      setBaselineSnapshot(
        serializeQuestionSnapshot({
          depthTier: tier,
          taskType: meta.defaultTask,
          prompt: '',
          mcqOptions: emptyMcq,
          correctOptionKey: 'A',
          criteria: emptyCriteria,
          refExp: '',
        }),
      )
      if (shouldFocus && typeof document !== 'undefined') {
        if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current)
        focusTimerRef.current = window.setTimeout(() => {
          focusTimerRef.current = null
          document.getElementById('scr16-prompt-textarea')?.focus()
        }, 0)
      }
    },
    [studioSetDepthTier],
  )

  const focusTimerRef = useRef<number | null>(null)
  useEffect(() => () => {
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current)
  }, [])
  const loadQuestionIntoEditor = useCallback(
    (q: ExpertQuestionItem) => {
      const nextMcq = {
        A: q.options?.A ?? '',
        B: q.options?.B ?? '',
        C: q.options?.C ?? '',
        D: q.options?.D ?? '',
      }
      const key = (q.correct_option_key?.toUpperCase() ?? 'A') as 'A' | 'B' | 'C' | 'D'
      const nextCorrectKey = ['A', 'B', 'C', 'D'].includes(key) ? key : 'A'
      const nextCriteria =
        q.rubric && q.rubric.criteria.length > 0
          ? q.rubric.criteria.map((c) => ({
              name: c.name,
              weight: c.weight,
              keywords: (c.required_keywords || []).join(', '),
              socratic_hint: c.socratic_hint ?? '',
            }))
          : defaultRubricRows()
      const nextRefExp = q.rubric ? q.rubric.reference_explanation : ''
      setEditingId(q.id)
      setDepthTier(q.depth_tier)
      studioSetDepthTier?.(q.depth_tier)
      setTaskType(q.task_type)
      setPrompt(q.prompt)
      setMcqOptions(nextMcq)
      setCorrectOptionKey(nextCorrectKey)
      setCriteria(nextCriteria)
      setRefExp(nextRefExp)
      setStatusMsg(null)
      setErrorMsg(null)
      setBaselineSnapshot(
        serializeQuestionSnapshot({
          depthTier: q.depth_tier,
          taskType: q.task_type,
          prompt: q.prompt,
          mcqOptions: nextMcq,
          correctOptionKey: nextCorrectKey,
          criteria: nextCriteria,
          refExp: nextRefExp,
        }),
      )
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
      const key = `cms-questions:${slug}`
      const cached = !silent ? getCached<ExpertQuestionItem[]>(key) : null
      const hydrate = (list: ExpertQuestionItem[]) => {
        const activeTier = depthTierRef.current
        const firstInTier = list.find((q) => q.depth_tier === activeTier)
        if (firstInTier) loadQuestionIntoEditor(firstInTier)
        else resetToNewQuestion(activeTier)
      }
      if (cached) {
        setQuestions(cached)
        if (autoHydrateTier) hydrate(cached)
        setLoadingQuestions(false)
        if (isCacheFresh(key, 15_000)) return
      } else if (!silent) {
        setLoadingQuestions(true)
        setErrorMsg(null)
      }
      try {
        const res = await apiExpertListQuestions(slug)
        setCached(key, res.questions)
        setQuestions(res.questions)
        if (autoHydrateTier && !cached) hydrate(res.questions)
      } catch (err) {
        if (!silent && !cached) {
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
      reference_explanation: refExp.trim(),
    }
  }

  async function handleSave() {
    setErrorMsg(null)
    setStatusMsg(null)
    if (prompt.trim().length < 5) {
      setErrorMsg('Nội dung câu hỏi phải có ít nhất 5 ký tự.')
      return
    }
    if (taskType !== 'mcq' && !refExp.trim()) {
      setErrorMsg('Vui lòng nhập đáp án tham chiếu chuẩn (reference_explanation) cho câu tự luận.')
      return
    }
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
        if (onNotify) onNotify(msg, 'success')
        else setStatusMsg(msg)
      } else {
        const res = await apiExpertCreateQuestion(conceptSlug, payload)
        const msg = `Đã tạo câu hỏi mới thành công (v${res.version}).`
        if (onNotify) onNotify(msg, 'success')
        else setStatusMsg(msg)
        setEditingId(res.item_id)
      }
      setBaselineSnapshot(currentSnapshot)
      invalidateCache(`cms-questions:${conceptSlug}`)
      await loadQuestions(conceptSlug, false, false)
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
      if (onNotify) onNotify(msg, 'success')
      else setStatusMsg(msg)
      invalidateCache(`cms-questions:${conceptSlug}`)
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
      <ExpertQuestionsTopBar
        embedded={embedded}
        domains={domains}
        selectedDomain={selectedDomain}
        onSelectDomain={(nextDom) => guardQuestionAction(() => setSelectedDomain(nextDom))}
        conceptSlug={conceptSlug}
        onSelectConcept={(nextConcept) =>
          guardQuestionAction(() => {
            setConceptSlug(nextConcept)
            setEditingId(null)
          })
        }
        conceptQuery={conceptQuery}
        onConceptQueryChange={setConceptQuery}
        matchingConcepts={matchingConcepts}
        taskType={taskType}
        onTaskTypeChange={setTaskType}
        depthTier={depthTier}
        tierCounts={tierCounts}
        onSelectTier={(tier) => guardQuestionAction(() => handleSelectTier(tier))}
      />

      {/* Master-Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <ExpertQuestionListSidebar
          conceptSlug={conceptSlug}
          depthTier={depthTier}
          questions={filteredTierQuestions}
          loading={loadingQuestions}
          editingId={editingId}
          onCreateNew={() => guardQuestionAction(() => resetToNewQuestion(depthTier, true))}
          onSelectQuestion={(q) => guardQuestionAction(() => loadQuestionIntoEditor(q))}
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
          onResetToNew={() => resetToNewQuestion(depthTier, true)}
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

      <SafetyConfirmModal
        isOpen={pendingSwitchAction !== null}
        variant="warning"
        title="Bạn có thay đổi câu hỏi chưa được lưu"
        description="Nếu chuyển tầng hoặc chủ đề khác, các chỉnh sửa chưa lưu trên câu hỏi hiện tại sẽ bị hủy bỏ."
        cancelLabel="Ở lại chỉnh sửa"
        confirmLabel="Hủy thay đổi & Chuyển"
        onCancel={() => setPendingSwitchAction(null)}
        onConfirm={() => {
          const fn = pendingSwitchAction
          setPendingSwitchAction(null)
          fn?.()
        }}
      />
    </section>
  )
}
