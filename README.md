<div align="center">

<img src="docs/assets/hero.png" alt="Tiiny on Linux: the white Tiiny Pocket with the project's penguin mascot. Community port, unofficial" width="640"/>

# TiinyOS on Linux

**Use your Tiiny Pocket from a Linux desktop.**<br/>
The official TiinyOS app, patched to run on Linux, plus a Device window, tray tools and agent apps the official app does not ship.

[![Release](https://img.shields.io/github/v/release/3p4dm4/tiinyos-linux?label=release)](https://github.com/3p4dm4/tiinyos-linux/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/3p4dm4/tiinyos-linux/ci.yml?branch=main&label=CI)](https://github.com/3p4dm4/tiinyos-linux/actions)
![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-Linux%20x86_64-lightgrey.svg)

[Install](#install) · [Features](#features) · [What is verified](#what-is-verified) · [User guide](docs/guide/README.md) · [Demo script](docs/DEMO.md) · [Changelog](CHANGELOG.md)

</div>

> **Unofficial. Not affiliated with Tiiny.** Tiiny ships the desktop app for macOS and Windows only.
> This is an independent community port. It downloads the official bundle at install time and
> patches it on your machine; nothing of Tiiny's is redistributed here. [Credits](#credits).

## Install

```bash
sudo apt install git     # a fresh Ubuntu has no git; setup.sh names anything else missing
git clone https://github.com/3p4dm4/tiinyos-linux && cd tiinyos-linux && ./setup.sh
```

```bash
~/.local/tiinyos-clone/launch.sh     # or the "TiinyOS" desktop icon
```

That is all. `./setup.sh` checks the tools it needs, downloads the official bundle and the
Electron it was built with (one time, ~1 GB), points the 14 device names at your Pocket in
`/etc/hosts` (one password prompt), fetches the community Control Panel and applies the
feature pack. Re-running it is safe, and [one command](#uninstall) puts everything back.

Pocket on Wi-Fi instead of USB? Add `--ip <address>`. More in [Install options](#install-options).

<div align="center">
  <img src="docs/assets/app-agent-store.png" alt="The official TiinyOS app running on a Linux desktop, showing the Agent Store" width="720"/>
  <br/><sub>The official TiinyOS app on a Linux desktop: Chat, Vault, Agent Store, Model Store.</sub>
</div>

## Features

| | What you get | Read more |
|---|---|---|
| **The real app** | The official TiinyOS, not a look-alike: sign in, chat, model manager, stores | [below](#the-official-app-on-linux) |
| **Device window** | Live status, models, token usage, power settings and a connection check, in one window | [below](#device-window) |
| **Power-cut care** | After an outage, your chosen models are loaded again by themselves | [below](#recovers-after-a-power-cut) |
| **Activity at a glance** | The tray and the Floating Ball show when the Pocket is busy | [below](#activity-at-a-glance) |
| **Agent Store on Linux** | Desktop agents install from the store; web apps open in their own window | [below](#agent-store-on-linux) |
| **Update notice** | The tray says when a new release of this port is out, and installs it | [below](#updates-from-the-tray) |
| **Automatic unlock** *(new, opt-in)* | Unlocks the Pocket after it restarts, without typing the password each time | [below](#automatic-unlock-after-a-restart) |
| **Your own models** *(new, experimental)* | A guide and a script for Tiiny's `tiiny-export` toolkit | [below](#converting-your-own-models-experimental) |

What each feature is for, and how far each one was tested: [`docs/FEATURES.md`](docs/FEATURES.md).

### The official app on Linux

The app is Tiiny's own bundle, downloaded from Tiiny's server and patched locally. Two pieces
Tiiny builds only for other systems are replaced:

- **The PC service** (`pcsvr`), which the app needs to see the device. Tiiny ships it for
  Windows. Here it is a small Rust binary (`pcsvr-rs/`) with a cap on every resource.
- **The log store** TiinyOS 1.1 needs to start (`src/m3_logfiles.js`).

Default version: TiinyOS 1.1.2. Versions 1.1.1, 1.1.0 and 1.0.3 also install
(`build_clone.sh --version`).

### Device window

Open **tray › Device**, or **Tiiny Device** from the applications menu. It also runs on its
own, without the TiinyOS app. A strip on top of every tab shows whether the Pocket answers.

<div align="center">
  <img src="docs/assets/guide/device-status.png" alt="Device window, Status tab: CPU, RAM, NPU load, NPU memory and disk of the Pocket, and the four models in memory with an Unload button each" width="820"/>
  <br/><sub>Device › Status: the Pocket's CPU, RAM, NPU and disk, live, and what is in memory.</sub>
</div>

<br/>

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/assets/guide/device-models-installed.png" alt="Device window, Models tab: NPU memory and disk bars, installed models with the memory each needs, and Load or Unload on every row"/><br/><sub><b>Models.</b> The memory each model needs, whether it fits, Load and Unload on the row.</sub></td>
    <td align="center" width="50%"><img src="docs/assets/guide/device-models-store.png" alt="Device window, Models tab, Store: Tiiny's model store with type, size and a Download button per model"/><br/><sub><b>Store.</b> Tiiny's model store: search, download with live progress, cancel.</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="docs/assets/guide/device-usage.png" alt="Device window, Usage tab: tokens per day as a stacked chart by model, and a table of tokens per model"/><br/><sub><b>Usage.</b> Tokens per day, per model and per app, for any week.</sub></td>
    <td align="center" width="50%"><img src="docs/assets/guide/device-power.png" alt="Device window, Power tab: power on automatically after a cut, and which models to reload"/><br/><sub><b>Power.</b> What the Pocket does when power returns.</sub></td>
  </tr>
</table>

| Tab | What you can do |
|---|---|
| **Status** | See CPU, RAM, NPU and disk live. See the models in memory and what each is doing. **Unload** or **Benchmark** a model. Read a 7-day activity log kept on this PC. |
| **Models** | **Load** and **Unload** on the row. When something must leave memory, a dialog names it before anything happens. **Update** a model when Tiiny publishes a newer version. Download from Tiiny's **model store**. **Delete** (it asks first). **Import from Hugging Face**: paste a link, and the Pocket says whether it can import it. |
| **Usage** | Tokens per day and per model as a chart and a table, and totals per app. |
| **Power** | Choose whether the Pocket switches on by itself after a power cut, and which models come back. |
| **Connection** | **Check connection** tests the 14 device names and gives the `/etc/hosts` line for any missing one. |

One page per tab, with screenshots: [`docs/guide/`](docs/guide/README.md).

### Recovers after a power cut

After a power cut the Pocket comes back with nothing in memory. The care engine notices the
outage and loads the missing models again, one at a time, following your choice in
**Device › Power**: none, the ones marked *Keep loaded*, or everything that was in memory.

- It never unloads a model to make room. A model that no longer fits is reported instead.
- Model updates are written down before each step, so they resume where they stopped.
- It needs TiinyOS (or the Device window) open on this PC.

### Activity at a glance

The official app does not show when the Pocket is busy. Here the tray tooltip and a dot on
the Floating Ball show one state: **Downloading**, **Loading**, **Working**, **Idle** or
**Unreachable**. The Pocket is asked every 5 seconds, read-only.

<img src="docs/assets/floating-ball-activity.png" alt="Floating Ball with a green dot and the tooltip 'Idle · 3 model(s) in memory'"/>

<details>
<summary>The five states</summary>

| State | When | Floating Ball | Tray tooltip, for example |
|---|---|---|---|
| Downloading | a model is being downloaded | orange dot, pulsing | `TiinyOS — Downloading <model> · 42%` |
| Loading | a model is being loaded into memory | orange dot, pulsing | `TiinyOS — Loading <model> · 70%` |
| Working | NPU utilization at 25% or more (generation, inference) | orange dot, pulsing | `TiinyOS — Working · NPU 63%` |
| Idle | device reachable, nothing of the above | green dot, only while the cursor is on the ball | `TiinyOS — Idle · 2 model(s) in memory` |
| Unreachable | the device does not answer | same as Idle; only the text tells them apart | `TiinyOS — Device unreachable` |

Code: `src/m3_activity.js`. The `classify()` function is pure and decides the state.
Guide page: [`docs/guide/tray-and-activity.md`](docs/guide/tray-and-activity.md).

</details>

### Agent Store on Linux

Browse, install and update agents from the store in the Linux app.

- **Desktop agents.** Tiiny publishes them for macOS and Windows only. Where an official
  Linux build exists, they install from the store on Linux too: **opencode**, **KiloCode**,
  **Hermes Agent** and **Tiiny Meeting**. Same **Get** and **Open** as on the other systems,
  connected to the Pocket. The Linux downloads this port adds are pinned by size and SHA-256.
- **Web apps.** **Tray › Agent apps** lists the apps installed on the Pocket with their
  status and opens each one in its own window, with no browser around it. A stopped app
  gets a **Start** button.

<div align="center">
  <img src="docs/assets/guide/agent-window-app.png" alt="An agent web app, DeepSeek Harness, running in its own window on Linux" width="720"/>
  <br/><sub>An agent web app from the Pocket (here DeepSeek Harness) in a window of its own.</sub>
</div>

How it works, and what was and was not verified per agent:
[`docs/agent-store.md`](docs/agent-store.md) · [`docs/guide/agent-apps.md`](docs/guide/agent-apps.md).

### Updates from the tray

When a new release of this port is out, the tray shows **Update available: X.Y.Z**.
**Update now** runs `update.sh` and offers a restart. TiinyOS checks GitHub 30 seconds after
start and then once a day (public API, no account data). Untick **Check for updates** in the
tray to turn it off.

### Automatic unlock after a restart

*New in 0.7.0. Off by default. TiinyOS 1.1 only.*

The Pocket locks its data every time it restarts. Until someone types its password, the
models and every device page answer nothing. If you would rather not type it after each
restart, tick **Unlock Pocket automatically** in the tray. `setup.sh` also asks once, and
records only your answer.

- **When it acts.** While TiinyOS runs, it reads the Pocket's lock state at start and every
  30 seconds, every 10 seconds while the Pocket restarts. That read needs no password. Only when the Pocket asks to be unlocked does it
  send the saved password, once per lock.
- **A wrong password is never retried.** The tray shows **Pocket unlock failed: check the
  password**, which opens the window to type it again.
- **Where the password is kept.** Encrypted with your system keyring (GNOME Keyring,
  KWallet) through Electron `safeStorage`, in `~/.config/tiinyos-linux/unlock.bin`, mode
  0600. Without a keyring it is not saved at all, and the window says why. It never goes to
  logs, the command line or the environment.
- **How to undo it.** **Forget Pocket password** in the tray deletes it and switches this off.

Be aware of the trade-off: with this on, anyone who can use your unlocked Linux session can
get the Pocket unlocked after a restart. Leave it off if that is not what you want.

Tested on a real Pocket (2026-12-14): restarted twice, it was unlocked by itself, the second
time 14 seconds after it came back locked (at most about 30 seconds, when the restart falls
between two looks). TiinyOS and the `tiiny` CLI kept their saved sign-in.

### Converting your own models (experimental)

*New in 0.7.0. Experimental, and outside TiinyOS.*

[tiiny-export](https://github.com/Tiiny-AI/tiiny-export) is Tiiny's own open-source toolkit
(Apache-2.0, labelled beta). It turns a Hugging Face checkpoint into a package for the
Pocket's NPU. This project does not change it. It adds one script, `tools/tiiny_export.sh`,
that runs it in a throw-away podman or docker container at a pinned commit, with your
checkpoint mounted read-only, and a guide that says what works and what does not.

Read this before you start:

- **TiinyOS does not see a converted model.** It is not in the Models list and not in the
  memory gauge. TiinyOS thinks that memory is free, so do not load models from TiinyOS while
  a converted model runs.
- **It runs over SSH**, with Tiiny's demo scripts, not from the app. Device service 0.1.61
  does not offer SSH access.
- **If Device › Models › Import accepts your model, use Import.** It gives you a model that
  TiinyOS lists, loads and unloads like the others.

The full guide: [`docs/tiiny-export.md`](docs/tiiny-export.md).

### Also in the box

- **Control Panel** *(community, not ours).* The
  [Tiiny Control Panel](https://github.com/0xStian/tiiny-control-panel) by 0xStian (MIT)
  opens in its own window from the tray, no browser. This repo only downloads the tested
  version and opens it. [Guide page](docs/guide/control-panel.md) · [credits](#credits).
- **Floating Ball.** A draggable overlay with device status. On Linux only the ball itself
  takes clicks; the transparent area around it lets them through.
- **Tool framework.** Add your own window to TiinyOS with a manifest:
  [Add your own tool](#add-your-own-tool).

## What is verified

This project says what was observed and what was not. The evidence, step by step, is in
[`docs/TEST_REPORT.md`](docs/TEST_REPORT.md).

| What | Status |
|---|---|
| Install on a clean machine | A fresh Ubuntu 24.04 with only what a desktop install has (no git, curl, 7z, Node or Rust), following this README and nothing else, reached the Pocket's sign-in screen. Repeat it with `tools/cleanroom/run.sh --ip <pocket>`. |
| TiinyOS 1.1.2 (default) | Built, installed and started against a Tiiny Pocket over USB on 2026-12-09: signed in, chat history and the device's models shown, extras running. |
| Full chain on 1.0.3 | Build → install → launch → uninstall → pristine app restored and runnable, on SlimbookOS 24.0 with a Tiiny Pocket (2026-11-17). |
| Model store, download, cancel, delete | Verified from the Device window on a real Pocket (2026-12-09). |
| Hugging Face import | The link check is verified live. A full import was not run: it downloads tens of gigabytes. |
| Desktop agents | opencode, Hermes Agent and Tiiny Meeting installed from the store and opened on a test copy with a real Pocket. A model answer through opencode or Hermes, and a recording in Tiiny Meeting, are not verified yet. KiloCode verified up to the editor handoff. |
| Power-cut care | Covered by automated tests against a simulated Pocket. Not yet timed on a real one. |
| Automatic unlock | Automated tests against a simulated Pocket, and two real Pocket restarts (2026-12-14): unlocked by itself in 14 s; TiinyOS and the `tiiny` CLI stayed signed in. |
| tiiny-export | A guide and a wrapper script. The speed and size figures in the guide are reported by others, not measured by this project. |

Pages of the official app this port does not exercise may still have rough edges on Linux.
Open an issue with the logs from `~/.cache/tiinyos/` (`launch.log`, `app.log`).

<details>
<summary>Version notes: 1.1.0, 1.1.1, 1.1.2</summary>

**TiinyOS 1.1.0** (released by Tiiny on 2026-11-27, a rewrite of the app) runs on Linux: it
starts, connects to the Pocket over USB, logs in and stays connected across restarts of the
PC service (checked 2026-11-27/28 on SlimbookOS 24.0, device OS 0.1.58).

**TiinyOS 1.1.2** (2026-12-04) and 1.1.1 (2026-11-28) use the same Electron (45.2.2) and the
same code at every place the feature pack patches. 1.1.2 logs one harmless warning on Linux,
`network-risk-observer-unavailable`: its new network check needs a helper Tiiny ships only
for Windows and macOS, and the app starts without it.

</details>

## Install options

`./setup.sh --help` lists them all.

| Option | When to use it |
|---|---|
| `--ip <address>` | The Pocket is on Wi-Fi. Use the address the Tiiny app or your router shows. Over USB it is found by itself. |
| `--version X.Y.Z` | Another TiinyOS release. Default 1.1.2, the newest tested. `--version latest` takes the newest on Tiiny's server; the install stops and says so if it changed something the patches need. |
| `--dest DIR` | Another clone location. |
| `--no-control-panel` | Skip the community Control Panel. |

<details>
<summary>Manual steps, one by one</summary>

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

</details>

## Updating

The tray tells you when a release is out ([above](#updates-from-the-tray)). From a terminal:

```bash
cd <path-to>/tiinyos-linux      # this repo
./update.sh                 # git pull + re-apply install.sh + restart if running
./update.sh --dry-run       # show what would change (fetch only)
./update.sh --no-restart    # update files, keep the app as-is
```

It refuses to run on a dirty checkout or on a clone that was never installed, and it does
nothing when you are already up to date. The installed version is in `VERSION`; releases are
tagged `vX.Y.Z` and listed in [CHANGELOG.md](CHANGELOG.md).

## Uninstall

```bash
./install.sh --uninstall        # pristine app.asar back, desktop entries and PC service removed
tools/setup_hosts.sh --remove   # drop the device names from /etc/hosts
```

`--purge` also removes our settings in `~/.config/tiinyos-linux` (the saved, encrypted
Pocket password included; `--uninstall` keeps them). The clone itself
(`~/.local/tiinyos-clone`) is yours to delete whenever you like.

## Known issues

- **`install.sh` needs Rust (`cargo`)** to build the Linux PC service. Get it from
  [rustup.rs](https://rustup.rs). Without it everything else installs, but the app may not
  see the device.
- **X11 only today.** Wayland users: run under X11 (or XWayland) for now.
- **x86_64 only.** ARM64 is not started.
- **Crash on startup on some hardware.** Electron's VSync is unstable on a few GPUs; the
  launcher falls back to `--disable-gpu` automatically.
- **Hugging Face import of gated repositories.** Repositories that need a Hugging Face token
  cannot be imported from the Device window yet; use the official app.
- **TiinyOS in-app updates.** The app offers Tiiny's Windows installer, which cannot run on
  Linux. Update TiinyOS itself with `build_clone.sh --version <new>` once this repo supports
  that version.
- **No uuid in `device.json`.** The service reads the serial and name from the device; a
  uuid is reported only if you set `Shim.Uuid` in `pcsvr-api.yaml`. See `pcsvr-rs/README.md`.

More: [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md).

## How it works

Everything is added by patching the Electron bundle locally (asar header rewritten,
anchor-based patches). `install.sh` keeps a pristine copy, always regenerates `app.asar`
from it, and rolls back with one command:

```bash
./install.sh --uninstall
```

<details>
<summary>Network: the 14 device names</summary>

The official client reaches the Pocket only through 14 fixed names (`api.tiiny`,
`p8800.api.tiiny`, `openai.api.tiiny`, … and `backup.managed.tiiny`). On Linux they come
from `/etc/hosts`, and `tools/setup_hosts.sh` writes them for you: it finds the Pocket on
the USB link, or takes `--ip <address>` over Wi-Fi (`--dry-run` shows the diff, `--remove`
takes it back). It writes only inside its own marked block.
[docs/network.md](docs/network.md) has the manual lines. In the Device window,
**Connection › Check connection** shows for each name where it resolves and whether it
answers.

</details>

<details>
<summary>Launcher and logs</summary>

`launch.sh` (in the clone) starts Electron with a status tray and a crash watchdog, and
writes to `~/.cache/tiinyos/launch.log` (start-up) and `~/.cache/tiinyos/app.log` (the app). The desktop entry points at the same
script, so icon and terminal behave identically. Settings and the care journal live in
`~/.config/tiinyos-linux/`.

</details>

<details>
<summary>The Linux PC service</summary>

`pcsvr-rs/` is a small Rust binary built by `install.sh`. It replaced a Python shim that
leaked threads: [docs/pcsvr-thread-leak.md](docs/pcsvr-thread-leak.md). For TiinyOS 1.1 it
also forwards the app's device requests to the Pocket, as Tiiny's Windows service does.

</details>

## Showing it at an event

[`docs/DEMO.md`](docs/DEMO.md) is a step-by-step booth script for someone who has never seen
the project: what you need, setup, what to click and what to say.

## Add your own tool

TiinyOS on Linux is open to other tools: each one is a window that runs inside TiinyOS (tray
menu) and on its own (`standalone/launch.sh <id>`), described by a manifest. Start from
[CONTRIBUTING.md](CONTRIBUTING.md) and the example tool in
[examples/hello/](examples/hello/README.md); the manifest format is in
[docs/framework/MANIFEST.md](docs/framework/MANIFEST.md).

## For AI agents

If you're an agent working in this repo: read the README first, then `docs/TEST_REPORT.md`.
The canonical test flow is
`setup.sh (build_clone.sh → /etc/hosts → install.sh) → launch.sh → verify →
install.sh --uninstall → re-launch pristine`. Don't guess at the vendor bundle; verify
against the live app with Electron DevTools or the CDP port.

## Credits

- **TiinyOS** — the official app and device software are Tiiny's; this repo ships only
  patches and extras (see License).
- **Tiiny Control Panel** — [github.com/0xStian/tiiny-control-panel](https://github.com/0xStian/tiiny-control-panel),
  by 0xStian, MIT licence. A separate community project: it is not part of this repository
  and not maintained here. `fetch_control_panel.sh` downloads the version tested with this
  repo (`--latest` for their newest), and the tray opens it in a window. Its issues and
  features belong to its own repository.
- **tiiny-export** — [github.com/Tiiny-AI/tiiny-export](https://github.com/Tiiny-AI/tiiny-export),
  Tiiny's toolkit, Apache-2.0. Not part of this repository; the script here only runs it.
- **Artwork** — the pixel "Tiiny" wordmark and the Tiiny Pocket render in
  `docs/assets/hero.png` and `docs/assets/logo-*.png` are Tiiny's, taken from the official
  app. The penguin, the "on Linux" lettering and the pixel cat-and-penguin icon
  (`src/icons/tiinyos-linux.png`; the cat drawn after Tiiny's black-cat mascot) were made
  for this project on a Tiiny Pocket with Z-Image-Turbo.

## License

MIT for everything in this repository (see `LICENSE`), except Tiiny's artwork listed under
[Credits](#credits), which stays Tiiny's. The official TiinyOS bundle remains Tiiny's
property — this repo only ships the patches.

---

<div align="center">
<sub>Independent community project. Not affiliated with, endorsed by, or associated with Tiiny Inc.</sub>
</div>
