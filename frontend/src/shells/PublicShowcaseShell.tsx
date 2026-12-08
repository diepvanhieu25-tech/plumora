import { ArrowRight, Menu, Shield, X } from 'lucide-react'
import { useState } from 'react'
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

export function PublicShowcaseShell({
  activePage,
  user,
  onNavigatePath,
  children,
}: PublicShowcaseShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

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
      className="min-h-screen bg-background text-on-surface font-sans antialiased flex flex-col overflow-x-hidden w-full"
    >
      {/* Nested Floating Editorial Pill Navigation */}
      <header className="fixed top-5 inset-x-0 z-40 w-full px-5 sm:px-8 lg:px-12 pointer-events-none">
        <div className="pointer-events-auto max-w-[1320px] mx-auto rounded-full bg-surface-bright/95 backdrop-blur-md pl-nav-pill border border-outline-variant px-3.5 sm:px-5 h-[56px] flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => handleNavClick('/')}
            className="flex items-center gap-2.5 text-left rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2 cursor-pointer pl-1"
            data-testid="pub-brand-btn"
          >
            <img
              src="/Logo_Secondary.webp"
              alt="Logo Plumora"
              className="w-8 h-8 object-contain shrink-0"
            />
            <span className="text-[17px] font-semibold tracking-tight text-on-surface">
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
                  className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                    isActive
                      ? 'bg-primary-container text-on-primary-container font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            {user ? (
              <button
                type="button"
                data-testid="pub-nav-workspace-btn"
                onClick={() => handleNavClick(workspacePath)}
                className="inline-flex items-center gap-2.5 pl-4 pr-1.5 py-1.5 min-h-[40px] rounded-full bg-brand hover:bg-brand-soft text-on-brand text-sm font-semibold transition-colors cursor-pointer"
              >
                <span>{workspaceLabel}</span>
                <span className="w-7 h-7 rounded-full bg-accent text-on-accent flex items-center justify-center shrink-0">
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="pub-nav-login-btn"
                  onClick={() => handleNavClick('/login')}
                  className="px-3.5 py-1.5 min-h-[38px] rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low text-sm font-medium transition-colors duration-150 cursor-pointer"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  data-testid="pub-nav-register-btn"
                  onClick={() => handleNavClick('/register')}
                  className="inline-flex items-center gap-2.5 pl-4 pr-1.5 py-1.5 min-h-[40px] rounded-full bg-accent hover:bg-accent-hover text-on-accent text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span>Bắt đầu học</span>
                  <span className="w-7 h-7 rounded-full bg-brand text-accent flex items-center justify-center shrink-0">
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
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
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-full border border-outline-variant bg-surface-container-low text-on-surface hover:bg-primary-container transition-colors cursor-pointer"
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
            className="pointer-events-auto md:hidden max-w-[1380px] mx-auto mt-2 rounded-2xl border border-outline-variant bg-white shadow-xl px-4 py-4 space-y-2"
          >
            <nav aria-label="Điều hướng di động" className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = activePage === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => handleNavClick(item.path)}
                    className={`w-full text-left px-4 py-2.5 min-h-[44px] rounded-full text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-primary-container text-on-primary-container font-semibold'
                        : 'text-on-surface-variant hover:bg-surface-container-low'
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
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-full bg-brand text-on-brand text-sm font-semibold"
                >
                  <span>{workspaceLabel}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleNavClick('/login')}
                    className="w-full px-4 py-2.5 min-h-[44px] rounded-full border border-outline-variant bg-white text-on-surface text-sm font-medium"
                  >
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('/register')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-full pl-cta-lizard text-sm font-semibold"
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

      <main className={`flex-1 w-full ${activePage === 'home' ? '' : 'pt-22 sm:pt-24'}`}>
        {children}
      </main>

      {/* Deep Cypress-Water Editorial Footer */}
      <footer className="w-full bg-obsidian text-obsidian-ink border-t border-obsidian-border">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-6 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-surface-bright flex items-center justify-center p-1">
                <img
                  src="/Logo_Secondary.webp"
                  alt="Logo Plumora"
                  className="w-full h-full object-contain"
                />
              </span>
              <span className="text-base font-semibold text-obsidian-ink">Plumora</span>
            </div>
            <p className="text-sm text-obsidian-muted leading-relaxed max-w-md">
              Không gian rèn luyện tư duy Kỹ sư Phần mềm từ gốc rễ — nơi mỗi chồi kiến thức được dẫn dắt đúng nhịp, đào sâu bằng đối thoại và nuôi bền bằng thực hành.
            </p>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold text-obsidian-muted">Khám phá</h3>
            <ul className="space-y-2 text-sm text-obsidian-ink/85">
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNavClick(item.path)}
                    className="hover:text-accent transition-colors text-left cursor-pointer"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold text-obsidian-muted">Tham gia học tập</h3>
            <ul className="space-y-2 text-sm text-obsidian-ink/85">
              <li>
                <button
                  type="button"
                  onClick={() => handleNavClick('/login')}
                  className="hover:text-accent transition-colors text-left cursor-pointer"
                >
                  Đăng nhập Học viên
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleNavClick('/register')}
                  className="hover:text-accent transition-colors text-left cursor-pointer"
                >
                  Tạo tài khoản mới
                </button>
              </li>
              <li>
                <button
                  type="button"
                  data-testid="pub-footer-backoffice-btn"
                  onClick={() => handleNavClick('/backoffice/login')}
                  className="inline-flex items-center gap-1.5 text-obsidian-muted hover:text-obsidian-accent transition-colors text-left cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cổng Chuyên gia &amp; Quản trị</span>
                </button>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-obsidian-border py-4 px-4 sm:px-6 lg:px-8">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-obsidian-muted">
            <span>Plumora — Học Kỹ sư Phần mềm từ gốc rễ</span>
            <span>Ảnh tư liệu: Unsplash (CC0) &amp; Bộ ảnh Botanical Studio</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
