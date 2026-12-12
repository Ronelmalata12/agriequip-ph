import { useState } from 'react'
import type { Role } from '../../types'
import { signOut } from '../../lib/sessionStore'
import { t } from '../../lib/language'
import { Icon } from '../Icon'
export function SignOutButton({ role, showIcon = false }: { role: Role; showIcon?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <div><button className="button secondary small" aria-label={t(`Sign out ${role}`)} disabled={busy} onClick={async () => { setBusy(true); setError(await signOut()); setBusy(false) }}>{showIcon && <Icon name="logout" size={16} />}{t(busy ? 'Signing out…' : 'Sign out')}</button>{error && <p className="form-error" role="alert">{t(error)}</p>}</div>
}
