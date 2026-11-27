// Node tests for the Device window's system status on device OS 0.1.58+,
// where GET /api/v1/sys/status is gone (404, seen 2026-11-27) and the same
// numbers come from npu/status, sys/storage and hardware-upgrade metrics.
//
// The response shapes below are the ones read from a real Pocket on
// 2026-11-27 (values kept, identifiers dropped). The fallback test runs a
// local stand-in server: no request reaches the real device.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SRC = path.resolve(__dirname, '..', '..', 'src');

const NPU = {
  hm_smi_available: true,
  devices: [{ util_percent: 0, mem_used_mb: 23614, mem_total_mb: 49024, temp_c: null, power_w: null, model: 'LQ50-48GB' }],
  cpu: { total_percent: 34.4 },
  memory: { usage_percent: 19.4 },
  occupants: [],
  npu: { status: 'ready', status_message: 'The NPU is ready.' },
};
const STORAGE = { data: { total_bytes: 921123848192, used_bytes: 819730173952, remaining_bytes: 54569025536, details: [] }, status: 'ok', warns: null };
const METRICS = { code: 0, message: '', data: { system: { cpu_cores: 12, cpu_percent: null, memory_total_bytes: 33342308352, memory_available_bytes: 26878025728 } } };

function fresh(env) {
  for (const k of Object.keys(require.cache)) if (k.startsWith(SRC)) delete require.cache[k];
  Object.assign(process.env, env);
  return require(path.join(SRC, 'm3_device.js'));
}

test('composeSysStatus rebuilds the fields the Status tab reads', () => {
  const { composeSysStatus } = fresh({});
  const s = composeSysStatus(NPU, STORAGE, METRICS);
  assert.strictEqual(s.cpu.total_percent, 34.4);
  assert.strictEqual(s.cpu.cores, 12);
  assert.strictEqual(s.memory.usage_percent, 19.4);
  assert.strictEqual(s.memory.total_bytes, 33342308352);
  assert.strictEqual(s.memory.used_bytes, 33342308352 - 26878025728);
  assert.deepStrictEqual(s.npus[0], { utilization_percent: 0, memory_used_mb: 23614, memory_total_mb: 49024 });
  assert.deepStrictEqual(s.disk, { total_bytes: 921123848192, used_bytes: 819730173952 });
});

test('composeSysStatus: a missing source leaves only its part out', () => {
  const { composeSysStatus } = fresh({});
  const s = composeSysStatus(NPU, null, null);
  assert.strictEqual(s.cpu.total_percent, 34.4);
  assert.strictEqual(s.disk, undefined);
  assert.strictEqual(s.memory.total_bytes, undefined);
  const m = composeSysStatus(null, null, METRICS); // RAM % from bytes when npu/status is down
  assert.ok(Math.abs(m.memory.usage_percent - 19.39) < 0.01);
  assert.strictEqual(m.npus, undefined);
});

test('sysStatus falls back when sys/status is 404, uses it when present', async () => {
  let hasSysStatus = false;
  const srv = http.createServer((req, res) => {
    const body = (o) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.url === '/api/v1/sys/status') {
      if (hasSysStatus) return body({ cpu: { total_percent: 5 }, legacy: true });
      res.writeHead(404); return res.end('{"detail":"Not Found"}');
    }
    if (req.url === '/api/v1/npu/status') return body(NPU);
    if (req.url === '/api/v1/sys/storage') return body(STORAGE);
    if (req.url === '/api/v2/metrics') return body(METRICS);
    res.writeHead(404); res.end();
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'm3-sys-home-'));
  try {
    const dev = fresh({ TIINY_BASE: `http://127.0.0.1:${srv.address().port}`, HOME: home });
    const composed = await dev.sysStatus();
    assert.strictEqual(composed.source, 'composed');
    assert.strictEqual(composed.cpu.total_percent, 34.4);
    assert.strictEqual(composed.disk.total_bytes, 921123848192);
    hasSysStatus = true;
    const legacy = await dev.sysStatus();
    assert.strictEqual(legacy.legacy, true);
  } finally {
    srv.close();
    delete process.env.TIINY_BASE;
  }
});
