// Node test for the IPC that src/m3_performance.js registers at load, with a
// stand-in for the electron module (Module._load) and for m3_cp.js, so no
// window opens and no device is contacted.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const SRC = path.resolve(__dirname, '..', '..', 'src');

function loadWithStubs() {
  const handlers = {};
  const electron = {
    ipcMain: { handle(ch, fn) { handlers[ch] = fn; }, removeHandler() {} },
    BrowserWindow: function BrowserWindow() { throw new Error('no window in this test'); },
  };
  let opened = 0;
  const cpPath = path.join(SRC, 'm3_cp.js');
  const perfPath = path.join(SRC, 'm3_performance.js');
  delete require.cache[perfPath];
  require.cache[cpPath] = { id: cpPath, filename: cpPath, loaded: true,
    exports: { open: async () => { opened++; } } };
  const orig = Module._load;
  Module._load = function (req, ...rest) { return req === 'electron' ? electron : orig.call(this, req, ...rest); };
  try { require(perfPath); } finally { Module._load = orig; }
  return { handlers, opened: () => opened, cleanup() { delete require.cache[cpPath]; delete require.cache[perfPath]; } };
}

test('m3:device:openControlPanel opens the Control Panel through m3_cp.open(), like the tray item', async () => {
  const s = loadWithStubs();
  try {
    assert.equal(typeof s.handlers['m3:device:openControlPanel'], 'function');
    assert.deepEqual(await s.handlers['m3:device:openControlPanel']({}), { ok: true });
    assert.equal(s.opened(), 1);
  } finally { s.cleanup(); }
});

/* The "Device names in /etc/hosts" channels (m3_hosts.js → tools/setup_hosts.sh).
 * TIINY_SETUP_HOSTS points at the repo script and TIINY_HOSTS_FILE at a temp
 * file, so the real /etc/hosts, sudo and the network stay out: a rejected
 * address runs nothing at all, and --remove with no block does not look for a
 * device either. */
test('m3:device:hosts:* wires m3_hosts: a bad address is refused before anything runs, remove reaches the script', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'perf-hosts-'));
  const hostsFile = path.join(tmp, 'hosts');
  const BASE = '127.0.0.1\tlocalhost\n';
  fs.writeFileSync(hostsFile, BASE);
  process.env.TIINY_SETUP_HOSTS = path.join(SRC, '..', 'tools', 'setup_hosts.sh');
  process.env.TIINY_HOSTS_FILE = hostsFile;
  const s = loadWithStubs();
  try {
    for (const ch of ['status', 'preview', 'apply', 'remove'])
      assert.equal(typeof s.handlers['m3:device:hosts:' + ch], 'function', `handler m3:device:hosts:${ch}`);
    // whatever the renderer sends that is not a dotted IPv4 stops in m3_hosts
    for (const bad of ['10.0.0.2 --remove', 'not-an-ip', '300.1.1.1']) {
      const r = await s.handlers['m3:device:hosts:apply'](null, bad);
      assert.equal(r.ok, false, `must refuse ${bad}`);
      assert.match(r.out, /Not an IPv4 address/);
    }
    assert.equal(fs.readFileSync(hostsFile, 'utf8'), BASE, 'nothing was written');
    const rm = await s.handlers['m3:device:hosts:remove'](null);
    assert.equal(rm.ok, true, rm.out);
    assert.match(rm.out, /nothing to remove/);
    assert.equal(fs.readFileSync(hostsFile, 'utf8'), BASE);
  } finally {
    s.cleanup();
    delete process.env.TIINY_SETUP_HOSTS;
    delete process.env.TIINY_HOSTS_FILE;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
