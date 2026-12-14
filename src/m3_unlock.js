/* M3 — unlock the Pocket automatically after it restarts (opt-in, off by default).
 *
 * The Pocket locks its data volume at every reboot: until someone types the
 * device password, every device endpoint except the auth vhost answers 502.
 * The TiinyOS app first tries unlock_with_auth_key with its saved session and,
 * when the device still says locked, shows its password screen. This module
 * does what a person would do on that screen, and nothing when no one asked:
 *
 *   GET  http://auth.api.tiiny/v1/data/state     (no auth) on start, then every 30 s
 *   POST http://auth.api.tiiny/api/v1/account/auth {password, device_id}
 *        only when the state says requires_unlock, the switch is on and a
 *        password is saved; at most once per lock.
 *
 * Wrong password (403 {"error":"password_wrong"}): no retry, ever, until a
 * password is saved again (the refusal is kept in unlock.json, so a restart of
 * the app does not try again either): repeated wrong attempts could lock the
 * device. The tray shows "Pocket unlock failed: check the password". When the
 * state cannot be read the next look backs off (30 s doubling up to 5 min).
 *
 * The password is kept only encrypted by Electron safeStorage (the system
 * keyring) in ~/.config/tiinyos-linux/unlock.bin (0600, atomic write); with no
 * keyring (safeStorage unavailable or the 'basic_text' backend, which only
 * obfuscates) it is not saved at all. It never goes to logs, argv, env, stdout
 * or a renderer other than the password field of our own window (src/unlock.html,
 * preload src/m3_unlock_preload.js, one IPC channel: m3:unlock:save). The
 * auth_key the device returns is not kept: the app signs in on its own.
 *
 * Settings: ~/.config/tiinyos-linux/unlock.json {"enabled": bool, "rejected": bool}
 * (setup.sh may write {"enabled": true}; TIINYOS_LINUX_CONFIG overrides the dir).
 * Electron is required lazily: the logic runs under bare node in the tests. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

// One URL plays every role against the fake device (tests/fake_pocket.py).
const AUTH = process.env.TIINY_BASE || 'http://auth.api.tiiny';
const STATE_PATH = '/v1/data/state';
const AUTH_PATH = '/api/v1/account/auth';
const FIRST_MS = 3000;
const EVERY_MS = 30 * 1000;
const MAX_BACKOFF_MS = 5 * 60 * 1000;
// A Pocket that stops answering is usually restarting: it is back, locked, within about 20 s
// (observed 2026-12-14: gone 14:26:43, locked 14:27:01). Look every 10 s for the first 2
// minutes, so the unlock follows the restart closely; after that it is unplugged or away,
// and the looks back off from 60 s to 5 min.
const DOWN_FAST_MS = 10 * 1000;
const DOWN_FAST_FOR_MS = 2 * 60 * 1000;
const MAX_TRIES = 3;      // per lock, for answers that are not about the password
const PW_MAX = 256;
const NOTICE_ID = 'm3-unlock-notice';
const TOGGLE_ID = 'm3-unlock-auto';
const FORGET_ID = 'm3-unlock-forget';
const CHANNEL = 'm3:unlock:save';
// The phrases the TiinyOS 1.1.2 app treats as "incorrect password", plus the
// device's own password_wrong (underscores compared as spaces).
const PASSWORD_PHRASES = new Set(['incorrect password', 'invalid password', 'password incorrect',
  'password invalid', 'password is incorrect', 'password mismatch', 'password wrong', 'wrong password']);

const NOTICES = {
  password: 'Pocket unlock failed: check the password',
  refused: 'Pocket unlock failed: the Pocket refused the request',
  unanswered: 'Pocket unlock failed: the Pocket did not answer',
  unreadable: 'Pocket unlock failed: the saved password cannot be read',
  setPassword: 'Unlock Pocket: set the password',
};

const state = { notice: null, lastState: null, checkedAt: null, error: null, tries: 0, attempted: false, delayMs: EVERY_MS, busy: false, downSince: null };
let started = false;
let timer = null;
let win = null;

const configDir = () => process.env.TIINYOS_LINUX_CONFIG || path.join(os.homedir(), '.config', 'tiinyos-linux');
const settingsFile = () => path.join(configDir(), 'unlock.json');
const blobFile = () => path.join(configDir(), 'unlock.bin');

function log(msg) { console.error(`[M3-unlock] ${msg}`); }

/* Replace the password, and any key/token/password-looking value, in a text
 * that is about to be logged or shown. */
