import { ArrowRight, Menu, Shield, Sprout, X } from 'lucide-react'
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
    label: 'Cách hoạt động AI',
    path: '/how-it-works',
    testId: 'pub-nav-how-it-works',
  },
  {
    id: 'curriculum',
    label: 'Lộ trình & Lĩnh vực',
    path: '/curriculum',
    testId: 'pub-nav-curriculum',
  },
  {
    id: 'about',
    label: 'Kiến trúc & Dự án',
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
    <div className="min-h-screen bg-background text-on-surface font-sans antialiased flex flex-col overflow-x-hidden w-full">
      {/* Opaque Hairline Topbar */}
      <header className="sticky top-0 z-40 w-full bg-background border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand */}
          <button
            type="button"
            onClick={() => handleNavClick('/')}
            className="flex items-center gap-2.5 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 cursor-pointer"
            data-testid="pub-brand-btn"
          >
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary to-secondary-fixed-dim text-white flex items-center justify-center shrink-0">
              <Sprout className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="text-base font-bold tracking-tight text-on-surface">
              Plumora
            </span>
          </button>

          {/* Desktop Navigation */}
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
                  className={`px-3.5 py-2 rounded-full text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    isActive
                      ? 'text-primary bg-primary-container'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </nav>

          {/* Desktop Actions */}
          <div className="hidden md:flex items-center gap-2.5">
            {user ? (
              <button
                type="button"
                data-testid="pub-nav-workspace-btn"
                onClick={() => handleNavClick(workspacePath)}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-xl pl-btn-tactile text-sm font-semibold cursor-pointer"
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
                  className="px-3.5 py-2 min-h-[40px] rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low text-sm font-medium transition-colors duration-150 cursor-pointer"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  data-testid="pub-nav-register-btn"
                  onClick={() => handleNavClick('/register')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl pl-btn-tactile text-sm font-semibold cursor-pointer"
                >
                  <span>Bắt đầu học</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            data-testid="pub-mobile-menu-toggle"
            aria-label={mobileMenuOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-outline-variant bg-surface-bright text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Mobile Drawer Panel */}
        {mobileMenuOpen && (
          <div
            data-testid="pub-mobile-menu"
            className="md:hidden border-t border-outline-variant bg-surface-bright px-4 py-4 space-y-2"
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
                    className={`w-full text-left px-3.5 py-2.5 min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-primary-container/60 text-on-primary-container'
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
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-primary text-on-primary text-sm font-semibold"
                >
                  <span>{workspaceLabel}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleNavClick('/login')}
                    className="w-full px-4 py-2.5 min-h-[44px] rounded-lg border border-outline-variant bg-surface-bright text-on-surface text-sm font-semibold"
                  >
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('/register')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-lg bg-primary text-on-primary text-sm font-semibold"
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

      {/* Main Content */}
      <main className="flex-1 w-full">{children}</main>

      {/* Forest Obsidian Editorial Footer */}
      <footer className="w-full bg-obsidian text-obsidian-ink border-t border-obsidian-border mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-obsidian-surface border border-obsidian-border text-obsidian-accent flex items-center justify-center">
                <Sprout className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-base font-bold text-obsidian-ink">Plumora</span>
            </div>
            <p className="text-sm text-obsidian-muted leading-relaxed max-w-md">
              Nền tảng gợi ý và quản lý lộ trình học tập thích ứng ứng dụng Học tăng cường đồ thị (GNN-PPO), đánh giá đào sâu 5 tầng và Code Sandbox cô lập.
            </p>
            <p className="text-xs font-mono text-obsidian-muted">
              Kiến trúc v6.2 · 4 Microservices + API Gateway
            </p>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs font-medium text-obsidian-muted">
              Khám phá hệ thống
            </h3>
            <ul className="space-y-2 text-sm text-obsidian-ink/85">
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNavClick(item.path)}
                    className="hover:text-obsidian-accent transition-colors text-left cursor-pointer"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-medium text-obsidian-muted">
              Cổng truy cập
            </h3>
            <ul className="space-y-2 text-sm text-obsidian-ink/85">
              <li>
                <button
                  type="button"
                  onClick={() => handleNavClick('/login')}
                  className="hover:text-obsidian-accent transition-colors text-left cursor-pointer"
                >
                  Đăng nhập Học viên
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleNavClick('/register')}
                  className="hover:text-obsidian-accent transition-colors text-left cursor-pointer"
                >
                  Đăng ký Tài khoản mới
                </button>
              </li>
              <li>
                <button
                  type="button"
                  data-testid="pub-footer-backoffice-btn"
                  onClick={() => handleNavClick('/backoffice/login')}
                  className="inline-flex items-center gap-1.5 hover:text-obsidian-accent transition-colors text-left cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cổng Quản trị &amp; Chuyên gia</span>
                </button>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-obsidian-border py-4 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-obsidian-muted">
            <span>Plumora — Đồ án Tốt nghiệp Kỹ thuật Phần mềm &amp; Trí tuệ Nhân tạo</span>
            <span>Ảnh bàn học: Jan Kahánek (CC0)</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
