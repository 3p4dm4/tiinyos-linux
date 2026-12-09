/* M3 — web apps of the Pocket: main-process client, no UI of any kind.
 *
 * The vendor exposes the web apps only inside the App Store MinApp. On Linux we
 * need the same verbs without a window, so every future surface (our own window,
 * a MinApp, a plugin) reuses this one client instead of re-deriving the protocol.
 *
 * Protocol OBSERVED 2026-11-17 in the TiinyOS 1.0.3 renderer
 * (out/renderer/js/AppStoreService.*.js, functions Bo/zo/la/oa) and replayed
 * read-only against the device:
 *   - base            http://agent-services.api.tiiny (vhost, lives in /etc/hosts)
 *   - service id      catalog app_id trimmed, lowercased, without the "wa-" prefix
 *   - start           POST /api/services/{id}/start/stream
 *                     (Accept: application/json, text/event-stream; the payload
 *                     format of the stream was never observed, so events are
 *                     parsed generically and carry no invented semantics)
 *   - ready           poll GET /api/services until that id reports "running"
 *   - stop            POST /api/services/{id}/stop
 *   - the app itself  http://{id}.agent.tiiny.local/ on port 80, routed by the
 *                     device reverse proxy on the Host name (measured: known
 *                     name + stopped container -> 502, unknown name -> 404)
 * NOT used: /api/v1/webapp/{start,stop,running} — live test 17/11 started the
 * container (ready in 16 s) and the device stopped it again a few seconds later.
 *
 * Security: the authKey comes from m3_device and is never logged. /api/services
 * answers with the docker compose of every service and that YAML carries a
 * default API key, so installed() copies out id/name/status only and every
 * string that can reach a caller goes through sanitize().
 *
 * All I/O is injectable (opts) so the logic is testable with plain node:
 * fetch, request (raw HTTP probe), sleep, now, authKey. */
'use strict';
const http = require('http');
const { authKey } = require('./m3_device');

const BASE = process.env.TIINY_WEBAPPS_BASE || 'http://agent-services.api.tiiny';
const APP_DOMAIN = 'agent.tiiny.local';
// Where the health probe opens the TCP connection. `<id>.agent.tiiny.local` is
// NOT resolvable on Linux (no /etc/hosts entry), and fetch forbids a custom Host
// header, so we dial a vhost that IS resolvable and set Host by hand — the
// device routes on the name. Measured: same answers as dialing the IP directly.
const PROBE_ADDR = process.env.TIINY_WEBAPPS_PROBE_ADDR || 'agent-services.api.tiiny';
const PROBE_PORT = Number(process.env.TIINY_WEBAPPS_PROBE_PORT || 80);
const PROBE_TIMEOUT_MS = 5000;

const TIMEOUT_MS = 90000; // vendor: poll every 3 s for at most 90 s
const POLL_MS = 3000;
const HEALTH_TRIES = 4;
const HEALTH_POLL_MS = 2000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Date.now();

const DEFAULTS = { base: BASE, authKey, fetch: (u, i) => globalThis.fetch(u, i), request: httpProbe, sleep, now, probeAddr: PROBE_ADDR, probePort: PROBE_PORT, probeTimeoutMs: PROBE_TIMEOUT_MS };
const use = (o = {}) => ({ ...DEFAULTS, ...o });

function normalizeId(appId) {
  const s = String(appId == null ? '' : appId).trim().toLowerCase();
  return s.startsWith('wa-') ? s.slice(3) : s;
}

// The URL a human (or a webview) opens. Reachable only where the name resolves;
// on Linux it does not, so checks from this process go through httpProbe instead.
const appUrl = (id) => `http://${normalizeId(id)}.${APP_DOMAIN}/`;
const vhost = (id) => `${normalizeId(id)}.${APP_DOMAIN}`;
const isUpStatus = (s) => s >= 200 && s < 400; // 404 = unknown vhost, 502 = container down

// Error strings leave this process and can end up in a UI or a log: cut them
// short and mask anything that has the shape of a credential.
function sanitize(value, max = 200) {
  return String(value == null ? '' : value)
    .replace(/Bearer\s+\S+/gi, 'Bearer ***')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '***')
    .replace(/\b[0-9a-f]{24,}\b/gi, '***')
    .replace(/\b[A-Za-z0-9+/_-]{32,}={0,2}\b/g, '***')
    .replace(/([A-Za-z0-9_]*(?:key|token|secret|passwd|password)[A-Za-z0-9_]*\s*[:=]\s*)\S+/gi, '$1***')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

