import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createApplication } from './app.mjs'
import { isDemonstrationDatabase } from './database.mjs'
import { clearDemonstrationData, seedDemonstrationData } from './demo-data.mjs'

const [command, ...options] = process.argv.slice(2)
const reset = options.includes('--reset')
const databasePath = resolve('data/agriequip-demo.sqlite')
const credentialsPath = resolve('data/agriequip-demo-accounts.txt')
const origin = 'http://127.0.0.1:3002'

function ensureDemoDatabase() {
  if (!existsSync(databasePath)) throw new Error('Run npm run demo:seed first.')
  const db = new DatabaseSync(databasePath, { readOnly: true })
  try {
    if (!isDemonstrationDatabase(db)) throw new Error('This database is not marked as an AgriEquip demonstration database.')
  } finally {
    db.close()
  }
}

try {
  if (options.length > 1 || (options.length && !(command === 'seed' && reset))) throw new Error('Usage: demo:seed [--reset], demo:start, or demo:clear.')
  if (command === 'seed') {
    const accounts = seedDemonstrationData(databasePath, { reset })
    if (accounts) {
      const contents = ['AgriEquip PH demonstration accounts (fictional)', 'Local demonstration: ' + origin, '',
        ...accounts.map(({ name, login, password }) => name + '\n  Sign-in: ' + login + '\n  Password: ' + password), '',
      ].join('\n\n')
      writeFileSync(credentialsPath, contents, { mode: 0o600 })
      console.log('Demonstration data saved. Account details: ' + credentialsPath)
    } else console.log('Demonstration database already exists. Use npm run demo:seed -- --reset to refresh dates and accounts.')
  } else if (command === 'clear') {
    ensureDemoDatabase()
    clearDemonstrationData(databasePath)
    rmSync(credentialsPath, { force: true })
    console.log('Cleared the demonstration database and account details.')
  } else if (command === 'start') {
    ensureDemoDatabase()
    if (!existsSync(credentialsPath) || !readFileSync(credentialsPath, 'utf8').trim()) throw new Error('Run npm run demo:seed -- --reset to prepare demonstration accounts.')
    if (!existsSync('dist/index.html')) throw new Error('Run npm run build first.')
    const app = createApplication({ databasePath, allowDemonstrationData: true, staticDir: resolve('dist') })
    app.server.on('error', error => { app.db.close(); console.error(error.message); process.exitCode = 1 })
    app.server.listen(3002, '127.0.0.1', () => console.log('AgriEquip PH demonstration: ' + origin))
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { void app.close() })
  } else throw new Error('Choose npm run demo:seed, npm run demo:start, or npm run demo:clear.')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
