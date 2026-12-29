# Changelog

All notable changes to this project. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/): the minor number grows with new
features, the patch number with fixes. The current version is in `VERSION`.

Every pull request that changes code adds a line under **Unreleased** (CI checks it).

## [Unreleased]

### Changed
- **Docs say 1.1.7 is the default** and explain how to move an existing install to a newer
  TiinyOS (`update.sh` keeps the one you have): setup › *Moving to a newer TiinyOS*; the
  1.1.7 checks on a real Pocket are in TEST_REPORT.

## [0.8.0] — 2026-12-29

TiinyOS 1.1.7 becomes the default and new TiinyOS releases are now tried automatically on GitHub. The Floating Ball shows which model is working and on what, including downloads and updates; web agents can open in their own window; updating a model from Device › Models works again.

### Added
- **A new TiinyOS release is tried by itself.** The daily `upstream-check` workflow now also
  builds a new release on GitHub, applies the patches and runs the tests; if they pass it opens a
  pull request that makes the release the default (`tools/bump_tiinyos.py`), otherwise it writes
  what failed in the issue. Issues and pull requests are assigned to the owner, so GitHub notifies
  them: the 1.1.5 and 1.1.7 issues had stayed unseen for days.
- **The activity indicator says which model is working, and on what.** While the Pocket has a
  request in flight, the Floating Ball shows an amber badge with an icon of the kind of work:
  text, image, video, speech, transcription, music or vault (one for each store type on the
  device), and the tooltip names the model, e.g. *Generating image · Z-Image-Turbo · NPU 100%*.
  The busy model comes from the Pocket's own NPU status (requests in flight per model), not from
  a guess. The icon stays readable: a ring pulses around it instead of the badge fading. Tested
  (`tests/js/activity.test.js`) and seen on a real Pocket (2026-12-24: Z-Image-Turbo generating,
  picture icon on the ball). Downloads, updates and restores of model files show an arrow
  icon, and a model at work during an update stays visible: *Updating MiniMax · step 2 of 4 +
  Transcribing · Whisper-large-v3-turbo* (before, an update hid it behind a plain dot).
- **Web agents from the store in their own window (opt-in).** TiinyOS opens a web agent's
  **Open** (Daily Mail and the others) in a browser tab, on every system. New switch
  **tray › Agent apps › Open web agents in their own window**: when on, the store opens them in
  the same app window as the tray's Agent apps, with its own session. Off by default; if the
  window cannot open, the browser opens as before. Tested (`tests/js/agents.test.js`,
  `tests/test_patches.py`; the hooked line exists in TiinyOS 1.1.0 and 1.1.2).

### Fixed
- **Patches apply to TiinyOS 1.1.7.** 1.1.7 also lets catalog-listed GitHub releases through its
  download rule, and the agents patch stopped with "bundle drifted" on it. The patch now knows
  both forms of that rule (exactly one must be there). Every patch applied to 1.1.7 on the
  development PC; tests cover both forms and the missing/doubled cases.
- **Updating a model from Device › Models works again.** Every update stopped at once with "model not installed (status downloaded)": device service 0.1.62 calls an installed model `downloaded` or `running`, and the update only accepted the older names. The test Pocket now uses the same names, so the update tests cover this case.

### Changed
- **TiinyOS 1.1.7 is the default** (was 1.1.2). Found by the daily upstream check; the patches applied to it and the tests passed on GitHub. Tried on a real Pocket Lab
  (2026-12-29): device found, login, agents, chats, Device window and the new Settings ›
  Tailscale page. **`./update.sh` keeps the TiinyOS you have.** To move an existing install,
  close TiinyOS, then from the repository folder:
  `mv ~/.local/tiinyos-clone ~/.local/tiinyos-clone.old && ./build_clone.sh && ./install.sh --clone-dir ~/.local/tiinyos-clone && ~/.local/tiinyos-clone/launch.sh`.
  Your account, agents and chats live in `~/.config` and stay; going back is moving the old
  folder back.

## [0.7.1] — 2026-12-14

