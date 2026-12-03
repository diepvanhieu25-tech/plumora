import { useCallback, useEffect, useState } from 'react'
import { Database, Plus, Search } from 'lucide-react'
import {
  apiExpertDryRunCodeChallenge,
  apiExpertListCodeChallenges,
  apiExpertPublishCodeChallenge,
} from '../../api'
import { ExpertChallengeCodeEditor } from '../../components/expert/ExpertChallengeCodeEditor'
import {
  ExpertChallengeTestCasesPanel,
  type TestCaseRow,
} from '../../components/expert/ExpertChallengeTestCasesPanel'
import { useAutoRefresh } from '../../hooks/useAutoRefresh'
import { useExpertDomainConcepts } from '../../hooks/useExpertDomainConcepts'
import type {
  BackOfficeView,
  CodeLanguage,
  ExpertCodeChallengeItem,
  SandboxTestResultItem,
} from '../../types/expert'

export interface ExpertCodeChallengesPageProps {
  embedded?: boolean
  onDataMutated?: () => void
  onNavigate?: (view: BackOfficeView, params?: { domainSlug?: string; conceptSlug?: string }) => void
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void
}

function defaultStarterForLanguage(lang: CodeLanguage): string {
  if (lang === 'sql') return 'SELECT id, name FROM items;'
  if (lang === 'javascript') return 'function solve(x) {\n  return x;\n}\n'
  return 'def solve(x):\n    return x\n'
}

function defaultSolutionForLanguage(lang: CodeLanguage): string {
  if (lang === 'sql') return 'SELECT id, name FROM items ORDER BY id ASC;'
  if (lang === 'javascript') return 'function solve(x) {\n  return x * 2;\n}\n'
  return 'def solve(x):\n    return x * 2\n'
}

function extractTestResultsFromError(err: unknown): SandboxTestResultItem[] {
  if (err && typeof err === 'object' && 'detail' in err) {
    const detail = (err as { detail?: { test_results?: unknown } }).detail
    if (Array.isArray(detail?.test_results)) {
      return detail.test_results as SandboxTestResultItem[]
    }
  }
  return []
}

