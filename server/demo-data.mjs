import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { hashPassword, isDemonstrationDatabase, openDatabase } from './database.mjs'
import { inspection, today } from './validation.mjs'
import { rentalCharges, rentalTransitions } from './rental-workflow.mjs'
import { equipment } from '../src/data/equipment.ts'

const dayMs = 86_400_000
const imageDirectory = new URL('../public/images/equipment-v2/', import.meta.url)
const admin = { id: 'demo-admin', identifier: 'admin@agriequip.example', role: 'Admin', profile: { name: 'Liza de Vera (Demo)' } }
const farmers = [
  { id: 'demo-farmer-isabela', name: 'Isabela de la Cruz (Demo)', contact: '09000009901', barangay: 'Wawa', farmLocation: 'Vegetable plots near the irrigation canal, Brgy. Wawa, Nasugbu' },
  { id: 'demo-farmer-mateo', name: 'Mateo Mendoza (Demo)', contact: '09000009902', barangay: 'Lumbangan', farmLocation: 'Upland corn plots, Brgy. Lumbangan, Nasugbu' },
  { id: 'demo-farmer-teresa', name: 'Teresa Santos (Demo)', contact: '09000009903', barangay: 'Cogunan', farmLocation: 'Mixed vegetable farm, Brgy. Cogunan, Nasugbu' },
]

const owners = [
  { id: 'demo-owner-wawa', name: 'Wawa Field Equipment Cooperative (Demo)', kind: 'Cooperative', contactPerson: 'Rosa Navarro (Demo)', phone: '', location: 'Brgy. Wawa, Nasugbu', notes: 'Fictional cooperative for the demonstration. Pickups use the barangay equipment shed.' },
  { id: 'demo-owner-lumbangan', name: 'Mendoza Farm Tool Rentals (Demo)', kind: 'Equipment owner', contactPerson: 'Nestor Mendoza (Demo)', phone: '', location: 'Brgy. Lumbangan, Nasugbu', notes: 'Fictional independent equipment owner for the demonstration. Delivery uses the rental address.' },
  { id: 'demo-owner-cogunan', name: 'Cogunan Growers Equipment Cooperative (Demo)', kind: 'Cooperative', contactPerson: 'Pilar Rivera (Demo)', phone: '', location: 'Brgy. Cogunan, Nasugbu', notes: 'Fictional cooperative for the demonstration. Harvest equipment is scheduled through the administrator.' },
]

const catalog = [
  ['hand-tractor', 0, 'Moldboard plow\nHitch pin', true],
  ['power-tiller', 1, 'Rotary tine attachment\nDepth skid', true],
  ['motorized-sprayer', 2, 'Backpack straps\nAdjustable spray nozzle', true],
  ['water-pump', 0, 'Suction hose and strainer\nDischarge hose', true],
  ['rice-thresher', 2, 'Feed tray\nBelt guard', true],
  ['farm-trailer', 1, 'Tow hitch pin\nTie-down straps', true],
  ['hoe', 0, '', true],
  ['grass-cutter', 1, 'Shoulder harness\nGrass-cutting head', false],
].map(([sourceId, ownerIndex, accessories, available], index) => {
  const example = equipment.find(item => item.id === sourceId)
  const owner = owners[ownerIndex]
  return {
    ...example, id: 'demo-' + sourceId, name: example.name + ' (Demo)',
    owner: owner.name, ownerId: owner.id, location: owner.location,
    available, accessories, photo: '/api/images/00000000-0000-4000-8000-' + String(index + 1).padStart(12, '0'),
    photoLabel: 'Illustrative sample equipment image',
  }
})

