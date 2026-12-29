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

- **A model answer in Hermes Agent's window.** Same route as opencode, which
  works from 0.7.1 (see *Desktop agents get model replies* below); not tried by hand.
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

**Result 2026-12-14** (release 0.6.0, branch `main`, TiinyOS 1.1.2, Pocket over Wi-Fi from
the test host): one run, `6 PASS, 0 FAIL` — setup exit 0, `api.tiiny` resolves to the
Pocket, `device.json` by name 200, 6 app processes, the PC service lists 1 device, the app
log has `desktop-startup`.

## 0.7.0 features on a real Pocket — 2026-12-14

| item | value |
|---|---|
| OS | the development PC (Ubuntu-based, x86_64), GNOME keyring available (`safeStorage` backend `gnome_libsecret`) |
| bundle | a **test copy** of TiinyOS 1.1.2 with its own home folder for the new code; the real install only for the final sign-in check |
| device | a real Tiiny Pocket over USB, device service 0.1.61, on 0.1.62 by the afternoon (when the update was installed was not observed) |
| automated | `node --test` 222/222 (`tests/js/unlock.test.js`, `tests/js/update.test.js` included), `python3 -m unittest` 108 OK (2 skipped), `tools/check_secrets.sh` clean, CI green on #44, #45, #46 |

### Automatic unlock (#46)

The password was typed once in the test copy's window and saved encrypted
(`unlock.bin`, 19 bytes, mode 0600; folder 0700). The Pocket was then restarted by hand,
twice. A watcher read the lock state every 3 s; times are the PC clock.

| Restart | Pocket gone | Back, locked | Password sent (once) | Unlocked | Locked → unlocked |
|---|---|---|---|---|---|
| 1 (before the faster looks) | 14:26:43 | 14:27:01 | 14:28:02 | 14:28:12 | 71 s |
| 2 (looks every 10 s while restarting) | 15:05:34 | 15:05:53 | 15:05:58 | 15:06:07 | 14 s |

After each unlock: the app log had one line, *the Pocket accepted the saved password and is
unlocking*, and no password; the device API answered with the saved key (29 models listed);
`tiiny ls` worked. The real TiinyOS install, opened afterwards, restored its saved sign-in
without asking for the password: unlocking through `/api/v1/account/auth` does not
invalidate the app's session.

**Not verified yet:** a wrong password on the real Pocket (covered by the fake device only),
KWallet as the keyring, TiinyOS 1.0.3 (not supported by this feature).

### Update notice (#44)

A test copy with its installed version set to 0.5.0 asked the real GitHub API: the answer
said 0.6.0 was newer, and the rebuilt tray menu showed **Update available: 0.6.0** and
**Check for updates** ticked. **Not verified yet:** **Update now** running `update.sh` end to end from the dialog.

### Downloads in Device › Models (#40)

Two 35B models (Qwen/Qwen4-35B-A3B and its Uncensored variant) were downloaded from the
store on 2026-12-11 with the Device window open: both showed in a **Downloading** group at
the top of *Installed* with their percentage, and in the disk legend, until they finished.

### Release and upstream check (#41, #43)

`tools/release.sh 0.6.0` opened the release pull request (#42); merging it made
`release.yml` tag `v0.6.0` and publish the GitHub release with the notes from the changelog.
`tools/upstream_check.py` run from the development PC: 1.1.2 is the newest TiinyOS on
Tiiny's server and is in the tested list (exit 0). The scheduled workflow has not run yet
at the time of writing.

### tiiny-export script (#45)

`tools/tiiny_export.sh` was checked without a container engine and without converting a
model: `bash -n` and shellcheck clean; it refuses a missing `--model-type` or `--model-dir`,
a folder without `config.json`, shell characters in `--model-type` and `--quant-groups`, and
a machine with neither podman nor docker; `--dry-run` prints the container command with the
checkpoint mounted `:ro` and the pinned commit, for CPU/podman and for GPU/docker/`--int8`;
with a stand-in `podman` the container is run by the digest of the image just pulled, not by
its tag. **Not verified yet:** a real conversion, and running a package on the Pocket
(SSH arrived with device service 0.1.62, installed on our Pocket the same day; not switched on yet).

## Desktop agents get model replies (0.7.1) — 2026-12-14

Rehearsing the CES demo, opencode opened from the store answered *"TiinyOS model request
unavailable"* with a text model loaded (Qwen4-35B-A3B). Cause, observed step by step: **Open**
starts TiinyOS's agent endpoint on a fresh local port and rewrites `opencode.json`; that
endpoint accepted the request and forwarded it to the PC service at
`127.0.0.1:60000/v1/models` and `/v1/chat/completions`, which answered 404 (`pcsvr-rs` had no
such route). The Pocket serves both paths on its `api` service (401 without a key, 200 with
it), the same service the app's own chat uses.

| Check | Result |
|---|---|
| `cargo test` (pcsvr-rs) | all suites pass; 2 new tests on the two paths |
| New `pcsvr` on a side port, real Pocket (service 0.1.62) | `GET /v1/models` 200; streamed `POST /v1/chat/completions` 200, 25 tokens at about 55 tok/s |
| Test copy (TiinyOS 1.1.2 + this repo), new `pcsvr` on port 60000: opencode **Open**, then `opencode run "what is 17 times 3?"` | *"17 × 3 = 51."* in 11 s |
| Local review (Qwen4-35B-A3B) | no findings |

**Not verified:** a reply in Hermes Agent's window (same route), KiloCode in a real VS Code,
a Tiiny Meeting recording.

**Seen during the test:** the PC service keeps the selected device in `pcsvr-rs.selected`
next to its log. Started from another folder it has no selection, and TiinyOS shows
*Tiiny disconnected* until the device is selected again (`POST /select_device`, as the app does).


## TiinyOS 1.1.7 on a real Pocket — 2026-12-28/29

1.1.7 became the default (#59) after the upstream check built it and the tests passed on
GitHub. Then on the development PC, with the Pocket Lab over USB (device service 0.1.62):

| Check | Result |
|---|---|
| Test copy: `build_clone.sh --version 1.1.7`, `install.sh` from `main`, started with its own home folder holding a **copy** of the user's TiinyOS data | read the old data: signed in, agents and chats there |
| Same test copy, by the user: Settings › Tailscale sign-in and enable; a chat answer; Device window; Daily Mail **Open** | all done; Daily Mail opened in the browser, as expected with the own-window switch off |
| Real install moved from 1.1.2: old app folder moved aside, `build_clone.sh`, `install.sh`, `launch.sh` (the steps in [setup › Moving to a newer TiinyOS](features/setup.md#moving-to-a-newer-tiinyos)) | window visible in 3 s; PC service started on port 60000; Pocket password asked once, then signed in with agents and chats shown; no error lines in the app log |

**Seen during the test:** with an image model at work and Whisper receiving requests at the
same time, the Floating Ball showed the transcription icon: it shows the first busy model.
Who kept sending requests to Whisper was not found.

**Not verified:** going back to 1.1.2 after 1.1.7 has used the data (the old app folder and
a copy of the data were kept for that).
