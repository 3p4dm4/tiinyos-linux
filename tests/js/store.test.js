/* Unit tests for src/m3_store.js (Device › Models: store, download, delete,
 * Hugging Face import). No device: every I/O verb is injected. The fixtures
 * follow responses observed on a Pocket on 2026-12-09. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const store = require('../../src/m3_store');

const BASE = 'http://dev';
const ONLINE = [
  { name: 'Kokoro-82M', fullname: 'hexgrad/Kokoro-82M', type: 'Text-to-Speech', params: '82M', status: 'not_downloaded', progress: 0,
    desc: '**Kokoro-82M** is a compact <b>TTS</b> model.\n\n**License**\n\n- Apache', tags: [{ size: 263619397 }], downloads: 293 },
  { name: 'Qwen3-4B', fullname: 'Qwen/Qwen3-4B-Instruct-2507', type: 'Text Generation', status: 'not_downloaded', tags: [{ size: 8e9 }, { size: 9e9 }] },
  { name: 'Big', fullname: 'x/Big', type: 'Text Generation', status: 'not_downloaded', tags: [{ size: 500e9 }] },
  { name: 'Busy', fullname: 'x/Busy', type: 'ASR', status: 'downloading', progress: 43.18, tags: [{ size: 1e9 }] },
  { name: 'Loaded', fullname: 'x/Loaded', type: 'ASR', status: 'running', progress: 100, tags: [{ size: 1e9 }] },
  { name: 'evil', fullname: '../etc/passwd', status: 'downloaded' },
];
const LOCAL = { data: [{ id: 'x/Loaded', status: 'running' }, { id: 'x/Busy', status: 'downloading' }] };
const STORAGE = { data: { total_bytes: 921e9, used_bytes: 641e9, remaining_bytes: 280e9 } };

function fakeDevice(over = {}) {
  const calls = [];
  const routes = {
    [`${BASE}/api/v1/models/online_models`]: ONLINE,
    [`${BASE}/api/v1/models/?including_downloading=true`]: LOCAL,
    [`${BASE}/api/v1/sys/storage`]: STORAGE,
    [`${BASE}/api/v1/models/import`]: { object: 'model_import_job_list', jobs: [] },
    ...over.routes,
  };
  return {
    calls,
    deps: {
      base: BASE,
      authKey: () => 'FAKE-key-' + 'k'.repeat(20),
      jget: async (u) => { calls.push(['GET', u]); if (u in routes) return routes[u]; throw new Error('HTTP 404 ' + u); },
      jpost: async (u, body) => { calls.push(['POST', u, body]); return (over.post && over.post(u, body)) || { message: 'start download' }; },
      jdelete: async (u) => { calls.push(['DELETE', u]); return { message: 'deleted finish.' }; },
      fetch: over.fetch,
    },
  };
}

test('catalog: sanitized rows, largest tag as size, free space, running list; a bad id is dropped', async () => {
  const { deps } = fakeDevice();
  const c = await store.catalog(deps);
  assert.equal(c.models.length, 5, 'the ../ id is dropped');
  const k = c.models.find((m) => m.id === 'hexgrad/Kokoro-82M');
  assert.equal(k.size, 263619397);
  assert.equal(k.summary, 'Kokoro-82M is a compact TTS model.', 'first paragraph, no markup');
  assert.equal(c.models.find((m) => m.id === 'Qwen/Qwen3-4B-Instruct-2507').size, 9e9);
  assert.deepEqual(c.running, ['x/Loaded']);
  assert.deepEqual(c.disk, { total: 921e9, free: 280e9 });
  assert.deepEqual(c.categories, ['ASR', 'Text Generation', 'Text-to-Speech']);
  assert.ok(!JSON.stringify(c).includes('FAKE-key'));
});

test('download: POST /download with model_id; already there or no space is not sent', async () => {
  const f = fakeDevice();
  const r = await store.download('hexgrad/Kokoro-82M', f.deps);
  assert.equal(r.started, true);
  const post = f.calls.find((c) => c[0] === 'POST');
  assert.equal(post[1], `${BASE}/api/v1/models/hexgrad/Kokoro-82M/download`);
  assert.deepEqual(post[2], { model_id: 'hexgrad/Kokoro-82M' });

  const g = fakeDevice();
  assert.deepEqual(await store.download('x/Busy', g.deps), { started: false, status: 'downloading' });
  await assert.rejects(store.download('x/Big', g.deps), /not enough space on the Pocket: x\/Big needs 500 GB, 280 GB free/);
  await assert.rejects(store.download('nope/Missing', g.deps), /not in the model store/);
  await assert.rejects(store.download('../x', g.deps), /invalid model id/);
  assert.ok(!g.calls.some((c) => c[0] === 'POST'), 'nothing was sent');
});

test('remove: refused for a model in memory; a download in flight is cancelled with DELETE', async () => {
  const f = fakeDevice();
  await assert.rejects(store.remove('x/Loaded', f.deps), /is in memory: unload it first/);
  assert.ok(!f.calls.some((c) => c[0] === 'DELETE'));
  const r = await store.remove('x/Busy', f.deps);
  assert.deepEqual([r.removed, r.cancelled], [true, true]);
  assert.deepEqual(f.calls.find((c) => c[0] === 'DELETE'), ['DELETE', `${BASE}/api/v1/models/x/Busy`]);
});

test('remove: when the running list cannot be read, nothing is deleted', async () => {
  const f = fakeDevice({ routes: { [`${BASE}/api/v1/models/?including_downloading=true`]: undefined } });
  f.deps.jget = async (u) => { if (u.includes('including_downloading')) throw new Error('timeout'); if (u.includes('online')) return ONLINE; return STORAGE; };
  await assert.rejects(store.remove('hexgrad/Kokoro-82M', f.deps), /could not read which models are in memory/);
  assert.ok(!f.calls.some((c) => c[0] === 'DELETE'));
});

test('hfUrl: only https Hugging Face repository links pass', () => {
  assert.equal(store.hfUrl('https://huggingface.co/unsloth/Qwen3-4B'), 'https://huggingface.co/unsloth/Qwen3-4B');
  assert.equal(store.hfUrl(' https://hf.co/a/b/tree/v2 '), 'https://huggingface.co/a/b/tree/v2');
  for (const bad of ['http://huggingface.co/a/b', 'https://evil.com/a/b', 'https://huggingface.co/a',
    'https://huggingface.co/a/b/blob/x', 'https://' + ['u', 'p'].join(':') + '@huggingface.co/a/b', 'https://huggingface.co/../b', 'javascript:alert(1)', 42]) {
    assert.equal(store.hfUrl(bad), null, String(bad));
  }
});

// observed 2026-12-09: unsloth/Qwen3-4B-Instruct-2507 with its base model missing
const INSPECT_NEEDS_BASE = {
  status: 'supported',
  hf: { repo_id: 'unsloth/Qwen3-4B-Instruct-2507', revision: 'main', gated: false, base_model_ids: ['Qwen/Qwen3-4B-Instruct-2507'] },
  model: { display_name: 'unsloth/Qwen3-4B-Instruct-2507', type: 'Text Generation', params: '4B', size_bytes: 8060903006, total_size_bytes: 8219170520 },
  disk_space: { sufficient: true, required_display: '17.7 GiB', available_display: '260.3 GiB' },
  import_support: { supported: false, reason_code: 'CONVERTER_BASE_MODEL_MISSING', message: 'Base model Qwen/Qwen3-4B-Instruct-2507 is not installed. Please download it from the model store first.',
    base_model_id: 'Qwen/Qwen3-4B-Instruct-2507', toolkit_id: null, candidates: [{ toolkit_id: 'qwen3-4b-instruct-2507' }],
    required_base_model: { model_id: 'Qwen/Qwen3-4B-Instruct-2507' } },
  error: { code: 'MODEL_NOT_SUPPORTED', reason: 'Base model Qwen/Qwen3-4B-Instruct-2507 is not installed. Please download it from the model store first.', resolution: 'install_base_model' },
};
// observed 2026-12-09: Qwen/Qwen3.6-35B-A3B, supported
const INSPECT_OK = {
  status: 'supported',
  hf: { repo_id: 'Qwen/Qwen3.6-35B-A3B', revision: 'main', gated: false },
  model: { display_name: 'Qwen/Qwen3.6-35B-A3B-1', type: 'Image-Text-to-Text', params: '36B', total_size_bytes: 72104455009 },
  disk_space: { sufficient: true, required_display: '136.8 GiB', available_display: '260.3 GiB' },
  import_support: { supported: true, base_model_id: 'Qwen/Qwen3.6-35B-A3B', toolkit_id: 'qwen3.6-35b-a3b', toolkit_revision: '' },
};

test('inspect: the device reason and the base model to download; request fields stay in main', async () => {
  const f = fakeDevice({ post: () => INSPECT_NEEDS_BASE });
  const r = await store.inspect('https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507', f.deps);
  assert.equal(r.supported, false);
  assert.equal(r.needsBase, true);
  assert.equal(r.baseModel, 'Qwen/Qwen3-4B-Instruct-2507');
  assert.match(r.reason, /is not installed/);
  assert.deepEqual(r.disk, { enough: true, need: '17.7 GiB', free: '260.3 GiB' });
  assert.equal(r._body, undefined);
  assert.deepEqual(f.calls[0], ['POST', `${BASE}/api/v1/models/import/inspect`, { hf_url: 'https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507' }]);
  await assert.rejects(store.inspect('https://evil.com/a/b', f.deps), /Hugging Face model link/);
});

test('importModel: re-inspects, refuses what the device refuses, posts the import with the key, drains the stream', async () => {
  const no = fakeDevice({ post: () => INSPECT_NEEDS_BASE, fetch: async () => { throw new Error('must not be called'); } });
  await assert.rejects(store.importModel('https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507', no.deps), /cannot import this model: Base model/);

  let sent = null, drained = false;
  const chunks = [new TextEncoder().encode('data: {"stage":"download"}\n\n')];
  const yes = fakeDevice({
    post: () => INSPECT_OK,
    fetch: async (u, init) => {
      sent = { u, init };
      let i = 0;
      return { ok: true, status: 200, body: { getReader: () => ({ read: async () => { if (i < chunks.length) return { done: false, value: chunks[i++] }; drained = true; return { done: true }; } }) } };
    },
  });
  const r = await store.importModel('https://huggingface.co/Qwen/Qwen3.6-35B-A3B', yes.deps);
  assert.deepEqual(r, { started: true, name: 'Qwen/Qwen3.6-35B-A3B-1' });
  assert.equal(sent.u, `${BASE}/api/v1/models/import`);
  assert.deepEqual(JSON.parse(sent.init.body), { hf_url: 'https://huggingface.co/Qwen/Qwen3.6-35B-A3B', base_model_id: 'Qwen/Qwen3.6-35B-A3B', toolkit_id: 'qwen3.6-35b-a3b', hf_revision: 'main' });
  assert.match(sent.init.headers.Authorization, /^Bearer FAKE-key-/);
  await new Promise((res) => setImmediate(res));
  assert.equal(drained, true, 'the stream is read to the end in the background');

  const refused = fakeDevice({ post: () => INSPECT_OK, fetch: async () => ({ ok: false, status: 409, text: async () => 'already importing' }) });
  await assert.rejects(store.importModel('https://huggingface.co/Qwen/Qwen3.6-35B-A3B', refused.deps), /refused the import: HTTP 409 already importing/);
});

test('jobs and jobControl: sanitized rows; only known actions and safe ids reach the device', async () => {
  const f = fakeDevice({ routes: { [`${BASE}/api/v1/models/import`]: { jobs: [
    { import_id: 'imp_1', display_name: 'My\u0007Model', import_status: 'running', import_stage: 'converting', progress: 41.5 },
    { import_id: '../x', import_status: 'running' },
    { import_id: 'imp_2', import_status: 'failed', error: { message: 'conversion failed' } },
  ] } } });
  const j = await store.jobs(f.deps);
  assert.deepEqual(j.map((x) => x.id), ['imp_1', 'imp_2']);
  assert.equal(j[0].name, 'My Model');
  assert.equal(j[0].progress, 41.5);
  assert.equal(j[1].error, 'conversion failed');

  await store.jobControl('imp_1', 'pause', f.deps);
  await store.jobControl('imp_2', 'delete', f.deps);
  assert.deepEqual(f.calls.filter((c) => c[0] !== 'GET').map((c) => c.slice(0, 2)), [
    ['POST', `${BASE}/api/v1/models/import/imp_1/pause`], ['DELETE', `${BASE}/api/v1/models/import/imp_2`]]);
  await assert.rejects(store.jobControl('imp_1', 'format', f.deps), /invalid action/);
  await assert.rejects(store.jobControl('../x', 'pause', f.deps), /invalid import id/);
});

test('icons: only real images become data: URLs; a network failure is not remembered', async () => {
  store._iconCache.clear();
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]) // PNG signature + IHDR;
  let calls = 0, fail = true;
  const deps = { base: BASE, fetch: async (u) => {
    calls++;
    if (u.includes('/flaky/')) { if (fail) throw new Error('ECONNRESET'); return { ok: true, arrayBuffer: async () => PNG }; }
    if (u.includes('/html/')) return { ok: true, arrayBuffer: async () => Buffer.from('<svg onload=alert(1)>') };
    if (u.includes('/huge/')) return { ok: true, arrayBuffer: async () => Buffer.concat([PNG, Buffer.alloc(70 * 1024)]) };
    if (u.includes('/none/')) return { ok: false, status: 404 };
    return { ok: true, arrayBuffer: async () => PNG };
  } };
  const out = await store.icons(['a/png', 'x/html', 'x/huge', 'x/none', 'x/flaky', '../bad', 42], deps);
  assert.match(out['a/png'], /^data:image\/png;base64,/);
  assert.equal(out['x/html'], '');
  assert.equal(out['x/huge'], '');
  assert.equal(out['x/none'], '');
  assert.equal(out['x/flaky'], '');
  assert.ok(!('../bad' in out));
  const before = calls; fail = false;
  const again = await store.icons(['a/png', 'x/flaky'], deps);
  assert.equal(calls - before, 1, 'a/png from the cache, x/flaky asked again');
  assert.match(again['x/flaky'], /^data:image\/png/);
});
