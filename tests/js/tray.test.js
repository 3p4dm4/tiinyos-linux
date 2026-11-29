// Node tests for src/m3_tray.js (TiinyOS 1.1.0 tray items), with a stand-in
// for Electron's Menu/MenuItem: insert(pos, item) and items[].
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const tray = require(path.resolve(__dirname, '..', '..', 'src', 'm3_tray.js'));

const electron = { MenuItem: function MenuItem(o) { Object.assign(this, o); } };
function menu(items) {
  return { items: items.slice(), insert(i, it) { this.items.splice(i, 0, it); } };
}
// 1.1.0 on Linux: show window, settings, separator, quit
const base = () => menu([{ label: 'Show' }, { label: 'Settings' }, { type: 'separator' }, { label: 'Quit' }]);

test('Device and Control Panel go above the last separator, Quit stays last', () => {
  const m = base();
  assert.strictEqual(tray.extend(m, electron), true);
  assert.deepStrictEqual(m.items.map((i) => i.label || i.type),
    ['Show', 'Settings', 'separator', 'Device', 'Control Panel', 'separator', 'Quit']);
});

test('idempotent on the same menu', () => {
  const m = base();
  tray.extend(m, electron);
  assert.strictEqual(tray.extend(m, electron), false);
  assert.strictEqual(m.items.filter((i) => i.label === 'Device').length, 1);
});

test('no separator: items appended; not a menu: refused', () => {
  const m = menu([{ label: 'Quit' }]);
  tray.extend(m, electron);
  assert.deepStrictEqual(m.items.map((i) => i.label || i.type), ['Quit', 'separator', 'Device', 'Control Panel']);
  assert.strictEqual(tray.extend(null, electron), false);
});

test('clicks open the matching window module', () => {
  const m = base();
  tray.extend(m, electron);
  const dev = m.items.find((i) => i.label === 'Device');
  assert.strictEqual(typeof dev.click, 'function');
  assert.deepStrictEqual(tray.ITEMS.map((i) => i.module), ['./m3_performance', './m3_cp']);
});
