# Features

This project runs the official TiinyOS desktop app on Linux, plus a few extras
the official app does not ship. Nothing proprietary is redistributed: the repo
holds patches and small files; the official bundle is downloaded at install
time. Everything here is MIT (see `LICENSE`).

> **One page per feature** — what it is for, how to use it, what was verified and how to
> demo it — is now in [`docs/features/`](features/), linked from the
> [README](../README.md#features). This page is the older overview, kept for the ideas and
> candidate features at the end.

This page says what each feature is for and what is verified. For a booth
script, see [DEMO.md](DEMO.md).

## What you get today

### 1. One-command setup with automatic device names

- **Problem:** on Linux the app needs system changes before it works: the
  device hostnames in `/etc/hosts`, the bundle built, the PC service built. By
  hand that is many steps and needs editing a system file.
- **What it does:** `./setup.sh` checks the tools, downloads the bundle and the
  Electron it was built with, writes the 14 device names into a marked block of
  `/etc/hosts`, fetches the community Control Panel and applies the feature
  pack. `tools/setup_hosts.sh` finds the Pocket on the USB link, or takes
  `--ip` over Wi-Fi. Afterwards the block is managed from the app: **Device ›
  Connection › Device names in /etc/hosts** shows its state and has Preview,
  Apply, Change IP and Remove (one password prompt, in the desktop's dialog).
- **Value:** a new Linux machine goes from nothing to a running app without
  editing system files by hand. Demo moment: one command, then the app opens
  and signs in.
- **Status:** verified 2026-12-09 on a **clean Ubuntu 24.04** (a fresh container
  on a second machine, with only what a desktop install has: no git, curl, 7z,
  Node or Rust), following the README and nothing else, with the Pocket over
  Wi-Fi: `setup.sh` named the missing packages, then ran to the end, and the
  app opened on the Pocket's password screen. Also verified over USB on the
  author's machine. Idempotent (safe to re-run); uninstall puts `/etc/hosts`
  back as it was.
  `setup_hosts.sh` writes only inside its marked block and never touches a line
  outside it; `--remove` takes the block back out (README, docs/network.md).
  The in-app section checked live 2026-12-09 against a copy of `/etc/hosts`:
  status, Preview and Apply (block with the 14 names and 3 agent apps written,
  hand-made lines untouched).
- **Where:** `setup.sh`, `tools/setup_hosts.sh`, `src/m3_hosts.js`, Device ›
  Connection, docs/network.md.

### 2. The official TiinyOS app on Linux

- **Problem:** Tiiny ships the desktop app only for macOS and Windows. There is
  no Linux build.
- **What it does:** downloads the official bundle and runs it on Linux by
  patching it locally. Default version 1.1.7; 1.1.2, 1.1.1, 1.1.0 and 1.0.3 also
  install (`build_clone.sh --version`).
- **Value:** Linux users get the real app, not a look-alike. Demo moment: the
  official app, on a Linux desktop, chatting with a model on the Pocket.
- **Status:** 1.1.7 installed over 1.1.2 with the data kept and run against a
  Pocket over USB on 2026-12-29 (signed in, agents and chats shown). 1.1.2 built,
  installed and run against a Pocket over USB on 2026-12-09 (signed in, device models and chat history shown). 1.0.3 full
  chain verified 2026-11-17 (docs/TEST_REPORT.md). 1.1.0 checked 2026-11-27/28.
- **Where:** `build_clone.sh`, `install.sh`; versions in README › Tested.

### 3. Linux PC service (`pcsvr-rs`)

- **Problem:** the app needs a small local service to see the device. Tiiny
  ships that service only for Windows.
- **What it does:** a small Rust binary (~640 KB, standard library only) with a
  cap on every resource. It replaced an earlier Python shim that leaked threads
  (docs/pcsvr-thread-leak.md).
- **Value:** the missing Windows-only piece, in one small binary. Demo moment:
  nothing to show on screen — it is why the app sees the device at all.
- **Status:** built by `install.sh`. Leak test in the test suite: 500
  sequential websockets and 500 HTTP connections with no thread/fd leak
  (`pcsvr-rs/tests/leak.rs`).
- **Where:** `pcsvr-rs/`, `tools/build_pcsvr.sh`, docs/pcsvr-thread-leak.md.

### 4. Device care after a power cut

- **Problem:** after a power cut the Pocket comes back with nothing in memory.
  You would have to load each model again by hand.
- **What it does:** the engine reloads the models you chose, one at a time. It
  never unloads a model to make room; a model that no longer fits is reported.
  Model updates are written down before each step and resume where they
  stopped.
- **Value:** the device recovers on its own after a cut. Demo moment: pull the
  Pocket's power, plug it back, watch the models come back by themselves.
- **Status:** covered by automated tests against a fake device
  (`tests/fake_pocket.py`, power-cut and update scenarios); not yet timed on a
  real Pocket — rehearse it before showing it. It needs the Pocket's
  "switch on after a power cut" setting (Device › Power).
- **Where:** `src/m3_care.js`, `src/m3_care_store.js`, `src/m3_models.js`;
  Device › Power.

### 5. Device window

- **Problem:** the official app does not show device health, per-app token
  usage, or a safe way to update models in one place.
- **What it does:** a window with five tabs — Status (live CPU/RAM/NPU/disk,
  models in memory, benchmark), Models (NPU memory and disk bar; every installed
  model sortable, with the memory it needs; **Load**/**Unload** on the row, naming
  what the Pocket would unload before it does; safe **updates**,
  **delete**; Tiiny's **model store** with search, download, live progress and
  cancel; **import from Hugging Face**, where the Pocket checks the link first
  and says why not or which base model to download),
  Usage (tokens per day and per app), Power (power-on-after-cut and which
  models to reload), Connection (checks the device names). It also runs on its
  own as *Tiiny Device*, without the app.
- **Value:** one place for the device, app or no app. Demo moment: live
  numbers, then a one-model benchmark in tokens/s.
- **Status:** window verified on screen (docs/TEST_REPORT.md); engine and
  actions covered by automated tests against a fake device. Standalone launch
  verified (CHANGELOG 0.4.0). Store, download, cancel and delete verified from
  the window on a real Pocket on 2026-12-09 (a 263 MB model downloaded, then
  cancelled, then deleted; every delete and cancel asks first; a model in memory
  has no Delete). The Hugging Face check is verified live (supported / base model
  missing / not supported); a full import was not run, because it downloads
  tens of gigabytes.
- **Where:** `src/m3perf/` (`store.js` for the store and import),
  `src/m3_performance.js`, `src/m3_store.js`, tray › Device, or
  *Tiiny Device* from the applications menu.

### 6. Activity indicator

- **Problem:** the official app does not show when the Pocket is busy — on any
  operating system.
- **What it does:** asks the device every 5 seconds and shows one state on the
  Floating Ball and in the tray tooltip: Downloading, Loading, Working (NPU at
  25% or more), Idle, or Unreachable.
- **Value:** you can see at a glance whether the device is working. This part
  is not Linux-specific and could live in Tiiny's own app. Demo moment: the
  dot turns orange while a model generates; the tooltip reads "Working · NPU
  nn%".
- **Status:** states observed on a live device; running on 1.1.2 on 2026-12-09.
  The classifier (`classify()`) is pure and unit-tested.
- **Where:** `src/m3_activity.js` (`classify()`), tray tooltip and Floating
  Ball.

### 7. Floating Ball that does not block clicks

- **Problem:** the Floating Ball lives in a large transparent window. On Linux
  the whole rectangle used to swallow clicks meant for the windows underneath.
- **What it does:** on Linux the window is shaped to the ball, so only the ball
  itself takes clicks; the transparent area around it lets clicks through.
- **Value:** the ball is usable on Linux without hiding what is under it. Demo
  moment: click right next to the ball — the window below reacts.
- **Status:** verified on 1.0.3 (click area shaped to the ball; docs/TEST_REPORT.md,
  docs/TROUBLESHOOTING.md). TiinyOS 1.1.x shapes the ball window itself, so the
  patch is applied only to 1.0.3.
- **Where:** `src/m3_ballshape.js`, `tools/patch_ball_*.py`.

### 8. Control Panel in its own window

- **Not ours:** the [Tiiny Control Panel](https://github.com/0xStian/tiiny-control-panel)
  is a separate community project by 0xStian (MIT). This repo only downloads the
  version tested with it (`fetch_control_panel.sh`, pinned; `--latest` for their
  newest) and opens it; its features and fixes belong to its repository.
- **Problem:** that panel (chat, models, studio, device settings) normally opens in
  a web browser.
- **What it does:** opens it in a native window from the tray, signed in, with no
  browser tab; the window title says whose it is.
- **Value:** a rich community tool one click away. Demo moment: tray › Control
  Panel opens a window, no browser — credit 0xStian when showing it.
- **Status:** embedded Control Panel from the tray verified (docs/TEST_REPORT.md
  step 7). The panel itself is third-party; this repo only opens it.
- **Where:** `src/m3_cp.js`, `fetch_control_panel.sh`, tray › Control Panel.

### 9. Tool framework

- **Problem:** adding a window to the app used to mean editing the patch by
  hand.
- **What it does:** each tool is described by a manifest (`src/<id>.tool.json`).
  The framework installs it, adds the tray item and lets it run on its own
  (`standalone/launch.sh <id>`).
- **Value:** others can add a window without touching vendor code. Demo moment:
  not a screen demo; it is how the Device window and any future window ship.
- **Status:** framework shipped in 0.4.0; the Device tool uses it; the
  `examples/hello/` example is checked by CI but not installed.
- **Where:** `docs/framework/MANIFEST.md`, `examples/hello/`,
  `src/device.tool.json`.

### 10. Agent-store web apps on Linux

- **Problem:** the agent store's web apps (n8n, Open WebUI, OpenHands, Odysseus,
  …) open at `<id>.agent.tiiny.local`, a name Linux cannot resolve on its own —
  the browser shows "Server Not Found".
- **What it does:** the Connection check lists the agent apps installed on the
  Pocket and writes their names to `~/.config/tiinyos-linux/agent-hosts`;
  `tools/setup_hosts.sh` adds them to the same `/etc/hosts` block as a third
  line. The device already serves each app by name on port 80, so the name is
  the whole fix; an installed-but-stopped app is reported as "Not running", not
  a fault. On top of that, **tray › Agent apps** lists the installed apps with
  their live status (from the device's services endpoint, refreshed every 60 s)
  and opens the one you click in its own window — app name in the title, no
  browser chrome, its own session per app, same-origin links stay in the window
  and any other http(s) link goes to the default browser. An app that does not
  answer gets a plain page saying why: not running, with a **Start** button that
  has the Pocket start it and then opens it; or name not set on this PC.
- **Value:** the agent store's web apps open from the Linux port as from
  macOS/Windows — as a browser tab or as a proper desktop window. Demo moment:
  tray › Agent apps › a running app, a window with no browser around it.
- **Status:** names and device behaviour observed on a real Pocket 2026-12-09
  (per-name answers on port 80: 502 stopped, 404 unknown); opening an app end to
  end verified 2026-12-09 in its own window: DeepSeek Harness, stopped →
  **Start** → running in about 6 s → its interface in the window (then stopped
  again). Also live: the list of 3 installed apps, the tray submenu, the "name
  not set" page. In a browser tab: not tried. Rules covered by
  `tests/js/agents.test.js` and `tests/js/webapps.test.js`.
- **Where:** `src/m3_netcheck.js` (`agentNames`), `src/m3perf/conn.js`,
  `src/m3_agents.js`, `src/m3_webapps.js`, `tools/setup_hosts.sh`, tray › Agent apps,
  docs/agent-store.md.

### 11. Desktop agents from the store on Linux

- **Problem:** the store's desktop agents (opencode, KiloCode, Hermes Agent,
  Tiiny Meeting, …) install only on macOS and Windows: TiinyOS 1.1 has no Linux
  install scripts, the catalog no Linux download, and on Linux the store page
  hides them.
- **What it does:** `install.sh` adds a Linux install path for each agent with
  an official Linux build, in the store itself: Tiiny's macOS scripts of the
  installed TiinyOS (POSIX, unchanged) plus ours for the macOS-only steps, all
  approved by SHA-256 in the app; the official Linux release, pinned by
  version, size and SHA-256; terminal and VS Code found on Linux; the store
  page shows them. Same Get and Open as on the other systems, connected to the
  Pocket.
- **Value:** parity with macOS/Windows for the coding agents. Demo moment:
  Agent Store › opencode › Get, then Open: opencode in a terminal, on the
  Pocket's model.
- **Status:** opencode and KiloCode, verified 2026-12-10 on a test copy of
  TiinyOS 1.1.2 with a real Pocket: opencode installed from the store and
  opened in a terminal with the Tiiny configuration; a model answer through
  it not verified yet (no text model was loaded). KiloCode up to the editor
  handoff, with a stand-in `code` command. Hermes Agent (Nous Research's
  Linux AppImage 1.0.0, 2 GB): installed from the store and started with the
  Tiiny configuration, same test copy; a model answer not verified yet.
  Tiiny Meeting (Tiiny's app code 1.1.3 on the official Electron 43.1.1 for
  Linux, with the Linux better-sqlite3): installed from the store, opened,
  key handed over, database created, connected to TiinyOS's local service;
  a recording and its transcript not verified yet. Verified / not verified /
  known limits in one place: [TEST_REPORT.md](TEST_REPORT.md#desktop-agents-from-the-store--2026-12-10);
  demo steps: [DEMO.md](DEMO.md#desktop-agents-demo).
- **Where:** `tools/patch_agents_linux.py`, `src/native-agents/`,
  docs/agent-store.md.

## Ideas for the official app

These features are not Linux-specific. They would be suggestions to Tiiny, not
claims about this repo:

- **Activity indicator** — show when the Pocket is busy (downloading, loading,
  generating, idle). Useful on any OS.
- **Device care after a power cut** — reload the chosen models on their own,
  never unload to make room.
- **Safe model updates** — one model at a time, journaled so they resume after a
  cut.
- **Usage per app** — tokens per day and per app.
- **Connection check** — test the device names and say which are missing.

## Candidate features — not built yet

| Feature | Problem today | Value | Effort | Evidence / status |
|---|---|---|---|---|
| Music Studio (open PR #6) | No music feature today. PR #6 is an idea → lyrics/prompt by a chat model → a track by a music model, and it manages which models are loaded. | A creative showcase on the device. | M (finish + test) | Open since 2026-11-18, not merged. |
| Follow new TiinyOS releases automatically | `build_clone.sh --version latest` now takes the newest release and reads its Electron version; what is left is noticing a new release and re-running. Patches fail loudly when the bundle drifts. | Fewer breakages between Tiiny releases. | S | Partly done 2026-12-09 (`--version latest`). |
| Wayland native | Runs on X11/XWayland only. | Native Wayland session. | L | Value medium. |
| ARM64 | x86-64 only today. | Runs on ARM Linux machines. | L | Not started. |
| Images in chat | The app uploads media to Tiiny's cloud and references the URL; it works only where that cloud upload works. Observed 2026-11-15 on 1.0.3: "no image parts after conversion". | Image input in chat on Linux. | M | Status on 1.1.x: not verified. |
| In-app update of TiinyOS on Linux | The app offers Tiiny's Windows installer, which cannot run on Linux. | Update without the command line. | S-M | Today: `build_clone.sh --version`. |
