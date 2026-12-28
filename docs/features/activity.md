# Activity at a glance

> **You can tell whether the Pocket is downloading, loading, working, idle or unreachable without opening anything, and while it works, which model is busy and on what: text, an image, a video, speech, a transcription, music or the vault.**

`Stable` · since 0.2.0 (model and kind of work since 0.8.0) · for anyone who wonders why a reply is slow or whether the Pocket is still there

<p align="center"><img src="../assets/floating-ball-activity.png" alt="Floating Ball with a green dot and the tooltip 'Idle · 3 model(s) in memory'" width="375"/>
&nbsp;&nbsp;<img src="../assets/floating-ball-working.png" alt="Floating Ball while Z-Image-Turbo generates an image: an amber badge with a picture icon on the top right of the ball" width="140"/></p>

## Why it is useful

- The official app does not show when the Pocket is busy, on any system.
- A long download or a model loading is visible from the tray, with its percentage.
- *Working* explains a slow reply: the Pocket answers one request at a time.
- *Device unreachable* says at once that the problem is the connection, not the app.

## How to use it

Nothing to switch on: it starts with the TiinyOS app.

1. Hover the **Floating Ball** or the **tray icon** to read the state.
2. Read the dot, or the badge, on the top right of the Floating Ball:

| State | When | Floating Ball | Tray tooltip, for example |
|---|---|---|---|
| Downloading, updating, restoring | a model is being downloaded, or Device › Models is updating or restoring one | amber badge with an arrow down into a tray, a ring pulsing around it | `TiinyOS — Updating <model> · step 2 of 4` |
| Loading | a model is being loaded into memory | orange dot, pulsing | `TiinyOS — Loading <model> · 70%` |
| Working, model known | the Pocket reports a request in flight on a model | amber badge with the icon of the kind of work, a ring pulsing around it | `TiinyOS — Generating image · Z-Image-Turbo · NPU 100%` |
| Working | NPU utilization at 25% or more, no model reported | orange dot, pulsing | `TiinyOS — Working · NPU 63%` |
| Idle | the Pocket answers, nothing of the above | green dot, only while the cursor is on the ball | `TiinyOS — Idle · 2 model(s) in memory` |
| Unreachable | the Pocket does not answer | as Idle; only the text tells them apart | `TiinyOS — Device unreachable` |

The icon comes from the store type of the model the Pocket reports as busy (the NPU status lists each model's requests in flight):

| Icon | Kind of work (tooltip verb) | Store types |
|---|---|---|
| lines of text | text (*Writing*) | Text Generation, Image-Text-to-Text, Text Classification |
| picture | image (*Generating image*) | Text-to-Image |
| camera | video (*Generating video*) | Text-to-Video |
| speaker | speech out (*Speaking*) | Text-to-Speech |
| microphone | speech in (*Transcribing*) | ASR |
| music note | music (*Making music*) | Music Generation |
| magnifier | vault (*Embedding*) | Text Embedding |
| arrow down into a tray | moving model files (*Downloading*, *Updating*, *Restoring*) | — (a download, update or restore) |

When two models work at once, the tooltip names both and the icon is the first one's. During a download, update or restore, a model at work is still shown: the tooltip names both (*Updating MiniMax · step 2 of 4 + Transcribing · Whisper-large-v3-turbo*) and the icon is the working model's. A type not in the table shows the plain dot with *Working · model*.

The Pocket is asked every 5 seconds, with read-only requests (NPU status, the model list, the models in memory). The indicator changes nothing on the device. While a restore after a power cut or a model update runs, that task's line is shown instead.

**Floating Ball on Linux.** The ball lives in a larger transparent window. On TiinyOS 1.0.3 this project shapes that window to the ball, so only the ball takes clicks and clicks next to it reach the window underneath (`src/m3_ballshape.js`). TiinyOS 1.1.x shapes the ball window itself, so the patch is applied only to 1.0.3.

## What was verified

| What | How | When | Result |
|---|---|---|---|
| States on a live device | Observed on a real Pocket (docs/FEATURES.md §6) | not dated | States shown |
| Running on TiinyOS 1.1.2 | Real install (docs/FEATURES.md §6) | 2026-12-09 | Running |
| Idle state on screen | Screenshot `docs/assets/floating-ball-activity.png` | — | Green dot, "Idle · 3 model(s) in memory" |
| Busy model and kind on screen | Real Pocket while Z-Image-Turbo generated (NPU status: 1 request, modality `image`); window capture `docs/assets/floating-ball-working.png` | 2026-12-24 | Amber badge with the picture icon |
| Kind of every store type on the device, busy-model reading, labels, icon drawn without injected HTML/styles | `tests/js/activity.test.js` (the NPU status shape observed on the device) | CI | Passing |
| A running care task wins on the tray; without one, the raw state returns | `tests/js/care_wiring.test.js` against a simulated Pocket | CI | Passing |
| The indicator is wired into the tray at install | `tests/test_patches.py` | CI | Passing |
| Click-through Floating Ball on 1.0.3 | docs/FEATURES.md §7, docs/TROUBLESHOOTING.md (click next to the ball, the window below reacts) | 0.3.0 | Window shaped to the ball |

**Not verified yet:** on a real Pocket only the image icon was seen on screen; the other icons, including the download arrow, are covered by the tests only. The tooltip with the model's name was not captured on screen. No dated record of each of the other states observed on a real Pocket.

## Show it in a demo

1. Point at the Floating Ball, hover it: green dot, "Idle · n model(s) in memory".
2. Send a chat message to a model on the Pocket. While it generates, an amber badge with the text icon appears and a ring pulses around it; hover: "Writing · *model* · NPU nn%". Ask for an image (Z-Image-Turbo, FLUX.2): the icon becomes a picture.
3. Hover the tray icon: the same line, starting with `TiinyOS —`.
4. Optional: start a download or an update in **Device › Models**; the badge shows the arrow and the tooltip "Downloading <model> · nn%" or "Updating <model> · step n of m".
5. On TiinyOS 1.0.3 only: click right next to the ball; the window below reacts.

## Limits

- Idle and Unreachable look the same on the ball; only the tooltip text tells them apart.
- The state can be up to 5 seconds old.
- It needs the TiinyOS app running; the standalone Tiiny Device window has its own status strip instead.
- The click-through patch applies to TiinyOS 1.0.3 only (1.1.x does it itself).
- X11 only today (XWayland works).

## More

- Guide: [Tray, activity indicator and Floating Ball](../guide/tray-and-activity.md)
- [README › Activity at a glance](../../README.md#activity-at-a-glance) · [Troubleshooting](../TROUBLESHOOTING.md)
- Related: [Device window](device-window.md) · [Models](models.md)
- Tests: [`tests/js/activity.test.js`](../../tests/js/activity.test.js)
- Source: [`src/m3_activity.js`](../../src/m3_activity.js) (`classify()`, `kindOf()`, `activeModels()`), [`src/m3_ballshape.js`](../../src/m3_ballshape.js), [`tools/patch_activity.py`](../../tools/patch_activity.py)
