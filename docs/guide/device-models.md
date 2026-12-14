# Device › Models

Everything about the Pocket's models in one tab: what is loaded and what fits,
loading and unloading, updates, deleting, downloading from Tiiny's store, and
importing from Hugging Face.

![Models tab: the NPU memory and disk bar on top, the three sub-tabs, and the installed models with In memory first; the cursor is on d3-mini and the bar previews the 12.0 GB it needs](../assets/guide/device-models-installed.png)

## What you see

**The memory and disk bar**, always on top:

- **NPU memory**: how much of the Pocket's model memory is used and free, with
  one segment per model in memory (hover a segment for its name and size). Move
  the cursor (or the keyboard focus) onto a model that is not loaded and the bar
  previews it with a dashed outline: *"d3-mini needs 12.0 GB: it fits."*, or, in
  orange, that the Pocket would have to unload something to make room.
- **Disk**: free space on the Pocket, and how much the installed models take.

**Three sub-tabs**, each with its count: **On the Pocket**, **Store**,
**Import from Hugging Face**. The window remembers the last one you used.

**On the Pocket**: every installed model, in two groups: **In memory** first,
then **On disk**. Each row shows:

| Column | What it says |
|---|---|
| Model | icon and name |
| Type | what it is for: *chat*, *asr*, *speech*, *text-to-image*, *decision*… |
| Size | space on the Pocket's disk |
| Memory | NPU memory it takes once loaded: this decides what fits, not the size |
| Version | the installed version; an orange *→ date* when Tiiny has a newer one |
| Status | *In memory*; *On disk* with *fits* or *needs room*; *Loading 42%*, *Unloading…*, *Downloading 61%*, *Updating*; *Failed* with the Pocket's reason under the name |

Above the table: a **filter** box, the buttons **All**, **In memory**, **On disk**
(and **Update available** when there is one), each with its count, and a **Type**
choice.

## What you can do

- **Sort**: click a column header; click again to reverse. The arrow shows the
  active column, and the window remembers your choice. In memory stays on top.
- **Load** (a model on disk):
  - when it fits, it starts at once; the row shows the progress and moves to
    *In memory* when the Pocket says it is ready;
  - when it does not fit, the Pocket is asked first which models it would
    unload, and a dialog names them with the memory each one frees.
    **Unload and load** goes ahead; **Cancel** (the default) changes nothing.
    Unloaded models stay on the disk: you can load them again later.

  ![Make room for Arete-27B-Turbo? It needs 26.8 GB, 22.0 GB is free; the Pocket will unload Whisper-large-v3-turbo and VoxCPM2](../assets/guide/device-models-room.png)

- **Unload** (a model in memory), and **Stop** while a model is loading.
- **Try again** on a model that failed to load; the reason stays on the row
  until then.
- **···** on each row holds the less frequent actions:
  - **Update to** *version* when Tiiny has a newer one (and **Update all** above
    the table when two or more do): asks first and lists the steps: unload if it
    is in memory, delete the old version, download the new one, load it again if
    it was loaded. Each step is written down before it starts, so after a power
    cut it continues from the same step;
  - **Benchmark** for a model in memory (chat, decision and embedding models):
    the result, in tokens per second, appears next to *In memory*;
  - **Delete…**: asks first, saying how much space it frees and whether the
    model can be downloaded again from the store. Not available for a model in
    memory (*Unload it first*).

  ![The Delete confirmation for OmniVoice: it frees 1.6 GB, it can be downloaded again from the store](../assets/guide/device-models-delete.png)

- **Store**: Tiiny's store as the Pocket lists it, showing only what is not on
  the Pocket (**Show installed** adds the rest). **Search**, a **Type** choice,
  and sortable columns, most downloaded first by default; a download in progress
  always stays on top. **Download** shows the progress in the row and keeps going
  if you close the window; it is disabled when the Pocket lacks the space.
  **Cancel** asks first: what was downloaded so far is deleted.

  ![The Store sub-tab: search, type, and one row per model with description, type, size, parameters, downloads and Download](../assets/guide/device-models-store.png)

- **Import from Hugging Face**: paste a link such as
  `https://huggingface.co/owner/model` and press **Check**. The Pocket reads the
  model card and answers:
  - **The Pocket can import it**, with the space it needs and the space free;
    **Import** asks once more and starts it; the **Imports** list then offers
    **Pause**, **Resume** and **Cancel**;
  - **Not importable now**, with the Pocket's reason. When the reason is a
    missing base model, a button downloads that base model first; check the link
    again when it is done.

  ![Import: the Pocket says the base model Qwen3-4B-Instruct-2507 is missing and offers to download it first](../assets/guide/device-models-import.png)

  A model the Pocket will not import can still be converted on your PC with Tiiny's
  toolkit, outside TiinyOS: see [Converting your own models](../tiiny-export.md)
  (experimental).

- **Keyboard**: **/** jumps to the filter or search box of the sub-tab you are
  in; the arrow keys move between the sub-tabs; **Escape** closes a dialog or
  the ··· menu.

## Why it helps

- You choose what to load knowing what it needs and what is free, before
  clicking, and nothing leaves memory without you seeing its name first.
- 27 installed models and over 100 in the store stay manageable: sort, filter,
  counts.
- The whole life of a model in one place, without the official app or a terminal.
- A Hugging Face link is checked by the Pocket before any download.

## Good to know

- The Pocket counts NPU memory in whole percents; the window turns them into GB
  using the Pocket's total (47.9 GB on the one tested). A model under 1% shows
  *< 0.5 GB*.
- Which models leave memory is the Pocket's choice; the window only shows it
  and asks you.
- Status › Right now still shows what is in memory with live activity (answering,
  idle, last used); both tabs can unload.
- Hugging Face repositories that need a token (gated) cannot be imported from
  here yet; use the official app.
- Verified on a real Pocket on 2026-12-10: OmniVoice loaded from this tab in
  8 seconds and unloaded again; the make-room dialog with the Pocket's own answer
  (cancelled); download, cancel and delete of a 263 MB model and the Hugging
  Face check in its three answers (2026-12-09). A full import was not run: it
  downloads tens of gigabytes.
