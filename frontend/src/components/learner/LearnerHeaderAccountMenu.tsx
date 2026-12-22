import { useEffect, useRef, useState } from 'react'
import { SignOut } from '@phosphor-icons/react/dist/csr/SignOut'

interface LearnerHeaderAccountMenuProps {
  isFocusView: boolean
  onLogout: () => Promise<void>
  className?: string
}

/**
 * Direct Logout control for Top Header (Focus Mode & Mobile Overview):
 * - Zero redundant account dropdown duplicating Hub/Discovery links.
 * - Focus Mode opens a safe confirmation popover so unsaved work is not lost.
 */
export function LearnerHeaderAccountMenu({
  isFocusView,
  onLogout,
  className = '',
}: LearnerHeaderAccountMenuProps) {
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!confirmLogoutOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setConfirmLogoutOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmLogoutOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [confirmLogoutOpen])

  function handleLogoutClick() {
    if (isFocusView) {
      setConfirmLogoutOpen((prev) => !prev)
    } else {
      void onLogout()
    }
  }

  return (
    <div ref={wrapRef} className={`relative flex items-center shrink-0 ${className}`}>
      <button
        type="button"
        data-testid="logout-btn"
        aria-label="Đăng xuất"
        title="Đăng xuất"
        onClick={handleLogoutClick}
        className="h-9 px-2.5 sm:px-3 rounded-full border border-outline-variant bg-surface-bright text-on-surface-variant hover:border-error/40 hover:bg-error-container/50 hover:text-error transition-colors cursor-pointer inline-flex items-center gap-1.5 text-xs font-semibold"
      >
        <SignOut className="w-4 h-4 shrink-0" weight="regular" aria-hidden="true" />
        <span className="hidden sm:inline whitespace-nowrap">Đăng xuất</span>
      </button>

      {confirmLogoutOpen && isFocusView && (
        <div
          role="dialog"
          aria-label="Xác nhận đăng xuất"
          data-testid="logout-confirm-popover"
          className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-outline-variant bg-surface-bright shadow-xl p-4 space-y-2.5 z-50"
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
              className="px-3 py-1.5 rounded-full border border-outline-variant bg-surface-bright text-xs font-medium text-on-surface hover:bg-surface-container-low cursor-pointer"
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
              className="px-3 py-1.5 rounded-full bg-error text-on-error text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              Đăng xuất ngay
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
