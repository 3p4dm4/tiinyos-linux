# End-to-end test report — 2026-11-17

Full chain of this repository was exercised from scratch on a real desktop
Linux machine, exactly as a new community user would follow the README.

## Environment

| item | value |
|---|---|
| OS | SlimbookOS 24.0 (Ubuntu 24.04 base), GNOME 46 on Wayland/XWayland, x86_64 |
| device | Tiiny Pocket, USB-C, reachable via `/etc/hosts` entries |
| bundle | TiinyOS 1.0.3 (official CDN), Electron 37.4.0 linux-x64 |
| date | 2026-11-16 → 2026-11-17 |

## Steps executed and observed evidence

1. **`build_clone.sh`** (fresh `/tmp` dest, nothing pre-installed)
   - downloaded official NSIS bundle (132 MB) + Electron 37.4.0 (109 MB),
     extracted `app.asar` (160,398,743 bytes), wrote `run.sh`. Exit 0.
2. **`install.sh --clone-dir <dest>`**
   - `patch_main: applied (both items)`, `fix_unpacked: marked 228 entries,
     header 2339396 -> 2343044 bytes`, `verify: header OK`. Exit 0.
3. **First launch, virgin profile** (`--user-data-dir` isolated)
   - windows mapped by X: `TiinyOS` 800x600 (login), `Tray Panel` 380x516,
     `Chat` 1050x800, `Floating Ball` 462x300; login window renders the
     TiinyOS dark theme (pixel analysis of a window crop).
4. **Second launch, copied logged-in profile**
   - same four windows as the production instance; startup log shows
     `StartupVersionReport … "sn-ready","source":"authenticated-device-id"`.
   - note: Electron keeps a `SingletonLock` inside the profile — when cloning
     a profile of a *running* instance you must delete `Singleton*` first,
     otherwise the second copy quits itself (observed: `Early before-quit`).
5. **`install.sh --uninstall --clone-dir <dest>`**
   - `uninstalled: pristine app.asar restored`; restored file is
     **byte-identical** to `app.asar.orig` (`cmp` clean), archive listable
     with `asar list`, and the pristine app **launches again** (window up).
6. **Watchdog install path** (added 2026-11-17; watchdog retired 2026-11-19,
   replaced by `pcsvr-rs`): `install.sh` copies
   `tools/pcsvr-watchdog.sh` into the clone and writes the systemd units with
   `ExecStart` sed'ed to the actual clone dir (verified with a non-default
   `--clone-dir`); the uninstall step removes script and units (verified).
   The watchdog itself ran live for a day on the production clone: both
   branches observed firing — unresponsive-restart and
   `leak: pid=… threads=1714 > 1500 -> restart`, app reconnecting ~45 s later.
7. **Feature use over days on the production clone** (same artifacts):
   chat replies (~6 s on the device 35B model), Performance benchmark window
   (runs table, kept for the session; there is no CSV export), embedded Control
   Panel from tray, device reconnect after shim restart.
8. **Launcher + window-frame recovery** (added 2026-11-17 evening): the
   desktop icon runs `<clone>/launch.sh`. Live on GNOME 46 / XWayland: icon →
   pre-flight checks pass → app starts → tray Control Panel and Performance
   confirmed on screen (`xwininfo` IsViewable, compositor screenshot), one
   dock entry with the Tiiny logo, Floating Ball carries
   `_NET_WM_STATE_SKIP_TASKBAR`, no stray browser tab. The recovery path was
   exercised on a real failure: `mutter-x11-frames` had crashed hours earlier
   (journal: "received an X Window System error"), every decorated X11 window
   created after that point — TiinyOS or `xlogo` — stayed frame-waiting; the
   launcher restarts the helper and the windows appear again
   (see TROUBLESHOOTING).

## Known non-defects observed during testing

- Two app instances cannot hold the device session at the same time: the
  second one logs `/connect probe failed` while the first is connected.
  This is the product's single-client design, not a defect of this repo.
- `sharp` native module warning at startup is upstream and non-fatal.
- `Desktop integration detect failed for KiloCode-Tiiny Manifest` warning is
  upstream and non-fatal.

## Verdict

README install path is verified end to end: **clone → install → run (login and
logged-in) → launcher → uninstall → pristine restored and runnable**. No step
required anything outside the documented toolchain.

## Desktop agents from the store — 2026-12-10

Status of the desktop agents (Agent Store › "Computer") on Linux. How they
work: [agent-store.md](agent-store.md). Each one is a pull request, merged in
this order, each built on the one before:

| PR | Agent | What Linux gets |
|---|---|---|
| #37 | opencode, KiloCode | opencode 1.18.35, official Linux build (x64, arm64); KiloCode as the VS Code extension |
| #38 | Hermes Agent | Nous Research's Linux AppImage 1.0.0 (x86_64, 2 GB) |
| #39 | Tiiny Meeting | Tiiny's app code 1.1.3 on the official Electron 43.1.1 for Linux + better-sqlite3 12.12.0 |

| item | value |
|---|---|
| OS | Ubuntu 24.04 base, x86_64 |
| bundle | a **test copy** of TiinyOS 1.1.2 with its own home folder (the real install and its PC service were not used) |
| device | a real Tiiny Pocket |
| automated | `tests/test_patches.py` (patch on a small bundle: approved files, pinned releases, the one extra download URL, identical catalog kept, lifecycle scripts, post-install checks, no write on drift); `node --test` suite; `tools/check_secrets.sh`; shellcheck on the new scripts — all passing on the #39 branch |

