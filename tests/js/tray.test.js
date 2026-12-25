// Node tests for src/m3_tray.js (TiinyOS 1.1.0 tray items), with a stand-in
// for Electron's Menu/MenuItem: insert(pos, item) and items[].
// TIINY_BASE points the device queries at a closed local port, so the agent
// list refresh started by extend() fails fast instead of reaching the network.
'use strict';
process.env.TIINY_BASE = 'http://127.0.0.1:9';
// settings of the update check and the auto unlock: a scratch dir, never the user's
process.env.TIINYOS_LINUX_CONFIG = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'm3-tray-cfg-'));
const { test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const tray = require(path.resolve(__dirname, '..', '..', 'src', 'm3_tray.js'));
const agents = require(path.resolve(__dirname, '..', '..', 'src', 'm3_agents.js'));

// src/m3_unlock.js items: failure notice (hidden), the switch, Forget (hidden)
const UNLOCK = ['Pocket unlock failed: check the password', 'Unlock Pocket automatically', 'Forget Pocket password'];
const electron = { MenuItem: function MenuItem(o) { Object.assign(this, o); } };
function menu(items) {
  return { items: items.slice(), insert(i, it) { this.items.splice(i, 0, it); } };
}
// 1.1.0 on Linux: show window, settings, separator, quit
const base = () => menu([{ label: 'Show' }, { label: 'Settings' }, { type: 'separator' }, { label: 'Quit' }]);

test('Device, Control Panel and Agent apps go above the last separator, Quit stays last', () => {
  const m = base();
  assert.strictEqual(tray.extend(m, electron), true);
  assert.deepStrictEqual(m.items.map((i) => i.label || i.type),
    ['Show', 'Settings', 'separator', 'Device', 'Control Panel', 'Agent apps', 'Update available', 'Check for updates', ...UNLOCK, 'separator', 'Quit']);
});

test('idempotent on the same menu', () => {
  const m = base();
  tray.extend(m, electron);
  assert.strictEqual(tray.extend(m, electron), false);
  assert.strictEqual(m.items.filter((i) => i.label === 'Device').length, 1);
  assert.strictEqual(m.items.filter((i) => i.label === 'Agent apps').length, 1);
});

test('no separator: items appended; not a menu: refused', () => {
  const m = menu([{ label: 'Quit' }]);
  tray.extend(m, electron);
  assert.deepStrictEqual(m.items.map((i) => i.label || i.type),
    ['Quit', 'separator', 'Device', 'Control Panel', 'Agent apps', 'Update available', 'Check for updates', ...UNLOCK]);
  assert.strictEqual(tray.extend(null, electron), false);
});

test('clicks open the matching window module', () => {
  const m = base();
  tray.extend(m, electron);
  const dev = m.items.find((i) => i.label === 'Device');
  assert.strictEqual(typeof dev.click, 'function');
  assert.deepStrictEqual(tray.ITEMS.map((i) => i.module), ['./m3_performance', './m3_cp']);
});

test('Agent apps is a submenu: placeholder while no app is known (device unreachable)', () => {
  const m = base();
  tray.extend(m, electron);
  const item = m.items.find((i) => i.id === 'm3-agents');
  assert.strictEqual(item.label, 'Agent apps');
  assert.deepStrictEqual(item.submenu[0], { id: 'm3-agent-none', label: agents.NO_APPS, enabled: false });
  assert.strictEqual(item.submenu.at(-1).id, agents.OWN_WINDOW_ID);
});

test('the tray menu is handed to m3_agents, so a refresh can rebuild it', () => {
  const m = base();
  tray.extend(m, electron);
  // rebuildMenu needs a tray; without one it must refuse instead of throwing.
  delete globalThis.__m3Tray;
  assert.strictEqual(agents.rebuildMenu({ Menu: { buildFromTemplate: () => { throw new Error('must not run'); } } }), false);
  // with a tray + menu, the rebuild copies the items and replaces our submenu.
  let handed = null;
  globalThis.__m3Tray = { setContextMenu: (next) => { handed = next; } };
  const built = { name: 'menu2', items: [] };
  agents.setTrayMenu(m);
  assert.strictEqual(agents.rebuildMenu({ Menu: { buildFromTemplate: (t) => (built.items = t, built) } }), true);
  assert.strictEqual(handed, built);
  assert.deepStrictEqual(built.items.map((i) => i.label || i.type),
    ['Show', 'Settings', 'separator', 'Device', 'Control Panel', 'Agent apps', 'Update available', 'Check for updates', ...UNLOCK, 'separator', 'Quit']);
  const agentsItem = built.items.find((i) => i.label === 'Agent apps');
  assert.deepStrictEqual(agentsItem.submenu[0], { id: 'm3-agent-none', label: agents.NO_APPS, enabled: false });
  assert.strictEqual(agentsItem.submenu.at(-1).id, agents.OWN_WINDOW_ID);
  // the other items keep their click handlers (the rebuild copies them)
  assert.strictEqual(typeof built.items.find((i) => i.label === 'Device').click, 'function');
  assert.strictEqual(built.items.find((i) => i.type === 'separator').type, 'separator');
  delete globalThis.__m3Tray;
  agents.setTrayMenu(null);
});