Desktop agents from the Agent Store (opencode, Hermes Agent, KiloCode) now get replies from the Pocket's model on Linux: the Linux PC service forwards their model requests to the Pocket. Verified on a real Pocket: opencode opened from the store answered in 11 s.

### Fixed
- **Desktop agents got no reply from the Pocket's model** (opencode, Hermes Agent, KiloCode: *"TiinyOS
  model request unavailable"*). TiinyOS gives each agent a local model endpoint that forwards to the
  PC service's `/v1/models` and `/v1/chat/completions`; the Linux PC service (`pcsvr-rs`) answered
  both with 404. It now forwards those two paths to the Pocket's `api` service, the same one the
  app's own chat uses, with the key and `X-Device-Id` the app sends; replies stream through.
  Tested (`pcsvr-rs/src/proxy.rs`) and on a real Pocket (2026-12-14: model list and a streamed
  reply, HTTP 200; opencode opened from the store answered in 11 s).

## [0.7.0] — 2026-12-14

Automatic unlock of the Pocket after a restart (opt-in, password encrypted by the system keyring), an update notice in the tray, a guide to converting your own models with Tiiny's tiiny-export, and a new README with one page per feature, each saying what was verified and how to demo it. TiinyOS 1.1.2 stays the default; device service 0.1.62. Automatic unlock verified on a real Pocket (2026-12-14: unlocked 14 s after a restart).

### Added
- **Guide to converting your own models with tiiny-export** (experimental): `docs/tiiny-export.md`
  and `tools/tiiny_export.sh`, which runs Tiiny's toolkit in a throw-away podman/docker container
  at a pinned commit, the checkpoint mounted read-only. The page says what does not work yet: a
  converted model runs on the Pocket over SSH, outside TiinyOS, which does not see it in memory.
- **Daily check for new TiinyOS releases** (`upstream-check` workflow, `tools/upstream_check.py`,
  tested): it walks the version numbers on Tiiny's server with HEAD requests, as
  `build_clone.sh --version latest` does, and when a release is newer than the `TESTED` list in
  `build_clone.sh` it opens one issue with the steps to test it (never two for the same version).
- **"Update available" in the tray:** 30 s after start and then daily, TiinyOS asks GitHub for the
  latest release of this repository (public API, no account data). When it is newer than the
  installed version, the tray shows *Update available: X.Y.Z*; it opens a dialog with the release
  summary and **Update now** (runs `update.sh --no-restart`, then offers a restart), **Release
  notes**, **Later**. *Check for updates* in the tray switches it off (saved in
  `~/.config/tiinyos-linux/update.json`; `TIINYOS_LINUX_NO_UPDATE_CHECK=1` too). `install.sh`
  writes the installed version and the repository folder in `<clone>/tiinyos-linux.json`
  (removed by `--uninstall`). `src/m3_update.js`, tested.
- **Unlock the Pocket automatically after it restarts** (opt-in, off by default): tray checkbox
  *Unlock Pocket automatically*. The first time, a small window asks for the Pocket password and
  checks it if the Pocket is locked right then. While TiinyOS runs it reads the lock state
  (`auth.api.tiiny/v1/data/state`, no auth) at start and every 30 s (every 10 s for 2 min when
  the Pocket stops answering, as it does while restarting; then backing off to 5 min) and, only when the Pocket asks to be unlocked, sends the saved
  password once per lock. A wrong password is never retried: the tray shows *Pocket unlock
  failed: check the password*. *Forget Pocket password* deletes it. The password is kept only
  encrypted by Electron `safeStorage` in `~/.config/tiinyos-linux/unlock.bin` (0600); without a
  system keyring (`basic_text` backend) it is not saved. `setup.sh` asks once whether to switch it
  on and records only the answer. The fake device (`tests/fake_pocket.py`) gains the data lock
  and the two auth endpoints. `src/m3_unlock.js`, tested against the fake and on a real Pocket
  (2026-12-14, two restarts: unlocked by itself 14 s after it came back locked; TiinyOS and the
  `tiiny` CLI stayed signed in).

