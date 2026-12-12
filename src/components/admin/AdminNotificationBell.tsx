import { useEffect, useId, useRef, useState } from 'react'
import type { Rental } from '../../types'
import { useNotifications } from '../../lib/notifications'
import { t } from '../../lib/language'
import { Icon } from '../Icon'
import { NotificationList } from '../NotificationList'

export function AdminNotificationBell({ rentals, onView, onViewAll }: {
  rentals: Rental[]
  onView: (id: string) => void
  onViewAll: () => void
}) {
  const { unread } = useNotifications(rentals, 'Admin')
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const headingId = useId()

  useEffect(() => {
    if (!open) return
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      setOpen(false)
      trigger.current?.focus()
    }
    document.addEventListener('pointerdown', dismissOutside)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [open])

  return <div className="admin-notification-control" ref={root}>
    <button ref={trigger} className="icon-button notification-bell" type="button"
      aria-label={t(open ? 'Close notifications' : 'Open notifications')} aria-expanded={open}
      aria-description={unread > 0 ? t("{count} unread notifications").replace("{count}", String(unread)) : undefined}
      aria-controls={panelId} onClick={() => setOpen(!open)}>
      <Icon name="bell" />
      {unread > 0 && <span className="unread-count" aria-hidden="true">{Math.min(unread, 99)}</span>}
    </button>
    <div className="admin-notification-panel" id={panelId} hidden={!open}>
      {open && <NotificationList rentals={rentals} role="Admin" headingId={headingId}
        onView={id => { setOpen(false); trigger.current?.focus(); onView(id) }}
        onViewAll={() => { setOpen(false); onViewAll(); document.getElementById('main-content')?.focus() }} />}
    </div>
  </div>
}
