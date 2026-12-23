import { Activity, AlertTriangle, GitBranch, GitPullRequest, Server, Terminal, User } from 'lucide-react'
import type { CodeChallengeOut } from '../../types'
import { getReviewLabCopy } from '../../utils/reviewLabCopy'
import { InlineMarkdownText } from '../ui/MarkdownRenderer'

interface ReviewLabModeHeaderProps {
  challenge: CodeChallengeOut
  artifactFilename: string
}

function readStr(raw: unknown): string | null {
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null
}

export function ReviewLabModeHeader({
  challenge,
  artifactFilename,
}: ReviewLabModeHeaderProps) {
  const cfg = challenge.lab_config ?? {}
  const isIncident = challenge.lab_type === 'incident_triage'
  const guideStepsBlock = (
    <div
      data-testid="review-lab-guide-steps"
      className="rounded-xl border border-primary/25 bg-surface-bright px-3.5 py-2.5 space-y-2"
    >
      <p className="text-[11px] font-bold text-primary">Hướng dẫn 3 bước hoàn thành</p>
      <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {getReviewLabCopy(challenge.lab_type).guideSteps.map((stepText, idx) => (
          <li key={stepText} className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-brand text-on-brand font-mono text-[11px] font-bold shrink-0 flex items-center justify-center">
              {idx + 1}
            </span>
            <span className="text-xs font-medium text-on-surface leading-snug">
              {stepText.replace(/^\d+\.\s*/, '')}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )

  if (isIncident) {
    const severity = readStr(cfg.incident_severity) ?? 'SEV-1'
    const serviceName = readStr(cfg.service_name)
    const alertMetric = readStr(cfg.alert_metric)
    const incidentLog = readStr(cfg.incident_log)

    return (
      <div
        data-testid="incident-triage-console"
        className="px-4 py-3 bg-surface-container-low/80 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-error-container border border-error/30 text-on-error-container text-[11px] font-mono font-bold">
              <AlertTriangle className="w-3 h-3" aria-hidden="true" />
              <span>{severity}</span>
            </span>
            <span className="text-xs font-semibold text-on-surface">
              Console Ứng cứu Sự cố Production
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            {serviceName && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-bright border border-outline-variant text-on-surface-variant">
                <Server className="w-3 h-3 text-error" aria-hidden="true" />
                <span>{serviceName}</span>
              </span>
            )}
            {alertMetric && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-ai-sunlit-bg border border-ai-sunlit-border/50 text-ai-sunlit-text font-semibold">
                <Activity className="w-3 h-3" aria-hidden="true" />
                <span>{alertMetric}</span>
              </span>
            )}
          </div>
        </div>

        {incidentLog && (
          <div className="rounded-lg bg-obsidian border border-obsidian-border p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-obsidian-muted">
              <Terminal className="w-3 h-3 text-error" aria-hidden="true" />
              <span>Production Log Stream · {artifactFilename}</span>
            </div>
            <div className="space-y-0.5 font-mono text-[11px] leading-relaxed overflow-x-auto">
              {incidentLog.split('\n').map((line, idx) => {
                const isErr = /\b(ERROR|OOMKilled|FAILED|timeout|Exit Code)\b/i.test(line)
                const isWarn = /\b(WARN|Alert|Poor|stuck)\b/i.test(line)
                return (
                  <p
                    key={idx}
                    className={
                      isErr
                        ? 'bg-error/25 text-error-container px-1.5 py-0.5 rounded font-medium whitespace-pre-wrap break-words'
                        : isWarn
                          ? 'text-tertiary-fixed whitespace-pre-wrap break-words'
                          : 'text-obsidian-ink whitespace-pre-wrap break-words'
                    }
                  >
                    {line}
                  </p>
                )
              })}
            </div>
          </div>
        )}
        {guideStepsBlock}
      </div>
    )
  }

  const prBranch = readStr(cfg.pr_branch)
  const prAuthor = readStr(cfg.pr_author)
  const prSummary = readStr(cfg.pr_summary)
  const reviewFocus = Array.isArray(cfg.review_focus)
    ? cfg.review_focus.filter((x): x is string => typeof x === 'string')
    : []

  return (
    <div
      data-testid="pr-review-diff-header"
      className="px-4 py-3 bg-primary-container/25 space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-container border border-primary/30 text-on-primary-container text-[11px] font-mono font-bold">
            <GitPullRequest className="w-3 h-3" aria-hidden="true" />
            <span>PR Diff Review</span>
          </span>
          {prBranch && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-bright border border-outline-variant text-[11px] font-mono text-on-surface">
              <GitBranch className="w-3 h-3 text-primary" aria-hidden="true" />
              <span>{prBranch}</span>
            </span>
          )}
          {prAuthor && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-bright border border-outline-variant text-[11px] font-mono text-on-surface-variant">
              <User className="w-3 h-3" aria-hidden="true" />
              <span>@{prAuthor}</span>
            </span>
          )}
        </div>
        <span className="text-[11px] font-mono text-outline">
          File changed: <strong className="text-on-surface">{artifactFilename}</strong>
        </span>
      </div>

      {prSummary && (
        <p className="text-xs text-on-surface-variant leading-relaxed">
          <InlineMarkdownText text={prSummary} />
        </p>
      )}

      {reviewFocus.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {reviewFocus.slice(0, 4).map((tag) => (
            <span
              key={tag}
              className="px-2 py-0.5 rounded-md bg-surface-bright border border-outline-variant text-[10px] font-medium text-on-surface-variant"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
      {guideStepsBlock}
    </div>
  )
}
