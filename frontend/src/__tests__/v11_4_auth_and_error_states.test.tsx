import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { requestJson } from '../api/httpClient'
import { LearnerAuthPage } from '../pages/auth/LearnerAuthPage'
import { LearnerAppShell } from '../shells/LearnerAppShell'

describe('WP-04 Auth transparency, OAuth hiding & honest network errors', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('translates 422 validation field names to Vietnamese in httpClient', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            detail: [
              {
                loc: ['body', 'password'],
                msg: 'String should have at least 8 characters',
                type: 'string_too_short',
                ctx: { min_length: 8 },
              },
            ],
          }),
          { status: 422, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )
    await expect(requestJson('/api/v1/auth/register', { method: 'POST' })).rejects.toThrow(
      'Mật khẩu cần tối thiểu 8 ký tự.',
    )

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            detail: [
              {
                loc: ['body', 'written_explanation'],
                msg: 'String should have at most 2500 characters',
                type: 'string_too_long',
                ctx: { max_length: 2500 },
              },
            ],
          }),
          { status: 422, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )
    await expect(requestJson('/api/v2/assessments/x/submit', { method: 'POST' })).rejects.toThrow(
      'Giải thích kỹ thuật vượt quá tối đa 2500 ký tự.',
    )
  })

  it('hides OAuth buttons when disabled, uses unified register label, and shows console_fallback notice', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ google_enabled: false, github_enabled: false, smtp_enabled: false }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )

    const { rerender } = render(
      <LearnerAuthPage
        authMode="register"
        setAuthMode={() => {}}
        usernameInput=""
        setUsernameInput={() => {}}
        displayNameInput=""
        setDisplayNameInput={() => {}}
        passwordInput=""
        setPasswordInput={() => {}}
        authError={null}
        isLoading={false}
        onSubmit={async () => {}}
      />,
    )

    await waitFor(() => {
      expect(screen.queryByTestId('oauth-google-btn')).toBeNull()
      expect(screen.queryByTestId('oauth-github-btn')).toBeNull()
    })
    expect(screen.getByLabelText(/Email hoặc Tên đăng nhập/i)).toBeInTheDocument()

    rerender(
      <LearnerAuthPage
        authMode="register"
        setAuthMode={() => {}}
        usernameInput="test@example.com"
        setUsernameInput={() => {}}
        displayNameInput="Test"
        setDisplayNameInput={() => {}}
        passwordInput="StrongPass!2026"
        setPasswordInput={() => {}}
        authError={null}
        isLoading={false}
        verificationPending={{
          email: 'test@example.com',
          emailMasked: 'te**@example.com',
          cooldownS: 60,
          deliveryProvider: 'console_fallback',
        }}
        onSubmit={async () => {}}
      />,
    )

    expect(screen.getByTestId('console-fallback-notice')).toBeInTheDocument()
  })

  it('renders honest error state with retry button in LearnerAppShell when bootstrap fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Network down')),
    )

    render(
      <LearnerAppShell
        user={{
          id: 'u-1',
          username: 'qa_net',
          display_name: 'QA Net',
          role: 'learner',
          state_version: 1,
        }}
        activeView="domains"
        onNavigate={() => {}}
        onLogout={async () => {}}
      />,
    )

    await waitFor(() => {
      const banner = screen.getByTestId('shell-bootstrap-error-banner')
      expect(banner).toBeInTheDocument()
      expect(banner.textContent).toContain('Thử lại')
    })
  })
})
