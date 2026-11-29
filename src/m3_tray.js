/* M3 — tray menu items for TiinyOS 1.1.0.
 *
 * 1.1.0 builds its tray menu at runtime (syncTrayMenu: show window,
 * settings, separator, quit) and hands it to the tray with setContextMenu.
 * tools/patch_v11.py calls extend(menu) right before that, so on Linux the
 * items are part of the menu the desktop shows from the start.
 *
 * The items go before the last separator (above Quit): separator, Device,
 * Control Panel. Idempotent per menu. 1.0.3 does not use this module: its
 * items are written into the minified bundle by tools/patch_main.py. */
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

function extend(menu, electron = require('electron')) {
  if (!menu || typeof menu.insert !== 'function') return false;
  if (menu.items.some((it) => it.id === ITEMS[0].id)) return false;
  let at = insertAt(menu.items);
  menu.insert(at++, new electron.MenuItem({ type: 'separator', id: 'm3-sep' }));
  for (const it of ITEMS) {
    menu.insert(at++, new electron.MenuItem({ id: it.id, label: it.label, click: () => open(it.module) }));
  }
  return true;
}

module.exports = { extend, ITEMS, insertAt };