### Verified (observed in the test copy)

| Agent | Observed |
|---|---|
| opencode | Get → downloaded, checked, installed; store shows *installed 1.18.35*. Open → `~/.config/opencode/opencode.json` written, opencode running in a terminal |
| KiloCode | Get → `~/.config/kilo/kilo.jsonc` written and `code --open-url vscode:extension/kilocode.kilo-code` called (stand-in `code` command); without an editor the store shows **Go Download** |
| Hermes Agent | Get → 2 GB downloaded with the store page open through several catalog re-reads, checked, installed; store shows *installed 1.0.0*. Open → Tiiny provider written to `config.yaml` and `.env` (key present, not printed), Hermes window and backend running |
| Tiiny Meeting | Get → Tiiny package, Electron and better-sqlite3 downloaded and checked; store shows *installed 1.1.3*. Open → key handoff read and removed by the app, database created with its full schema (the Linux better-sqlite3 loads), connection to TiinyOS's local service |

### Not verified yet

- **A model answer through opencode or Hermes.** The one opencode request
  answered *"TiinyOS model request unavailable"*: no text model was loaded on
  the Pocket at that moment.
- **KiloCode in a real VS Code** (only a stand-in `code` command was used).
- **A Tiiny Meeting recording and its transcript**: microphone, and above all
  the system audio (the other side of a call). Tiiny's code supports system
  audio officially on Windows only; on Linux it goes through Chromium's
  PulseAudio/PipeWire capture, switched on at start. It needs someone at the
  screen.
- **The same flow on the real install after the merge** (only the test copy
  was used).
- **CI on #38 and #39**: CI runs on pull requests into `main` only, so it has
  run on #37 and not on the other two yet.

### Known limits

- **No in-app updates.** Each Linux release is pinned by version, size and
  SHA-256 in `tools/patch_agents_linux.py`; a newer version reaches Linux only
  when this repository pins it. Tiiny Meeting's own update check asks Tiiny for
  a `linux` build, which Tiiny does not publish, so it never offers one.
- **No sandbox.** Tiiny Meeting runs with `--no-sandbox`, as TiinyOS itself
  does on Linux (Ubuntu 24.04 and newer block the Electron sandbox of apps not
  installed system-wide). Hermes' AppImage adds `--no-sandbox` itself.
- **x86_64 only for Hermes and Tiiny Meeting.** opencode has pinned arm64
  builds, not tried on an arm64 machine; Hermes (a Nous arm64 feed exists) and
  Tiiny Meeting are not pinned for arm64.
- **Requirements**: Hermes needs glibc 2.35+ and FUSE (`libfuse2`); Tiiny
  Meeting needs `unzip` and `tar`; KiloCode needs VS Code, Insiders or Cursor.

## Clean-machine test (tools/cleanroom)

The same question asked on a machine that has never seen this repo: does the README
alone carry a stranger from a fresh Ubuntu to a running app? `tools/cleanroom/run.sh`
answers it in a container, so the host running it does not have to be clean — it needs
a container engine (podman or docker) and a Pocket this host can reach.

| item | value |
|---|---|
| OS | `ubuntu:24.04` container with a desktop-like baseline only: python3, wget, sudo, ca-certs, the GTK/NSS/X libraries Electron needs |
| missing on purpose | `git curl 7z unzip nodejs npm cargo wmctrl` — `setup.sh` has to name them, that is the point |
| user | unprivileged `demo`; sudo is NOPASSWD, so the `/etc/hosts` step runs with no terminal |
| flow | README only: `apt install git` → clone → `setup.sh --ip` → Rust from rustup.rs → `setup.sh --ip` → `<clone>/launch.sh` on Xvfb |
| evidence | `cleanroom-out/run.log` and `cleanroom-out/screen.xwd` (a raw window dump: `convert xwd:screen.xwd screen.png`) |

```bash
tools/cleanroom/run.sh --ip <pocket-ip>     # --branch (default: current, must be on GitHub), --engine, --out
```

The verdict is the summary block at the end of the log — one `PASS`/`FAIL` line per
check: `setup.sh` exits 0 · `api.tiiny` resolves to the Pocket · `device.json` answers
200 by name · app processes are running · the PC service lists at least one device
(`device_count`) · the app log contains `desktop-startup`. Exit 0 only when all pass.
Device names and serials are never printed, counts only.

Known non-defect: `launch.sh` exits 1 inside the container. Its last step asks the
window manager to prove a window is visible, and Xvfb has no window manager; the app
itself does run, which is what the process and `desktop-startup` checks measure.

**What it does not cover**: a sudo password typed in a real terminal (sudo is NOPASSWD
in the container), signing in to a Tiiny account, a real desktop with a window manager
(no window is proven on screen), USB on the test machine (`--ip` points at the Pocket
over the host's network).

**Result 2026-12-09** — three runs, one fresh container each. Run 1 stopped in `setup.sh`
step 3: `tools/setup_hosts.sh` asked for a sudo password and there was no terminal to
ask in. Run 2 got as far as the asar repack and died there: `npx @electron/asar` resolved
to 4.x, which needs Node ≥ 22 while Ubuntu 24.04 ships Node 18. Both were fixed
(`sudo -n` path in `setup_hosts.sh`, asar pinned to `@electron/asar@3.4.1` in
`install.sh`) and run 3 installed everything and reached the Pocket's password screen.
Neither bug was visible to any other gate in this repo: both need a machine that has
nothing installed to show up.
