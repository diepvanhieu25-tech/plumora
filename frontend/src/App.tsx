import { Loader2, Sprout } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ApiDomainError, apiGetMe, apiLogin, apiLogout, apiRegister } from './api'
import { setAuthToken, setUnauthorizedHandler } from './api/httpClient'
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
const loadBackOfficeAppShell = () =>
  import('./shells/BackOfficeAppShell').then((m) => ({ default: m.BackOfficeAppShell }))
const loadLearnerAppShell = () =>
  import('./shells/LearnerAppShell').then((m) => ({ default: m.LearnerAppShell }))
const BackOfficeAppShell = lazy(loadBackOfficeAppShell)
const LearnerAppShell = lazy(loadLearnerAppShell)
import { PublicShowcaseShell } from './shells/PublicShowcaseShell'
import { defaultViewForRole } from './types'
import type { ActiveView, LearnerUser, ToastNotification, ToastType } from './types'
import { readPendingVerification, writePendingVerification } from './utils/authPendingStorage'

function BackOfficeLoader({ message = 'Đang tải không gian Back-Office...' }: { message?: string }) {
  return (
    <div
      data-portal="backoffice"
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
          <span>{message}</span>
        </div>
      </div>
    </div>
  )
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
  const userRef = useRef<LearnerUser | null>(user)
  userRef.current = user
  const handling401Ref = useRef(false)
  const isBackOfficeRoute = route.portal === 'admin' || route.portal === 'expert'
  const isBackOfficeRef = useRef(isBackOfficeRoute)
  isBackOfficeRef.current = isBackOfficeRoute

  useEffect(() => {
    if (isBackOfficeRoute) {
      void loadBackOfficeAppShell()
    } else if (!route.publicPage && !route.isLoginPath && !route.isRegisterPath && !route.isVerifyEmailPath) {
      void loadLearnerAppShell()
    }
  }, [isBackOfficeRoute, route.isLoginPath, route.isRegisterPath, route.isVerifyEmailPath, route.publicPage])

  const showToast = useCallback((message: string, type: ToastType = 'info'): void => {
    const key = `${type}:${message}`
    const now = Date.now()
    if (now - (lastToastAtRef.current[key] ?? 0) < 800) return
    lastToastAtRef.current[key] = now
    const id = `${now}-${Math.random().toString(36).slice(2, 7)}`
    setToasts((prev) => [...prev.slice(-2), { id, message, type }])
  }, [])

  const dismissToast = useCallback((id?: string): void => {
    if (!id) { setToasts([]); return }
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (!userRef.current || handling401Ref.current) return
      handling401Ref.current = true
      const wasBo =
        isBackOfficeRef.current ||
        userRef.current.role === 'admin' ||
        userRef.current.role === 'expert'
      setAuthToken(null)
      didBootstrapSessionRef.current = false
      setLearnerShellReady(true)
      setUser(null)
      setVerificationPending(null)
      setAuthMode('login')
      showToast('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'warning')
      pushPath(wasBo ? loginPathForPortal('admin') : loginPathForPortal('learner'))
    })
    return () => setUnauthorizedHandler(null)
  }, [pushPath, showToast])

  useEffect(() => {
    if (user) handling401Ref.current = false
  }, [user])

  useEffect(() => { writePendingVerification(verificationPending) }, [verificationPending])
  useEffect(() => { if (route.oauthError) setAuthError(route.oauthError) }, [route.oauthError])

  useEffect(() => {
    if (initialUser) { setIsBootstrappingAuth(false); return }
    let mounted = true
    ;(async () => {
      try {
        const me = await apiGetMe()
        if (!mounted || !me) return
        setVerificationPending(null)
        setUser(me)
        if (route.isLoginPath || route.isRegisterPath || window.location.pathname === '/') {
          pushPath(defaultPathForRole(me.role ?? 'learner'))
        }
      } finally {
        if (mounted) setIsBootstrappingAuth(false)
      }
    })()
    return () => { mounted = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUser])

  useEffect(() => {
    if (route.isRegisterPath) setAuthMode('register')
    else if (route.isLoginPath) setAuthMode('login')
  }, [route.isRegisterPath, route.isLoginPath])

  useEffect(() => {
    if (!user || isBootstrappingAuth) return
    if (route.isLoginPath || route.isRegisterPath) {
      pushPath(defaultPathForRole(user.role ?? 'learner'))
    }
  }, [user, isBootstrappingAuth, route.isLoginPath, route.isRegisterPath, pushPath])

  function handleChangeAuthMode(mode: 'login' | 'register'): void {
    setAuthMode(mode); setAuthError(null); setVerificationPending(null)
    pushPath(mode === 'register' ? '/register' : '/login')
  }

  function handlePublicNavigate(path: string): void {
    if (path === '/register') { setAuthMode('register'); setAuthError(null); setVerificationPending(null) }
    else if (path === '/login') { setAuthMode('login'); setAuthError(null); setVerificationPending(null) }
    else if (path === '/backoffice/login') setAuthError(null)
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
          {activePublic === 'home' && <PublicHomePage onNavigatePath={handlePublicNavigate} />}
          {activePublic === 'how_it_works' && <PublicHowItWorksPage onNavigatePath={handlePublicNavigate} />}
          {activePublic === 'curriculum' && <PublicCurriculumPage onNavigatePath={handlePublicNavigate} />}
          {activePublic === 'about' && <PublicAboutPage onNavigatePath={handlePublicNavigate} />}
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
        setVerificationPending(null)
        setUser(authRes.user)
        pushPath(defaultPathForRole(authRes.user.role ?? 'learner'))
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
          setVerificationPending(null)
          setUser(regRes.user)
          pushPath(defaultPathForRole(regRes.user.role ?? 'learner'))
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
          deliveryProvider: typeof d.delivery_provider === 'string' ? d.delivery_provider : null,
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
    setUser(null); setUsernameInput(''); setDisplayNameInput(''); setPasswordInput(''); setPilotCodeInput('')
    setAuthError(null); setVerificationPending(null); setToasts([]); setAuthMode('login')
    pushPath(wasBackOffice ? loginPathForPortal('admin') : loginPathForPortal('learner'))
  }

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

  const isLearnerProtectedRoute =
    !isBackOfficeRoute && !route.publicPage && !route.isLoginPath && !route.isRegisterPath && !route.isVerifyEmailPath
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
            <Suspense
              fallback={
                learnerShellReady ? (
                  <PortalTransitionLoader
                    testId="auth-bootstrap-loader"
                    message="Plumi đang đồng bộ phiên học tập..."
                  />
                ) : null
              }
            >
              <LearnerAppShell
                user={user}
                activeView={initialView ?? route.view}
                domainSlug={route.domainSlug}
                conceptSlug={route.conceptSlug}
                sessionMode={route.sessionMode}
                blueprintSlug={route.blueprintSlug}
                cluster={route.cluster}
                skipInitialLoader={didBootstrapSessionRef.current}
                onInitialReady={handleLearnerInitialReady}
                onNavigate={navigate}
                onLogout={handleLogout}
                onNotify={showToast}
              />
            </Suspense>
          </>
        )}
      </>
    )
  }

  if (isBootstrappingAuth && !user) {
    return <BackOfficeLoader message="Đang khôi phục phiên Back-Office..." />
  }

  if (!user) {
    if (route.publicPage) return renderPublicShowcase(null)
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

  if (route.publicPage) return renderPublicShowcase(user)

  const role = user.role ?? 'learner'
  const effectiveView = initialView ?? route.view
  if (route.isLoginPath || route.isRegisterPath) return null

  if (isBackOfficeRoute) {
    const isForbidden = role === 'learner' || (route.portal === 'admin' && role !== 'admin')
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
        <Suspense fallback={<BackOfficeLoader />}>
          <BackOfficeAppShell
            user={user}
            activeView={effectiveView}
            initialDomainSlug={route.domainSlug}
            initialConceptSlug={route.conceptSlug}
            onNavigate={(boView, params) => navigate(boView, params)}
            onLogout={handleLogout}
            onNotify={showToast}
          />
        </Suspense>
      </>
    )
  }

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
        cluster={route.cluster}
        skipInitialLoader={didBootstrapSessionRef.current}
        onNavigate={navigate}
        onLogout={handleLogout}
        onNotify={showToast}
      />
    </>
  )
}

export default App
