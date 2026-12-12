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
  for (const invalid of [{ startDate: day(-1) }, { endDate: day(0) }, { startDate: '2026-02-30' }, { endDate: day(400) }, { pickup: 'Owner delivery', delivery: { address: '' } }, { pickup: 'Owner delivery', delivery: { preferredTime: 'Midnight' } }, { pickup: 'invalid' }]) assert.equal((await alice('/rentals', 'POST', { ...request, ...invalid })).status, 422)
  const created = await alice('/rentals', 'POST', request)
  assert.equal(created.status, 200)
  const id = created.body.rental.id
  assert.equal(created.body.rental.total, 2400, 'Two inclusive days use the server rate')
  assert.equal(created.body.rental.farmer.name, 'Alice')
  assert.equal(created.body.rental.farmerAccountId, register.body.state.user.id)
  assert.equal((await admin(`/rentals/${id}`)).body.rental.farmerAccountId, register.body.state.user.id)
  assert.equal((await alice('/rentals', 'POST', { ...request, startDate: day(2), endDate: day(3) })).status, 409, 'A farmer cannot make overlapping pending requests for one unit')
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
  assert.equal('farmerAccountId' in reservations[0], false)
  assert.equal((await admin(`/rentals/${approved.id}/status`, 'PATCH', { status: 'Active' })).status, 409)
  assert.equal((await winningClient(`/rentals/${approved.id}/status`, 'PATCH', { status: 'Confirmed' })).status, 200)
  assert.equal((await admin(`/rentals/${approved.id}/status`, 'PATCH', { status: 'Active', check: {} })).status, 422)
  const check = { receivedBy: 'Test Farmer', condition: 'Good', accessories: 'Plow and tools', accessoriesStatus: 'All accounted for', inspectionConfirmed: true, safetyBriefing: true, notes: '' }
  const pickupResult = await admin('/rentals/' + approved.id + '/status', 'PATCH', { status: 'Active', check })
  assert.equal(pickupResult.status, 200)
  assert.equal(pickupResult.body.rental.pickupCheck.releasedBy, 'Admin', 'An unnamed admin does not expose their sign-in email')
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

