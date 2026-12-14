// Node tests for src/m3_unlock.js ("Unlock Pocket automatically") against the
// fake Tiiny Pocket (tests/fake_pocket_ctl.py: lock / auth_state / cut ops).
// Electron safeStorage is a stand-in that really transforms the bytes, so the
// test can check that no plaintext reaches the disk. Every line the module
// writes to the console or the std streams is captured and searched for the
// password.
//
// Run: node --test tests/js/*.test.js
// Hard constraint honoured: no request is ever made to the real device.
'use strict';
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const CTL = path.join(REPO_ROOT, 'tests', 'fake_pocket_ctl.py');
const CFG = fs.mkdtempSync(path.join(os.tmpdir(), 'm3-unlock-cfg-'));
const PW = 'Unlock-Test-Pw-7311!';      // the "right" password of the fake
const WRONG = 'Wrong-Test-Pw-4402?';

// ---- captured output -------------------------------------------------------
const captured = [];
const orig = { error: console.error, log: console.log, warn: console.warn,
  out: process.stdout.write.bind(process.stdout), err: process.stderr.write.bind(process.stderr) };
const keep = (...a) => captured.push(a.map((x) => (x instanceof Error ? x.stack : String(x))).join(' '));
console.error = keep; console.log = keep; console.warn = keep;
process.stderr.write = (chunk, ...rest) => { captured.push(String(chunk)); return orig.err(chunk, ...rest); };

// ---- safeStorage stand-ins -------------------------------------------------
const xor = (buf) => Buffer.from(buf.map((b) => b ^ 0x5a));
const keyring = {
  isEncryptionAvailable: () => true,
  getSelectedStorageBackend: () => 'gnome_libsecret',
  encryptString: (s) => Buffer.concat([Buffer.from('v11'), xor(Buffer.from(s, 'utf8'))]),
  decryptString: (b) => xor(b.subarray(3)).toString('utf8'),
};
const basicText = { ...keyring, getSelectedStorageBackend: () => 'basic_text' };
const noKeyring = { ...keyring, isEncryptionAvailable: () => false };

// ---- fake device with its control channel ----------------------------------
let ctl = null;
let unlock = null;
const children = [];

function spawnCtl() {
  const cp = spawn('python3', [CTL, '--scenario', 'normal', '--speed', '50'],
    { cwd: REPO_ROOT, stdio: ['pipe', 'pipe', 'pipe'] });
  children.push(cp);
  return new Promise((resolve, reject) => {
    let buf = '';
    let port = null;
    const waiters = [];
    const timer = setTimeout(() => reject(new Error('fake did not start in time')), 10000);
    cp.on('error', reject);
    cp.stdout.on('data', (d) => {
      buf += d.toString('utf8');
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        const m = line.match(/^LISTENING (\d+)$/);
        if (m) {
          port = Number(m[1]); clearTimeout(timer);
          resolve({
            base: `http://127.0.0.1:${port}`,
            send: (cmd) => new Promise((res) => { waiters.push(res); cp.stdin.write(JSON.stringify(cmd) + '\n'); }),
          });
          continue;
        }
        const w = waiters.shift();
        if (w) w(JSON.parse(line));
      }
    });
  });
}

before(async () => {
  ctl = await spawnCtl();
  process.env.TIINY_BASE = ctl.base;
  process.env.TIINYOS_LINUX_CONFIG = CFG;
  delete require.cache[require.resolve(path.join(REPO_ROOT, 'src', 'm3_unlock.js'))];
  unlock = require(path.join(REPO_ROOT, 'src', 'm3_unlock.js'));
});

after(() => {
  if (unlock) unlock.stop();
  for (const c of children) c.kill('SIGKILL');
  fs.rmSync(CFG, { recursive: true, force: true });
  console.error = orig.error; console.log = orig.log; console.warn = orig.warn;
  process.stderr.write = orig.err;
  // last check: whatever the module printed in any test, the passwords are not in it
  const all = captured.join('\n');
  assert.ok(all.includes('[M3-unlock] the Pocket refused the saved password'), 'the capture saw nothing: the check below would be empty');
  assert.ok(!all.includes(PW) && !all.includes(WRONG), 'a password reached the console');
});

