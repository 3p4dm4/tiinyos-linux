// Node tests for src/m3_logfiles.js, the Linux stand-in for TiinyOS 1.1.0's
// native local-log-files.node. The rules checked here are the ones 1.1.0's
// own validators enforce (dist/main/index.js: validateNativeLogFiles,
// parseRecoverySnapshot, parseStateWriteResult, createLogStorage); the
// vendor code itself is not copied into this repository.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const lf = require(path.resolve(__dirname, '..', '..', 'src', 'm3_logfiles.js'));

const LIMITS = { 'appearance.json': 512, 'entry-state.json': 262144, 'workspace-bounds.json': 512 };
const HEX = /^(?:0|[1-9a-f][0-9a-f]{0,31})$/;
const token = (t, n) => { const p = t.split(':'); return p.length === n && p.every((x) => HEX.test(x)); };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'm3-llf-'));
const SEG = 'tiiny-log-' + String(Date.now()).padStart(13, '0') + '-' + 'b'.repeat(32) + '.jsonl';

test('ABI: revision 2 and seven non-writable, non-configurable members', () => {
  for (const name of ['stateApiRevision', 'inspectState', 'replaceState', 'scan', 'append', 'remove', 'exitAfterFatalTimeout']) {
    const d = Object.getOwnPropertyDescriptor(lf, name);
    assert.ok(d && 'value' in d, name);
    assert.strictEqual(d.writable, false, name);
    assert.strictEqual(d.configurable, false, name);
  }
  assert.strictEqual(lf.stateApiRevision, 2);
});

test('inspectState: snapshot shape, root token, all three targets missing', async () => {
  const s = await lf.inspectState(tmp());
  assert.deepStrictEqual(Object.keys(s).sort(),
    ['namespace', 'reconciled', 'retained', 'retainedBytes', 'revision', 'root', 'targets']);
  assert.strictEqual(s.revision, 2);
  assert.strictEqual(s.namespace, 'eligible');
  assert.strictEqual(s.root.kind, 'root');
  assert.ok(token(s.root.token, 2), s.root.token);
  assert.deepStrictEqual(Object.keys(s.targets).sort(), Object.keys(LIMITS).sort());
  for (const t of Object.values(s.targets)) assert.deepStrictEqual(t, { kind: 'missing', identity: { kind: 'absent' } });
});

test('publish, read back as candidate, replace with the returned identity', async () => {
  const d = tmp();
  const s = await lf.inspectState(d);
  const t = 'entry-state.json';
  const r = await lf.replaceState(d, t, '.tmp-a', '{"v":1}', { root: s.root, target: s.targets[t].identity });
  assert.deepStrictEqual(Object.keys(r).sort(), ['cleanup', 'phase', 'publication', 'published', 'revision', 'root', 'target']);
  assert.strictEqual(r.publication, 'published');
  assert.strictEqual(r.phase, 'acknowledged');
  assert.strictEqual(r.root.token, s.root.token);
  assert.ok(token(r.published.token, 5));
  assert.ok(!fs.existsSync(path.join(d, '.tmp-a')));
  const again = await lf.inspectState(d);
  assert.strictEqual(again.targets[t].kind, 'candidate');
  assert.strictEqual(again.targets[t].contents, '{"v":1}');
  assert.strictEqual(again.targets[t].identity.token, r.published.token);
  const r2 = await lf.replaceState(d, t, '.tmp-b', '{"v":2}', { root: s.root, target: r.published });
  assert.strictEqual(r2.publication, 'published');
});

test('a stale identity is refused and the file is left alone', async () => {
  const d = tmp();
  const s = await lf.inspectState(d);
  const t = 'appearance.json';
  fs.writeFileSync(path.join(d, t), '{"other":true}');
  const r = await lf.replaceState(d, t, '.tmp', '{"mine":true}', { root: s.root, target: s.targets[t].identity });
  assert.deepStrictEqual(r, { revision: 2, publication: 'none', phase: 'prepublication', target: t, reason: 'identity-conflict' });
  assert.strictEqual(fs.readFileSync(path.join(d, t), 'utf8'), '{"other":true}');
});

test('oversized and symlinked targets are classified, not read', async () => {
  const d = tmp();
  fs.writeFileSync(path.join(d, 'appearance.json'), 'x'.repeat(LIMITS['appearance.json'] + 1));
  fs.symlinkSync('/etc/hostname', path.join(d, 'workspace-bounds.json'));
  const s = await lf.inspectState(d);
  assert.deepStrictEqual(s.targets['appearance.json'], { kind: 'oversized' });
  assert.deepStrictEqual(s.targets['workspace-bounds.json'], { kind: 'unsafe' });
});

test('log segments through a directory fd: create, append with receipt, scan, remove', async () => {
  const d = tmp();
  const fd = fs.openSync(d, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY);
  try {
    fs.writeFileSync(path.join(d, 'app.2026-11-27.log'), 'old\n'); // 1.0.x log: listed, not owned
    await lf.append(fd, SEG, '{"l":1}\n', '');
    let seg = (await lf.scan(fd)).find((e) => e.name === SEG);
    assert.deepStrictEqual([seg.owned, seg.regular, seg.bytes], [true, true, 8]);
    assert.ok(token(seg.identity, 5));
    await lf.append(fd, SEG, '{"l":2}\n', seg.identity);
    assert.strictEqual(fs.readFileSync(path.join(d, SEG), 'utf8'), '{"l":1}\n{"l":2}\n');
    await assert.rejects(lf.append(fd, SEG, 'x\n', seg.identity), /changed/); // stale receipt
    await assert.rejects(lf.append(fd, SEG, 'x\n', ''), /changed/);           // already exists
    const foreign = (await lf.scan(fd)).find((e) => e.name.startsWith('app.'));
    assert.strictEqual(foreign.owned, false);
    seg = (await lf.scan(fd)).find((e) => e.name === SEG);
    await lf.remove(fd, SEG, '.tiiny-log-retire', seg.identity);
    assert.ok(!fs.existsSync(path.join(d, SEG)));
    await assert.rejects(lf.remove(fd, 'app.2026-11-27.log', '.r', foreign.identity), /Invalid/);
  } finally { fs.closeSync(fd); }
});
