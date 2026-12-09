// Boot smoke test (stand-in for the Playwright render check, which is not
// installed in this environment). Loads the Device-window modules against a
// minimal DOM shim with a stub IPC bridge:
//   · the EXISTING metrics channels (sysstatus/npustatus/models/store) RESOLVE,
//   · every m3:device:* channel REJECTS  ("not installed").
// Then asserts the shipped fail-soft behaviour:
//   · boot runs without throwing (tabs + all four tabs + data owner),
//   · the care-engine surfaces report "not available",
//   · no fake data appears in the Usage tab,
//   · the one-metric KPIs DO populate (the existing IPC works).
//
// This is the closest deterministic substitute for a headless render in this
// environment. It exercises the real code paths (createElement builds, event
// wiring, promise resolution, bus emission), not a reimplementation.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const M3 = path.join(__dirname, '..', '..', 'src', 'm3perf');

/* ---------- minimal DOM ---------- */
function makeEl(tag, ns) {
  const el = {
    tagName: tag, namespaceURI: ns || null,
    children: [], parentNode: null, attributes: {},
    style: {}, _listeners: {}, _className: '', _id: '', _text: '', _hidden: false,
    tabIndex: 0, checked: false, disabled: false, value: '', title: '',
  };
  Object.defineProperty(el, 'className', { get() { return el._className; }, set(v) { el._className = v == null ? '' : String(v); } });
  Object.defineProperty(el, 'id', {
    get() { return el._id; },
    set(v) { el._id = v == null ? '' : String(v); }
  });
  Object.defineProperty(el, 'textContent', {
    get() { return el._text; },
    set(v) { el._text = v == null ? '' : String(v); el.children = []; }
  });
  Object.defineProperty(el, 'hidden', { get() { return el._hidden; }, set(v) { el._hidden = !!v; } });
  Object.defineProperty(el, 'firstChild', { get() { return el.children[0] || null; } });
  Object.defineProperty(el, 'lastChild', { get() { return el.children[el.children.length - 1] || null; } });
  el.setAttribute = function (n, v) { this.attributes[n] = String(v); if (n === 'id') this.id = String(v); };
  el.setAttributeNS = function (ns, n, v) { this.attributes[n] = String(v); };
  el.getAttribute = function (n) { return (n in this.attributes) ? this.attributes[n] : null; };
  el.removeAttribute = function (n) { delete this.attributes[n]; };
  el.appendChild = function (c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; c._detached = false; this.children.push(c); return c; };
  el.removeChild = function (c) { this.children = this.children.filter(x => x !== c); if (c) { c.parentNode = null; c._detached = true; } return c; };
  el.remove = function () { if (this.parentNode) this.parentNode.removeChild(this); };
  el.replaceChild = function (n, o) { var i = this.children.indexOf(o); if (i < 0) return this.appendChild(n); if (n.parentNode) n.parentNode.removeChild(n); n.parentNode = this; this.children[i] = n; o.parentNode = null; return o; };
  el.addEventListener = function (t, fn) { (el._listeners[t] = el._listeners[t] || []).push(fn); };
  el.match = function (s) { return matchSel(el, s); };
  el.matches = function (s) { return matchSel(el, s); };
  el.querySelector = function (s) { return firstIn(el.children, s); };
  el.querySelectorAll = function (s) { return allIn(el.children, s); };
  el.focus = function () {};
  el.getBoundingClientRect = function () { return { width: 640, height: 220, top: 0, left: 0 }; };
  el.classList = { add() {}, remove() {}, toggle() {}, contains() { return false; } };
  return el;
}
function matchSimple(el, s) {
  // compound selector: optional tag + any .class / #id / [attr] parts, e.g. "td.name", ".st", '[role="tab"]'
  const m = s.match(/^([a-zA-Z][\w-]*)?((?:[.#][\w-]+|\[[^\]]+\])*)$/);
  if (!m) return false;
  if (m[1] && el.tagName !== m[1]) return false;
  const parts = (m[2] || '').match(/[.#][\w-]+|\[[^\]]+\]/g) || [];
  for (const p of parts) {
    if (p[0] === '.') { if ((' ' + el.className + ' ').indexOf(' ' + p.slice(1) + ' ') === -1) return false; }
    else if (p[0] === '#') { if (el.id !== p.slice(1)) return false; }
    else { const a = p.slice(1, -1).match(/^([\w-]+)(?:="([^"]*)")?$/); if (!a) return false;
      if (a[2] == null) { if (!(a[1] in el.attributes)) return false; } else if (el.attributes[a[1]] !== a[2]) return false; }
  }
  return true;
}
function matchSel(el, sel) {
  sel = sel.trim();
  if (sel.indexOf(' ') > -1) {
    const parts = sel.split(/\s+/);
    const last = parts[parts.length - 1];
    const rest = parts.slice(0, -1).join(' ');
    if (!matchSimple(el, last)) return false;
    let p = el.parentNode;
    while (p) { if (p.matches && p.matches(rest)) return true; p = p.parentNode; }
    return false;
  }
  return matchSimple(el, sel);
}
function walk(nodes, out) { nodes.forEach(n => { out.push(n); if (n.children) walk(n.children, out); }); return out; }
function firstIn(nodes, sel) { for (const n of nodes) { if (matchSel(n, sel)) return n; const d = firstIn(n.children || [], sel); if (d) return d; } return null; }
function allIn(nodes, sel) { const out = []; for (const n of nodes) { if (matchSel(n, sel)) out.push(n); allIn(n.children || [], sel).forEach(x => out.push(x)); } return out; }

function buildDocument() {
  const doc = {
    _byId: {}, _all: [],
    createElement: (t) => { const e = makeEl(t); doc._all.push(e); return e; },
    createElementNS: (ns, t) => { const e = makeEl(t, ns); doc._all.push(e); return e; },
    createTextNode: (t) => ({ nodeType: 3, data: String(t), parentNode: null, remove() {} }),
    // like the real DOM: a removed node is no longer found by id
    getElementById: (id) => doc._all.find(n => n._id === id && !n._detached) || null,
    querySelectorAll: (sel) => doc._all.filter(n => matchSel(n, sel)),
    querySelector: (sel) => firstIn(doc._all, sel),
    addEventListener: () => {},
    documentElement: makeEl('html'),
    readyState: 'complete',
  };
  doc.documentElement._listeners = {};
  return doc;
}

// The static shell elements the modules expect (mirrors performance.html).
function buildStatic(document) {
  const id = (tag, idv, extra) => {
    const e = document.createElement(tag); e.id = idv;
    if (extra) Object.assign(e.attributes, extra);
    document._byId[idv] = e;
    return e;
  };
  ['status', 'models', 'usage', 'power', 'conn'].forEach(function (k, i) {
    const li = document.createElement('li');
    li.setAttribute('role', 'tab'); li.setAttribute('aria-controls', 'p-' + k);
    li.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
    li.id = 'tab-' + k; li.tabIndex = i === 0 ? 0 : -1;
    document._byId[li.id] = li; // createElement already registered it (once: the tab list must not repeat)
    const p = document.createElement('div'); p.id = 'p-' + k; p.hidden = i !== 0;
    p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', 'tab-' + k);
    document._byId[p.id] = p;
  });
  const theme = id('button', 'theme', {});
  const sr = id('span', 'strip-reach', {});
  const req = id('span', 'strip-req', {});
  const task = id('span', 'strip-task', {});
  const meter = id('span', 'strip-meter', {}); meter.appendChild(document.createElement('i'));
  const details = id('button', 'strip-details', { 'data-tab': 'tab-status' });
  const devver = id('span', 'dev-ver', {}); devver.textContent = 'Tiiny Pocket';
}

/* ---------- payloads in the EXACT shape the main-process handlers return ----------
 * m3:sysstatus  -> p8800 /api/v1/sys/status  (cpu, memory, npus[], disk)
 * m3:npustatus  -> p8800 /api/v1/npu/status  (npu.status, devices[])
 * m3:models     -> array {id, context, capabilities[], type, supports_chat}
 * m3:store      -> array {id, name, type, status, size, context, capabilities}
 * (verified against src/m3_performance.js handlers + the baseline gauges.js)
 */
var GB = 1024 * 1024 * 1024;
const SYS = {
  cpu: { total_percent: 48, per_core_percent: [40, 50, 45, 55] },
  memory: { usage_percent: 64, used_bytes: 20 * GB, total_bytes: 31.25 * GB },
  npus: [{ utilization_percent: 72, memory_used_mb: 6553, memory_total_mb: 8192 }],
  disk: { total_bytes: 476 * GB, used_bytes: 266 * GB, free_bytes: 210 * GB },
};
const NPU = { npu: { status: 'ready', status_message: 'idle' }, devices: [{ model: 'L50', temp_c: 45, power_w: 20 }] };
const MODELS = [
  { id: 'tiel-coder-35b', context: 32768, capabilities: ['main'], type: 'text generation', supports_chat: true },
  { id: 'qwen3.8-27b-mtp', context: 131072, capabilities: ['main'], type: 'text generation', supports_chat: true },
];
const STORE = [
  { id: 'tiel-coder-35b', name: 'TIEL Coder 35B', type: 'text generation', status: 'running', size: 21 * GB, context: 32768, capabilities: ['main'], supports_chat: true },
  { id: 'qwen3.8-27b-mtp', name: 'Qwen 3.8 27B MTP', type: 'text generation', status: 'installed', size: 17 * GB, context: 131072, capabilities: ['main'], supports_chat: true },
];
const BENCH = { kind: 'chat', inputTps: 4200, outputTps: 95, ttftMs: 130, p95Ms: 480, errorRate: 0.001 };

const NETCHECK = {
  readAt: Date.now(), deviceIp: '10.9.9.2', ok: 1, total: 2, hostsLine: '10.9.9.2 tts.api.tiiny',
  hosts: [
    { host: 'api.tiiny', inHosts: true, address: '10.9.9.2', http: 404, verdict: 'ok', remedy: '' },
    { host: 'tts.api.tiiny', inHosts: false, address: null, http: null, verdict: 'missing', remedy: 'Not in /etc/hosts: add it (line below).' },
  ],
};

// over: optional { '<channel>': (arg) => Promise } that answers before the defaults
function buildWindow(over) {
  const doc = buildDocument();
  buildStatic(doc);
  const window = {
    m3: {
      invoke(ch, arg) {
        if (over && over[ch]) return over[ch](arg);
        if (ch === 'm3:sysstatus') return Promise.resolve(SYS);
        if (ch === 'm3:npustatus') return Promise.resolve(NPU);
        if (ch === 'm3:models') return Promise.resolve(MODELS);
        if (ch === 'm3:store') return Promise.resolve(STORE);
        if (ch === 'm3:benchmark') return Promise.resolve(BENCH);
        if (ch === 'm3:device:netcheck') return Promise.resolve(NETCHECK);
        // what Electron's ipcRenderer.invoke rejects with when main has no handler
        if (ch.indexOf('m3:device:') === 0) return Promise.reject(new Error("Error invoking remote method '" + ch + "': Error: No handler registered for '" + ch + "'"));
        return Promise.resolve(null);
      },
      listen() {},
      ready() {},
    },
  };
  window.document = doc;
  window.window = window;
  window.addEventListener = () => {};
  window.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  window.console = { log() {}, warn() {}, error() {}, debug() {} };
  window.requestAnimationFrame = (fn) => 0;
  window.setTimeout = () => 0; // no-op: keep the smoke test one-shot & deterministic
  window.setInterval = () => 0;
  window.clearTimeout = () => {};
  window.clearInterval = () => {};
  window.Date = Date;
  window.Promise = Promise;
  window.Math = Math;
  window.JSON = JSON;
  window.parseInt = parseInt;
  window.parseFloat = parseFloat;
  window.String = String;
  window.Number = Number;
  window.Object = Object;
  window.Array = Array;
  window.Error = Error;
  return { window, document: doc };
}

// the name of a model cell: in its .nm span when the cell also holds an icon
function nameOf(td) { const n = td.querySelector('.nm'); return (n || td).textContent; }
function tick(n) { let p = Promise.resolve(); for (let i = 0; i < (n || 6); i++) p = p.then(() => {}); return p; }

const ORDER = ['helpers.js', 'tabs.js', 'bench.js', 'status.js', 'models.js', 'store.js', 'chart.js', 'usage.js', 'power.js', 'conn.js', 'data.js', 'main.js'];

function bootAll(over) {
  const { window, document } = buildWindow(over);
  const sandbox = Object.assign({}, window, { document, console: window.console });
  sandbox.globalThis = sandbox;
  const context = vm.createContext(sandbox);
  for (const f of ORDER) {
    const code = fs.readFileSync(path.join(M3, f), 'utf8');
    vm.runInContext(code, context, { filename: f });
  }
  return { window, document, context };
}

test('Device window boots against the fail-soft contract without throwing', async function () {
  const { window, document } = bootAll();
  await tick(); // let the one-shot IPC promises resolve

  // 1) all four tab panels exist and were populated
  ['p-status', 'p-models', 'p-usage', 'p-power', 'p-conn'].forEach(function (id) {
    assert.ok(document.getElementById(id), 'panel ' + id + ' exists');
  });

  // 2) Status: the one-metric KPIs populate from the EXISTING IPC (no fake care data)
  assert.equal(document.getElementById('k-cpu').textContent, '48%');
  assert.equal(document.getElementById('k-ram').textContent, '64%');
  assert.equal(document.getElementById('k-npumem').textContent, '80%');
  assert.equal(document.getElementById('k-disk').textContent, '56%');
  // NPU state derived from npu.npu.status (rendered as a status pill)
  assert.equal(document.getElementById('k-npustate').querySelector('.st').textContent, 'ready');

  // 3) Status: care-engine surfaces report "not available" (fail-soft, no fake data)
  assert.ok(document.getElementById('h-mem'), 'In memory heading');
  const tasksNote = document.getElementById('tasks').querySelector('.note');
  assert.ok(/not available/i.test(tasksNote.textContent), 'tasks fail-soft: "' + tasksNote.textContent + '"');
  const logNote = document.getElementById('actlog').querySelector('.note');
  assert.ok(/not available/i.test(logNote.textContent), 'log fail-soft: "' + logNote.textContent + '"');

  // 4) Status › In memory: rows from m3:models (name falls back to id); Models › installed from m3:store (display name)
  const mm = document.getElementById('inmem');
  const names = Array.prototype.map.call(mm.querySelectorAll('td.name'), nameOf);
  assert.ok(names.indexOf('tiel-coder-35b') > -1, 'in-memory lists the loaded id: ' + names.join(', '));
  const inst = document.getElementById('inst-m');
  const instNames = Array.prototype.map.call(inst.querySelectorAll('td.name'), nameOf);
  assert.ok(instNames.indexOf('TIEL Coder 35B') > -1, 'installed uses the store display name: ' + instNames.join(', '));

  // 5) Usage: engine absent -> explicit "not available", and NO fake numbers
  const ufig = document.getElementById('usage-state');
  assert.ok(/not available/i.test(ufig.textContent), 'usage figure not-available: "' + ufig.textContent + '"');
  assert.ok(document.getElementById('wk-label'), 'usage week label present');

  // 6) Power: controls present, disabled + a "not available" note (engine absent)
  const ac = document.getElementById('ac');
  assert.ok(ac, 'AC switch present');
  assert.ok(ac.disabled, 'AC switch disabled when engine absent');
  const powerNote = document.getElementById('power-note');
  assert.ok(!powerNote.hidden && /not available/i.test(powerNote.textContent), 'power fail-soft note');
  const restoreNote = document.getElementById('restore-note');
  assert.ok(/not available/i.test(restoreNote.textContent), 'restore fail-soft: "' + restoreNote.textContent + '"');

  // 7) the persistent strip rendered (reach "unknown" until first read — here care is absent)
  assert.ok(document.getElementById('strip-reach').children.length >= 1, 'strip reach populated');
  // the failed m3:device:state read reaches the strip (not stuck on the first-paint "Reading")
  assert.equal(document.getElementById('strip-reach').children[0].textContent, 'Engine not available');
});

test('Connection check: the button fills the table and the /etc/hosts line', async function () {
  const { document } = bootAll();
  await tick();
  assert.equal(document.getElementById('conn-sum').textContent, 'Not checked yet.');
  assert.ok(document.getElementById('conn-fix').hidden, 'no fix line before a check');
  document.getElementById('conn-run')._listeners.click[0]();
  await tick();
  assert.match(document.getElementById('conn-sum').textContent, /^1 of 2 names answer · device at 10\.9\.9\.2/);
  const rows = document.getElementById('conn-rows').querySelectorAll('tr');
  assert.equal(rows.length, 2);
  assert.equal(document.getElementById('conn-fix').hidden, false);
  assert.equal(document.getElementById('conn-line').textContent, '10.9.9.2 tts.api.tiiny');
  assert.equal(document.getElementById('conn-run').disabled, false, 'button enabled again');
});

test('Benchmark runs: the TTFT column shows ttft_ms, Tok/s shows tok_per_s', async function () {
  const { document, context } = bootAll({
    'm3:benchmark': () => Promise.resolve({ model: 'tiel-coder-35b', kind: 'chat', ttft_ms: 130, total_ms: 2700, tok_per_s: 95, summary: '256 tok' }),
  });
  await tick();
  await vm.runInContext('M3.bench.run("tiel-coder-35b", "chat")', context);
  await tick();
  const row = document.getElementById('benchr').querySelectorAll('tr')[0];
  const cells = row.children.map(function (c) { return c.textContent; });
  assert.equal(cells[3], '130', 'TTFT ms: ' + cells.join(' | '));
  assert.equal(cells[4], '2,700', 'Total ms');
  assert.equal(cells[5], '95', 'Tok/s');
});

// A minimal CareState (docs/design/device-contract.md) for tests that need the engine present.
function careState(extra) {
  return Object.assign({ reach: { state: 'reachable', lastRead: Date.now(), since: 0, everyMs: 5000 },
    running: [], pending: [], tasks: [], policy: { reload: 'off' }, kept: [], acPower: false,
    device: null, outages: [], lastSnapshot: null }, extra || {});
}

test('Header: the label shows the device name the engine read (device.json)', async function () {
  const { document } = bootAll({ 'm3:device:state': () => Promise.resolve(careState({ device: { name: 'My Pocket' } })) });
  await tick();
  assert.equal(document.getElementById('dev-ver').textContent, 'My Pocket');
});

test('Header: without a device name the default label stays', async function () {
  const { document } = bootAll({ 'm3:device:state': () => Promise.resolve(careState()) });
  await tick();
  assert.equal(document.getElementById('dev-ver').textContent, 'Tiiny Pocket');
});

test('Tasks: every task gets Stop (no Pause/Cancel for kinds the engine never makes); summary names no downloads', async function () {
  const tasks = [
    { id: 't1', kind: 'update', label: 'd3-flash', where: 'pc', state: 'running', progress: 0.5, step: 3, steps: 4, startedAt: Date.now(), note: '' },
    { id: 't2', kind: 'download', label: 'x', where: 'device', state: 'running', progress: 0.1, step: 0, steps: 0, startedAt: Date.now(), note: '' },
  ];
  const { document } = bootAll({ 'm3:device:state': () => Promise.resolve(careState({ tasks: tasks })) });
  await tick();
  const verbs = document.getElementById('tasks').querySelectorAll('button')
    .filter(function (b) { return b.textContent !== 'Details'; }).map(function (b) { return b.textContent; });
  assert.deepEqual(verbs, ['Stop', 'Stop']);
  assert.ok(!/download/.test(document.getElementById('now-summary').textContent), document.getElementById('now-summary').textContent);
});

test('Power: the restore table has no empty action column (Skip / Load anyway were never wired)', async function () {
  const care = careState({ policy: { reload: 'all' },
    tasks: [{ id: 't1', kind: 'restore', label: 'a/k', where: 'pc', state: 'running', progress: 0.4, step: 1, steps: 2, startedAt: Date.now(), note: '' }],
    outages: [{ lost: 1, back: 2, beforeIds: ['a/k'], backIds: [], restored: [], notRestored: [{ id: 'a/z', reason: 'needs 60 NPU' }] }] });
  const { document } = bootAll({ 'm3:device:state': () => Promise.resolve(care) });
  await tick();
  const t = document.getElementById('h-restore').parentNode.parentNode.querySelector('table');
  assert.equal(t.querySelectorAll('th').length, 3);
  const rows = t.querySelector('tbody').querySelectorAll('tr');
  assert.equal(rows.length, 2, 'not restored + loading');
  rows.forEach(function (r) { assert.equal(r.children.length, 3); assert.equal(r.querySelectorAll('button').length, 0); });
});

test('Usage: a device HTTP error names the status and the endpoint, not a missing engine', async function () {
  const msg = "Error invoking remote method 'm3:device:usage': Error: HTTP 500 http://api.tiiny/api/v1/statistics/week_usage?start_date=2026-11-23";
  const { document } = bootAll({ 'm3:device:usage': () => Promise.reject(new Error(msg)) });
  await tick();
  const t = document.getElementById('usage-state').textContent;
  assert.equal(t, 'Usage not available: the device answered HTTP 500 on /api/v1/statistics/week_usage');
});

test('Usage and Models: a missing engine says so', async function () {
  const { document } = bootAll();
  await tick();
  assert.equal(document.getElementById('usage-state').textContent, 'Usage not available: the device-care engine is not available in this build');
  const notes = document.getElementById('inst-m').querySelectorAll('td.note').map(function (n) { return n.textContent; });
  assert.ok(notes.indexOf('Versions and updates not available: the device-care engine is not available in this build.') >= 0, notes.join(' | '));
});

test('KPI: failed metrics show a word, the glyph is hidden from screen readers', async function () {
  const down = () => Promise.reject(new Error('device unreachable'));
  const { document } = bootAll({ 'm3:sysstatus': down, 'm3:npustatus': down });
  await tick();
  ['k-cpu', 'k-ram', 'k-npuload', 'k-npumem', 'k-disk', 'k-npustate'].forEach(function (id) {
    const dd = document.getElementById(id);
    const g = dd.children[0], w = dd.children[1];
    assert.ok(g && g.attributes['aria-hidden'] === 'true' && /✕/.test(g.textContent), id + ' glyph hidden');
    assert.ok(w && /^no data/.test(w.textContent), id + ' word: ' + (w && w.textContent));
  });
  assert.equal(document.getElementById('k-npustate').children[1].textContent, 'no data · device unreachable');
});

test('KPI: only the failed read shows no data (NPU state still from npustatus)', async function () {
  const { document } = bootAll({ 'm3:sysstatus': () => Promise.reject(new Error('device unreachable')) });
  await tick();
  assert.equal(document.getElementById('k-cpu').children[1].textContent, 'no data');
  assert.equal(document.getElementById('k-npustate').querySelector('.st').textContent, 'ready');
});

test('One In memory table: Status has the live columns and the actions, Models only the device disk', async function () {
  const care = careState({ running: [{ id: 'tiel-coder-35b', status: 'ready', progress: 100, activeRequests: 0, lastInference: 0, npu: 40 }] });
  const calls = [];
  const { document } = bootAll({
    'm3:device:state': () => Promise.resolve(care),
    'm3:device:unload': (a) => { calls.push(a); return Promise.resolve({ ok: true }); },
  });
  await tick();
  const t = document.getElementById('h-mem').parentNode.querySelector('table');
  assert.deepEqual(t.querySelectorAll('th').map(function (th) { return th.textContent; }),
    ['Model', 'Context (K)', 'Use', 'Now', 'Last used', 'NPU', 'Last benchmark', '']);
  assert.equal(document.getElementById('h-mem').textContent, 'In memory (2)');
  const row = document.getElementById('inmem').querySelectorAll('tr')[0];
  assert.equal(row.children[1].textContent, '33 K');
  assert.deepEqual(row.querySelectorAll('button').map(function (b) { return b.textContent; }), ['Unload', 'Benchmark']);
  row.querySelectorAll('button')[0]._listeners.click[0]();
  await tick();
  assert.deepEqual(calls, [{ id: 'tiel-coder-35b' }]);
  // Models: no in-memory table any more, its top heading is an h2 like every tab
  assert.equal(document.getElementById('inmem-m'), null);
  assert.equal(document.getElementById('h-inst').tagName, 'h2');
});

test('In memory: a failed Unload re-enables the button and says why', async function () {
  const { document } = bootAll({
    'm3:device:state': () => Promise.resolve(careState()),
    'm3:device:unload': () => Promise.reject(new Error("Error invoking remote method 'm3:device:unload': Error: HTTP 409 busy")),
  });
  await tick();
  const b = document.getElementById('inmem').querySelectorAll('tr')[0].querySelectorAll('button')[0];
  b._listeners.click[0]();
  await tick();
  assert.equal(b.disabled, false);
  assert.equal(document.getElementById('inmem-note').textContent, 'Unload failed: the device answered HTTP 409 · busy.');
});

test('Connection has its own tab; Status no longer carries it', async function () {
  const { document } = bootAll();
  await tick();
  const run = document.getElementById('conn-run');
  assert.ok(run, 'check button exists');
  let p = run.parentNode; while (p && p.getAttribute('role') !== 'tabpanel') p = p.parentNode;
  assert.equal(p && p.id, 'p-conn');
  assert.equal(document.getElementById('h-conn').tagName, 'h2');
});

test('Tabs: roving tabindex across the five tabs, arrows wrap, the panel follows', async function () {
  const { document } = bootAll();
  await tick();
  const tabs = ['status', 'models', 'usage', 'power', 'conn'].map(function (k) { return document.getElementById('tab-' + k); });
  const key = (t, k) => t._listeners.keydown[0]({ key: k, preventDefault() {} });
  key(tabs[0], 'ArrowLeft'); // wraps to the last tab
  assert.deepEqual(tabs.map(function (t) { return t.tabIndex; }), [-1, -1, -1, -1, 0]);
  assert.equal(tabs[4].getAttribute('aria-selected'), 'true');
  assert.equal(document.getElementById('p-conn').hidden, false);
  assert.equal(document.getElementById('p-status').hidden, true);
  key(tabs[4], 'ArrowRight'); // wraps to the first
  assert.deepEqual(tabs.map(function (t) { return t.tabIndex; }), [0, -1, -1, -1, -1]);
  assert.equal(document.getElementById('p-conn').hidden, true);
});

test('performance.html: five tabs, each with its panel, only the first in the tab order; every m3perf script is loaded', function () {
  const html = fs.readFileSync(path.join(M3, '..', 'performance.html'), 'utf8');
  const tabs = [...html.matchAll(/<button type="button" role="tab" id="(tab-[a-z]+)"[^>]*aria-controls="([a-z-]+)"[^>]*>([^<]+)</g)];
  assert.deepEqual(tabs.map((m) => m[3]), ['Status', 'Models', 'Usage', 'Power', 'Connection']);
  tabs.forEach((m, i) => {
    assert.ok(html.includes('id="' + m[2] + '" aria-labelledby="' + m[1] + '"'), 'panel for ' + m[1]);
    assert.equal(/tabindex="-1"/.test(m[0]), i > 0, 'roving tabindex on ' + m[1]);
  });
  const scripts = [...html.matchAll(/<script src="m3perf\/([a-z]+\.js)"><\/script>/g)].map((m) => m[1]);
  assert.deepEqual(scripts, ORDER);
});

test('Open in Control Panel: Power (firmware, backup) and Connection (Wi-Fi) call the one opener; Models has its own store now', async function () {
  let calls = 0;
  const { document } = bootAll({ 'm3:device:openControlPanel': () => { calls++; return Promise.resolve({ ok: true }); } });
  await tick();
  assert.equal(document.getElementById('p-models').querySelectorAll('button.link').length, 0);
  ['p-power', 'p-conn'].forEach(function (id) {
    const b = document.getElementById(id).querySelectorAll('button.link');
    assert.equal(b.length, 1, id);
    assert.equal(b[0].textContent, 'Open in Control Panel');
    b[0]._listeners.click[0]();
  });
  await tick();
  assert.equal(calls, 2);
});

test('Open in Control Panel: a failure is said next to the link', async function () {
  const { document } = bootAll();   // default stub: no handler for m3:device:*
  await tick();
  const b = document.getElementById('p-conn').querySelector('button.link');
  b._listeners.click[0]();
  await tick();
  assert.equal(b.disabled, false);
  assert.equal(b.parentNode.children[2].textContent, 'did not open: not available in this build');
});

test('performance.css: the /etc/hosts fix line stays hidden until a check finds a missing name', function () {
  // .conn-fix sets display:flex, which beats the hidden attribute unless [hidden] is restated
  const css = fs.readFileSync(path.join(M3, '..', 'performance.css'), 'utf8');
  assert.match(css, /\.conn-fix\[hidden\]\{display:none\}/);
});

/* ---- Models: store, Delete, Hugging Face import (m3perf/store.js) ---- */
const CATALOG = {
  models: [
    { id: 'hexgrad/Kokoro-82M', name: 'Kokoro-82M', type: 'Text-to-Speech', params: '82M', size: 263619397, status: 'not_downloaded', progress: 0, summary: 'A small voice model.', downloads: 293, trending: false },
    { id: 'x/Busy', name: 'Busy', type: 'ASR', params: '1B', size: GB, status: 'downloading', progress: 43.2, summary: '', downloads: 1, trending: false },
    { id: 'Qwen/Qwen3-4B-Instruct-2507', name: 'Qwen3-4B-Instruct-2507', type: 'Text Generation', params: '4B', size: 8 * GB, status: 'not_downloaded', progress: 0, summary: '', downloads: 5, trending: true },
    { id: 'qwen3.8-27b-mtp', name: 'Qwen 3.8 27B MTP', type: 'Text Generation', params: '27B', size: 17 * GB, status: 'downloaded', progress: 100, summary: '', downloads: 9, trending: false },
  ],
  categories: ['ASR', 'Text Generation', 'Text-to-Speech'],
  running: ['tiel-coder-35b'],
  disk: { total: 921 * GB, free: 280 * GB },
};
function storeWindow(extra) {
  const sent = [];
  const answers = Object.assign({
    'm3:device:store:catalog': () => Promise.resolve(CATALOG),
    'm3:device:store:jobs': () => Promise.resolve([]),
    'm3:device:store:download': (id) => { sent.push(['download', id]); return Promise.resolve({ started: true }); },
    'm3:device:store:remove': (id) => { sent.push(['remove', id]); return Promise.resolve({ removed: true }); },
  }, extra || {});
  const w = bootAll(answers);
  const d = w.document.getElementById('store-dialog');
  d.showModal = function () { this.open = true; }; d.close = function () { this.open = false; if (this.onclose) this.onclose(); };
  return Object.assign(w, { sent });
}

test('Models › Store: what is not on the Pocket, downloading first, most downloaded next; headers sort', async function () {
  const { document, sent } = storeWindow();
  await tick(12);
  const names = () => document.getElementById('store-m').querySelectorAll('tr').map((r) => nameOf(r.querySelector('td.name')));
  assert.deepEqual(names(), ['Busy', 'Kokoro-82M', 'Qwen3-4B-Instruct-2507'], 'installed hidden; downloading first, then by downloads');
  assert.equal(document.getElementById('msub-store-n').textContent, '3', 'the Store sub-tab counts what is not on the Pocket');
  const rows = document.getElementById('store-m').querySelectorAll('tr');
  assert.equal(rows[0].querySelector('.st').textContent, 'Downloading');
  const bar = rows[0].querySelector('.meter');
  assert.equal(bar.getAttribute('role'), 'progressbar');
  assert.equal(bar.getAttribute('aria-valuenow'), '43');
  assert.equal(rows[0].querySelector('button').textContent, 'Cancel');
  assert.notEqual(rows[0].querySelector('button').className, 'danger', 'no red button in a list row');
  const head = document.getElementById('store-t').querySelector('thead');
  assert.equal(head.querySelector('th[aria-sort]').querySelector('button').textContent, 'Downloads', 'the active sort column is marked');
  head.querySelector('[data-k="sort:size"]')._listeners.click[0]();
  assert.deepEqual(names(), ['Busy', 'Qwen3-4B-Instruct-2507', 'Kokoro-82M'], 'Size sorts largest first; the download stays on top');
  assert.equal(document.getElementById('store-t').querySelector('th[aria-sort]').getAttribute('aria-sort'), 'descending');
  const dl = document.getElementById('store-m').querySelectorAll('tr')[2].querySelector('button');
  assert.equal(dl.textContent, 'Download');
  dl._listeners.click[0]();
  await tick();
  assert.deepEqual(sent, [['download', 'hexgrad/Kokoro-82M']]);
});

function modelsRow(document, n) {
  return document.getElementById('inst-m').querySelectorAll('tr').filter((r) => r.querySelector('td.name') && nameOf(r.querySelector('td.name')) === n)[0];
}
function openMenu(document, n) {
  modelsRow(document, n).querySelector('button.more')._listeners.click[0]({ stopPropagation() {} });
  return modelsRow(document, n).querySelector('.menu');
}

test('Models › On the Pocket: In memory first with Unload; Delete is in the ··· menu and asks first', async function () {
  const { document, sent } = storeWindow();
  await tick(12);
  const groups = document.getElementById('inst-m').querySelectorAll('tr.grp').map((g) => g.querySelector('th').textContent);
  assert.deepEqual(groups, ['In memory · 1', 'On disk · 1']);
  assert.equal(modelsRow(document, 'TIEL Coder 35B').querySelector('td.acts button').textContent, 'Unload');
  const mm = openMenu(document, 'TIEL Coder 35B');
  const del0 = mm.querySelectorAll('button').filter((b) => b.textContent === 'Delete…')[0];
  assert.equal(del0.disabled, true, 'a model in memory cannot be deleted');
  assert.equal(del0.title, 'Unload it first');
  assert.equal(modelsRow(document, 'Qwen 3.8 27B MTP').querySelector('td.acts button').textContent, 'Load');
  const m = openMenu(document, 'Qwen 3.8 27B MTP');
  assert.equal(m.getAttribute('role'), 'menu');
  const del = m.querySelectorAll('button').filter((b) => b.textContent === 'Delete…')[0];
  del._listeners.click[0]({ stopPropagation() {} });
  assert.equal(document.getElementById('store-dialog').open, true);
  assert.equal(document.getElementById('store-dialog-title').textContent, 'Delete Qwen 3.8 27B MTP from the Pocket?');
  assert.deepEqual(sent, [], 'nothing deleted before the confirmation');
  document.getElementById('store-dialog-ok').onclick();
  await tick();
  assert.deepEqual(sent, [['remove', 'qwen3.8-27b-mtp']]);
});

function loadWindow(fit, load) {
  const sent = [];
  const w = storeWindow({
    'm3:device:fit': (a) => { sent.push(['fit', a.id]); return Promise.resolve(fit); },
    'm3:device:unload': (a) => { sent.push(['unload', a.id]); return Promise.resolve({ ok: true }); },
    'm3:device:load': (a) => { sent.push(['load', a.id]); return load ? load() : Promise.resolve({ ok: true }); },
  });
  const d = w.document.getElementById('room-dialog');
  d.showModal = function () { this.open = true; }; d.close = function () { this.open = false; if (this.onclose) this.onclose(); };
  return Object.assign(w, { calls: sent });
}

test('Models › Load: a model that fits loads at once, without a dialog', async function () {
  const { document, calls } = loadWindow({ fits: true, evicts: [], npuRequired: 20, npuAvailable: 60 });
  await tick(12);
  modelsRow(document, 'Qwen 3.8 27B MTP').querySelector('td.acts button')._listeners.click[0]();
  await tick(12);
  assert.equal(document.getElementById('room-dialog').open, undefined);
  assert.deepEqual(calls, [['fit', 'qwen3.8-27b-mtp'], ['load', 'qwen3.8-27b-mtp']]);
});

test('Models › Load: when something must leave memory, the dialog names it; confirm unloads it, then loads', async function () {
  const { document, calls } = loadWindow({ fits: false, evicts: ['tiel-coder-35b'], npuRequired: 40, npuAvailable: 20 });
  await tick(12);
  modelsRow(document, 'Qwen 3.8 27B MTP').querySelector('td.acts button')._listeners.click[0]();
  await tick(12);
  assert.equal(document.getElementById('room-dialog').open, true);
  assert.equal(document.getElementById('room-title').textContent, 'Make room for Qwen 3.8 27B MTP?');
  const body = document.getElementById('room-body');
  assert.equal(body.querySelector('td.name').textContent, 'TIEL Coder 35B');
  assert.equal(document.getElementById('room-ok').className, 'primary', 'reversible: blue, not red');
  assert.deepEqual(calls, [['fit', 'qwen3.8-27b-mtp']], 'nothing unloaded before the confirmation');
  document.getElementById('room-ok').onclick();
  await tick(20);
  assert.deepEqual(calls, [['fit', 'qwen3.8-27b-mtp'], ['unload', 'tiel-coder-35b'], ['load', 'qwen3.8-27b-mtp']]);
});

test('Models › Load: a refusal stays on the row with the reason and Try again', async function () {
  const { document } = loadWindow({ fits: true, evicts: [] },
    () => Promise.reject(new Error("Error invoking remote method 'm3:device:load': Error: the Pocket could not load qwen3.8-27b-mtp: failed")));
  await tick(12);
  modelsRow(document, 'Qwen 3.8 27B MTP').querySelector('td.acts button')._listeners.click[0]();
  await tick(20);
  const r = modelsRow(document, 'Qwen 3.8 27B MTP');
  assert.equal(r.querySelector('.st').textContent, 'Failed');
  assert.match(r.querySelector('.reason').textContent, /^Could not load: .*could not load/);
  assert.equal(r.querySelector('td.acts button').textContent, 'Try again');
});

test('Models › Import: the device reason is shown, with the base model to download first', async function () {
  let asked = null;
  const { document, sent } = storeWindow({
    'm3:device:store:inspect': (url) => { asked = url; return Promise.resolve({
      url, supported: false, reason: 'Base model Qwen/Qwen3-4B-Instruct-2507 is not installed.', needsBase: true,
      baseModel: 'Qwen/Qwen3-4B-Instruct-2507', name: 'unsloth/Qwen3-4B-Instruct-2507', type: 'Text Generation', params: '4B',
      size: 8 * GB, gated: false, disk: { enough: true, need: '17.7 GiB', free: '260.3 GiB' } }); },
  });
  await tick(12);
  document.getElementById('imp-url').value = 'https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507';
  document.getElementById('imp-form')._listeners.submit[0]({ preventDefault() {} });
  await tick(12);
  assert.equal(asked, 'https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507');
  const box = document.getElementById('imp-result').querySelector('.imp-box');
  assert.equal(box.querySelector('.st').textContent, 'Not importable now');
  const buttons = box.querySelectorAll('button');
  assert.equal(buttons.length, 1, 'no Import button when the device says no');
  assert.match(buttons[0].textContent, /^Download Qwen3-4B-Instruct-2507 first/);
  buttons[0]._listeners.click[0]();
  await tick();
  assert.deepEqual(sent, [['download', 'Qwen/Qwen3-4B-Instruct-2507']]);
});
