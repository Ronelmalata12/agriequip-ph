import { createServer } from 'node:http'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { openDatabase, hashPassword, verifyPassword, isDemonstrationDatabase } from './database.mjs'
import { AppError, required, optional, mobile, profile, days, equipmentAccessories, inspection } from './validation.mjs'
import { categories, equipment as samples } from '../src/data/equipment.ts'

import { rentalTransitions, rentalCharges } from './rental-workflow.mjs'

const hash = value => createHash('sha256').update(value).digest('hex')
const publicUser = user => ({ id: user.id, role: user.role, identifier: user.identifier })
const identifier = value => {
  const clean = String(value ?? '').trim().toLowerCase()
  return clean.includes('@') ? clean : clean.replace(/[\s-]/g, '').replace(/^\+63/, '0')
}
const password = value => {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128) throw new AppError('Use a password with 8–128 characters.')
  return value
}
const parseRows = rows => rows.map(row => JSON.parse(row.data))
const rentalFromRow = row => ({ ...JSON.parse(row.data), farmerAccountId: row.user_id })
const farmerProfile = user => {
  const { name = '', barangay = '', farmLocation = '' } = JSON.parse(user.profile) ?? {}
  return { name, contact: user.identifier, barangay, farmLocation }
}
const adminSettings = user => {
  const saved = JSON.parse(user.profile) ?? {}
  return {
    name: saved.name ?? '',
    contact: saved.contact ?? '',
    notifications: {
      requests: saved.notifications?.requests !== false,
      bookingChanges: saved.notifications?.bookingChanges !== false,
      returnReminders: saved.notifications?.returnReminders !== false,
    },
  }
}
const sessionCookieBase = 'agriequip_session'
const tabSessionHeader = 'x-agriequip-tab'
function sessionCookieName(req) {
  const tab = req.headers[tabSessionHeader]
  if (tab === undefined) return sessionCookieBase
  if (typeof tab !== 'string' || !/^[a-f0-9]{32}$/.test(tab)) throw new AppError('Invalid browser tab session.', 400)
  return sessionCookieBase + '_' + tab
}

function sessionToken(req, name = sessionCookieName(req)) {
  const value = (req.headers.cookie ?? '').split(';').map(cookie => cookie.trim()).find(cookie => cookie.startsWith(name + '='))?.slice(name.length + 1)
  return value && /^[a-f0-9]{64}$/.test(value) ? value : undefined
}
const mimeTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' }

