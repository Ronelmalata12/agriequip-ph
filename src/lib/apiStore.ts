import { useSyncExternalStore } from 'react'
import type { AdminAccountSettings, Equipment, FarmerInformation, HandoverDetails, OwnerRecord, Rental, RentalStatus, Role } from '../types'
export interface Account { id: string; role: Role; identifier: string }
export type Reservation = Pick<Rental, 'id' | 'equipmentId' | 'startDate' | 'endDate' | 'status'>
interface ServerState { user: Account; demonstrationData?: boolean; revision: number; equipment: Equipment[]; owners: OwnerRecord[]; rentals: Rental[]; reservations: Reservation[]; profile: FarmerInformation | null; adminSettings: AdminAccountSettings | null; readNotificationIds: string[] }
interface Snapshot extends Omit<ServerState, 'user'> { user: Account | null; status: 'loading' | 'ready' | 'error'; warning: string; pending: number }
const empty = { demonstrationData: false, revision: -1, equipment: [], owners: [], rentals: [], reservations: [], profile: null, adminSettings: null, readNotificationIds: [] }
let snapshot: Snapshot = { ...empty, user: null, status: 'loading', warning: '', pending: 0 }
let generation = 0
let refreshInFlight = false
const listeners = new Set<() => void>()
const emit = (next: Snapshot) => { snapshot = next; listeners.forEach(listener => listener()) }
export const getServerState = () => snapshot
export const useServerState = () => useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener) } }, getServerState)
// The tab key selects an HttpOnly cookie. It cannot authenticate without that cookie.
const tabStorageKey = 'agriequip.sessionTab'
function browserTabKey() {
  try {
    const saved = sessionStorage.getItem(tabStorageKey)
    if (saved && /^[a-f0-9]{32}$/.test(saved)) return saved
    const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
    sessionStorage.setItem(tabStorageKey, key)
    return key
  } catch {
    return ''
  }
}
const tabKey = browserTabKey()
class RequestError extends Error { status: number; constructor(message: string, status: number) { super(message); this.status = status } }
async function send(path: string, method = 'GET', data?: unknown) {
  let response: Response
  try { response = await fetch(`/api${path}`, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-AgriEquip-Client': 'web', ...(tabKey && { 'X-AgriEquip-Tab': tabKey }) }, body: data === undefined ? undefined : JSON.stringify(data), signal: AbortSignal.timeout(15000) }) }
  catch { throw new RequestError('Cannot reach the server. Check your connection and try again.', 0) }
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new RequestError(result.error || 'The request could not be completed.', response.status)
  return result as { user?: Account | null; state?: ServerState; rental?: Rental; handover?: HandoverDetails }
}
function apply(state: ServerState) {
  if (snapshot.user?.id === state.user.id && state.revision < snapshot.revision) return
  emit({ ...snapshot, ...state, status: 'ready', warning: '' })
}
export async function refreshSession() {
  const current = ++generation
  emit({ ...snapshot, status: 'loading', warning: '' })
  try {
    const { user } = await send('/session')
    if (current !== generation) return
    if (!user) { emit({ ...empty, user: null, status: 'ready', warning: '', pending: 0 }); return }
    const result = await send('/state')
    if (current === generation && result.state) apply(result.state)
  } catch (error) { if (current === generation) emit({ ...empty, user: null, status: 'error', warning: (error as Error).message, pending: 0 }) }
}
export async function authenticate(mode: 'login' | 'register', data: unknown) {
  const current = ++generation
  try {
    const { state } = await send(`/auth/${mode}`, 'POST', data)
    if (state && current === generation) { snapshot = { ...snapshot, ...empty }; apply(state) }
    return ''
  } catch (error) { return (error as Error).message }
}
export async function logout() {
  try { await send('/auth/logout', 'POST', {}); generation++; emit({ ...empty, user: null, status: 'ready', warning: '', pending: 0 }); return '' }
  catch (error) { return (error as Error).message }
}
export async function mutate(path: string, method: 'POST' | 'PUT' | 'PATCH', data: unknown): Promise<{ error: string; rental?: Rental }> {
  if (snapshot.pending) return { error: 'Please wait for the current save to finish.' }
  const current = generation
  emit({ ...snapshot, pending: snapshot.pending + 1 })
  try { const result = await send(path, method, data); if (current === generation && result.state) apply(result.state); return { error: '', rental: result.rental } }
  catch (error) {
    if (error instanceof RequestError && error.status === 401 && current === generation) { generation++; emit({ ...empty, user: null, status: 'ready', warning: '', pending: 0 }) }
    return { error: (error as Error).message }
  } finally { if (current === generation) emit({ ...snapshot, pending: Math.max(0, snapshot.pending - 1) }) }
}
export async function acknowledgeRentalUpdates(ids: string[]) {
  const current = generation
  // Reading details should not block booking actions or show the global saving indicator.
  try {
    const { state } = await send("/notifications/read", "POST", { ids })
    if (current === generation && state) apply(state)
    return Boolean(state)
  } catch (error) {
    // Session polling handles a sign-out or expired session.
    return current !== generation || (error instanceof RequestError && error.status === 401)
  }
}
export function changeRentalStatus(id: string, status: RentalStatus, details: unknown = {}) { return mutate(`/rentals/${encodeURIComponent(id)}/status`, 'PATCH', { ...(details as object), status }) }
export async function refreshRecords() {
  if (!snapshot.user || refreshInFlight || snapshot.pending) return
  refreshInFlight = true
  const current = generation
  try { const { state } = await send('/state'); if (state && current === generation) apply(state) }
  catch (error) {
    if (current === generation) {
      if (error instanceof RequestError && error.status === 401) { generation++; emit({ ...empty, user: null, status: 'ready', warning: '', pending: 0 }) }
      else emit({ ...snapshot, warning: 'Updates paused. Reconnecting to the server…' })
    }
  } finally { refreshInFlight = false }
}

export async function getHandoverDetails(id: string): Promise<{ details?: HandoverDetails; error: string }> {
  try {
    const { handover } = await send('/rentals/' + encodeURIComponent(id))
    return handover ? { details: handover, error: '' } : { error: 'This rental is no longer ready for a handover check.' }
  } catch (error) {
    return { error: (error as Error).message }
  }
}
