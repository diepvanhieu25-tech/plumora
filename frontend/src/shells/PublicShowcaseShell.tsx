import { ArrowRight, ArrowUp, Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { PublicPageKind } from '../core/router'
import { defaultPathForRole } from '../core/router'
import type { LearnerUser } from '../types'

interface PublicShowcaseShellProps {
  activePage: PublicPageKind
  user: LearnerUser | null
  onNavigatePath: (path: string) => void
  children: ReactNode
}

const NAV_ITEMS: Array<{
  id: PublicPageKind
  label: string
  path: string
  testId: string
}> = [
  { id: 'home', label: 'Trang chủ', path: '/', testId: 'pub-nav-home' },
  {
    id: 'how_it_works',
    label: 'Phương pháp học',
    path: '/how-it-works',
    testId: 'pub-nav-how-it-works',
  },
  {
    id: 'curriculum',
    label: 'Lộ trình học',
    path: '/curriculum',
    testId: 'pub-nav-curriculum',
  },
  {
    id: 'about',
    label: 'Về Plumora',
    path: '/about',
    testId: 'pub-nav-about',
  },
]

const RING_RADIUS = 20
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

const FOOTER_TRACKS = [
  'Fresher SE Core',
  'Backend & Hệ thống',
  'Frontend & Web',
  'DevOps & Hạ tầng',
  'Data Engineering',
  'Testing & QA',
] as const

export function PublicShowcaseShell({
  activePage,
  user,
  onNavigatePath,
  children,
}: PublicShowcaseShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [showBackToTop, setShowBackToTop] = useState(false)
  const [isScrolled, setIsScrolled] = useState(false)
  const [scrollProgress, setScrollProgress] = useState(0)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const onScroll = () => {
      const y = window.scrollY
      setShowBackToTop(y > 420)
      setIsScrolled(y > 18)
      const doc = document.documentElement
      const scrollable = Math.max(0, doc.scrollHeight - window.innerHeight)
      setScrollProgress(scrollable > 0 ? Math.min(100, (y / scrollable) * 100) : 0)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [activePage])

  function handleBackToTop() {
    if (typeof window === 'undefined' || typeof window.scrollTo !== 'function') return
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
  }

  function handleNavClick(path: string) {
    setMobileMenuOpen(false)
    onNavigatePath(path)
    if (
      typeof window !== 'undefined' &&
      typeof window.scrollTo === 'function' &&
      !navigator.userAgent.includes('jsdom')
    ) {
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }

  const workspacePath = user ? defaultPathForRole(user.role) : '/login'
  const workspaceLabel =
    user?.role === 'admin' || user?.role === 'expert'
      ? 'Vào Back-Office'
      : 'Vào không gian học tập'

  return (
    <div
      data-portal="public"
      className="min-h-screen bg-pub-paper text-on-surface font-sans antialiased flex flex-col overflow-x-clip w-full"
    >
      {/* Modern Elevated Editorial Navigation Header */}
      <header
        className={`sticky top-0 z-40 w-full transition-[background-color,box-shadow,border-color] duration-200 ${
          isScrolled
            ? 'bg-pub-paper/90 backdrop-blur-xl border-b border-outline-variant shadow-xs'
            : 'bg-pub-paper/95 backdrop-blur-md border-b border-outline-variant/80'
        }`}
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-[68px] flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => handleNavClick('/')}
            aria-label="Plumora — Trang chủ"
            className="flex items-center gap-2.5 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pub-zucchini focus-visible:ring-offset-2 cursor-pointer py-1 shrink-0"
            data-testid="pub-brand-btn"
          >
            <img
              src="/logo_main.webp"
              alt="Logo Plumora"
              className="w-9 h-9 object-contain shrink-0"
            />
            <span className="text-[19px] font-bold tracking-[-0.02em] leading-none text-on-surface">
              Plumora
            </span>
          </button>

          <nav
            aria-label="Điều hướng chính"
            className="hidden md:flex items-center gap-1"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={item.testId}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleNavClick(item.path)}
                  className={`px-4 py-1.5 rounded-full text-sm transition-[background-color,color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pub-zucchini ${
                    isActive
                      ? 'bg-pub-eggs text-pub-woods font-semibold'
                      : 'text-pub-ink-muted font-medium hover:text-on-surface hover:bg-pub-stone'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </nav>

          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            {user ? (
              <button
                type="button"
                data-testid="pub-nav-workspace-btn"
                aria-label={workspaceLabel}
                onClick={() => handleNavClick(workspacePath)}
                className="pl-btn-slide inline-flex items-center justify-center px-5 py-2 min-h-[38px] rounded-full bg-pub-zucchini hover:bg-pub-woods text-pub-paper text-sm font-semibold transition-colors duration-200 cursor-pointer"
              >
                <span className="pl-btn-slide-slot">
                  <span className="pl-btn-slide-primary">{workspaceLabel}</span>
                  <span className="pl-btn-slide-alt" aria-hidden="true">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="pub-nav-login-btn"
                  onClick={() => handleNavClick('/login')}
                  className="px-4 py-2 rounded-full text-sm font-medium text-on-surface hover:bg-pub-stone transition-colors duration-150 cursor-pointer"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  data-testid="pub-nav-register-btn"
                  aria-label="Bắt đầu học"
                  onClick={() => handleNavClick('/register')}
                  className="pl-btn-slide inline-flex items-center justify-center px-5 py-2 min-h-[38px] rounded-full bg-pub-zucchini hover:bg-pub-woods text-pub-paper text-sm font-semibold shadow-xs transition-colors duration-200 cursor-pointer"
                >
                  <span className="pl-btn-slide-slot">
                    <span className="pl-btn-slide-primary">Bắt đầu học</span>
                    <span className="pl-btn-slide-alt" aria-hidden="true">
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  </span>
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            data-testid="pub-mobile-menu-toggle"
            aria-label={mobileMenuOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-full border border-outline-variant bg-surface-bright text-on-surface hover:bg-pub-stone transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Menu className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <div
            data-testid="pub-mobile-menu"
            className="md:hidden border-t border-outline-variant bg-pub-paper px-4 py-4 space-y-3 shadow-lg"
          >
            <nav aria-label="Điều hướng di động" className="flex flex-col divide-y divide-outline-variant/80">
              {NAV_ITEMS.map((item) => {
                const isActive = activePage === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => handleNavClick(item.path)}
                    className={`w-full text-left px-3 py-3 min-h-[44px] rounded-lg text-sm transition-colors ${
                      isActive
                        ? 'text-pub-woods font-semibold bg-pub-eggs'
                        : 'text-pub-ink-muted font-medium'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </nav>

            <div className="pt-3 border-t border-outline-variant flex flex-col gap-2">
              {user ? (
                <button
                  type="button"
                  onClick={() => handleNavClick(workspacePath)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-full bg-pub-zucchini text-pub-paper text-sm font-semibold"
                >
                  <span>{workspaceLabel}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleNavClick('/login')}
                    className="w-full px-4 py-2.5 min-h-[44px] rounded-full border border-outline-variant bg-surface-bright text-on-surface text-sm font-medium"
                  >
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('/register')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-full bg-pub-zucchini text-pub-paper text-sm font-semibold"
                  >
                    <span>Bắt đầu học miễn phí</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main key={activePage} className="flex-1 w-full pl-page-enter">
        {children}
      </main>

      {/* Architectural Nightly Woods Footer (High Contrast, Learner-Only) */}
      <footer className="w-full bg-pub-woods text-pub-paper border-t border-pub-genever/50">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src="/logo_light.webp"
                alt="Logo Plumora"
                className="w-9 h-9 object-contain shrink-0"
              />
              <span className="text-lg font-bold tracking-tight text-pub-paper">Plumora</span>
            </div>
            <p className="text-sm text-pub-eggs leading-relaxed max-w-sm">
              Nền tảng rèn luyện tư duy Kỹ sư Phần mềm từ gốc rễ — dẫn dắt thích ứng qua đồ thị kiến thức, sơ đồ chuyển động, đối thoại 5 tầng và phòng Lab thực chiến.
            </p>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold tracking-wide text-pub-paper">Khám phá</h3>
            <ul className="space-y-2.5 text-sm text-pub-paper/90">
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNavClick(item.path)}
                    className="hover:text-pub-cricket transition-colors text-left cursor-pointer"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold tracking-wide text-pub-paper">
              Chuyên ngành đào tạo
            </h3>
            <ul className="space-y-2 text-sm text-pub-paper/90">
              {FOOTER_TRACKS.map((label) => (
                <li key={label}>
                  <button
                    type="button"
                    onClick={() => handleNavClick('/curriculum')}
                    className="hover:text-pub-cricket transition-colors text-left cursor-pointer"
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold tracking-wide text-pub-paper">Bắt đầu</h3>
            <ul className="space-y-2.5 text-sm text-pub-paper/90">
              <li>
                <button
                  type="button"
                  onClick={() => handleNavClick('/login')}
                  className="hover:text-pub-cricket transition-colors text-left cursor-pointer"
                >
                  Đăng nhập Học viên
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleNavClick('/register')}
                  className="hover:text-pub-cricket transition-colors text-left cursor-pointer"
                >
                  Tạo tài khoản mới
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-pub-genever/50 py-5 px-4 sm:px-6 lg:px-8">
          <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-pub-eggs/90">
            <span>Plumora — Học Kỹ sư Phần mềm từ gốc rễ</span>
            <span>Đồ án Tốt nghiệp ngành Kỹ thuật Phần mềm</span>
          </div>
        </div>
      </footer>

      {/* Brand-Aligned Botanical Back to Top Button with Circular Scroll Progress Ring */}
      <button
        type="button"
        data-testid="pub-back-to-top-btn"
        aria-label="Cuộn lên đầu trang"
        title="Lên đầu trang"
        onClick={handleBackToTop}
        className={`fixed bottom-6 right-6 z-40 w-11 h-11 rounded-full bg-pub-woods hover:bg-pub-zucchini text-pub-cricket hover:text-pub-paper shadow-md inline-flex items-center justify-center transition-[opacity,transform,background-color,color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pub-cricket ${
          showBackToTop
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-2 pointer-events-none'
        }`}
      >
        <svg
          viewBox="0 0 44 44"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
        >
          <circle
            cx="22"
            cy="22"
            r={RING_RADIUS}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            opacity="0.22"
          />
          <circle
            cx="22"
            cy="22"
            r={RING_RADIUS}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={RING_CIRCUMFERENCE * (1 - scrollProgress / 100)}
            className="transition-[stroke-dashoffset] duration-100"
          />
        </svg>
        <ArrowUp className="relative z-10 w-4 h-4" strokeWidth={2.2} aria-hidden="true" />
      </button>
    </div>
  )
}
