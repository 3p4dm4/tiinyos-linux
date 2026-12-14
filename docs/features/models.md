# Models: store, downloads, load and import

> **You manage every model on the Pocket from one tab, and you see what a load would push out of memory before anything happens.**

`Stable` · since 0.6.0 (model updates since 0.4.0) · for anyone who loads, downloads or swaps models on the Pocket

<p align="center"><img src="../assets/guide/device-models-room.png" alt="Make room for Arete-27B-Turbo? It needs 26.8 GB, 22.0 GB is free; the Pocket will unload Whisper-large-v3-turbo and VoxCPM2" width="720"/></p>

## Why it is useful

- Before this, the TiinyOS app was the only way to load a model, and it did not say what would leave memory to make room.
- Each model shows the NPU memory it needs once loaded, and whether it fits now. That decides what fits, not the size on disk.
- A long download is visible from any tab, with its percentage, and can be cancelled.
- A Hugging Face link is checked by the Pocket before anything is downloaded.

## How to use it

Open **tray › Device › Models** (or **Tiiny Device** from the applications menu). Three sub-tabs: **On the Pocket**, **Store**, **Import from Hugging Face**.

1. **Load with a fit check.** On a model *On disk*, press **Load**.
   - If it fits, it loads at once; the row shows progress and moves to *In memory*.
   - If it does not fit, the Pocket is asked first which models it would unload. A dialog names them with the memory each one frees. **Unload and load** goes ahead; **Cancel** (the default) changes nothing.
   - **Unload** frees memory; the model stays on disk. **Stop** halts a load. A refused load keeps the Pocket's reason on the row, with **Try again**.
2. **Download from the store.** In **Store**, search or pick a **Type**, then **Download**. Progress shows in the row and keeps going if you close the window. Download is disabled when the Pocket lacks the space.
   - While a model downloads, **On the Pocket** shows it in its own **Downloading** group at the top, with bar, percentage and **Cancel**. The bar above the sub-tabs names every download with its percentage, from any tab. Under 10% the percentage has one decimal.
   - **Cancel** asks first; what was downloaded so far is deleted.
3. **Delete.** **···** › **Delete…** asks first, says how much space it frees and whether the store has it again. Not available for a model in memory (*Unload it first*).
4. **Update.** When Tiiny has a newer version, the Version column shows an orange *→ date*. **···** › **Update to** *version* (or **Update all**) asks first and lists the steps: unload if in memory, delete the old version, download the new one, load it again if it was loaded. Each step is written down before it starts, so after a power cut it continues from the same step.
5. **Import from Hugging Face.** Paste a link such as `https://huggingface.co/owner/model` and press **Check**. The Pocket answers either **The Pocket can import it** (with space needed and free; **Import** asks once more, then **Pause**, **Resume**, **Cancel** in the Imports list) or **Not importable now** with its reason. When the reason is a missing base model, a button downloads that base model first.

Keyboard: **/** jumps to the filter or search box; arrow keys move between sub-tabs; **Escape** closes a dialog or the ··· menu.

## What was verified

| What | How | When | Result |
|---|---|---|---|
| Load and unload from the row | Real Pocket (guide › Device › Models; CHANGELOG 0.6.0) | 2026-12-10 | OmniVoice loaded in 8 s and unloaded again |
| Make-room dialog | Real Pocket, the Pocket's own answer, cancelled (guide › Device › Models) | 2026-12-10 | Dialog named the models to unload |
| Download, cancel, delete | Real Pocket, a 263 MB model (docs/FEATURES.md §5; CHANGELOG 0.6.0) | 2026-12-09 | Downloaded, cancelled, deleted; each delete and cancel asked first; a model in memory had no Delete |
| Downloading group with percentage | Seen live while two 35B models downloaded (maintainer observation, PR #40) | 2026-12-11 | Group and percentages shown |
| Hugging Face check | Real Pocket, three outcomes: supported, base model missing, not supported (docs/FEATURES.md §5) | 2026-12-09 | All three answers shown |
| Load, fit dialog, refusal, store order, delete, import reason in the window | `tests/js/boot_smoke.test.js` (Models › Load, Store, On the Pocket, Import) | CI | Passing |
| Fit plan, load, unload, timeouts, NPU full | `tests/js/models.test.js`, `tests/js/care_wiring.test.js` (`m3:device:fit`) against a simulated Pocket | CI | Passing |
| Store protocol: catalog, download, delete refused in memory, link check, import, jobs, icons | `tests/js/store.test.js` | CI | Passing |
| Updates: steps journaled, resume after a power cut mid-download, update all one at a time | `tests/js/care_updates.test.js` | CI | Passing |

**Not verified yet:** a full Hugging Face import (it downloads tens of gigabytes). A model update on a real Pocket is not recorded in the test report or changelog; it is covered against a simulated Pocket only.

## Show it in a demo

1. Open **Device › Models › On the Pocket**. Hover a model on disk: the bar on top previews the memory it needs and says whether it fits.
2. Press **Load** on a model that does not fit. The dialog names what the Pocket would unload. Press **Cancel**: nothing changed.
3. Open **Store**, search a small model and press **Download**. Go back to **On the Pocket**: it sits in the *Downloading* group with its percentage.
4. Press **Cancel** on that download and confirm.
5. Open **Import from Hugging Face**, paste a link and press **Check**: the Pocket gives its answer. Do not start a full import during a demo.

## Limits

- Hugging Face repositories that need a token (gated) cannot be imported from here yet; use the official app.
- Which models leave memory is the Pocket's choice; the window only shows it and asks you.
- The Pocket counts NPU memory in whole percents; the window turns them into GB (a model under 1% shows *< 0.5 GB*).
- Benchmark exists only for chat, decision and embedding models.
- A model the Pocket will not import can be converted outside TiinyOS with Tiiny's toolkit (experimental): [tiiny-export](../tiiny-export.md).

## More

- Guide: [Device › Models](../guide/device-models.md)
- Related: [Device window](device-window.md) · [Activity at a glance](activity.md)
- Source: [`src/m3perf/models.js`](../../src/m3perf/models.js), [`src/m3perf/store.js`](../../src/m3perf/store.js), [`src/m3_store.js`](../../src/m3_store.js), [`src/m3_models.js`](../../src/m3_models.js), [`src/m3_care.js`](../../src/m3_care.js)
