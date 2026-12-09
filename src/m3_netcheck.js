/* M3 — Connection check: do the device names the TiinyOS app uses resolve to
 * the Pocket, and does each one answer?
 *
 * The app reaches the device only through fixed host names (*.api.tiiny); on
 * Linux they come from /etc/hosts (docs/network.md). A missing or stale line
 * shows up as a feature that silently does nothing, so this reads, for every
 * name: where it resolves (and whether /etc/hosts has it), and the HTTP status
 * of a plain GET / (no auth key is sent). Each name gets one verdict and one
 * remedy in plain words.
 *
 * Agent-store web apps (n8n, Open WebUI, Odysseus, …) open at
 * <id>.agent.tiiny.local, a name the device answers by Host header on port 80
 * but that Linux cannot resolve on its own: agentNames() lists the installed
 * apps and their names are appended as extra rows (and written to
 * ~/.config/tiinyos-linux/agent-hosts for tools/setup_hosts.sh).
 *
 * No Electron here; lookup, probe, the hosts file and the agent list are
 * injectable so tests run without a network. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const dns = require('dns');
const http = require('http');

// Every device name in the official bundle (14), same list as docs/network.md.
const HOSTS = [
  'api.tiiny', 'auth.api.tiiny', 'wifi.api.tiiny', 'kb.api.tiiny', 'chat-history.api.tiiny',
  'tts.api.tiiny', 'p8800.api.tiiny', 'openai.api.tiiny', 'connector.api.tiiny',
  'backup.managed.tiiny', 'agent-services.api.tiiny', 'hardware-upgrade.api.tiiny',
  'anthropic.api.tiiny', 'ollama.api.tiiny',
];

/* /etc/hosts text -> Map(name -> address); the first line naming a host wins,
 * as in glibc. Comments and blank lines are skipped. */
function parseHosts(text) {
  const map = new Map();
  for (const raw of String(text || '').split('\n')) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const [addr, ...names] = line.split(/\s+/);
    for (const n of names) if (!map.has(n.toLowerCase())) map.set(n.toLowerCase(), addr);
  }
  return map;
}

const lookup4 = (host) => dns.promises.lookup(host, { family: 4 }).then((r) => r.address);

// Installed agent-store apps come from here (device answers by name, docs/agent-store.md).
const AGENT_SERVICES = (process.env.TIINY_BASE || 'http://agent-services.api.tiiny') + '/api/services';
// A usable app id: lowercase, starts alnum, letters/digits/hyphen, <= 63 chars.
const VALID_AGENT_ID = /^[a-z0-9][a-z0-9-]{0,62}$/;

/* Default JSON GET with the device Bearer key (never logged) and a short
 * timeout; throws on any non-2xx so the caller can fall back to []. */
async function defaultFetchJson(url) {
  return require('./m3_device').jget(url, 4000);
}

// Path of the agent-hosts file setup_hosts.sh reads; env override for tests.
function agentHostsFile() {
  return process.env.TIINY_AGENT_HOSTS_FILE
    || path.join(os.homedir(), '.config', 'tiinyos-linux', 'agent-hosts');
}

/* Write the resolved names (one per line, trailing newline) to the agent-hosts
 * file, only when the content changed. Best effort: any failure is ignored. */
function writeAgentHosts(names) {
  try {
    const file = agentHostsFile();
    const content = names.length ? names.join('\n') + '\n' : '';
    let prev = null;
    try { prev = fs.readFileSync(file, 'utf8'); } catch { /* no file yet */ }
    if (prev === content) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, { mode: 0o644 });
    try { fs.chmodSync(file, 0o644); } catch { /* best effort */ }
  } catch { /* failure to write is ignored */ }
}

/* The agent-store web apps installed on the Pocket, as <id>.agent.tiiny.local
 * names (unique, sorted). deps.fetchJson(url) injects the JSON GET for tests.
 * On any error (no key, device off) returns []. On success writes the names to
 * the agent-hosts file (see writeAgentHosts). */
