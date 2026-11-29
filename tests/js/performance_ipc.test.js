// Node test for the IPC that src/m3_performance.js registers at load, with a
// stand-in for the electron module (Module._load) and for m3_cp.js, so no
// window opens and no device is contacted.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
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
