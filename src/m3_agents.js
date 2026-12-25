/* M3 — agent-store web apps as their own desktop windows.
 *
 * The Pocket serves each installed agent app at http://<id>.agent.tiiny.local/
 * (port 80, by Host header; a stopped app answers 502). The list of installed
 * apps comes from the device: GET http://agent-services.api.tiiny/api/services
 * with the Bearer key (same endpoint and id rule as m3_netcheck.agentNames).
 *
 * Tray › Agent apps shows one row per installed app (● running, ○ stopped with
 * the raw status). Clicking opens the app in its own window: no browser chrome,
 * its own session partition (logins kept per app, isolated from the TiinyOS
 * app). Same-origin links stay in the window, any other http(s) link goes to
 * the system browser; anything that is not http(s) is denied.
 *
 * The same submenu has "Open web agents in their own window" (off by default,
 * ~/.config/tiinyos-linux/agents.json {"ownWindow": bool}): when on, the
 * store's "Open" of a web agent (Daily Mail, ...) uses this window too instead
 * of the system browser (hook installed by tools/patch_v11.py).
 *
 * Electron is required lazily so the list/menu/URL logic is testable with plain
 * node. The auth key never appears here: m3_device.jget adds it and never logs
 * it. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

// Installed apps catalog, served by the device (docs/agent-store.md).
const AGENT_SERVICES = (process.env.TIINY_BASE || 'http://agent-services.api.tiiny') + '/api/services';
// Same id rule as m3_netcheck.VALID_AGENT_ID: lowercase, starts alnum, <= 63 chars.
const VALID_AGENT_ID = /^[a-z0-9][a-z0-9-]{0,62}$/;
// A served-but-stopped app answers these (observed 502 on device OS 0.1.58).
const SERVICE_DOWN = new Set([502, 503, 504]);
// Resolver answers that mean "the name is not in /etc/hosts on this PC".
const DNS_CODES = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ENODATA', 'ESERVFAIL']);
const REFRESH_MS = 60000;
const NO_APPS = 'No agent apps (sign in, then Refresh list)';
const AGENTS_ITEM_ID = 'm3-agents';
// Tray items owned by other modules whose fields change on every rebuild.
const DYNAMIC_ITEMS = [['m3-update', './m3_update'], ['m3-unlock', './m3_unlock']];

function defaultFetchJson(url) {
  return require('./m3_device').jget(url, 4000);
}

/* Display name: the device usually sends one (name, sometimes title);
 * otherwise the id. Capped so a wild device cannot blow up the menu. */
function displayName(item, id) {
  for (const key of ['name', 'title']) {
    const v = item[key];
    if (typeof v === 'string' && v.trim()) return v.trim().slice(0, 60);
  }
  return id;
}

function toApp(item) {
  const id = item.id;
  const status = item.status == null ? 'unknown' : String(item.status);
  return { id, name: displayName(item, id), running: status === 'running', status };
}

/* Installed apps as [{id, name, running, status}] sorted by display name.
 * Any error (no key, device off) or a non-array answer gives [].
 * deps.fetchJson(url) injects the JSON GET for tests. */
