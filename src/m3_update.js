/* M3 — "is there a newer TiinyOS on Linux?" for people who installed the port.
 *
 * install.sh writes <clone>/tiinyos-linux.json ({version, repo}). Thirty
 * seconds after start and then once a day this module asks GitHub for the
 * latest release of 3p4dm4/tiinyos-linux; when it is newer than the installed
 * version, the tray shows "Update available: X.Y.Z". That item opens a dialog:
 * Update now runs <repo>/update.sh --no-restart and offers a restart, Release
 * notes opens the release page, Later closes it.
 *
 * Off switch: the tray checkbox "Check for updates" (saved in
 * ~/.config/tiinyos-linux/update.json) or TIINYOS_LINUX_NO_UPDATE_CHECK=1.
 * Only the public GitHub API is contacted, with no account data. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const REPO = '3p4dm4/tiinyos-linux';
const API = `https://api.github.com/repos/${REPO}/releases/latest`;
const PAGE = `https://github.com/${REPO}/releases/`;
const FIRST_MS = 30 * 1000;
const EVERY_MS = 24 * 3600 * 1000;
const MAX_BODY = 512 * 1024;
const ITEM_ID = 'm3-update';
const TOGGLE_ID = 'm3-update-check';
const SEMVER = /^v?(\d+)\.(\d+)\.(\d+)$/;

const state = { current: null, latest: null, url: null, notes: '', newer: false, checkedAt: null, error: null, busy: false };
let started = false;
let timers = [];

const settingsFile = () => path.join(process.env.TIINYOS_LINUX_CONFIG || path.join(os.homedir(), '.config', 'tiinyos-linux'), 'update.json');

function parse(v) {
  const m = SEMVER.exec(String(v || '').trim());
  return m ? m.slice(1).map(Number) : null;
}
function newer(a, b) { // a > b
  const x = parse(a), y = parse(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

/* <clone>/tiinyos-linux.json, the clone being two levels above resources/. */
function installInfo(resources = process.resourcesPath) {
  try {
    const f = path.join(resources, '..', '..', 'tiinyos-linux.json');
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!parse(j.version) || typeof j.repo !== 'string' || !path.isAbsolute(j.repo)) return null;
    return { version: j.version, repo: j.repo, clone: path.resolve(resources, '..', '..') };
  } catch { return null; }
}

function enabled() {
  if (process.env.TIINYOS_LINUX_NO_UPDATE_CHECK === '1') return false;
  try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')).check !== false; } catch { return true; }
}
function setEnabled(on) {
  const f = settingsFile();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ check: !!on }) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, f);
}

