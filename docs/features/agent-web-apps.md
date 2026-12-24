# Agent web apps in their own window

> **Open the web apps installed on your Pocket as desktop windows, and start a stopped one with one click.**

`Stable` · since 0.6.0 · for anyone who installs web apps from the Agent Store (DeepSeek Harness, Odysseus, OpenHands, n8n and others)

<p align="center"><img src="../assets/guide/agent-window-app.png" alt="DeepSeek Harness, started from its window, running in a window of its own titled with the app's name" width="720"/></p>

## Why it is useful

- On Linux the apps' addresses (`<id>.agent.tiiny.local`) do not resolve on their own, so the browser showed "Server Not Found".
- Each app gets its own window, with no address bar or tabs, like a desktop app on macOS or Windows.
- A stopped app is one click from running, without going back to the store.
- Each app keeps its own session, so sign-ins stay apart.

## How to use it

1. Once, after signing in: **Device › Connection › Check connection**, then **Apply** under *Device names in /etc/hosts*. This adds the installed apps' names to `/etc/hosts` (one password prompt).
2. Open **tray › Agent apps**. Each app on the Pocket is listed: `● Name` when running, `○ Name — stopped` when not. The list refreshes every minute; **Refresh list** reads it now.
3. Click an app. Its window opens, titled "*Name* — TiinyOS". Clicking it again brings the open window to the front.
4. If the app is stopped, the window says *"Name is installed on the Pocket but not running."* Click **Start *Name***. The Pocket starts it; the window waits up to 90 seconds for it to answer, then opens it.
5. Inside the window, links within the app stay there; links to other websites open in your default browser.
6. Optional: tick **tray › Agent apps › Open web agents in their own window**. From then on the agent store's **Open** on a web agent (Daily Mail, for example) uses the same kind of window instead of a browser tab. Off by default; if the window cannot open, the browser opens as before. The setting is kept in `~/.config/tiinyos-linux/agents.json`.

**Also from the tray: the community Control Panel.** **tray › Control Panel** opens the [Tiiny Control Panel](https://github.com/0xStian/tiiny-control-panel) by **0xStian** (MIT licence) in a window of its own, titled "Control Panel — community, by 0xStian". It is a separate community project, not part of this repository: `./fetch_control_panel.sh` downloads the version tested with this repository (`--latest` for the newest, not tested here), and the tray opens it. Its features and issues belong to its own repository. `setup.sh --no-control-panel` skips it. Guide page: [Control Panel window](../guide/control-panel.md).

## What was verified

| What | How | When | Result |
|---|---|---|---|
| Start from the window | real Pocket, device OS 0.1.58: DeepSeek Harness, stopped → **Start** | 2026-12-09 | running in about 6 s; its own interface loaded in the window |
| App list and names | real Pocket: tray list with the 3 installed apps; name resolution and the device's answers (502 stopped, 404 unknown) | 2026-12-09 | as described |
| Window, list, fallback pages, start flow | `tests/js/agents.test.js` | 0.6.0 | passes |
| Store **Open** in our window: switch saved, off by default, browser fallback, hook wired into TiinyOS 1.1.0 and 1.1.2 | `tests/js/agents.test.js`, `tests/test_patches.py`; anchor checked in both real bundles | 2026-12-23 | passes |
| Start/stop protocol | `tests/js/webapps.test.js` | 0.6.0 | passes |
| `/etc/hosts` names for the apps | `tests/js/hosts.test.js`, `tests/test_setup_hosts.py`; checked live against a copy of `/etc/hosts` (CHANGELOG 0.6.0) | 0.6.0 | passes |
| Control Panel window from the tray | TEST_REPORT, steps 7 and 8 | 2026-11-17 | on screen, used over days |

**Not verified yet:** the store's **Open** clicked with the switch on, on screen (the hook is tested, the click was not filmed); an app opened in a regular browser tab (only the window was tried); apps other than DeepSeek Harness started from the window; the Control Panel's own features (they are its author's).

## Show it in a demo

Beforehand: **Device › Connection › Check connection**, and **Apply** if app names are missing.

1. Open **tray › Agent apps**. You see the apps on the Pocket and which ones run.
2. Click a stopped app. The window says it is not running, with **Start**.
3. Click **Start**. *"Starting Name on the Pocket…"*, then the app's own interface, in a window with no browser around it (about 6 s for DeepSeek Harness).
4. Optional: **tray › Control Panel**. Say: "a community project by 0xStian, opened here in its own window."
5. Stop the app afterwards from the Agent Store if memory is tight.

## Limits

- Each app needs its name in `/etc/hosts`. A missing one gets a page that says *open Device › Connection and Apply*.
- Signed out, or with no app installed, the menu shows *"No agent apps (sign in, then Refresh list)"*.
- A started app keeps using the Pocket's memory. Stop it from the Agent Store when you need the memory back.
- The Control Panel is maintained elsewhere; this repository pins a tested version (2c4751a) and does not fix it.

## More

- Guide pages: [Agent apps in their own window](../guide/agent-apps.md), [Device › Connection](../guide/device-connection.md), [Control Panel window](../guide/control-panel.md)
- How it works: [agent-store.md, Opening an app as a desktop window](../agent-store.md#opening-an-app-as-a-desktop-window), [network.md](../network.md)
- Desktop agents from the same store: [Desktop agents from the Agent Store](desktop-agents.md)
- Source: [`src/m3_agents.js`](../../src/m3_agents.js), [`src/m3_webapps.js`](../../src/m3_webapps.js), [`src/m3_cp.js`](../../src/m3_cp.js), [`fetch_control_panel.sh`](../../fetch_control_panel.sh)
- Tests: [`tests/js/agents.test.js`](../../tests/js/agents.test.js), [`tests/js/webapps.test.js`](../../tests/js/webapps.test.js)
