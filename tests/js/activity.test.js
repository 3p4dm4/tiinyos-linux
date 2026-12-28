// Activity indicator: which model is working and on what kind of task. Pure
// functions only (no Electron, no device): the npu/status shape below is the
// one observed on a live Pocket on 24/12/2026 while Z-Image-Turbo generated.
'use strict';
process.env.TIINY_BASE = 'http://127.0.0.1:9'; // never the network
const { test } = require('node:test');
const assert = require('node:assert');
const act = require('../../src/m3_activity');

const npuWith = (...models) => ({
  devices: [{ util_percent: 100.0 }],
  occupants: [{ app_id: 'API', activate_model: models }],
});
const busyModel = (name, modality, count = 1) => ({
  model_name: name, active_request_count: count,
  active_tasks: count ? [{ task_type: 'API', app_id: 'API', modality }] : [],
});

test('kindOf: every store type seen on the device has an icon kind', () => {
  const seen = {
    'ASR': 'voice-in', 'Image-Text-to-Text': 'text', 'Music Generation': 'music',
    'Text Classification': 'text', 'Text Embedding': 'vault', 'Text Generation': 'text',
    'Text-to-Image': 'image', 'Text-to-Speech': 'voice-out', 'Text-to-Video': 'video',
  };
  for (const [type, kind] of Object.entries(seen)) {
    assert.strictEqual(act.kindOf(type), kind, type);
    assert.ok(act.ICONS[kind] && act.ICONS[kind].length, `icon for ${kind}`);
    assert.ok(act.KINDS[kind], `verb for ${kind}`);
  }
});

test('kindOf: unknown type falls back to the modality, else null', () => {
  assert.strictEqual(act.kindOf(undefined, 'image'), 'image');
  assert.strictEqual(act.kindOf('Something New', 'text'), 'text');
  assert.strictEqual(act.kindOf('Something New', 'hologram'), null);
  assert.strictEqual(act.kindOf(null, null), null);
});

test('activeModels: only models with a request in flight, typed from the store', () => {
  const npu = npuWith(
    busyModel('Tongyi-MAI/Z-Image-Turbo', 'image'),
    busyModel('Qwen/Qwen3.8-27B', 'text', 0), // loaded but idle
  );
  const types = { 'Tongyi-MAI/Z-Image-Turbo': 'Text-to-Image', 'Qwen/Qwen3.8-27B': 'Image-Text-to-Text' };
  assert.deepStrictEqual(act.activeModels(npu, types), [{ id: 'Tongyi-MAI/Z-Image-Turbo', kind: 'image' }]);
  assert.deepStrictEqual(act.activeModels({}, types), []);
  assert.deepStrictEqual(act.activeModels(null), []);
  assert.deepStrictEqual(act.activeModels({ occupants: [null, { activate_model: null }] }), []);
});

test('classify: the working model and its kind win over the bare NPU %', () => {
  const s = act.classify({ util: 100, models: [], loadedCount: 1,
    active: [{ id: 'Tongyi-MAI/Z-Image-Turbo', kind: 'image' }] });
  assert.deepStrictEqual(s, { label: 'Generating image · Z-Image-Turbo · NPU 100%', busy: true, kind: 'image' });
  const two = act.classify({ util: 80, active: [
    { id: 'Qwen/Qwen3.8-27B', kind: 'text' }, { id: 'hexgrad/Kokoro-82M', kind: 'voice-out' }] });
  assert.strictEqual(two.label, 'Writing · Qwen3.8-27B + Speaking · Kokoro-82M · NPU 80%');
  assert.strictEqual(two.kind, 'text'); // the first one picks the icon
  const unknown = act.classify({ util: 50, active: [{ id: 'x/new', kind: null }] });
  assert.deepStrictEqual(unknown, { label: 'Working · new · NPU 50%', busy: true, kind: null });
});

test('classify: loading, plain busy, idle and offline keep the dot (kind null)', () => {
  assert.strictEqual(act.classify({ models: [{ id: 'a/B', status: 'loading', progress: 40 }] }).kind, null);
  assert.deepStrictEqual(act.classify({ util: 90, active: [] }), { label: 'Working · NPU 90%', busy: true, kind: null });
  assert.deepStrictEqual(act.classify({ util: 3, loadedCount: 2 }), { label: 'Idle · 2 model(s) in memory', busy: false, kind: null });
  assert.deepStrictEqual(act.classify({}), { label: 'Device unreachable', busy: false, kind: null });
});

test('classify: a download from the store shows the transfer icon', () => {
  assert.deepStrictEqual(act.classify({ models: [{ id: 'a/B', status: 'downloading', progress: 12.4 }] }),
    { label: 'Downloading B · 12%', busy: true, kind: 'transfer' });
  assert.ok(act.ICONS.transfer && act.ICONS.transfer.length, 'transfer icon');
});

test('classify: a care task (download, update, restore) leads, with the transfer icon', () => {
  for (const kind of ['download', 'update', 'restore']) {
    const s = act.classify({ util: 2, task: { kind, line: `${kind} line` } });
    assert.deepStrictEqual(s, { label: `${kind} line`, busy: true, kind: 'transfer' }, kind);
  }
  // a benchmark is not a transfer: plain dot
  assert.strictEqual(act.classify({ task: { kind: 'benchmark', line: 'Benchmarking X' } }).kind, null);
  // the task wins over a store download line
  const both = act.classify({ task: { kind: 'update', line: 'Updating M · step 2 of 4' },
    models: [{ id: 'a/M', status: 'downloading', progress: 5 }] });
  assert.strictEqual(both.label, 'Updating M · step 2 of 4');
});

test('classify: a model at work stays visible during a task or a download (seen 27/12)', () => {
  const whisper = [{ id: 'openai/Whisper-large-v3-turbo', kind: 'voice-in' }];
  const s = act.classify({ util: 76, active: whisper, task: { kind: 'update', line: 'Updating MiniMax · step 2 of 4' } });
  assert.deepStrictEqual(s, {
    label: 'Updating MiniMax · step 2 of 4 + Transcribing · Whisper-large-v3-turbo · NPU 76%',
    busy: true, kind: 'voice-in' });
  const dl = act.classify({ util: 60, models: [{ id: 'a/B', status: 'downloading', progress: 1 }], active: [{ id: 'x/Q', kind: 'text' }] });
  assert.strictEqual(dl.label, 'Downloading B · 1% + Writing · Q · NPU 60%');
  assert.strictEqual(dl.kind, 'text');
});

test('ball script: icon drawn with DOM calls only (the ball page blocks injected styles/HTML)', () => {
  assert.doesNotMatch(act.BALL_JS, /\.innerHTML\s*=|createElement\(['"]style['"]\)/);
  assert.match(act.BALL_JS, /createElementNS/);
  assert.match(act.BALL_JS, /window\.__m3set = \(label, busy, paths\)/);
  new Function(act.BALL_JS); // parses
});
