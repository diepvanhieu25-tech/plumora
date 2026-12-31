import { useCallback } from 'react'
import {
  resolveNotificationTarget,
  useBackOfficeAlerts,
  type NotificationNavTarget,
} from '../../hooks/useBackOfficeAlerts'
import type { BackOfficeNotificationItem } from '../../api/backofficeNotificationsApi'
import { BackOfficeAlertCenter } from './BackOfficeAlertCenter'

interface BackOfficeRailBellProps {
  auditTrigger: number
  isActivePage: boolean
  onNavigateTarget: (target: NotificationNavTarget) => void
  onOpenAllNotifications: () => void
}

/**
 * Isolated Rail Bell owning its own alert polling state so periodic `scanning`
 * toggles never re-render the parent BackOfficeAppShell or active workspace page.
 */
export function BackOfficeRailBell({
  auditTrigger,
  isActivePage,
  onNavigateTarget,
  onOpenAllNotifications,
}: BackOfficeRailBellProps) {
  const alertState = useBackOfficeAlerts({ auditTrigger })

  const handleNavigateNotification = useCallback(
    (notification: BackOfficeNotificationItem) => {
      if (!notification.read_at) {
        void alertState.markRead(notification.id)
      }
      onNavigateTarget(resolveNotificationTarget(notification))
    },
    [alertState, onNavigateTarget],
  )

  return (
    <BackOfficeAlertCenter
      placement="rail"
      notifications={alertState.notifications}
      scanning={alertState.scanning}
      lastScannedAt={alertState.lastScannedAt}
      badgeCount={alertState.badgeCount}
      isActivePage={isActivePage}
      onNavigateNotification={handleNavigateNotification}
      onMarkNotificationRead={(id) => void alertState.markRead(id)}
      onOpenAllNotifications={onOpenAllNotifications}
    />
  )
}
