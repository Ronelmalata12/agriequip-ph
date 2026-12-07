import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApplication } from '../server/app.mjs'
import { today } from '../server/validation.mjs'

const adminPassword = 'Private-Test-Password-123!'
const day = offset => new Date(Date.parse(`${today()}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10)
function client(base) {
  let cookie = ''
  return async (path, method = 'GET', data, extraHeaders = {}) => {
    const response = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', 'X-AgriEquip-Client': 'web', Cookie: cookie, ...extraHeaders }, body: data === undefined ? undefined : JSON.stringify(data) })
    if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0]
    const result = await response.json()
    return { status: response.status, body: result, cookie, headers: response.headers }
  }
}
const farmer = (suffix, name = 'Test Farmer') => ({ name, contact: `091234567${suffix}`, barangay: 'Wawa', farmLocation: 'Nasugbu test farm', password: 'Farmer-Test-Password!' })
async function start(databasePath) {
  const app = createApplication({ databasePath, adminPassword })
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve))
  return { ...app, base: `http://127.0.0.1:${app.server.address().port}` }
}

test('Shared backend: authorization, complete rental workflow, atomic availability, images and persistence', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'agriequip-test-'))
  const databasePath = join(directory, 'test.sqlite')
  let app = await start(databasePath)
  t.after(async () => { await app.close(); await rm(directory, { recursive: true, force: true }) })
  const guest = client(app.base), admin = client(app.base), alice = client(app.base), bob = client(app.base)
  assert.equal((await guest('/state')).status, 401)
  assert.equal((await guest('/auth/login', 'POST', { identifier: 'admin@agriequip.ph', password: 'wrong' })).status, 401)
  const login = await admin('/auth/login', 'POST', { identifier: 'admin@agriequip.ph', password: adminPassword })
  assert.equal(login.status, 200)
  assert.match(login.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/)
  assert.equal(login.body.state.user.role, 'Admin')
  assert.equal(login.body.state.equipment.length, 17)
  const register = await alice('/auth/register', 'POST', { ...farmer('89', 'Alice'), role: 'Admin' })
  assert.equal(register.body.state.user.role, 'Farmer', 'Registration must never grant a requested admin role')
  assert.equal((await bob('/auth/register', 'POST', farmer('90', 'Bob'))).status, 200)
  assert.equal((await guest('/auth/register', 'POST', farmer('89'))).status, 409)
  assert.equal((await alice('/equipment/hand-tractor', 'PUT', {})).status, 403)
  assert.equal((await admin('/rentals', 'POST', {})).status, 403)
  assert.equal((await alice('/profile', 'PUT', { ...farmer('89'), contact: 'bad' })).status, 422)
  const request = { equipmentId: 'hand-tractor', startDate: day(1), endDate: day(2), pickup: 'Self pickup', total: 1, dailyRate: 1, status: 'Completed', farmer: { name: 'Forged' } }
  for (const invalid of [{ startDate: day(-1) }, { endDate: day(0) }, { startDate: '2026-02-30' }, { endDate: day(400) }, { pickup: 'Owner delivery' }, { pickup: 'invalid' }]) assert.equal((await alice('/rentals', 'POST', { ...request, ...invalid })).status, 422)
  const created = await alice('/rentals', 'POST', request)
  assert.equal(created.status, 200)
  const id = created.body.rental.id
  assert.equal(created.body.rental.total, 2400, 'Two inclusive days use the server rate')
  assert.equal(created.body.rental.farmer.name, 'Alice')
  assert.equal(created.body.rental.status, 'Pending')
  assert.equal((await alice('/rentals', 'POST', request)).status, 409)
  assert.equal((await bob(`/rentals/${id}`)).status, 404)
  assert.equal((await bob('/state')).body.state.rentals.length, 0)
  const competing = await bob('/rentals', 'POST', request)
  assert.equal(competing.status, 200, 'Pending requests may compete until one is approved')
  assert.equal((await alice(`/rentals/${id}/status`, 'PATCH', { status: 'Approved' })).status, 403)
  const approvals = await Promise.all([admin(`/rentals/${id}/status`, 'PATCH', { status: 'Approved' }), admin(`/rentals/${competing.body.rental.id}/status`, 'PATCH', { status: 'Approved' })])
  assert.deepEqual(approvals.map(result => result.status).sort(), [200, 409], 'Only one overlapping approval can succeed')
  const approved = approvals.find(result => result.status === 200).body.rental
  const winningClient = approved.id === id ? alice : bob
  const losingClient = approved.id === id ? bob : alice
  const reservations = (await losingClient('/state')).body.state.reservations
  assert.equal(reservations.length, 1)
  assert.equal('farmer' in reservations[0], false, 'Availability data must not disclose another farmer')
  assert.equal((await admin(`/rentals/${approved.id}/status`, 'PATCH', { status: 'Active' })).status, 409)
  assert.equal((await winningClient(`/rentals/${approved.id}/status`, 'PATCH', { status: 'Confirmed' })).status, 200)
  assert.equal((await admin(`/rentals/${approved.id}/status`, 'PATCH', { status: 'Active', check: {} })).status, 422)
  const check = { receivedBy: 'Test Farmer', condition: 'Good', accessories: 'Plow and tools', accessoriesStatus: 'All accounted for', inspectionConfirmed: true, safetyBriefing: true, notes: '' }
  assert.equal((await admin(`/rentals/${approved.id}/status`, 'PATCH', { status: 'Active', check })).status, 200)
  assert.equal((await admin(`/rentals/${approved.id}/status`, 'PATCH', { status: 'Completed', check: { ...check, condition: 'Damaged' } })).status, 422)
  const completed = await admin(`/rentals/${approved.id}/status`, 'PATCH', { status: 'Completed', check: { ...check, notes: 'Returned after inspection.' } })
  assert.deepEqual(completed.body.rental.history.map(event => event.status), ['Pending', 'Approved', 'Confirmed', 'Active', 'Completed'])
  const cancelled = await alice('/rentals', 'POST', { ...request, startDate: day(5), endDate: day(5) })
  assert.equal((await alice(`/rentals/${cancelled.body.rental.id}/status`, 'PATCH', { status: 'Cancelled' })).status, 422)
  assert.equal((await alice(`/rentals/${cancelled.body.rental.id}/status`, 'PATCH', { status: 'Cancelled', reason: 'Schedule changed.' })).status, 200)
  const rejected = await bob('/rentals', 'POST', { ...request, startDate: day(8), endDate: day(8) })
  assert.equal((await admin(`/rentals/${rejected.body.rental.id}/status`, 'PATCH', { status: 'Rejected' })).status, 422)
  assert.equal((await admin(`/rentals/${rejected.body.rental.id}/status`, 'PATCH', { status: 'Rejected', reason: 'Scheduled maintenance.' })).status, 200)
  const owner = login.body.state.owners[0]
  const ownerResult = await admin(`/owners/${owner.id}`, 'PUT', { ...owner, name: 'Updated Cooperative', contactPerson: 'Owner Contact', phone: '09999999999' })
  assert.equal(ownerResult.status, 200)
  assert.equal(ownerResult.body.state.equipment.find(item => item.id === 'hand-tractor').owner, 'Updated Cooperative')
  let item = ownerResult.body.state.equipment.find(item => item.id === 'hand-tractor')
  assert.equal((await admin(`/equipment/${item.id}`, 'PUT', { ...item, photo: 'data:image/png;base64,aGVsbG8=' })).status, 422)
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j4l8AAAAASUVORK5CYII='
  const edited = await admin(`/equipment/${item.id}`, 'PUT', { ...item, rate: 1500, photo: png })
  assert.equal(edited.status, 200)
  item = edited.body.state.equipment.find(record => record.id === 'hand-tractor')
  assert.match(item.photo, /^\/api\/images\//)
  assert.equal((await fetch(`${app.base}${item.photo}`)).status, 401)
  assert.equal((await alice(`/rentals/${id}`)).body.rental.dailyRate, 1200, 'Listing edits preserve historical prices')
  assert.equal((await alice('/notifications/read', 'POST', { ids: ['Farmer:test'] })).status, 200)
  assert.deepEqual((await bob('/state')).body.state.readNotificationIds, [])
  assert.equal((await alice('/profile', 'PUT', farmer('89'), { Origin: 'https://unrelated.example' })).status, 403)
  assert.equal((await alice('/profile', 'PUT', farmer('89'), { 'X-AgriEquip-Client': '' })).status, 415)
  assert.equal((await admin(`/equipment/${item.id}`, 'PUT', { ...item, photo: {} })).status, 422)
  assert.equal((await alice('/unknown')).status, 404)
  const oldCookie = (await alice('/state')).cookie
  assert.equal((await alice('/auth/logout', 'POST', {})).status, 200)
  assert.equal((await alice('/state', 'GET', undefined, { Cookie: oldCookie })).status, 401, 'Logout revokes the server session')
  assert.equal((await guest('/auth/login', 'POST', { identifier: '+639123456789', password: farmer('89').password })).status, 200)
  assert.ok(app.db.prepare('SELECT password_hash FROM users').all().every(row => !row.password_hash.includes('Password')))
  await app.close()
  app = await start(databasePath)
  const reconnect = client(app.base)
  const persisted = await reconnect('/auth/login', 'POST', { identifier: 'admin@agriequip.ph', password: adminPassword })
  assert.equal(persisted.body.state.rentals.length, 4)
  assert.equal(persisted.body.state.equipment.find(item => item.id === 'hand-tractor').rate, 1500)
})

test('Built website and API are served together; API errors never fall back to HTML', async t => {
  const app = createApplication({ databasePath: ':memory:', adminPassword, staticDir: fileURLToPath(new URL('../dist', import.meta.url)) })
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve))
  t.after(() => app.close())
  const base = `http://127.0.0.1:${app.server.address().port}`
  const index = await fetch(base)
  assert.match(index.headers.get('content-type'), /text\/html/)
  assert.match(await index.text(), /AgriEquip PH/)
  assert.equal((await fetch(`${base}/farmer/rentals`)).status, 200)
  assert.equal((await fetch(`${base}/missing.js`)).status, 404)
  assert.match((await fetch(`${base}/api/not-real`)).headers.get('content-type'), /application\/json/)
  assert.equal((await fetch(`${base}/api/health`)).status, 200)
  const asset = await fetch(`${base}/images/equipment-v2/hand-tractor.jpg`)
  assert.equal(asset.status, 200)
  assert.match(asset.headers.get('content-type'), /image\/jpeg/)
})
