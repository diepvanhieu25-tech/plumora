import { ArrowRight, ArrowUp, Menu, Shield, X } from 'lucide-react'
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

  useEffect(() => {
    if (typeof window === 'undefined') return
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 420)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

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
      window.scrollTo({ top: 0, behavior: 'smooth' })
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
      className="min-h-screen bg-pub-paper text-pub-woods font-sans antialiased flex flex-col overflow-x-hidden w-full"
    >
      {/* Quiet Editorial Navigation Header */}
      <header className="sticky top-0 z-40 w-full bg-pub-paper/95 backdrop-blur-md border-b border-pub-cricket/65">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => handleNavClick('/')}
            className="flex items-center gap-2.5 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pub-zucchini focus-visible:ring-offset-2 cursor-pointer py-1"
            data-testid="pub-brand-btn"
          >
            <img
              src="/Logo_Secondary.webp"
              alt="Logo Plumora"
              className="w-7 h-7 object-contain shrink-0"
            />
            <span className="text-[17px] font-semibold tracking-tight text-pub-woods">
              Plumora
            </span>
          </button>

          <nav
            aria-label="Điều hướng chính"
            className="hidden md:flex items-center gap-6"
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
                  className={`py-2 text-sm transition-colors duration-150 cursor-pointer border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pub-zucchini ${
                    isActive
                      ? 'border-pub-zucchini text-pub-woods font-semibold'
                      : 'border-transparent text-pub-ink-muted font-medium hover:text-pub-woods'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </nav>

          <div className="hidden md:flex items-center gap-5">
            {user ? (
              <button
                type="button"
                data-testid="pub-nav-workspace-btn"
                onClick={() => handleNavClick(workspacePath)}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[38px] rounded-lg bg-pub-zucchini hover:bg-pub-woods text-pub-paper text-sm font-medium transition-colors duration-150 cursor-pointer"
              >
                <span>{workspaceLabel}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="pub-nav-login-btn"
                  onClick={() => handleNavClick('/login')}
                  className="text-sm font-medium text-pub-ink-muted hover:text-pub-woods transition-colors duration-150 cursor-pointer"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  data-testid="pub-nav-register-btn"
                  onClick={() => handleNavClick('/register')}
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[38px] rounded-lg bg-pub-zucchini hover:bg-pub-woods text-pub-paper text-sm font-medium transition-colors duration-150 cursor-pointer"
                >
                  <span>Bắt đầu học</span>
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
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-pub-cricket bg-surface-bright text-pub-woods hover:bg-pub-stone transition-colors cursor-pointer"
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
            className="md:hidden border-t border-pub-cricket/70 bg-pub-paper px-4 py-4 space-y-3 shadow-lg"
          >
            <nav aria-label="Điều hướng di động" className="flex flex-col divide-y divide-pub-cricket/50">
              {NAV_ITEMS.map((item) => {
                const isActive = activePage === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => handleNavClick(item.path)}
                    className={`w-full text-left px-2 py-3 min-h-[44px] text-sm transition-colors ${
                      isActive
                        ? 'text-pub-woods font-semibold'
                        : 'text-pub-ink-muted font-medium'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </nav>

            <div className="pt-3 border-t border-pub-cricket/70 flex flex-col gap-2">
              {user ? (
                <button
                  type="button"
                  onClick={() => handleNavClick(workspacePath)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-pub-zucchini text-pub-paper text-sm font-medium"
                >
                  <span>{workspaceLabel}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleNavClick('/login')}
                    className="w-full px-4 py-2.5 min-h-[44px] rounded-lg border border-pub-cricket bg-surface-bright text-pub-woods text-sm font-medium"
                  >
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('/register')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-pub-zucchini text-pub-paper text-sm font-medium"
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

      <main className="flex-1 w-full">{children}</main>

      {/* Architectural Nightly Woods Footer */}
      <footer className="w-full bg-pub-woods text-pub-paper border-t border-pub-genever/50">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src="/Logo_Secondary.webp"
                alt="Logo Plumora"
                className="w-7 h-7 object-contain brightness-125"
              />
              <span className="text-base font-semibold text-pub-paper">Plumora</span>
            </div>
            <p className="text-sm text-pub-watercolour leading-relaxed max-w-sm">
              Nền tảng rèn luyện tư duy Kỹ sư Phần mềm từ gốc rễ — dẫn dắt thích ứng qua đồ thị kiến thức, sơ đồ chuyển động, đối thoại 5 tầng và phòng Lab thực chiến.
            </p>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold text-pub-cricket">Khám phá</h3>
            <ul className="space-y-2.5 text-sm text-pub-eggs/85">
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
            <h3 className="text-xs font-semibold text-pub-cricket">Chuyên ngành đào tạo</h3>
            <ul className="space-y-2 text-sm text-pub-eggs/85">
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
            <h3 className="text-xs font-semibold text-pub-cricket">Hệ thống</h3>
            <ul className="space-y-2.5 text-sm text-pub-eggs/85">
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
              <li>
                <button
                  type="button"
                  data-testid="pub-footer-backoffice-btn"
                  onClick={() => handleNavClick('/backoffice/login')}
                  className="inline-flex items-center gap-1.5 text-pub-watercolour hover:text-pub-cricket transition-colors text-left cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Cổng Chuyên gia &amp; Quản trị</span>
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-pub-genever/40 py-5 px-4 sm:px-6 lg:px-8">
          <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-pub-watercolour">
            <span>Plumora — Học Kỹ sư Phần mềm từ gốc rễ</span>
            <span>Đồ án Tốt nghiệp ngành Kỹ thuật Phần mềm</span>
          </div>
        </div>
      </footer>

      {/* Brand-Aligned Botanical Back to Top Button */}
      <button
        type="button"
        data-testid="pub-back-to-top-btn"
        aria-label="Cuộn lên đầu trang"
        title="Lên đầu trang"
        onClick={handleBackToTop}
        className={`fixed bottom-6 right-6 z-40 w-10 h-10 rounded-lg bg-pub-woods hover:bg-pub-zucchini text-pub-cricket border border-pub-genever/80 shadow-md inline-flex items-center justify-center transition-[opacity,transform,background-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pub-cricket ${
          showBackToTop
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-2 pointer-events-none'
        }`}
      >
        <ArrowUp className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  )
}
