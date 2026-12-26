import { render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestJson, setUnauthorizedHandler } from '../api/httpClient'
import App from '../App'

afterEach(() => {
  setUnauthorizedHandler(null)
  vi.restoreAllMocks()
  window.history.pushState({}, '', '/')
})

describe('WP-E Frontend Tech Debt (AC-V11.9-STAB-E01..E06)', () => {
  it('httpClient invokes unauthorizedHandler on 401 for protected routes, skips auth endpoints', async () => {
    const on401 = vi.fn()
    setUnauthorizedHandler(on401)
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ detail: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await expect(requestJson('/api/v1/auth/login', { method: 'POST' })).rejects.toThrow()
    await expect(requestJson('/api/v1/auth/me')).rejects.toThrow()
    await expect(requestJson('/api/v1/auth/logout', { method: 'POST' })).rejects.toThrow()
    expect(on401).not.toHaveBeenCalled()

    await expect(requestJson('/api/v2/domains')).rejects.toThrow()
    expect(on401).toHaveBeenCalledTimes(1)
    expect(on401).toHaveBeenCalledWith('/api/v2/domains')
  })

  it('App redirects authenticated user to /login and shows toast on 401', async () => {
    window.history.pushState({}, '', '/domains')
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (url.includes('/api/v1/auth/providers')) {
        return new Response(
          JSON.stringify({ google_enabled: false, github_enabled: false, smtp_enabled: false }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(JSON.stringify({ detail: 'Token expired' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    })

    const { findByText } = render(
      <App
        initialUser={{
          id: 'u-401',
          username: 'learner401',
          display_name: 'Learner 401',
          role: 'learner',
          state_version: 1,
        }}
        initialView="domains"
      />,
    )

    expect(await findByText(/Phiên đăng nhập đã hết hạn/i)).toBeInTheDocument()
    await waitFor(() => {
      expect(window.location.pathname).toBe('/login')
    })
  })
})
