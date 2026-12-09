/* M3 — device HTTP client (auth + JSON verbs). Single place that knows the
 * device base URL and where the auth key lives. Used by m3_bench/m3_performance. */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

/* Base URLs. Overridable via env TIINY_BASE so tests can point both at the fake
 * device (tests/fake_pocket.py) on localhost; when unset the real device names
 * are used and behaviour is unchanged. One URL serves both roles in the fake. */
const BASE = process.env.TIINY_BASE || 'http://api.tiiny';
const P8800 = process.env.TIINY_BASE || 'http://p8800.api.tiiny';
// Discovery metadata (device.json) answers on port 39218 of the device, no auth
// (pcsvr-rs/README.md "device.json"); api.tiiny resolves to the device.
const DISCOVERY = process.env.TIINY_BASE || 'http://api.tiiny:39218';

/* Device auth key: the `tiiny` CLI's config if it is logged in, otherwise the
 * key the signed-in TiinyOS 1.1 app handed to the PC service (kept in memory
 * by tools/patch_v11.py as globalThis.__m3AuthKey — never on disk). Without
 * either, every device endpoint the extras use answers 401: a machine with only
 * the app (no CLI) used to show the Device window and the indicator as broken. */
function authKey() {
  try {
    const cfg = JSON.parse(fs.readFileSync(
      path.join(os.homedir(), '.local/tiiny/config.json'), 'utf8'));
    const k = cfg.account && cfg.account.authKey;
    if (k) return k;
  } catch { /* no CLI config: fall through to the app's key */ }
  const fromApp = globalThis.__m3AuthKey;
  return typeof fromApp === 'string' ? fromApp : '';
}

function hdr(k, json) {
  return { ...(k ? { Authorization: 'Bearer ' + k } : {}), ...(json ? { 'Content-Type': 'application/json' } : {}) };
}

async function jget(url, timeoutMs = 8000) {
  const r = await fetch(url, { headers: hdr(authKey()), signal: AbortSignal.timeout(timeoutMs) });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return r.json();
}

async function jpost(url, body, timeoutMs = 60000) {
  const r = await fetch(url, {
    method: 'POST',
    headers: hdr(authKey(), true),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text().catch(() => '')).slice(0, 200)}`);
  return r.json();
}

async function jdelete(url, timeoutMs = 60000) {
  const r = await fetch(url, {
    method: 'DELETE',
    headers: hdr(authKey()),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text().catch(() => '')).slice(0, 200)}`);
  return r.json();
}

/* Device OS 0.1.58 (seen 2026-11-27) dropped GET /api/v1/sys/status (404).
 * The same numbers now come from three places: CPU % and RAM % with the NPU
 * in /api/v1/npu/status, disk in /api/v1/sys/storage, memory bytes and core
 * count in hardware-upgrade /api/v2/metrics. composeSysStatus rebuilds the
 * old sys/status shape the Device window reads (cpu, memory, npus[0], disk)
 * from whichever of those answered; a missing source leaves its part out. */
function composeSysStatus(npu, storage, metrics) {
  const sys = (metrics && metrics.data && metrics.data.system) || {};
  const dev = (npu && Array.isArray(npu.devices) && npu.devices[0]) || null;
  const disk = (storage && storage.data) || null;
  const out = { source: 'composed' };
  const cpuPct = npu && npu.cpu ? npu.cpu.total_percent : undefined;
  if (cpuPct != null || sys.cpu_cores) {
    out.cpu = { total_percent: cpuPct, cores: sys.cpu_cores || undefined };
  }
  const memPct = npu && npu.memory ? npu.memory.usage_percent : undefined;
  if (memPct != null || sys.memory_total_bytes) {
    const total = sys.memory_total_bytes;
    const avail = sys.memory_available_bytes;
    out.memory = {
      usage_percent: memPct != null ? memPct : (total && avail != null ? ((total - avail) / total) * 100 : undefined),
      total_bytes: total,
      used_bytes: total && avail != null ? total - avail : undefined,
    };
  }
  if (dev) {
    out.npus = [{ utilization_percent: dev.util_percent, memory_used_mb: dev.mem_used_mb, memory_total_mb: dev.mem_total_mb }];
  }
  if (disk && disk.total_bytes) out.disk = { total_bytes: disk.total_bytes, used_bytes: disk.used_bytes };
  return out;
}

/* sys/status when the device still has it, else the composed equivalent. */
async function sysStatus() {
  try {
    return await jget(`${P8800}/api/v1/sys/status`);
  } catch (e) {
    if (!/HTTP 404/.test(String(e && e.message))) throw e;
  }
  const HU = process.env.TIINY_BASE || 'http://hardware-upgrade.api.tiiny';
  const [npu, storage, metrics] = await Promise.all([
    jget(`${P8800}/api/v1/npu/status`).catch(() => null),
    jget(`${BASE}/api/v1/sys/storage`).catch(() => null),
    jget(`${HU}/api/v2/metrics`).catch(() => null),
  ]);
  if (!npu && !storage && !metrics) throw new Error('device unreachable');
  return composeSysStatus(npu, storage, metrics);
}

/* The device's own name, from device.json (key verified on a device:
 * `device_name`; the same aliases as pcsvr-rs identity_from). No auth key is
 * sent: discovery does not need it. Throws when the device does not answer. */
async function deviceInfo(timeoutMs = 4000) {
  const r = await fetch(`${DISCOVERY}/device.json`, { signal: AbortSignal.timeout(timeoutMs) });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${DISCOVERY}/device.json`);
  const d = await r.json();
  const name = [d.device_name, d.name, d.friendly_name]
    .find((v) => typeof v === 'string' && v.trim());
  return { name: name ? name.trim().slice(0, 64) : '' };
}

module.exports = { BASE, P8800, DISCOVERY, authKey, deviceInfo, jget, jpost, jdelete, composeSysStatus, sysStatus };
