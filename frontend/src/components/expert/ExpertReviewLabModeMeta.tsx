import { Activity, AlertTriangle, GitBranch, GitPullRequest, Server, User } from 'lucide-react'

interface ExpertReviewLabModeMetaProps {
  labType: 'pr_review' | 'incident_triage'
  labConfig: Record<string, unknown>
  onPatchConfig: (patch: Record<string, unknown>) => void
}

function readStr(raw: unknown, fallback = ''): string {
  return typeof raw === 'string' ? raw : fallback
}

function readStrList(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []
}

export function ExpertReviewLabModeMeta({
  labType,
  labConfig,
  onPatchConfig,
}: ExpertReviewLabModeMetaProps) {
  const artifactFilename = readStr(
    labConfig.artifact_filename,
    labType === 'incident_triage' ? 'system-incident.log' : 'review_target.py',
  )

  if (labType === 'incident_triage') {
    const severity = readStr(labConfig.incident_severity, 'SEV-1')
    const serviceName = readStr(labConfig.service_name, '')
    const alertMetric = readStr(labConfig.alert_metric, '')
    const incidentLog = readStr(labConfig.incident_log, readStr(labConfig.pr_summary, ''))
    const mitigationSteps = readStrList(labConfig.mitigation_steps)

    return (
      <div
        data-testid="cms-incident-triage-meta"
        className="p-4 rounded-xl bg-surface-container-low border border-error/25 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-on-surface">
            <AlertTriangle className="w-4 h-4 text-error" aria-hidden="true" />
            <span>Hồ sơ Sự cố Production (Incident Triage Console)</span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-mono text-[11px] font-bold">
            {severity}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="lab-severity-select" className="block text-xs font-bold text-on-surface mb-1">
              Mức nghiêm trọng
            </label>
            <select
              id="lab-severity-select"
              value={severity}
              onChange={(e) => onPatchConfig({ incident_severity: e.target.value })}
              className="w-full rounded-lg border border-outline-variant bg-surface-bright px-2.5 py-2 text-xs font-mono font-bold"
            >
              <option value="SEV-1">SEV-1 (Khẩn cấp)</option>
              <option value="SEV-2">SEV-2 (Suy giảm SLO)</option>
            </select>
          </div>

          <div>
            <label htmlFor="lab-service-name" className="block text-xs font-bold text-on-surface mb-1">
              Dịch vụ ảnh hưởng
            </label>
            <div className="relative">
              <Server className="w-3.5 h-3.5 text-outline absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                id="lab-service-name"
                value={serviceName}
                onChange={(e) => onPatchConfig({ service_name: e.target.value })}
                placeholder="vd: api-gateway-nginx"
                className="w-full rounded-lg border border-outline-variant bg-surface-bright pl-8 pr-2.5 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="lab-alert-metric" className="block text-xs font-bold text-on-surface mb-1">
              Chỉ số Cảnh báo (Telemetry)
            </label>
            <div className="relative">
              <Activity className="w-3.5 h-3.5 text-outline absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                id="lab-alert-metric"
                value={alertMetric}
                onChange={(e) => onPatchConfig({ alert_metric: e.target.value })}
                placeholder="vd: 5xx = 18.4% | p99 = 2.4s"
                className="w-full rounded-lg border border-outline-variant bg-surface-bright pl-8 pr-2.5 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="lab-artifact-file" className="block text-xs font-bold text-on-surface mb-1">
              Tệp cấu hình / trace nghi vấn
            </label>
            <input
              id="lab-artifact-file"
              value={artifactFilename}
              onChange={(e) => onPatchConfig({ artifact_filename: e.target.value })}
              className="w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div>
            <label htmlFor="lab-incident-log" className="block text-xs font-bold text-on-surface mb-1">
              Production Log Stream (hiện trực tiếp trong Console sự cố)
            </label>
            <textarea
              id="lab-incident-log"
              rows={3}
              value={incidentLog}
              onChange={(e) => onPatchConfig({ incident_log: e.target.value })}
              placeholder="10:14:02 ERROR uvicorn.worker: [Errno 24] Too many open files..."
              spellCheck={false}
              className="w-full rounded-lg border border-obsidian-border bg-obsidian text-obsidian-ink p-2.5 font-mono text-xs leading-relaxed"
            />
          </div>
          <div>
            <label htmlFor="lab-mitigation-steps" className="block text-xs font-bold text-on-surface mb-1">
              Checklist Ứng cứu tức thời (mỗi dòng 1 bước)
            </label>
            <textarea
              id="lab-mitigation-steps"
              rows={3}
              value={mitigationSteps.join('\n')}
              onChange={(e) =>
                onPatchConfig({
                  mitigation_steps: e.target.value.split('\n'),
                })
              }
              onBlur={(e) =>
                onPatchConfig({
                  mitigation_steps: e.target.value
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              placeholder="Bước 1: Rollback canary release...&#10;Bước 2: Tăng giới hạn connection pool..."
              className="w-full rounded-lg border border-outline-variant bg-surface-bright p-2.5 text-xs leading-relaxed"
            />
          </div>
        </div>
      </div>
    )
  }

  const prBranch = readStr(labConfig.pr_branch, 'feat/fix-review')
  const prAuthor = readStr(labConfig.pr_author, '')
  const prSummary = readStr(labConfig.pr_summary, '')

  return (
    <div
      data-testid="cms-pr-review-meta"
      className="p-4 rounded-xl bg-primary-container/25 border border-primary/25 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-on-surface">
          <GitPullRequest className="w-4 h-4 text-primary" aria-hidden="true" />
          <span>Thông tin Pull Request (PR Review Diff)</span>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container font-mono text-[11px] font-bold">
          Request Changes Mode
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label htmlFor="lab-artifact-file" className="block text-xs font-bold text-on-surface mb-1">
            Tệp mã nguồn trong PR Diff
          </label>
          <input
            id="lab-artifact-file"
            value={artifactFilename}
            onChange={(e) => onPatchConfig({ artifact_filename: e.target.value })}
            className="w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-xs font-mono"
          />
        </div>

        <div>
          <label htmlFor="lab-pr-branch" className="block text-xs font-bold text-on-surface mb-1">
            Nhánh PR (Branch)
          </label>
          <div className="relative">
            <GitBranch className="w-3.5 h-3.5 text-outline absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              id="lab-pr-branch"
              value={prBranch}
              onChange={(e) => onPatchConfig({ pr_branch: e.target.value })}
              placeholder="vd: feat/jwt-auth-middleware"
              className="w-full rounded-lg border border-outline-variant bg-surface-bright pl-8 pr-2.5 py-2 text-xs font-mono"
            />
          </div>
        </div>

        <div>
          <label htmlFor="lab-pr-author" className="block text-xs font-bold text-on-surface mb-1">
            Tác giả PR
          </label>
          <div className="relative">
            <User className="w-3.5 h-3.5 text-outline absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              id="lab-pr-author"
              value={prAuthor}
              onChange={(e) => onPatchConfig({ pr_author: e.target.value })}
              placeholder="vd: minh.nguyen"
              className="w-full rounded-lg border border-outline-variant bg-surface-bright pl-8 pr-2.5 py-2 text-xs font-mono"
            />
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="lab-context-summary" className="block text-xs font-bold text-on-surface mb-1">
          Tóm tắt Pull Request (PR Description)
        </label>
        <textarea
          id="lab-context-summary"
          rows={2}
          value={prSummary}
          onChange={(e) => onPatchConfig({ pr_summary: e.target.value })}
          placeholder="Mô tả thay đổi của Pull Request để học viên định hướng rà soát..."
          className="w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-2 text-xs leading-relaxed focus:border-primary focus:outline-none resize-y"
        />
      </div>
    </div>
  )
}