async function agentNames(deps = {}) {
  const getJson = deps.fetchJson || defaultFetchJson;
  let data;
  try { data = await getJson(AGENT_SERVICES); } catch { return []; }
  if (!Array.isArray(data)) return [];
  const ids = new Set();
  for (const item of data) {
    const id = item && typeof item.id === 'string' ? item.id : '';
    if (VALID_AGENT_ID.test(id)) ids.add(id);
  }
  const names = [...ids].sort().map((id) => `${id}.agent.tiiny.local`);
  writeAgentHosts(names);
  return names;
}

/* GET http://<host>/ -> HTTP status, or throws with a short code
 * (ECONNREFUSED, EHOSTUNREACH, TIMEOUT, …). */
function probe(host, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host, path: '/', timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'TIMEOUT' })));
    req.on('error', reject);
  });
}

const SERVICE_DOWN = new Set([502, 503, 504]);

/* One verdict per name. deviceIp = where api.tiiny resolves (the address the
 * rest should share), or null when api.tiiny itself does not resolve. An agent
 * row (isAgent) treats a 502/503/504 as "installed but stopped", not a fault. */
function verdict(r, deviceIp, isAgent) {
  if (!r.address) {
    return { verdict: 'missing', remedy: r.inHosts
      ? `In /etc/hosts but it does not resolve (${r.error || 'error'}): check the line for typos.`
      : 'Not in /etc/hosts: add it (line below).' };
  }
  if (deviceIp && r.address !== deviceIp) {
    return { verdict: 'elsewhere',
      remedy: `Points to ${r.address}, the device is at ${deviceIp}: fix this name in /etc/hosts.` };
  }
  if (r.http == null) {
    return { verdict: 'no-answer',
      remedy: `No answer from ${r.address} (${r.error || 'error'}): check the USB link and that the Pocket is on.` };
  }
  if (SERVICE_DOWN.has(r.http)) {
    if (isAgent) {
      return { verdict: 'agent-stopped', remedy: 'Installed but not running: start it from the agent store.' };
    }
    return { verdict: 'service-down',
      remedy: `The device answers, this service does not (HTTP ${r.http}). It may start later; if it stays, restart the TiinyOS app.` };
  }
  return { verdict: 'ok', remedy: '' };
}

/* Resolve one name to { address, http, error }: DNS first, then a plain GET. */
async function resolve(host, look, get) {
  const r = { address: null, http: null, error: null };
  try { r.address = await look(host); } catch (e) { r.error = e.code || e.message; return r; }
  try { r.http = await get(host); } catch (e) { r.error = e.code || e.message; }
  return r;
}

/* Run the check. deps: { hostsText, lookup(host), probe(host), agentNames() }
 * for tests; agentNames defaults to the device query (agentNames above). */
async function check(deps = {}) {
  let hostsText = deps.hostsText;
  if (hostsText == null) {
    try { hostsText = fs.readFileSync('/etc/hosts', 'utf8'); } catch { hostsText = ''; }
  }
  const look = deps.lookup || lookup4;
  const get = deps.probe || probe;
  const inFile = parseHosts(hostsText);

  const rows = await Promise.all(HOSTS.map(async (host) => Object.assign(
    { host, inHosts: inFile.has(host) }, await resolve(host, look, get))));

  const deviceIp = rows[0].address; // api.tiiny
  for (const r of rows) Object.assign(r, verdict(r, deviceIp, false));

  // One extra row per installed agent-store app, after the 14 device names.
  const names = await (deps.agentNames || agentNames)();
  const agentRows = await Promise.all(names.map(async (host) => Object.assign(
    { host, agent: true, inHosts: inFile.has(host) }, await resolve(host, look, get))));
  for (const r of agentRows) Object.assign(r, verdict(r, deviceIp, true));

  const all = rows.concat(agentRows);

  // The /etc/hosts line that fixes every missing or misdirected name (agents too).
  const fix = all.filter((r) => r.verdict === 'missing' || r.verdict === 'elsewhere').map((r) => r.host);
  const hostsLine = fix.length ? `${deviceIp || '<device-ip>'} ${fix.join(' ')}` : '';

  return {
    readAt: Date.now(),
    deviceIp,
    ok: all.filter((r) => r.verdict === 'ok' || r.verdict === 'agent-stopped').length,
    total: all.length,
    agents: agentRows.length,
    hosts: all,
    hostsLine,
  };
}

module.exports = { HOSTS, parseHosts, verdict, check, probe, agentNames };
