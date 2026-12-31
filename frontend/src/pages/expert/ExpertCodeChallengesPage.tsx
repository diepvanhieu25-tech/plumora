import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  apiExpertArchiveCodeChallenge,
  apiExpertDryRunCodeChallenge,
  apiExpertListCodeChallenges,
  apiExpertPublishCodeChallenge,
} from '../../api'
import { ExpertChallengeCodeEditor } from '../../components/expert/ExpertChallengeCodeEditor'
import { ExpertChallengeMetadataBar } from '../../components/expert/ExpertChallengeMetadataBar'
import {
  defaultReviewLabConfig,
  defaultSolutionForLanguage,
  defaultStarterForLanguage,
  extractTestResultsFromError,
} from '../../utils/challengeDefaults'
import {
  ExpertChallengeTestCasesPanel,
  type TestCaseRow,
} from '../../components/expert/ExpertChallengeTestCasesPanel'
import { ExpertReviewLabConfigPanel } from '../../components/expert/ExpertReviewLabConfigPanel'
import { SafetyConfirmModal } from '../../components/ui/SafetyConfirmModal'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import { useOptionalBackOfficeStudio } from '../../hooks/useBackOfficeStudio'
import { useExpertDomainConcepts } from '../../hooks/useExpertDomainConcepts'
import { getCached, invalidateCache, isCacheFresh, setCached } from '../../utils/backofficeCache'
import type {
  CodeLanguage,
  EngineeringLabType,
  ExpertCodeChallengeItem,
  SandboxTestResultItem,
} from '../../types/expert'

export interface ExpertCodeChallengesPageProps {
  embedded?: boolean
  onDataMutated?: () => void
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

export function ExpertCodeChallengesPage({
  embedded = false,
  onDataMutated,
  onNotify,
}: ExpertCodeChallengesPageProps = {}) {
  const studio = useOptionalBackOfficeStudio()
  const {
    domains,
    selectedDomain,
    setSelectedDomain,
    conceptSlug,
    setConceptSlug,
    conceptQuery,
    setConceptQuery,
    matchingConcepts,
  } = useExpertDomainConcepts('net-internet', embedded)
  const [existingChallenges, setExistingChallenges] = useState<ExpertCodeChallengeItem[]>(
    () => (conceptSlug ? getCached<ExpertCodeChallengeItem[]>(`cms-labs:${conceptSlug}`) : null) ?? [],
  )
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [language, setLanguage] = useState<CodeLanguage>('python')
  const [labType, setLabType] = useState<EngineeringLabType>('code_fix')
  const [labConfig, setLabConfig] = useState<Record<string, unknown>>({})
  const [timeoutMs, setTimeoutMs] = useState(3000)
  const focusTimerRef = useRef<number | null>(null)
  useEffect(() => () => {
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current)
  }, [])
  const [memoryLimitMb, setMemoryLimitMb] = useState(128)
  const [prompt, setPrompt] = useState('')
  const [setupSql, setSetupSql] = useState('')
  const [starterCode, setStarterCode] = useState(defaultStarterForLanguage('python'))
  const [solutionCode, setSolutionCode] = useState(defaultSolutionForLanguage('python'))
  const [testCases, setTestCases] = useState<TestCaseRow[]>([
    { name: 'Test 1', call: 'solve(5)', expected: '10', is_hidden: false },
  ])