const requests = [
  { key: 'field-preparation', farmer: 0, equipment: 'hand-tractor', from: 5, to: 6, stages: [['Pending', 0]], notes: 'Prepare raised vegetable beds after the field drains.' },
  { key: 'bed-preparation', farmer: 0, equipment: 'power-tiller', from: 2, to: 3, stages: [['Pending', -2], ['Approved', -1]], delivery: true, notes: 'Use the wider entrance beside the field shed.' },
  { key: 'sprayer-booking', farmer: 0, equipment: 'motorized-sprayer', from: 4, to: 4, stages: [['Pending', -3], ['Approved', -2], ['Confirmed', -1]] },
  { key: 'irrigation-in-use', farmer: 0, equipment: 'water-pump', from: -2, to: 0, stages: [['Pending', -6], ['Approved', -5], ['Confirmed', -4], ['Active', -2]] },
  { key: 'harvest-completed', farmer: 0, equipment: 'rice-thresher', from: -10, to: -9, stages: [['Pending', -15], ['Approved', -14], ['Confirmed', -13], ['Active', -10], ['Completed', -9]], worn: true },
  { key: 'schedule-changed', farmer: 0, equipment: 'farm-trailer', from: 8, to: 8, stages: [['Pending', -4], ['Approved', -3], ['Confirmed', -2], ['Cancelled', -1]], reason: 'The harvest date moved after overnight rain.' },
  { key: 'operator-unavailable', farmer: 0, equipment: 'rice-thresher', from: 11, to: 11, stages: [['Pending', -2], ['Rejected', -1]], reason: 'The trained operator is booked for another field visit.' },
  { key: 'field-tool-in-use', farmer: 1, equipment: 'hoe', from: -4, to: -1, stages: [['Pending', -8], ['Approved', -7], ['Confirmed', -6], ['Active', -4]] },
  { key: 'delivery-completed', farmer: 2, equipment: 'farm-trailer', from: -7, to: -6, stages: [['Pending', -12], ['Approved', -11], ['Confirmed', -10], ['Active', -7], ['Completed', -6]], delivery: true },
]

function createRentals(day, now) {
  const dateAt = offset => new Date(Date.parse(day + 'T00:00:00Z') + offset * dayMs).toISOString().slice(0, 10)
  const timestamp = (offset, hour) => new Date(Math.min(now.getTime(), Date.parse(dateAt(offset) + 'T' + hour + ':00:00+08:00'))).toISOString()
  const handover = (event, farmer, item, pickup, worn) => inspection({
    condition: worn ? 'Worn' : 'Good',
    accessoriesStatus: 'All accounted for',
    inspectionConfirmed: true,
    safetyBriefing: pickup,
    notes: worn ? 'Light wear on the feed tray. Belt guard and tray were accounted for.' : '',
  }, {
    pickup, at: event.at, farmerName: farmer.name, administrator: admin.profile.name,
    administratorId: admin.id, accessories: item.accessories,
  })

  return requests.map((request, index) => {
    const farmer = farmers[request.farmer]
    const item = catalog.find(unit => unit.id === 'demo-' + request.equipment)
    const id = 'demo-' + request.key + '-' + String(index + 1).padStart(8, '0')
    const history = request.stages.map(([status, offset], stage) => {
      const previous = request.stages[stage - 1]?.[0]
      if (previous && !rentalTransitions[previous]?.includes(status)) throw new Error('Invalid demonstration rental transition.')
      return {
        id: id + '-' + status.toLowerCase(),
        status,
        at: timestamp(offset, status === 'Completed' ? '15' : '08'),
        actor: ['Pending', 'Confirmed', 'Cancelled'].includes(status) ? 'Farmer' : 'Admin',
        ...(status === 'Rejected' || status === 'Cancelled' ? { reason: request.reason } : {}),
      }
    })
    const pickup = request.delivery ? 'Owner delivery' : 'Self pickup'
    const collected = history.find(event => event.status === 'Active')
    const returned = history.find(event => event.status === 'Completed')
    const { id: farmerAccountId, ...farmerProfile } = farmer
    return {
      id, equipmentId: item.id, equipmentSnapshot: item, farmer: farmerProfile, farmerAccountId,
      pickup, startDate: dateAt(request.from), endDate: dateAt(request.to),
      ...rentalCharges(item, request.to - request.from + 1, pickup),
      ...(request.delivery && { delivery: { address: farmer.farmLocation, landmark: 'Barangay equipment access road', preferredTime: 'Flexible' } }),
      notes: request.notes ?? '',
      status: history.at(-1).status, history, createdAt: history[0].at,
      ...(collected && { pickupCheck: handover(collected, farmer, item, true, false) }),
      ...(returned && { returnCheck: handover(returned, farmer, item, false, request.worn) }),
    }
  })
}

