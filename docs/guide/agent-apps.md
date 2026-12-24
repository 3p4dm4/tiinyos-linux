# Agent apps in their own window

The agent store installs web apps on the Pocket (for example Daily Mail,
DeepSeek Harness, Odysseus, OpenHands). The store's **Open** shows them in a
browser tab, on every system. On Linux the tray's **Agent apps** menu opens
each one in its own window, with no browser around it, and starts it on the
Pocket when it is stopped; switched on, **Open web agents in their own window**
makes the store's **Open** use that window too.

![DeepSeek Harness, started from its window, running in a window of its own titled with the app's name](../assets/guide/agent-window-app.png)

## What you see

**tray › Agent apps**: one entry per app installed on the Pocket:
`● Name` when it is running, `○ Name — stopped` (or its other status) when it is
not, and **Refresh list** at the bottom. The list refreshes itself every minute.

**The app window**: the app itself, titled "*Name* — TiinyOS", with no address
bar or tabs. Each app has its own session, so a sign-in inside one app stays
with that app.

When the app does not answer, the window shows a short page instead of an error:

![The page shown for a stopped app: "odysseus is installed on the Pocket but not running", with Start odysseus and Retry](../assets/guide/agent-window-start.png)

- *"Name is installed on the Pocket but not running."* with **Start *Name*** and **Retry**;
- *"The name … .agent.tiiny.local is not set on this PC: open Device › Connection
  and Apply."* with **Retry**.

## What you can do

- Click an app in **tray › Agent apps**: its window opens. Clicking it again
  brings the open window to the front instead of opening a second one.
- **Start *Name***: asks the Pocket to start the app. The page says *"Starting
  Name on the Pocket…"*, waits until the Pocket reports it running and its page
  answers (up to 90 seconds), then opens it. If the Pocket refuses, the page says
  why, with **Start** and **Retry** again.
- **Retry**: tries to load the app again.
- Inside the window, links within the same app stay in the window; a link to
  another website opens in your default browser; anything else is blocked.
- **Refresh list**: reads the list from the Pocket now.
- **Open web agents in their own window** (at the bottom of the menu, off at
  first): when ticked, **Open** on a web agent in the agent store opens it in
  its own window instead of a browser tab. Untick it to go back to the browser.
  If the window cannot open, the browser opens as before.

## Why it helps

- The agent store's apps work on Linux as desktop apps, like on the other systems.
- A stopped app is one click from running, without going back to the store.
- Separate sessions per app keep sign-ins apart.

## Good to know

- Signed out, or with no app installed, the menu shows *"No agent apps (sign in,
  then Refresh list)"*.
- Each app needs its name in `/etc/hosts`: [Device › Connection](device-connection.md)
  adds the names of the installed apps with **Apply**.
- A started app keeps using the Pocket's memory: stop it from the agent store
  when you need the memory back.
- Verified on a real Pocket on 2026-12-09: DeepSeek Harness went from stopped to
  running in about 6 seconds with **Start** and opened in its window.
