# Tray menu, activity indicator and Floating Ball

Where the extra windows open from, and how to tell at a glance what the Pocket
is doing. The official app does not show when the Pocket is busy; on Linux the
Floating Ball and the tray icon do.

![The Floating Ball with its green dot and the tooltip "Idle · 3 model(s) in memory"](../assets/floating-ball-activity.png)

## What you see

**The tray menu** (the TiinyOS icon in the system tray) has, next to the
official entries:

- **Device**: the [Device window](device-status.md) (Status, Models, Usage,
  Power, Connection);
- **Control Panel**: the [community Control Panel](control-panel.md) in its own window;
- **Agent apps**: the [agent store's web apps](agent-apps.md), one window each.

**The activity indicator**: a dot on the top right of the Floating Ball, and the
tray tooltip, show one state. The Pocket is asked every 5 seconds.

| State | When | Floating Ball | Tray tooltip, for example |
|---|---|---|---|
| Downloading, updating | a model is being downloaded, updated or restored | amber badge with an arrow down, a ring pulsing around it | `TiinyOS — Updating <model> · step 2 of 4` |
| Loading | a model is being loaded into memory | orange dot, pulsing | `TiinyOS — Loading <model> · 70%` |
| Working, model known | the Pocket reports a request on a model | amber badge with the icon of the work (text, picture, camera, speaker, microphone, music note, magnifier), a ring pulsing around it | `TiinyOS — Generating image · Z-Image-Turbo · NPU 100%` |
| Working | the NPU is at 25% or more, no model reported | orange dot, pulsing | `TiinyOS — Working · NPU 63%` |
| Idle | the Pocket answers, nothing of the above | green dot, while the cursor is on the ball | `TiinyOS — Idle · 2 model(s) in memory` |
| Unreachable | the Pocket does not answer | as Idle; only the text tells them apart | `TiinyOS — Device unreachable` |

![The Floating Ball while Z-Image-Turbo generates an image: an amber badge with a picture icon](../assets/floating-ball-working.png)

The icon says what the busy model does: lines of text for chat and text models,
a picture for images, a camera for video, a speaker for speech, a microphone
for transcription, a music note for music, a magnifier for the vault, an arrow
down while model files are downloaded, updated or restored (a model at work
during an update is still named in the tooltip). The full
list is in [Activity at a glance](../features/activity.md).

## What you can do

- Hover the Floating Ball, or the tray icon, to read the state.
- Open **Device**, **Control Panel** or an app from **Agent apps** in the tray menu.
- The Device window also opens without the TiinyOS app: **Tiiny Device** in the
  applications menu.

## Why it helps

- A long download or a model loading is visible without opening anything.
- *Working* explains why a reply is slow: the Pocket answers one request at a time.
- *Device unreachable* says at once that the problem is the connection, not the app.

## Good to know

- The indicator only reads from the Pocket; it changes nothing.
- On TiinyOS 1.0.3 this project also shapes the Floating Ball's window to the
  ball, so clicks next to it reach the window underneath; TiinyOS 1.1.x does
  that by itself.
