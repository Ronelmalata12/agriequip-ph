import { resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { loadEnvFile } from 'node:process'
import { createApplication } from './app.mjs'

if (existsSync('.env')) loadEnvFile('.env')
const production = process.argv.includes('--production')
const databasePath = resolve(process.env.DATABASE_PATH || 'data/agriequip.sqlite')
let adminPassword = process.env.ADMIN_PASSWORD
if (adminPassword === 'replace-with-a-long-private-password') throw new Error('Choose your own private ADMIN_PASSWORD in .env before starting the server.')
// Development bootstrap only. This password is never shipped to the browser or source control.
if (!production && !adminPassword && !existsSync(databasePath)) {
  adminPassword = randomBytes(16).toString('base64url')
  console.log(`First administrator: ${process.env.ADMIN_EMAIL || 'admin@agriequip.ph'}\nTemporary password: ${adminPassword}\nSave this password; it is shown only when the database is first created.`)
}
const app = createApplication({ databasePath, adminEmail: process.env.ADMIN_EMAIL, adminPassword, secureCookies: process.env.COOKIE_SECURE === 'true', appOrigin: process.env.APP_ORIGIN || '', staticDir: production ? resolve('dist') : '' })
const port = Number(process.env.PORT || 3001)
app.server.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`AgriEquip backend: http://${process.env.HOST || '127.0.0.1'}:${port}`))
app.server.on('error', error => { console.error(error.message); process.exitCode = 1; app.db.close() })
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { await app.close(); process.exit() })
