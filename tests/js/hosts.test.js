// Node tests for src/m3_hosts.js (Device › Connection › Device names in /etc/hosts).
// Runs the real tools/setup_hosts.sh against a temp hosts file with --ip given,
// so nothing touches /etc/hosts, the network or sudo (the file is writable).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'm3hosts-'));
const HOSTS = path.join(tmp, 'hosts');
process.env.TIINY_SETUP_HOSTS = path.join(ROOT, 'tools', 'setup_hosts.sh');
process.env.TIINY_HOSTS_FILE = HOSTS;
process.env.TIINY_AGENT_HOSTS_FILE = path.join(tmp, 'agent-hosts'); // absent
const hosts = require(path.join(ROOT, 'src', 'm3_hosts.js'));
const BASE = '127.0.0.1\tlocalhost\n';

test.beforeEach(() => fs.writeFileSync(HOSTS, BASE));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('validIp: dotted IPv4 only', () => {
  for (const ok of ['10.0.0.2', '172.23.6.165', '255.255.255.255']) assert.ok(hosts.validIp(ok), ok);
  for (const bad of ['', '10.0.0', '256.1.1.1', '10.0.0.2; rm -rf /', '--remove', 'a.b.c.d', 5])
    assert.ok(!hosts.validIp(bad), String(bad));
});

test('a bad IP is refused before anything runs', async () => {
  for (const fn of [hosts.status, hosts.preview, hosts.apply]) {
    const r = await fn('10.0.0.2 --remove');
    assert.strictEqual(r.ok, false);
    assert.match(r.out, /Not an IPv4 address/);
  }
  assert.strictEqual(fs.readFileSync(HOSTS, 'utf8'), BASE);
});

test('preview shows the diff and writes nothing', async () => {
  const r = await hosts.preview('10.0.0.2');
  assert.ok(r.ok, r.out);
  assert.match(r.out, /\+10\.0\.0\.2 api\.tiiny /);
  assert.strictEqual(fs.readFileSync(HOSTS, 'utf8'), BASE);
});

test('apply writes the block, status reads it, remove takes it out', async () => {
  const a = await hosts.apply('10.0.0.2');
  assert.ok(a.ok, a.out);
  const text = fs.readFileSync(HOSTS, 'utf8');
  assert.ok(text.startsWith(BASE), 'existing lines kept');
  assert.match(text, /# BEGIN tiinyos-linux api names/);

  // with the address given, status counts against it (no device lookup)
  const s = await hosts.status('10.0.0.2');
  assert.ok(s.ok, s.out);
  assert.strictEqual(s.status.block, true);
  assert.strictEqual(s.status.blockIp, '10.0.0.2');
  assert.strictEqual(s.status.names.total, 14);
  assert.strictEqual(s.status.deviceIp, '10.0.0.2');
  assert.strictEqual(s.status.names.present, 14);

  const r = await hosts.remove();
  assert.ok(r.ok, r.out);
  assert.strictEqual(fs.readFileSync(HOSTS, 'utf8'), BASE);
});

test('a missing script is reported, not thrown', async () => {
  const saved = process.env.TIINY_SETUP_HOSTS;
  process.env.TIINY_SETUP_HOSTS = path.join(tmp, 'nope.sh');
  try {
    const r = await hosts.status();
    assert.strictEqual(r.ok, false);
    assert.match(r.out, /not found/);
  } finally { process.env.TIINY_SETUP_HOSTS = saved; }
});
