import { useEffect, useState } from 'react'
import { CheckCircle2, FlaskConical, Loader2, XCircle } from 'lucide-react'
import { apiExpertDryRunCodeChallenge } from '../../api'
import type { EngineeringLabType } from '../../types/expert'
import { buildLabPayloadFromDraft } from '../../utils/copilotPreflight'

interface CopilotLabInlineEditorProps {
  lab: Record<string, unknown>
  draftVersionKey?: string | number
  onChangeLab: (next: Record<string, unknown>) => void
}

function parseBuggyLines(raw: string): number[] {
  return raw
    .split(',')
    .map((n) => Number(n.trim()))
    .filter((n) => Number.isInteger(n) && n > 0)
}

export function CopilotLabInlineEditor({
  lab,
  draftVersionKey = 0,
  onChangeLab,
}: CopilotLabInlineEditorProps) {
  const [running, setRunning] = useState(false)
  const [dryErr, setDryErr] = useState<string | null>(null)
  const [dryRes, setDryRes] = useState<{
    verified: boolean
    solution_passed: boolean
    starter_failed: boolean
    runtime_ms: number
    passed_tests: number
    total_tests: number
  } | null>(null)
  const [rawBuggyLines, setRawBuggyLines] = useState<string | null>(null)

  useEffect(() => {
    setDryRes(null)
    setDryErr(null)
    setRawBuggyLines(null)
  }, [draftVersionKey])

  const patchLab = (next: Record<string, unknown>) => {
    setDryRes(null)
    setDryErr(null)
    onChangeLab(next)
  }

  const labCfg = (lab.lab_config && typeof lab.lab_config === 'object'
    ? lab.lab_config
    : {}) as Record<string, unknown>
  const labType = String(lab.lab_type ?? 'code_fix') as EngineeringLabType
  const isReviewLab = labType === 'pr_review' || labType === 'incident_triage'

  const artifactLinesText = Array.isArray(labCfg.artifact_lines)
    ? (labCfg.artifact_lines as string[]).join('\n')
    : ''
  const buggyLinesText =
    rawBuggyLines !== null
      ? rawBuggyLines
      : Array.isArray(labCfg.buggy_lines)
        ? (labCfg.buggy_lines as number[]).join(', ')
        : ''
  const rootCauseOptions = Array.isArray(labCfg.root_cause_options)
    ? (labCfg.root_cause_options as Array<Record<string, unknown>>)
    : []

  const handleDryRunLab = async () => {
    setRunning(true)
    setDryErr(null)
    setDryRes(null)
    try {
      const res = await apiExpertDryRunCodeChallenge(
        buildLabPayloadFromDraft({
          ...lab,
          title: String(lab.title ?? 'Engineering Lab'),
          lab_type: labType,
          lab_config: isReviewLab ? labCfg : undefined,
        }),
      )
      setDryRes(res)
    } catch (err) {
      setDryErr(err instanceof Error ? err.message : 'Lỗi chạy thử Engineering Lab')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div
      className="space-y-3 rounded-xl border border-outline-variant bg-surface-bright p-4 text-xs"
      data-testid="copilot-panel-lab"
    >
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
        <label className="sm:col-span-8 block font-semibold text-on-surface-variant">
          Tiêu đề Engineering Lab
          <input
            type="text"
            data-testid="copilot-edit-lab-title"
            value={String(lab.title ?? '')}
            onChange={(e) => patchLab({ ...lab, title: e.target.value })}
            className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-2.5 py-1.5 text-xs font-semibold text-on-surface"
          />
        </label>
        <div className="sm:col-span-4 flex items-center justify-end gap-2">
          <span className="rounded-full bg-surface-container-low border border-outline-variant px-2.5 py-1 font-mono text-[11px]">
            {labType} · {String(lab.language ?? 'python')}
          </span>
        </div>
      </div>

      <label className="block font-semibold text-on-surface-variant">
        Đề bài &amp; Bối cảnh Lab
        <textarea
          rows={3}
          data-testid="copilot-edit-lab-prompt"
          value={String(lab.prompt ?? '')}
          onChange={(e) => patchLab({ ...lab, prompt: e.target.value })}
          className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-2.5 py-1.5 text-xs font-normal text-on-surface"
        />
      </label>

      {isReviewLab ? (
        <div className="space-y-2.5">
          <label className="block font-semibold text-on-surface-variant">
            Nội dung Artifact / PR Diff / Log (mỗi dòng 1 câu)
            <textarea
              rows={6}
              value={artifactLinesText}
              onChange={(e) =>
                patchLab({
                  ...lab,
                  lab_config: { ...labCfg, artifact_lines: e.target.value.split('\n') },
                })
              }
              className="mt-1 w-full rounded-lg bg-obsidian border border-obsidian-border p-2.5 font-mono text-[11px] font-normal text-obsidian-ink"
            />
          </label>
          <label className="block font-semibold text-on-surface-variant">
            Dòng chứa lỗi (1-based, cách nhau dấu phẩy)
            <input
              type="text"
              aria-label="Dòng chứa lỗi"
              value={buggyLinesText}
              onChange={(e) => {
                const raw = e.target.value
                setRawBuggyLines(raw)
                patchLab({
                  ...lab,
                  lab_config: { ...labCfg, buggy_lines: parseBuggyLines(raw) },
                })
              }}
              onBlur={() => setRawBuggyLines(null)}
              className="mt-1 w-48 rounded-lg border border-outline-variant bg-background px-2.5 py-1 font-mono text-xs text-on-surface"
            />
          </label>
          {rootCauseOptions.length > 0 && (
            <div className="rounded-lg bg-background border border-outline-variant p-2.5 space-y-1 text-[11px]">
              <span className="font-semibold text-on-surface-variant block">
                Nguyên nhân gốc ({rootCauseOptions.length} lựa chọn):
              </span>
              {rootCauseOptions.map((o, i) => (
                <div key={i} className="text-on-surface">
                  <span className="font-mono text-primary mr-1.5">{String(o.id ?? i)}</span>
                  <span>{String(o.label ?? '')}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="block font-semibold text-on-surface-variant">
            Starter Code (Có lỗi)
            <textarea
              rows={7}
              value={String(lab.buggy_starter_code ?? '')}
              onChange={(e) => patchLab({ ...lab, buggy_starter_code: e.target.value })}
              className="mt-1 w-full rounded-lg bg-obsidian border border-obsidian-border p-2.5 font-mono text-[11px] font-normal text-obsidian-ink"
            />
          </label>
          <label className="block font-semibold text-on-surface-variant">
            Solution Code (Chuẩn)
            <textarea
              rows={7}
              value={String(lab.solution_code ?? '')}
              onChange={(e) => patchLab({ ...lab, solution_code: e.target.value })}
              className="mt-1 w-full rounded-lg bg-obsidian border border-obsidian-border p-2.5 font-mono text-[11px] font-normal text-obsidian-accent"
            />
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant/60">
        <button
          type="button"
          disabled={running}
          data-testid="copilot-dryrun-lab-btn"
          onClick={() => void handleDryRunLab()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand hover:bg-brand-soft text-on-brand px-3.5 py-1.5 text-xs font-semibold disabled:opacity-45 cursor-pointer"
        >
          {running ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{running ? 'Đang kiểm chứng Lab...' : 'Chạy Dry-Run Lab ngay trong Staging'}</span>
        </button>

        {Array.isArray(lab.test_cases) && !isReviewLab && (
          <span className="font-mono text-[11px] text-outline">
            {lab.test_cases.length} test cases
          </span>
        )}
      </div>

      {dryErr && (
        <div
          data-testid="copilot-lab-dryrun-result"
          className="rounded-lg border border-error/35 bg-error-container px-3 py-2 text-[11px] text-error font-medium"
        >
          {dryErr}
        </div>
      )}

      {dryRes && (
        <div
          data-testid="copilot-lab-dryrun-result"
          className={`rounded-lg border px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 ${
            dryRes.verified
              ? 'border-primary/35 bg-primary-container/40 text-on-primary-container'
              : 'border-error/35 bg-error-container text-error'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 font-semibold">
            {dryRes.verified ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <XCircle className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {dryRes.verified ? 'ĐẠT kiểm chứng' : 'CHƯA ĐẠT kiểm chứng'} · Solution:{' '}
              {dryRes.solution_passed ? 'PASS' : 'FAIL'} · Starter:{' '}
              {dryRes.starter_failed ? 'FAIL (chuẩn)' : 'PASS (cần sửa)'}
            </span>
          </span>
          <span className="font-mono">
            {dryRes.passed_tests}/{dryRes.total_tests} tests · {dryRes.runtime_ms}ms
          </span>
        </div>
      )}
    </div>
  )
}
