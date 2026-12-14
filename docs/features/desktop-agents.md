# Desktop agents from the Agent Store

> **Install opencode, KiloCode, Hermes Agent and Tiiny Meeting from the Agent Store on Linux, with the same Get and Open as on a Mac.**

`Stable` · since 0.6.0 · for people who use coding agents or meeting notes with their Pocket

<p align="center"><img src="../assets/app-agent-store.png" alt="The official TiinyOS app running on a Linux desktop, showing the Agent Store" width="720"/></p>

## Why it is useful

- Tiiny publishes its desktop agents for macOS and Windows only. On Linux the store hid them.
- No manual setup: **Open** writes the Pocket connection for you and starts the agent.
- The Linux downloads this port adds are pinned by version, size and SHA-256, and TiinyOS checks them before installing.
- A 2 GB download no longer stops halfway: the store page used to drop it every 60 seconds.

## How to use it

1. Open the TiinyOS app › **Agent Store** › **Computer**.
2. Pick an agent and click **Get**. Then **Open**.

| Agent | What Get installs | What Open does | Needs |
|---|---|---|---|
| opencode | official Linux build 1.18.35 (about 60 MB) | writes `~/.config/opencode/opencode.json`, opens opencode in a terminal | a terminal |
| KiloCode | the VS Code extension | writes `~/.config/kilo/kilo.jsonc`, opens VS Code on the extension page | VS Code, Insiders or Cursor |
| Hermes Agent | Nous Research's Linux AppImage 1.0.0 (about 2 GB; the store's 0.22.0 has no Linux build) | writes the Tiiny provider into `~/.hermes`, starts Hermes | x86_64, glibc 2.35+, `libfuse2` |
| Tiiny Meeting | Tiiny's own 1.1.3 app code, on the official Electron 43.1.1 for Linux and better-sqlite3 12.12.0 | hands the key over (one-time file), starts it | x86_64, `unzip`, `tar` |

The Linux install path is added by `install.sh` (`tools/patch_agents_linux.py`). If you installed before 0.6.0, run `./update.sh`.

## What was verified

All on a test copy of TiinyOS 1.1.2 with its own home folder and a real Pocket (TEST_REPORT, *Desktop agents from the store — 2026-12-10*).

| What | How | When | Result |
|---|---|---|---|
| opencode | Get, then Open | 2026-12-10 | installed 1.18.35; configuration written; opencode running in a terminal |
| KiloCode | Get, with a stand-in `code` command | 2026-12-10 | configuration written, `code --open-url vscode:extension/kilocode.kilo-code` called; without an editor the store shows **Go Download** |
| Hermes Agent | Get with the store page open, then Open | 2026-12-10 | 2 GB downloaded through several catalog re-reads, installed 1.0.0; Tiiny provider written; Hermes window and backend running |
| Tiiny Meeting | Get, then Open | 2026-12-10 | installed 1.1.3; key handoff read and removed; database created (the Linux better-sqlite3 loads); connected to TiinyOS's local service |
| The patch | `tests/test_patches.py` on a small bundle | 0.6.0 | approved files, pinned releases, the one extra download URL, identical catalog kept, nothing written on drift |

A model answer through opencode was verified in 0.7.1 (2026-12-14): **Open** from the store, then a question, gave *"17 × 3 = 51."* from the Pocket in 11 s. Before 0.7.1 the agents answered *"TiinyOS model request unavailable"* on Linux: the PC service did not forward their model requests.

**Not verified yet:**

- A model answer in Hermes Agent's own window (it uses the same route as opencode, verified in 0.7.1; not tried by hand).
- KiloCode in a real VS Code (only a stand-in `code` command was used).
- A Tiiny Meeting recording and its transcript: microphone, and system audio (the other side of a call).
- The same flow on the real install after the merge (only the test copy was used).
- opencode on arm64 (pinned, not tried).

## Show it in a demo

Get Hermes Agent and Tiiny Meeting beforehand: Hermes is 2 GB. Load a text model on the Pocket first.

1. Open **Agent Store › Computer**. You see the four agents; Hermes and Meeting already show **Open**.
2. **opencode › Get**. Download progress, then *installed 1.18.35* and **Open** (under a minute).
3. **opencode › Open**. A terminal opens with opencode, connected to the Pocket.
4. **Hermes Agent › Open**. The Hermes window opens.
5. **Tiiny Meeting › Open**. The Meeting window opens.

A model reply in Hermes and a Meeting recording are not verified yet (opencode is, from 0.7.1): try them on the demo laptop before you show them (checklist in [DEMO.md](../DEMO.md#desktop-agents-demo)). Do not show `~/.config/opencode/opencode.json`, `~/.hermes/.env` or `~/.config/kilo/kilo.jsonc` on a public screen: they hold the Tiiny key.

## Limits

- No in-app updates. Each Linux release is pinned in `tools/patch_agents_linux.py`; a newer version reaches Linux only when this repository pins it. Tiiny Meeting's own update check never offers a Linux build.
- No sandbox: Tiiny Meeting runs with `--no-sandbox`, like TiinyOS itself on Linux; Hermes' AppImage adds it itself.
- Hermes Agent and Tiiny Meeting are x86_64 only.
- System audio capture in Tiiny Meeting is officially supported by Tiiny on Windows only; on Linux it goes through PulseAudio/PipeWire and is not verified.
- Other agents in the store (Goose, Pi, OpenClaw, Cline and more) come when Tiiny releases them.

## More

- How it works, per agent: [agent-store.md, Desktop agents on Linux](../agent-store.md#desktop-agents-on-linux)
- Evidence and known limits: [TEST_REPORT.md](../TEST_REPORT.md#desktop-agents-from-the-store--2026-12-10)
- Demo script: [DEMO.md, Desktop agents demo](../DEMO.md#desktop-agents-demo)
- Web apps from the same store: [Agent web apps in their own window](agent-web-apps.md)
- Source: [`tools/patch_agents_linux.py`](../../tools/patch_agents_linux.py), [`src/native-agents/`](../../src/native-agents/)
- Tests: [`tests/test_patches.py`](../../tests/test_patches.py)
