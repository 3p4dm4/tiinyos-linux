# Recovers after a power cut

> **After a power cut, the models you chose are loaded back onto the Pocket without you doing anything.**

`Stable` · since 0.4.0 · for anyone who keeps models loaded on the Pocket, and for booth demos

<p align="center"><img src="../assets/guide/device-power.png" alt="Device › Power: Power on automatically checked, the three reload choices, and the Keep loaded table" width="720"/></p>

## Why it is useful

- After a power cut the Pocket comes back with nothing in memory. You no longer have to load each model again by hand.
- You decide what comes back: nothing, only the models you marked *Keep loaded*, or everything that was in memory before.
- It never pushes a model out to make room. A model that no longer fits is reported, not forced in.
- A model update cut short by an outage, or by closing the app, resumes where it stopped.

## How to use it

1. Open **tray › Device** (or **Tiiny Device** from the applications menu), then the **Power** tab.
2. Tick **Power on automatically**. This is a setting stored on the Pocket: it switches on by itself when power returns. Without it the Pocket stays off until someone presses its button.
3. Under **Reload missing models from this PC**, pick one:
   - **Nothing**
   - **Models marked Keep loaded**, then tick **Keep loaded** for the models that matter
   - **Everything that was in memory**
4. Keep TiinyOS (or the *Tiiny Device* window) open on this PC. The reload is done by this PC, not by the Pocket.
5. For recovery with nobody at the desk, also switch on [automatic unlock](automatic-unlock.md). After a restart the Pocket locks its data until its password is typed, and until then the models cannot be loaded.

How it works:

- The care engine asks the Pocket every 5 seconds. No answer for more than 15 seconds, then an answer again, counts as an outage.
- Each outage is recorded with what was in memory before and what came back on its own. Only what is still missing is loaded, one model at a time, in the order they were last loaded.
- Outages stay listed for 30 days in **Device › Power › Outages seen from this PC** (`~/.config/tiinyos-linux/care-log.jsonl`).
- While a restore runs, **Device › Power › Restore in progress** shows each model, with **Stop**. The tray tooltip and the Floating Ball dot show it too.
- Model updates are written to a journal before each step (unload, delete, download, reload), so they resume after a power cut or an app restart.
- If the TiinyOS app and the standalone Device window both run, only one of them restores (`~/.config/tiinyos-linux/engine.lock`).

## What was verified

| What | How | When | Result |
|---|---|---|---|
| Outage detection | `tests/js/care_engine.test.js` against the simulated Pocket (`tests/fake_pocket.py`) | 0.4.0 | no answer, then an answer, gives an outage record |
| Reload policies *all*, *kept*, *off* | `tests/js/care_engine.test.js` | 0.4.0 | only missing models loaded, in load order; *off* loads nothing |
| Never evicts | `tests/js/care_engine.test.js` ("a model that does not fit is reported, never evicts anything") | 0.4.0 | passes |
| Power on after a cut setting | `tests/js/care_engine.test.js` (`ac_power`); address fixed for device OS 0.1.58 (CHANGELOG 0.5.0) | 0.4.0, 0.5.0 | passes |
| Updates resume after a cut | `tests/js/care_updates.test.js` ("power cut mid-download … the update resumes from step 3 and finishes") | 0.4.0 | passes |
| Only one engine restores | `tests/js/care_lock.test.js` | 0.4.0 | passes |
| Outage history kept 30 days | CHANGELOG 0.5.0, Fixed | 0.5.0 | records read from `care-log.jsonl` |

**Not verified yet:** a restore after a real power cut on a real Pocket has not been timed. Everything above was tested against a simulated Pocket (README, *What is verified*; `docs/guide/device-power.md`).

## Show it in a demo

Rehearse it once on the day with a stopwatch: the Pocket has to boot and unlock its data before any model comes back.

1. Before the visitor arrives: **Device › Power** has **Power on automatically** ticked and the reload set to **Models marked Keep loaded**, with a chat model marked. Automatic unlock is on, or you are ready to type the password.
2. Show **Device › Status**: the models in memory.
3. Unplug the Pocket's power, count a few seconds, plug it back. The status strip shows the Pocket unreachable.
4. When it answers again, the models reload one by one in **Device › Power › Restore in progress**; the Floating Ball dot shows it.
5. Open **Outages seen from this PC**: the outage just made, with how long it lasted and what the restore did.

## Limits

- TiinyOS or the *Tiiny Device* window must be open on this PC. With the PC off, nothing is reloaded.
- After a restart the Pocket locks its data. Without [automatic unlock](automatic-unlock.md), someone has to type the password before models can come back.
- A model that no longer fits is reported, not loaded. Nothing is unloaded to make room.
- The engine makes only restore and update tasks. There is no per-model skip in a running restore: **Stop** stops after the current step.
- Not yet timed on a real Pocket.

## More

- Guide page: [Device › Power](../guide/device-power.md)
- Feature notes: [FEATURES.md, Device care after a power cut](../FEATURES.md)
- Booth script: [DEMO.md](../DEMO.md)
- Source: [`src/m3_care.js`](../../src/m3_care.js), [`src/m3_care_store.js`](../../src/m3_care_store.js), [`src/m3_models.js`](../../src/m3_models.js)
- Tests: [`tests/js/care_engine.test.js`](../../tests/js/care_engine.test.js), [`tests/js/care_updates.test.js`](../../tests/js/care_updates.test.js), [`tests/fake_pocket.py`](../../tests/fake_pocket.py)