export function createApplication({ databasePath, adminEmail = 'admin@agriequip.ph', adminPassword, secureCookies = false, appOrigin = '', staticDir = '', allowDemonstrationData = false }) {
  const db = openDatabase(databasePath)
  const demonstrationData = isDemonstrationDatabase(db)
  if (demonstrationData && !allowDemonstrationData) {
    db.close()
    throw new Error("This database contains demonstration data. Use npm run demo:start or choose a production database.")
  }
  if (!db.prepare("SELECT id FROM users WHERE role='Admin' LIMIT 1").get()) {
    if (!adminPassword) { db.close(); throw new Error('Set ADMIN_PASSWORD to create the first administrator account.') }
    password(adminPassword)
    db.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(randomUUID(), identifier(adminEmail), 'Admin', hashPassword(adminPassword), '{}')
  }
  const dummyHash = hashPassword(randomBytes(24).toString('hex'))
  const attempts = new Map()
  const write = (callback) => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = callback()
      db.exec('UPDATE metadata SET revision=revision+1 WHERE id=1; COMMIT')
      return result
    } catch (error) { db.exec('ROLLBACK'); throw error }
  }
  const currentUser = (req, token = sessionToken(req)) => {
    return token ? db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?').get(hash(token), Date.now()) : undefined
  }
  const session = (req, res, user) => {
    const name = sessionCookieName(req)
    const previous = sessionToken(req, name)
    if (previous) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(previous))
    const token = randomBytes(32).toString('hex')
    db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(Date.now())
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hash(token), user.id, Date.now() + 7 * 86400000)
    res.setHeader('Set-Cookie', `${name}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${secureCookies ? '; Secure' : ''}`)
  }
  const state = user => ({
    user: publicUser(user), demonstrationData, revision: db.prepare('SELECT revision FROM metadata WHERE id=1').get().revision,
    equipment: parseRows(db.prepare('SELECT data FROM equipment ORDER BY rowid').all()),
    owners: parseRows(db.prepare('SELECT data FROM owners ORDER BY rowid').all()).map(owner => user.role === 'Admin' ? owner : { ...owner, notes: '' }),
    rentals: (user.role === 'Admin' ? db.prepare('SELECT data,user_id FROM rentals ORDER BY rowid DESC').all() : db.prepare('SELECT data,user_id FROM rentals WHERE user_id=? ORDER BY rowid DESC').all(user.id)).map(rentalFromRow),
    // Dates only: a farmer never receives another farmer's name, address, or history.
    reservations: db.prepare("SELECT id,equipment_id AS equipmentId,start_date AS startDate,end_date AS endDate,status FROM rentals WHERE status IN ('Approved','Confirmed','Active')").all(),
    profile: user.role === 'Farmer' ? farmerProfile(user) : null,
    adminSettings: user.role === 'Admin' ? adminSettings(user) : null,
    readNotificationIds: db.prepare('SELECT notification_id FROM notification_reads WHERE user_id=?').all(user.id).map(row => row.notification_id),
  })
  const getItem = id => {
    const row = db.prepare('SELECT data FROM equipment WHERE id=?').get(id)
    if (!row) throw new AppError('Equipment not found.', 404)
    return JSON.parse(row.data)
  }
  const availability = (id, start, end, except = '') => {
    if (!getItem(id).available) throw new AppError('This equipment is currently unavailable.', 409)
    if (db.prepare("SELECT id FROM rentals WHERE equipment_id=? AND id<>? AND status IN ('Approved','Confirmed','Active') AND start_date<=? AND end_date>=? LIMIT 1").get(id, except, end, start)) throw new AppError('These dates are already reserved. Choose another date range.', 409)
  }
  const getRental = (id, user) => {
    const row = db.prepare('SELECT * FROM rentals WHERE id=?').get(id)
    if (!row || (user.role !== 'Admin' && row.user_id !== user.id)) throw new AppError('Rental not found.', 404)
    return { ...row, rental: rentalFromRow(row) }
  }
  const handoverDetails = (record, user, equipment) => {
    const { rental } = record
    const account = db.prepare('SELECT identifier,profile FROM users WHERE id=?').get(record.user_id)
    const registered = account ? farmerProfile(account) : undefined
    const farmer = {
      name: registered?.name || rental.farmer?.name || '',
      contact: registered?.contact || rental.farmer?.contact || '',
      barangay: registered?.barangay || rental.farmer?.barangay || '',
      farmLocation: registered?.farmLocation || rental.farmer?.farmLocation || '',
    }
    return {
      farmer, administrator: adminSettings(user).name || user.role, equipmentAvailable: equipment.available,
      accessories: rental.pickupCheck?.accessories ?? equipmentAccessories(rental.equipmentSnapshot, equipment),
    }
  }
  const requireAdmin = user => { if (user.role !== 'Admin') throw new AppError('Administrator access is required.', 403) }
  const reply = (res, value, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(value)) }
  const body = async req => {
    if (!req.headers['content-type']?.startsWith('application/json') || req.headers['x-agriequip-client'] !== 'web') throw new AppError('Send a JSON request from AgriEquip.', 415)
    if (Number(req.headers['content-length']) > 1_500_000) throw new AppError('Request is too large.', 413)
    let content = ''; let length = 0
    for await (const chunk of req) { length += chunk.length; if (length > 1_500_000) throw new AppError('Request is too large.', 413); content += chunk }
    try { const value = JSON.parse(content); if (!value || typeof value !== 'object' || Array.isArray(value)) throw 0; return value } catch { throw new AppError('Invalid JSON request.', 400) }
  }
  const rateLimit = (req, bucket = 'login') => {
    const key = bucket + ':' + (req.socket.remoteAddress ?? 'unknown')
    const now = Date.now()
    for (const [id, item] of attempts) if (item.reset < now) attempts.delete(id)
    const item = attempts.get(key) ?? { count: 0, reset: now + 15 * 60000 }
    item.count++; attempts.set(key, item)
    if (item.count > 40) throw new AppError(bucket === 'login' ? 'Too many sign-in attempts. Try again in 15 minutes.' : 'Too many security attempts. Try again in 15 minutes.', 429)
  }
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'same-origin')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Frame-Options', 'DENY')
    try {
      const url = new URL(req.url, 'http://localhost')
      const path = url.pathname
      const method = req.method
      if (path.startsWith('/api/')) {
        // Vite preserves the browser Host header; production uses APP_ORIGIN behind HTTPS.
        if (req.headers.origin && req.headers.origin !== (appOrigin || `${secureCookies ? 'https' : 'http'}://${req.headers.host}`)) throw new AppError('This origin is not allowed.', 403)
        if (!['GET', 'POST', 'PUT', 'PATCH'].includes(method)) throw new AppError('Method not allowed.', 405)
        if (method === 'GET' && path === '/api/health') return reply(res, { ok: true })
        if (method === 'GET' && path === '/api/session') { const user = currentUser(req); return reply(res, { user: user ? publicUser(user) : null }) }
        if (method === 'POST' && ['/api/auth/register', '/api/auth/login'].includes(path)) {
          sessionCookieName(req)
          rateLimit(req)
          const input = await body(req)
          let user
          if (path.endsWith('register')) {
            const details = profile(input)
            password(input.password)
            const login = mobile(details.contact)
            if (db.prepare('SELECT id FROM users WHERE identifier=?').get(login)) throw new AppError('This mobile number is already registered. Sign in instead.', 409)
            const id = randomUUID()
            const encoded = hashPassword(input.password)
            write(() => db.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(id, login, 'Farmer', encoded, JSON.stringify(details)))
            user = db.prepare('SELECT * FROM users WHERE id=?').get(id)
          } else {
            const login = identifier(input.identifier)
            user = db.prepare('SELECT * FROM users WHERE identifier=?').get(login)
            const pass = typeof input.password === 'string' && input.password.length <= 128 ? input.password : ''
            const valid = verifyPassword(pass, user?.password_hash ?? dummyHash)
            if (!user || !valid) throw new AppError('Incorrect email/mobile number or password.', 401)
          }
          session(req, res, user)
          return reply(res, { state: state(user) })
        }
        const selectedToken = sessionToken(req)
        // An image element cannot send a tab header. Catalog photos are readable by any
        // signed-in account, so allow a valid scoped cookie only for this image route.
        const imageRequest = method === 'GET' && /^\/api\/images\/[a-f0-9-]+$/.test(path)
        const scopedImageTokens = imageRequest && req.headers[tabSessionHeader] === undefined
          ? Array.from((req.headers.cookie ?? '').matchAll(/(?:^|;\s*)agriequip_session_[a-f0-9]{32}=([a-f0-9]{64})(?=;|$)/g), match => match[1])
          : []
        const user = currentUser(req, selectedToken) ?? scopedImageTokens.map(token => currentUser(req, token)).find(Boolean)
        if (!user) throw new AppError('Please sign in to continue.', 401)
        if (method === 'GET' && path === '/api/state') return reply(res, { state: state(user) })
        if (method === 'GET' && /^\/api\/rentals\/[^/]+$/.test(path)) {
          const record = getRental(path.split('/').at(-1), user)
          const eligible = user.role === 'Admin' && ['Confirmed', 'Active'].includes(record.rental.status)
          return reply(res, { rental: record.rental, ...(eligible && { handover: handoverDetails(record, user, getItem(record.equipment_id)) }) })
        }
        if (method === 'GET' && path.startsWith('/api/images/')) {
          const file = db.prepare('SELECT * FROM images WHERE id=?').get(path.split('/').at(-1))
          if (!file) throw new AppError('Image not found.', 404)
          res.writeHead(200, { 'Content-Type': file.mime, 'Content-Length': file.bytes.length }); return res.end(file.bytes)
        }
        const input = method === 'GET' ? {} : await body(req)
        if (method === 'POST' && path === '/api/auth/logout') {
          if (selectedToken) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(selectedToken))
          res.setHeader('Set-Cookie', `${sessionCookieName(req)}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureCookies ? '; Secure' : ''}`)
          return reply(res, { ok: true })
        }
        let rental
        write(() => {
          if (method === 'PUT' && ['/api/admin/profile', '/api/admin/notification-preferences', '/api/admin/password', '/api/admin/sessions'].includes(path)) {
            requireAdmin(user)
            // Recheck the session after reading the request body, in case another device revoked it.
            const account = currentUser(req)
            if (!account) throw new AppError('Please sign in to continue.', 401)
            if (path === '/api/admin/profile' || path === '/api/admin/notification-preferences') {
              const settings = adminSettings(account)
              if (path === '/api/admin/profile') {
                settings.name = required(input.name, 'full name', 100)
                const contact = optional(input.contact, 20)
                settings.contact = contact ? mobile(contact) : ''
              } else {
                const { requests, bookingChanges, returnReminders } = input
                if (![requests, bookingChanges, returnReminders].every(value => typeof value === 'boolean')) throw new AppError('Choose which notification categories to include.')
                settings.notifications = { requests, bookingChanges, returnReminders }
              }
              db.prepare('UPDATE users SET profile=? WHERE id=?').run(JSON.stringify(settings), account.id)
            } else {
              rateLimit(req, 'admin-security')
              const current = typeof input.currentPassword === 'string' && input.currentPassword.length <= 128 ? input.currentPassword : ''
              if (!verifyPassword(current, account.password_hash)) throw new AppError('Current password is incorrect.', 422)
              if (path === '/api/admin/password') {
                const next = password(input.newPassword)
                if (next === current) throw new AppError('Choose a different new password.')
                db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(next), account.id)
              }
              db.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').run(account.id, hash(sessionToken(req)))
            }
          } else if (method === 'PUT' && path === '/api/profile') {
            if (user.role !== 'Farmer') throw new AppError('Only farmers have a rental profile.', 403)
            const details = profile(input)
            const duplicate = db.prepare('SELECT id FROM users WHERE identifier=? AND id<>?').get(details.contact, user.id)
            if (duplicate) throw new AppError('This mobile number is already registered.', 409)
            db.prepare('UPDATE users SET identifier=?,profile=? WHERE id=?').run(details.contact, JSON.stringify(details), user.id)
          } else if (method === 'PUT' && /^\/api\/owners\/[^/]+$/.test(path)) {
            requireAdmin(user)
            const id = required(path.split('/').at(-1), 'owner ID', 100)
            const owner = { id, name: required(input.name, 'owner name', 100), kind: input.kind, contactPerson: required(input.contactPerson, 'contact person', 100), phone: mobile(input.phone), location: required(input.location, 'location', 200), notes: optional(input.notes) }
            if (!['Equipment owner', 'Cooperative'].includes(owner.kind)) throw new AppError('Choose an owner type.')
            const owners = parseRows(db.prepare('SELECT data FROM owners').all())
            if (owners.some(item => item.id !== id && item.name.toLowerCase() === owner.name.toLowerCase())) throw new AppError('An owner with this name already exists.', 409)
            const previous = owners.find(item => item.id === id)
            owner.aliases = [...new Set([...(previous?.aliases ?? []), ...(previous && previous.name !== owner.name ? [previous.name] : [])])]
            db.prepare('INSERT INTO owners VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(id, JSON.stringify(owner))
            for (const item of parseRows(db.prepare('SELECT data FROM equipment').all()).filter(item => item.ownerId === id)) db.prepare('UPDATE equipment SET data=? WHERE id=?').run(JSON.stringify({ ...item, owner: owner.name }), item.id)
          } else if (method === 'PUT' && /^\/api\/equipment\/[^/]+$/.test(path)) {
            requireAdmin(user)
            const id = required(path.split('/').at(-1), 'equipment ID', 100)
            const ownerRow = db.prepare('SELECT data FROM owners WHERE id=?').get(String(input.ownerId ?? ''))
            if (!ownerRow) throw new AppError('Select an owner or cooperative record.')
            if (!categories.includes(input.category) || !samples.some(item => item.art === input.art) || typeof input.available !== 'boolean') throw new AppError('Choose a valid category and availability.')
            if (![input.rate, input.deliveryFee].every(value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 10000000 && Math.abs(value * 100 - Math.round(value * 100)) < 0.000001) || input.rate <= 0) throw new AppError('Enter valid prices with at most two decimal places.')
            if (!Array.isArray(input.specs) || input.specs.length > 30) throw new AppError('Enter up to 30 specifications.')
            const item = { id, ownerId: JSON.parse(ownerRow.data).id, owner: JSON.parse(ownerRow.data).name, name: required(input.name, 'equipment name', 100), location: required(input.location, 'location', 200), description: required(input.description, 'description'), category: input.category, art: input.art, rate: input.rate, deliveryFee: input.deliveryFee, available: input.available, specs: input.specs.map(text => required(text, 'specification', 250)) }
            if (input.accessories !== undefined) item.accessories = optional(input.accessories, 400)
            if (input.photo) {
              if (typeof input.photo !== 'string') throw new AppError('Upload a valid equipment photo.')
              const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(input.photo)
              if (match) {
                const bytes = Buffer.from(match[2], 'base64')
                const valid = match[1] === 'jpeg' ? bytes.subarray(0,3).equals(Buffer.from([255,216,255])) : match[1] === 'png' ? bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP'
                if (!valid || bytes.length > 1000000) throw new AppError('Choose a valid JPG, PNG, or WebP image up to 1 MB.')
                const imageId = randomUUID()
                db.prepare('INSERT INTO images VALUES (?,?,?)').run(imageId, `image/${match[1]}`, bytes)
                item.photo = `/api/images/${imageId}`
              } else if (/^\/api\/images\/[a-f0-9-]+$/.test(input.photo) && db.prepare('SELECT id FROM images WHERE id=?').get(input.photo.split('/').at(-1))) item.photo = input.photo
              else throw new AppError('Upload a valid equipment photo.')
              item.photoLabel = optional(input.photoLabel, 200)
            }
            db.prepare('INSERT INTO equipment VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(id, JSON.stringify(item))
          } else if (method === 'POST' && path === '/api/rentals') {
            if (user.role !== 'Farmer') throw new AppError('Farmers initiate rental requests.', 403)
            const item = getItem(required(input.equipmentId, 'equipment ID', 100))
            const count = days(input.startDate, input.endDate)
            availability(item.id, input.startDate, input.endDate)
            if (!['Self pickup', 'Owner delivery'].includes(input.pickup)) throw new AppError('Choose a pickup method.')
            // Pending requests compete across farmers, but a farmer cannot request the same equipment for overlapping dates.
            if (db.prepare("SELECT id FROM rentals WHERE user_id=? AND equipment_id=? AND start_date<=? AND end_date>=? AND status IN ('Pending','Approved','Confirmed','Active')").get(user.id, item.id, input.endDate, input.startDate)) throw new AppError("You already have a request for this equipment that overlaps these dates.", 409)
            const account = db.prepare('SELECT identifier,profile FROM users WHERE id=?').get(user.id)
            const saved = farmerProfile(account)
            const missing = ['name', 'barangay', 'farmLocation'].filter(field => typeof saved[field] !== 'string' || !saved[field].trim())
            const completion = Object.fromEntries(missing.map(field => [field, input.profileCompletion?.[field]]))
            const farmer = profile({ ...saved, ...completion })
            if (missing.length) db.prepare('UPDATE users SET profile=? WHERE id=?').run(JSON.stringify(farmer), user.id)
            let delivery
            if (input.pickup === 'Owner delivery') {
              delivery = { address: required(input.delivery?.address ?? farmer.farmLocation, 'delivery address', 250), landmark: optional(input.delivery?.landmark, 200), preferredTime: input.delivery?.preferredTime ?? 'Flexible' }
              if (!['Morning (8 AM–12 PM)', 'Afternoon (1–5 PM)', 'Flexible'].includes(delivery.preferredTime)) throw new AppError('Choose a preferred delivery time.')
            }
            const charges = rentalCharges(item, count, input.pickup)
            const at = new Date().toISOString()
            rental = { id: randomUUID(), equipmentId: item.id, equipmentSnapshot: item, startDate: input.startDate, endDate: input.endDate, pickup: input.pickup, farmer, farmerAccountId: user.id, delivery, notes: optional(input.notes), ...charges, status: 'Pending', createdAt: at, history: [{ id: randomUUID(), status: 'Pending', actor: 'Farmer', at }] }
            db.prepare('INSERT INTO rentals VALUES (?,?,?,?,?,?,?)').run(rental.id, user.id, item.id, rental.startDate, rental.endDate, rental.status, JSON.stringify(rental))
          } else if (method === 'PATCH' && /^\/api\/rentals\/[^/]+\/status$/.test(path)) {
            const record = getRental(path.split('/')[3], user)
            rental = record.rental
            const next = input.status
            if (!rentalTransitions[rental.status]?.includes(next)) throw new AppError('This rental cannot move to that status.', 409)
            if (['Confirmed', 'Cancelled'].includes(next) ? user.role !== 'Farmer' : user.role !== 'Admin') throw new AppError('This action is not available for this role.', 403)
            const reason = ['Rejected', 'Cancelled'].includes(next) ? required(input.reason, 'reason') : optional(input.reason)
            const note = optional(input.note)
            if (['Approved', 'Confirmed'].includes(next)) { days(rental.startDate, rental.endDate); availability(rental.equipmentId, rental.startDate, rental.endDate, rental.id) }
            const at = new Date().toISOString()
            if (next === 'Active' || next === 'Completed') {
              const pickup = next === 'Active'
              const equipment = getItem(record.equipment_id)
              const details = handoverDetails(record, user, equipment)
              if (pickup && !equipment.available) throw new AppError('This equipment is under maintenance. Resolve the issue before release.', 409)
              const check = inspection(input.check, {
                pickup, at, farmerName: details.farmer.name, administrator: details.administrator,
                administratorId: user.id, accessories: details.accessories,
              })
              if (pickup) rental.pickupCheck = check
              else {
                rental.returnCheck = check
                if (check.condition === 'Major damage') {
                  db.prepare('UPDATE equipment SET data=? WHERE id=?').run(JSON.stringify({ ...equipment, available: false }), equipment.id)
                }
              }
            }
            rental.status = next
            rental.history.push({ id: randomUUID(), status: next, actor: user.role, at, reason, note })
            db.prepare('UPDATE rentals SET status=?,data=? WHERE id=?').run(next, JSON.stringify(rental), rental.id)
          } else if (method === 'POST' && path === '/api/notifications/read') {
            if (!Array.isArray(input.ids) || input.ids.length > 1000) throw new AppError('Choose up to 1000 notifications.')
            for (const id of input.ids) db.prepare('INSERT OR IGNORE INTO notification_reads VALUES (?,?)').run(user.id, required(id, 'notification ID', 250))
          } else throw new AppError('API endpoint not found.', 404)
        })
        return reply(res, { state: state(db.prepare('SELECT * FROM users WHERE id=?').get(user.id)), ...(rental ? { rental } : {}) })
      }
      if (!staticDir || method !== 'GET') throw new AppError('Not found.', 404)
      const root = resolve(staticDir)
      let file = resolve(root, `.${decodeURIComponent(path)}`)
      if (!file.startsWith(`${root}${sep}`)) file = resolve(root, 'index.html')
      try { if (!(await stat(file)).isFile()) throw 0 } catch {
        if (extname(path)) throw new AppError('File not found.', 404)
        file = resolve(root, 'index.html')
      }
      const bytes = await readFile(file)
      res.writeHead(200, { 'Content-Type': `${mimeTypes[extname(file)] ?? 'application/octet-stream'}`, 'Content-Length': bytes.length })
      res.end(bytes)
    } catch (error) {
      if (!(error instanceof AppError)) console.error(error)
      if (!res.headersSent) reply(res, { error: error instanceof AppError ? error.message : 'The server could not complete this request.' }, error instanceof AppError ? error.status : 500)
      else res.end()
    }
  })
  return { server, db, close: () => new Promise((resolveClose, reject) => { server.close(error => { db.close(); error ? reject(error) : resolveClose() }); server.closeAllConnections() }) }
}
