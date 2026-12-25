// Agent-store web apps: the device list, the tray submenu, the window URL and
// the navigation rules. No network, no Electron: the JSON GET and fetch are
// injected, the tray is absent (so a refresh cannot rebuild anything).
'use strict';
// Closed local port: a device query started by start() fails at once instead of
// reaching the network.
process.env.TIINY_BASE = 'http://127.0.0.1:9';
// Settings in a scratch dir, never the user's ~/.config/tiinyos-linux.
process.env.TIINYOS_LINUX_CONFIG = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'm3-agents-cfg-'));
const { test } = require('node:test');
const assert = require('node:assert');
const agents = require('../../src/m3_agents');

delete globalThis.__m3Tray; // no tray in these tests: rebuildMenu must refuse

const services = (items) => ({ fetchJson: async () => items });
// Every submenu ends with the own-window switch.
const TAIL = ['separator', 'Open web agents in their own window'];
const labels = (items) => items.map((i) => i.label || i.type);

test('list: valid ids only, display names, running flag, sorted by name', async () => {
  const apps = await agents.list(services([
    { id: 'openhands', name: 'OpenHands', status: 'stopped' },
    { id: 'odysseus', title: 'Odysseus', status: 'running' },
    { id: 'deepseekharness', status: 'stopped' },
    { id: 'Bad Id', name: 'nope', status: 'running' },
    { id: '-leading', name: 'nope', status: 'running' },
    { id: 'x'.repeat(64), name: 'too long', status: 'running' },
    { id: 42, name: 'not a string', status: 'running' },
    null,
  ]));
  assert.deepStrictEqual(apps.map((a) => a.name), ['deepseekharness', 'Odysseus', 'OpenHands']);
  const odysseus = apps.find((a) => a.id === 'odysseus');
  assert.strictEqual(odysseus.running, true);
  assert.strictEqual(odysseus.status, 'running');
  const openhands = apps.find((a) => a.id === 'openhands');
  assert.strictEqual(openhands.running, false);
  assert.strictEqual(openhands.status, 'stopped'); // raw value kept for the label
  assert.strictEqual(apps.find((a) => a.id === 'deepseekharness').name, 'deepseekharness'); // no name -> id
});

test('list: any error or a non-array answer is an empty list', async () => {
  assert.deepStrictEqual(await agents.list({ fetchJson: async () => { throw new Error('HTTP 401'); } }), []);
  assert.deepStrictEqual(await agents.list({ fetchJson: async () => ({ detail: 'not a list' }) }), []);
});

test('menuItems: no app -> one disabled placeholder', async () => {
  await agents.refresh(services([]));
  const items = agents.menuItems();
  assert.deepStrictEqual(items[0], { id: 'm3-agent-none', label: agents.NO_APPS, enabled: false });
  assert.deepStrictEqual(labels(items), [agents.NO_APPS, ...TAIL]);
});

test('menuItems: running first by name, stopped show their raw status, then Refresh', async () => {
  await agents.refresh(services([
    { id: 'openhands', name: 'OpenHands', status: 'stopped' },
    { id: 'odysseus', name: 'Odysseus', status: 'running' },
  ]));
  const items = agents.menuItems();
  assert.deepStrictEqual(labels(items),
    ['● Odysseus', '○ OpenHands — stopped', 'separator', 'Refresh list', ...TAIL]);
  assert.strictEqual(items[0].id, 'm3-agent-odysseus');
  assert.strictEqual(typeof items[0].click, 'function');
  assert.strictEqual(items[3].id, 'm3-agent-refresh');
  // a status other than "running" is shown as-is (only "running" counts as running)
  await agents.refresh(services([{ id: 'n8n', name: 'n8n', status: 'starting' }]));
  assert.deepStrictEqual(labels(agents.menuItems()),
    ['○ n8n — starting', 'separator', 'Refresh list', ...TAIL]);
});

test('urlFor builds the device name served by Host header', () => {
  assert.strictEqual(agents.urlFor('odysseus'), 'http://odysseus.agent.tiiny.local/');
});

