import { useEffect } from 'react'
import { AdminDashboard } from './components/admin/AdminDashboard'
import { FarmerWorkspace } from './components/farmer/FarmerWorkspace'
import { LoginPage } from './components/auth/LoginPage'
import { refreshRecords, refreshSession, useServerState } from './lib/apiStore'
import { useLanguage } from './lib/language'
import './App.css'
import './Activity.css'
import './Responsive.css'
export default function App() {
  useLanguage()
  const state = useServerState()
  useEffect(() => {
    void refreshSession()
    const refresh = () => { if (!document.hidden) void refreshRecords() }
    const timer = window.setInterval(refresh, 3000)
    window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [])
  if (state.status === 'loading') return <main className="connection-screen" role="status">Connecting to AgriEquip PH…</main>
  if (state.status === 'error') return <main className="connection-screen"><h1>Unable to connect</h1><p role="alert">{state.warning}</p><button className="button primary" onClick={() => void refreshSession()}>Try again</button></main>
  if (!state.user) return <LoginPage />
  return <div key={state.user.id} aria-busy={state.pending > 0} className={state.pending ? 'is-saving' : ''}>
    {state.warning && <div className="connection-warning" role="status">{state.warning}<button onClick={() => void refreshRecords()}>Retry</button></div>}
    {state.pending > 0 && <div className="saving-indicator" role="status">Saving…</div>}
    {state.user.role === 'Admin' ? <AdminDashboard /> : <FarmerWorkspace />}
  </div>
}
