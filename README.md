<div align="center">

<img src="docs/assets/hero.png" alt="Tiiny on Linux: the white Tiiny Pocket with the project's penguin mascot. Community port, unofficial" width="560"/>

# TiinyOS on Linux

**Use your Tiiny Pocket from a Linux desktop.**<br/>
The official TiinyOS app, running on Linux, plus the tools that make the Pocket easy to live with.

[![Release](https://img.shields.io/github/v/release/3p4dm4/tiinyos-linux?label=release)](https://github.com/3p4dm4/tiinyos-linux/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/3p4dm4/tiinyos-linux/ci.yml?branch=main&label=CI)](https://github.com/3p4dm4/tiinyos-linux/actions)
![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-Linux%20x86__64-lightgrey.svg)

**[Install](#install)** · **[Features](#features)** · **[What is verified](#what-is-verified)** · **[User guide](docs/guide/README.md)** · **[Changelog](CHANGELOG.md)**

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

Every feature has its own page: what it is for, how to use it, what was tested, how to
try it yourself. Click a title.

### Use the Pocket

<table>
<tr>
<td width="58%"><a href="docs/features/device-window.md"><img src="docs/assets/guide/device-status.png" alt="Device window, Status tab: CPU, RAM, NPU and disk of the Pocket, live, and the models in memory"/></a></td>
<td width="42%" valign="middle">
<h3><a href="docs/features/device-window.md">Device window</a></h3>
<b>See what the Pocket is doing, live.</b><br/><br/>
CPU, RAM, NPU and disk; which models are in memory and what each is doing; tokens per day and per app; power settings; a connection check. It also opens on its own, as <i>Tiiny Device</i>, without starting the whole app.
</td>
</tr>
<tr>
<td width="42%" valign="middle">
<h3><a href="docs/features/models.md">Models: store, downloads, load</a></h3>
<b>Know before you load what fits, and what would have to leave memory.</b><br/><br/>
Load and unload on the row, download from Tiiny's store with the percentage in view, delete, update, and check whether a Hugging Face model can be imported.
</td>
<td width="58%"><a href="docs/features/models.md"><img src="docs/assets/guide/device-models-installed.png" alt="Device window, Models tab: memory and disk bars, installed models with Load and Unload"/></a></td>
</tr>
<tr>
<td width="58%"><a href="docs/features/official-app.md"><img src="docs/assets/app-agent-store.png" alt="The official TiinyOS app on Linux, Agent Store"/></a></td>
<td width="42%" valign="middle">
<h3><a href="docs/features/official-app.md">The official app on Linux</a></h3>
<b>Tiiny's own app, not a look-alike.</b><br/><br/>
Sign in, chat, model manager, Agent Store and Model Store, as on macOS and Windows. The one piece Tiiny builds only for Windows, the PC service, is replaced by a small Linux one.
</td>
</tr>
<tr>
<td width="42%" valign="middle">
<h3><a href="docs/features/activity.md">Activity at a glance</a></h3>
<b>Know whether the Pocket is working without opening anything.</b><br/><br/>
A dot on the Floating Ball and the tray tooltip show <i>Downloading</i>, <i>Loading</i>, <i>Working</i>, <i>Idle</i> or <i>Unreachable</i>. While a model works, an icon on the ball shows what it does (text, image, video, speech, transcription, music, vault) and the tooltip names the model.
</td>
<td width="58%" align="center"><a href="docs/features/activity.md"><img src="docs/assets/floating-ball-activity.png" alt="Floating Ball with its activity dot and tooltip" width="375"/></a></td>
</tr>
</table>

### Look after the Pocket

<table>
<tr>
<td width="58%"><a href="docs/features/automatic-unlock.md"><img src="docs/assets/guide/unlock-window.png" alt="The Unlock Pocket automatically window: a password field, Cancel and Save"/></a></td>
<td width="42%" valign="middle">
<h3><a href="docs/features/automatic-unlock.md">Automatic unlock</a> <sup>new in 0.7.0</sup></h3>
<b>No password to type after every restart.</b><br/><br/>
The Pocket locks its data each time it restarts. Type the password once and TiinyOS unlocks it for you: in our test, 14 seconds after the Pocket came back. Off by default; the password is encrypted by your system keyring and sent only to the Pocket.
</td>
</tr>
<tr>
<td width="42%" valign="middle">
<h3><a href="docs/features/power-cut-care.md">Recovers after a power cut</a></h3>
<b>Your models come back on their own.</b><br/><br/>
After an outage the models you chose are loaded again, one at a time, and nothing is unloaded to make room. With automatic unlock on, nobody has to touch anything.
</td>
<td width="58%"><a href="docs/features/power-cut-care.md"><img src="docs/assets/guide/device-power.png" alt="Device window, Power tab: power on after a cut, and which models to reload"/></a></td>
</tr>
</table>

### Agents and your own models

<table>
<tr>
<td width="42%" valign="middle">
<h3><a href="docs/features/desktop-agents.md">Desktop agents from the store</a></h3>
<b>Coding and meeting agents, on Linux, running on your Pocket.</b><br/><br/>
opencode, KiloCode, Hermes Agent and Tiiny Meeting install from the Agent Store with the same <i>Get</i> and <i>Open</i> as on the other systems, already connected to the Pocket.
<h3><a href="docs/features/agent-web-apps.md">Agent web apps in their own window</a></h3>
<b>The Pocket's web apps, one click from the tray.</b><br/><br/>
Each opens in its own window, no browser around it; a stopped app gets a <i>Start</i> button. Optionally the store's <i>Open</i> uses the same window too (Daily Mail and the other web agents).
</td>
<td width="58%"><a href="docs/features/agent-web-apps.md"><img src="docs/assets/guide/agent-window-start.png" alt="Tray, Agent apps, with a Start button for a stopped app"/></a></td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top">
<h3><a href="docs/features/own-models.md">Convert your own models</a> <sup>experimental</sup></h3>
<b>Run a model Tiiny does not ship.</b> A guide and a script for Tiiny's <code>tiiny-export</code> toolkit, with its limits stated first: TiinyOS does not see a converted model.
</td>
<td width="50%" valign="top">
<h3><a href="docs/features/tool-framework.md">Add your own tool</a></h3>
<b>Your page as a TiinyOS window.</b> Describe it in a manifest and it appears in the tray, and also runs on its own.
</td>
</tr>
</table>

### Install, update, maintain

<table>
<tr>
<td width="33%" valign="top">
<h4><a href="docs/features/setup.md">One-command setup</a></h4>
From a fresh Ubuntu to the running app with one script; back to the original with one command.
</td>
<td width="33%" valign="top">
<h4><a href="docs/features/update-notice.md">Updates of this project</a></h4>
The tray tells you when a new version of <i>TiinyOS on Linux</i> is out and installs it. Tiiny's app and the Pocket's software are not updated by it.
</td>
<td width="33%" valign="top">
<h4><a href="docs/features/clean-machine-test.md">Tested on a clean machine</a></h4>
Before every release a fresh Ubuntu follows this page alone, up to the running app.
</td>
</tr>
<tr>
<td width="33%" valign="top">
<h4><a href="docs/features/releases.md">Releases in one command</a></h4>
Tests, changelog, version and notes in one step; GitHub publishes on merge.
</td>
<td width="33%" valign="top">
<h4><a href="docs/features/upstream-check.md">Knows when Tiiny ships</a></h4>
A daily check opens an issue when a new TiinyOS appears, so it gets tested here first.
</td>
<td width="33%" valign="top"></td>
</tr>
</table>

## What is verified

This project says what was observed and what was not. Evidence, step by step:
[`docs/TEST_REPORT.md`](docs/TEST_REPORT.md).

| What | Status |
|---|---|
| Install on a clean machine | A fresh Ubuntu 24.04 container that followed this README alone reached the running app with the Pocket (2026-12-14: 6 PASS, 0 FAIL). |
| TiinyOS 1.1.7 (default) | Built, installed and used with a real Pocket (2026-12-28/29): sign-in, agents, chat history, Device window, Settings › Tailscale. 1.1.2, 1.1.1, 1.1.0 and 1.0.3 also install. |
| Device window and models | Store, download with progress, cancel, delete, load and unload verified on a real Pocket. A full Hugging Face import was not run (tens of gigabytes). |
| Automatic unlock | Two real Pocket restarts: unlocked by itself in 14 s; TiinyOS and the `tiiny` CLI stayed signed in (2026-12-14). |
| Update notice (this project) | Shown in a test copy from the real GitHub answer (2026-12-14). |
| Desktop agents | All four install and open from the store. A model answer through opencode or Hermes, KiloCode in a real VS Code and a Tiiny Meeting recording are not verified yet. |
| Power-cut care | Automated tests against a simulated Pocket. Not yet timed on a real one. |
| Your own models | Script checks only: no real conversion, nothing run on the Pocket. |

## Help

- **Something does not work?** [Troubleshooting and known issues](docs/TROUBLESHOOTING.md), then open an issue
  with the logs from `~/.cache/tiinyos/` (`launch.log`, `app.log`).
- **Known limits:** X11 only (or XWayland), x86_64 only, `install.sh` needs Rust (`cargo`) for
  the Linux PC service. TiinyOS's own in-app updater offers the Windows installer: ignore it.
  `update.sh` keeps the TiinyOS you have; to move to a newer one, see
  [Moving to a newer TiinyOS](docs/features/setup.md#moving-to-a-newer-tiinyos).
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
