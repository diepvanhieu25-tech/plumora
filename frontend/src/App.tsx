import { Loader2, Sprout } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiDomainError, apiGetMe, apiLogin, apiLogout, apiRegister } from './api'
import { PortalTransitionLoader } from './components/learner/PortalTransitionLoader'
import { Toast } from './components/ui/Toast'
import { defaultPathForRole, loginPathForPortal } from './core/router'
import { useRouter } from './hooks/useRouter'
import { BackOfficeLoginPage } from './pages/auth/BackOfficeLoginPage'
import { Forbidden403Page } from './pages/auth/Forbidden403Page'
import {
  LearnerAuthPage,
  type VerificationPendingInfo,
} from './pages/auth/LearnerAuthPage'
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage'
import { PublicAboutPage } from './pages/public/PublicAboutPage'
import { PublicCurriculumPage } from './pages/public/PublicCurriculumPage'
import { PublicHomePage } from './pages/public/PublicHomePage'
import { PublicHowItWorksPage } from './pages/public/PublicHowItWorksPage'
import { BackOfficeAppShell } from './shells/BackOfficeAppShell'
import { LearnerAppShell } from './shells/LearnerAppShell'
import { PublicShowcaseShell } from './shells/PublicShowcaseShell'
import { defaultViewForRole } from './types'
import type { ActiveView, LearnerUser, ToastNotification, ToastType } from './types'

const PENDING_VERIF_STORAGE_KEY = 'plumora_pending_email_verification'

function readPendingVerification(): VerificationPendingInfo | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage?.getItem(PENDING_VERIF_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<VerificationPendingInfo> | null
    if (parsed && typeof parsed.email === 'string' && parsed.email.includes('@')) {
      return {
        email: parsed.email,
        emailMasked: typeof parsed.emailMasked === 'string' ? parsed.emailMasked : parsed.email,
        cooldownS: typeof parsed.cooldownS === 'number' ? parsed.cooldownS : 0,
        deliveryProvider: parsed.deliveryProvider ?? null,
      }
    }
  } catch {
    // ignore storage errors
  }
  return null
}

