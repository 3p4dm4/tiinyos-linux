// Node tests for src/m3_update.js (in-app "update available"), no network:
// GitHub and update.sh are stand-ins.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const CFG = fs.mkdtempSync(path.join(os.tmpdir(), 'm3-update-cfg-'));
process.env.TIINYOS_LINUX_CONFIG = CFG;
delete process.env.TIINYOS_LINUX_NO_UPDATE_CHECK;
const up = require(path.resolve(__dirname, '..', '..', 'src', 'm3_update.js'));

const info = (version) => () => ({ version, repo: '/repo', clone: '/clone' });
const latest = (tag, body = '') => async () => ({ tag, url: 'https://github.com/3p4dm4/tiinyos-linux/releases/tag/' + tag, body });

test('semver comparison', () => {
  assert.strictEqual(up.newer('0.6.1', '0.6.0'), true);
  assert.strictEqual(up.newer('v1.0.0', '0.9.9'), true);
  assert.strictEqual(up.newer('0.6.0', '0.6.0'), false);
  assert.strictEqual(up.newer('0.5.9', '0.6.0'), false);
  assert.strictEqual(up.newer('0.10.0', '0.9.0'), true);
  assert.strictEqual(up.newer('junk', '0.6.0'), false);
});

test('a newer release shows the tray item with its version', async () => {
  let changed = 0;
  const s = await up.check({ installInfo: info('0.6.0'), fetchLatest: latest('v0.6.1', 'Install …\nAlready installed: x\n\nFixes.'), onChange: () => changed++ });
  assert.strictEqual(s.newer, true);
  assert.strictEqual(s.latest, '0.6.1');
  assert.strictEqual(s.notes, 'Fixes.');
  assert.strictEqual(changed, 1);
  assert.deepStrictEqual(up.itemFields(up.ITEM_ID), { label: 'Update available: 0.6.1', visible: true });
});

test('same or older release: item hidden; errors keep it hidden', async () => {
  await up.check({ installInfo: info('0.6.1'), fetchLatest: latest('v0.6.1'), onChange: () => {} });
  assert.strictEqual(up.itemFields(up.ITEM_ID).visible, false);
  const s = await up.check({ installInfo: info('0.6.1'), fetchLatest: async () => { throw new Error('offline'); }, onChange: () => {} });
  assert.strictEqual(s.error, 'offline');
  assert.strictEqual(up.itemFields(up.ITEM_ID).visible, false);
});

test('a release page outside the repo is replaced by the releases list', async () => {
  const s = await up.check({ installInfo: info('0.6.0'), fetchLatest: async () => ({ tag: 'v0.7.0', url: 'https://evil.example/x', body: '' }), onChange: () => {} });
  assert.strictEqual(s.url, 'https://github.com/3p4dm4/tiinyos-linux/releases/');
});

test('the switch: saved off, read back, env var wins', () => {
  assert.strictEqual(up.enabled(), true);
  up.setEnabled(false);
  assert.strictEqual(up.enabled(), false);
  assert.strictEqual(up.itemFields(up.TOGGLE_ID).checked, false);
  assert.strictEqual(up.start(), false); // switched off: no timers
  up.setEnabled(true);
  assert.strictEqual(up.enabled(), true);
  process.env.TIINYOS_LINUX_NO_UPDATE_CHECK = '1';
  assert.strictEqual(up.enabled(), false);
  delete process.env.TIINYOS_LINUX_NO_UPDATE_CHECK;
});

test('no install file (not installed by install.sh): no check started', () => {
  assert.strictEqual(up.start(), false);
});

test('installInfo reads <clone>/tiinyos-linux.json and refuses a bad one', () => {
  const clone = fs.mkdtempSync(path.join(os.tmpdir(), 'm3-update-clone-'));
  const res = path.join(clone, 'electron', 'resources');
  fs.mkdirSync(res, { recursive: true });
  fs.writeFileSync(path.join(clone, 'tiinyos-linux.json'), JSON.stringify({ version: '0.6.0', repo: '/home/u/tiinyos-linux' }));
  assert.deepStrictEqual(up.installInfo(res), { version: '0.6.0', repo: '/home/u/tiinyos-linux', clone });
  fs.writeFileSync(path.join(clone, 'tiinyos-linux.json'), JSON.stringify({ version: '0.6.0', repo: 'relative' }));
  assert.strictEqual(up.installInfo(res), null);
});

test('runUpdate runs update.sh --no-restart on the clone and reports the exit', async () => {
  let args = null;
  const spawn = (cmd, a, o) => {
    args = { cmd, a, cwd: o.cwd };
    const p = new EventEmitter(); p.stdout = new EventEmitter(); p.stderr = new EventEmitter();
    setImmediate(() => { p.stdout.emit('data', Buffer.from('version 0.6.0 → 0.6.1\n')); p.emit('close', 0); });
    return p;
  };
  const r = await up.runUpdate({ repo: '/repo', clone: '/clone' }, spawn);
  assert.deepStrictEqual(args, { cmd: 'bash', a: ['/repo/update.sh', '--no-restart', '--clone-dir', '/clone'], cwd: '/repo' });
  assert.strictEqual(r.ok, true);
  assert.match(r.out, /0\.6\.1/);
});

test('summary drops the install block and trims long notes', () => {
  assert.strictEqual(up.summary('Install …\nAlready installed: run x\n\nA.\n\n### Added\n- b'), 'A.\n\n### Added\n- b');
  const long = up.summary('word '.repeat(400), 50);
  assert.ok(long.length <= 52 && long.endsWith('…'));
});
