import { useState } from 'react'
import type { Role } from '../../types'
import { signOut } from '../../lib/sessionStore'
import { t } from '../../lib/language'
export function SignOutButton({ role }: { role: Role }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <div><button className="button secondary small" aria-label={t(`Sign out ${role}`)} disabled={busy} onClick={async () => { setBusy(true); setError(await signOut()); setBusy(false) }}>{t(busy ? 'Signing out…' : 'Sign out')}</button>{error && <p className="form-error" role="alert">{t(error)}</p>}</div>
}
