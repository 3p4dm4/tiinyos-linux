# Device › Status

The Status tab shows what the Pocket is doing right now: how busy it is, which
models are in memory, what is running, and how fast a model answers. It answers
"is the device working, and how well?" without opening a terminal.

![Device › Status: six gauges (CPU, RAM, NPU load, NPU memory, disk, NPU state), the In memory table with four models, Tasks and Activity log](../assets/guide/device-status.png)

## What you see

**The strip under the tabs** (on every tab): whether the Pocket is
**Reachable**, when it was last read and how often (every 5 s), what it is
doing now (for example *idle*), and **Details**, which brings you back here.

**Gauges**: CPU, RAM, NPU load, NPU memory, disk, and the NPU state (for
example *ready*). Each has the number, what it is out of, and a thin bar.

**Right now**: requests in flight and loads in progress. The device answers one
request at a time, so a second request waits for the first.

**In memory**: the models loaded in the NPU memory now: context size, what each
is for (*chat*, *asr*, *speech*, *text-to-image*…), whether it is busy or idle,
when it was last used, its share of the NPU, and its last benchmark.

**Tasks**: work in progress on the device or on this PC (a restore after a
power cut, a model update), with progress, start time and time left.

**Activity log**: today's events, newest first, kept 7 days on this PC.

**Benchmark runs**: the results of the benchmarks run in this session: time to
first token, total time and tokens per second.

## What you can do

- **Unload** (In memory): frees the NPU memory that model uses. It does not
  ask first; the model stays on the disk and can be loaded again.
- **Benchmark** (In memory, chat, decision and embedding models only): a short,
  fixed test. Chat streams 256 tokens, decision answers 3 typed questions in one
  pass, embedding encodes a fixed text. The result appears in *Benchmark runs*
  and in the model's row.
- **Stop** (Tasks, or In memory while a model is loading): stops that task or load.
- **Details** next to a restore task: opens Device › Power, where the restore is set.
- **Theme** (top right): cycles *system*, *light* and *dark*.

## Why it helps

- At a glance: is the Pocket answering, is it busy, and is the NPU memory full.
- Measured speed of a model in tokens per second, on this device, in one click.
- What the PC is doing for the device (restores, updates) is visible and stoppable.

## Good to know

- Everything is read from the Pocket every 5 s; nothing on this tab changes the
  device except Unload, Benchmark and Stop.
- Image, video and voice models have no benchmark yet.
- The window also runs on its own as **Tiiny Device** (applications menu),
  without the TiinyOS app.