### Changed
- **README rewritten** as a front page: what it is and how to install it first, each feature with its
  screenshot, and a *What is verified* table that says what was tested and what was not. Log
  paths corrected (`~/.cache/tiinyos/`).

## [0.6.0] — 2026-12-14

Desktop agents from the Agent Store on Linux (opencode, KiloCode, Hermes Agent, Tiiny Meeting), downloads in progress in view in Device › Models, and releases in one command. TiinyOS 1.1.2 stays the default and the newest on Tiiny's server; device service 0.1.61. Verified on a clean Ubuntu 24.04 following only the README (`tools/cleanroom/run.sh`, 2026-12-14: 6 PASS, 0 FAIL).

### Added
- **Releases in one command:** `tools/release.sh X.Y.Z [--summary …] [--dry-run]` checks the state,
  runs the local gates, moves Unreleased into the new CHANGELOG section, writes `VERSION` and opens
  the release pull request. Merging it publishes: the new `release` workflow tags `vX.Y.Z` and posts
  the CHANGELOG section as the GitHub release (`tools/release_notes.py`, tested). How-to in
  CONTRIBUTING §8.
- **Tiiny Meeting from the Agent Store on Linux**: Tiiny publishes it for macOS and Windows only. Get
  downloads Tiiny's own 1.1.3 package (pinned) and the Linux install puts its app code (the same on
  macOS and Windows) on the official Electron 43.1.1 for Linux with the official Linux build of
  better-sqlite3 12.12.0, both pinned by size and SHA-256. Open hands the key over as on macOS
  (one-time file in `~/.config/tiiny-ai/companion-bootstrap/`) and starts it. Verified on a test copy
  of TiinyOS 1.1.2 with a real Pocket: installed from the store, opened, key read, database created,
  connected to TiinyOS's local service; a recording (microphone, system audio) not verified yet.
- **Hermes Agent from the Agent Store on Linux**: Get installs Nous Research's official Linux AppImage
  1.0.0 (no Linux build of the store's 0.22.0 exists), pinned by size and SHA-256, downloaded from its
  one exact URL; Open writes the Tiiny provider with Tiiny's own Hermes configurator and starts Hermes.
  Fixed on the way: the store page's 60-second catalog re-read dropped any desktop-agent download
  still running (an identical catalog now keeps the current one), so a 2 GB download never finished.
  Verified on a test copy of TiinyOS 1.1.2 with a real Pocket: installed from the store, Hermes running
  with the Tiiny configuration (a model answer not verified).
- **Desktop agents from the Agent Store on Linux**: opencode and KiloCode install with Get and open
  with Open, as on macOS/Windows (`tools/patch_agents_linux.py`, run by `install.sh`). A Linux install
  path per agent: Tiiny's macOS scripts of the installed TiinyOS plus ours for unpacking, the terminal
  and VS Code on Linux (`src/native-agents/`), approved by SHA-256 in the app; the official Linux
  release pinned by version, size and SHA-256 (opencode 1.18.35); desktop session variables for Open;
  the post-install check and the store page know Linux. Verified on a test copy of TiinyOS 1.1.2 with a
  real Pocket: opencode installed from the store and opened in a terminal with the Tiiny configuration
  (a model answer not verified: no text model loaded); KiloCode up to the editor handoff with a
  stand-in `code`. Tests on a small bundle in `tests/test_patches.py`.
- **Device › Models redesigned** (design proposals from Fable, halogen-flashnext and qwen4-35b-a3b,
  merged into one): an NPU memory and disk bar always in view, with the model under the cursor previewed;
  three sub-tabs (On the Pocket, Store, Import) with counts; installed models In memory first, with a
  **Memory** column (what each needs once loaded: the Pocket counts it in percent, shown in GB) and
  *fits* / *needs room*; sortable columns in both tables (remembered); filter, show and type choices.
  **Load** and **Unload** on the row (the TiinyOS app was the only way to load before): Load asks the
  Pocket first (`m3:device:fit`, its `unload_candidate`) and, when something must leave memory, a dialog
  names it with the memory each frees; progress and failures stay on the row. Update, Benchmark and
  Delete move to a ··· menu. Verified on a real Pocket: a model loaded in 8 s and unloaded again, the
  make-room dialog with the Pocket's own answer.
- Test: the Device › Connection `/etc/hosts` channels refuse anything that is not a plain IPv4 address
  before the script runs, and Remove reaches the real `tools/setup_hosts.sh` (on a temporary file, no sudo).
- **User guide with screenshots** (`docs/guide/`): one page per screen (Device › Status, Models,
  Usage, Power, Connection; agent app windows; Control Panel; tray, activity indicator and Floating
  Ball): what it shows, what each control does, why it helps, its limits. Screenshots from a real
  Pocket, device name and serial masked. Drafted with a local model (halogen-flashnext), each page
  checked against the code and the screen. README links it; the outdated Performance window
  screenshot is replaced.
- **Model management in Device › Models:** Tiiny's model store (search, type filter, free space,
  download with live progress and cancel), Delete for installed models (asks first; refused for a model
  in memory), and Import from Hugging Face (the Pocket checks the link and gives its reason or the base
  model to download first; import jobs with pause/resume/cancel). `src/m3_store.js`,
  `src/m3perf/store.js`, protocol as the official app uses it. Verified from the window on a real
  Pocket: download, cancel and delete of a 263 MB model; the Hugging Face check in its three outcomes.
  A full import was not run (tens of GB).