/* GET the latest release; resolves {tag, url, body}. */
function fetchLatest(get = require('https').get) {
  return new Promise((resolve, reject) => {
    const req = get(API, { headers: { 'User-Agent': 'tiinyos-linux-update-check', Accept: 'application/vnd.github+json' }, timeout: 10000 }, (res) => {
      if (res.statusCode !== 200) { res.resume(); reject(new Error(`GitHub answered ${res.statusCode}`)); return; }
      let size = 0; const chunks = [];
      res.on('data', (c) => { size += c.length; if (size > MAX_BODY) { req.destroy(new Error('answer too large')); return; } chunks.push(c); });
      res.on('end', () => {
        try {
          const j = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          resolve({ tag: String(j.tag_name || ''), url: String(j.html_url || ''), body: String(j.body || '') });
        } catch (e) { reject(e); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('GitHub did not answer in 10 s')));
    req.on('error', reject);
  });
}

/* The release text without the install block that every release starts with. */
function summary(body, max = 900) {
  const parts = String(body).split(/\r?\n/);
  const i = parts.findIndex((l) => /^Already installed:/.test(l));
  const text = (i >= 0 ? parts.slice(i + 1) : parts).join('\n').trim();
  return text.length > max ? text.slice(0, max).replace(/\s+\S*$/, '') + ' …' : text;
}

async function check(deps = {}) {
  const info = (deps.installInfo || installInfo)();
  if (!info) { state.error = 'no install information'; return state; }
  state.current = info.version;
  try {
    const r = await (deps.fetchLatest || fetchLatest)();
    const tag = r.tag.replace(/^v/, '');
    if (!parse(tag)) throw new Error(`not a version: ${r.tag}`);
    state.latest = tag;
    state.url = r.url.startsWith(PAGE) ? r.url : PAGE;
    state.notes = summary(r.body);
    state.newer = newer(tag, info.version);
    state.error = null;
  } catch (e) {
    state.error = String(e && e.message || e);
  }
  state.checkedAt = new Date().toISOString();
  if (deps.onChange) deps.onChange(state); else rebuild();
  return state;
}

function rebuild() {
  try { require('./m3_agents').rebuildMenu(); } catch (e) { console.error('[M3-update] menu:', e); }
}

/* Dynamic fields of our two tray items, merged in on every menu rebuild. */
function itemFields(id) {
  if (id === ITEM_ID) return { label: state.newer ? `Update available: ${state.latest}` : 'Update available', visible: state.newer && !state.busy };
  if (id === TOGGLE_ID) return { checked: enabled() };
  return null;
}

/* Template rows for the tray (m3_tray inserts them). */
function menuItems() {
  return [
    { id: ITEM_ID, label: 'Update available', visible: false, click: () => prompt() },
    { id: TOGGLE_ID, label: 'Check for updates', type: 'checkbox', checked: enabled(), click: (item) => toggle(item && item.checked) },
  ];
}

function toggle(on) {
  try { setEnabled(on); } catch (e) { console.error('[M3-update] settings:', e); }
  if (on) { start(true); check(); } else { stop(); state.newer = false; rebuild(); }
}

function runUpdate(info, spawn = require('child_process').spawn) {
  return new Promise((resolve) => {
    let out = '';
    const p = spawn('bash', [path.join(info.repo, 'update.sh'), '--no-restart', '--clone-dir', info.clone], { cwd: info.repo, stdio: ['ignore', 'pipe', 'pipe'] });
    const add = (d) => { out = (out + d.toString('utf8')).slice(-4000); };
    p.stdout.on('data', add); p.stderr.on('data', add);
    p.on('error', (e) => resolve({ ok: false, out: String(e.message) }));
    p.on('close', (code) => resolve({ ok: code === 0, out }));
  });
}

function restart(info, electron) {
  const { spawn } = require('child_process');
  const launch = path.join(info.clone, 'launch.sh');
  const c = spawn('sh', ['-c', 'sleep 2; exec "$1"', 'restart', launch], { detached: true, stdio: 'ignore' });
  c.unref();
  electron.app.quit();
}

async function prompt(electron = require('electron')) {
  const info = installInfo();
  if (!info || !state.newer || state.busy) return;
  const { dialog, shell } = electron;
  const r = await dialog.showMessageBox({
    type: 'info', title: 'TiinyOS on Linux',
    message: `TiinyOS on Linux ${state.latest} is available (installed: ${state.current}).`,
    detail: state.notes || 'See the release notes.',
    buttons: ['Update now', 'Release notes', 'Later'], defaultId: 0, cancelId: 2, noLink: true,
  });
  if (r.response === 1) { shell.openExternal(state.url || PAGE); return; }
  if (r.response !== 0) return;
  state.busy = true; rebuild();
  const res = await runUpdate(info);
  state.busy = false;
  if (!res.ok) {
    rebuild();
    await dialog.showMessageBox({
      type: 'error', title: 'TiinyOS on Linux', message: 'The update did not finish.',
      detail: `${res.out.trim().split('\n').slice(-8).join('\n')}\n\nYou can run it in a terminal: cd ${info.repo} && ./update.sh`,
      buttons: ['Close'], noLink: true,
    });
    return;
  }
  state.newer = false; state.current = state.latest; rebuild();
  const again = await dialog.showMessageBox({
    type: 'info', title: 'TiinyOS on Linux', message: `Updated to ${state.latest}. Restart TiinyOS to use it.`,
    buttons: ['Restart now', 'Later'], defaultId: 0, cancelId: 1, noLink: true,
  });
  if (again.response === 0) restart(info, electron);
}

function stop() { timers.forEach((t) => clearTimeout(t)); timers = []; started = false; }

/* Start the daily check (idempotent; nothing when switched off or not installed by install.sh). */
function start(force = false) {
  if (started && !force) return false;
  stop();
  if (!enabled() || !installInfo()) return false;
  started = true;
  const first = setTimeout(() => check(), FIRST_MS); first.unref && first.unref();
  const daily = setInterval(() => check(), EVERY_MS); daily.unref && daily.unref();
  timers = [first, daily];
  return true;
}

module.exports = {
  start, stop, check, menuItems, itemFields, prompt, toggle,
  newer, parse, summary, installInfo, enabled, setEnabled, fetchLatest, runUpdate, state,
  ITEM_ID, TOGGLE_ID,
};