async function list(deps = {}) {
  const getJson = deps.fetchJson || defaultFetchJson;
  let data;
  try { data = await getJson(AGENT_SERVICES); } catch { return []; }
  if (!Array.isArray(data)) return [];
  const apps = [];
  for (const item of data) {
    if (!item || typeof item.id !== 'string' || !VALID_AGENT_ID.test(item.id)) continue;
    apps.push(toApp(item));
  }
  return apps.sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

let cache = [];            // last refreshed list (what the menu shows)
let trayMenu = null;       // last tray menu handed over by m3_tray
let started = false;
const windows = new Map(); // id -> BrowserWindow (one window per app)

const fingerprint = (apps) => apps.map((a) => `${a.id}\u0000${a.name}\u0000${a.status}`).join('\n');

/* Submenu template: one row per app, then Refresh. Plain objects, so the tray
 * can pass them straight to Electron (or to a test). */
function menuItems() {
  return [...appItems(),
    { type: 'separator', id: 'm3-agent-sep2' },
    { id: OWN_WINDOW_ID, label: 'Open web agents in their own window', type: 'checkbox',
      checked: ownWindow(), click: (item) => {
        try { setOwnWindow(!!(item && item.checked)); } catch (e) { console.error('[M3-agents] setting:', e); }
      } }];
}

function appItems() {
  if (!cache.length) return [{ id: 'm3-agent-none', label: NO_APPS, enabled: false }];
  const items = cache.map((a) => ({
    id: `m3-agent-${a.id}`,
    label: a.running ? `● ${a.name}` : `○ ${a.name} — ${a.status}`,
    click: () => { open(a.id).catch((e) => console.error('[M3-agents] open:', e)); },
  }));
  items.push({ type: 'separator', id: 'm3-agent-sep' });
  items.push({
    id: 'm3-agent-refresh',
    label: 'Refresh list',
    click: () => { refresh().catch((e) => console.error('[M3-agents] refresh:', e)); },
  });
  return items;
}

/* Remember the tray menu so a refresh can rebuild it (m3_tray calls this). */
function setTrayMenu(menu) { trayMenu = menu || null; }

/* Template copy of a live MenuItem, with our submenu replaced by the current
 * one. Fields kept: what Electron needs to rebuild the same menu. */
function itemTemplate(item) {
  const t = {
    id: item.id, label: item.label, type: item.type, role: item.role,
    enabled: item.enabled, visible: item.visible, checked: item.checked,
    accelerator: item.accelerator, click: item.click,
    submenu: item.id === AGENTS_ITEM_ID ? menuItems() : item.submenu,
  };
  // The update items (m3_update.js) and the unlock items (m3_unlock.js)
  // change label/visibility/check on rebuild.
  for (const [prefix, mod] of DYNAMIC_ITEMS) {
    if (typeof item.id === 'string' && item.id.startsWith(prefix)) {
      try { Object.assign(t, require(mod).itemFields(item.id) || {}); } catch (e) { console.error(`[M3-agents] ${prefix} item:`, e); }
    }
  }
  return t;
}

/* Rebuild the tray menu with the current submenu and hand it back to the tray.
 * Linux path: the vendor menu is set with tray.setContextMenu, so replacing it
 * is the only way to update it. False when there is nothing to update (or the
 * platform does not use setContextMenu). */
function rebuildMenu(electron) {
  try {
    const tray = globalThis.__m3Tray;
    if (!trayMenu || !tray || typeof tray.setContextMenu !== 'function') return false;
    const el = electron || require('electron');
    const next = el.Menu.buildFromTemplate(trayMenu.items.map(itemTemplate));
    tray.setContextMenu(next);
    trayMenu = next;
    return true;
  } catch (e) {
    console.error('[M3-agents] menu rebuild:', e);
    return false;
  }
}

/* Refetch the list; rebuild the tray menu only when something changed. */
async function refresh(deps = {}) {
  const apps = await list(deps);
  const changed = fingerprint(apps) !== fingerprint(cache);
  cache = apps;
  if (changed) rebuildMenu();
  return apps;
}

/* Start the 60 s auto-refresh (idempotent). Unref'd timer: it never keeps the
 * app alive on its own. */
function start() {
  globalThis.__m3OpenWebAgent = openFromStore; // the store's "Open" asks first
  if (started) return false;
  started = true;
  refresh().catch(() => {});
  const t = setInterval(() => { refresh().catch(() => {}); }, REFRESH_MS);
  if (typeof t.unref === 'function') t.unref();
  console.log('[M3-agents] agent apps started');
  return true;
}

function urlFor(id) { return `http://${id}.agent.tiiny.local/`; }

function originOf(url) { try { return new URL(url).origin; } catch { return null; } }

function isSameOrigin(a, b) {
  const oa = originOf(a);
  return !!oa && oa === originOf(b);
}

/* Only http(s) may leave the window to the system browser. */
function externalAllowed(url) {
  try {
    const proto = new URL(url).protocol;
    return proto === 'http:' || proto === 'https:';
  } catch { return false; }
}

const esc = (s) => String(s).replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Local pages shown instead of an app that does not answer. Text is escaped:
 * names and device messages come from the device. The buttons are plain links
 * to the app URL, which our will-navigate handler sees (same origin), so no IPC
 * or preload is needed: the bare URL is Retry, URL + START_HASH asks the
 * Pocket to start the app (src/m3_webapps.js).
 *   state 'down'        installed but not running: Start + Retry
 *   state 'unresolved'  the name is not in /etc/hosts on this PC: Retry
 *   state 'starting'    the Pocket is starting it (no buttons, auto-continues)
 *   state 'failed'      the start did not work: the reason + Start + Retry */
const START_HASH = '#m3-start';
function fallbackPage({ name, id, url, state, detail }) {
  const msg = {
    unresolved: `The name ${id}.agent.tiiny.local is not set on this PC: open Device › Connection and Apply.`,
    starting: `Starting ${name} on the Pocket… this can take up to a minute and a half.`,
    failed: `${name} did not start: ${detail || 'no reason given'}`,
  }[state] || `${name} is installed on the Pocket but not running.`;
  const btn = (href, text, primary) => '<a href="' + esc(href) + '" style="display:inline-block;'
    + 'margin-right:.75rem;padding:.5rem 1rem;border-radius:8px;text-decoration:none;'
    + (primary ? 'background:#2f6feb;color:#fff' : 'border:1px solid #6b7484;color:#e6e6e6') + '">' + esc(text) + '</a>';
  let buttons = '';
  if (state === 'down' || state === 'failed') buttons = btn(url + START_HASH, `Start ${name}`, true) + btn(url, 'Retry');
  else if (state === 'unresolved') buttons = btn(url, 'Retry', true);
  const html = '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(name)
    + '</title></head><body style="font:16px/1.6 system-ui,sans-serif;background:#0f1115;'
    + 'color:#e6e6e6;margin:0;height:100vh;display:flex;align-items:center;justify-content:center">'
    + '<div style="max-width:34rem;padding:1.5rem"><p style="margin:0 0 1.25rem" role="status">' + esc(msg)
    + '</p>' + buttons + '</div></body></html>';
  return 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
}

/* Ask the Pocket to start the app, show progress in the window, then open it
 * (or say why not). deps.start(id) injects m3_webapps.start for tests. */
async function startInWindow(win, { id, name, url }, deps = {}) {
  const startApp = deps.start || ((x) => require('./m3_webapps').start(x));
  if (win.isDestroyed()) return 'closed';
  win.loadURL(fallbackPage({ name, id, url, state: 'starting' }));
  try {
    await startApp(id);
  } catch (e) {
    if (!win.isDestroyed()) win.loadURL(fallbackPage({ name, id, url, state: 'failed', detail: String(e && e.message || e).slice(0, 300) }));
    return 'failed';
  }
  refresh().catch(() => {}); // the tray shows it running now
  const state = await (deps.probe || probeApp)(url);
  if (win.isDestroyed()) return 'closed';
  win.loadURL(state === 'ok' ? url : fallbackPage({ name, id, url, state }));
  return state;
}

/* 'ok' (serves something), 'down' (502/503/504 or no answer) or 'unresolved'
 * (the name is not on this PC). */
async function probeApp(url, timeoutMs = 4000) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    return SERVICE_DOWN.has(r.status) ? 'down' : 'ok';
  } catch (e) {
    const code = (e && (e.code || (e.cause && e.cause.code))) || '';
    return DNS_CODES.has(code) ? 'unresolved' : 'down';
  }
}

