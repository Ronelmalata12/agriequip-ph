import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { AdminAccountSettings, AdminNotificationPreferences } from '../../types'
import { mutate } from '../../lib/apiStore'
import { t } from '../../lib/language'
import { Icon } from '../Icon'
import type { IconName } from '../Icon'
import { LanguageSelect } from '../LanguageSelect'

type Notice = { text: string; error: boolean }

function SaveNotice({ notice }: { notice: Notice | null }) {
  return notice && <p className={notice.error ? 'form-error' : 'help-text'} role={notice.error ? 'alert' : 'status'}>{t(notice.text)}</p>
}

function SettingsPanel({ title, icon, children }: { title: string; icon: IconName; children: ReactNode }) {
  return <section className="panel admin-settings-panel" aria-label={t(title)}>
    <h2><Icon name={icon} size={20} />{t(title)}</h2>
    {children}
  </section>
}

function AccountSettings({ email, settings, busy }: { email: string; settings: AdminAccountSettings; busy: boolean }) {
  const [draft, setDraft] = useState<Pick<AdminAccountSettings, 'name' | 'contact'>>()
  const [notice, setNotice] = useState<Notice | null>(null)
  const data = draft ?? settings

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { error } = await mutate('/admin/profile', 'PUT', { name: data.name, contact: data.contact })
    if (!error) setDraft(undefined)
    setNotice({ text: error || 'Administrator profile saved.', error: Boolean(error) })
  }

  return <SettingsPanel title="Account Settings" icon="profile">
    <form onSubmit={save}><fieldset disabled={busy}>
      <label>{t('Full name')}<input required maxLength={100} autoComplete="name" value={data.name} onChange={event => setDraft({ name: event.target.value, contact: data.contact })} /></label>
      <label>{t('Contact number (optional)')}<input maxLength={20} type="tel" autoComplete="tel" value={data.contact} onChange={event => setDraft({ name: data.name, contact: event.target.value })} /></label>
      <label>{t('Sign-in email')}<input type="email" value={email} readOnly /></label>
      <button className="button primary" type="submit">{t('Save profile')}</button>
    </fieldset></form>
    <SaveNotice notice={notice} />
  </SettingsPanel>
}

function SecuritySettings({ busy }: { busy: boolean }) {
  const [notice, setNotice] = useState<Notice | null>(null)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form, (event.nativeEvent as SubmitEvent).submitter)
    const changePassword = data.get('action') === 'password'
    const password = data.get('newPassword')
    if (changePassword && (typeof password !== 'string' || password.length < 8)) {
      setNotice({ text: 'Choose a new password with 8–128 characters.', error: true })
      return
    }
    if (changePassword && password !== data.get('confirmPassword')) {
      setNotice({ text: 'The new passwords do not match.', error: true })
      return
    }
    const currentPassword = data.get('currentPassword')
    const { error } = changePassword
      ? await mutate('/admin/password', 'PUT', { currentPassword, newPassword: password })
      : await mutate('/admin/sessions', 'PUT', { currentPassword })
    if (!error) form.reset()
    setNotice({
      text: error || (changePassword ? 'Password changed. Other sessions were signed out.' : 'Other sessions were signed out.'),
      error: Boolean(error),
    })
  }

  return <SettingsPanel title="Security Settings" icon="lock">
    <p className="help-text">{t('Enter your current password to change it or sign out other devices. This session stays signed in.')}</p>
    <form onSubmit={save}><fieldset disabled={busy}>
      <label>{t('Current password')}<input name="currentPassword" required type="password" autoComplete="current-password" maxLength={128} /></label>
      <label>{t('New password')}<input name="newPassword" type="password" autoComplete="new-password" maxLength={128} /></label>
      <label>{t('Confirm new password')}<input name="confirmPassword" type="password" autoComplete="new-password" maxLength={128} /></label>
      <div className="admin-review-buttons">
        <button className="button primary" type="submit" name="action" value="password">{t('Change password')}</button>
        <button className="button secondary" type="submit" name="action" value="sessions">{t('Sign out other sessions')}</button>
      </div>
    </fieldset></form>
    <SaveNotice notice={notice} />
  </SettingsPanel>
}

const notificationOptions = [
  ['requests', 'New rental requests'],
  ['bookingChanges', 'Booking confirmations and cancellations'],
  ['returnReminders', 'Return reminders and overdue rentals'],
] as const

function NotificationPreferences({ preferences, busy }: { preferences: AdminNotificationPreferences; busy: boolean }) {
  const [draft, setDraft] = useState<AdminNotificationPreferences>()
  const [notice, setNotice] = useState<Notice | null>(null)
  const values = draft ?? preferences

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { error } = await mutate('/admin/notification-preferences', 'PUT', values)
    if (!error) setDraft(undefined)
    setNotice({ text: error || 'Notification preferences saved.', error: Boolean(error) })
  }

  return <SettingsPanel title="Notification Preferences" icon="bell">
    <p className="help-text">{t('Choose which unread updates count toward the bell badge. The bell still opens your full notification history.')}</p>
    <form onSubmit={save}><fieldset disabled={busy}>
      {notificationOptions.map(([key, label]) => <label className="check-label" key={key}>
        <input type="checkbox" checked={values[key]} onChange={event => setDraft({ ...values, [key]: event.target.checked })} />{t(label)}
      </label>)}
      <button className="button primary" type="submit">{t('Save preferences')}</button>
    </fieldset></form>
    <SaveNotice notice={notice} />
  </SettingsPanel>
}

export function AdminSettings({ email, settings, busy }: { email: string; settings: AdminAccountSettings; busy: boolean }) {
  return <>
    <div className="page-heading"><h1>{t('Settings')}</h1></div>
    <div className="admin-settings-grid">
      <AccountSettings email={email} settings={settings} busy={busy} />
      <SecuritySettings busy={busy} />
      <SettingsPanel title="Language Settings" icon="settings"><LanguageSelect /></SettingsPanel>
      <NotificationPreferences preferences={settings.notifications} busy={busy} />
    </div>
  </>
}
