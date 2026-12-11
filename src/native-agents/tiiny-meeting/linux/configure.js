// tiinyos-linux: hand the Pocket's key to Tiiny Meeting, as TiinyOS does on
// macOS: a one-time file the app reads at start from
// <Electron appData>/tiiny-ai/companion-bootstrap/tiiny-meeting.json.
// On Linux Electron's appData is $XDG_CONFIG_HOME, or ~/.config.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const crypto = require('node:crypto')

const key = String(process.env.TIINY_AUTH_KEY || '').trim()
if (!key || /[\r\n\0]/.test(key)) throw new Error('Tiiny API key is unavailable')
const pcId = String(process.env.TIINY_PC_ID || '').trim()
if (pcId && /[\r\n\0]/.test(pcId)) throw new Error('Invalid pc_id')
const bootstrap = JSON.parse(process.env.TIINY_INTEGRATION_CONFIG || '{}').bootstrap || {}
const appId = String(bootstrap.app_id || '').trim()
const ttlDays = Number(bootstrap.ttl_days || 7)
if (appId !== 'tiiny-meeting' || !Number.isFinite(ttlDays) || ttlDays <= 0 || ttlDays > 365) {
  throw new Error('Invalid integration bootstrap config')
}
const tiinyOsVersion = process.env.TIINY_OS_VERSION

const configHome = process.env.XDG_CONFIG_HOME && path.isAbsolute(process.env.XDG_CONFIG_HOME)
  ? process.env.XDG_CONFIG_HOME
  : path.join(os.homedir(), '.config')
const dir = path.join(configHome, 'tiiny-ai', 'companion-bootstrap')
fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
const now = Date.now()
const payload = {
  version: 1,
  appId,
  handoffId: crypto.randomUUID(),
  apiKey: key,
  ...(pcId ? { pcId } : {}),
  ...(tiinyOsVersion ? { tiinyOsVersion } : {}),
  createdAt: now,
  expiresAt: now + ttlDays * 24 * 60 * 60 * 1000,
}
const temporary = path.join(dir, `.${payload.handoffId}.tmp`)
const handle = fs.openSync(temporary, 'wx', 0o600)
try {
  try { fs.writeFileSync(handle, JSON.stringify(payload)) } finally { fs.closeSync(handle) }
  fs.renameSync(temporary, path.join(dir, 'tiiny-meeting.json'))
} finally {
  fs.rmSync(temporary, { force: true })
}
