import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Compass, LogOut, Sparkles } from 'lucide-react'
import type { ActiveView, LearnerUser } from '../../types'

interface LearnerHeaderAccountMenuProps {
  user: LearnerUser
  isFocusView: boolean
  onNavigate: (view: ActiveView) => void
  onLogout: () => Promise<void>
}

export function LearnerHeaderAccountMenu({
  user,
  isFocusView,
  onNavigate,
  onLogout,
}: LearnerHeaderAccountMenuProps) {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false)
  const accountWrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!accountMenuOpen && !confirmLogoutOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (accountWrapRef.current && !accountWrapRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false)
        setConfirmLogoutOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAccountMenuOpen(false)
        setConfirmLogoutOpen(false)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [accountMenuOpen, confirmLogoutOpen])

  const displayName = user.display_name || user.username
  const displayInitial = displayName.trim().charAt(0).toUpperCase() || 'L'

  function handleRequestLogout() {
    setAccountMenuOpen(false)
    if (isFocusView) {
      setConfirmLogoutOpen(true)
    } else {
      void onLogout()
    }
  }

  return (
    <div
      ref={accountWrapRef}
      className="relative flex items-center pl-1.5 sm:pl-2 border-l border-outline-variant"
    >
      <button
        type="button"
        data-testid="learner-account-menu-btn"
        onClick={() => {
          setConfirmLogoutOpen(false)
          setAccountMenuOpen((o) => !o)
        }}
        aria-expanded={accountMenuOpen}
        aria-haspopup="menu"
        className="h-9 px-2.5 rounded-xl border border-outline-variant bg-surface-container-low hover:bg-surface-container transition-colors cursor-pointer flex items-center gap-2 max-w-[175px] sm:max-w-[230px]"
        title="Thông tin tài khoản học tập"
      >
        <span className="w-5 h-5 rounded-md bg-primary/15 text-primary text-[11px] font-bold flex items-center justify-center shrink-0">
          {displayInitial}
        </span>
        <span
          className="text-xs font-medium text-on-surface truncate"
          data-testid="active-username"
        >
          {displayName}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-outline shrink-0" aria-hidden="true" />
      </button>

      {accountMenuOpen && (
        <div
          role="menu"
          data-testid="learner-account-dropdown"
          className="absolute right-0 top-full mt-2 w-60 rounded-xl border border-outline-variant bg-surface-bright shadow-lg p-2 space-y-1 z-50"
        >
          <div className="px-2.5 py-2 border-b border-outline-variant">
            <p className="text-xs font-semibold text-on-surface truncate">{displayName}</p>
            <p className="text-[11px] font-mono text-outline truncate">@{user.username}</p>
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAccountMenuOpen(false)
              onNavigate('domains')
            }}
            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-on-surface hover:bg-surface-container-low flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>Trung tâm Học tập SE</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAccountMenuOpen(false)
              onNavigate('onboarding_discover')
            }}
            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-on-surface hover:bg-surface-container-low flex items-center gap-2 cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>Khảo sát mục tiêu &amp; định vị</span>
          </button>
          <div className="pt-1 mt-1 border-t border-outline-variant">
            <button
              type="button"
              role="menuitem"
              data-testid="logout-btn"
              onClick={handleRequestLogout}
              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-error hover:bg-error-container/40 flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      )}

      {confirmLogoutOpen && isFocusView && (
        <div
          role="dialog"
          aria-label="Xác nhận đăng xuất"
          data-testid="logout-confirm-popover"
          className="absolute right-0 top-full mt-2 w-64 rounded-xl border border-outline-variant bg-surface-bright shadow-lg p-3.5 space-y-2.5 z-50"
        >
          <p className="text-xs font-semibold text-on-surface">
            Bạn đang trong phiên học tập trung
          </p>
          <p className="text-[11px] text-on-surface-variant leading-relaxed">
            Xác nhận đăng xuất ngay? Các nội dung chưa bấm nộp sẽ không được lưu.
          </p>
          <div className="flex items-center justify-end gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setConfirmLogoutOpen(false)}
              className="px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-bright text-xs font-medium text-on-surface hover:bg-surface-container-low cursor-pointer"
            >
              Ở lại
            </button>
            <button
              type="button"
              data-testid="confirm-logout-btn"
              onClick={() => {
                setConfirmLogoutOpen(false)
                void onLogout()
              }}
              className="px-2.5 py-1.5 rounded-lg bg-error text-on-error text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              Đăng xuất ngay
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
