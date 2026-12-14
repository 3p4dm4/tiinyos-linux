# Device window

> **One window shows what the Pocket is doing, what it used, what happens after a power cut and whether every device name answers, with or without the TiinyOS app.**

`Stable` · since 0.4.0 (as the Performance window since 0.1.0) · for anyone who wants to see and manage the Pocket

<p align="center"><img src="../assets/guide/device-status.png" alt="Device window, Status tab: CPU, RAM, NPU load, NPU memory and disk of the Pocket, and the four models in memory with an Unload button each" width="720"/></p>

## Why it is useful

- The official app does not show device health, per-app token usage, or what happens after a power cut. Here it is in one place.
- "Is the Pocket answering, is it busy, is the NPU memory full?" is answered without a terminal.
- A one-click benchmark gives the speed of a model in tokens per second, on this device.
- It also runs on its own, as **Tiiny Device**, when you do not want the full TiinyOS app open.

## How to use it

1. Open it from **tray › Device**, or from **Tiiny Device** in the applications menu (it runs without the TiinyOS app). From a terminal:

   ```bash
   standalone/launch.sh device     # from this repo; --list shows the available tools
   ```

2. A strip on top of every tab shows whether the Pocket is **Reachable**, when it was last read (every 5 s), and what it is doing now.
3. Pick a tab:

| Tab | What you can do |
|---|---|
| **Status** | See CPU, RAM, NPU load, NPU memory, disk and NPU state live. See the models in memory and what each is doing. **Unload**, **Benchmark** (chat, decision and embedding models) or **Stop** a task. Read the activity log: today's events, kept 7 days on this PC. |
| **Models** | Load, unload, update, delete, download from the store, import from Hugging Face. See [Models](models.md). |
| **Usage** | Tokens per day by model as a stacked chart and a table, for any week; **By model** and **By app** tables. Requests without the app's name count as **API clients (default)**. |
| **Power** | **Power on automatically** after a cut (a setting on the Pocket), which models this PC reloads (Nothing, Models marked Keep loaded, Everything that was in memory), restore progress, and the outages of the last 30 days. |
| **Connection** | **Check connection** tests the 14 device names and the agent-app names; the `/etc/hosts` block can be previewed, applied, moved to another IP or removed from here. |

The arrow keys move between the five tabs. **Theme** (top right) cycles system, light and dark. Everything on Status is read from the Pocket every 5 s; only Unload, Benchmark and Stop change anything.

If the TiinyOS app and the Tiiny Device window both run, only one of them restores and updates models (`~/.config/tiinyos-linux/engine.lock`).

## What was verified

| What | How | When | Result |
|---|---|---|---|
| The window on a real Pocket | Screenshots in `docs/guide/` taken from a real Pocket, device OS 0.1.58, TiinyOS 1.1.2 (guide README) | 2026-12-09 | All five tabs rendered with live data |
| Live data with only the app signed in (no `tiiny` CLI) | TiinyOS 1.1.2 in a HOME without CLI config (CHANGELOG 0.6.0, Fixed) | 0.6.0 | Device window live |
| Window boots and each tab behaves | `tests/js/boot_smoke.test.js` (fail-soft boot, five tabs and keyboard, KPI errors, In memory actions, benchmark columns, Connection check, Usage errors) | CI | Passing |
| Formatting, usage maths, strip and power views | `tests/js/device_ui.test.js` | CI | Passing |
| CPU/RAM/NPU/disk on device OS 0.1.58 | `tests/js/sysstatus.test.js` | CI | Passing |
| Connection check verdicts and the 14 names | `tests/js/netcheck.test.js` | CI | Passing |
| Engine actions (load, unload, policy, keep, power setting, update, stop) | `tests/js/care_wiring.test.js`, `tests/js/care_engine.test.js` against a simulated Pocket (`tests/fake_pocket.py`) | CI | Passing |
| Device tool manifest and standalone registry | `tests/test_manifests.py` | CI | Passing |
| Benchmark and the Performance window | TEST_REPORT step 7 (as the Performance window, TiinyOS 1.0.3) | November 2026 | Runs table shown, kept for the session |

**Not verified yet:** reloading after a real power cut has not been timed on a real Pocket (only against a simulated one; rehearse it before a demo). Image, video and voice models have no benchmark. A standalone run of **Tiiny Device** is not recorded with a date in the test report or changelog.

## Show it in a demo

1. Open **tray › Device**. The visitor sees CPU, RAM and NPU numbers moving, and the models in memory.
2. Press **Benchmark** on a chat model in memory. The visitor sees tokens per second in *Benchmark runs*.
3. Open **Usage**: tokens per day as a chart, and which app used how many.
4. Open **Connection** and press **Check connection**: every name answers.
5. Optional: close TiinyOS and open **Tiiny Device** from the applications menu: the same window, without the app.

## Limits

- Image, video and voice models have no benchmark.
- Usage per app comes from the Pocket as totals, so **By app** has no daily breakdown.
- Power-cut reload needs the TiinyOS app or Tiiny Device open on this PC, and the Pocket's "power on automatically" setting on.
- Firmware updates, backups and Wi-Fi setup are not here: **Open in Control Panel** links to the community Control Panel.
- Benchmark runs are a table kept for the session; there is no CSV export.

## More

- Guide pages: [Status](../guide/device-status.md) · [Models](../guide/device-models.md) · [Usage](../guide/device-usage.md) · [Power](../guide/device-power.md) · [Connection](../guide/device-connection.md)
- Related features: [Models](models.md) · [Activity at a glance](activity.md) · [One-command setup](setup.md)
- [Standalone tools](../../standalone/README.md) · [Tool manifest format](../framework/MANIFEST.md)
- Source: [`src/m3_performance.js`](../../src/m3_performance.js), [`src/m3perf/`](../../src/m3perf/), [`src/m3_care.js`](../../src/m3_care.js), [`src/device.tool.json`](../../src/device.tool.json)