  const [submitting, setSubmitting] = useState(false)
  const [dryRunning, setDryRunning] = useState(false)
  const [loadingChallenges, setLoadingChallenges] = useState(
    () => Boolean(conceptSlug) && !getCached<ExpertCodeChallengeItem[]>(`cms-labs:${conceptSlug}`),
  )
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [verificationResults, setVerificationResults] = useState<SandboxTestResultItem[]>([])
  const [verificationMeta, setVerificationMeta] = useState<{
    runtimeMs: number
    memoryKb: number
    starterFailed: boolean
  } | null>(null)
  const [baselineSnapshot, setBaselineSnapshot] = useState('')
  const [pendingGuardAction, setPendingGuardAction] = useState<(() => void) | null>(null)
  const [confirmArchiveChallenge, setConfirmArchiveChallenge] = useState<ExpertCodeChallengeItem | null>(null)
  const [archivingLab, setArchivingLab] = useState(false)
  const [archiveError, setArchiveError] = useState<string | null>(null)

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        title,
        language,
        labType,
        labConfig,
        timeoutMs,
        memoryLimitMb,
        prompt,
        setupSql,
        starterCode,
        solutionCode,
        testCases,
      }),
    [title, language, labType, labConfig, timeoutMs, memoryLimitMb, prompt, setupSql, starterCode, solutionCode, testCases],
  )
  const isDirty = Boolean(baselineSnapshot) && currentSnapshot !== baselineSnapshot
  const studioSetIsDirty = studio?.setIsDirty
  const studioRequestGuard = studio?.requestGuardedAction

  useEffect(() => {
    studioSetIsDirty?.(isDirty)
    return () => studioSetIsDirty?.(false)
  }, [isDirty, studioSetIsDirty])

  const guardLabAction = useCallback(
    (action: () => void) => {
      if (!isDirty) {
        action()
        return
      }
      if (studioRequestGuard) {
        studioRequestGuard(action)
        return
      }
      setPendingGuardAction(() => action)
    },
    [isDirty, studioRequestGuard],
  )

  const hydrateFromChallenge = useCallback((ch: ExpertCodeChallengeItem) => {
    const nextTests =
      ch.test_cases.length > 0
        ? ch.test_cases.map((tc) => ({
            name: tc.name,
            call: tc.call,
            expected: typeof tc.expected === 'string' ? tc.expected : JSON.stringify(tc.expected),
            is_hidden: Boolean(tc.is_hidden),
          }))
        : [{ name: 'Test 1', call: 'solve(5)', expected: '10', is_hidden: false }]
    const nextLabType = ch.lab_type ?? 'code_fix'
    const nextCfg = ch.lab_config ? { ...ch.lab_config } : {}
    const nextSetupSql = ch.setup_sql ?? ''
    setSelectedChallengeId(ch.id)
    setTitle(ch.title)
    setLanguage(ch.language)
    setLabType(nextLabType)
    setLabConfig(nextCfg)
    setTimeoutMs(ch.timeout_ms)
    setMemoryLimitMb(ch.memory_limit_mb)
    setPrompt(ch.prompt)
    setSetupSql(nextSetupSql)
    setStarterCode(ch.buggy_starter_code)
    setSolutionCode(ch.solution_code)
    setTestCases(nextTests)
    setVerificationResults([])
    setVerificationMeta(null)
    setStatusMsg(null)
    setErrorMsg(null)
    setBaselineSnapshot(
      JSON.stringify({
        title: ch.title,
        language: ch.language,
        labType: nextLabType,
        labConfig: nextCfg,
        timeoutMs: ch.timeout_ms,
        memoryLimitMb: ch.memory_limit_mb,
        prompt: ch.prompt,
        setupSql: nextSetupSql,
        starterCode: ch.buggy_starter_code,
        solutionCode: ch.solution_code,
        testCases: nextTests,
      }),
    )
  }, [])

  const resetToNewChallenge = useCallback((lang: CodeLanguage = 'python', shouldFocus = false) => {
    const nextStarter = defaultStarterForLanguage(lang)
    const nextSolution = defaultSolutionForLanguage(lang)
    const nextTests = [
      {
        name: 'Test 1',
        call: lang === 'sql' ? 'query' : 'solve(5)',
        expected: lang === 'sql' ? '[]' : '10',
        is_hidden: false,
      },
    ]
    setSelectedChallengeId(null)
    setTitle('')
    setLanguage(lang)
    setLabType('code_fix')
    setLabConfig({})
    setTimeoutMs(3000)
    setMemoryLimitMb(128)
    setPrompt('')
    setSetupSql('')
    setStarterCode(nextStarter)
    setSolutionCode(nextSolution)
    setTestCases(nextTests)
    setVerificationResults([])
    setVerificationMeta(null)
    setStatusMsg(null)
    setErrorMsg(null)
    setBaselineSnapshot(
      JSON.stringify({
        title: '',
        language: lang,
        labType: 'code_fix',
        labConfig: {},
        timeoutMs: 3000,
        memoryLimitMb: 128,
        prompt: '',
        setupSql: '',
        starterCode: nextStarter,
        solutionCode: nextSolution,
        testCases: nextTests,
      }),
    )
    if (shouldFocus && typeof document !== 'undefined') {
      if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current)
      focusTimerRef.current = window.setTimeout(() => {
        focusTimerRef.current = null
        document.getElementById('scr17-title-input')?.focus()
      }, 0)
    }
  }, [])

  const loadChallenges = useCallback(
    async (slug: string, silent = false) => {
      if (!slug) return
      const key = `cms-labs:${slug}`
      const cached = !silent ? getCached<ExpertCodeChallengeItem[]>(key) : null
      const hydrate = (list: ExpertCodeChallengeItem[]) => {
        if (list.length > 0) hydrateFromChallenge(list[0])
        else resetToNewChallenge('python')
      }
      if (cached) {
        setExistingChallenges(cached)
        hydrate(cached)
        setLoadingChallenges(false)
        if (isCacheFresh(key, 15_000)) return
      } else if (!silent) {
        setErrorMsg(null)
        setLoadingChallenges(true)
      }
      try {
        const res = await apiExpertListCodeChallenges(slug)
        setCached(key, res.challenges)
        setExistingChallenges(res.challenges)
        if (!silent && !cached) hydrate(res.challenges)
      } catch (err) {
        if (!silent && !cached) {
          setExistingChallenges([])
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải bài tập Engineering Lab')
        }
      } finally {
        if (!silent) setLoadingChallenges(false)
      }
    },
    [hydrateFromChallenge, resetToNewChallenge],
  )

  useEffect(() => {
    void loadChallenges(conceptSlug, false)
  }, [conceptSlug, loadChallenges])

  useAutoRefresh(
    () => {
      if (conceptSlug) void loadChallenges(conceptSlug, true)
    },
    {
      intervalMs: 45_000,
      enabled: Boolean(conceptSlug) && !submitting && !dryRunning && !prompt.trim(),
    },
  )

  function parseExpected(raw: string): unknown {
    try {
      return JSON.parse(raw)
    } catch {
      return raw
    }
  }

  function buildChallengePayload() {
    const cleanLabConfig = Array.isArray(labConfig.mitigation_steps)
      ? {
          ...labConfig,
          mitigation_steps: labConfig.mitigation_steps
            .filter((s): s is string => typeof s === 'string')
            .map((s) => s.trim())
            .filter(Boolean),
        }
      : labConfig

    return {
      title: title.trim(),
      language,
      lab_type: labType,
      lab_config: cleanLabConfig,
      prompt: prompt.trim(),
      buggy_starter_code: starterCode,
      solution_code: solutionCode,
      test_cases: testCases.map((tc) => ({
        name: tc.name,
        call: tc.call,
        expected: parseExpected(tc.expected),
        is_hidden: tc.is_hidden,
      })),
      timeout_ms: Math.min(3000, Math.max(200, timeoutMs)),
      memory_limit_mb: Math.min(128, Math.max(32, memoryLimitMb)),
      setup_sql: language === 'sql' ? setupSql.trim() || null : null,
    }
  }

  function validateChallengeBeforeRun(): string | null {
    if (title.trim().length < 3) return 'Tiêu đề bài tập Lab phải có ít nhất 3 ký tự.'
    if (prompt.trim().length < 5) return 'Đề bài & yêu cầu nghiệm thu phải có ít nhất 5 ký tự.'
    return null
  }

  async function handleDryRun() {
    const valErr = validateChallengeBeforeRun()
    if (valErr) {
      setErrorMsg(valErr)
      onNotify?.(valErr, 'error')
      return
    }
    setErrorMsg(null)
    setStatusMsg(null)
    setVerificationResults([])
    setVerificationMeta(null)
    setDryRunning(true)
    try {
      const res = await apiExpertDryRunCodeChallenge(buildChallengePayload())
      setVerificationResults(
        (res.test_results || []).map((tr) => ({
          name: tr.name,
          passed: tr.passed,
          error: tr.error ?? undefined,
        })),
      )
      setVerificationMeta({
        runtimeMs: res.runtime_ms,
        memoryKb: res.memory_kb,
        starterFailed: res.starter_failed,
      })
      const msg = `Kiểm định thành công (chưa lưu DB): đạt ${res.passed_tests}/${res.total_tests} hạng mục (${res.runtime_ms}ms).`
      setStatusMsg(msg)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi chạy thử kiểm định (Dry-Run)'
      setErrorMsg(msg)
      setVerificationResults(extractTestResultsFromError(err) as SandboxTestResultItem[])
    } finally {
      setDryRunning(false)
    }
  }

  async function handlePublish() {
    const valErr = validateChallengeBeforeRun()
    if (valErr) {
      setErrorMsg(valErr)
      onNotify?.(valErr, 'error')
      return
    }
    setErrorMsg(null)
    setStatusMsg(null)
    setVerificationResults([])
    setVerificationMeta(null)
    setSubmitting(true)
    try {
      const res = await apiExpertPublishCodeChallenge(conceptSlug, buildChallengePayload())
      setVerificationResults(res.validation_run.test_results || [])
      setVerificationMeta({
        runtimeMs: res.validation_run.runtime_ms,
        memoryKb: res.validation_run.memory_kb,
        starterFailed: res.validation_run.starter_failed_at_least_one,
      })
      const msg = `Xuất bản Engineering Lab thành công (v${res.version}, ${res.validation_run.runtime_ms}ms).`
      if (onNotify) onNotify(msg, 'success')
      else setStatusMsg(msg)
      setBaselineSnapshot(currentSnapshot)
      invalidateCache(`cms-labs:${conceptSlug}`)
      const refreshed = await apiExpertListCodeChallenges(conceptSlug)
      setCached(`cms-labs:${conceptSlug}`, refreshed.challenges)
      setExistingChallenges(refreshed.challenges)
      setSelectedChallengeId(res.item_id)
      onDataMutated?.()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi kiểm chứng bài tập Engineering Lab'
      setErrorMsg(msg)
      onNotify?.(msg, 'error')
      setVerificationResults(extractTestResultsFromError(err) as SandboxTestResultItem[])
    } finally {
      setSubmitting(false)
    }
  }

  async function handleConfirmArchiveLab(ch: ExpertCodeChallengeItem) {
    setArchiveError(null)
    setArchivingLab(true)
    try {
      await apiExpertArchiveCodeChallenge(conceptSlug, ch.id)
      setConfirmArchiveChallenge(null)
      const msg = `Đã lưu trữ bài Lab v${ch.version} cho '${conceptSlug}'.`
      if (onNotify) onNotify(msg, 'success')
      else setStatusMsg(msg)
      invalidateCache(`cms-labs:${conceptSlug}`)
      await loadChallenges(conceptSlug, false)
      onDataMutated?.()
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : 'Không thể lưu trữ bài Lab')
    } finally {
      setArchivingLab(false)
    }
  }

  const isReviewMode = labType === 'pr_review' || labType === 'incident_triage'

  return (
    <section className="w-full space-y-5 text-on-surface" data-testid="scr17-expert-code">
      <ExpertChallengeMetadataBar
        embedded={embedded}
        domains={domains}
        selectedDomain={selectedDomain}
        onSelectDomain={(dom) => guardLabAction(() => setSelectedDomain(dom))}
        conceptSlug={conceptSlug}
        onSelectConcept={(slug) => guardLabAction(() => setConceptSlug(slug))}
        conceptQuery={conceptQuery}
        onConceptQueryChange={setConceptQuery}
        matchingConcepts={matchingConcepts}
        labType={labType}
        allowSandboxFallback={Boolean(labConfig.allow_code_sandbox_fallback)}
        onLabTypeChange={(nextType) => {
          setLabType(nextType)
          if (nextType === 'pr_review' || nextType === 'incident_triage') {
            const defaults = defaultReviewLabConfig(nextType)
            setLabConfig((prev) => ({
              ...defaults,
              ...prev,
              ...(nextType === 'incident_triage' && !prev.incident_log
                ? { incident_log: defaults.incident_log, incident_severity: defaults.incident_severity, mitigation_steps: defaults.mitigation_steps }
                : {}),
              ...(nextType === 'pr_review' && !prev.pr_branch
                ? { pr_branch: defaults.pr_branch, pr_author: defaults.pr_author, pr_summary: defaults.pr_summary }
                : {}),
            }))
          }
        }}
        language={language}
        onLanguageChange={setLanguage}
        timeoutMs={timeoutMs}
        onTimeoutChange={setTimeoutMs}
        memoryLimitMb={memoryLimitMb}
        onMemoryChange={setMemoryLimitMb}
        existingChallenges={existingChallenges}
        selectedChallengeId={selectedChallengeId}
        onHydrateChallenge={(ch) => guardLabAction(() => hydrateFromChallenge(ch))}
        onResetNew={() => guardLabAction(() => resetToNewChallenge(language, true))}
        onRequestArchiveActive={(ch) => {
          setArchiveError(null)
          setConfirmArchiveChallenge(ch)
        }}
        title={title}
        onTitleChange={setTitle}
        prompt={prompt}
        onPromptChange={setPrompt}
        setupSql={setupSql}
        onSetupSqlChange={setSetupSql}
      />

      {loadingChallenges ? (
        <div className="space-y-4">
          <div className="h-28 rounded-xl bg-surface-container-low animate-pulse" />
          <div className="h-64 rounded-xl bg-surface-container-low animate-pulse" />
        </div>
      ) : (
        <div className="space-y-5">
          {isReviewMode && (
            <ExpertReviewLabConfigPanel
              labType={labType}
              labConfig={labConfig}
              onLabConfigChange={setLabConfig}
              errorMsg={errorMsg}
              statusMsg={statusMsg}
              verificationResults={verificationResults}
              dryRunning={dryRunning}
              submitting={submitting}
              onDryRun={() => void handleDryRun()}
              onPublish={() => void handlePublish()}
              hideActionFooter={Boolean(labConfig.allow_code_sandbox_fallback)}
            />
          )}

          {(!isReviewMode || Boolean(labConfig.allow_code_sandbox_fallback)) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <ExpertChallengeCodeEditor
                starterCode={starterCode} solutionCode={solutionCode}
                onStarterCodeChange={setStarterCode} onSolutionCodeChange={setSolutionCode}
              />

              <ExpertChallengeTestCasesPanel
                conceptSlug={conceptSlug} language={language} testCases={testCases}
                onTestCasesChange={setTestCases} errorMsg={errorMsg} statusMsg={statusMsg}
                verificationResults={verificationResults} verificationMeta={verificationMeta}
                dryRunning={dryRunning} submitting={submitting}
                onDryRun={() => void handleDryRun()} onPublish={() => void handlePublish()}
              />
            </div>
          )}
        </div>
      )}
      <SafetyConfirmModal
        isOpen={Boolean(confirmArchiveChallenge)}
        variant="warning"
        title={`Lưu trữ Engineering Lab v${confirmArchiveChallenge?.version ?? ''}?`}
        description="Phiên bản đang hoạt động sẽ được chuyển vào kho lưu trữ (Archived). Hệ thống chặn thao tác này nếu đây là bài Lab duy nhất trên chủ đề đã xuất bản."
        confirmLabel="Xác nhận lưu trữ"
        errorMessage={archiveError}
        isSubmitting={archivingLab}
        onCancel={() => { setArchiveError(null); setConfirmArchiveChallenge(null) }}
        onConfirm={() => { if (confirmArchiveChallenge) void handleConfirmArchiveLab(confirmArchiveChallenge) }}
      />

      <SafetyConfirmModal
        isOpen={pendingGuardAction !== null}
        variant="warning"
        title="Bạn có thay đổi bài Lab chưa được lưu"
        description="Nếu chuyển phiên bản hoặc chủ đề khác, các thay đổi chưa lưu trong bài Lab sẽ bị hủy bỏ."
        cancelLabel="Ở lại chỉnh sửa"
        confirmLabel="Hủy thay đổi & Chuyển"
        onCancel={() => setPendingGuardAction(null)}
        onConfirm={() => { const fn = pendingGuardAction; setPendingGuardAction(null); fn?.() }}
      />
    </section>
  )
}