export function ExpertCodeChallengesPage({
  embedded = false,
  onDataMutated,
  onNavigate,
  onNotify,
}: ExpertCodeChallengesPageProps = {}) {
  void onNavigate
  const {
    domains,
    selectedDomain,
    setSelectedDomain,
    conceptSlug,
    setConceptSlug,
    conceptQuery,
    setConceptQuery,
    matchingConcepts,
  } = useExpertDomainConcepts('net-internet')
  const [existingChallenges, setExistingChallenges] = useState<ExpertCodeChallengeItem[]>([])
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(null)

  // Form state
  const [title, setTitle] = useState('')
  const [language, setLanguage] = useState<CodeLanguage>('python')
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
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải bài tập Code Sandbox')
        }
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
    return {
      title: title.trim() || `Bài tập thực hành ${conceptSlug}`,
      language,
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
      const msg = `Dry-Run thành công (chưa lưu DB): Solution pass ${res.passed_tests}/${res.total_tests} (${res.runtime_ms}ms), Starter code fail đúng yêu cầu.`
      setStatusMsg(msg)
      onNotify?.(msg, 'success')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi chạy thử Sandbox (Dry-Run)'
      setErrorMsg(msg)
      onNotify?.(msg, 'error')
      setVerificationResults(extractTestResultsFromError(err))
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
      const msg = `Kiểm chứng kép thành công (v${res.version}): Solution pass 100%, Starter code fail đúng yêu cầu (${res.validation_run.runtime_ms}ms).`
      setStatusMsg(msg)
      onNotify?.(msg, 'success')
      const refreshed = await apiExpertListCodeChallenges(conceptSlug)
      setExistingChallenges(refreshed.challenges)
      setSelectedChallengeId(res.item_id)
      onDataMutated?.()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi kiểm chứng bài tập Code Sandbox'
      setErrorMsg(msg)
      onNotify?.(msg, 'error')
      setVerificationResults(extractTestResultsFromError(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section
      className="w-full space-y-5 text-on-surface"
      data-testid="scr17-expert-code"
    >
      {/* Flat Top Bar */}
      <div className="pb-4 border-b border-outline-variant space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          {embedded ? (
            <p className="text-xs text-on-surface-variant">
              Thiết kế &amp; kiểm chứng kép bài tập thực hành Python / SQL / JavaScript cho chủ đề trong CMS ({selectedDomain}).
            </p>
          ) : (
            <div>
              <h1 className="text-xl font-bold text-on-surface tracking-tight">
                Thiết kế Bài tập Code Sandbox &amp; Kiểm chứng Kép
              </h1>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Nạp bài tập hiện có từ CSDL, hỗ trợ Python / SQL / JavaScript và kiểm chứng đồng thời cả mã chuẩn lẫn mã khởi đầu lỗi.
              </p>
            </div>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => resetToNewChallenge(language)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary-container/50 border border-primary/30 text-on-primary-container text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tạo bản mới</span>
            </button>
          </div>
        </div>

        {/* Selectors: Domain, Concept, Language, Timeout, RAM */}
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${embedded ? 'lg:grid-cols-5' : 'lg:grid-cols-6'} gap-3`}>
          {!embedded && (
            <div className="lg:col-span-1">
              <label
                htmlFor="scr17-domain-select"
                className="block text-[11px] font-bold text-outline mb-1"
              >
                Lĩnh vực
              </label>
              <select
                id="scr17-domain-select"
                value={selectedDomain}
                onChange={(e) => setSelectedDomain(e.target.value)}
                className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-2 text-xs font-bold"
              >
                {domains.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="lg:col-span-2">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="scr17-concept-select"
                className="text-[11px] font-bold text-outline"
              >
                Khái niệm (Node)
              </label>
              <div className="relative w-36">
                <Search className="w-3 h-3 text-outline absolute left-2 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={conceptQuery}
                  onChange={(e) => setConceptQuery(e.target.value)}
                  data-testid="expert-code-concept-search"
                  placeholder="Tìm chủ đề..."
                  aria-label="Tìm nhanh chủ đề"
                  className="w-full pl-6 pr-1.5 py-0.5 rounded border border-outline-variant bg-surface-bright text-[11px] focus:border-primary focus:outline-none"
                />
              </div>
            </div>
            <select
              id="scr17-concept-select"
              value={conceptSlug}
              onChange={(e) => setConceptSlug(e.target.value)}
              className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-2 text-xs font-mono font-bold"
            >
              {matchingConcepts.map((c) => (
                <option key={c.slug} value={c.slug}>
                  [T{c.tier}] {c.title} ({c.slug})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="scr17-language-select"
              className="block text-[11px] font-bold text-outline mb-1"
            >
              Ngôn ngữ thực thi
            </label>
            <select
              id="scr17-language-select"
              value={language}
              onChange={(e) => setLanguage(e.target.value as CodeLanguage)}
              className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-2 text-xs font-mono font-bold"
            >
              <option value="python">Python 3.12</option>
              <option value="sql">SQL (SQLite)</option>
              <option value="javascript">JavaScript (Node)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="scr17-timeout-input"
              className="block text-[11px] font-bold text-outline mb-1"
            >
              Timeout (200–3000ms)
            </label>
            <input
              id="scr17-timeout-input"
              type="number"
              min={200}
              max={3000}
              step={100}
              value={timeoutMs}
              onChange={(e) => setTimeoutMs(Number(e.target.value))}
              className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label
              htmlFor="scr17-memory-input"
              className="block text-[11px] font-bold text-outline mb-1"
            >
              RAM tối đa (32–128MB)
            </label>
            <input
              id="scr17-memory-input"
              type="number"
              min={32}
              max={128}
              step={16}
              value={memoryLimitMb}
              onChange={(e) => setMemoryLimitMb(Number(e.target.value))}
              className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-2 text-xs font-mono"
            />
          </div>
        </div>

        {/* Existing Versions Strip */}
        {existingChallenges.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant/60 text-xs">
            <span className="font-bold text-outline">Phiên bản trong CSDL:</span>
            {existingChallenges.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => hydrateFromChallenge(ch)}
                className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] cursor-pointer ${
                  selectedChallengeId === ch.id
                    ? 'bg-primary-container border-primary text-on-primary-container font-bold'
                    : 'bg-background border-outline-variant text-on-surface-variant'
                }`}
              >
                v{ch.version} • {ch.language} {ch.is_active ? '(Active)' : '(Archived)'}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label htmlFor="scr17-title-input" className="block text-xs font-bold text-on-surface mb-1">
              Tiêu đề bài tập
            </label>
            <input
              id="scr17-title-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="vd: Tối ưu truy vấn tránh N+1 Query"
              className="w-full rounded-lg border border-outline-variant bg-background px-3 py-2 text-xs focus:bg-surface-bright focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="scr17-prompt-textarea"
              className="block text-xs font-bold text-on-surface mb-1"
            >
              Đề bài &amp; Yêu cầu Refactoring
            </label>
            <input
              id="scr17-prompt-textarea"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Mô tả lỗi cần sửa và điều kiện nghiệm thu..."
              className="w-full rounded-lg border border-outline-variant bg-background px-3 py-2 text-xs focus:bg-surface-bright focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* SQL Setup Schema Editor (only when language === 'sql') */}
        {language === 'sql' && (
          <div className="space-y-1.5" data-testid="setup-sql-editor">
            <label
              htmlFor="scr17-setup-sql"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-on-surface"
            >
              <Database className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
              <span>Schema &amp; Dữ liệu Khởi tạo SQL (setup_sql)</span>
            </label>
            <textarea
              id="scr17-setup-sql"
              rows={4}
              value={setupSql}
              onChange={(e) => setSetupSql(e.target.value)}
              placeholder="CREATE TABLE items (id INT, name TEXT); INSERT INTO items VALUES (1, 'A');"
              spellCheck={false}
              className="w-full rounded-xl border border-obsidian-border bg-obsidian text-obsidian-accent p-3 font-mono text-xs focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Main Two-Column Editor & Test Suite */}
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
    </section>
  )
}