- **Start button for agent apps:** a stopped app's window offers *Start <Name>*; the Pocket starts it
  (`src/m3_webapps.js`, the start/stop client written 17/11 from the official app's protocol, with its
  tests) and the window opens it when it answers. Verified live: DeepSeek Harness stopped → running in
  about 6 s → its interface in the window.
- **Device › Connection › Device names in /etc/hosts:** the managed block's state (address, device
  and agent-app names present, hand-made lines) with Preview change, Apply, Change IP… and Remove
  block; one password prompt in the desktop's dialog. `tools/setup_hosts.sh --status` prints the same
  as JSON (`src/m3_hosts.js`, docs/network.md: "What changes in /etc/hosts"). Checked live against a
  copy of `/etc/hosts`.
- **Agent-store web apps as desktop windows:** tray › Agent apps lists the apps installed on the
  Pocket with their status and opens each in its own window (own session, links to other sites go to
  the browser; a stopped app or a missing name gets a page saying what to do) (`src/m3_agents.js`).
  Checked live with the 3 apps on a real Pocket; a running app opening end to end: not verified yet.
- Project artwork: README header and app icon (`docs/assets/hero.png`, `docs/assets/logo-*.png`,
  `src/icons/tiinyos-linux.png`, used by the menu entries and the agent windows). Drawn on a Tiiny
  Pocket (Z-Image-Turbo); the Tiiny wordmark and Pocket render are Tiiny's, as the README says.

- Agent-store web apps open on Linux: the Connection check lists the agent apps installed on the Pocket and writes their names to `~/.config/tiinyos-linux/agent-hosts`, and `tools/setup_hosts.sh` adds them to the `/etc/hosts` block (a third line); an installed-but-stopped app shows "Not running", not a fault (`src/m3_netcheck.js`, `src/m3perf/conn.js`, `tools/setup_hosts.sh`). Names and device behaviour observed on a real Pocket 2026-12-09; opening an app end to end in the browser: not verified yet.
- `build_clone.sh --version latest` takes the newest TiinyOS on Tiiny's server, and any `X.Y.Z` is
  accepted (untested ones get a note; install.sh still stops on drift). The Electron version is read
  from the bundle's `TiinyOS.exe`, so a new release needs no script edit (checked: 1.1.2 → 45.2.2,
  1.0.3 → 37.4.0).

### Changed
- `LICENSE`: the copyright holder is "the tiinyos-linux contributors".
- **Device window, visual pass:** model icons (served by the Pocket, checked and passed as data: URLs)
  next to every model in Status › In memory, Installed and the Model store; store rows down to one
  36 px line with an About column; downloads and imports show a progress bar with the percentage;
  rows highlight under the pointer.
