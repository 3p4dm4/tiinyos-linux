// Connection check: verdicts and the /etc/hosts fix line, with injected
// lookup/probe/agentNames (no network, no real device, no real config file).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { HOSTS, parseHosts, check, agentNames } = require('../../src/m3_netcheck');

// Keep agentNames writes off the real home: every test writes under a tmp dir.
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'netcheck-'));
process.env.TIINY_AGENT_HOSTS_FILE = path.join(TMP, 'agent-hosts');

const IP = '10.9.9.2';
const OTHER = '10.9.9.7';

function fail(code) { return Promise.reject(Object.assign(new Error(code), { code })); }

test('parseHosts: first line wins, comments skipped, names lowercased', () => {
  const m = parseHosts(`# c\n${IP} api.tiiny Kb.api.tiiny # tail\n\n${OTHER} api.tiiny\n`);
  assert.equal(m.get('api.tiiny'), IP);
  assert.equal(m.get('kb.api.tiiny'), IP);
  assert.equal(m.size, 2);
});

test('the list matches the 14 names of docs/network.md', () => {
  const doc = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'docs', 'network.md'), 'utf8');
  const inDoc = new Set(doc.match(/[a-z0-9-]+(\.[a-z0-9-]+)*\.(api|managed)\.tiiny|\bapi\.tiiny\b/g));
  assert.equal(HOSTS.length, 14);
  assert.deepEqual([...inDoc].sort(), [...HOSTS].sort());
});

test('all good: every name ok, no fix line', async () => {
  const r = await check({
    hostsText: `${IP} ${HOSTS.join(' ')}`,
    lookup: async () => IP,
    probe: async () => 404,
    agentNames: async () => [],
  });
  assert.equal(r.ok, 14);
  assert.equal(r.deviceIp, IP);
  assert.equal(r.hostsLine, '');
  assert.ok(r.hosts.every((h) => h.inHosts && h.verdict === 'ok'));
});

test('missing, elsewhere, no answer, service down — each gets its verdict', async () => {
  const hostsText = `${IP} api.tiiny p8800.api.tiiny openai.api.tiiny\n${OTHER} kb.api.tiiny`;
  const map = parseHosts(hostsText);
  const r = await check({
    hostsText,
    lookup: async (h) => map.get(h) || fail('ENOTFOUND'),
    probe: async (h) => (h === 'openai.api.tiiny' ? fail('ECONNREFUSED') : h === 'p8800.api.tiiny' ? 502 : 200),
    agentNames: async () => [],
  });
  const by = Object.fromEntries(r.hosts.map((h) => [h.host, h]));
  assert.equal(by['api.tiiny'].verdict, 'ok');
  assert.equal(by['p8800.api.tiiny'].verdict, 'service-down');
  assert.match(by['p8800.api.tiiny'].remedy, /HTTP 502/);
  assert.equal(by['openai.api.tiiny'].verdict, 'no-answer');
  assert.match(by['openai.api.tiiny'].remedy, /ECONNREFUSED/);
  assert.equal(by['kb.api.tiiny'].verdict, 'elsewhere');
  assert.match(by['kb.api.tiiny'].remedy, new RegExp(`${OTHER}.*${IP}`));
  assert.equal(by['tts.api.tiiny'].verdict, 'missing');
  assert.equal(by['tts.api.tiiny'].inHosts, false);
  assert.equal(r.ok, 1);
  // the fix line names the device address and only the names to fix
  assert.ok(r.hostsLine.startsWith(IP + ' '));
  const fixed = r.hostsLine.split(' ').slice(1);
  assert.ok(fixed.includes('kb.api.tiiny') && fixed.includes('tts.api.tiiny'));
  assert.ok(!fixed.includes('api.tiiny') && !fixed.includes('openai.api.tiiny'));
  assert.equal(fixed.length, 10 + 1); // 10 missing + kb pointing elsewhere
});

test('api.tiiny itself missing: placeholder address in the fix line', async () => {
  const r = await check({ hostsText: '', lookup: () => fail('ENOTFOUND'), probe: async () => 200, agentNames: async () => [] });
  assert.equal(r.ok, 0);
  assert.equal(r.deviceIp, null);
  assert.equal(r.hostsLine, '<device-ip> ' + HOSTS.join(' '));
});

