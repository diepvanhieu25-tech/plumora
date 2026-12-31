import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import * as api from '../api'
import { AiTrainingTab } from '../components/admin/AiTrainingTab'
import type { OnlineRlJobResponse, OnlineRlStatusResponse } from '../types/admin'

const sampleStatus: OnlineRlStatusResponse = {
  buffer_count: 24,
  total_buffer_count: 40,
  new_samples_since_last_train: 24,
  recommended_batch_preset: 16,
  kl_target_max: 0.02,
  active_model: null,
  models: [],
}

describe('v12.0 WP-4 & WP-6: Online RL presets & 4-stage async job progress UI', () => {
  it('AC-V12.0-08: auto-selects Pilot (16) preset when 16 <= buffer < 128 and allows switching', async () => {
    vi.spyOn(api, 'apiAdminGetLatestOnlineRlJob').mockResolvedValue({ job: null })

    render(
      <AiTrainingTab
        status={sampleStatus}
        bufferSummary={null}
        loading={false}
        onTrained={vi.fn().mockResolvedValue(undefined)}
        onOpenRegistryTab={vi.fn()}
      />,
    )

    const runBtn = screen.getByTestId('run-micro-batch-btn') as HTMLButtonElement
    await waitFor(() => expect(runBtn.disabled).toBe(false))

    fireEvent.click(screen.getByTestId('batch-preset-128'))
    expect(runBtn.disabled).toBe(true)

    fireEvent.click(screen.getByTestId('batch-preset-16'))
    expect(runBtn.disabled).toBe(false)
  })

  it('disables start CTA when buffer >= batch_size but new_samples_since_last_train < batch_size', async () => {
    vi.spyOn(api, 'apiAdminGetLatestOnlineRlJob').mockResolvedValue({ job: null })

    render(
      <AiTrainingTab
        status={{
          ...sampleStatus,
          buffer_count: 24,
          new_samples_since_last_train: 4,
          recommended_batch_preset: 128,
        }}
        bufferSummary={null}
        loading={false}
        onTrained={vi.fn().mockResolvedValue(undefined)}
        onOpenRegistryTab={vi.fn()}
      />,
    )

    await waitFor(() => expect(screen.getByTestId('batch-preset-16')).toBeTruthy())
    fireEvent.click(screen.getByTestId('batch-preset-16'))
    const runBtn = screen.getByTestId('run-micro-batch-btn') as HTMLButtonElement
    expect(runBtn.disabled).toBe(true)
    expect(screen.getByText(/4 \/ 16 mẫu học thật mới/)).toBeInTheDocument()
  })

  it('AC-V12.0-12: restores active background job on mount and polls to completion', async () => {
    vi.useFakeTimers()
    try {
      const runningJob: OnlineRlJobResponse = {
        id: 'job-1',
        status: 'evaluating_safety',
        progress_pct: 60,
        stage_detail: 'Đang kiểm định an toàn ứng viên: 40/200 kịch bản...',
        batch_size: 16,
        kl_target_max: 0.02,
        started_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
      const doneJob: OnlineRlJobResponse = {
        ...runningJob,
        status: 'completed',
        progress_pct: 100,
        stage_detail: 'Hoàn tất — gnn_ppo_online_test (PASSED).',
        finished_at: new Date().toISOString(),
        result: {
          candidate_model_id: 'cand-1',
          version_tag: 'gnn_ppo_online_test',
          checkpoint_sha256: 'a'.repeat(64),
          kl_divergence: 0.012,
          safety_eval: {
            gate_verdict: 'PASSED',
            invalid_action_rate_unmasked: 0.0,
            masked_violation_rate: 0.0,
            mean_reward_ratio_vs_prod: 1.01,
          },
        },
      }
      vi.spyOn(api, 'apiAdminGetLatestOnlineRlJob').mockResolvedValue({ job: runningJob })
      vi.spyOn(api, 'apiAdminGetOnlineRlJob').mockResolvedValue(doneJob)
      const onTrained = vi.fn().mockResolvedValue(undefined)

      render(
        <AiTrainingTab
          status={sampleStatus}
          bufferSummary={null}
          loading={false}
          onTrained={onTrained}
          onOpenRegistryTab={vi.fn()}
        />,
      )

      await act(async () => {
        await Promise.resolve()
      })
      expect(screen.getByTestId('online-rl-job-progress-card')).toHaveAttribute(
        'data-job-status',
        'evaluating_safety',
      )

      await act(async () => {
        vi.advanceTimersByTime(2100)
        await Promise.resolve()
      })

      expect(screen.getByTestId('online-rl-job-progress-card')).toHaveAttribute(
        'data-job-status',
        'completed',
      )
      expect(onTrained).toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })
})