test('isSameOrigin: same host and port in, anything else out', () => {
  const app = agents.urlFor('odysseus');
  assert.strictEqual(agents.isSameOrigin('http://odysseus.agent.tiiny.local/chat/12', app), true);
  assert.strictEqual(agents.isSameOrigin('http://odysseus.agent.tiiny.local:8080/', app), false);
  assert.strictEqual(agents.isSameOrigin('http://openhands.agent.tiiny.local/', app), false);
  assert.strictEqual(agents.isSameOrigin('https://odysseus.agent.tiiny.local/', app), false);
  assert.strictEqual(agents.isSameOrigin('not a url', app), false);
});

test('externalAllowed: only http(s) may open in the system browser', () => {
  assert.strictEqual(agents.externalAllowed('http://example.org/x'), true);
  assert.strictEqual(agents.externalAllowed('https://example.org/x'), true);
  assert.strictEqual(agents.externalAllowed('file:///etc/passwd'), false);
  assert.strictEqual(agents.externalAllowed('javascript:alert(1)'), false);
  assert.strictEqual(agents.externalAllowed('data:text/html,<script>alert(1)</script>'), false);
  assert.strictEqual(agents.externalAllowed('about:blank'), false);
  assert.strictEqual(agents.externalAllowed(''), false);
});

test('fallbackPage: escaped text, Retry points at the app URL', () => {
  const url = agents.urlFor('odysseus');
  const page = decodeURIComponent(agents.fallbackPage({ name: '<b>X</b>', id: 'odysseus', url, state: 'down' }));
  assert.ok(page.includes('&lt;b&gt;X&lt;/b&gt; is installed on the Pocket but not running'), page.slice(0, 400));
  assert.ok(!page.includes('<b>X</b>'), 'device-supplied name must never reach the page raw');
  assert.ok(page.includes(`href="${url}${agents.START_HASH}"`), 'Start button');
  assert.ok(page.includes(`href="${url}"`), 'Retry button');
  const hosts = decodeURIComponent(agents.fallbackPage({ name: 'n8n', id: 'n8n', url, state: 'unresolved' }));
  assert.match(hosts, /The name n8n\.agent\.tiiny\.local is not set on this PC/);
});

test('probeApp: 502 is down, a resolver failure is "not set on this PC", 200 is ok', async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  const err = (code) => Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error(code), { code }) });

  globalThis.fetch = async () => ({ status: 502 });
  assert.strictEqual(await agents.probeApp('http://x.agent.tiiny.local/'), 'down');
  globalThis.fetch = async () => { throw err('ENOTFOUND'); };
  assert.strictEqual(await agents.probeApp('http://x.agent.tiiny.local/'), 'unresolved');
  globalThis.fetch = async () => { throw err('ECONNREFUSED'); };
  assert.strictEqual(await agents.probeApp('http://x.agent.tiiny.local/'), 'down');
  globalThis.fetch = async () => ({ status: 200 });
  assert.strictEqual(await agents.probeApp('http://x.agent.tiiny.local/'), 'ok');
});

test('refresh caches the list (that is what menuItems shows)', async () => {
  const apps = await agents.refresh(services([{ id: 'n8n', name: 'n8n', status: 'running' }]));
  assert.deepStrictEqual(apps.map((a) => a.id), ['n8n']);
  assert.strictEqual(agents.menuItems()[0].label, '● n8n');
});

test('start is idempotent (one timer for the whole app)', () => {
  assert.strictEqual(agents.start(), true);
  assert.strictEqual(agents.start(), false);
});

test('fallbackPage: starting has no buttons, failed shows the reason with Start and Retry', () => {
  const url = agents.urlFor('n8n');
  const starting = decodeURIComponent(agents.fallbackPage({ name: 'n8n', id: 'n8n', url, state: 'starting' }));
  assert.match(starting, /Starting n8n on the Pocket/);
  assert.ok(!starting.includes('<a '), 'no buttons while starting');
  const failed = decodeURIComponent(agents.fallbackPage({ name: 'n8n', id: 'n8n', url, state: 'failed', detail: 'HTTP 500 <oops>' }));
  assert.match(failed, /n8n did not start: HTTP 500 &lt;oops&gt;/);
  assert.ok(failed.includes(agents.START_HASH));
});

