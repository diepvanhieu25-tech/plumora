import { AlertTriangle, FileDiff, GitPullRequest, Wrench } from 'lucide-react'
import type { CodeChallengeOut } from '../../types'

interface EngineeringLabWorkspaceProps {
  challenge: CodeChallengeOut
  embedded?: boolean
}

const LAB_TYPE_META: Record<string, { label: string; desc: string }> = {
  pr_audit: {
    label: 'PR Audit & Bug Fix',
    desc: 'Rà soát Pull Request có lỗi logic/biên tiềm ẩn và vá đúng nguyên nhân gốc.',
  },
  incident_triage: {
    label: 'Incident Triage Lab',
    desc: 'Phân tích sự cố production, xác định điểm nghẽn và triển khai bản vá an toàn.',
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

export function EngineeringLabWorkspace({ challenge, embedded = false }: EngineeringLabWorkspaceProps) {
  const labType = challenge.lab_type ?? 'pr_audit'
  const meta = LAB_TYPE_META[labType] ?? LAB_TYPE_META.pr_audit
  const cfg = challenge.lab_config ?? {}
  const prSummary = typeof cfg.pr_summary === 'string' ? cfg.pr_summary : null
  const incidentLog = typeof cfg.incident_log === 'string' ? cfg.incident_log : null
  const reviewFocus = Array.isArray(cfg.review_focus)
    ? cfg.review_focus.filter((x): x is string => typeof x === 'string')
    : []

  return (
    <div
      data-testid="engineering-lab-workspace"
      className={
        embedded
          ? 'p-5 space-y-3.5'
          : 'bg-surface-bright rounded-xl p-5 border border-outline-variant space-y-3.5'
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container text-xs font-bold">
          {labType === 'incident_triage' ? (
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
          ) : labType === 'pr_audit' ? (
            <GitPullRequest className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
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
        <p className="mt-1 text-xs text-primary font-medium">{meta.desc}</p>
        <p className="mt-2 text-xs sm:text-sm text-on-surface-variant leading-relaxed">
          {challenge.prompt}
        </p>
      </div>

      {prSummary && (
        <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/40 space-y-1">
          <p className="text-[11px] font-bold text-on-surface flex items-center gap-1.5">
            <FileDiff className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>Bối cảnh Pull Request</span>
          </p>
          <p className="text-xs text-on-surface-variant leading-relaxed">{prSummary}</p>
        </div>
      )}

      {incidentLog && (
        <div className="p-3.5 rounded-lg bg-obsidian border border-obsidian-border text-tertiary-fixed font-mono text-xs leading-relaxed overflow-x-auto">
          {incidentLog}
        </div>
      )}

      {reviewFocus.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-on-surface-variant">
            Điểm cần kiểm tra (Adversarial Checklist)
          </p>
          <ul className="list-disc pl-4 space-y-1 text-xs text-on-surface-variant">
            {reviewFocus.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
