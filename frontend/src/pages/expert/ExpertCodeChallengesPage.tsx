import { useCallback, useEffect, useState } from 'react'
import {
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
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import { useExpertDomainConcepts } from '../../hooks/useExpertDomainConcepts'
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
  const [existingChallenges, setExistingChallenges] = useState<ExpertCodeChallengeItem[]>([])
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [language, setLanguage] = useState<CodeLanguage>('python')
  const [labType, setLabType] = useState<EngineeringLabType>('code_fix')
  const [labConfig, setLabConfig] = useState<Record<string, unknown>>({})
  const [timeoutMs, setTimeoutMs] = useState(3000)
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
  const [loadingChallenges, setLoadingChallenges] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [verificationResults, setVerificationResults] = useState<SandboxTestResultItem[]>([])
  const [verificationMeta, setVerificationMeta] = useState<{
    runtimeMs: number
    memoryKb: number
    starterFailed: boolean
  } | null>(null)

  const hydrateFromChallenge = useCallback((ch: ExpertCodeChallengeItem) => {
    setSelectedChallengeId(ch.id)
    setTitle(ch.title)
    setLanguage(ch.language)
    setLabType(ch.lab_type ?? 'code_fix')
    setLabConfig(ch.lab_config ? { ...ch.lab_config } : {})
    setTimeoutMs(ch.timeout_ms)
    setMemoryLimitMb(ch.memory_limit_mb)
    setPrompt(ch.prompt)
    setSetupSql(ch.setup_sql ?? '')
    setStarterCode(ch.buggy_starter_code)
    setSolutionCode(ch.solution_code)
    setTestCases(
      ch.test_cases.length > 0
        ? ch.test_cases.map((tc) => ({
            name: tc.name,
            call: tc.call,
            expected:
              typeof tc.expected === 'string' ? tc.expected : JSON.stringify(tc.expected),
            is_hidden: Boolean(tc.is_hidden),
          }))
        : [{ name: 'Test 1', call: 'solve(5)', expected: '10', is_hidden: false }],
    )
    setVerificationResults([])
    setVerificationMeta(null)
    setStatusMsg(null)
    setErrorMsg(null)
  }, [])

  const resetToNewChallenge = useCallback((lang: CodeLanguage = 'python') => {
    setSelectedChallengeId(null)
    setTitle('')
    setLanguage(lang)
    setLabType('code_fix')
    setLabConfig({})
    setTimeoutMs(3000)
    setMemoryLimitMb(128)
    setPrompt('')
    setSetupSql('')
    setStarterCode(defaultStarterForLanguage(lang))
    setSolutionCode(defaultSolutionForLanguage(lang))
    setTestCases([
      {
        name: 'Test 1',
        call: lang === 'sql' ? 'query' : 'solve(5)',
        expected: lang === 'sql' ? '[]' : '10',
        is_hidden: false,
      },
    ])
    setVerificationResults([])
    setVerificationMeta(null)
    setStatusMsg(null)
    setErrorMsg(null)
  }, [])

  const loadChallenges = useCallback(
    async (slug: string, silent = false) => {
      if (!slug) return
      if (!silent) {
        setErrorMsg(null)
        setLoadingChallenges(true)
      }
      try {
        const res = await apiExpertListCodeChallenges(slug)
        setExistingChallenges(res.challenges)
        if (!silent) {
          if (res.challenges.length > 0) {
            hydrateFromChallenge(res.challenges[0])
          } else {
            resetToNewChallenge('python')
          }
        }
      } catch (err) {
        if (!silent) {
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
      title: title.trim() || `Bài tập thực hành ${conceptSlug}`,
      language,
      lab_type: labType,
      lab_config: cleanLabConfig,
      prompt: prompt.trim() || 'Hoàn thiện mã nguồn vượt qua toàn bộ kiểm thử.',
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

  async function handleDryRun() {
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
      onNotify?.(msg, 'success')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi chạy thử kiểm định (Dry-Run)'
      setErrorMsg(msg)
      onNotify?.(msg, 'error')
      setVerificationResults(extractTestResultsFromError(err) as SandboxTestResultItem[])
    } finally {
      setDryRunning(false)
    }
  }

  async function handlePublish() {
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
      setStatusMsg(msg)
      onNotify?.(msg, 'success')
      const refreshed = await apiExpertListCodeChallenges(conceptSlug)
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

  const isReviewMode = labType === 'pr_review' || labType === 'incident_triage'

  return (
    <section className="w-full space-y-5 text-on-surface" data-testid="scr17-expert-code">
      <ExpertChallengeMetadataBar
        embedded={embedded}
        domains={domains}
        selectedDomain={selectedDomain}
        onSelectDomain={setSelectedDomain}
        conceptSlug={conceptSlug}
        onSelectConcept={setConceptSlug}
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
        onHydrateChallenge={hydrateFromChallenge}
        onResetNew={() => resetToNewChallenge(language)}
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
        <div key={`${conceptSlug}:${labType}:${selectedChallengeId ?? 'new'}`} className="space-y-5 bo-subtab-enter">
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
                starterCode={starterCode}
                solutionCode={solutionCode}
                onStarterCodeChange={setStarterCode}
                onSolutionCodeChange={setSolutionCode}
              />

              <ExpertChallengeTestCasesPanel
                conceptSlug={conceptSlug}
                language={language}
                testCases={testCases}
                onTestCasesChange={setTestCases}
                errorMsg={errorMsg}
                statusMsg={statusMsg}
                verificationResults={verificationResults}
                verificationMeta={verificationMeta}
                dryRunning={dryRunning}
                submitting={submitting}
                onDryRun={() => void handleDryRun()}
                onPublish={() => void handlePublish()}
              />
            </div>
          )}
        </div>
      )}
    </section>
  )
}