function writePendingVerification(info: VerificationPendingInfo | null): void {
  if (typeof window === 'undefined') return
  try {
    if (info) {
      window.sessionStorage?.setItem(PENDING_VERIF_STORAGE_KEY, JSON.stringify(info))
    } else {
      window.sessionStorage?.removeItem(PENDING_VERIF_STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

interface AppProps {
  initialUser?: LearnerUser | null
  initialView?: ActiveView
}

export function App({ initialUser = null, initialView }: AppProps = {}) {
  const { route, navigate, pushPath } = useRouter()
  const [user, setUser] = useState<LearnerUser | null>(initialUser)
  const [isBootstrappingAuth, setIsBootstrappingAuth] = useState<boolean>(
    () =>
      !initialUser &&
      !route.isLoginPath &&
      !route.isRegisterPath &&
      !route.isVerifyEmailPath &&
      !route.publicPage,
  )
  const didBootstrapSessionRef = useRef<boolean>(isBootstrappingAuth)
  const [learnerShellReady, setLearnerShellReady] = useState<boolean>(() => !isBootstrappingAuth)
  const handleLearnerInitialReady = useCallback(() => setLearnerShellReady(true), [])
  const [authMode, setAuthMode] = useState<'login' | 'register'>(
    route.isRegisterPath ? 'register' : 'login',
  )
  const [usernameInput, setUsernameInput] = useState('')
  const [displayNameInput, setDisplayNameInput] = useState('')
  const [passwordInput, setPasswordInput] = useState('')
  const [pilotCodeInput, setPilotCodeInput] = useState(() => {
    if (typeof window === 'undefined') return ''
    const params = new URLSearchParams(window.location.search)
    return (params.get('pilot') || params.get('pilot_code') || '').trim()
  })
  const [authError, setAuthError] = useState<string | null>(route.oauthError ?? null)
  const [verificationPending, setVerificationPending] =
    useState<VerificationPendingInfo | null>(() => readPendingVerification())
  const [isLoading, setIsLoading] = useState(false)
  const [toasts, setToasts] = useState<ToastNotification[]>([])
  const lastToastAtRef = useRef<Record<string, number>>({})

  const showToast = useCallback((message: string, type: ToastType = 'info'): void => {
    const key = `${type}:${message}`
    const now = Date.now()
    if (now - (lastToastAtRef.current[key] ?? 0) < 800) {
      return
    }
    lastToastAtRef.current[key] = now
    const id = `${now}-${Math.random().toString(36).slice(2, 7)}`
    setToasts((prev) => [...prev.slice(-2), { id, message, type }])
  }, [])

  const dismissToast = useCallback((id?: string): void => {
    if (!id) {
      setToasts([])
      return
    }
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  useEffect(() => {
    writePendingVerification(verificationPending)
  }, [verificationPending])

  useEffect(() => {
    if (route.oauthError) {
      setAuthError(route.oauthError)
    }
  }, [route.oauthError])

  useEffect(() => {
    if (initialUser) {
      setIsBootstrappingAuth(false)
      return
    }
    let mounted = true
    ;(async () => {
      try {
        const me = await apiGetMe()
        if (!mounted || !me) return
        setVerificationPending(null)
        setUser(me)
        const role = me.role ?? 'learner'
        if (route.isLoginPath || route.isRegisterPath || window.location.pathname === '/') {
          pushPath(defaultPathForRole(role))
        }
      } finally {
        if (mounted) {
          setIsBootstrappingAuth(false)
        }
      }
    })()
    return () => {
      mounted = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUser])

  useEffect(() => {
    if (route.isRegisterPath) {
      setAuthMode('register')
    } else if (route.isLoginPath) {
      setAuthMode('login')
    }
  }, [route.isRegisterPath, route.isLoginPath])

  function handleChangeAuthMode(mode: 'login' | 'register'): void {
    setAuthMode(mode)
    setAuthError(null)
    setVerificationPending(null)
    pushPath(mode === 'register' ? '/register' : '/login')
  }

  const isBackOfficeRoute = route.portal === 'admin' || route.portal === 'expert'

  function handlePublicNavigate(path: string): void {
    if (path === '/register') {
      setAuthMode('register')
      setAuthError(null)
      setVerificationPending(null)
    } else if (path === '/login') {
      setAuthMode('login')
      setAuthError(null)
      setVerificationPending(null)
    } else if (path === '/backoffice/login') {
      setAuthError(null)
    }
    pushPath(path)
  }

  function renderPublicShowcase(currentUser: LearnerUser | null) {
    const activePublic = route.publicPage ?? 'home'
    return (
      <>
        <Toast toasts={toasts} onClose={dismissToast} />
        <PublicShowcaseShell
          activePage={activePublic}
          user={currentUser}
          onNavigatePath={handlePublicNavigate}
        >
          {activePublic === 'home' && (
            <PublicHomePage onNavigatePath={handlePublicNavigate} />
          )}
          {activePublic === 'how_it_works' && (
            <PublicHowItWorksPage onNavigatePath={handlePublicNavigate} />
          )}
          {activePublic === 'curriculum' && (
            <PublicCurriculumPage onNavigatePath={handlePublicNavigate} />
          )}
          {activePublic === 'about' && (
            <PublicAboutPage onNavigatePath={handlePublicNavigate} />
          )}
        </PublicShowcaseShell>
      </>
    )
  }

  async function handleAuthSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    setAuthError(null)
    setIsLoading(true)
    try {
      if (authMode === 'login' || isBackOfficeRoute) {
        const authRes = await apiLogin(
          usernameInput.trim(),
          passwordInput,
          isBackOfficeRoute ? route.portal : 'learner',
        )
        const role = authRes.user.role ?? 'learner'
        setVerificationPending(null)
        setUser(authRes.user)
        pushPath(defaultPathForRole(role))
      } else {
        const regRes = await apiRegister(
          usernameInput.trim(),
          displayNameInput.trim() || usernameInput.trim(),
          passwordInput,
          pilotCodeInput.trim() || undefined,
        )
        if (regRes.verification_required) {
          setVerificationPending({
            email: usernameInput.trim(),
            emailMasked: regRes.email_masked ?? usernameInput.trim(),
            cooldownS: regRes.resend_cooldown_s ?? 60,
            deliveryProvider: regRes.delivery_provider ?? null,
          })
        } else {
          const role = regRes.user.role ?? 'learner'
          setVerificationPending(null)
          setUser(regRes.user)
          pushPath(defaultPathForRole(role))
        }
      }
    } catch (err) {
      if (
        !isBackOfficeRoute &&
        err instanceof ApiDomainError &&
        err.errorCode === 'EMAIL_NOT_VERIFIED'
      ) {
        const d = (err.detail?.details ?? {}) as Record<string, unknown>
        const email =
          typeof d.email === 'string' && d.email.trim() ? d.email.trim() : usernameInput.trim()
        const emailMasked =
          typeof d.email_masked === 'string' && d.email_masked.trim()
            ? d.email_masked.trim()
            : email
        setAuthError(null)
        setVerificationPending({
          email,
          emailMasked,
          cooldownS: 0,
          deliveryProvider: null,
        })
        return
      }
      setAuthError(err instanceof Error ? err.message : 'Xác thực thất bại')
    } finally {
      setIsLoading(false)
    }
  }

  async function handleLogout(): Promise<void> {
    const wasBackOffice = isBackOfficeRoute || user?.role === 'admin' || user?.role === 'expert'
    await apiLogout()
    didBootstrapSessionRef.current = false
    setLearnerShellReady(true)
    setUser(null)
    setUsernameInput('')
    setDisplayNameInput('')
    setPasswordInput('')
    setPilotCodeInput('')
    setAuthError(null)
    setVerificationPending(null)
    setToasts([])
    setAuthMode('login')
    pushPath(wasBackOffice ? loginPathForPortal('admin') : loginPathForPortal('learner'))
  }

  // 0. EMAIL VERIFICATION ROUTE (/verify-email?token=...)
  if (route.isVerifyEmailPath) {
    return (
      <>
        <Toast toasts={toasts} onClose={dismissToast} />
        <VerifyEmailPage
          token={route.verifyToken ?? ''}
          onVerified={(verifiedUser, nextPath) => {
            setVerificationPending(null)
            setUser(verifiedUser)
            pushPath(nextPath || '/onboarding/discover')
          }}
          onBackToLogin={() => handlePublicNavigate('/login')}
        />
      </>
    )
  }

  // 0b. UNIFIED LEARNER F5 LOADER & PORTAL (single persistent Plumi DOM node across auth + bootstrap)
  const isLearnerProtectedRoute =
    !isBackOfficeRoute &&
    !route.publicPage &&
    !route.isLoginPath &&
    !route.isRegisterPath &&
    !route.isVerifyEmailPath
  const isLearnerOrPending = !user || (user.role ?? 'learner') === 'learner'
  if (isLearnerProtectedRoute && isLearnerOrPending && (isBootstrappingAuth || user)) {
    const showSingleLoader = isBootstrappingAuth || !learnerShellReady
    return (
      <>
        {showSingleLoader && (
          <PortalTransitionLoader
            testId="auth-bootstrap-loader"
            overlay={Boolean(user)}
            message="Plumi đang đồng bộ phiên học tập..."
          />
        )}
        {user && (
          <>
            <Toast toasts={toasts} onClose={dismissToast} />
            <LearnerAppShell
              user={user}
              activeView={initialView ?? route.view}
              domainSlug={route.domainSlug}
              conceptSlug={route.conceptSlug}
              sessionMode={route.sessionMode}
              blueprintSlug={route.blueprintSlug}
              skipInitialLoader={didBootstrapSessionRef.current}
              onInitialReady={handleLearnerInitialReady}
              onNavigate={navigate}
              onLogout={handleLogout}
              onNotify={showToast}
            />
          </>
        )}
      </>
    )
  }

  // 0c. SESSION BOOTSTRAP (Anti-FOUC on F5 reload for Back-Office routes)
  if (isBootstrappingAuth && !user) {
    return (
      <div
        data-testid="auth-bootstrap-loader"
        role="status"
        aria-live="polite"
        className="min-h-screen bg-background text-on-surface font-sans antialiased flex items-center justify-center px-4"
      >
        <div className="flex flex-col items-center gap-3 p-6 rounded-xl bg-surface-bright border border-outline-variant">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Sprout className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
            <Loader2 className="w-4 h-4 text-primary animate-spin" aria-hidden="true" />
            <span>Đang khôi phục phiên Back-Office...</span>
          </div>
        </div>
      </div>
    )
  }

  // 1. UNAUTHENTICATED: Public Showcase Suite + Strict Dual-Portal Login Separation
  if (!user) {
    if (route.publicPage) {
      return renderPublicShowcase(null)
    }
    if (isBackOfficeRoute) {
      return (
        <>
          <Toast toasts={toasts} onClose={dismissToast} />
          <BackOfficeLoginPage
            usernameInput={usernameInput}
            setUsernameInput={setUsernameInput}
            passwordInput={passwordInput}
            setPasswordInput={setPasswordInput}
            authError={authError}
            isLoading={isLoading}
            onSubmit={handleAuthSubmit}
            portalHint={route.portal === 'expert' ? 'expert' : 'admin'}
            onBackHome={() => handlePublicNavigate('/')}
          />
        </>
      )
    }

    return (
      <>
        <Toast toasts={toasts} onClose={dismissToast} />
        <LearnerAuthPage
          authMode={authMode}
          setAuthMode={handleChangeAuthMode}
          usernameInput={usernameInput}
          setUsernameInput={setUsernameInput}
          displayNameInput={displayNameInput}
          setDisplayNameInput={setDisplayNameInput}
          passwordInput={passwordInput}
          setPasswordInput={setPasswordInput}
          pilotCodeInput={pilotCodeInput}
          onPilotCodeChange={setPilotCodeInput}
          authError={authError}
          isLoading={isLoading}
          verificationPending={verificationPending}
          onClearVerificationPending={() => setVerificationPending(null)}
          onEmailVerified={(verifiedUser, nextPath) => {
            setVerificationPending(null)
            setUser(verifiedUser)
            pushPath(nextPath || '/onboarding/discover')
          }}
          onSubmit={handleAuthSubmit}
          onBackHome={() => handlePublicNavigate('/')}
        />
      </>
    )
  }

  // 1b. AUTHENTICATED ON SECONDARY PUBLIC SHOWCASE PAGES (/how-it-works, /curriculum, /about)
  if (route.publicPage && route.publicPage !== 'home') {
    return renderPublicShowcase(user)
  }

  const role = user.role ?? 'learner'
  const effectiveView = initialView ?? route.view

  // 2. AUTHENTICATED ON BACK-OFFICE ROUTE
  if (isBackOfficeRoute) {
    const isForbidden =
      role === 'learner' || (route.portal === 'admin' && role !== 'admin')

    if (isForbidden) {
      return (
        <div className="min-h-screen bg-background text-on-surface flex items-center justify-center px-4">
          <Forbidden403Page
            userRole={role}
            attemptedPortal={route.portal}
            onReturnToPortal={() => navigate(defaultViewForRole(role))}
          />
        </div>
      )
    }

    return (
      <>
        <Toast toasts={toasts} onClose={dismissToast} />
        <BackOfficeAppShell
          user={user}
          activeView={effectiveView}
          initialDomainSlug={route.domainSlug}
          initialConceptSlug={route.conceptSlug}
          onNavigate={(boView, params) => navigate(boView, params)}
          onLogout={handleLogout}
          onNotify={showToast}
        />
      </>
    )
  }

  // 3. AUTHENTICATED ON WEB CLIENT ROUTE
  if (role === 'admin' || role === 'expert') {
    return (
      <div className="min-h-screen bg-background text-on-surface flex items-center justify-center px-4">
        <Forbidden403Page
          userRole={role}
          attemptedPortal="learner"
          onReturnToPortal={() => navigate(defaultViewForRole(role))}
        />
      </div>
    )
  }

  return (
    <>
      <Toast toasts={toasts} onClose={dismissToast} />
      <LearnerAppShell
        user={user}
        activeView={effectiveView}
        domainSlug={route.domainSlug}
        conceptSlug={route.conceptSlug}
        sessionMode={route.sessionMode}
        blueprintSlug={route.blueprintSlug}
        skipInitialLoader={didBootstrapSessionRef.current}
        onNavigate={navigate}
        onLogout={handleLogout}
        onNotify={showToast}
      />
    </>
  )
}

export default App
