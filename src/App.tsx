import { useEffect } from 'react'
import { AdminDashboard } from './components/admin/AdminDashboard'
import { FarmerWorkspace } from './components/farmer/FarmerWorkspace'
import { LoginPage } from './components/auth/LoginPage'
import { LandingPage } from './components/landing/LandingPage'
import { refreshRecords, refreshSession, useServerState } from './lib/apiStore'
import { t, useLanguage } from './lib/language'
import './App.css'
import './Activity.css'
import './Responsive.css'
function workspacePath(path: string, workspace: string) {
  return path === workspace || path.startsWith(workspace + '/')
}

export default function App() {
  useLanguage()
  const state = useServerState()
  const { pathname, search } = window.location
  const params = new URLSearchParams(search)
  const signingIn = pathname === '/login' || pathname === '/login/'
  const protectedPath = workspacePath(pathname, '/admin') || workspacePath(pathname, '/farmer')
  const catalogRequested = pathname === '/farmer/equipment' || (signingIn && params.get('next') === 'equipment')
  const catalogItem = catalogRequested ? params.get('item') ?? '' : ''
  useEffect(() => {
    void refreshSession()
    const refresh = () => { if (!document.hidden) void refreshRecords() }
    const timer = window.setInterval(refresh, 3000)
    window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [])
  const role = state.user?.role
  useEffect(() => {
    if (state.status !== 'ready') return
    if (!role) {
      if (protectedPath) {
        window.history.replaceState(null, '', '/')
        window.scrollTo({ top: 0, behavior: 'instant' })
      }
      return
    }
    const workspace = role === 'Admin' ? '/admin' : '/farmer'
    if (workspacePath(pathname, workspace)) return
    const catalog = role === 'Farmer' && catalogRequested
    const target = catalog ? '/farmer/equipment' + (catalogItem ? '?' + new URLSearchParams({ item: catalogItem }) : '') : workspace
    window.history.replaceState(null, '', target)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [catalogItem, catalogRequested, pathname, protectedPath, role, state.status])

  if (!state.user) {
    if (!signingIn && (!protectedPath || state.status === 'ready')) return <LandingPage />
    if (state.status === 'loading') return <main className="connection-screen" role="status"><span className="connection-spinner" aria-hidden="true" />{t("Connecting to AgriEquip PH…")}</main>
    if (state.status === 'error') return <main className="connection-screen"><h1>{t("Unable to connect")}</h1><p role="alert">{t(state.warning)}</p><button className="button primary" onClick={() => void refreshSession()}>{t("Try again")}</button><a href="/">{t("Back to home")}</a></main>
    return <LoginPage startRegistration={params.get('mode') === 'register'} />
  }
  return <div key={state.user.id} aria-busy={state.pending > 0} className={state.pending ? 'is-saving' : ''}>
    {state.demonstrationData && <div className="demonstration-banner">{t("Demonstration data · Fictional accounts, listings, and transactions")}</div>}
    {state.warning && <div className="connection-warning" role="status">{state.warning}<button onClick={() => void refreshRecords()}>Retry</button></div>}
    {state.pending > 0 && <div className="saving-indicator" role="status">Saving…</div>}
    {state.user.role === 'Admin' ? <AdminDashboard /> : <FarmerWorkspace startInCatalog={catalogRequested} initialEquipmentId={catalogItem} />}
  </div>
}
