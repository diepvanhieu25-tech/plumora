import { useState } from 'react'
import { ChevronDown, Database, History, Plus, Search } from 'lucide-react'
import type {
  CodeLanguage,
  EngineeringLabType,
  ExpertCodeChallengeItem,
} from '../../types/expert'

interface ExpertChallengeMetadataBarProps {
  embedded: boolean
  domains: Array<{ slug: string; title: string }>
  selectedDomain: string
  onSelectDomain: (slug: string) => void
  conceptSlug: string
  onSelectConcept: (slug: string) => void
  conceptQuery: string
  onConceptQueryChange: (q: string) => void
  matchingConcepts: Array<{ slug: string; title: string; tier: number }>
  labType: EngineeringLabType
  onLabTypeChange: (next: EngineeringLabType) => void
  allowSandboxFallback?: boolean
  language: CodeLanguage
  onLanguageChange: (lang: CodeLanguage) => void
  timeoutMs: number
  onTimeoutChange: (val: number) => void
  memoryLimitMb: number
  onMemoryChange: (val: number) => void
  existingChallenges: ExpertCodeChallengeItem[]
  selectedChallengeId: string | null
  onHydrateChallenge: (ch: ExpertCodeChallengeItem) => void
  onResetNew: () => void
  onRequestArchiveActive?: (ch: ExpertCodeChallengeItem) => void
  title: string
  onTitleChange: (val: string) => void
  prompt: string
  onPromptChange: (val: string) => void
  setupSql: string
  onSetupSqlChange: (val: string) => void
}

