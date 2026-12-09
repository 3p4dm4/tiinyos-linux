# Device › Models

What is on the Pocket's disk, and everything you do with it: update, delete,
download new models from Tiiny's store, import a model from Hugging Face. What
is in memory right now is managed in [Status](device-status.md).

![Installed on device: one row per model with its icon, size, use, version, status and a Delete button; VoxCPM2 is in memory and has no Delete](../assets/guide/device-models-installed.png)

## What you see

**Installed on device**: one row per model on the disk, with its icon, size,
what it is for (*chat*, *asr*, *speech*…), version and status (*Installed*,
*In memory*, *Downloading* with a progress bar, *Updating*).

**Model store**: Tiiny's store as the Pocket lists it, showing only what is not
on the device yet. At the top, the free space on the Pocket, a **Search** box, a
**Type** filter and **Show installed**. Each row: icon, name (*trending* when the
store marks it), a one-line description (the full text on hover), type, size,
parameters, and **Download**.

![Model store: search, type filter, free space, and one row per model with a Download button](../assets/guide/device-models-store.png)

**Import from Hugging Face**: a **Model link** box, **Check**, the Pocket's
verdict, and the **Imports** list while an import runs.

![Import from Hugging Face: the Pocket says the base model is missing and offers to download it first](../assets/guide/device-models-import.png)

## What you can do

- **Delete** (installed row): asks first, saying how much space it frees and
  whether the model can be downloaded again from the store (a model that is not
  in the store has to be imported again). Nothing is deleted before you confirm.

  ![The Delete confirmation: model name, space freed, Cancel and Delete](../assets/guide/device-models-delete.png)

- **Update** (installed row, when Tiiny has a newer version) and **Update all**
  (when two or more have one): asks first and lists the steps: unload if it is
  in memory, delete the old version, download the new one, load it again if it
  was loaded. Models update one at a time; each step is written down before it
  starts, so after a power cut it continues from the same step.
- **Download** (store row): the Pocket downloads the model; the row shows a
  progress bar and the percentage, and the model moves to *Installed on device*
  when it is done. The download continues if you close the window. The button
  is disabled when the Pocket does not have enough free space.
- **Cancel** (a downloading row): asks first; what was downloaded so far is deleted.
- **Check** (Import from Hugging Face): paste a link such as
  `https://huggingface.co/owner/model`. The Pocket reads the model card and
  answers:
  - **The Pocket can import it**, with the space it needs and the space free;
    then **Import** asks once more and starts it;
  - **Not importable now**, with the Pocket's reason. When the reason is a
    missing base model, a button downloads that base model first; check the link
    again when it is done.
- **Imports** list: **Pause**, **Resume** and **Cancel** while an import runs;
  **Remove from list** for a failed or cancelled one.

## Why it helps

- The whole life of a model in one place, without the official app or a terminal.
- You see the size and the free space before downloading anything.
- A Hugging Face link is checked by the Pocket before any download, and when it
  cannot be imported you are told why, or what to download first.
- Updates survive a power cut.

## Good to know

- A model in memory has no Delete: unload it first in Status › Right now.
- Every delete and cancel asks first.
- The Pocket imports variants (fine-tunes) of models it already runs; other
  models get a "not supported" answer with the reason.
- Hugging Face repositories that need a token (gated) cannot be imported from
  here yet; use the official app.
- Verified on a real Pocket on 2026-12-09: download, cancel and delete of a
  263 MB model from this screen, and the Hugging Face check in its three answers
  (supported, base model missing, not supported). A full import was not run: it
  downloads tens of gigabytes.
