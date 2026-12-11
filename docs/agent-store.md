# Agent store on Linux

The official TiinyOS desktop app ships an **Agent store**: a catalog of apps
that pair with a Tiiny Pocket. Since TiinyOS 1.1 the catalog comes from
`GET http://agent-services.api.tiiny/api/services/apps/metadata` (Bearer auth;
the older `p8800.api.tiiny/api/v1/apps` answers 404), and every entry declares
the platforms it can install on. Two kinds of apps:

- **web apps** run on the Pocket and open in a window: the client OS does not
  matter (below, and [the user guide](guide/agent-apps.md));
- **desktop agents** ("Computer" in the store) install on the PC. Tiiny
  publishes them for macOS and Windows only. This port adds **Linux** for the
  ones with an official Linux build, inside the store itself: see
  [Desktop agents on Linux](#desktop-agents-on-linux).

The tables below are the measurement of 2026-11-17 (store API `0.1.30-debug`,
13 entries); the desktop-agent status is updated to 2026-12-10.

## The catalog, by install type

### Web apps — run on the device, OS-independent (8)

These install *on the Pocket* and open in a browser/webview. The client
operating system doesn't matter: they work from the Linux port exactly as
from macOS/Windows.

| App | License |
|---|---|
| n8n | n8n Enterprise License |
| Open WebUI | BSD-3-Clause |
| Odysseus | AGPL-3.0 |
| OpenHands | MIT |
| Tiiny Music | Proprietary |
| SillyTavern | AGPL-3.0 |
| AutoGPT | MIT |
| Dify | Apache-2.0 |

### Desktop agents (catalog of 2026-12-10)

| App | Store platforms | License | On Linux |
|---|---|---|---|
| KiloCode | `extension` (VS Code) | Apache-2.0 | **from the store** (this port) |
| opencode | `darwin-arm64`, `windows-x86-64` | MIT | **from the store** (this port, official Linux build) |
| Hermes Agent | `darwin-arm64`, `windows-x86-64` | MIT | **from the store** (this port, official Linux AppImage 1.0.0) |
| Tiiny Meeting | `darwin-arm64`, `windows-*` | Proprietary | **from the store** (this port: Tiiny's own app code on the official Linux Electron) |
| Goose, Pi, OpenClaw, omp, Cline, … | listed, not released yet | various | when Tiiny releases them |

## Desktop agents on Linux

**What stopped them.** TiinyOS 1.1 installs a desktop agent with one set of
scripts per agent and per OS (`dist/main/native-agents/<agent>/<os>/`:
preflight, detect, install, configure, open, uninstall), each pinned by
SHA-256 in the app. The function that picks the folder knows Windows and
macOS only, the catalog has no Linux download, and on Linux the store page
hides an agent without a Linux platform. Observed in the 1.1.0 and 1.1.2 code,
2026-12-10.

**What the port adds** (`tools/patch_agents_linux.py`, run by `install.sh`):

- a `linux` folder for each supported agent: a copy of Tiiny's macOS folder of
  the installed TiinyOS (its POSIX scripts already run on Linux), with our
  scripts for the macOS-only steps on top (`src/native-agents/`): unpack the
  Linux release, open a terminal (gnome-terminal, ptyxis, konsole,
  xfce4-terminal, kitty, alacritty, wezterm, foot, xterm), find VS Code on
  Linux (also snap and flatpak). Tiiny's files are not in this repository;
  they come from your TiinyOS;
- the SHA-256 of every new file in the app's approved list;
- the download: the official upstream release, pinned by version, size and
  SHA-256 (opencode 1.18.35, the version the store offers on macOS and
  Windows: `opencode-linux-x64.tar.gz` / `-arm64`, from GitHub). TiinyOS
  checks size and SHA-256 itself before installing;
- Hermes Agent: Nous Research publishes no Linux build of the version the store
  offers on macOS/Windows (0.22.0); its stable Linux release is the AppImage
  1.0.0 (x86_64, 1,964,399,735 bytes), listed in the official update feed
  `hermes-assets.nousresearch.com/releases/linux/stable/stable-linux.yml`. Its
  SHA-512 and size matched the feed; the SHA-256 TiinyOS checks was computed
  from that file. TiinyOS downloads from Tiiny's servers and three GitHub
  projects only: the patch allows this one exact URL as well, nothing else
  from that server;
- Tiiny Meeting: Tiiny publishes no Linux build, but the app is an Electron
  app whose code is the same in the macOS and Windows packages; only its one
  native module (`better-sqlite3`) is built per system. TiinyOS downloads
  Tiiny's own 1.1.3 package (the macOS one, opened with `unzip`) from Tiiny's
  server, pinned by size and SHA-256; the Linux install then adds the official
  **Electron 43.1.1 for Linux** (the version Tiiny builds it with) and the
  official Linux build of **better-sqlite3 12.12.0** for that Electron, both
  from GitHub, pinned by size and SHA-256 and checked before use. The key
  reaches the app as on macOS, as a one-time handoff file
  (`~/.config/tiiny-ai/companion-bootstrap/tiiny-meeting.json`, which the
  app reads and removes);
- the desktop session variables (DISPLAY, WAYLAND_DISPLAY, D-Bus) for the
  scripts, so Open can start a terminal or the editor;
- the post-install check knows the Linux install place (same layout as macOS);
- the store page shows, on Linux, the agents the app can install;
- long downloads finish: the store page re-reads the catalog every 60 s (for
  the likes counts), and TiinyOS treated every re-read as a new catalog, even
  an identical one, and dropped any desktop-agent download still running. A
  2 GB download never finished. An identical catalog now keeps the one the
  app already has. (Present in Tiiny's code on every system; only Linux runs
  this patch.)

**Using it.** Agent Store → opencode → **Get**: download, check, install
(about 60 MB). **Open** sets the Tiiny connection
(`~/.config/opencode/opencode.json`, model `hardware-box/default` = the text
model loaded on the Pocket) and opens opencode in a terminal. KiloCode →
**Get** writes the Tiiny connection (`~/.config/kilo/kilo.jsonc`) and opens VS
Code on the extension page; without VS Code (or Insiders, or Cursor) the store
shows **Go Download**, as on macOS.

Hermes Agent → **Get**: about 2 GB, a few minutes; it needs x86_64, glibc 2.35
or newer and FUSE (`libfuse2`, the store says so when it is missing). It is
kept as one file, `~/.tiinyai/desktop-agents/hermesagent/install/Hermes.AppImage`.
**Open** writes the Tiiny provider into the Hermes folder (`~/.hermes`:
`config.yaml`, `.env` with the key, Tiiny's own Hermes configurator, the same
one as on macOS) and starts Hermes as a desktop app. A Hermes already
installed in `~/.hermes` by other means shares that folder and gets the
same Tiiny provider; a running Hermes started from this AppImage is stopped
before the configuration changes, any other Hermes process is left alone.

Tiiny Meeting → **Get**: 127 MB from Tiiny, then about 126 MB (Electron and
better-sqlite3) from GitHub, about 370 MB installed in
`~/.tiinyai/desktop-agents/tiiny-meeting/install/`; it needs x86_64, `unzip`
and `tar`. **Open** hands the key over and starts it. It runs with
`--no-sandbox`, like TiinyOS itself on Linux (Ubuntu 24.04 and newer block the
Electron sandbox of apps not installed system-wide). Its data is in
`~/.config/@notes-taker/desktop/` (the folder name Tiiny's app uses). To
record the other side of a call it asks for the system audio; on Linux that
is Chromium's PulseAudio/PipeWire capture, switched on at start; whether it
records is **not verified yet**.

**Verified 2026-12-10** on a test copy of TiinyOS 1.1.2 with its own home
folder, with a real Pocket:

- opencode: Get → downloaded, checked and installed, the store shows it
  *installed 1.18.35*; Open → configuration written and opencode running in
  a terminal. A request through opencode answered *"TiinyOS model request
  unavailable"*: the Pocket had no text model in memory at that moment, so the
  answer of a model through opencode is **not verified yet**;
- KiloCode: with a stand-in `code` command, Get wrote the configuration and
  called `code --open-url vscode:extension/kilocode.kilo-code`; with a real
  VS Code it is **not verified yet**; without an editor the store shows
  **Go Download**;
- Hermes Agent: Get → 2 GB downloaded with the store page open throughout
  (several catalog re-reads), checked and installed, the store shows it
  *installed 1.0.0* with Open; Open → Tiiny provider written and Hermes
  running (window and backend). An answer of a model through Hermes is **not
  verified yet**;
- Tiiny Meeting: Get → package downloaded and checked, Electron and
  better-sqlite3 downloaded and checked, the store shows it *installed
  1.1.3* with Open; Open → the app read the key handoff, created its database
  (the Linux better-sqlite3 works) and connected to TiinyOS's local service.
  A recording (microphone, system audio) and its transcript are **not
  verified yet**: they need someone at the screen;
- `tests/test_patches.py` covers the patch on a small bundle (files approved,
  pinned release, the one extra download URL, identical catalog kept, Hermes
  and Tiiny Meeting scripts and post-install checks, store page, nothing
  written on drift).

**Not covered.** Updating an agent when Tiiny moves to a newer version: the
Linux release stays pinned until this repository pins the new one. Hermes on
arm64 Linux (Nous has a feed for it; not pinned here). Tiiny Meeting on arm64
Linux. Tiiny Meeting's own update check: it asks Tiiny for a newer version
for `linux`, which Tiiny does not publish.

## Notes on the data

- Observed via the device API, read-only; the `platforms[]` entries include
  `blob_url` + `sha256sum` per platform (that's what the table above reflects).
- The store catalog changes over time — re-run the probe to refresh:
  `curl -H "Authorization: Bearer <authKey>" http://p8800.api.tiiny/api/v1/apps`
  (the authKey is in `~/.local/tiiny/config.json`, see
  [network.md](network.md)).
- Some entries carry `status: 0` instead of `2` (Open WebUI, Odysseus,
  OpenHands, OpenClaw, AutoGPT). Interpretation, **not verified**: `2` =
  installable now, `0` = listed but not yet released. Treat as unconfirmed.

## Web apps on Linux: the names

**Problem.** The web apps above open at `http://<id>.agent.tiiny.local`. On
Linux that name does not resolve (mDNS gives no answer), so the browser shows
"Server Not Found".

**The device already serves them.** On a real Pocket (device OS 0.1.58, seen
2026-12-09) the device answers by name on port 80: a request with
`Host: odysseus.agent.tiiny.local` returns 502 when the app is installed but
stopped, and 404 for an unknown id. So the whole fix is to point
`<id>.agent.tiiny.local` at the device address.

**Fix on this port.** Open **Device › Connection › Check connection** after
signing in: it lists the installed agent apps (from
`GET http://agent-services.api.tiiny/api/services`, Bearer auth) as extra rows
and writes their names to `~/.config/tiinyos-linux/agent-hosts`. Then run
`tools/setup_hosts.sh`: it adds those names to the same `/etc/hosts` block as a
third line (one password prompt). An installed-but-stopped app shows "Not
running", not a fault.

**Observed 2026-12-09.** Name resolution and the device's per-name answers
(502 stopped / 404 unknown) were checked on a real Pocket; an app opening end to
end was verified in its own window (below); in a browser tab it was not tried.

## Opening an app as a desktop window

The tray has **Agent apps**, one row per app installed on the Pocket:

```
Agent apps ▸ ● Odysseus            (running)
             ○ OpenHands — stopped
             ○ DeepSeek Harness — stopped
             ─────────
             Refresh list
```

The list comes from the device (`GET http://agent-services.api.tiiny/api/services`,
Bearer key — the same key the app signed in with), it refreshes itself every
60 seconds and on **Refresh list**. No key or no installed app shows one
disabled row, "No agent apps (sign in, then Refresh list)".

Clicking a running app opens it in **its own window**: the app's name in the
title, no browser chrome, its own browser session (`persist:m3-agent-<id>`), so
a login done there is kept per app and is not shared with the TiinyOS app. One
window per app: clicking the app again focuses the window that is already open.
Inside the window, links to the same app stay in it; a link to anywhere else
(http/https) opens in your default browser, anything else is blocked.

**When the app does not answer** the window shows a short local page instead of
a raw error:

- *"<Name> is installed on the Pocket but not running."* with **Start <Name>**
  and **Retry** — the device answered 502/503/504 or did not answer at all.
  **Start** asks the Pocket to start the app (`src/m3_webapps.js`: POST
  `/api/services/<id>/start/stream`, then it waits until the device reports it
  running and its page answers — up to 90 s), shows *"Starting <Name> on the
  Pocket…"* meanwhile, then opens the app. If the Pocket refuses, the page says
  why, with Start and Retry again.
- *"The name <id>.agent.tiiny.local is not set on this PC: open Device ›
  Connection and Apply."* — the name is missing from `/etc/hosts` (see above).

**Retry** loads the app URL again.

**Status.** Verified live on 2026-12-09 with a real Pocket (device OS 0.1.58):
DeepSeek Harness, stopped, opened on the "not running" page; **Start** had it
running in about 6 s and its own interface loaded in the window. The window,
the list, the pages and the start flow are covered by `tests/js/agents.test.js`,
the start/stop protocol by `tests/js/webapps.test.js` (no device needed).
