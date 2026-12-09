# Agent store on Linux

The official TiinyOS desktop app ships an **Agent store**: a catalog of apps
that pair with a Tiiny Pocket. The catalog is served by the device itself
(`GET http://p8800.api.tiiny/api/v1/apps`, Bearer auth), and every entry
declares the platform binaries it can install.

**On Linux, part of the catalog cannot be installed from the store: several
desktop agents publish only Windows and macOS binaries.** This page documents
what the store actually offers, measured from a live device (2026-11-17,
store API `0.1.30-debug`, 13 entries).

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

### KiloCode — VS Code extension (1)

Platform `extension` (`.vsix`), so it installs on any VS Code, Linux
included. The store auto-configures a Tiiny provider (`model = "default"` →
whatever text model is loaded on the Pocket).

### Desktop agents — Windows/macOS binaries only: **not deployable from the store on Linux** (4)

| App | Store platforms | License | Workaround on Linux |
|---|---|---|---|
| Tiiny Meeting | `windows-x86-64`, `windows-arm`, `darwin-arm64` | Proprietary | none (no public Linux build) |
| opencode | `darwin-arm64`, `windows-x86-64` | MIT | install upstream Linux build, point it at the device's [OpenAI-compatible API](network.md) |
| HermesAgent | `windows-x86-64`, `darwin-*` | MIT | install upstream Linux build (Nous Research), same API endpoint |
| OpenClaw | `darwin-*`, `windows-x86-64` | MIT | install upstream Linux build, same API endpoint |

The store has **no `linux` platform entry** for these four: the install
button has nothing to download. The three MIT-licensed ones are ordinary
open-source tools that talk to an OpenAI-compatible endpoint — the device
already exposes one (`openai.api.tiiny`), so the agent works on Linux when
installed outside the store. Tiiny Meeting is the only hard loss (proprietary,
no Linux build).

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