/* The project icon (src/icons/tiinyos-linux.png, copied next to this file by
 * install.sh), else the TiinyOS icon of the bundle (dist/main or out/main). */
function appIcon() {
  for (const f of ['tiinyos-linux.png', 'product-icon.png', 'tiiny-logo.png']) {
    const p = path.join(__dirname, f);
    try { if (fs.existsSync(p)) return p; } catch { /* no icon: default */ }
  }
  return undefined;
}

/* Open (or focus) the app's own window. One window per app. */
async function open(id) {
  if (typeof id !== 'string' || !VALID_AGENT_ID.test(id)) return null;
  const held = windows.get(id);
  if (held && !held.isDestroyed()) { held.show(); held.focus(); return held; }

  const url = urlFor(id);
  const { win, name } = createWindow(id, url);
  // The device answers 502 for a stopped app and nothing at all when the name
  // is missing from /etc/hosts: check first, so the window shows an explainable
  // page instead of a raw error.
  const state = await probeApp(url);
  if (win.isDestroyed()) return null;
  win.loadURL(state === 'ok' ? url : fallbackPage({ name, id, url, state }));
  return win;
}

/* Open (or focus) the app's window on a URL the store already found running
 * (http://<device>:<port>/ in TiinyOS 1.1), so no probe and no fallback page.
 * A window the tray opened for the same app is focused as it is. */