test('in /etc/hosts but not resolving: says so instead of "add it"', async () => {
  const r = await check({ hostsText: `${IP} ${HOSTS.join(' ')}`, lookup: () => fail('EAI_FAIL'), probe: async () => 200, agentNames: async () => [] });
  assert.match(r.hosts[0].remedy, /In \/etc\/hosts but it does not resolve \(EAI_FAIL\)/);
});

test('agent rows are appended after the 14 device names', async () => {
  const r = await check({
    hostsText: `${IP} ${HOSTS.join(' ')}`,
    lookup: async () => IP,
    probe: async () => 200,
    agentNames: async () => ['odysseus.agent.tiiny.local', 'n8n.agent.tiiny.local'],
  });
  assert.equal(r.total, 16);
  assert.equal(r.agents, 2);
  assert.equal(r.ok, 16); // device names and running agents all answer
  assert.equal(r.hosts.length, 16);
  assert.equal(r.hosts[13].agent, undefined); // the last device row has no agent flag
  assert.equal(r.hosts[14].agent, true);
  assert.equal(r.hosts[14].host, 'odysseus.agent.tiiny.local');
  assert.equal(r.hosts[15].host, 'n8n.agent.tiiny.local');
});

test('an agent answering 502 is "agent-stopped", not a fault, and counts as ok', async () => {
  const r = await check({
    hostsText: `${IP} ${HOSTS.join(' ')}`,
    lookup: async () => IP,
    probe: async (h) => (h === 'odysseus.agent.tiiny.local' ? 502 : 200),
    agentNames: async () => ['odysseus.agent.tiiny.local'],
  });
  const agent = r.hosts.find((h) => h.agent);
  assert.equal(agent.verdict, 'agent-stopped');
  assert.match(agent.remedy, /Installed but not running: start it from the agent store\./);
  assert.equal(agent.http, 502);
  assert.equal(r.agents, 1);
  assert.equal(r.total, 15);
  assert.equal(r.ok, 15); // agent-stopped counts in ok
  assert.equal(r.hostsLine, ''); // nothing to fix
});

test('a missing agent name (device off / not pinned) appears in the fix line', async () => {
  const r = await check({
    hostsText: `${IP} ${HOSTS.join(' ')}`,
    lookup: async (h) => (h.endsWith('.agent.tiiny.local') ? fail('ENOTFOUND') : IP),
    probe: async () => 200,
    agentNames: async () => ['openhands.agent.tiiny.local'],
  });
  const agent = r.hosts.find((h) => h.agent);
  assert.equal(agent.verdict, 'missing');
  assert.ok(r.hostsLine.includes('openhands.agent.tiiny.local'));
});

test('agentNames filters bad ids, dedupes and sorts the good ones', async () => {
  const names = await agentNames({
    fetchJson: async () => [
      { id: 'webui', status: 'running' },
      { id: '../x' },
      { id: 'A B' },
      { id: '' },
      { id: 'n8n' },
      { id: 'n8n' }, // duplicate
      { status: 'no id' },
    ],
  });
  assert.deepEqual(names, ['n8n.agent.tiiny.local', 'webui.agent.tiiny.local']);
});

test('agentNames returns [] when the device call fails (no key, device off)', async () => {
  const names = await agentNames({ fetchJson: async () => { throw new Error('HTTP 401'); } });
  assert.deepEqual(names, []);
});

test('agentNames writes the names to TIINY_AGENT_HOSTS_FILE (one per line, trailing newline)', async () => {
  const file = path.join(TMP, 'written-hosts');
  const saved = process.env.TIINY_AGENT_HOSTS_FILE;
  process.env.TIINY_AGENT_HOSTS_FILE = file;
  try {
    await agentNames({ fetchJson: async () => [{ id: 'odysseus' }, { id: 'n8n' }, { id: 'BAD' }] });
    assert.equal(fs.readFileSync(file, 'utf8'), 'n8n.agent.tiiny.local\nodysseus.agent.tiiny.local\n');
    assert.equal(fs.statSync(file).mode & 0o777, 0o644);
  } finally {
    process.env.TIINY_AGENT_HOSTS_FILE = saved;
  }
});
