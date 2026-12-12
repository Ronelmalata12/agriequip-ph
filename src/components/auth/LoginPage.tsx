import { useState } from 'react'
import type { FormEvent } from 'react'
import { authenticate } from '../../lib/apiStore'
import { Icon } from '../Icon'
import { LanguageSelect } from '../LanguageSelect'
import { t } from '../../lib/language'
import '../../Login.css'
export function LoginPage({ startRegistration = false }: { startRegistration?: boolean }) {
  const [register, setRegister] = useState(startRegistration)
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [profile, setProfile] = useState({ name: '', contact: '', barangay: '', farmLocation: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    setError(await authenticate(register ? 'register' : 'login', register ? { ...profile, password } : { identifier, password }))
    setBusy(false)
  }
  return <main className="auth-page">
    <div className="auth-card">
    <section className="auth-story"><a className="auth-brand" href="/"><span className="auth-brand-mark"><Icon name="leaf" size={26} /></span>AgriEquip PH</a><div><p className="eyebrow auth-location"><Icon name="pin" size={14} />NASUGBU, BATANGAS</p><h1>Rent equipment.<br />Grow together.</h1><p>{t('Connect with nearby equipment owners and cooperatives. Keep your farming plans moving, wherever you are.')}</p></div><p className="auth-community">{t('One community. Tools for every season.')}</p></section>
    <section className="auth-panel"><div className="auth-language"><LanguageSelect /></div><form onSubmit={submit} className="auth-form">
      <span className="small-icon"><Icon name="leaf" /></span><h2>{t(register ? 'Create your farmer account' : 'Welcome to AgriEquip PH')}</h2><p>{t(register ? 'Use your mobile number to manage equipment rentals.' : 'Sign in to access your farmer or administrator workspace.')}</p>
      <fieldset disabled={busy}>
        {register ? <>{(['name', 'contact', 'barangay', 'farmLocation'] as const).map(key => <label key={key}>{t({ name: 'Full name', contact: 'Mobile number', barangay: 'Barangay', farmLocation: 'Farm location' }[key])}<input name={key} type={key === 'contact' ? 'tel' : 'text'} autoComplete={key === 'name' ? 'name' : key === 'contact' ? 'tel' : 'off'} required maxLength={key === 'farmLocation' ? 250 : 100} value={profile[key]} onChange={event => setProfile({ ...profile, [key]: event.target.value })} /></label>)}</> : <label>{t('Email or mobile number')}<input name="identifier" autoComplete="username" required maxLength={150} value={identifier} onChange={event => setIdentifier(event.target.value)} /></label>}
        <div className="auth-password-field"><label htmlFor="auth-password">{t('Password')}</label><div className="auth-password-input"><input id="auth-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 8 : undefined} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} /><button className="auth-password-toggle" type="button" aria-label={t(showPassword ? 'Hide password' : 'Show password')} aria-pressed={showPassword} aria-controls="auth-password" onClick={() => setShowPassword(!showPassword)}><Icon name={showPassword ? 'eye-off' : 'eye'} size={20} /></button></div></div>
        {register && <p className="help-text">{t('Use at least 8 characters. Your mobile number will be your sign-in identifier.')}</p>}
        {error && <p className="form-error" role="alert">{t(error)}</p>}
        <button className="button primary full-width" type="submit">{t(busy ? 'Please wait…' : register ? 'Create account' : 'Sign in')}<Icon name="arrow" size={18} /></button>
      </fieldset>
      <button className="text-button auth-toggle" type="button" disabled={busy} onClick={() => { setRegister(!register); setError(''); setPassword(''); setShowPassword(false) }}>{t(register ? 'Already registered? Sign in' : 'New farmer? Create an account')}</button>
    </form></section>
    </div>
  </main>
}