function openUrl(id, url) {
  const held = windows.get(id);
  if (held && !held.isDestroyed()) { held.show(); held.focus(); return held; }
  const { win } = createWindow(id, url);
  win.loadURL(url);
  return win;
}

/* ---- the store's "Open" (patch_v11 hooks it to globalThis.__m3OpenWebAgent) ---- */

const OWN_WINDOW_ID = 'm3-agent-own-window';
const configDir = () => process.env.TIINYOS_LINUX_CONFIG || path.join(os.homedir(), '.config', 'tiinyos-linux');
const settingsFile = () => path.join(configDir(), 'agents.json');

/* "Open web agents in their own window": off unless the user turned it on. */
function ownWindow() {
  try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')).ownWindow === true; } catch { return false; }
}
function setOwnWindow(on) {
  fs.mkdirSync(configDir(), { recursive: true });
  const f = settingsFile();
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ ownWindow: !!on }) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, f);
  rebuildMenu();
  return !!on;
}

/* Store catalog id ("wa-dailymail") -> agent id ("dailymail"), or null. */
function storeId(catalogId) {
  const s = String(catalogId == null ? '' : catalogId).trim().toLowerCase();
  const id = s.startsWith('wa-') ? s.slice(3) : s;
  return VALID_AGENT_ID.test(id) ? id : null;
}

/* true = opened in our window; false = the vendor goes on to the system
 * browser (switch off, unknown id, not an http(s) URL). deps.open for tests. */
async function openFromStore(url, catalogId, deps = {}) {
  if (!(deps.enabled || ownWindow)()) return false;
  const id = storeId(catalogId);
  if (!id || !externalAllowed(url)) return false;
  (deps.open || openUrl)(id, url);
  return true;
}

/* The BrowserWindow of one agent app, with its navigation rules; not loaded. */
function createWindow(id, url) {
  const { BrowserWindow, shell } = require('electron');
  const known = cache.find((a) => a.id === id);
  const name = known ? known.name : id;
  const win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 800, minHeight: 500,
    title: `${name} — TiinyOS`,
    icon: appIcon(),
    backgroundColor: '#0f1115',
    autoHideMenuBar: true,
    show: false, // show only once content is there: no black flash
    webPreferences: {
      partition: `persist:m3-agent-${id}`,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  windows.set(id, win);
  win.once('ready-to-show', () => win.show());
  win.on('page-title-updated', (e) => e.preventDefault()); // the title says which app it is
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (externalAllowed(target)) shell.openExternal(target).catch(() => {});
    return { action: 'deny' };
  });
  // The vendor bundle guards EVERY window (web-contents-created): a navigation
  // to a non-vendor URL is cancelled and sent to the system browser, which would
  // throw each link of the app out of its window (same trap as src/m3_cp.js).
  // Replace that guard on THIS window only.
  win.webContents.removeAllListeners('will-navigate');
  win.webContents.on('will-navigate', (e, target) => {
    if (target === url + START_HASH) { // Start button of the "not running" page
      e.preventDefault();
      startInWindow(win, { id, name, url }).catch((err) => console.error('[M3-agents] start:', err));
      return;
    }
    if (isSameOrigin(target, url)) return; // stays inside the app window
    e.preventDefault();
    if (externalAllowed(target)) shell.openExternal(target).catch(() => {});
  });
  win.webContents.on('did-fail-load', (e, code, desc, failedUrl) =>
    console.log(`[M3-agents] did-fail-load ${code} ${desc} ${failedUrl}`));
  win.on('closed', () => { if (windows.get(id) === win) windows.delete(id); });
  return { win, name };
}

module.exports = {
  AGENT_SERVICES, VALID_AGENT_ID, NO_APPS, AGENTS_ITEM_ID, OWN_WINDOW_ID,
  list, refresh, start, menuItems, setTrayMenu, rebuildMenu, open, openUrl,
  urlFor, isSameOrigin, externalAllowed, fallbackPage, probeApp, displayName,
  startInWindow, START_HASH, ownWindow, setOwnWindow, storeId, openFromStore,
};
