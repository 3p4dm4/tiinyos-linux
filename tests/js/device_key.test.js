// Node tests for m3_device.authKey(): where the extras get the device key.
// Order: the `tiiny` CLI config if logged in, else the key the signed-in app
// handed to the PC service (globalThis.__m3AuthKey, set by tools/patch_v11.py),
// else '' (every device endpoint then answers 401).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

function withHome(cfg, fn) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'm3key-'));
  if (cfg !== undefined) {
    fs.mkdirSync(path.join(home, '.local/tiiny'), { recursive: true });
    fs.writeFileSync(path.join(home, '.local/tiiny/config.json'), JSON.stringify(cfg));
  }
  const saved = process.env.HOME;
  process.env.HOME = home; // os.homedir() reads HOME on Linux
  try { return fn(); } finally {
    process.env.HOME = saved;
    delete globalThis.__m3AuthKey;
    fs.rmSync(home, { recursive: true, force: true });
  }
}

const { authKey } = require('../../src/m3_device');

test('no CLI config, no app key: empty', () => {
  withHome(undefined, () => assert.strictEqual(authKey(), ''));
});

test('no CLI config: the key from the signed-in app is used', () => {
  withHome(undefined, () => {
    globalThis.__m3AuthKey = 'app-key';
    assert.strictEqual(authKey(), 'app-key');
  });
});

test('CLI logged in: its key wins over the app key', () => {
  withHome({ account: { authKey: 'cli-key' } }, () => {
    globalThis.__m3AuthKey = 'app-key';
    assert.strictEqual(authKey(), 'cli-key');
  });
});

test('CLI config without a key: falls back to the app key', () => {
  withHome({ account: {} }, () => {
    globalThis.__m3AuthKey = 'app-key';
    assert.strictEqual(authKey(), 'app-key');
  });
});

test('a non-string app key is ignored', () => {
  withHome(undefined, () => {
    globalThis.__m3AuthKey = { not: 'a key' };
    assert.strictEqual(authKey(), '');
  });
});
