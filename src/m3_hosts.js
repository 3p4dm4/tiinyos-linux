/* M3 — manage the device names in /etc/hosts from Device › Connection.
 *
 * Runs tools/setup_hosts.sh (installed by install.sh as
 * ~/.local/share/tiinyos-linux/setup_hosts.sh) and returns what it said:
 *   status(ip)   --status: one JSON line, nothing written (ip: the chosen
 *                address; without it the script looks on the USB link)
 *   preview(ip)  --dry-run: the diff Apply would make
 *   apply(ip)    write/update the managed block (the script asks for the
 *                password through the desktop's dialog, pkexec, when needed)
 *   remove()     --remove: drop the managed block
 * Lines added by hand are never edited (the script's rule).
 *
 * Security: execFile with an argument array (no shell); the only input, the
 * IP, must be a dotted IPv4 before anything runs. No Electron here. */
'use strict';
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const OUT_MAX = 2000;

function script() {
  return process.env.TIINY_SETUP_HOSTS
    || path.join(os.homedir(), '.local', 'share', 'tiinyos-linux', 'setup_hosts.sh');
}

function validIp(ip) { return typeof ip === 'string' && IPV4.test(ip); }

/* Run the script; resolves { ok, code, out } and never rejects. */
function run(args, timeoutMs) {
  return new Promise((resolve) => {
    const file = script();
    if (!fs.existsSync(file)) {
      resolve({ ok: false, code: 127, out: `setup_hosts.sh not found at ${file}: run ./install.sh again.` });
      return;
    }
    execFile('bash', [file, ...args], { timeout: timeoutMs, env: process.env, maxBuffer: 1 << 20 },
      (err, stdout, stderr) => {
        const code = err ? (typeof err.code === 'number' ? err.code : 1) : 0;
        let out = `${stdout || ''}${stderr || ''}`.trim();
        if (err && err.killed) out = `${out}\nstopped after ${Math.round(timeoutMs / 1000)} s`.trim();
        if (out.length > OUT_MAX) out = '…' + out.slice(-OUT_MAX);
        resolve({ ok: code === 0, code, out });
      });
  });
}

const ipArgs = (ip) => (ip ? ['--ip', ip] : []);
const badIp = (ip) => ({ ok: false, code: 1, out: `Not an IPv4 address: ${String(ip).slice(0, 40)}` });

async function status(ip) {
  if (ip && !validIp(ip)) return badIp(ip);
  const r = await run(['--status', ...ipArgs(ip)], 15000);
  if (!r.ok) return { ok: false, code: r.code, out: r.out };
  try {
    const line = r.out.split('\n').filter((l) => l.startsWith('{')).pop();
    return { ok: true, code: 0, status: JSON.parse(line) };
  } catch {
    return { ok: false, code: 1, out: r.out };
  }
}

async function preview(ip) {
  if (ip && !validIp(ip)) return badIp(ip);
  return run(['--dry-run', ...ipArgs(ip)], 15000);
}

async function apply(ip) {
  if (ip && !validIp(ip)) return badIp(ip);
  return run(ipArgs(ip), 120000); // the password dialog may stay open a while
}

async function remove() {
  return run(['--remove'], 120000);
}

module.exports = { status, preview, apply, remove, validIp, script };