const deps = { safeStorage: keyring, noStart: true };
const authState = async () => { const r = await ctl.send({ op: 'auth_state' }); delete r.ok; return r; };
const blob = () => path.join(CFG, 'unlock.bin');
const settings = () => JSON.parse(fs.readFileSync(path.join(CFG, 'unlock.json'), 'utf8'));

beforeEach(async () => {
  // a fresh install: switch off, nothing saved, device unlocked, nothing remembered
  fs.rmSync(CFG, { recursive: true, force: true });
  fs.mkdirSync(CFG, { recursive: true });
  await ctl.send({ op: 'unlock' });
  Object.assign(unlock.state, { notice: null, tries: 0, attempted: false, delayMs: unlock.EVERY_MS, busy: false, downSince: null });
});

async function saveWhileUnlocked(password = PW) {
  const r = await unlock.save({ password }, deps);
  assert.match(r.message, /next lock/);
  return r;
}

test('switched off (the default): a locked Pocket gets no POST', async () => {
  assert.strictEqual(unlock.enabled(), false);
  await ctl.send({ op: 'lock', password: PW });
  assert.deepStrictEqual(await unlock.tick(deps), { action: 'off' });
  const s = await authState();
  assert.strictEqual(s.locked, true);
  assert.strictEqual(s.auth_posts, 0);
});

test('saved while unlocked: no POST, 0600 file, encrypted bytes only, switch on', async () => {
  await saveWhileUnlocked();
  assert.strictEqual((await authState()).auth_posts, 0);
  const st = fs.statSync(blob());
  assert.strictEqual(st.mode & 0o777, 0o600);
  assert.ok(!fs.readFileSync(blob()).includes(Buffer.from(PW)), 'plaintext on disk');
  assert.strictEqual(unlock.loadPassword(deps), PW);
  assert.deepStrictEqual(settings(), { enabled: true, rejected: false });
  assert.strictEqual(fs.readdirSync(CFG).filter((f) => f.endsWith('.tmp')).length, 0);
  assert.strictEqual(unlock.itemFields(unlock.FORGET_ID).visible, true);
  assert.strictEqual(unlock.itemFields(unlock.TOGGLE_ID).checked, true);
});

test('switched on and locked: exactly one POST with the device id, then unlocked and quiet', async () => {
  await saveWhileUnlocked();
  await ctl.send({ op: 'lock', password: PW });
  assert.strictEqual((await unlock.tick(deps)).action, 'unlocked');
  assert.deepStrictEqual(await authState(), { locked: false, auth_posts: 1, last_device_id: 'fake-device-0001' });
  assert.strictEqual((await unlock.tick(deps)).action, 'none');
  assert.strictEqual((await authState()).auth_posts, 1);
  // the next reboot is a new lock: one more POST, no more
  await ctl.send({ op: 'lock', password: PW });
  assert.strictEqual((await unlock.tick(deps)).action, 'unlocked');
  assert.strictEqual((await authState()).auth_posts, 1);
});

test('wrong password: one POST, then stopped (also after a restart of the app) and the tray says so', async () => {
  await saveWhileUnlocked(WRONG);
  await ctl.send({ op: 'lock', password: PW });
  assert.strictEqual((await unlock.tick(deps)).action, 'rejected');
  assert.deepStrictEqual(unlock.itemFields(unlock.NOTICE_ID), { label: 'Pocket unlock failed: check the password', visible: true });
  for (let i = 0; i < 3; i++) assert.strictEqual((await unlock.tick(deps)).action, 'stopped');
  // a restart of the app forgets the in-memory state but not the refusal
  Object.assign(unlock.state, { notice: null, tries: 0, attempted: false });
  assert.strictEqual((await unlock.tick(deps)).action, 'stopped');
  const s = await authState();
  assert.strictEqual(s.auth_posts, 1);
  assert.strictEqual(s.locked, true);
  assert.strictEqual(settings().rejected, true);
});

