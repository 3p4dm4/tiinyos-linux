/* M3 — preload of the "Unlock Pocket automatically" window (src/unlock.html).
 * One function, one channel: the page hands the typed password to main and
 * gets back {ok, message} or a rejected promise with a readable sentence.
 * Nothing else of Electron or of the vendor app's IPC is reachable from it. */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('m3unlock', {
  save: (password) => ipcRenderer.invoke('m3:unlock:save', { password: String(password) }),
});
