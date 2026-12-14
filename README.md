<div align="center">

<img src="docs/assets/hero.png" alt="Tiiny on Linux: the white Tiiny Pocket with the project's penguin mascot — community port, unofficial" width="640"/>

<sub>The "Tiiny" logo and the Tiiny Pocket image are Tiiny's, from their official app. The penguin,
"on Linux" and the app icon were made for this project. Independent community port, not affiliated
with Tiiny — <a href="#credits">credits</a>.</sub>

[![CI](https://img.shields.io/github/actions/workflow/status/3p4dm4/tiinyos-linux/ci.yml?branch=main&label=CI)](https://github.com/3p4dm4/tiinyos-linux/actions)
![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-Linux%20x86_64-lightgrey.svg)

</div>

<div align="center">
  <img src="docs/assets/app-agent-store.png" alt="The official TiinyOS app running on Linux — agent store" width="700"/>
</div>

# TiinyOS — Linux

Use your Tiiny Pocket from Linux — the official TiinyOS app, patched to run on Linux, plus extras the official app doesn't ship.

> **Not affiliated with Tiiny.** The official desktop app is macOS/Windows-only; this is an independent, community port.

## Quick start

```bash
sudo apt install git     # a fresh Ubuntu has no git; setup.sh names anything else missing
git clone https://github.com/3p4dm4/tiinyos-linux && cd tiinyos-linux && ./setup.sh
```

`./setup.sh` checks the tools it needs, downloads the official bundle and the
Electron it was built with (one time, ~1 GB), points the 14 device names at your
Pocket in `/etc/hosts` (one password prompt), fetches the community Control
Panel and applies the feature pack. Then launch it:

```bash
~/.local/tiinyos-clone/launch.sh     # or the "TiinyOS" desktop icon
```

Options: `--ip <address>` when the Pocket is on Wi-Fi (the address the Tiiny app
or your router shows — over USB it is found by itself), `--version X.Y.Z` for
another release (default 1.1.2, the newest tested; `--version latest` takes the
newest on Tiiny's server, and the install stops and says so if it changed
something the patches need), `--dest DIR` for another clone location,
`--no-control-panel` to skip the community panel. `./setup.sh --help` lists them; re-running setup.sh is
safe.

### Manual steps

If you prefer the steps one by one, or the automatic `/etc/hosts` write is not an
option on your machine:

```bash
./build_clone.sh                     # official bundle + Electron (TiinyOS 1.1.2; --version for an older one)
# then the /etc/hosts lines from docs/network.md, with your device IP —
# login fails without them. Device › Connection › Check connection tells you
# if any name is missing.
./fetch_control_panel.sh             # optional: the community Control Panel by 0xStian (tested version)
./install.sh --clone-dir <DEST>
```

A clone outside `~/.local/tiinyos-clone` counts as a test copy: installing or
uninstalling it leaves the menu and desktop entries, the `/etc/hosts` block and
your settings to the real install. Add `--desktop` when such a clone *is* your
real install (`setup.sh` always does).

## Demo

Running a demo at a booth or event? [`docs/DEMO.md`](docs/DEMO.md) is a
step-by-step script for someone who has never seen the project.
Every screen is explained, with screenshots, in [`docs/guide/`](docs/guide/README.md).
Converting a model the Pocket's Import does not take, with Tiiny's own toolkit:
[`docs/tiiny-export.md`](docs/tiiny-export.md) (experimental, outside TiinyOS).

## Tested

**On a clean machine** (2026-12-09): a fresh Ubuntu 24.04 with only what a desktop
install has (no git, curl, 7z, Node or Rust), following this README and nothing
else, reached the Pocket's sign-in screen. Anyone can repeat it with
`tools/cleanroom/run.sh --ip <pocket>` — see [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md).

The full chain (build → install → launch → uninstall → pristine restored
and runnable) was verified end to end on SlimbookOS 24.0 with a Tiiny Pocket
(2026-11-17) — see [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md) for the
step-by-step evidence.

**TiinyOS 1.1.0** (released by Tiiny on 2026-11-27, a rewrite of the app)
runs on Linux from this branch: it starts, connects to the Pocket over USB,
logs in and stays connected across restarts of the PC service (checked
2026-11-27/28 on SlimbookOS 24.0, device OS 0.1.58). The 1.1.0 build of the
extras (tray items, Floating Ball badge) is installed and running and is
waiting for the visual check that 1.0.3 had; the end-to-end test above was
run on 1.0.3.

**TiinyOS 1.1.2** (2026-12-04) and 1.1.1 (2026-11-28) use the same Electron
(45.2.2) and the same code at every place the feature pack patches. On
2026-12-09 a 1.1.2 clone was built, the pack installed, and the app started
against a Tiiny Pocket over USB: signed in, chat history and the device's
models shown, extras running (activity indicator, device care). 1.1.2 logs one
harmless warning on Linux, `network-risk-observer-unavailable`: its new
network check needs a helper Tiiny ships only for Windows and macOS, and the
app starts without it.

What this port covers: login, chat, model manager, and the extras in the
table below. Pages of the official app not exercised by this port may still
have rough edges on Linux — open an issue with the log from
`~/.local/tiinyos-clone/logs/`.

## What you get

What each feature is for, and what is verified, is in
[`docs/FEATURES.md`](docs/FEATURES.md).

| Feature | What it does |
|---|---|
| **Device window** | Tray › Device, or *Tiiny Device* on its own: live status, models in memory and on the device with safe **updates**, token **usage** per day/model/app, **power** settings, and a connection check for the `/etc/hosts` names |
| **Device care** | After a power cut the Pocket comes back with nothing in memory: the engine reloads the models you chose, one at a time, never unloading anything to make room; updates resume where they stopped |
| **Control Panel** *(community, not ours)* | [Tiiny Control Panel](https://github.com/0xStian/tiiny-control-panel) by 0xStian (MIT) — models, network, power, chat — opened in its own window from the tray, no browser. This repo only downloads the tested version and opens it; [credits](#credits) |
| **Floating Ball** | A draggable overlay with device status (RAM / NPU / models in memory); on Linux only the ball itself takes clicks, the transparent area around it lets them through |
| **Activity indicator** | Shows whether the Pocket is working — downloading, loading a model, generating, idle — on the Floating Ball and in the tray tooltip; [details below](#activity-indicator) |
| **Agent store** | Browse, install, and update AI agents straight from the Linux app |
| **Linux PC service** | `pcsvr`, the local service the app needs to see the device, which Tiiny ships only for Windows: ours is a small Rust binary (`pcsvr-rs/`) with a cap on every resource, built by `install.sh` — it replaced a Python shim that leaked threads, see [docs/pcsvr-thread-leak.md](docs/pcsvr-thread-leak.md). For 1.1.0 it also forwards the app's device requests to the Pocket, as Tiiny's Windows service does |
| **TiinyOS 1.1.0 on Linux** | 1.1.0 needs a log store that Tiiny builds only for Windows and macOS; `src/m3_logfiles.js` stands in for it, so the app starts |

<table>
  <tr>
    <td align="center"><img src="docs/assets/guide/device-models-store.png" alt="Device window, Models tab: Tiiny's model store with icons, sizes and Download buttons" width="420"/><br/><sub>Device window › Models (model store)</sub></td>
    <td align="center"><img src="docs/assets/control-panel.png" alt="Control Panel window, models page" width="420"/><br/><sub>Control Panel window (community project by 0xStian)</sub></td>
  </tr>
</table>

## Managing models and the device

**Step-by-step guide with screenshots, one page per screen:
[docs/guide/](docs/guide/README.md)** (Status, Models, Usage, Power, Connection,
agent apps, Control Panel, tray).

Open **tray › Device** (or *Tiiny Device* from the applications menu, which
works without the TiinyOS app running). A strip on top of every tab shows
whether the Pocket answers, the request in flight and the task running.

| Tab | What you can do |
|---|---|
| **Status** | CPU, RAM, NPU and disk of the Pocket, live; the models in memory (context, what each is doing right now, **Unload**, **Benchmark**); running tasks; a 7-day activity log kept on this PC; benchmark runs |
| **Models** | A bar with NPU memory and disk always in view; every installed model, In memory first, sortable and filterable, with the memory it needs and whether it fits. **Load** and **Unload** on the row: when something must leave memory, the Pocket's choice is named in a dialog before anything happens. Release dates: when Tiiny publishes a newer version of a model, **Update** (or **Update all**) asks first and lists the steps: unload, delete, download, load again. Updates run one at a time and are written down before each step, so a power cut or an app restart resumes them where they stopped |
| **Usage** | Tokens per day and per model for any week, as a chart and a table, and totals per app ("API clients" are requests from agents and tools rather than the app) |
| **Power** | Whether the Pocket switches on by itself after a power cut, and which models to put back in memory afterwards: none, the ones marked *Keep loaded*, or everything that was in memory. It also shows the outages seen from this PC in the last 30 days and the progress of a reload |
| **Connection** | **Check connection** tests the 14 device names the app uses and gives the `/etc/hosts` line for any missing one |

**After a power cut** the Pocket comes back with nothing in memory. The care
engine notices the outage (no answer for more than 15 s, then an answer),
records what was loaded before, and reloads the missing models one at a time
following your Power choice. It never unloads a model to make room: a model
that no longer fits is reported instead. Settings and the journal live in
`~/.config/tiinyos-linux/`. When the app and the standalone Device window run
together, only one of them does this (`engine.lock`).

New models: Device › Models has Tiiny's model store (search, download with
live progress, cancel), Delete for installed models (it asks first; a model in
memory must be unloaded first), and Import from Hugging Face: paste a link, the
Pocket checks it and says whether it can import it, why not, or which base
model to download first. The official app, the `tiiny` command-line tool and
the Control Panel still work too; the activity indicator shows their progress.

## Activity indicator

The official app does not show when the Pocket is busy. The indicator asks the
device every 5 seconds (read-only: NPU status, model store, models in memory)
and shows one state:

| state | when | Floating Ball | tray tooltip |
|---|---|---|---|
| Downloading | a model is being downloaded | orange dot, pulsing | `TiinyOS — Downloading <model> · 42%` |
| Loading | a model is being loaded into memory | orange dot, pulsing | `TiinyOS — Loading <model> · 70%` |
| Working | NPU utilization at 25% or more (generation, inference) | orange dot, pulsing | `TiinyOS — Working · NPU 63%` |
| Idle | device reachable, nothing of the above | green dot, only while the cursor is on the ball | `TiinyOS — Idle · 2 model(s) in memory` |
| Unreachable | the device does not answer | same as Idle (green dot on hover) — only the text tells them apart | `TiinyOS — Device unreachable` |

The dot sits on the top-right of the ball; hovering the ball shows the same
text as its tooltip:

<img src="docs/assets/floating-ball-activity.png" alt="Floating Ball: green dot and the tooltip 'Idle · 3 model(s) in memory'"/>
 Code: `src/m3_activity.js` (the `classify()` function is
pure and decides the state), wired by `tools/patch_activity.py` (1.0.3) or
`tools/patch_v11.py` (1.1.0).

## Unlocking the Pocket after a restart

The Pocket locks its data every time it restarts: until someone types its
password, the models and every device page answer nothing (HTTP 502). The
official app then shows its password screen. If you would rather not type it
after each restart, tick **Unlock Pocket automatically** in the tray (off by
default; `setup.sh` asks once, and only records your answer).

- The first time, a small window asks for the Pocket password. If the Pocket is
  locked right then, the password is checked by unlocking it; otherwise it is
  saved and used at the next lock.
- While TiinyOS runs it reads the Pocket's lock state (no password, no key)
  at start and every 30 seconds; while the Pocket restarts, every 10 seconds.
  Only when the Pocket asks to be unlocked does it send the saved password, once
  per lock. Tested on a real Pocket (2026-12-14): restarted, it was unlocked
  14 seconds after it came back locked. The wait is at most about 30 seconds,
  when the restart falls between two looks.
- A wrong password is never retried (repeated attempts could lock you out): the
  tray shows **Pocket unlock failed: check the password**, which opens the window
  to type it again. **Forget Pocket password** deletes it and switches this off.
- The password is encrypted with your system keyring (Electron `safeStorage`)
  and kept in `~/.config/tiinyos-linux/unlock.bin` (mode 0600). Without a keyring
  (GNOME Keyring, KWallet) it is not saved at all, and the window says why. It
  never goes to logs, the command line or the environment.

TiinyOS 1.1 only. Code: `src/m3_unlock.js`, the window `src/unlock.html`.

## How it works

Everything is added by patching the Electron bundle locally (asar header
rewritten, anchor-based patches). `install.sh` keeps a pristine copy and
rolls back with one command:

```bash
./install.sh --uninstall
```

## Updating

The installed version is in `VERSION` (see [CHANGELOG.md](CHANGELOG.md); releases are tagged `vX.Y.Z`).

When new work lands in this repo, update the installed clone with one
command:

```bash
cd <path-to>/tiinyos-linux      # this repo
./update.sh                 # git pull + re-apply install.sh + restart if running
./update.sh --dry-run       # show what would change (fetch only)
./update.sh --no-restart    # update files, keep the app as-is
```

It refuses to run on a dirty checkout or on a clone that was never
installed, and it does nothing when you are already up to date.

You do not have to remember it: when a new release is out, the tray shows
**Update available: X.Y.Z**, and its **Update now** runs the same
`update.sh` and offers a restart. TiinyOS checks GitHub 30 seconds after
start and then once a day; untick **Check for updates** in the tray to turn
it off.
`install.sh` always regenerates `app.asar` from the pristine
`app.asar.orig`, so re-applying is idempotent. If you prefer doing it by
hand: `git pull && ./install.sh`.

## Network

The official client reaches the Pocket only through 14 fixed names
(`api.tiiny`, `p8800.api.tiiny`, `openai.api.tiiny`, … and `backup.managed.tiiny`). On Linux
they come from `/etc/hosts`, and `tools/setup_hosts.sh` writes them for you: it finds the
Pocket on the USB link, or takes `--ip <address>` over Wi-Fi (`--dry-run` shows the diff,
`--remove` takes it back, [docs/network.md](docs/network.md) has the manual lines). In the
Device window, **Status › Connection › Check connection** shows for each name where it resolves and
whether it answers, and gives the exact line to add for the names that are missing.

## Uninstall

```bash
./install.sh --uninstall        # pristine app.asar back, desktop entries and PC service removed
tools/setup_hosts.sh --remove   # drop the device names from /etc/hosts
```

`--purge` also removes our settings in `~/.config/tiinyos-linux` (the saved,
encrypted Pocket password included; `--uninstall` keeps them). The clone itself
(`~/.local/tiinyos-clone`) is yours to delete whenever you like.

## Known issues

- **`install.sh` needs Rust (`cargo`)** to build the Linux PC service — get it
  from [rustup.rs](https://rustup.rs). Without it everything else installs, but
  the app may not see the device.
- **No uuid in `device.json`** — the service reads the serial (`serial_number`)
  and name from the device; a uuid is reported only if you set `Shim.Uuid` in
  `pcsvr-api.yaml`. The app identifies the device by its serial; see
  `pcsvr-rs/README.md`.
- **Crash on startup on some hardware** — Electron's VSync is unstable on a
  few GPUs; the launcher falls back to `--disable-gpu` automatically.
- **X11-only today** — Wayland users: run under X11 (or XWayland) for now.
- **Hugging Face import of gated repositories** — repositories that need a
  Hugging Face token cannot be imported from the Device window yet; use the
  official app.
- **TiinyOS 1.1.0 in-app updates** — the app offers Tiiny's Windows
  installer, which cannot run on Linux; update with
  `build_clone.sh --version <new>` once this repo supports it.

## Agent store on Linux

Web apps work as on the other systems. Desktop agents, which Tiiny publishes
for macOS and Windows only, install **from the store on Linux** too when an
official Linux build exists: **opencode**, **KiloCode** and **Hermes Agent**
(Get, then Open, connected to the Pocket). **Tiiny Meeting** too: Tiiny's own
app code on the official Linux Electron (recording not verified yet).
[`docs/agent-store.md`](docs/agent-store.md) has how it works, what was
verified and what is still open.

## Launcher details

`launch.sh` (in the clone) starts Electron with a status tray and a crash
watchdog, and writes to `~/.local/tiinyos-clone/logs/launch.log`. The
desktop entry points at the same script, so icon and terminal behave
identically.

## Add your own tool

TiinyOS on Linux is open to other tools: each one is a window that runs inside
TiinyOS (tray menu) and on its own (`standalone/launch.sh <id>`), described by a
manifest. Start from [CONTRIBUTING.md](CONTRIBUTING.md) and the example tool in
[examples/hello/](examples/hello/README.md); the manifest format is in
[docs/framework/MANIFEST.md](docs/framework/MANIFEST.md).

## For AI agents

If you're an agent working in this repo: read the README first, then
`docs/TEST_REPORT.md`. The canonical test flow is
`setup.sh (build_clone.sh → /etc/hosts → install.sh) → launch.sh → verify →
install.sh --uninstall → re-launch pristine`. Don't guess at the vendor bundle;
verify against the live app with Electron DevTools or the CDP port.

## Credits

- **Tiiny Control Panel** — [github.com/0xStian/tiiny-control-panel](https://github.com/0xStian/tiiny-control-panel),
  by 0xStian, MIT licence. A separate community project: it is not part of this
  repository and not maintained here. `fetch_control_panel.sh` downloads the
  version tested with this repo (`--latest` for their newest), and the tray opens
  it in a window. Its issues and features belong to its own repository.
- **TiinyOS** — the official app and device software are Tiiny's; this repo ships
  only patches and extras (see License).
- **Artwork** — the pixel "Tiiny" wordmark and the Tiiny Pocket render in
  `docs/assets/hero.png` and `docs/assets/logo-*.png` are Tiiny's, taken from the
  official app. The penguin, the "on Linux" lettering and the pixel cat-and-penguin
  icon (`src/icons/tiinyos-linux.png`; the cat drawn after Tiiny's black-cat mascot)
  were made for this project on a Tiiny Pocket with Z-Image-Turbo.

## License

MIT for everything in this repository (see `LICENSE`), except Tiiny's artwork
listed under [Credits](#credits), which stays Tiiny's. The official TiinyOS
bundle remains Tiiny's property — this repo only ships the patches.

---

*Independent community project. Not affiliated with, endorsed by, or
associated with Tiiny Inc.*