- `fetch_control_panel.sh` installs the version of the community Control Panel tested with this repo
  (2c4751a), not whatever is newest upstream; `--latest` opts in. The panel is credited to its author
  (0xStian, MIT) in the README, FEATURES and its window title.

### Fixed
- **Device › Models, downloads in view:** a model the Pocket is still downloading was missing from
  the "On the Pocket" list (the device's plain list leaves it out). It now shows in its own
  *Downloading* group at the top, with bar, percentage and Cancel, and the bar above the sub-tabs
  names every download with its percentage, in view from any tab. Progress under 10% shows one
  decimal (a 40 GB download moves about 0.1% a minute at first, and read "0%").
- A test install (`install.sh --clone-dir` outside `~/.local/tiinyos-clone`) no longer takes over the
  shared menu/desktop entries, and uninstalling one no longer removes the real install's `/etc/hosts`
  block, shared copies or settings (`--purge`). `--desktop` forces the old behaviour; `setup.sh`
  passes it. Checked on an isolated home: four cases (install/uninstall, with/without `--desktop`).
- On a machine with only the TiinyOS app signed in (no `tiiny` CLI logged in), every device
  endpoint the extras use answered 401: Device window, activity indicator and device care saw
  nothing. The key the app hands to the PC service after sign-in is now kept in memory for them
  (`tools/patch_v11.py`, `src/m3_device.js`: CLI key first, then the app's; never on disk or in a
  log). Checked on TiinyOS 1.1.2 in a HOME without CLI config: Device window live.

## [0.5.0] — 2026-12-09

Support for **TiinyOS 1.1.x** (1.1.2 by default; 1.1.0 is the rewritten desktop app Tiiny released on
2026-11-27) and for device OS 0.1.58, and a **one-command install** checked on a clean Ubuntu 24.04.
TiinyOS 1.0.3 still installs (`build_clone.sh --version 1.0.3`).

### Added
- `docs/FEATURES.md` (what each feature is for, candidate features) and `docs/DEMO.md` (booth script).
- `setup.sh`: one command from a fresh clone (`git clone … && ./setup.sh`) — checks the tools,
  builds the clone, writes the device names, fetches the Control Panel, installs. Options
  `--version`, `--dest`, `--ip` (Wi-Fi), `--no-control-panel`.
- `tools/setup_hosts.sh`: the 14 device names in a marked block of `/etc/hosts`, with the Pocket
  found on the USB link (`--ip` over Wi-Fi); idempotent, `--dry-run`, `--remove`, and it never
  edits a line outside its block.
- TiinyOS 1.1.1 and 1.1.2: `build_clone.sh --version 1.1.1|1.1.2`, and 1.1.2 is now the default.
  Both use Electron 45.2.2 and match every anchor of `tools/patch_v11.py`; 1.1.2 was built,
  installed and run against a Pocket. Its new network check logs
  `network-risk-observer-unavailable` once on Linux and the app goes on.
- Device window: "Open in Control Panel" next to what this window does not do — new models
  (store, download, import) in Models, firmware and backups in Power, Wi-Fi in Connection. One new
  IPC channel, `m3:device:openControlPanel`, runs the same `m3_cp.open()` as the tray item.
- `build_clone.sh --version 1.1.0|1.0.3` (default 1.1.0): downloads the matching official
  bundle and the Electron it was built with (45.2.2 for 1.1.0, 37.4.0 for 1.0.3).
- `src/m3_logfiles.js`: the log and state store that 1.1.0 needs at startup. Tiiny ships it
  only as a Windows/macOS native module; without it 1.1.0 stops with "Desktop startup
  failed". Same interface, checked against the app's own rules (`tests/js/logfiles.test.js`).
- `src/m3_tray.js`: adds Device and Control Panel to the 1.1.0 tray menu, above Quit.
- `tools/patch_v11.py`: all main-process patches for 1.1.0 in one file (tray items, activity
  indicator, taskbar fix, log store); it stops and names the anchor if a future release moves it.
- Linux PC service (`pcsvr-rs`), what 1.1.0 asks of it: `GET /version`, `GET /devices_list`,
  the capabilities `device-proxy-v1` and `service-paths-v1`, the device proxy
  (`/services/<name>/…` and `/device-proxy/v1/services/<name>/…` forwarded to the Pocket,
  WebSocket included), answers to browser preflight requests, and
  `POST /account/update_auth_key` (the key is checked, never stored or logged).
- The selected device is remembered across restarts of the PC service
  (`pcsvr-rs.selected` next to its log), so the app stays connected.
- `tools/cleanroom/`: the clean-machine test. `tools/cleanroom/run.sh --ip <pocket>` starts a
  fresh Ubuntu 24.04 container with nothing pre-installed, follows only the README against a
  Pocket, and prints a `PASS`/`FAIL` summary (`docs/TEST_REPORT.md`).

### Changed
- Device window: one *In memory* table instead of two. Status › Right now now has the context
  column and the Unload / Stop and Benchmark actions (a failed action says why above the table);
  Models keeps *Installed on device* and the updates. Every tab's top sections are `h2`.
- Device window: the Connection check moved out of the Status scroll into its own tab,
  *Connection* (`src/m3perf/conn.js`); arrow keys still move between the five tabs.
- `install.sh` recognises the bundle layout (`dist/` for 1.1.0, `out/` for 1.0.3) and applies
  the matching patches; the desktop icon comes from the bundle in use.
- The PC service reports a USB device as local (`local: true`): 1.1.0 refuses a device whose
  local and USB flags disagree ("Unable to reach Tiiny PC Service").
- Device proxy limits: at most 64 proxied requests at once (503 beyond), so they can never
  take every connection from the app; path segments are checked after percent-decoding
  (`..%2f`, `%252e%252e`, `%5c`, `%00` are refused); websockets are closed after one hour of
  silence instead of ten minutes.

### Fixed
- `install.sh` failed on every Ubuntu 24.04 with its own Node (18): `npx @electron/asar` took the
  latest release, which needs Node 22.12 ("SyntaxError: Unexpected token 'with'"). It is now
  pinned to `@electron/asar@3.4.1` (Node 10.12+); a 1.1.2 clone packed with it passes the header
  check and starts with the extras.
- `setup.sh` on a clean Ubuntu 24.04: with sudo but no terminal, the `/etc/hosts` step reported
  "no sudo/pkexec" and stopped the whole install. `setup_hosts.sh` now tries `sudo -n`, then sudo
  on a terminal, then pkexec on a desktop, and writes with `tee` (owner and mode kept); `setup.sh`
  goes on without the names and its summary says what is left.
- README told people to run `uninstall.sh`, which does not exist: the command is
  `./install.sh --uninstall` (plus `tools/setup_hosts.sh --remove` for `/etc/hosts`).
- Control Panel window did not start when the app was launched without `TIINY_CP_PY` (autostart, desktop icon): the Python interpreter is now looked up as an absolute path (`TIINY_CP_PY`, common locations, then `PATH`).
- TiinyOS 1.1.0 never starts the Linux PC service (1.0.3 did), so after a reboot the app could
  not see the device. `launch.sh` now starts it when nothing answers on port 60000
  (`tools/pcsvr_start.sh`), with the device address from the `/etc/hosts` line
  (`TIINY_DEVICE_IP`) instead of the sample address in `pcsvr-api.yaml`. If something else
  holds the port (the old Python shim, another program) it says so instead of reporting the
  service as running.
- `pcsvr-rs/README.md` named the device-address variable `PCSVR_DEVICE_IP`; it is `TIINY_DEVICE_IP`.
- Device › Status on device OS 0.1.58, which dropped `GET /api/v1/sys/status`: CPU, RAM, NPU
  and disk now come from the endpoints that replaced it.
- Power-on-after-a-cut setting on device OS 0.1.58: the address without the trailing slash
  (the old one now redirects).
- Floating Ball badge on 1.1.0: found by its new element and drawn without an injected style
  (the page's security policy blocks it).
- Device › Status › Benchmark runs: the "TTFT ms" column showed the tokens per second; it now
  shows the time to the first token (`ttft_ms`, "—" for decision and embedding runs).
- Device window header: it always said "Tiiny Pocket" (it read fields nobody sent). The engine now
  reads the device's name from `device.json` (port 39218, no auth key sent) once and after each
  outage, and `m3:device:state` carries it as `device.name`.
- Device › Power › Outages said "last 30 days" but listed only this session's outages (memory, 20 at
  most, empty after a restart). Outage records and their restore steps now stay 30 days in
  `care-log.jsonl` (other entries still 7) and the table is read from there.
- Device › Usage, Models and Power said "device-care engine not available in this build" for any
  failure. They now give the real reason: engine missing, the device's HTTP status with the
  endpoint (`HTTP 500 on /api/v1/statistics/week_usage`), or no answer from the device.
- Device › Status KPI row: a failed read left the old numbers in place (the error branch only ran
  for an error shape nothing produced) and, where it ran, showed a bare "✕". Each failed read now
  shows "✕ no data" on its own cells (the glyph hidden from screen readers) and empties its meters.
- Device › Connection: the "Add this line to /etc/hosts" box showed (empty) before any check;
  its `display:flex` overrode the `hidden` attribute.
- `docs/TEST_REPORT.md` claimed a CSV export of benchmark runs; there is none (runs are a table
  kept for the session).

### Removed
- Device window controls that could never appear or did nothing: Skip and "Load anyway" in
  Power › Restore in progress (the engine has no per-model skip), the Pause / Cancel verbs and the
  download / benchmark rows in Status › Tasks (the engine only makes restore and update tasks), and
  the "0 downloads" part of the Right now line.

## [0.4.0] — 2026-11-20

Device care: the Performance window becomes the **Device** window, with an engine that keeps the
Pocket's models in memory across power cuts and updates them safely. First version of the tool
framework: every tool also runs standalone, and other people can add tools.

### Added
- **Device window** (tray › Device, or the "Tiiny Device" desktop entry): four tabs.
  - *Status*: live CPU/RAM/NPU/disk, what is in memory and answering right now, running tasks,
    the activity log (7 days, kept on this PC), benchmark runs, and the **Connection check** —
    for each of the 14 device names the app uses, where it resolves and whether it answers, with
    the exact `/etc/hosts` line to add for the names that are missing (no key is sent).
  - *Models*: in memory and installed on the device, release dates, **Update** and **Update all**
    with a confirmation that lists the steps (unload, delete, download, reload).
  - *Usage*: tokens per day and per model for any week, stacked chart with a table twin, totals
    per app ("API clients" = requests without the app's `X-App-Id`, such as agents).
  - *Power*: the device's power-on-after-a-cut setting, which models to reload after an outage
    (nothing / the ones marked Keep loaded / everything that was in memory), restore progress
    and the outages seen from this PC.
  - A strip on every tab: device reach, the request in flight and the running task.
- **Device care engine** (`src/m3_care.js`, `m3_care_store.js`, `m3_models.js`): polls every 5 s;
  an outage (no answer for more than 15 s, then an answer) is recorded with what was in memory
  before and what came back by itself, then the missing models are reloaded one at a time per
  policy — a model that no longer fits is reported, nothing is ever unloaded to make room.
  Updates are journaled before each step and resume after a power cut or an app restart. State
  lives in `~/.config/tiinyos-linux/` (atomic writes). While a restore or update runs, the tray
  tooltip and the Floating Ball dot show it.
- **Standalone tools**: `standalone/launch.sh <tool>` (and `--list`) runs a tool without the
  TiinyOS app, from the same source, reusing the clone's Electron; one instance per tool. The
  engine takes `~/.config/tiinyos-linux/engine.lock`, so when the app and the standalone window
  both run, only one of them restores and updates.
- **Tool framework**: a manifest per tool (`src/<id>.tool.json`, schema in `docs/framework/`)
  checked by `tests/test_manifests.py` against the schema, `install.sh`, the tray patch, the
  standalone registry and the IPC handlers; `CONTRIBUTING.md`, `docs/framework/MANIFEST.md`,
  `docs/framework/RISKS.md`; the example tool `examples/hello/` (not installed).
- **Tests without a device**: a fake Tiiny Pocket (`tests/fake_pocket.py`, scenarios for slow
  loads, a full NPU, power cuts and updates; `TIINY_BASE` points the client at it), a control
  driver for power cuts mid-test, node suites for engine, UI helpers and window, and an
  end-to-end run (`tests/e2e/run_e2e.sh`): fresh clone → `install.sh` → the shipped bundle in a
  real Electron against the fake → `--uninstall` restores the pristine bundle byte for byte.
- `VERSION` file and this changelog; `install.sh` and `update.sh` print the version
  (`update.sh` shows `old → new`). Releases are tagged `vX.Y.Z` on GitHub.

### Changed
- Tray item "Performance" is now "Device"; the benchmark stays (Status and Models).
- `install.sh --uninstall` keeps your settings in `~/.config/tiinyos-linux`; the new `--purge`
  also removes them.
- `install.sh` ships the engine, lock and connection-check modules and checks all of them, the
  benchmark included, in the repacked bundle.

### Fixed
- The preload bridge passed `invoke` on any IPC channel; it now allows only `m3:*`, both ways.
- README and `build_clone.sh` asked for two device names in `/etc/hosts`; the app uses 14
  (`docs/network.md`). The README also described a `:8080` rewrite that does not exist.

## [0.3.0] — 2026-11-19

### Added
- **Linux PC service in Rust** (`pcsvr-rs/`): the local service the app needs to see the
  device, which Tiiny ships only for Windows. One ~640 KB binary, std only, a cap on every
  resource, leak test in CI; device identity read from the device itself (#10).
- Fresh README screenshots (#13).

### Changed
- `install.sh` builds and installs the PC service (needs `cargo`) and retires the old
  `pcsvr-watchdog` timer (#10).
- On Linux only the Floating Ball itself takes clicks: its window is shaped to the ball,
  so the transparent area around it no longer blocks the windows below; the activity dot
  sits on the ball (#12).

### Fixed
- The PC service never logs request bodies: the app posts the device auth key on every
  reconnect, and it ended up in the log (#14).
- Docs: the thread leak was in our own Python shim, not in Tiiny's code (#9); device.json
  fields checked on a real device (#11); README rewritten for readers (#8); remaining Italian
  copy translated (#7).

## [0.2.0] — 2026-11-18

### Added
- `update.sh`: one-command update of an installed clone (#3).
- Performance window: disk card, NPU temperature/power, model store grouped by category (#2).
- Activity indicator: device busy state in the tray tooltip and on the Floating Ball (#5).

### Fixed
- Performance window in one language (English), light theme via the OS setting, one card
  row, token-based pill colours (#2, #4).

## [0.1.0] — 2026-11-17

### Added
- Feature pack for the official TiinyOS app on Linux: Performance window (live device
  metrics, capability-aware benchmark) and Control Panel window, both in the tray menu;
  reversible `install.sh` (pristine `app.asar.orig`, `--uninstall`).
- `build_clone.sh` to fetch the official bundle and Electron.
- Desktop launcher with pre-flight checks; documentation (AGENTS, troubleshooting, test report).
- CI quality gate: shell/Python/JS syntax, patch-tool fixture tests, secrets scan.

### Fixed
- Floating Ball dead on Linux (click-through, blur-hide), kept out of the taskbar; dock icon;
  the Control Panel no longer opens the browser (#1).

[Unreleased]: https://github.com/3p4dm4/tiinyos-linux/compare/v0.8.0...HEAD
[0.8.0]: https://github.com/3p4dm4/tiinyos-linux/compare/v0.7.1...v0.8.0
[0.7.1]: https://github.com/3p4dm4/tiinyos-linux/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/3p4dm4/tiinyos-linux/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/3p4dm4/tiinyos-linux/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/3p4dm4/tiinyos-linux/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/3p4dm4/tiinyos-linux/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/3p4dm4/tiinyos-linux/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/3p4dm4/tiinyos-linux/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/3p4dm4/tiinyos-linux/releases/tag/v0.1.0
