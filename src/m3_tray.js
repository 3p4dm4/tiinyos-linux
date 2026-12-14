/* M3 — tray menu items for TiinyOS 1.1.0.
 *
 * 1.1.0 builds its tray menu at runtime (syncTrayMenu: show window,
 * settings, separator, quit) and hands it to the tray with setContextMenu.
 * tools/patch_v11.py calls extend(menu) right before that, so on Linux the
 * items are part of the menu the desktop shows from the start.
 *
 * The items go before the last separator (above Quit): separator, Device,
 * Control Panel, Agent apps (submenu, from src/m3_agents.js: the agent-store
 * web apps installed on the Pocket), the update items (src/m3_update.js) and
 * the automatic-unlock items (src/m3_unlock.js). Idempotent per menu. 1.0.3 does not use
 * this module: its items are written into the minified bundle by
 * tools/patch_main.py. */
'use strict';

const ITEMS = [
  { id: 'm3-device', label: 'Device', module: './m3_performance' },
  { id: 'm3-cp', label: 'Control Panel', module: './m3_cp' },
];

function open(mod) {
  try { require(mod).open(); } catch (e) { console.error(`[M3] open ${mod}:`, e); }
}

/* Index where our block goes: before the last separator, else at the end. */
function insertAt(items) {
  for (let i = items.length - 1; i >= 0; i--) if (items[i].type === 'separator') return i;
  return items.length;
}

/* Submenu template for the agent-store web apps (src/m3_agents.js). Any error
 * — module missing, device never queried — keeps the entry with a disabled
 * placeholder instead of dropping it from the tray. */
function agentsSubmenu() {
  try {
    const items = require('./m3_agents').menuItems();
    if (Array.isArray(items) && items.length) return items;
  } catch (e) { console.error('[M3] agent apps submenu:', e); }
  return [{ id: 'm3-agent-none', label: 'No agent apps (sign in, then Refresh list)', enabled: false }];
}

function extend(menu, electron = require('electron')) {
  if (!menu || typeof menu.insert !== 'function') return false;
  if (menu.items.some((it) => it.id === ITEMS[0].id)) return false;
  let at = insertAt(menu.items);
  menu.insert(at++, new electron.MenuItem({ type: 'separator', id: 'm3-sep' }));
  for (const it of ITEMS) {
    menu.insert(at++, new electron.MenuItem({ id: it.id, label: it.label, click: () => open(it.module) }));
  }
  menu.insert(at++, new electron.MenuItem({ id: 'm3-agents', label: 'Agent apps', submenu: agentsSubmenu() }));
  // "Update available: X" (hidden until a newer release exists) and the
  // "Check for updates" switch, from src/m3_update.js; then its daily check.
  try {
    const update = require('./m3_update');
    for (const it of update.menuItems()) menu.insert(at++, new electron.MenuItem(it));
    update.start();
  } catch (e) { console.error('[M3] update check:', e); }
  // "Unlock Pocket automatically" (opt-in), its failure notice and "Forget
  // Pocket password", from src/m3_unlock.js; then its watcher (only when on).
  try {
    const unlock = require('./m3_unlock');
    for (const it of unlock.menuItems()) menu.insert(at++, new electron.MenuItem(it));
    unlock.start();
  } catch (e) { console.error('[M3] auto unlock:', e); }
  // m3_agents rebuilds this menu when the app list changes, and keeps the list
  // fresh on its own (60 s, unref'd). Both idempotent.
  try {
    const agents = require('./m3_agents');
    agents.setTrayMenu(menu);
    agents.start();
  } catch (e) { console.error('[M3] agent apps:', e); }
  return true;
}

module.exports = { extend, ITEMS, insertAt, agentsSubmenu };
