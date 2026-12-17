import { AlertTriangle, Database, FileDiff, GitPullRequest, ListChecks, Wrench } from 'lucide-react'
import type { CodeChallengeOut } from '../../types'
import { InlineMarkdownText, MarkdownRenderer } from '../ui/MarkdownRenderer'

interface EngineeringLabWorkspaceProps {
  challenge: CodeChallengeOut
  embedded?: boolean
  hideModeContext?: boolean
}

const LAB_TYPE_META: Record<string, { label: string; desc: string }> = {
  pr_review: {
    label: 'PR Review Lab',
    desc: 'Rà soát Pull Request / mã nguồn kiến trúc, khoanh vùng dòng lỗi và phân tích nguyên nhân gốc.',
  },
  pr_audit: {
    label: 'PR Audit & Bug Fix',
    desc: 'Rà soát Pull Request có lỗi logic/biên tiềm ẩn và vá đúng nguyên nhân gốc.',
  },
  incident_triage: {
    label: 'Incident Triage Lab',
    desc: 'Phân tích sự cố production, xác định điểm nghẽn và triển khai phương án khắc phục an toàn.',
  },
  architecture_debug: {
    label: 'Architecture Debug Lab',
    desc: 'Gỡ lỗi thiết kế luồng xử lý, đồng bộ dữ liệu và đảm bảo tính chịu lỗi.',
  },
  code_fix: {
    label: 'Engineering Code Fix',
    desc: 'Sửa lỗi thực thi và vượt qua bộ kiểm thử biên tự động.',
  },
}

function readStringArray(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []
}

export function EngineeringLabWorkspace({
  challenge,
  embedded = false,
  hideModeContext = false,
}: EngineeringLabWorkspaceProps) {
  const labType = challenge.lab_type ?? 'pr_audit'
  const meta = LAB_TYPE_META[labType] ?? LAB_TYPE_META.pr_audit
  const contextHeading =
    labType === 'pr_review' || labType === 'pr_audit'
      ? 'Bối cảnh Pull Request'
      : labType === 'incident_triage'
        ? 'Bối cảnh sự cố'
        : labType === 'architecture_debug'
          ? 'Bối cảnh kiến trúc'
          : 'Bối cảnh kỹ thuật'
  const cfg = challenge.lab_config ?? {}
  const prSummary =
    typeof cfg.pr_summary === 'string'
      ? cfg.pr_summary
      : typeof cfg.ai_pr_context === 'string'
        ? cfg.ai_pr_context
        : null
  const incidentLog = typeof cfg.incident_log === 'string' ? cfg.incident_log : null
  const schemaSummary = typeof cfg.schema_summary === 'string' ? cfg.schema_summary : null
  const reviewFocus = readStringArray(cfg.review_focus)
  const requirements = readStringArray(cfg.requirements)

  return (
    <div
      data-testid="engineering-lab-workspace"
      className={
        embedded
          ? 'p-5 space-y-4'
          : 'bg-surface-bright rounded-xl p-5 border border-outline-variant space-y-4'
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-surface-container-low border border-outline-variant text-on-surface-variant text-xs font-mono font-medium">
          {labType === 'incident_triage' ? (
            <AlertTriangle className="w-3.5 h-3.5 text-tertiary" aria-hidden="true" />
          ) : labType === 'pr_audit' || labType === 'pr_review' ? (
            <GitPullRequest className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
          ) : (
            <Wrench className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
          )}
          <span>
            {meta.label} ({challenge.language})
          </span>
        </span>
      </div>

      <div>
        <h1 className="text-lg sm:text-xl font-headline font-semibold text-on-surface leading-snug">
          {challenge.title}
        </h1>
        <p className="mt-1 text-xs text-on-surface-variant font-medium">{meta.desc}</p>
        <div className="mt-2.5 text-xs sm:text-sm text-on-surface-variant">
          <MarkdownRenderer markdown={challenge.prompt} />
        </div>
      </div>

      {!hideModeContext && prSummary && (
        <div className="pt-4 border-t border-outline-variant space-y-1.5">
          <p className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
            <FileDiff className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>{contextHeading}</span>
          </p>
          <p className="text-xs sm:text-[13px] text-on-surface-variant leading-relaxed">
            <InlineMarkdownText text={prSummary} />
          </p>
        </div>
      )}

      {!hideModeContext && incidentLog && (
        <div className="p-3.5 rounded-lg bg-obsidian border border-obsidian-border text-obsidian-ink font-mono text-xs leading-relaxed overflow-x-auto whitespace-pre-wrap">
          {incidentLog}
        </div>
      )}

      {requirements.length > 0 && (
        <div className="pt-4 border-t border-outline-variant space-y-1.5">
          <p className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
            <ListChecks className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>Yêu cầu kỹ thuật bắt buộc</span>
          </p>
          <ul className="list-disc pl-4 space-y-1.5 text-xs sm:text-[13px] text-on-surface-variant leading-relaxed">
            {requirements.map((item, idx) => (
              <li key={idx}>
                <InlineMarkdownText text={item} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {(challenge.language === 'sql' && (challenge.setup_sql || schemaSummary)) && (
        <div
          data-testid="sql-schema-preview"
          className="pt-4 border-t border-outline-variant space-y-2"
        >
          <p className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-on-surface-variant" aria-hidden="true" />
            <span>Schema &amp; Dữ liệu mẫu (SQLite Sandbox)</span>
          </p>
          {schemaSummary && (
            <p className="text-xs sm:text-[13px] text-on-surface-variant leading-relaxed">
              <InlineMarkdownText text={schemaSummary} />
            </p>
          )}
          {challenge.setup_sql && (
            <pre className="p-3 rounded-lg bg-obsidian border border-obsidian-border text-obsidian-ink font-mono text-[11px] leading-relaxed overflow-x-auto max-h-48">
              {challenge.setup_sql}
            </pre>
          )}
        </div>
      )}

      {reviewFocus.length > 0 && (
        <div className="pt-4 border-t border-outline-variant space-y-1.5">
          <p className="text-xs font-semibold text-on-surface">
            Điểm cần kiểm tra (Adversarial Checklist)
          </p>
          <ul className="list-disc pl-4 space-y-1.5 text-xs sm:text-[13px] text-on-surface-variant leading-relaxed">
            {reviewFocus.map((item, idx) => (
              <li key={idx}>
                <InlineMarkdownText text={item} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