function fakeWin() {
  return { loaded: [], destroyed: false, isDestroyed() { return this.destroyed; }, loadURL(u) { this.loaded.push(u); } };
}
const page = (u) => decodeURIComponent(u);

test('startInWindow: starting page, then the app once the Pocket has started it', async () => {
  const win = fakeWin(); const url = agents.urlFor('odysseus'); const asked = [];
  const r = await agents.startInWindow(win, { id: 'odysseus', name: 'odysseus', url },
    { start: async (id) => { asked.push(id); }, probe: async () => 'ok' });
  assert.strictEqual(r, 'ok');
  assert.deepStrictEqual(asked, ['odysseus']);
  assert.match(page(win.loaded[0]), /Starting odysseus/);
  assert.strictEqual(win.loaded[1], url);
});

test('startInWindow: a refused start shows the reason, not a blank window', async () => {
  const win = fakeWin(); const url = agents.urlFor('odysseus');
  const r = await agents.startInWindow(win, { id: 'odysseus', name: 'odysseus', url },
    { start: async () => { throw new Error('the device refused to start "odysseus": HTTP 409'); } });
  assert.strictEqual(r, 'failed');
  assert.match(page(win.loaded[1]), /did not start: the device refused to start/);
});

test('startInWindow: a window closed meanwhile is left alone', async () => {
  const win = fakeWin(); const url = agents.urlFor('odysseus');
  const r = await agents.startInWindow(win, { id: 'odysseus', name: 'odysseus', url },
    { start: async () => { win.destroyed = true; }, probe: async () => 'ok' });
  assert.strictEqual(r, 'closed');
  assert.strictEqual(win.loaded.length, 1);
});

/* ---- the store's "Open" of a web agent ---- */

test('own window: off by default, the switch is saved and shown checked', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const file = path.join(process.env.TIINYOS_LINUX_CONFIG, 'agents.json');
  fs.rmSync(file, { force: true });
  assert.strictEqual(agents.ownWindow(), false);
  assert.strictEqual(agents.menuItems().at(-1).checked, false);
  agents.setOwnWindow(true);
  assert.strictEqual(agents.ownWindow(), true);
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { ownWindow: true });
  const sw = agents.menuItems().at(-1);
  assert.strictEqual(sw.id, agents.OWN_WINDOW_ID);
  assert.strictEqual(sw.type, 'checkbox');
  assert.strictEqual(sw.checked, true);
  sw.click({ checked: false }); // Electron flips .checked before the click
  assert.strictEqual(agents.ownWindow(), false);
  fs.writeFileSync(file, 'not json');
  assert.strictEqual(agents.ownWindow(), false); // unreadable settings = off
  fs.rmSync(file, { force: true });
});

test('storeId: store catalog id to agent id, anything odd is null', () => {
  assert.strictEqual(agents.storeId('wa-dailymail'), 'dailymail');
  assert.strictEqual(agents.storeId(' WA-DailyMail '), 'dailymail');
  assert.strictEqual(agents.storeId('odysseus'), 'odysseus');
  assert.strictEqual(agents.storeId('wa-'), null);
  assert.strictEqual(agents.storeId('wa-../x'), null);
  assert.strictEqual(agents.storeId(undefined), null);
});

test('openFromStore: our window only when switched on, else the browser (false)', async () => {
  const opened = [];
  const open = (id, url) => opened.push([id, url]);
  const url = 'http://192.168.2.114:9081/';
  assert.strictEqual(await agents.openFromStore(url, 'wa-dailymail', { enabled: () => false, open }), false);
  assert.strictEqual(await agents.openFromStore(url, 'wa-dailymail', { enabled: () => true, open }), true);
  assert.deepStrictEqual(opened, [['dailymail', url]]);
  // not http(s), or no usable id: left to the vendor
  assert.strictEqual(await agents.openFromStore('file:///etc/passwd', 'wa-dailymail', { enabled: () => true, open }), false);
  assert.strictEqual(await agents.openFromStore(url, 'wa-../x', { enabled: () => true, open }), false);
  assert.strictEqual(opened.length, 1);
});

test('start() installs the hook the patched store calls', () => {
  delete globalThis.__m3OpenWebAgent;
  agents.start();
  assert.strictEqual(globalThis.__m3OpenWebAgent, agents.openFromStore);
});
