/**
 * Live Full-Stack Integration Test (Phase 3 v3 Dual-Portal End-to-End) executing the React SPA
 * against the live FastAPI Backend (127.0.0.1:8000) -> PostgreSQL 16 -> Redis 7 -> GNN-PPO.
 */

import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from '../src/App'
import { setAuthToken } from '../src/api'

const BACKEND_BASE = 'http://127.0.0.1:8000'

describe('Phase 3 Live Full-Stack Golden Journey (React -> FastAPI -> PostgreSQL -> Redis -> GNN-PPO)', () => {
  it('enforces clean de-demoed Learner Auth, Multi-Domain Hub, and Adaptive Placement against live backend', async () => {
    const origFetch = globalThis.fetch
    let backendReachable = false
    try {
      const probe = await origFetch(`${BACKEND_BASE}/api/v1/health`)
      backendReachable = probe.ok
    } catch {
      backendReachable = false
    }
    if (!backendReachable) {
      expect(backendReachable, 'Backend at 127.0.0.1:8000 is required for live fullstack journey test').toBe(true)
      return
    }

    globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString()
      const target = url.startsWith('/') ? `${BACKEND_BASE}${url}` : url
      return origFetch(target, init)
    }

    try {
      setAuthToken(null)
      window.history.pushState({}, '', '/login')
      const { unmount } = render(createElement(App))

      // 1. Learner Auth must be clean: ZERO demo buttons, ZERO hardcoded passwords
      const authPage = screen.getByTestId('learner-auth-page')
      expect(authPage.textContent).not.toContain('PlumoraDemo#2026')
      expect(authPage.textContent).not.toContain('learner_new')
      expect(authPage.textContent).not.toContain('admin_demo')

      // 2. Register a fresh learner in PostgreSQL -> auto-directed to Step 1 Discovery -> skip to Hub
      const uname = `p3live_${Date.now().toString().slice(-6)}`
      fireEvent.click(screen.getByTestId('tab-register-btn'))
      fireEvent.change(screen.getByTestId('input-username'), { target: { value: uname } })
      fireEvent.change(screen.getByTestId('input-display-name'), { target: { value: 'P3 Live Learner' } })
      fireEvent.change(screen.getByTestId('input-password'), { target: { value: 'StrongPass!2026' } })
      fireEvent.click(screen.getByTestId('login-submit-btn'))
      await waitFor(
        () => {
          expect(screen.getByTestId('active-username')).toHaveTextContent('P3 Live Learner')
          expect(screen.getByTestId('onboarding-discovery-page')).toBeInTheDocument()
        },
        { timeout: 10000 },
      )
      fireEvent.click(screen.getByTestId('skip-discovery-btn'))
      await waitFor(
        () => {
          expect(screen.getByTestId('scr09-multi-domain-hub')).toBeInTheDocument()
          expect(screen.getByTestId('domain-card-frontend')).toBeInTheDocument()
        },
        { timeout: 10000 },
      )

      // 3. Multi-Domain Hub (!hasActiveGoal) -> Click Frontend card -> Confirm in GoalChangeModal -> Placement
      const frontendCard = screen.getByTestId('domain-card-frontend')
      const chooseGoalBtn = frontendCard.querySelector('button')
      expect(chooseGoalBtn).not.toBeNull()
      fireEvent.click(chooseGoalBtn!)
      await waitFor(
        () => {
          expect(screen.getByTestId('goal-change-modal')).toBeInTheDocument()
          expect(screen.getByTestId('confirm-goal-change-btn')).not.toBeDisabled()
        },
        { timeout: 10000 },
      )
      fireEvent.click(screen.getByTestId('confirm-goal-change-btn'))
      await waitFor(
        () => {
          expect(screen.getByTestId('scr10-adaptive-placement')).toBeInTheDocument()
        },
        { timeout: 10000 },
      )

      unmount()
    } finally {
      globalThis.fetch = origFetch
      setAuthToken(null)
    }
  }, 20000)
})
