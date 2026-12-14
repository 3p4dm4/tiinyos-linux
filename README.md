<div align="center">

<img src="docs/assets/hero.png" alt="Tiiny on Linux: the white Tiiny Pocket with the project's penguin mascot. Community port, unofficial" width="560"/>

# TiinyOS on Linux

**Use your Tiiny Pocket from a Linux desktop.**<br/>
The official TiinyOS app, running on Linux, plus the tools that make the Pocket easy to live with.

[![Release](https://img.shields.io/github/v/release/3p4dm4/tiinyos-linux?label=release)](https://github.com/3p4dm4/tiinyos-linux/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/3p4dm4/tiinyos-linux/ci.yml?branch=main&label=CI)](https://github.com/3p4dm4/tiinyos-linux/actions)
![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-Linux%20x86__64-lightgrey.svg)

**[Install](#install)** · **[Features](#features)** · **[What is verified](#what-is-verified)** · **[Demo script](docs/DEMO.md)** · **[User guide](docs/guide/README.md)** · **[Changelog](CHANGELOG.md)**

</div>

> **Unofficial. Not affiliated with Tiiny.** Tiiny ships the desktop app for macOS and Windows only.
> This is an independent community port: it downloads the official app at install time and
> patches it on your machine. Nothing of Tiiny's is redistributed here.

## Install

```bash
sudo apt install git     # a fresh Ubuntu has no git; setup.sh names anything else missing
git clone https://github.com/3p4dm4/tiinyos-linux && cd tiinyos-linux && ./setup.sh
```

```bash
~/.local/tiinyos-clone/launch.sh     # or the "TiinyOS" desktop icon
```

`./setup.sh` checks what it needs, downloads the official app and the Electron it was built
with (one time, about 1 GB), points the Pocket's 14 device names at it (one password prompt),
and installs the extras. Re-running it is safe. Pocket on Wi-Fi? Add `--ip <address>`.
All options, updating and uninstalling: **[Setup](docs/features/setup.md)**.

<div align="center">
  <img src="docs/assets/app-agent-store.png" alt="The official TiinyOS app running on a Linux desktop, showing the Agent Store" width="760"/>
  <br/><sub>The official TiinyOS app on Linux.</sub>
</div>

## Features

Each card opens a page with what the feature is for, how to use it, what was tested and
how to show it in a demo.

### Use the Pocket

<table>
<tr>
<td width="33%" valign="top">
<a href="docs/features/official-app.md"><img src="docs/assets/app-agent-store.png" alt="TiinyOS on Linux"/></a><br/>
<b><a href="docs/features/official-app.md">The official app on Linux</a></b><br/>
Chat, models and stores in Tiiny's own app. Not a look-alike.
</td>
<td width="33%" valign="top">
<a href="docs/features/device-window.md"><img src="docs/assets/guide/device-status.png" alt="Device window, Status tab"/></a><br/>
<b><a href="docs/features/device-window.md">Device window</a></b><br/>
See CPU, RAM, NPU, disk and what is in memory, live. Usage per day and per app.
</td>
<td width="33%" valign="top">
<a href="docs/features/models.md"><img src="docs/assets/guide/device-models-installed.png" alt="Device window, Models tab"/></a><br/>
<b><a href="docs/features/models.md">Models: store, downloads, load</a></b><br/>
Know before loading what fits and what would leave memory. Follow downloads with their percentage.
</td>
</tr>
<tr>
<td width="33%" valign="top">
<a href="docs/features/activity.md"><img src="docs/assets/floating-ball-activity.png" alt="Floating Ball with its activity dot"/></a><br/>
<b><a href="docs/features/activity.md">Activity at a glance</a></b><br/>
The tray and the Floating Ball tell you when the Pocket is busy, downloading or unreachable.
</td>
<td width="33%" valign="top">
<b><a href="docs/features/setup.md">One-command setup</a></b><br/>
From a fresh Ubuntu to the running app with one script, and back with one command.
</td>
<td width="33%" valign="top">
</td>
</tr>
</table>

### Look after the Pocket

<table>
<tr>
<td width="33%" valign="top">
<b><a href="docs/features/automatic-unlock.md">Automatic unlock</a></b> <sub>new in 0.7.0</sub><br/>
No password to type after every restart: the Pocket unlocks itself in seconds. Opt-in, password kept encrypted.
</td>
<td width="33%" valign="top">
<a href="docs/features/power-cut-care.md"><img src="docs/assets/guide/device-power.png" alt="Device window, Power tab"/></a><br/>
<b><a href="docs/features/power-cut-care.md">Recovers after a power cut</a></b><br/>
Your models come back into memory on their own after an outage.
</td>
<td width="33%" valign="top">
<b><a href="docs/features/update-notice.md">Update notice</a></b><br/>
The tray tells you when a new release is out, and installs it with one click.
</td>
</tr>
</table>

### Agents and your own models

<table>
<tr>
<td width="33%" valign="top">
<b><a href="docs/features/desktop-agents.md">Desktop agents from the store</a></b><br/>
opencode, KiloCode, Hermes Agent and Tiiny Meeting install from the Agent Store on Linux, connected to the Pocket.
</td>
<td width="33%" valign="top">
<a href="docs/features/agent-web-apps.md"><img src="docs/assets/guide/agent-window-start.png" alt="Tray, Agent apps, with a Start button"/></a><br/>
<b><a href="docs/features/agent-web-apps.md">Agent web apps in their own window</a></b><br/>
Open the Pocket's web apps from the tray, no browser around them.
</td>
<td width="33%" valign="top">
<b><a href="docs/features/own-models.md">Convert your own models</a></b> <sub>experimental</sub><br/>
A guide and a script for Tiiny's tiiny-export toolkit, with its limits up front.
</td>
</tr>
<tr>
<td width="33%" valign="top">
<b><a href="docs/features/tool-framework.md">Add your own tool</a></b><br/>
A manifest turns your page into a TiinyOS window, in the tray and on its own.
</td>
<td width="33%" valign="top"></td>
<td width="33%" valign="top"></td>
</tr>
</table>

### For maintainers

<table>
<tr>
<td width="33%" valign="top">
<b><a href="docs/features/clean-machine-test.md">Tested on a clean machine</a></b><br/>
A fresh Ubuntu container follows this README alone, before every release.
</td>
<td width="33%" valign="top">
<b><a href="docs/features/releases.md">Releases in one command</a></b><br/>
Tests, changelog, version and release notes in one step; GitHub publishes on merge.
</td>
<td width="33%" valign="top">
<b><a href="docs/features/upstream-check.md">Knows when Tiiny ships</a></b><br/>
A daily check opens an issue when a newer TiinyOS appears on Tiiny's server.
</td>
</tr>
</table>

## What is verified

This project says what was observed and what was not. Evidence, step by step:
[`docs/TEST_REPORT.md`](docs/TEST_REPORT.md).

| What | Status |
|---|---|
| Install on a clean machine | A fresh Ubuntu 24.04 container that followed this README alone reached the running app with the Pocket (2026-12-14: 6 PASS, 0 FAIL). |
| TiinyOS 1.1.2 (default) | Built, installed and used with a real Pocket: sign-in, chat history, models, extras. 1.1.1, 1.1.0 and 1.0.3 also install. |
| Device window and models | Store, download with progress, cancel, delete, load and unload verified on a real Pocket. A full Hugging Face import was not run (tens of gigabytes). |
| Automatic unlock | Two real Pocket restarts: unlocked by itself in 14 s; TiinyOS and the `tiiny` CLI stayed signed in (2026-12-14). |
| Update notice | Shown in a test copy from the real GitHub answer (2026-12-14). |
| Desktop agents | All four install and open from the store. A model answer through opencode or Hermes, KiloCode in a real VS Code and a Tiiny Meeting recording are not verified yet. |
| Power-cut care | Automated tests against a simulated Pocket. Not yet timed on a real one. |
| Your own models | Script checks only: no real conversion, nothing run on the Pocket. |

## Help

- **Something does not work?** [Troubleshooting and known issues](docs/TROUBLESHOOTING.md), then open an issue
  with the logs from `~/.cache/tiinyos/` (`launch.log`, `app.log`).
- **Known limits:** X11 only (or XWayland), x86_64 only, `install.sh` needs Rust (`cargo`) for
  the Linux PC service. TiinyOS's own in-app updater offers the Windows installer: update
  TiinyOS with `build_clone.sh --version <new>` once this repo supports that version.
- **Showing it at an event:** [the booth demo script](docs/DEMO.md).
- **Contributing:** [CONTRIBUTING.md](CONTRIBUTING.md). Agents working in this repo: read this
  page, then `docs/TEST_REPORT.md`, and verify against the live app (Electron DevTools or the
  CDP port) rather than guessing at the vendor bundle.

## Credits

- **TiinyOS**: the official app and device software are Tiiny's; this repo ships only patches
  and extras.
- **Tiiny Control Panel**: [github.com/0xStian/tiiny-control-panel](https://github.com/0xStian/tiiny-control-panel)
  by 0xStian, MIT. A separate community project, downloaded at the tested version and opened
  in a window from the tray.
- **tiiny-export**: [github.com/Tiiny-AI/tiiny-export](https://github.com/Tiiny-AI/tiiny-export),
  Tiiny's toolkit, Apache-2.0. The script here only runs it.
- **Artwork**: the pixel "Tiiny" wordmark and the Tiiny Pocket render in
  `docs/assets/hero.png` and `docs/assets/logo-*.png` are Tiiny's, taken from the official app.
  The penguin, the "on Linux" lettering and the cat-and-penguin icon
  (`src/icons/tiinyos-linux.png`) were made for this project on a Tiiny Pocket with
  Z-Image-Turbo.

## License

MIT for everything in this repository (see `LICENSE`), except Tiiny's artwork listed under
[Credits](#credits), which stays Tiiny's. The official TiinyOS bundle remains Tiiny's property.

---

<div align="center">
<sub>Independent community project. Not affiliated with, endorsed by, or associated with Tiiny Inc.</sub>
</div>
