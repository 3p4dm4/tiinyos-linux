/* Unit tests for src/m3_webapps.js. No network, no electron: every I/O verb is
 * injected through the opts the client accepts. They pin the contract observed on
 * the device (id normalization, catalog filter, generic SSE parsing, start ->
 * running -> ready, idempotent stop) and the security rule that neither the
 * authKey nor the compose file ever reaches a returned string. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const wa = require('../../src/m3_webapps');

// token-shaped on purpose: the redaction tests need something a real key looks like
const FAKE_KEY = 'FAKE-dev-key-' + 'z'.repeat(24);
const FAKE_TOKEN = 'sk-' + 'q'.repeat(31);

const jsonRes = (obj, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => obj, text: async () => JSON.stringify(obj) });
const textRes = (text, status = 200) => ({ ok: status >= 200 && status < 300, status, text: async () => text });
const sseRes = (chunks, status = 200) => ({
  ok: status >= 200 && status < 300, status,
  text: async () => chunks.join(''),
  body: (async function* () { for (const c of chunks) yield Buffer.from(c); })(),
});

// Fake device: records every request, drives the clock with sleep() so the
// polling loops are exercised without waiting.
function harness({ services, catalog, stream, http } = {}) {
  const calls = [];
  const sleeps = [];
  const clock = { t: 0 };
  let servicesCalls = 0;
  const d = {
    base: 'http://device.test',
    authKey: () => FAKE_KEY,
    now: () => clock.t,
    sleep: async (ms) => { sleeps.push(ms); clock.t += ms; },
    fetch: async (url, init = {}) => {
      const path = String(url).replace('http://device.test', '');
      calls.push({ path, method: init.method || 'GET', headers: init.headers || {} });
      if (path === '/api/services/apps/metadata') return catalog || jsonRes({ app: [] });
      if (path === '/api/services') { servicesCalls += 1; return services(servicesCalls); }
      if (/^\/api\/services\/[^/]+\/start\/stream$/.test(path)) return stream || sseRes([]);
      if (/^\/api\/services\/[^/]+\/stop$/.test(path)) return d.stopRes || jsonRes({ ok: true });
      throw new Error('unexpected request ' + (init.method || 'GET') + ' ' + path);
    },
    request: async () => {
      const next = http.shift();
      if (next instanceof Error) throw next;
      return next;
    },
  };
  return { d, calls, sleeps, clock, setStop: (r) => { d.stopRes = r; } };
}

const authOk = (call) => call.headers.Authorization === 'Bearer ' + FAKE_KEY;

test('normalizeId: trim, lowercase, wa- prefix removed', () => {
  assert.equal(wa.normalizeId('wa-openhands'), 'openhands');
  assert.equal(wa.normalizeId('  WA-N8N '), 'n8n');
  assert.equal(wa.normalizeId('openhands'), 'openhands');
  assert.equal(wa.normalizeId('waffle'), 'waffle'); // only the wa- prefix, not any wa
  assert.equal(wa.normalizeId(undefined), '');
});

test('appUrl: vendor vhost on port 80, trailing slash', () => {
  assert.equal(wa.appUrl('wa-n8n'), 'http://n8n.agent.tiiny.local/');
  assert.equal(wa.appUrl(' OpenWebUI '), 'http://openwebui.agent.tiiny.local/');
});

test('catalog: only "web" platforms, mapped to our fields', async () => {
  const { d } = harness({ catalog: jsonRes({
    app: [
      { app_id: 'wa-n8n', app_name: 'n8n', app_desc: 'workflow', icon: 'i.png', coming_soon: false, is_built_in: true, platforms: [{ name: 'web', app_type: 'browser', app_version: 'v2.42.6', app_size: 449138684, status: 2 }] },
      { app_id: 'wa-tiinyvisuals', app_name: 'TiinyImage', app_desc: 'images', icon: 'j.png', platforms: [{ name: 'web', app_version: 'v1.1.2', app_size: 107308239 }] }, // no app_type at all (measured)
      { app_id: 'KiloCode-Tiiny', app_name: 'KiloCode', platforms: [{ name: 'extension', app_type: 'extension' }] },
      { app_id: 'wa-weird', app_name: 'Weird', platforms: [{ name: 'web', app_type: 'native' }] },
      { app_id: 'wa-noplatform', app_name: 'None' },
    ],
  }) });
  const cat = await wa.catalog(d);
  assert.deepEqual(cat, [
    { appId: 'wa-n8n', id: 'n8n', name: 'n8n', desc: 'workflow', icon: 'i.png', version: 'v2.42.6', size: 449138684 },
    { appId: 'wa-tiinyvisuals', id: 'tiinyvisuals', name: 'TiinyImage', desc: 'images', icon: 'j.png', version: 'v1.1.2', size: 107308239 },
  ]);
});

test('parseEvent: generic, no invented semantics', () => {
  assert.deepEqual(wa.parseEvent('data: {"step":"pulling"}'), { step: 'pulling' });
  assert.equal(wa.parseEvent('data: plain text'), 'plain text');
  assert.equal(wa.parseEvent('data: [DONE]'), '[DONE]');
  assert.equal(wa.parseEvent('data:'), null);
  assert.equal(wa.parseEvent(': keep-alive'), null);
  assert.equal(wa.parseEvent('event: message'), null);
  assert.equal(wa.parseEvent(''), null);
});

test('installed: id/name/status only - compose_file and env_file never leave the client', async () => {
  const raw = [{ id: 'openhands', name: 'openhands', description: 'd', status: 'stopped',
    compose_file: 'services:\n  app:\n    OPENH..._KEY: ' + FAKE_TOKEN + '\n', env_file: '/etc/x',
    ports: '8000:8000', cloud_app_id: 'wa-openhands' }];
  const { d } = harness({ services: () => jsonRes(raw) });
  const list = await wa.installed(d);
  assert.deepEqual(list, [{ id: 'openhands', name: 'openhands', status: 'stopped' }]);
  assert.ok(!JSON.stringify(list).includes(FAKE_TOKEN));
  assert.ok(!JSON.stringify(list).includes('compose_file'));
});

test('start: stream events forwarded, waits for running, then ready over the Host probe', async () => {
  const { d, calls, sleeps } = harness({
    services: (n) => jsonRes([{ id: 'openhands', name: 'openhands', status: n === 1 ? 'stopped' : 'running' }]),
    stream: sseRes([': keep-alive\n', 'data: {"step":"pulling"}\ndata: not json\n', 'data: {"step":"up"}']),
    http: [502, 200],
  });
  const events = [];
  const res = await wa.start('wa-openhands', { ...d, onEvent: (e) => events.push(e), healthPollMs: 1000 });
  // the fake clock only moves on sleep(): 1000 ms is the single health retry
  assert.deepEqual(res, { url: 'http://openhands.agent.tiiny.local/', tookMs: 1000, ready: true });
  // generic parse: JSON objects become values, anything else stays a string, junk lines are skipped
  assert.deepEqual(events, [{ step: 'pulling' }, 'not json', { step: 'up' }]);
  const post = calls.find((c) => c.method === 'POST');
  assert.equal(post.path, '/api/services/openhands/start/stream');
  assert.equal(post.headers.Accept, 'application/json, text/event-stream');
  assert.ok(authOk(post), 'start must carry the bearer auth');
  assert.ok(sleeps.includes(1000), 'the health retry must wait between attempts');
});

test('start: polls with pollMs until the device says running', async () => {
  const { d, sleeps } = harness({
    services: (n) => jsonRes([{ id: 'n8n', name: 'n8n', status: n < 4 ? 'starting' : 'running' }]),
    http: [200],
  });
  const res = await wa.start('n8n', { ...d, timeoutMs: 90000, pollMs: 3000 });
  assert.equal(res.ready, true);
  // call 1 is the installed-check, then 'starting' twice -> two waits, then running
  assert.deepEqual(sleeps, [3000, 3000]);
});

test('start: timeout reports the last status seen', async () => {
  const { d } = harness({ services: () => jsonRes([{ id: 'n8n', name: 'n8n', status: 'starting' }]) });
  await assert.rejects(() => wa.start('wa-n8n', { ...d, timeoutMs: 9000, pollMs: 3000 }),
    /did not reach status "running" within 9000 ms \(last status: starting\)/);
});

test('start: a service the device does not know is "not installed", and nothing is POSTed', async () => {
  const { d, calls } = harness({ services: () => jsonRes([]) });
  await assert.rejects(() => wa.start('wa-dify', { ...d }), /"wa-dify" is not installed/);
  assert.equal(calls.filter((c) => c.method === 'POST').length, 0);
});

test('start: refusal is a human message with no token in it', async () => {
  const { d } = harness({
    services: () => jsonRes([{ id: 'dify', name: 'dify', status: 'stopped' }]),
    stream: textRes('docker login failed key=' + FAKE_TOKEN, 500),
  });
  await assert.rejects(() => wa.start('wa-dify', { ...d }), (e) => {
    assert.match(e.message, /the device refused to start "dify": HTTP 500/);
    assert.ok(!e.message.includes(FAKE_TOKEN), 'token must be masked');
    assert.ok(!e.message.includes(FAKE_KEY), 'authKey must never be echoed');
    return true;
  });
});

test('start: device unreachable is named as such', async () => {
  const d = { ...harness({ services: () => jsonRes([]) }).d, fetch: async () => { throw new Error('connect ETIMEDOUT 172.23.6.165:80'); } };
  await assert.rejects(() => wa.start('wa-n8n', d), /device not reachable at http:\/\/device\.test/);
});

test('start: missing authKey fails before any request', async () => {
  const { d, calls } = harness({ services: () => jsonRes([]) });
  await assert.rejects(() => wa.start('wa-n8n', { ...d, authKey: () => '' }), /authKey not found/);
  assert.equal(calls.length, 0);
});

test('stop: idempotent — a refusal for something not running is success', async () => {
  const { d, setStop } = harness({ services: () => jsonRes([{ id: 'n8n', name: 'n8n', status: 'stopped' }]) });
  setStop(textRes('not running', 500));
  assert.deepEqual(await wa.stop('wa-n8n', d), { id: 'n8n', ok: true, status: 'stopped' });
});

test('stop: a real refusal while running is an error', async () => {
  const { d, setStop, calls } = harness({ services: () => jsonRes([{ id: 'n8n', name: 'n8n', status: 'running' }]) });
  setStop(textRes('docker: container is paused ' + FAKE_TOKEN, 500));
  await assert.rejects(() => wa.stop('wa-n8n', d), (e) => {
    assert.match(e.message, /the device refused to stop "n8n": HTTP 500/);
    assert.ok(!e.message.includes(FAKE_TOKEN));
    return true;
  });
  assert.ok(calls.some((c) => c.method === 'POST' && c.path === '/api/services/n8n/stop'));
});

test('stop: accepted by the device is a plain ok, no unverified status claimed', async () => {
  const { d, calls } = harness({ services: () => jsonRes([{ id: 'n8n', name: 'n8n', status: 'running' }]) });
  assert.deepEqual(await wa.stop('wa-n8n', d), { id: 'n8n', ok: true });
  const post = calls.find((c) => c.method === 'POST');
  assert.equal(post.path, '/api/services/n8n/stop');
  assert.ok(authOk(post), 'stop must carry the bearer auth');
});

test('start: a final stream line with no newline still reaches onEvent', async () => {
  const { d } = harness({
    services: () => jsonRes([{ id: 'n8n', name: 'n8n', status: 'running' }]),
    stream: sseRes(['data: {"a":1}\ndata: tail-no-newline']), http: [200],
  });
  const events = [];
  await wa.start('n8n', { ...d, onEvent: (e) => events.push(e) });
  assert.deepEqual(events, [{ a: 1 }, 'tail-no-newline']);
});

test('start: container running but web UI silent is reported (ready:false), not thrown', async () => {
  const { d } = harness({ services: () => jsonRes([{ id: 'dify', name: 'dify', status: 'running' }]), http: [502, 502, 502, 502] });
  const res = await wa.start('wa-dify', { ...d, healthTries: 4, healthPollMs: 1000 });
  assert.equal(res.ready, false);
  assert.equal(res.url, 'http://dify.agent.tiiny.local/');
});

test('health / isUp: 2xx-3xx up, 404 unknown vhost and 502 down, errors down', async () => {
  const mk = (http) => harness({ http }).d;
  assert.deepEqual(await wa.health('wa-n8n', mk([200])), { up: true, status: 200 });
  assert.deepEqual(await wa.health('wa-n8n', mk([302])), { up: true, status: 302 });
  assert.deepEqual(await wa.health('wa-n8n', mk([502])), { up: false, status: 502 });
  assert.deepEqual(await wa.health('wa-n8n', mk([404])), { up: false, status: 404 });
  const bad = await wa.health('wa-n8n', mk([new Error('connect EHOSTUNREACH')]));
  assert.equal(bad.up, false);
  assert.equal(bad.status, 0);
  assert.match(bad.error, /EHOSTUNREACH/);
  assert.equal(await wa.isUp('wa-n8n', mk([502])), false);
});

test('sanitize: masks tokens and credentials, keeps the message readable', () => {
  assert.equal(wa.sanitize('pull failed: HTTP 500 unauthorized'), 'pull failed: HTTP 500 unauthorized');
  assert.ok(!wa.sanitize('key=' + FAKE_TOKEN).includes(FAKE_TOKEN));
  assert.ok(!wa.sanitize('OPENH..._KEY: ' + FAKE_TOKEN).includes(FAKE_TOKEN));
  assert.ok(!wa.sanitize('Authorization: Bearer ' + FAKE_KEY).includes(FAKE_KEY));
  assert.equal(wa.sanitize('pull failed: ' + 'layer too large. '.repeat(40)).length, 200);
  assert.equal(wa.sanitize(null), '');
});
