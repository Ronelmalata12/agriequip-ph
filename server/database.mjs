import { DatabaseSync } from 'node:sqlite'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { equipment } from '../src/data/equipment.ts'

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`
}
export function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':')
  return timingSafeEqual(Buffer.from(hash, 'hex'), scryptSync(password, salt, 64))
}
export function isDemonstrationDatabase(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='agriequip_demonstration_v1'").get())
}

export function openDatabase(path, { seedCatalog = true } = {}) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, identifier TEXT UNIQUE NOT NULL, role TEXT NOT NULL CHECK(role IN ('Admin','Farmer')), password_hash TEXT NOT NULL, profile TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS owners (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS equipment (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS rentals (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), equipment_id TEXT NOT NULL REFERENCES equipment(id), start_date TEXT NOT NULL, end_date TEXT NOT NULL, status TEXT NOT NULL, data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS rentals_user ON rentals(user_id);
    CREATE INDEX IF NOT EXISTS rentals_dates ON rentals(equipment_id, status, start_date, end_date);
    CREATE TABLE IF NOT EXISTS notification_reads (user_id TEXT NOT NULL REFERENCES users(id), notification_id TEXT NOT NULL, PRIMARY KEY(user_id, notification_id));
    CREATE TABLE IF NOT EXISTS images (id TEXT PRIMARY KEY, mime TEXT NOT NULL, bytes BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS metadata (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL);
    INSERT OR IGNORE INTO metadata VALUES (1,0);`)
  // Only seed a new database. Never overwrite an admin's edited listings on restart.
  if (seedCatalog && !isDemonstrationDatabase(db) && !db.prepare('SELECT id FROM equipment LIMIT 1').get()) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const names = [...new Set(equipment.map(item => item.owner))]
      for (const [index, name] of names.entries()) {
        const owner = { id: `owner-${index + 1}`, name, kind: name.includes('Cooperative') ? 'Cooperative' : 'Equipment owner', contactPerson: '', phone: '', location: equipment.find(item => item.owner === name).location, notes: 'Fictional sample record.' }
        db.prepare('INSERT INTO owners VALUES (?,?)').run(owner.id, JSON.stringify(owner))
      }
      for (const item of equipment) db.prepare('INSERT INTO equipment VALUES (?,?)').run(item.id, JSON.stringify({ ...item, ownerId: `owner-${names.indexOf(item.owner) + 1}` }))
      db.exec('COMMIT')
    } catch (error) { db.exec('ROLLBACK'); db.close(); throw error }
  }
  return db
}
