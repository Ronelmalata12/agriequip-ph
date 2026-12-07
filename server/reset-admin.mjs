// Deliberate, local administrator recovery. No public password-reset endpoint.
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadEnvFile } from 'node:process'
import { openDatabase, hashPassword } from './database.mjs'
if (existsSync('.env')) loadEnvFile('.env')
const password = process.env.ADMIN_PASSWORD
if (!password || password.length < 8 || password.length > 128 || password === 'replace-with-a-long-private-password') throw new Error('Set a private ADMIN_PASSWORD in .env (8–128 characters) first.')
const path = resolve(process.env.DATABASE_PATH || 'data/agriequip.sqlite')
if (!existsSync(path)) throw new Error('Start the app once to create its database before resetting an account.')
const db = openDatabase(path)
try {
  const admin = db.prepare("SELECT id FROM users WHERE role='Admin' AND identifier=?").get((process.env.ADMIN_EMAIL || 'admin@agriequip.ph').trim().toLowerCase())
  if (!admin) throw new Error('Administrator not found. Check ADMIN_EMAIL.')
  db.exec('BEGIN IMMEDIATE')
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(password), admin.id)
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(admin.id)
  db.exec('COMMIT')
  console.log('Administrator password updated. Previous admin sessions have been revoked.')
} finally { db.close() }