function mask(text, password) {
  let s = String(text == null ? '' : text);
  if (password) s = s.split(password).join('***');
  return s.replace(/("?[A-Za-z0-9_]*(?:key|token|secret|passw(?:or)?d)[A-Za-z0-9_]*"?\s*[:=]\s*)("[^"]*"|\S+)/gi, '$1***');
}

function atomicWrite(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.chmodSync(path.dirname(file), 0o700); // mode above is ignored when the folder already exists
  const tmp = `${file}.${process.pid}.tmp`;
  try { fs.unlinkSync(tmp); } catch { /* none left over */ }
  fs.writeFileSync(tmp, data, { mode: 0o600, flag: 'wx' });
  fs.chmodSync(tmp, 0o600); // whatever the umask
  fs.renameSync(tmp, file);
}

function readSettings() {
  try {
    const j = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
    return { enabled: j.enabled === true, rejected: j.rejected === true };
  } catch { return { enabled: false, rejected: false }; }
}
function writeSettings(patch) {
  const next = { ...readSettings(), ...patch };
  atomicWrite(settingsFile(), JSON.stringify({ enabled: !!next.enabled, rejected: !!next.rejected }) + '\n');
  return next;
}
const enabled = () => readSettings().enabled;
const hasPassword = () => fs.existsSync(blobFile());

/* ---- password storage (Electron safeStorage) ---- */

function storage(deps = {}) {
  if (deps.safeStorage) return deps.safeStorage;
  try { return require('electron').safeStorage || null; } catch { return null; }
}

/* null when the password can be stored safely, else the reason in a sentence. */
function storageProblem(ss) {
  if (!ss || typeof ss.isEncryptionAvailable !== 'function') return 'Electron safeStorage is not available here.';
  if (!ss.isEncryptionAvailable()) return 'no system keyring is available to encrypt it. Install and unlock GNOME Keyring or KWallet, then try again.';
  const backend = typeof ss.getSelectedStorageBackend === 'function' ? ss.getSelectedStorageBackend() : '';
  if (backend === 'basic_text') return 'no system keyring was found, and without one Electron would only obfuscate the password (backend basic_text). Install and unlock GNOME Keyring or KWallet, then restart TiinyOS.';
  return null;
}

function storePassword(password, deps = {}) {
  const ss = storage(deps);
  const why = storageProblem(ss);
  if (why) throw new Error(`Not saved: ${why}`);
  atomicWrite(blobFile(), ss.encryptString(password));
}

/* The saved password, null when none; throws when it cannot be decrypted. */
function loadPassword(deps = {}) {
  if (!hasPassword()) return null;
  const ss = storage(deps);
  const why = storageProblem(ss);
  if (why) throw new Error(why);
  return ss.decryptString(fs.readFileSync(blobFile()));
}

function forgetPassword() {
  try { fs.unlinkSync(blobFile()); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  writeSettings({ enabled: false, rejected: false });
  state.notice = null; state.tries = 0;
  stop();
  rebuild();
}

/* ---- device ---- */

const looksLikeState = (j) => !!j && typeof j === 'object' && ('data_state' in j || 'boot_state' in j);
const deviceIdOf = (st) => (st && typeof st.device_id === 'string' ? st.device_id : '');

async function readState(deps = {}) {
  const f = deps.fetch || fetch;
  const r = await f(AUTH + STATE_PATH, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${STATE_PATH}`);
  const j = await r.json();
  if (!looksLikeState(j)) throw new Error(`${STATE_PATH}: not a Tiiny data state`);
  return j;
}

/* POST the password; resolves {status, body}. Network errors reject with a
 * message that never contains the request body. */
async function postAuth(password, deviceId, deps = {}) {
  const f = deps.fetch || fetch;
  let r;
  try {
    r = await f(AUTH + AUTH_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, device_id: deviceId }),
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    throw new Error(`POST ${AUTH_PATH}: ${mask(e && (e.cause && e.cause.code || e.message), password)}`);
  }
  let body = {};
  try { body = await r.json(); } catch { body = {}; }
  return { status: r.status, body: body && typeof body === 'object' ? body : {} };
}

function isPasswordError(body) {
  if (!body || typeof body !== 'object') return false;
  return ['error', 'error_code', 'code', 'msg', 'message', 'detail'].some((k) => {
    const v = body[k];
    if (typeof v !== 'string' || v.length > 512) return false;
    const t = v.toLowerCase().replace(/[_-]+/g, ' ').trim();
    return PASSWORD_PHRASES.has(t);
  });
}
const isSuccess = (r) => r.status >= 200 && r.status < 300 && !isPasswordError(r.body)
  && (r.body.status === 'ok' || (r.body.status === undefined && !!r.body.auth_key));

/* ---- the watcher ---- */

function setNotice(n) {
  if (state.notice === n) return;
  state.notice = n;
  rebuild();
}
function backoff() { state.delayMs = Math.min(state.delayMs * 2, MAX_BACKOFF_MS); }

/* The device did not answer the state request: fast looks while it may be restarting. */
function downBackoff(now = Date.now()) {
  if (state.downSince == null) state.downSince = now;
  if (now - state.downSince < DOWN_FAST_FOR_MS) { state.delayMs = DOWN_FAST_MS; return; }
  state.delayMs = state.delayMs < EVERY_MS ? 2 * EVERY_MS : Math.min(state.delayMs * 2, MAX_BACKOFF_MS);
}

/* One look at the device; acts only when switched on and the Pocket asks for
 * the password. Returns what it did ({action}) for the tests and the log. */
async function tick(deps = {}) {
  if (state.busy) return { action: 'busy' };
  state.busy = true;
  try { return await look(deps); } finally { state.busy = false; state.checkedAt = Date.now(); }
}

async function look(deps) {
  const s = readSettings();
  if (!s.enabled) return { action: 'off' };
  let st;
  try {
    st = await readState(deps);
  } catch (e) {
    downBackoff(deps.now ? deps.now() : Date.now());
    // the Pocket is restarting or gone: when it answers again it may have locked anew,
    // even if no poll saw it unlocked in between
    state.attempted = false;
    state.error = String(e && e.message || e);
    return { action: 'unreachable', nextMs: state.delayMs };
  }
  state.delayMs = EVERY_MS;
  state.downSince = null;
  state.error = null;
  state.lastState = { boot_state: st.boot_state, data_state: st.data_state, requires_unlock: st.requires_unlock === true };
  if (st.requires_unlock !== true) {
    if (st.data_state === 'unlocked') {
      // a new lock starts a new budget; a notice about an earlier lock is stale
      state.attempted = false; state.tries = 0;
      if (state.notice === 'unanswered' || state.notice === 'refused') setNotice(null);
    }
    return { action: 'none' };
  }
  if (s.rejected) { setNotice('password'); return { action: 'stopped' }; }
  if (state.attempted) return { action: 'waiting' };
  if (state.tries >= MAX_TRIES) { setNotice('unanswered'); return { action: 'stopped' }; }
  let password;
  try {
    password = loadPassword(deps);
  } catch (e) {
    log(`the saved password cannot be read: ${mask(e && e.message)}`);
    setNotice('unreadable');
    return { action: 'no-password' };
  }
  if (!password) { setNotice('setPassword'); return { action: 'no-password' }; }
  state.tries++;
  let r;
  try {
    r = await postAuth(password, deviceIdOf(st), deps);
  } catch (e) {
    backoff();
    log(`unlock request failed: ${mask(e.message, password)}`);
    return { action: 'unanswered', nextMs: state.delayMs };
  }
  if (isPasswordError(r.body)) {
    writeSettings({ rejected: true });
    setNotice('password');
    log('the Pocket refused the saved password; automatic unlock is stopped until a password is saved again');
    return { action: 'rejected' };
  }
  if (isSuccess(r)) {
    state.attempted = true;
    setNotice(null);
    log('the Pocket accepted the saved password and is unlocking');
    return { action: 'unlocked' };
  }
  if (r.status < 500) {
    state.attempted = true;
    setNotice('refused');
    log(`the Pocket refused the unlock request (HTTP ${r.status}); not retried until it locks again`);
    return { action: 'refused', status: r.status };
  }
  backoff();
  log(`the Pocket answered HTTP ${r.status} to the unlock request; trying again later`);
  return { action: 'unanswered', status: r.status, nextMs: state.delayMs };
}

function schedule(ms) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(async () => {
    try { await tick(); } catch (e) { log(`check: ${mask(e && e.message)}`); }
    if (started) schedule(state.delayMs);
  }, ms);
  if (timer.unref) timer.unref();
}

function stop() { if (timer) clearTimeout(timer); timer = null; started = false; }

/* Start watching (idempotent; nothing when switched off). */
function start(force = false) {
  if (started && !force) return false;
  stop();
  if (!enabled()) return false;
  started = true;
  state.delayMs = EVERY_MS;
  schedule(FIRST_MS);
  return true;
}

/* ---- Save from the password window ---- */

async function save(arg, deps = {}) {
  const password = arg && typeof arg.password === 'string' ? arg.password : '';
  if (!password) throw new Error('Type the Pocket password.');
  if (password.length > PW_MAX) throw new Error(`Not saved: a password longer than ${PW_MAX} characters is not accepted.`);
  const why = storageProblem(storage(deps));
  if (why) throw new Error(`Not saved: ${why}`);
  // one unlock request at a time: wait for a running check (it can take up to ~35 s)
  for (let waited = 0; state.busy && waited < 40000; waited += 200) await new Promise(r => setTimeout(r, 200));
  if (state.busy) throw new Error('Not saved: a check of the Pocket is still running. Try again.');
  state.busy = true;
  try { return await saveChecked(password, deps); } finally { state.busy = false; }
}

async function saveChecked(password, deps) {
  let st = null;
  try { st = await readState(deps); } catch { st = null; }
  let message;
  if (st && st.requires_unlock === true) {
    // the device is locked: this is the one moment the password can be checked
    let r;
    try { r = await postAuth(password, deviceIdOf(st), deps); } catch {
      throw new Error('Not saved: the Pocket did not answer the unlock request. Try again.');
    }
    if (isPasswordError(r.body)) throw new Error('Not saved: the Pocket refused this password.');
    if (!isSuccess(r)) throw new Error(`Not saved: the Pocket answered HTTP ${r.status} to the unlock request.`);
    state.attempted = true;
    message = 'Pocket unlocked. The password is saved for its next restart.';
  } else if (st) {
    message = 'Saved. The Pocket is unlocked now: the password will be used at the next lock.';
  } else {
    message = 'Saved. The Pocket did not answer, so the password was not checked: it will be used at the next lock.';
  }
  storePassword(password, deps);
  writeSettings({ enabled: true, rejected: false });
  state.tries = 0;
  state.notice = null;
  if (!deps.noStart) start(true);
  rebuild();
  return { ok: true, message };
}

/* ---- tray ---- */

function rebuild() {
  try { require('./m3_agents').rebuildMenu(); } catch (e) { log(`menu: ${mask(e && e.message)}`); }
}

function noticeKey() {
  if (state.notice) return state.notice;
  if (enabled() && !hasPassword()) return 'setPassword';
  return null;
}

/* Dynamic fields of our tray items, merged in on every menu rebuild (m3_agents). */
function itemFields(id) {
  if (id === NOTICE_ID) { const k = noticeKey(); return { label: k ? NOTICES[k] : NOTICES.password, visible: !!k }; }
  if (id === TOGGLE_ID) return { checked: enabled() };
  if (id === FORGET_ID) return { visible: hasPassword() };
  return null;
}

function menuItems() {
  const notice = itemFields(NOTICE_ID);
  return [
    { id: NOTICE_ID, label: notice.label, visible: notice.visible, click: () => openWindow() },
    { id: TOGGLE_ID, label: 'Unlock Pocket automatically', type: 'checkbox', checked: enabled(), click: (item) => toggle(item && item.checked) },
    { id: FORGET_ID, label: 'Forget Pocket password', visible: hasPassword(), click: () => forget() },
  ];
}

/* The checkbox. On without a saved password: the password window, and the
 * switch stays off until Save. */
function toggle(on, electron) {
  try {
    if (on && !hasPassword()) { openWindow(electron); rebuild(); return 'window'; }
    writeSettings({ enabled: !!on });
    if (on) start(true); else { stop(); state.notice = null; }
  } catch (e) { log(`settings: ${mask(e && e.message)}`); }
  rebuild();
  return on ? 'on' : 'off';
}

function forget() {
  try { forgetPassword(); } catch (e) { log(`forget: ${mask(e && e.message)}`); }
}

/* ---- the password window ---- */

function htmlPath() {
  const inBundle = path.join(__dirname, '..', 'renderer', 'unlock.html');
  return fs.existsSync(inBundle) ? inBundle : path.join(__dirname, 'unlock.html');
}

/* The one IPC channel, accepted only from our own window. */
function wire(ipc) {
  ipc.removeHandler(CHANNEL);
  ipc.handle(CHANNEL, (e, arg) => {
    if (!win || win.isDestroyed() || !e || e.sender !== win.webContents) throw new Error('Not allowed.');
    return save(arg);
  });
}

function openWindow(electron = require('electron')) {
  if (win && !win.isDestroyed()) { win.show(); win.focus(); return win; }
  wire(electron.ipcMain);
  const dark = !!(electron.nativeTheme && electron.nativeTheme.shouldUseDarkColors);
  win = new electron.BrowserWindow({
    width: 460, height: 330, minWidth: 380, minHeight: 300,
    title: 'Unlock Pocket automatically',
    backgroundColor: dark ? '#0f1115' : '#f5f6f8',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'm3_unlock_preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
    },
  });
  win.setMenu(null);
  win.setMenuBarVisibility(false);
  // this window only ever shows its own page: no navigation, no new windows
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadFile(htmlPath());
  win.on('closed', () => { win = null; rebuild(); });
  return win;
}

module.exports = {
  start, stop, tick, save, toggle, forget, forgetPassword, menuItems, itemFields, openWindow, wire,
  enabled, hasPassword, readSettings, writeSettings, storageProblem, storePassword, loadPassword,
  isPasswordError, mask, readState, state,
  NOTICE_ID, TOGGLE_ID, FORGET_ID, CHANNEL, NOTICES, EVERY_MS, MAX_BACKOFF_MS, DOWN_FAST_MS,
};
