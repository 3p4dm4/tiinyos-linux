# Add your own tool

> **Add your own window to TiinyOS on Linux, in the tray and on its own, by writing one manifest and one module.**

`Stable` · since 0.4.0 · developers who want to add a tool

<!-- image wanted: the tray menu with a tool entry next to the same tool open on its own through standalone/launch.sh -->

## Why it is useful

- Adding a window used to mean editing the bundle patch by hand. Now a tool is described by a
  manifest (`src/<id>.tool.json`) and the repo tooling checks it.
- Each tool runs in two places from the same source: inside TiinyOS from the tray, and on its
  own with `standalone/launch.sh <id>`, without the TiinyOS app.
- One instance per tool. When the app and a standalone window both run, only one of them
  does the device care work (`~/.config/tiinyos-linux/engine.lock`).
- `examples/hello/` is a working starting point: copy it, rename it, and CI checks it.

## How to use it

1. Read [CONTRIBUTING.md](../../CONTRIBUTING.md): pick an id; your files are `src/m3_<id>.js`,
   `src/<id>.html`, `src/m3<id>/`, the manifest `src/<id>.tool.json` and the IPC prefix
   `m3:<id>`.
2. Copy [examples/hello/](../../examples/hello/README.md) into `src/` and rename it (its README
   lists the steps).
3. Write the manifest, format in [docs/framework/MANIFEST.md](../framework/MANIFEST.md), and
   validate it:

   ```bash
   python3 -m unittest tests.test_manifests
   ```

4. To run it on its own: set `standalone.enabled: true` with the window size in the manifest,
   add your id to `standalone/tools.json`, then:

   ```bash
   standalone/launch.sh --list
   standalone/launch.sh <id>
   ```

5. For a tray entry, add it to `tools/patch_main.py` and declare the same label in
   `hooks.tray` of the manifest (CI checks they match).
6. Run the tests before the pull request:

   ```bash
   python3 -m unittest discover -s tests -v
   node --test tests/js/*.test.js examples/hello/hello.test.js
   ```

Go through the review checklist in CONTRIBUTING.md §9 before you open the pull request.

## What was verified

| What | How | When | Result |
|---|---|---|---|
| Manifests match the schema, `install.sh`, the tray patch, the standalone registry and the IPC handlers | `tests/test_manifests.py`, in CI | every PR since 0.4.0 | passing (CHANGELOG 0.4.0) |
| The example tool's handlers, prefix and idempotent `wire()` against a fake Pocket | `examples/hello/hello.test.js`, in CI | rerun 2026-12-14 | 6 pass, 0 fail |
| The Device window is built on the framework | `src/device.tool.json`, `standalone/launch.sh --list` | 2026-12-14 | lists `device` |
| Full test suites | `node --test` 222/222, `python3 -m unittest` 108 OK (docs/TEST_REPORT.md, *0.7.0 features*) | 2026-12-14 | passing |

**Not verified yet:** the `hello` page in a real Electron window (its README says so); a
second installed tool besides Device. The manifest is not read by TiinyOS at runtime; only
the repo tooling reads it (docs/framework/MANIFEST.md).

## Show it in a demo

This is not a screen feature. In under 2 minutes:

1. Open `examples/hello/hello.tool.json`: the visitor sees one small JSON file per tool.
2. Run `standalone/launch.sh --list`: the visitor sees the enabled tools (`device`).
3. Run `standalone/launch.sh device`: the Device window opens on its own, without the
   TiinyOS app (needs an installed clone and a Pocket).
4. Open the tray › Device in TiinyOS: the same window, from the same source.

## Limits

- Only one installed tool today: Device. `examples/hello/` is not installed.
- `install.sh` and the tray patch are not generated from the manifest yet: you still add
  your files to `install.sh` and your tray entry to `tools/patch_main.py` by hand.
- X11 only, x86_64 only, as the rest of the project (README › Known issues).
- Risks a second tool brings, and what the framework does about them:
  [docs/framework/RISKS.md](../framework/RISKS.md).

## More

- [CONTRIBUTING.md](../../CONTRIBUTING.md)
- [docs/framework/MANIFEST.md](../framework/MANIFEST.md), schema
  [docs/framework/tool.schema.json](../framework/tool.schema.json)
- Example: [examples/hello/](../../examples/hello/README.md)
- Standalone launcher: [standalone/README.md](../../standalone/README.md),
  [standalone/launch.sh](../../standalone/launch.sh)
- The installed tool: [src/device.tool.json](../../src/device.tool.json)