test('Save while locked checks the password: a wrong one is not stored, the right one unlocks and clears the notice', async () => {
  await saveWhileUnlocked(WRONG);
  await ctl.send({ op: 'lock', password: PW });
  await unlock.tick(deps); // rejected
  const before = fs.readFileSync(blob());
  await assert.rejects(unlock.save({ password: 'Another-Wrong-Pw' }, deps), /refused this password/);
  assert.deepStrictEqual(fs.readFileSync(blob()), before);
  const r = await unlock.save({ password: PW }, deps);
  assert.match(r.message, /unlocked/i);
  assert.deepStrictEqual(await authState(), { locked: false, auth_posts: 3, last_device_id: 'fake-device-0001' });
  assert.deepStrictEqual(settings(), { enabled: true, rejected: false });
  assert.strictEqual(unlock.itemFields(unlock.NOTICE_ID).visible, false);
  assert.strictEqual(unlock.loadPassword(deps), PW);
});

test('a reboot right after an unlock (never seen unlocked) still gets its one POST', async () => {
  await saveWhileUnlocked();
  await ctl.send({ op: 'lock', password: PW });
  assert.strictEqual((await unlock.tick(deps)).action, 'unlocked');
  // the Pocket restarts before any poll sees it unlocked: gone, then locked again
  await ctl.send({ op: 'cut' });
  assert.strictEqual((await unlock.tick(deps)).action, 'unreachable');
  await ctl.send({ op: 'restore_power' });
  await ctl.send({ op: 'lock', password: PW });
  assert.strictEqual((await unlock.tick(deps)).action, 'unlocked');
  assert.strictEqual((await authState()).locked, false);
});

test('unreachable: no POST; looks every 10 s for 2 minutes (a restart), then back off up to 5 minutes', async () => {
  await saveWhileUnlocked();
  await ctl.send({ op: 'lock', password: PW });
  await ctl.send({ op: 'cut' });
  const waits = [];
  let clock = 1e12;
  const at = { ...deps, now: () => clock };
  for (const ms of [0, 10000, 60000, 110000, 125000, 185000, 300000, 600000, 900000]) {
    clock = 1e12 + ms;
    const r = await unlock.tick(at);
    assert.strictEqual(r.action, 'unreachable');
    waits.push(r.nextMs);
  }
  assert.deepStrictEqual(waits, [10000, 10000, 10000, 10000, 60000, 120000, 240000, 300000, 300000]);
  await ctl.send({ op: 'restore_power' });
  assert.strictEqual((await authState()).auth_posts, 0);
  // back on: the interval resets and the one POST happens
  assert.strictEqual((await unlock.tick(deps)).action, 'unlocked');
  assert.strictEqual(unlock.state.delayMs, unlock.EVERY_MS);
  assert.strictEqual((await authState()).auth_posts, 1);
});

test('no keyring: refused with the reason, nothing written (basic_text and unavailable)', async () => {
  await assert.rejects(unlock.save({ password: PW }, { ...deps, safeStorage: basicText }), /basic_text/);
  await assert.rejects(unlock.save({ password: PW }, { ...deps, safeStorage: noKeyring }), /no system keyring/);
  await assert.rejects(unlock.save({ password: PW }, { ...deps, safeStorage: null }), /safeStorage is not available/);
  assert.strictEqual(fs.existsSync(blob()), false);
  assert.strictEqual(unlock.enabled(), false);
  assert.strictEqual(unlock.storageProblem(keyring), null);
  // even a direct store call refuses
  assert.throws(() => unlock.storePassword(PW, { safeStorage: basicText }), /basic_text/);
  assert.strictEqual(fs.existsSync(blob()), false);
});

