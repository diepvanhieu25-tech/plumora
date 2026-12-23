import { useState } from 'react'
import { CheckCircle2, Loader2, ShieldAlert, ShieldCheck } from 'lucide-react'
import { apiAdminRunSanityChecks } from '../../api/adminApi'
import type { PolicySanityChecksResponse } from '../../types/admin'
import { getDomainDisplayName } from '../../utils/learningUiFormatters'
import { InfoTooltip } from '../ui/InfoTooltip'

interface PedagogicalSanityCardProps {
  availableDomains?: string[]
}

function summarizeCheckEvidence(
  id: string,
  evidence: Record<string, unknown>,
  passed: boolean,
): string {
  if (id === 'forgetting_monotonicity') {
    const fresh = Number(evidence.p_review_fresh ?? 0) * 100
    const after = Number(evidence.p_review_after_30d ?? 0) * 100
    return `Ưu tiên nhắc ôn tập tăng từ ${fresh.toFixed(1)}% lên ${after.toFixed(1)}% sau +30 ngày.`
  }
  if (id === 'goal_conditioned_shift') {
    const shift = Number(evidence.policy_l1_shift ?? 0)
    return `Gợi ý đổi theo mục tiêu nghề nghiệp (độ dịch chuyển ${shift.toFixed(2)}).`
  }
  if (id === 'fatigue_and_aptitude_shift') {
    const shift = Number(evidence.policy_l1_shift ?? 0)
    return `Phân phối gợi ý thích nghi theo tín hiệu mệt mỏi & năng lực cụm (độ dịch chuyển ${shift.toFixed(3)}).`
  }
  if (id === 'placement_cleared_depth50_probe_guard') {
    const mode = String(evidence.selected_mode ?? '')
    return passed
      ? `Khóa đẩy Lab/học lại Playbook (0%) trên bài đã vượt Placement 0.50; AI chuyển sang ${mode}.`
      : 'Phát hiện gợi ý vượt cấp hoặc học lại không cần thiết trên bài Placement 0.50.'
  }
  return passed
    ? 'Không gợi ý nhảy cóc bài thực hành Code khi học viên chưa vững nền tảng (0%).'
    : 'Phát hiện gợi ý vượt cấp khi học viên chưa đạt điều kiện.'
}

/**
 * Focused Pedagogical Sanity Checks card (Option 1 — D-80):
 * Replaces the heavy manual What-If A/B inspector and sits directly inside Model Registry.
 * Results render inline with zero redundant success toasts.
 */
export function PedagogicalSanityCard({
  availableDomains = ['backend', 'frontend', 'devops', 'data_engineering', 'testing_qa'],
}: PedagogicalSanityCardProps) {
  const domains =
    availableDomains.length > 0
      ? availableDomains
      : ['backend', 'frontend', 'devops', 'data_engineering', 'testing_qa']
  const [domainSlug, setDomainSlug] = useState(domains[0] ?? 'backend')
  const [sanity, setSanity] = useState<PolicySanityChecksResponse | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleRunChecks() {
    setRunning(true)
    setError(null)
    try {
      const res = await apiAdminRunSanityChecks({ domain_slug: domainSlug })
      setSanity(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi chạy kiểm thử nguyên tắc sư phạm')
    } finally {
      setRunning(false)
    }
  }

  return (
    <section
      className="pl-surface-card p-6 space-y-4"
      data-testid="pedagogical-sanity-card"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex items-center gap-1.5">
            <h2 className="text-sm font-bold text-on-surface truncate">
              Kiểm định 5 nguyên tắc sư phạm trên mô hình đang chạy
            </h2>
            <InfoTooltip
              mode="click"
              icon="info"
              label="Giải thích 5 nguyên tắc sư phạm"
              title="5 nguyên tắc kiểm định bắt buộc"
              text="Xác minh nhanh mô hình AI đang hoạt động biết: (1) tăng ưu tiên ôn khi bài sắp quên, (2) đổi gợi ý theo mục tiêu SE, (3) thích nghi độ mệt mỏi & năng lực cụm, (4) khóa gợi ý vượt cấp trên bài Placement 0.50, và (5) không nhảy cóc bài thực hành Code khi chưa vững nền."
              testId="sanity-info-tip"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Chọn chuyên ngành kiểm định"
            value={domainSlug}
            onChange={(e) => setDomainSlug(e.target.value)}
            className="rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs font-medium text-on-surface cursor-pointer"
          >
            {domains.map((d) => (
              <option key={d} value={d}>
                {getDomainDisplayName(d)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleRunChecks()}
            disabled={running}
            data-testid="admin-run-sanity-checks-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary hover:bg-primary-dim text-on-primary px-3.5 py-1.5 text-xs font-semibold disabled:opacity-45 cursor-pointer"
          >
            {running ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{running ? 'Đang kiểm định...' : 'Kiểm tra 5 nguyên tắc sư phạm'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-error/30 bg-error-container px-3.5 py-2.5 text-xs font-semibold text-error"
        >
          {error}
        </div>
      )}

      {sanity && (
        <div
          className="rounded-xl border border-outline-variant bg-background p-4 space-y-3"
          data-testid="admin-sanity-results"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-on-surface">
              Kết quả: {sanity.passed_count}/{sanity.total_checks} nguyên tắc đạt chuẩn
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-surface-bright border border-outline-variant font-mono text-[11px] text-outline">
              {sanity.model_version}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {sanity.checks.map((c) => (
              <div
                key={c.id}
                className={`rounded-xl border p-3 text-xs space-y-1 ${
                  c.passed
                    ? 'border-primary/25 bg-primary-container/45 text-on-primary-container'
                    : 'border-ai-sunlit-border bg-ai-sunlit-bg text-ai-sunlit-text'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {c.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-tertiary shrink-0" aria-hidden="true" />
                  )}
                  <span>{c.title}</span>
                </div>
                <p className="text-[11px] leading-relaxed text-on-surface-variant">
                  {summarizeCheckEvidence(c.id, c.evidence, c.passed)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
