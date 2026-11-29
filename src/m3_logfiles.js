/* m3_logfiles.js — pure-JS stand-in for TiinyOS 1.1.0's native
 * `local-log-files.node` (shipped only for Windows and macOS).
 *
 * The contract is the one the app's own validators enforce (dist/main/index.js:
 * validateNativeLogFiles, parseRecoverySnapshot, parseStateWriteResult, the log
 * storage in createLogStorage):
 *   stateApiRevision === 2
 *   inspectState(dir)                         -> recovery snapshot of 3 state files
 *   replaceState(dir, target, tmp, payload, {root, target}) -> publication result
 *   scan(dirFd) / append(dirFd, name, line, identity) / remove(dirFd, name, stage, identity)
 *   exitAfterFatalTimeout()
 *
 * Identities are stat cookies in lower-case hex: root "dev:ino", file
 * "dev:ino:size:mtimeNs:ctimeNs". A write is refused when the file on disk no
 * longer matches the identity the caller last saw. State writes go through a
 * temporary file, fsync and rename. Linux only (directory fds resolve through
 * /proc/self/fd).
 *
 * Known limit: the native module works on the directory fd itself (openat);
 * here the fd becomes a path, then each operation checks and opens by path.
 * A process of the same user that swaps a file between the check and the open
 * can get past the identity check. Writes stay capped in size and are checked
 * again after writing; the files live in the user's own config folder. */
'use strict';
const fs = require('fs');
const path = require('path');

const STATE_LIMITS = { 'appearance.json': 512, 'entry-state.json': 262144, 'workspace-bounds.json': 512 };
const SEGMENT = /^tiiny-log-\d{13}-[a-f0-9]{32}\.jsonl$/;

const hex = (n) => BigInt(n).toString(16);
const rootToken = (st) => `${hex(st.dev)}:${hex(st.ino)}`;
const fileToken = (st) => [st.dev, st.ino, st.size, st.mtimeNs, st.ctimeNs].map(hex).join(':');
const lstat = (p) => { try { return fs.lstatSync(p, { bigint: true }); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

function fdPath(fd) {
  if (typeof fd === 'string') return fd;
  if (!Number.isInteger(fd) || fd < 0) throw new Error('Invalid directory handle.');
  return fs.readlinkSync(`/proc/self/fd/${fd}`);
}

function writeDurable(file, data, flags) {
  const fd = fs.openSync(file, flags, 0o600);
  try { fs.writeSync(fd, data); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

function syncDir(dir) {
  try { const fd = fs.openSync(dir, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } } catch { /* best effort */ }
}

function readTarget(dir, target) {
  const file = path.join(dir, target);
  const st = lstat(file);
  if (!st) return { kind: 'missing', identity: { kind: 'absent' } };
  if (!st.isFile() || st.isSymbolicLink() || st.nlink !== 1n) return { kind: 'unsafe' };
  if (st.size > BigInt(STATE_LIMITS[target])) return { kind: 'oversized' };
  const contents = fs.readFileSync(file, 'utf8');
  if (contents.includes('\0')) return { kind: 'unsafe' };
  return { kind: 'candidate', identity: { kind: 'file', token: fileToken(st) }, contents };
}

function inspectState(dir) {
  try {
    if (typeof dir !== 'string' || !path.isAbsolute(dir)) throw new Error('Invalid state root.');
    const st = lstat(dir);
    if (!st || !st.isDirectory() || st.isSymbolicLink()) throw new Error('Invalid state root.');
    const targets = {};
    for (const t of Object.keys(STATE_LIMITS)) targets[t] = readTarget(dir, t);
    return Promise.resolve({
      revision: 2, root: { kind: 'root', token: rootToken(st) }, namespace: 'eligible',
      retained: 0, reconciled: 0, retainedBytes: 0, targets,
    });
  } catch (e) { return Promise.reject(e); }
}

function replaceState(dir, target, temporary, payload, expected) {
  const none = (reason) => ({ revision: 2, publication: 'none', phase: 'prepublication', target, reason });
  try {
    if (!Object.hasOwn(STATE_LIMITS, target) || typeof temporary !== 'string' || temporary.includes('/')
        || typeof payload !== 'string' || !payload.length || payload.includes('\0')
        || Buffer.byteLength(payload) > STATE_LIMITS[target]) return Promise.resolve(none('invalid-operation'));
    const rst = lstat(dir);
    if (!rst || !rst.isDirectory() || rootToken(rst) !== expected?.root?.token) return Promise.resolve(none('identity-conflict'));
    const file = path.join(dir, target);
    const cur = lstat(file);
    const want = expected?.target;
    const matches = want?.kind === 'absent' ? !cur : !!cur && cur.isFile() && want?.kind === 'file' && fileToken(cur) === want.token;
    if (!matches) return Promise.resolve(none('identity-conflict'));
    const tmp = path.join(dir, temporary);
    try { writeDurable(tmp, payload, 'wx'); } catch (e) {
      return Promise.resolve(none(e.code === 'EEXIST' ? 'transaction-collision' : 'unavailable-io'));
    }
    try { fs.renameSync(tmp, file); } catch {
      try { fs.unlinkSync(tmp); } catch { /* ignore */ }
      return Promise.resolve(none('unavailable-io'));
    }
    syncDir(dir);
    return Promise.resolve({
      revision: 2, publication: 'published', phase: 'acknowledged', root: { kind: 'root', token: rootToken(rst) },
      target, published: { kind: 'file', token: fileToken(fs.lstatSync(file, { bigint: true })) }, cleanup: 'complete',
    });
  } catch { return Promise.resolve(none('unavailable-io')); }
}

function scan(dirFd) {
  try {
    const dir = fdPath(dirFd);
    const out = [];
    for (const name of fs.readdirSync(dir)) {
      const st = lstat(path.join(dir, name));
      if (!st) continue;
      const regular = st.isFile() && !st.isSymbolicLink();
      out.push({
        name, owned: regular && SEGMENT.test(name), regular, inert: !regular,
        bytes: regular ? Number(st.size) : 0, identity: regular ? fileToken(st) : '',
      });
    }
    return Promise.resolve(out);
  } catch (e) { return Promise.reject(e); }
}

function append(dirFd, name, line, identity) {
  try {
    if (!SEGMENT.test(name) || typeof line !== 'string') throw new Error('Invalid log segment.');
    const file = path.join(fdPath(dirFd), name);
    const st = lstat(file);
    if (identity === '') {
      if (st) throw new Error('Log segment changed.');
      writeDurable(file, line, 'wx');
    } else {
      if (!st || !st.isFile() || fileToken(st) !== identity) throw new Error('Log segment changed.');
      writeDurable(file, line, 'a');
    }
    return Promise.resolve();
  } catch (e) { return Promise.reject(e); }
}

function remove(dirFd, name, stage, identity) {
  try {
    if (!SEGMENT.test(name)) throw new Error('Invalid log segment.');
    const file = path.join(fdPath(dirFd), name);
    const st = lstat(file);
    if (!st || !st.isFile() || fileToken(st) !== identity) throw new Error('Log segment changed.');
    fs.unlinkSync(file);
    return Promise.resolve();
  } catch (e) { return Promise.reject(e); }
}

function exitAfterFatalTimeout() { process.exit(1); }

const api = { stateApiRevision: 2, inspectState, replaceState, scan, append, remove, exitAfterFatalTimeout };
const exportsObj = {};
for (const [k, v] of Object.entries(api)) {
  Object.defineProperty(exportsObj, k, { value: v, writable: false, configurable: false, enumerable: true });
}
module.exports = exportsObj;
