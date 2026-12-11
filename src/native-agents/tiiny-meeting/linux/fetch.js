// tiinyos-linux: download one pinned release file and check it.
// Usage: fetch.js <https URL> <size in bytes> <sha256> <destination>
// Only GitHub release downloads; the file is kept only if size and SHA-256
// match, otherwise nothing is left behind.
'use strict'
const fs = require('node:fs')
const crypto = require('node:crypto')

async function main([url, size, sha256, dest]) {
  const expected = Number(size)
  if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/download\//.test(url || '')) throw new Error('URL not allowed')
  if (!Number.isSafeInteger(expected) || expected <= 0 || !/^[0-9a-f]{64}$/.test(sha256 || '') || !dest) throw new Error('Invalid arguments')
  const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20 * 60 * 1000) })
  if (!response.ok || !response.body) throw new Error(`Download failed: HTTP ${response.status}`)
  const partial = `${dest}.part`
  const out = fs.openSync(partial, 'w', 0o600)
  const hash = crypto.createHash('sha256')
  let received = 0
  try {
    for await (const chunk of response.body) {
      received += chunk.length
      if (received > expected) throw new Error('Download larger than expected')
      hash.update(chunk)
      fs.writeSync(out, chunk)
    }
  } finally {
    fs.closeSync(out)
  }
  if (received !== expected || hash.digest('hex') !== sha256) {
    fs.rmSync(partial, { force: true })
    throw new Error('Downloaded file does not match its pinned size and SHA-256')
  }
  fs.renameSync(partial, dest)
}

main(process.argv.slice(2)).catch((error) => {
  try { fs.rmSync(`${process.argv[5]}.part`, { force: true }) } catch {}
  console.error(String(error && error.message || error).slice(0, 300))
  process.exit(1)
})
