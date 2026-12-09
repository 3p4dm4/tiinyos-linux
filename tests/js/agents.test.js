// Agent-store web apps: the device list, the tray submenu, the window URL and
// the navigation rules. No network, no Electron: the JSON GET and fetch are
// injected, the tray is absent (so a refresh cannot rebuild anything).
'use strict';
// Closed local port: a device query started by start() fails at once instead of
// reaching the network.
process.env.TIINY_BASE = 'http://127.0.0.1:9';
const { test } = require('node:test');
const assert = require('node:assert');
const agents = require('../../src/m3_agents');

delete globalThis.__m3Tray; // no tray in these tests: rebuildMenu must refuse

const services = (items) => ({ fetchJson: async () => items });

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
  assert.deepStrictEqual(agents.menuItems(),
    [{ id: 'm3-agent-none', label: agents.NO_APPS, enabled: false }]);
});

test('menuItems: running first by name, stopped show their raw status, then Refresh', async () => {
  await agents.refresh(services([
    { id: 'openhands', name: 'OpenHands', status: 'stopped' },
    { id: 'odysseus', name: 'Odysseus', status: 'running' },
  ]));
  const items = agents.menuItems();
  assert.deepStrictEqual(items.map((i) => i.label || i.type),
    ['● Odysseus', '○ OpenHands — stopped', 'separator', 'Refresh list']);
  assert.strictEqual(items[0].id, 'm3-agent-odysseus');
  assert.strictEqual(typeof items[0].click, 'function');
  assert.strictEqual(items[3].id, 'm3-agent-refresh');
  // a status other than "running" is shown as-is (only "running" counts as running)
  await agents.refresh(services([{ id: 'n8n', name: 'n8n', status: 'starting' }]));
  assert.deepStrictEqual(agents.menuItems().map((i) => i.label || i.type),
    ['○ n8n — starting', 'separator', 'Refresh list']);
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
  assert.ok(page.includes('&lt;b&gt;X&lt;/b&gt; is not running on the Pocket'), page.slice(0, 400));
  assert.ok(!page.includes('<b>X</b>'), 'device-supplied name must never reach the page raw');
  assert.ok(page.includes('Start it from the agent store, then Retry'));
  assert.ok(page.includes(`href="${url}"`));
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