const textOf = (res) => Promise.resolve(res.text && res.text()).then((t) => t, () => '');

// One verb for the whole module: Bearer auth, human error when the device is
// unreachable, response returned raw so callers decide about status/body.
async function call(pathname, { d, method = 'GET', accept, timeoutMs = 15000 }) {
  const key = d.authKey();
  if (!key) throw new Error('Tiiny authKey not found in ~/.local/tiiny/config.json — cannot talk to the device');
  const headers = { Authorization: 'Bearer ' + key };
  if (accept) headers.Accept = accept;
  let res;
  try {
    res = await d.fetch(d.base + pathname, { method, headers, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    throw new Error(`device not reachable at ${d.base}: ${sanitize(e && e.message)}`);
  }
  return res;
}

// Raw GET with a hand-written Host header (fetch refuses one). Resolves to the
// status code; rejects on connection errors and timeouts.
function httpProbe({ addr, port, hostHeader, path = '/', timeoutMs = PROBE_TIMEOUT_MS }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: addr, port, path, method: 'GET', headers: { Host: hostHeader }, timeout: timeoutMs },
      (res) => { res.resume(); resolve(res.statusCode); });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error(`no answer from ${hostHeader} within ${timeoutMs} ms`)));
    req.end();
  });
}

// One stream line -> one event, or null when the line carries no payload. The
// payload format was never observed: valid JSON becomes the parsed value,
// anything else the raw string. No field names assumed, nothing dropped.
function parseEvent(line) {
  const s = String(line == null ? '' : line).replace(/\r$/, '').trim();
  if (!s.startsWith('data:')) return null;
  const payload = s.slice(5).trim();
  if (!payload) return null;
  try { return JSON.parse(payload); } catch { return payload; }
}

async function consumeStream(res, onEvent) {
  const push = (line) => { const ev = parseEvent(line); if (ev !== null) onEvent(ev); };
  if (!res.body) { String(await textOf(res)).split('\n').forEach(push); return; }
  let buf = '';
  for await (const chunk of res.body) {
    buf += Buffer.from(chunk).toString('utf8');
    let i;
    while ((i = buf.indexOf('\n')) >= 0) { push(buf.slice(0, i)); buf = buf.slice(i + 1); }
  }
  if (buf) push(buf); // last line without a trailing newline
}

// A "web" platform is browser-typed or untyped (measured: wa-tiinyvisuals has no
// app_type at all). Anything else under name "web" is not something we can open.
function isWebPlatform(p) {
  const t = p && p.app_type;
  return !!p && p.name === 'web' && (t === undefined || t === null || t === '' || t === 'browser');
}

async function catalog(opts = {}) {
  const d = use(opts);
  const res = await call('/api/services/apps/metadata', { d });
  if (!res.ok) throw new Error(`cannot read the app catalog: HTTP ${res.status} ${sanitize(await textOf(res))}`);
  const j = await res.json();
  const out = [];
  for (const a of (j && j.app) || []) {
    const p = (a.platforms || []).find(isWebPlatform);
    if (!p) continue;
    out.push({ appId: a.app_id, id: normalizeId(a.app_id), name: a.app_name, desc: a.app_desc, icon: a.icon, version: p.app_version, size: p.app_size });
  }
  return out;
}

// Deliberately narrow: the raw item carries compose_file and env_file, and the
// compose YAML ships a default API key. Nothing else is copied out.
async function installed(opts = {}) {
  const d = use(opts);
  const res = await call('/api/services', { d });
  if (!res.ok) throw new Error(`cannot read the installed services: HTTP ${res.status} ${sanitize(await textOf(res))}`);
  const j = await res.json();
  const list = Array.isArray(j) ? j : (j && j.services) || [];
  return list.map((s) => ({ id: normalizeId(s.id), name: s.name, status: String(s.status == null ? '' : s.status).trim().toLowerCase() }));
}

const findService = async (id, d) => (await installed(d)).find((s) => s.id === id) || null;