test('Booking fills only missing profile data and defaults delivery to the saved farm', async (t) => {
  const app = await start(':memory:')
  t.after(() => app.close())
  const renter = client(app.base)
  const register = await renter('/auth/register', 'POST', farmer('89', 'Alice'))
  const id = register.body.state.user.id
  app.db.prepare('UPDATE users SET profile=? WHERE id=?').run(JSON.stringify({ name: 'Alice', barangay: 'Wawa' }), id)
  const request = { equipmentId: 'hand-tractor', startDate: day(2), endDate: day(3), pickup: 'Owner delivery' }
  assert.equal((await renter('/rentals', 'POST', request)).status, 422, 'An incomplete profile still needs a farm location')
  const completion = { name: 'Ignore this', barangay: 'Ignore this', farmLocation: 'Saved at booking', contact: 'Ignore this' }
  const created = await renter('/rentals', 'POST', { ...request, profileCompletion: completion, farmerAccountId: 'Ignore this' })
  assert.equal(created.status, 200)
  assert.equal(created.body.rental.farmerAccountId, id)
  assert.deepEqual(created.body.rental.farmer, { name: 'Alice', contact: '09123456789', barangay: 'Wawa', farmLocation: 'Saved at booking' })
  assert.deepEqual(created.body.rental.delivery, { address: 'Saved at booking', landmark: '', preferredTime: 'Flexible' })
  assert.equal(created.body.rental.total, 2650)
  assert.equal((await renter('/state')).body.state.profile.farmLocation, 'Saved at booking')
  const otherAddress = await renter('/rentals', 'POST', { ...request, startDate: day(5), endDate: day(5), delivery: { address: 'Alternate farm', preferredTime: 'Morning (8 AM–12 PM)' } })
  assert.equal(otherAddress.status, 200)
  assert.notEqual(otherAddress.body.rental.id, created.body.rental.id)
  assert.equal(otherAddress.body.rental.delivery.address, 'Alternate farm')
  assert.equal(otherAddress.body.rental.farmer.farmLocation, 'Saved at booking')
  const changed = await renter('/profile', 'PUT', { ...farmer('89', 'Alice'), farmLocation: 'New location' })
  assert.equal(changed.status, 200)
  const historical = await renter(`/rentals/${created.body.rental.id}`)
  assert.equal(historical.body.rental.farmer.farmLocation, 'Saved at booking')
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

test('Admin settings are private, persisted, and revoke other sessions only after password verification', async t => {
  const app = await start(':memory:')
  t.after(() => app.close())
  const admin = client(app.base)
  const otherSession = client(app.base)
  const farmerSession = client(app.base)
  const guest = client(app.base)
  const login = { identifier: 'admin@agriequip.ph', password: adminPassword }
  const newPassword = 'New-Private-Test-Password-456!'
  assert.equal((await admin('/auth/login', 'POST', login)).status, 200)
  assert.equal((await otherSession('/auth/login', 'POST', login)).status, 200)
  assert.equal((await farmerSession('/auth/register', 'POST', farmer('81'))).body.state.adminSettings, null)

  const preferences = { requests: false, bookingChanges: true, returnReminders: false }
  const name = { name: 'Nasugbu Admin', contact: '09123456780' }
  for (const [endpoint, payload] of [
    ['profile', name],
    ['notification-preferences', preferences],
    ['sessions', { currentPassword: adminPassword }],
    ['password', { currentPassword: adminPassword, newPassword }],
  ]) {
    assert.equal((await guest('/admin/' + endpoint, 'PUT', payload)).status, 401)
    assert.equal((await farmerSession('/admin/' + endpoint, 'PUT', payload)).status, 403)
  }
  assert.equal((await admin('/admin/notification-preferences', 'PUT', { requests: false })).status, 422)
  assert.equal((await admin('/admin/profile', 'PUT', { ...name, contact: 'invalid' })).status, 422)
  assert.equal((await admin('/admin/notification-preferences', 'PUT', preferences)).status, 200)
  const saved = await admin('/admin/profile', 'PUT', { ...name, identifier: 'forged@example.invalid' })
  assert.deepEqual(saved.body.state.adminSettings, { ...name, notifications: preferences })
  assert.equal(saved.body.state.user.identifier, login.identifier)
  assert.deepEqual((await otherSession('/state')).body.state.adminSettings, saved.body.state.adminSettings)

  assert.equal((await admin('/admin/sessions', 'PUT', { currentPassword: 'wrong' })).status, 422)
  assert.equal((await admin('/admin/password', 'PUT', { currentPassword: 'wrong', newPassword })).status, 422)
  assert.equal((await admin('/admin/password', 'PUT', { currentPassword: adminPassword, newPassword: 'short' })).status, 422)
  assert.equal((await otherSession('/state')).status, 200)
  assert.equal((await admin('/admin/sessions', 'PUT', { currentPassword: adminPassword })).status, 200)
  assert.equal((await otherSession('/state')).status, 401)
  assert.equal((await admin('/state')).status, 200)

  assert.equal((await otherSession('/auth/login', 'POST', login)).status, 200)
  assert.equal((await admin('/admin/password', 'PUT', { currentPassword: adminPassword, newPassword })).status, 200)
  assert.equal((await otherSession('/state')).status, 401)
  assert.equal((await otherSession('/auth/login', 'POST', login)).status, 401)
  assert.equal((await admin('/state')).status, 200)
  assert.equal((await farmerSession('/state')).status, 200)
  const signedIn = await otherSession('/auth/login', 'POST', { ...login, password: newPassword })
  assert.equal(signedIn.status, 200)
  assert.deepEqual(signedIn.body.state.adminSettings, saved.body.state.adminSettings)
})

test('Handover derives parties and inventory and verifies safe pickup and return atomically', async t => {
  const app = await start(':memory:')
  t.after(() => app.close())
  const admin = client(app.base), renter = client(app.base)
  assert.equal((await admin('/auth/login', 'POST', { identifier: 'admin@agriequip.ph', password: adminPassword })).status, 200)
  assert.equal((await admin('/admin/profile', 'PUT', { name: 'Inspection Admin', contact: '' })).status, 200)
  assert.equal((await renter('/auth/register', 'POST', farmer('95', 'Original Farmer'))).status, 200)
  async function book(equipmentId) {
    const booking = await renter('/rentals', 'POST', { equipmentId, startDate: day(2), endDate: day(2), pickup: 'Self pickup' })
    assert.equal(booking.status, 200)
    const path = '/rentals/' + booking.body.rental.id
    assert.equal((await admin(path + '/status', 'PATCH', { status: 'Approved' })).status, 200)
    assert.equal((await renter(path + '/status', 'PATCH', { status: 'Confirmed' })).status, 200)
    return path
  }
  const path = await book('hand-tractor')
  assert.equal((await renter('/profile', 'PUT', farmer('95', 'Current Farmer'))).status, 200)
  const { rental, handover } = (await admin(path)).body
  assert.equal(rental.farmer.name, 'Original Farmer')
  assert.equal(handover.farmer.name, 'Current Farmer')
  assert.equal(handover.administrator, 'Inspection Admin')
  assert.equal(handover.accessories, 'Plow attachment included')
  assert.equal((await renter(path)).body.handover, undefined)
  const verified = { condition: 'Good', accessoriesStatus: 'All accounted for', inspectionConfirmed: true, safetyBriefing: true }
  const status = (next, check) => admin(path + '/status', 'PATCH', { status: next, check })
  for (const bad of [
    { inspectionConfirmed: false }, { safetyBriefing: false }, { accessoriesStatus: undefined },
    { condition: 'Damaged', notes: ' ' }, { condition: 'Major damage', notes: 'Bent frame' },
    { accessoriesStatus: 'Damaged items' },
  ]) assert.equal((await status('Active', { ...verified, ...bad })).status, 422)
  assert.equal((await renter(path + '/status', 'PATCH', { status: 'Active', check: verified })).status, 403)
  assert.equal((await admin(path)).body.rental.pickupCheck, undefined)
  const equipment = (await admin('/state')).body.state.equipment.find(item => item.id === 'hand-tractor')
  assert.equal((await admin('/equipment/hand-tractor', 'PUT', { ...equipment, available: false })).status, 200)
  assert.equal((await status('Active', verified)).status, 409)
  assert.equal((await admin('/equipment/hand-tractor', 'PUT', { ...equipment, accessories: 'Plow and tool kit' })).status, 200)
  const pickup = await Promise.all([
    status('Active', { ...verified, farmerNameOverride: 'Authorized Recipient', releasedBy: 'Fake Admin', at: '1900-01-01', accessories: 'Fake inventory' }),
    status('Active', { ...verified, farmerNameOverride: 'Authorized Recipient' }),
  ])
  assert.deepEqual(pickup.map(result => result.status).sort(), [200, 409])
  const collected = pickup.find(result => result.status === 200).body.rental
  assert.equal(collected.pickupCheck.receivedBy, 'Authorized Recipient')
  assert.equal(collected.pickupCheck.registeredFarmerName, 'Current Farmer')
  assert.equal(collected.pickupCheck.releasedBy, 'Inspection Admin')
  assert.equal(collected.pickupCheck.inspectedBy, 'Inspection Admin')
  assert.equal(collected.pickupCheck.accessories, 'Plow and tool kit')
  assert.equal(collected.pickupCheck.at, collected.history.at(-1).at)
  assert.ok(Math.abs(Date.now() - Date.parse(collected.pickupCheck.at)) < 10000)
  assert.equal((await admin('/admin/profile', 'PUT', { name: 'Return Admin', contact: '' })).status, 200)
  assert.equal((await admin('/equipment/hand-tractor', 'PUT', { ...equipment, accessories: 'Replacement inventory' })).status, 200)
  assert.equal((await admin(path)).body.handover.accessories, 'Plow and tool kit')
  const damaged = { condition: 'Major damage', inspectionConfirmed: true, accessoriesStatus: 'Missing items', notes: 'Broken frame' }
  assert.equal((await status('Completed', damaged)).status, 422)
  const returned = await status('Completed', { ...damaged, accessoryNotes: 'Tool kit missing' })
  assert.equal(returned.status, 200)
  assert.equal(returned.body.rental.returnCheck.receivedBy, 'Return Admin')
  assert.equal(returned.body.rental.returnCheck.returnedBy, 'Current Farmer')
  assert.equal(returned.body.rental.returnCheck.accessoryNotes, 'Tool kit missing')
  assert.equal(returned.body.rental.returnCheck.at, returned.body.rental.history.at(-1).at)
  assert.deepEqual(returned.body.rental.pickupCheck, collected.pickupCheck)
  assert.equal(returned.body.state.equipment.find(item => item.id === 'hand-tractor').available, false)
  assert.equal(returned.body.state.reservations.length, 0)
  assert.equal((await status('Completed', damaged)).status, 409)
  const noAccessories = await book('hoe')
  assert.equal((await admin(noAccessories)).body.handover.accessories, '')
  const plainPickup = await admin(noAccessories + '/status', 'PATCH', { status: 'Active', check: { condition: 'Good', inspectionConfirmed: true, safetyBriefing: true } })
  assert.equal(plainPickup.status, 200)
  assert.equal(plainPickup.body.rental.pickupCheck.accessoriesStatus, undefined)
  const plainReturn = await admin(noAccessories + '/status', 'PATCH', { status: 'Completed', check: { condition: 'Worn', inspectionConfirmed: true } })
  assert.equal(plainReturn.status, 200)
  assert.equal(plainReturn.body.rental.returnCheck.accessoriesStatus, undefined)
})

test('Tab-scoped cookies keep authentication and logout separate while sharing rentals', async t => {
  const app = await start(':memory:')
  t.after(() => app.close())
  const cookies = new Map()
  const adminTab = 'a'.repeat(32), farmerTab = 'b'.repeat(32), emptyTab = 'c'.repeat(32)
  const otherTab = 'd'.repeat(32)

  async function send(tab, path, method = 'GET', data, extraHeaders = {}) {
    const response = await fetch(app.base + '/api' + path, {
      method,
      headers: {
        'Content-Type': 'application/json', 'X-AgriEquip-Client': 'web',
        Cookie: [...cookies.values()].join('; '),
        ...(tab === undefined ? {} : { 'X-AgriEquip-Tab': tab }),
        ...extraHeaders,
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    })
    const cookie = response.headers.get('set-cookie')
    if (cookie) {
      const pair = cookie.split(';')[0]
      const name = pair.split('=')[0]
      if (cookie.includes('Max-Age=0')) cookies.delete(name)
      else cookies.set(name, pair)
    }
    const result = response.headers.get('content-type')?.includes('json') ? await response.json() : undefined
    return { status: response.status, result, cookie }
  }

  const adminLogin = { identifier: 'admin@agriequip.ph', password: adminPassword }
  const admin = await send(adminTab, '/auth/login', 'POST', adminLogin)
  assert.equal(admin.status, 200)
  assert.match(admin.cookie, /^agriequip_session_a{32}=[a-f0-9]{64}; HttpOnly; SameSite=Lax; Path=\/; Max-Age=604800$/)
  assert.equal((await send(emptyTab, '/state')).status, 401)
  assert.equal((await send(undefined, '/state')).status, 401)
  assert.equal((await send('invalid', '/session')).status, 400)
  assert.equal((await send(adminTab, '/auth/login', 'POST', adminLogin, { Origin: 'https://foreign.example' })).status, 403)

  const details = farmer('96', 'Separate Tabs Farmer')
  assert.equal((await send(farmerTab, '/auth/register', 'POST', details)).status, 200)
  assert.equal((await send(farmerTab, '/session')).result.user.role, 'Farmer')
  assert.equal((await send(adminTab, '/session')).result.user.role, 'Admin')
  assert.equal((await send(farmerTab, '/state')).result.state.adminSettings, null)
  assert.equal((await send(farmerTab, '/admin/profile', 'PUT', { name: 'Invalid' })).status, 403)

  const created = await send(farmerTab, '/rentals', 'POST', {
    equipmentId: 'hand-tractor', startDate: day(1), endDate: day(1), pickup: 'Self pickup',
  })
  assert.equal(created.status, 200)
  const id = created.result.rental.id
  const transition = '/rentals/' + id + '/status'
  assert.equal((await send(farmerTab, transition, 'PATCH', { status: 'Approved' })).status, 403)
  assert.equal((await send(adminTab, transition, 'PATCH', { status: 'Approved' })).status, 200)
  assert.equal((await send(adminTab, transition, 'PATCH', { status: 'Confirmed' })).status, 403)
  assert.equal((await send(farmerTab, '/state')).result.state.rentals[0].status, 'Approved')
  assert.equal((await send(farmerTab, transition, 'PATCH', { status: 'Confirmed' })).status, 200)
  assert.equal((await send(adminTab, '/state')).result.state.rentals[0].status, 'Confirmed')

  assert.equal((await send(undefined, '/auth/login', 'POST', adminLogin)).status, 200)
  assert.equal((await send(emptyTab, '/state')).status, 401, 'A tab must never fall back to the old shared account')
  assert.equal((await send(otherTab, '/auth/login', 'POST', adminLogin)).status, 200)
  assert.equal((await send(adminTab, '/admin/sessions', 'PUT', { currentPassword: adminPassword })).status, 200)
  assert.equal((await send(otherTab, '/state')).status, 401)
  assert.equal((await send(undefined, '/state')).status, 401)
  assert.equal((await send(farmerTab, '/state')).status, 200)
  assert.equal((await send(adminTab, '/state')).status, 200)

  const catalog = (await send(adminTab, '/state')).result.state
  const equipment = catalog.equipment.find(item => item.id === 'hand-tractor')
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j4l8AAAAASUVORK5CYII='
  const updated = await send(adminTab, '/equipment/hand-tractor', 'PUT', { ...equipment, photo: png })
  assert.equal(updated.status, 200)
  const image = updated.result.state.equipment.find(item => item.id === 'hand-tractor').photo.replace('/api', '')
  assert.equal((await send(undefined, image)).status, 200, 'Native image requests accept a valid scoped cookie')
  assert.equal((await send(emptyTab, image)).status, 401)
  assert.equal((await send(undefined, image, 'GET', undefined, { Cookie: '' })).status, 401)

  const previousCookie = cookies.get('agriequip_session_' + farmerTab)
  const signedOut = await send(farmerTab, '/auth/logout', 'POST', {})
  assert.equal(signedOut.status, 200)
  assert.match(signedOut.cookie, /^agriequip_session_b{32}=; .*Max-Age=0/)
  assert.equal((await send(farmerTab, '/session')).result.user, null)
  assert.equal((await send(farmerTab, '/state', 'GET', undefined, { Cookie: previousCookie })).status, 401)
  assert.equal((await send(adminTab, '/state')).result.state.user.role, 'Admin')
  assert.equal((await send(farmerTab, '/auth/login', 'POST', { identifier: details.contact, password: details.password })).status, 200)
  assert.equal((await send(adminTab, '/auth/logout', 'POST', {})).status, 200)
  assert.equal((await send(adminTab, '/state')).status, 401)
  assert.equal((await send(farmerTab, '/state')).result.state.rentals[0].status, 'Confirmed')
})
