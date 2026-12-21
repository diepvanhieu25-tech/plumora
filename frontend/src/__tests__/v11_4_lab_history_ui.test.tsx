import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CodeSandboxPage } from '../pages/learner/CodeSandboxPage'
import type { CodeChallengeOut, LabHistoryResponse } from '../types'

const PASSED_CHALLENGE: CodeChallengeOut = {
  challenge_id: 'ch-http-1',
  concept_slug: 'net-internet',
  title: 'Parse URL Lab',
  language: 'python',
  lab_type: 'code_fix',
  prompt: 'Fix parse_url',
  buggy_starter_code: 'def parse_url(u):\n    return {}',
  public_test_cases: [{ name: 'test_basic', call: "parse_url('https://a.com')", expected: { host: 'a.com' } }],
  timeout_ms: 3000,
  memory_limit_mb: 128,
  is_locked: false,
  current_depth_norm: 1.0,
  highest_verified_tier: 5,
  already_passed: true,
  last_passed_code: "def parse_url(u):\n    return {'host': 'a.com'}",
  passed_at: '2026-12-18T10:00:00Z',
  last_passed_result: {
    attempt_id: 'att-pass-1',
    passed_tests: 2,
    total_tests: 2,
    code_score: 1.0,
    runtime_ms: 35,
    memory_kb: 1024,
    test_results: [
      { name: 'test_basic', passed: true, call: "parse_url('https://a.com')" },
      { name: 'test_hidden_edge', passed: true, is_hidden: true },
    ],
  },
}

const HISTORY_PAYLOAD: LabHistoryResponse = {
  concept_slug: 'net-internet',
  attempts: [
    {
      attempt_id: 'att-pass-1',
      attempt_type: 'code_sandbox',
      passed: true,
      score: 1.0,
      created_at: '2026-12-18T10:00:00Z',
      runtime_ms: 35,
      memory_kb: 1024,
      passed_tests: 2,
      total_tests: 2,
      submitted_code: "def parse_url(u):\n    return {'host': 'a.com'}",
    },
    {
      attempt_id: 'att-fail-1',
      attempt_type: 'code_sandbox',
      passed: false,
      score: 0.0,
      created_at: '2026-12-18T09:50:00Z',
      runtime_ms: 28,
      memory_kb: 980,
      passed_tests: 0,
      total_tests: 2,
      submitted_code: "def parse_url(u):\n    return {'host': 'wrong'}",
    },
  ],
}

describe('WP-07 Lab History tab & Read-Only Code Fix restore', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('restores passed code_fix in read-only mode with test output and renders Lịch sử nộp bài tab', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: RequestInfo | URL) => {
        const href = String(url)
        if (href.includes('/code-challenge')) {
          return new Response(JSON.stringify(PASSED_CHALLENGE), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        if (href.includes('/lab-history')) {
          return new Response(JSON.stringify(HISTORY_PAYLOAD), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        return new Response(JSON.stringify({}), { status: 200 })
      }),
    )

    render(
      <CodeSandboxPage
        domainSlug="backend"
        conceptSlug="net-internet"
        onBackToRoadmap={() => {}}
      />,
    )

    const editor = (await screen.findByLabelText('Trình soạn thảo mã nguồn')) as HTMLTextAreaElement
    expect(editor).toHaveAttribute('readonly')
    await waitFor(() => {
      expect(editor.value).toContain("return {'host': 'a.com'}")
      expect(screen.getByText(/Vượt qua 2 \/ 2 bài kiểm thử/i)).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('lab-tab-history'))
    await waitFor(() => {
      expect(screen.getByTestId('lab-history-list')).toBeInTheDocument()
    })
    expect(screen.getByText(/Lượt #1/i)).toBeInTheDocument()
    expect(screen.getByText(/Lượt #2/i)).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('sandbox-retry-from-scratch-btn'))
    await waitFor(() => {
      expect(editor).not.toHaveAttribute('readonly')
    })
  })
})