export function ExpertChallengeMetadataBar({
  embedded,
  domains,
  selectedDomain,
  onSelectDomain,
  conceptSlug,
  onSelectConcept,
  conceptQuery,
  onConceptQueryChange,
  matchingConcepts,
  labType,
  onLabTypeChange,
  allowSandboxFallback = false,
  language,
  onLanguageChange,
  timeoutMs,
  onTimeoutChange,
  memoryLimitMb,
  onMemoryChange,
  existingChallenges,
  selectedChallengeId,
  onHydrateChallenge,
  onResetNew,
  onRequestArchiveActive,
  title,
  onTitleChange,
  prompt,
  onPromptChange,
  setupSql,
  onSetupSqlChange,
}: ExpertChallengeMetadataBarProps) {
  const [historyOpen, setHistoryOpen] = useState(false)
  const activeChallenge = existingChallenges.find((ch) => ch.is_active) ?? existingChallenges[0] ?? null
  const archivedChallenges = existingChallenges.filter((ch) => !ch.is_active)
  const showSandboxConfig =
    labType === 'code_fix' || labType === 'pr_audit' || allowSandboxFallback

  const topGridCols = showSandboxConfig
    ? embedded
      ? 'lg:grid-cols-4'
      : 'lg:grid-cols-7'
    : embedded
      ? 'lg:grid-cols-2'
      : 'lg:grid-cols-4'

  return (
    <div className="pb-4 border-b border-outline-variant space-y-4">
      {(!embedded || Boolean(onResetNew)) && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          {embedded ? (
            <span className="text-xs text-on-surface-variant font-medium">
              Cấu hình bài tập Engineering Lab (Code Sandbox / PR Review / Incident Triage)
            </span>
          ) : (
            <div>
              <h1 className="text-xl font-bold text-on-surface tracking-tight">
                Thiết kế Engineering Lab &amp; Code Sandbox
              </h1>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Hỗ trợ đồng bộ cả Code Sandbox (Python/SQL/JS), PR Review Lab và Incident Triage Lab.
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={onResetNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-container/50 border border-primary/30 text-on-primary-container text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tạo phiên bản mới</span>
          </button>
        </div>
      )}
      {!selectedChallengeId && (
        <div
          data-testid="lab-editor-mode-badge"
          className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-primary-container text-primary text-[11px] font-semibold"
        >
          Đang soạn phiên bản mới
        </div>
      )}

      <div className={`grid grid-cols-1 sm:grid-cols-2 ${topGridCols} gap-3`}>
        {!embedded && (
          <>
            <div>
              <label htmlFor="scr17-domain-select" className="block text-[11px] font-bold text-outline mb-1">
                Lĩnh vực
              </label>
              <select
                id="scr17-domain-select"
                value={selectedDomain}
                onChange={(e) => onSelectDomain(e.target.value)}
                className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-2 text-xs font-bold"
              >
                {domains.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="scr17-concept-select" className="text-[11px] font-bold text-outline">
                  Khái niệm (Node)
                </label>
                <div className="relative w-36">
                  <Search className="w-3 h-3 text-outline absolute left-2 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="search"
                    value={conceptQuery}
                    onChange={(e) => onConceptQueryChange(e.target.value)}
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
            onChange={(e) => onSelectConcept(e.target.value)}
            className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-2 text-xs font-mono font-bold"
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

        <div>
          <label htmlFor="scr17-lab-type-select" className="block text-[11px] font-bold text-outline mb-1">
            Loại bài Lab
          </label>
          <select
            id="scr17-lab-type-select"
            data-testid="expert-lab-type-select"
            value={labType}
            onChange={(e) => onLabTypeChange(e.target.value as EngineeringLabType)}
            className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-2 text-xs font-bold"
          >
            <option value="code_fix">Code Sandbox (Fix)</option>
            <option value="pr_review">PR Review Lab</option>
            <option value="incident_triage">Incident Triage Lab</option>
            {labType === 'pr_audit' && (
              <option value="pr_audit">PR Audit (Legacy)</option>
            )}
            {labType === 'architecture_debug' && (
              <option value="architecture_debug">Architecture Debug (Legacy)</option>
            )}
          </select>
        </div>

        {showSandboxConfig && (
          <>
            <div>
              <label htmlFor="scr17-language-select" className="block text-[11px] font-bold text-outline mb-1">
                Ngôn ngữ thực thi
              </label>
              <select
                id="scr17-language-select"
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as CodeLanguage)}
                className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-2 text-xs font-mono font-bold"
              >
                <option value="python">Python 3.12</option>
                <option value="sql">SQL (SQLite)</option>
                <option value="javascript">JavaScript (Node)</option>
              </select>
            </div>

            <div>
              <label htmlFor="scr17-timeout-input" className="block text-[11px] font-bold text-outline mb-1">
                Timeout (200–3000ms)
              </label>
              <input
                id="scr17-timeout-input"
                type="number"
                min={200}
                max={3000}
                step={100}
                value={timeoutMs}
                onChange={(e) => onTimeoutChange(Number(e.target.value))}
                className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-2 text-xs font-mono"
              />
            </div>

            <div>
              <label htmlFor="scr17-memory-input" className="block text-[11px] font-bold text-outline mb-1">
                RAM (32–128MB)
              </label>
              <input
                id="scr17-memory-input"
                type="number"
                min={32}
                max={128}
                step={16}
                value={memoryLimitMb}
                onChange={(e) => onMemoryChange(Number(e.target.value))}
                className="w-full rounded-lg border border-outline-variant bg-background px-2.5 py-2 text-xs font-mono"
              />
            </div>
          </>
        )}
      </div>

      {existingChallenges.length > 0 && (
        <div className="pt-2 border-t border-outline-variant/60 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-outline">Phiên bản đang áp dụng:</span>
              {activeChallenge && (
                <>
                  <button
                    type="button"
                    onClick={() => onHydrateChallenge(activeChallenge)}
                    className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] cursor-pointer transition-colors ${
                      selectedChallengeId === activeChallenge.id
                        ? 'bg-primary-container border-primary text-on-primary-container font-bold'
                        : 'bg-background border-outline-variant text-on-surface'
                    }`}
                  >
                    v{activeChallenge.version} · {activeChallenge.lab_type ?? 'code_fix'} ·{' '}
                    {activeChallenge.language} (Active)
                  </button>
                  {activeChallenge.is_active && onRequestArchiveActive && (
                    <button
                      type="button"
                      data-testid="archive-active-lab-btn"
                      onClick={() => onRequestArchiveActive(activeChallenge)}
                      className="px-2.5 py-1 rounded-lg border border-outline-variant bg-surface-bright hover:border-error/40 hover:text-error text-[11px] font-semibold text-on-surface-variant cursor-pointer transition-colors"
                    >
                      Lưu trữ Lab
                    </button>
                  )}
                </>
              )}
            </div>
            {archivedChallenges.length > 0 && (
              <button
                type="button"
                data-testid="lab-version-history-toggle"
                aria-expanded={historyOpen}
                onClick={() => setHistoryOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-outline-variant bg-background hover:bg-surface-container-low text-[11px] font-semibold text-on-surface-variant cursor-pointer transition-colors"
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Lịch sử phiên bản ({archivedChallenges.length} bản lưu trữ)</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${historyOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {historyOpen && archivedChallenges.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-surface-container-low/70 border border-outline-variant/70 bo-subtab-enter">
              <span className="text-[11px] text-outline font-medium">Các bản cũ (Archived):</span>
              {archivedChallenges.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  data-testid={`archived-version-${ch.id}`}
                  onClick={() => onHydrateChallenge(ch)}
                  className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] cursor-pointer transition-colors ${
                    selectedChallengeId === ch.id
                      ? 'bg-primary-container border-primary text-on-primary-container font-bold'
                      : 'bg-surface-bright border-outline-variant text-on-surface-variant hover:border-primary/40'
                  }`}
                >
                  v{ch.version} · {ch.lab_type ?? 'code_fix'} · {ch.language} (Archived)
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="space-y-3">
        <div>
          <label htmlFor="scr17-title-input" className="block text-xs font-bold text-on-surface mb-1">
            Tiêu đề bài tập
          </label>
          <input
            id="scr17-title-input"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="vd: Tối ưu truy vấn tránh N+1 Query"
            className="w-full rounded-lg border border-outline-variant bg-background px-3 py-2 text-xs focus:bg-surface-bright focus:border-primary focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="scr17-prompt-textarea" className="block text-xs font-bold text-on-surface mb-1">
            Đề bài &amp; Yêu cầu nghiệm thu
          </label>
          <textarea
            id="scr17-prompt-textarea"
            rows={3}
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            placeholder="Mô tả lỗi cần sửa hoặc phạm vi cần review..."
            className="w-full rounded-lg border border-outline-variant bg-background px-3 py-2 text-xs leading-relaxed focus:bg-surface-bright focus:border-primary focus:outline-none resize-y"
          />
        </div>
      </div>

      {language === 'sql' && showSandboxConfig && (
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
            onChange={(e) => onSetupSqlChange(e.target.value)}
            placeholder="CREATE TABLE items (id INT, name TEXT); INSERT INTO items VALUES (1, 'A');"
            spellCheck={false}
            className="w-full rounded-xl border border-obsidian-border bg-obsidian text-obsidian-accent p-3 font-mono text-xs focus:outline-none"
          />
        </div>
      )}
    </div>
  )
}