test('switched on by setup.sh but no password yet: tray asks for it, a lock gets no POST', async () => {
  unlock.writeSettings({ enabled: true });
  assert.deepStrictEqual(unlock.itemFields(unlock.NOTICE_ID), { label: 'Unlock Pocket: set the password', visible: true });
  await ctl.send({ op: 'lock', password: PW });
  assert.strictEqual((await unlock.tick(deps)).action, 'no-password');
  assert.strictEqual((await authState()).auth_posts, 0);
});

test('tray: checkbox on without a password opens the window and stays off; Forget removes the password and switches off', async () => {
  let opened = 0;
  const handlers = new Map();
  const fakeWin = { webContents: { guards: {}, on(ev, fn) { this.guards[ev] = fn; }, setWindowOpenHandler(fn) { this.openHandler = fn; } }, isDestroyed: () => false, show() {}, focus() {}, setMenu() {}, setMenuBarVisibility() {}, loadFile(f) { this.file = f; }, on() {} };
  const electron = {
    ipcMain: { handle: (c, fn) => handlers.set(c, fn), removeHandler: (c) => handlers.delete(c) },
    nativeTheme: { shouldUseDarkColors: false },
    BrowserWindow: function BrowserWindow(o) { opened++; fakeWin.opts = o; return fakeWin; },
  };
  assert.strictEqual(unlock.toggle(true, electron), 'window');
  assert.strictEqual(opened, 1);
  assert.strictEqual(unlock.enabled(), false);
  assert.deepStrictEqual([...handlers.keys()], ['m3:unlock:save']);
  const wp = fakeWin.opts.webPreferences;
  assert.deepStrictEqual([wp.contextIsolation, wp.nodeIntegration, path.basename(wp.preload)], [true, false, 'm3_unlock_preload.js']);
  assert.ok(fakeWin.file.endsWith('unlock.html') && fs.existsSync(fakeWin.file));
  // no navigation away from its own page, no new windows
  let prevented = false;
  fakeWin.webContents.guards['will-navigate']({ preventDefault() { prevented = true; } });
  assert.strictEqual(prevented, true);
  assert.deepStrictEqual(fakeWin.webContents.openHandler(), { action: 'deny' });
  // the channel answers only the window it belongs to
  assert.throws(() => handlers.get('m3:unlock:save')({ sender: {} }, { password: PW }), /Not allowed/);
  // with a password saved the checkbox just switches
  await saveWhileUnlocked();
  assert.strictEqual(unlock.toggle(false), 'off');
  assert.strictEqual(unlock.enabled(), false);
  assert.strictEqual(unlock.toggle(true), 'on');
  assert.strictEqual(unlock.enabled(), true);
  unlock.stop();
  unlock.forget();
  assert.strictEqual(fs.existsSync(blob()), false);
  assert.strictEqual(unlock.enabled(), false);
  assert.strictEqual(unlock.itemFields(unlock.FORGET_ID).visible, false);
  const labels = unlock.menuItems().map((i) => i.label);
  assert.deepStrictEqual(labels.slice(1), ['Unlock Pocket automatically', 'Forget Pocket password']);
});

test('password errors are recognised in the device and app shapes; masking hides the password and key-like values', () => {
  assert.strictEqual(unlock.isPasswordError({ error: 'password_wrong' }), true);
  assert.strictEqual(unlock.isPasswordError({ message: 'Incorrect password' }), true);
  assert.strictEqual(unlock.isPasswordError({ error: 'device_busy' }), false);
  assert.strictEqual(unlock.isPasswordError(null), false);
  const m = unlock.mask(`failed with ${PW} and {"auth_key":"abc","password":"${PW}"}`, PW);
  assert.ok(!m.includes(PW) && !m.includes('abc'), m);
});

test('a too long or empty password is refused before anything is sent', async () => {
  await assert.rejects(unlock.save({ password: '' }, deps), /Type the Pocket password/);
  await assert.rejects(unlock.save({ password: 'x'.repeat(257) }, deps), /longer than 256/);
  await assert.rejects(unlock.save(null, deps), /Type the Pocket password/);
  assert.strictEqual((await authState()).auth_posts, 0);
});
