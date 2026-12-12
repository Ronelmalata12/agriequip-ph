import { useState } from 'react'
import type { Rental, Role } from '../types'
import { useNotifications } from '../lib/notifications'
import type { RentalNotification } from '../lib/notifications'
import { equipmentForRental } from '../lib/equipmentStore'
import { dateLabel } from '../lib/rentals'
import { t, timestampLabel } from '../lib/language'
import { Icon } from './Icon'
import { RentalReference } from './RentalReference'

function notificationIcon(notification: RentalNotification) {
  if (notification.due) return 'clock'
  if (notification.status === 'Confirmed') return 'check'
  if (notification.status === 'Cancelled') return 'close'
  return 'rentals'
}

type NotificationListProps = {
  rentals: Rental[]
  role: Role
  onView: (id: string) => void
  headingId?: string
  onViewAll?: () => void
}

export function NotificationList({ rentals, role, onView, headingId, onViewAll }: NotificationListProps) {
  const { notifications, markRead, warning } = useNotifications(rentals, role)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [error, setError] = useState('')
  const unread = notifications.filter(item => !item.read)
  const visible = unreadOnly ? unread : notifications
  const compact = Boolean(onViewAll)
  const Heading = compact ? 'h2' : 'h1'
  const ItemHeading = compact ? 'h3' : 'h2'

  async function markAll() {
    setError(await markRead(unread.map(item => item.id)))
  }

  return <section className={compact ? 'notification-center notification-compact' : 'notification-center'} aria-labelledby={headingId}>
    <div className="section-heading">
      <Heading id={headingId}>{t('Notifications')}</Heading>
      <button className="text-button" disabled={!unread.length} onClick={markAll}>{t('Mark all as read')}</button>
    </div>
    {compact ? <div className="notification-filters" role="group" aria-label={t('Filter notifications')}>
      <button type="button" aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>{t('All')}</button>
      <button type="button" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>{t('Unread')}</button>
    </div> : <>
      <p className="help-text">{t('In-app updates only. Email, SMS, and push delivery are not connected.')}</p>
      <label className="notification-filter">
        <input type="checkbox" checked={unreadOnly} onChange={event => setUnreadOnly(event.target.checked)} />{t('Unread')}
      </label>
    </>}
    {(error || warning) && <p className="form-error" role="alert">{t(error || warning)}</p>}
    <div className="notification-list" tabIndex={compact && visible.length ? 0 : undefined} aria-label={compact ? t('Notification updates') : undefined} role={compact ? 'region' : undefined}>
      {visible.map(notification => {
        const rental = rentals.find(item => item.id === notification.rentalId)!
        return <article key={notification.id} className={notification.read ? 'notification-card' : 'notification-card is-unread'}>
          {compact && <span className="notification-item-icon"><Icon name={notificationIcon(notification)} size={16} /></span>}
          {(!compact || !notification.read) && <span className="notification-state">{t(notification.read ? 'Read' : 'Unread')}</span>}
          <ItemHeading>{t(notification.title)}</ItemHeading>
          <p>{equipmentForRental(rental).name}{!compact && <> · <RentalReference id={rental.id} /></>}</p>
          <time dateTime={notification.due ? rental.endDate : notification.at}>
            {notification.due ? dateLabel(rental.endDate) : notification.at ? timestampLabel(notification.at) : t('Not recorded')}
          </time>
          {notification.reason && <p>{notification.reason}</p>}
          {notification.due && <p>{t(notification.due)}</p>}
          <div>
            <button className="text-button" onClick={async () => { setError(await markRead([notification.id])); onView(rental.id) }}>{t('View rental')}</button>
            {!notification.read && <button className="text-button" onClick={async () => setError(await markRead([notification.id]))}>{t('Mark as read')}</button>}
          </div>
        </article>
      })}
      {!visible.length && compact && <p className="notification-empty" role="status">{t(unreadOnly ? 'No unread notifications' : 'No notifications yet')}</p>}
    </div>
    {!visible.length && !compact && <div className="empty-state"><h2>{t('No notifications yet')}</h2></div>}
    {onViewAll && <div className="notification-panel-footer">
      <button className="text-button" onClick={onViewAll}>{t('View all notifications')}<Icon name="arrow" size={16} /></button>
    </div>}
  </section>
}