function clearDemoRecords(db) {
  db.exec('DELETE FROM notification_reads; DELETE FROM sessions; DELETE FROM rentals; DELETE FROM equipment; DELETE FROM owners; DELETE FROM images; DELETE FROM users;')
}

export function clearDemonstrationData(path) {
  const db = openDatabase(path, { seedCatalog: false })
  try {
    if (!isDemonstrationDatabase(db)) throw new Error('This database is not marked as an AgriEquip demonstration database.')
    db.exec('BEGIN IMMEDIATE')
    clearDemoRecords(db)
    db.exec('UPDATE metadata SET revision=revision+1 WHERE id=1; COMMIT')
  } finally {
    db.close()
  }
}

export function seedDemonstrationData(path, { reset = false, day = today(), now = new Date() } = {}) {
  const db = openDatabase(path, { seedCatalog: false })
  try {
    db.exec('BEGIN IMMEDIATE')
    try {
      const existing = isDemonstrationDatabase(db)
      if (!existing && db.prepare('SELECT 1 FROM users UNION ALL SELECT 1 FROM owners UNION ALL SELECT 1 FROM equipment UNION ALL SELECT 1 FROM rentals UNION ALL SELECT 1 FROM images LIMIT 1').get()) {
        throw new Error('This database already contains application data. Choose an empty demo database.')
      }
      if (existing && !reset) { db.exec('ROLLBACK'); return null }
      db.exec("CREATE TABLE IF NOT EXISTS agriequip_demonstration_v1 (id INTEGER PRIMARY KEY CHECK (id = 1)); INSERT OR IGNORE INTO agriequip_demonstration_v1 VALUES (1);")
      // Reset only operates on a database explicitly created for demonstrations.
      if (existing) clearDemoRecords(db)

      const credentials = []
      const insertUser = db.prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?)')
      const addAccount = (id, login, role, profile) => {
        const password = randomBytes(12).toString('base64url')
        insertUser.run(id, login, role, hashPassword(password), JSON.stringify(profile))
        credentials.push({ name: profile.name, login, password })
      }
      addAccount(admin.id, admin.identifier, admin.role, admin.profile)
      for (const { id, ...profile } of farmers) addAccount(id, profile.contact, 'Farmer', profile)

      const insertOwner = db.prepare('INSERT INTO owners VALUES (?, ?)')
      for (const owner of owners) insertOwner.run(owner.id, JSON.stringify(owner))
      const insertEquipment = db.prepare('INSERT INTO equipment VALUES (?, ?)')
      const insertImage = db.prepare('INSERT INTO images VALUES (?, ?, ?)')
      for (const item of catalog) {
        const source = item.id.slice('demo-'.length) + '.jpg'
        insertImage.run(item.photo.split('/').at(-1), 'image/jpeg', readFileSync(new URL(source, imageDirectory)))
        insertEquipment.run(item.id, JSON.stringify(item))
      }
      const insertRental = db.prepare('INSERT INTO rentals VALUES (?, ?, ?, ?, ?, ?, ?)')
      const rentals = createRentals(day, now)
      // Insert oldest first because the existing application reads newest rows first.
      for (const rental of rentals.sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
        insertRental.run(rental.id, rental.farmerAccountId, rental.equipmentId, rental.startDate, rental.endDate, rental.status, JSON.stringify(rental))
      }
      const markRead = db.prepare('INSERT INTO notification_reads VALUES (?, ?)')
      for (const rental of rentals.filter(record => record.id.startsWith('demo-harvest-completed') || record.id.startsWith('demo-delivery-completed'))) {
        for (const event of rental.history) {
          markRead.run(rental.farmerAccountId, 'Farmer:' + event.id)
          if (['Pending', 'Confirmed'].includes(event.status)) markRead.run(admin.id, 'Admin:' + event.id)
        }
      }
      if (db.prepare('PRAGMA foreign_key_check').get()) throw new Error('Demonstration records failed the database integrity check.')
      db.exec('UPDATE metadata SET revision=revision+1 WHERE id=1; COMMIT')
      return credentials
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  } finally {
    db.close()
  }
}
