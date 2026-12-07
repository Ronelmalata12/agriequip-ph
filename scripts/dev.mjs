import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { loadEnvFile } from 'node:process'
if (existsSync('.env')) loadEnvFile('.env')
const api = spawn(process.execPath, ['server/index.mjs'], { stdio: 'inherit', env: process.env })
const web = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--configLoader', 'runner', ...process.argv.slice(2)], { stdio: 'inherit', env: process.env })
let stopping = false
function stop(code = 0) { if (stopping) return; stopping = true; api.kill(); web.kill(); process.exitCode = code }
api.on('exit', code => stop(code ?? 0)); web.on('exit', code => stop(code ?? 0))
api.on('error', error => { console.error(error); stop(1) }); web.on('error', error => { console.error(error); stop(1) })
process.on('SIGINT', () => stop()); process.on('SIGTERM', () => stop())