// One health attempt -> { status, error }. status 0 means "never answered":
// that is the only failure mode we can tell apart from a container that answers
// with an error of its own (502), and the reason is kept for the human message.
const probe = async (id, d) => {
  try {
    return { status: await d.request({ addr: d.probeAddr, port: d.probePort, hostHeader: vhost(id), timeoutMs: d.probeTimeoutMs }) };
  } catch (e) {
    return { status: 0, error: sanitize(e && e.message) || 'no answer' };
  }
};

// Vendor semantics: the service is usable when /api/services says "running".
async function waitRunning(id, d, { deadline, pollMs, timeoutMs }) {
  for (;;) {
    const svc = await findService(id, d);
    const status = svc ? (svc.status || 'unknown') : 'not-installed';
    if (status === 'running') return status;
    if (d.now() + pollMs > deadline) throw new Error(`"${id}" did not reach status "running" within ${timeoutMs} ms (last status: ${status})`);
    await d.sleep(pollMs);
  }
}

// Container running, web UI possibly still booting: a few short attempts, and
// 2xx/3xx on / is the only signal we trust. Reported, never thrown — as far as
// the device is concerned the app is up; the caller decides what to show.
async function waitServing(id, d, { deadline, tries, pollMs }) {
  for (let i = 0; i < tries; i++) {
    if (i) await d.sleep(pollMs);
    if (isUpStatus((await probe(id, d)).status)) return true;
    if (d.now() + pollMs > deadline) break;
  }
  return false;
}

async function start(appId, opts = {}) {
  const d = use(opts);
  const id = normalizeId(appId);
  const timeoutMs = opts.timeoutMs == null ? TIMEOUT_MS : opts.timeoutMs;
  const pollMs = opts.pollMs == null ? POLL_MS : opts.pollMs;
  const onEvent = typeof opts.onEvent === 'function' ? opts.onEvent : () => {};
  if (pollMs <= 0 || timeoutMs <= 0) throw new Error('timeoutMs and pollMs must be > 0');
  const t0 = d.now();
  const deadline = t0 + timeoutMs;

  if (!(await findService(id, d))) throw new Error(`"${appId}" is not installed on the device — install it from the App Store first`);

  // 1. ask for the start and drain the stream (its payload format is unknown:
  // we forward events, we do not read them)
  const res = await call(`/api/services/${id}/start/stream`, { d, method: 'POST', accept: 'application/json, text/event-stream', timeoutMs });
  if (!res.ok) throw new Error(`the device refused to start "${id}": HTTP ${res.status} ${sanitize(await textOf(res))}`);
  await consumeStream(res, onEvent);

  // 2. wait until the device calls it running, 3. until it actually serves
  await waitRunning(id, d, { deadline, pollMs, timeoutMs });
  const ready = await waitServing(id, d, {
    deadline,
    tries: opts.healthTries == null ? HEALTH_TRIES : opts.healthTries,
    pollMs: opts.healthPollMs == null ? HEALTH_POLL_MS : opts.healthPollMs,
  });
  return { url: appUrl(id), tookMs: d.now() - t0, ready };
}

// Idempotent: "already stopped" is success. A refusal is re-read as a status
// instead of trusted, because the device errors when asked to stop what is not
// running — and that is exactly the answer we are asked to swallow. No status is
// reported here: right after a successful stop the device may still say running,
// and an unverified claim is worse than none (call installed() to see the truth).
async function stop(appId, opts = {}) {
  const d = use(opts);
  const id = normalizeId(appId);
  const res = await call(`/api/services/${id}/stop`, { d, method: 'POST' });
  if (res.ok) return { id, ok: true };
  const svc = await findService(id, d).catch(() => null);
  const status = svc ? (svc.status || 'unknown') : 'not-installed';
  if (status !== 'running') return { id, ok: true, status };
  throw new Error(`the device refused to stop "${id}": HTTP ${res.status} ${sanitize(await textOf(res))}`);
}

async function health(id, opts = {}) {
  const d = use(opts);
  const { status, error } = await probe(id, d);
  return error ? { up: false, status, error } : { up: isUpStatus(status), status };
}

const isUp = async (id, opts = {}) => (await health(id, opts)).up;

module.exports = { BASE, APP_DOMAIN, normalizeId, appUrl, isWebPlatform, parseEvent, sanitize, catalog, installed, start, stop, health, isUp };
