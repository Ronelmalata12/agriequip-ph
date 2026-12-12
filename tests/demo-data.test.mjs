import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createApplication } from '../server/app.mjs'
import { clearDemonstrationData, seedDemonstrationData } from '../server/demo-data.mjs'
import { rentalTransitions } from '../server/rental-workflow.mjs'
import { today } from '../server/validation.mjs'

test('The demo dataset is connected, functional, repeatable, and isolated', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'agriequip-demo-test-'))
  const databasePath = join(directory, 'demo.sqlite')
  const regularPath = join(directory, 'regular.sqlite')
  const opened = []
  t.after(async () => {
    for (const app of opened) await app.close()
    await rm(directory, { recursive: true, force: true })
  })

  const accounts = seedDemonstrationData(databasePath)
  assert.equal(accounts.length, 4)
  assert.equal(seedDemonstrationData(databasePath), null)
  assert.throws(() => createApplication({ databasePath }), /contains demonstration data/)
  const regular = createApplication({ databasePath: regularPath, adminPassword: 'Test-Only-Administrator' })
  try {
    assert.throws(() => seedDemonstrationData(regularPath, { reset: true }), /already contains application data/)
    assert.throws(() => clearDemonstrationData(regularPath), /not marked/)
    assert.equal(regular.db.prepare('SELECT COUNT(*) AS count FROM users').get().count, 1)
    assert.equal(regular.db.prepare('SELECT COUNT(*) AS count FROM equipment').get().count, 17)
  } finally {
    regular.db.close()
  }

  const app = createApplication({ databasePath, allowDemonstrationData: true })
  await new Promise((resolve, reject) => {
    app.server.once('error', reject)
    app.server.listen(0, '127.0.0.1', resolve)
  })
  opened.push(app)
  const origin = 'http://127.0.0.1:' + app.server.address().port
  function client() {
    let cookie
    return async (path, method = 'GET', body) => {
      const response = await fetch(origin + '/api' + path, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-AgriEquip-Client': 'web', ...(cookie && { Cookie: cookie }) },
        body: JSON.stringify(body),
      })
      if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0]
      return { response, body: await response.json() }
    }
  }
  const login = async (request, { login: identifier, password }) => {
    const result = await request('/auth/login', 'POST', { identifier, password })
    assert.equal(result.response.status, 200)
    return result.body.state
  }
  const admin = client()
  const farmer = client()
  const state = await login(admin, accounts[0])
  const farmerState = await login(farmer, accounts[1])
  assert.equal(state.demonstrationData, true)
  assert.equal(farmerState.demonstrationData, true)
  assert.equal(state.equipment.length, 8)
  assert.equal(state.owners.length, 3)
  assert.equal(state.rentals.length, 9)
  assert.equal(farmerState.rentals.length, 7)
  assert.ok(farmerState.rentals.every(rental => rental.farmerAccountId === farmerState.user.id))
  assert.ok(state.equipment.every(item => item.name.endsWith('(Demo)') && state.owners.some(owner => owner.id === item.ownerId)))
  assert.deepEqual(state.rentals.reduce((counts, rental) => {
    counts[rental.status] = (counts[rental.status] ?? 0) + 1
    return counts
  }, {}), { Pending: 1, Approved: 1, Confirmed: 1, Active: 2, Completed: 2, Cancelled: 1, Rejected: 1 })
  assert.equal(state.reservations.length, 4)
  assert.equal(state.rentals.filter(rental => ['Confirmed', 'Active', 'Completed', 'Cancelled'].includes(rental.status)).length, 6)
  for (const rental of state.rentals) {
    assert.equal(rental.history[0].status, 'Pending')
    assert.equal(rental.history.at(-1).status, rental.status)
    assert.ok(rental.history.every((event, index) => !index || rentalTransitions[rental.history[index - 1].status].includes(event.status) && event.at >= rental.history[index - 1].at))
    const duration = (Date.parse(rental.endDate) - Date.parse(rental.startDate)) / 86_400_000 + 1
    assert.equal(rental.total, duration * rental.dailyRate + rental.deliveryFee)
    if (rental.status === 'Completed') {
      assert.ok(rental.pickupCheck.safetyBriefing && rental.returnCheck.inspectionConfirmed)
      assert.equal(rental.returnCheck.at, rental.history.at(-1).at)
    }
  }
  assert.ok(state.rentals.some(rental => rental.status === 'Active' && rental.endDate === today()))
  assert.ok(state.rentals.some(rental => rental.status === 'Active' && rental.endDate < today()))
  assert.ok(state.readNotificationIds.length && farmerState.readNotificationIds.length)
  assert.equal(app.db.prepare('PRAGMA foreign_key_check').all().length, 0)

  const pending = state.rentals.find(rental => rental.status === 'Pending')
  const listing = state.equipment.find(item => item.id === pending.equipmentId)
  assert.equal((await admin('/equipment/' + listing.id, 'PUT', { ...listing, rate: listing.rate + 50 })).response.status, 200)
  const change = (request, status, check) => request('/rentals/' + pending.id + '/status', 'PATCH', { status, check })
  assert.equal((await change(admin, 'Approved')).response.status, 200)
  assert.equal((await change(farmer, 'Confirmed')).response.status, 200)
  const inspected = { condition: 'Good', inspectionConfirmed: true, accessoriesStatus: 'All accounted for' }
  assert.equal((await change(admin, 'Active', { ...inspected, safetyBriefing: true })).response.status, 200)
  const completed = await change(admin, 'Completed', inspected)
  assert.equal(completed.response.status, 200)
  assert.equal(completed.body.rental.status, 'Completed')
  assert.equal(completed.body.rental.total, pending.total)

  await app.close()
  opened.pop()
  const refreshed = seedDemonstrationData(databasePath, { reset: true })
  assert.notEqual(refreshed[0].password, accounts[0].password)
  clearDemonstrationData(databasePath)
  const cleared = new DatabaseSync(databasePath, { readOnly: true })
  try {
    for (const table of ['users', 'owners', 'equipment', 'rentals', 'images', 'sessions', 'notification_reads']) {
      assert.equal(cleared.prepare('SELECT COUNT(*) AS count FROM ' + table).get().count, 0)
    }
  } finally {
    cleared.close()
  }
})
