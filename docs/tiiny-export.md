# Converting your own models with tiiny-export (experimental)

> **Experimental, outside TiinyOS.** A model converted this way runs on the Pocket, but TiinyOS
> does not see it: not in the Models list, not in the memory gauge. Read
> [The invisible model](#the-invisible-model) before you use one.

[tiiny-export](https://github.com/Tiiny-AI/tiiny-export) is Tiiny's own open-source toolkit
(Apache-2.0, labelled beta). It turns a Hugging Face checkpoint into a package for the Pocket's
NPU: 4-bit weights by default, 8-bit with `--int8`, per-group settings with `--quant-groups`.
It covers 60+ model families: LLM, vision-language, embedding and reranker, OCR, image
generation (list: [docs/models](https://github.com/Tiiny-AI/tiiny-export/tree/main/docs/models)).

This project does not change tiiny-export. It gives you one script that runs it in a throw-away
container, and this page about what works and what does not yet.

## Two ways to get a model on the Pocket

| | **Import** (Device › Models) | **tiiny-export** (this page) |
|---|---|---|
| Input | a Hugging Face link | a checkpoint folder on your PC |
| Who converts | the Pocket, with Tiiny's toolkit | your PC |
| Which models | fine-tunes of base models the Pocket already runs | any family tiiny-export supports |
| In TiinyOS | yes: listed, loaded and unloaded like the others | **no** |
| How it runs | from TiinyOS and its API | Tiiny's demo scripts, over SSH |

If Import accepts your model, use Import.

## What you need

- Linux x86_64 or aarch64 with **podman** or **docker** (`sudo apt install podman`). No
  NVIDIA GPU needed: the CPU image works. `--gpu` uses the CUDA image and needs the NVIDIA
  container toolkit.
- The checkpoint downloaded from Hugging Face, BF16 recommended, for example with
  `hf download Qwen/Qwen3-4B --local-dir ~/models/Qwen3-4B`.
- Disk space: the checkpoint, plus the package, plus `work_dirs/` (intermediate files, kept for
  faster re-runs). tiiny-export does not document how much. Plan on a few times the
  checkpoint size.
- **SSH access to the Pocket**, to copy and run the package. It comes with device service
  0.1.62 and is switched on with `tiiny ssh enable` (a recent `tiiny` CLI; you accept an
  agreement, type the device password and give your public key). Then
  `ssh -p 3588 -i ~/.ssh/id_ed25519 tiiny@<device-ip>`. See [Tiiny's SDK docs, SSH](https://dev.tiiny.ai/#/api-reference-ssh), including what not
  to change on the device.

## Converting

```bash
tools/tiiny_export.sh --model-dir ~/models/Qwen3-4B --model-type qwen3_4b --out ~/tiiny-export-out
```

- `--int8`: 8-bit weights.
- `--quant-groups 'attention=8,ffn=4,moe=4'`: per-group quantization, for MoE models.
- `--gpu`: CUDA image.
- `--dry-run`: prints the container command and runs nothing.

What the script does:
1. It pulls `tiinyinc/tiiny_export_env` and prints the image digest.
2. In a container it installs tiiny-export at a **pinned commit**. Tiiny's install pulls
   PyTorch, a compiler toolchain and prebuilt binaries from PyPI, so none of that touches your
   PC.
3. It mounts your checkpoint **read-only** and runs `tiiny-export`.

The package ends up in `<out>/output/<package>/`, with `config.json`, graphs, weights and
tokenizer. With docker, the files may belong to root; with rootless podman they are yours.

Use `--commit` to try another tiiny-export commit. The `--model-type` names are in each
family's page of their docs, for example `qwen3_0.6b`, `qwen3_4b`, `qwen3_30b_a3b`.

## Running it on the Pocket

This part happens on the Pocket, over SSH, with Tiiny's scripts. TiinyOS plays no part. These
are the steps in tiiny-export's README:

1. Copy `output/<package>/` to the Pocket. Checked on our Pocket (service 0.1.62, `tiiny` CLI
   v0.0.11, 2026-12-14): after `tiiny ssh enable`, `ssh -p 3588` and `scp -P 3588 -r` work.
   Put large packages on `/data` (179 GB free on ours, writable by the `tiiny` user, there only
   while the Pocket is unlocked); `/home` is a 20 GB overlay.

   ```bash
   ssh -p 3588 tiiny@<device-ip> 'mkdir -p /data/tiiny-export'
   scp -P 3588 -r <out>/output/<package> tiiny@<device-ip>:/data/tiiny-export/
   ```
   The Pocket's own Python is 3.11 and it has no `uv`; Tiiny's demos need Python 3.12 or later,
   which `uv` can download. Read Tiiny's *Keep Tiiny system components intact* (same SSH page)
   before installing anything on the Pocket.
2. On the Pocket, set up `tiiny_export/vendor/tiiny_example` with `uv sync`.
3. Run a demo:

```bash
python -m tiiny_example.llm.common.demo --model-dir <package> --prompt "Introduce yourself." --max-new-tokens 128
```

Field notes from the tiiny-export beta (2026-12-09, Qwen3-4B, converted on a Mac mini M4 Pro)
report the following. They are **reported, not measured by this project**:
- packages of 2.8 GB (4-bit) and 4.7 GB (8-bit) from a 7.5 GB BF16 checkpoint;
- about 2 minutes to convert each;
- 23.8 and 20.6 tokens/s decode;
- about 2.5 s to load;
- the same quality on a four-step extraction job at both bit widths.

The notes also say the runtime needed `LD_LIBRARY_PATH` pointed at the device's HAL library
before it found the NPU, although the README says no library path is needed. In our own test
below (`tiiny-runtime-base` 0.2.0) it was not needed.

### Measured by this project (2026-12-15)

Qwen3-0.6B (`Qwen/Qwen3-0.6B`, BF16), tiiny-export commit `bec71e5`, default 4-bit settings.
This test ran tiiny-export's README steps by hand in the CPU image, not through
`tools/tiiny_export.sh`.

| Step | Result |
|---|---|
| Conversion, on a 32-core x86_64 PC, CPU image, no GPU | 58 s for the conversion itself (setup in the container about 2 min; the download is extra) |
| Package | 647 MB: two graphs (prompt 256 tokens, answer 1 token, context 65,536), weights, tokenizer |
| On the Pocket | `uv` and the demo environment in `/data/tiiny-export`, about 1 GB more; no `sudo`, nothing outside that folder |
| Load | 0.6 s |
| Speed | prompt 578 tokens/s, answer **64 tokens/s** (19-token prompt, 26-token answer) |
| Answer | correct and in English: "I am a language model, and I am here to assist you in any way…" |
| Next to the stock model | Qwen4-35B-A3B stayed loaded in TiinyOS and answered normally right after |
| Memory | `tiiny status` did not change (22.6 / 47.9 GiB before and after); the NPU's own counter dropped by about 250 MB during the run and came back at exit |

So the model was **invisible to TiinyOS**, as the section below warns. It was one short
answer: quality, long conversations, and both models working at once are not tested.

To remove it: `rm -rf /data/tiiny-export` on the Pocket. Nothing else was changed.

### Watching the NPU

- From your PC: `tiiny status` (NPU load, NPU memory, disk, the models TiinyOS has loaded) and
  `tiiny top`. They count only TiinyOS's own models.
- On the Pocket, over SSH: the chip vendor's status tool, `hm_smi`, ships with the driver
  under `/data/houmo-drv-xh2_*/tools/hm_smi/hm_smi`. Run it from the driver's `hal/lib`
  folder, or it does not find its library. `hm_smi -a` shows free and total NPU memory, load
  per core, temperatures and board power, **including** what a converted model uses. It is
  read-only.

## Which models fit

A `--model-type` is an architecture at one size, not one checkpoint. A fine-tune with the
same architecture and the same shape should convert with the same type. This is not tested
yet with a fine-tune. Checked on 2026-12-15 against the models in Tiiny's store, from their
Hugging Face configs:

| Models | Architecture | Type |
|---|---|---|
| Qwen3.8-27B and fine-tunes of the same shape (DaisyRose-27B, Arete-27B, clef, d3) | Qwen3.5 dense, 64 layers | `qwen3_5_27b` |
| Qwen3.6-35B-A3B, Qwen3.8-35B-A3B-Distill, Huihui-Ornith-1.5-35B-A3B | Qwen3.5/3.6 MoE | `qwen3_6_35b_a3b` |
| gemma-4-26B-A4B, gemma-4-31B | Gemma 4 | `gemma4_26b_a4b`, `gemma4_31b` |
| gpt-oss-20b, FLUX.2-klein-4B, Z-Image-Turbo | same | `gpt_oss_20b`, `flux.2_klein_4b`, `z_image_turbo` |
| Nemotron-3-Nano-30B-A3B | Nemotron-H | family supported, but only the 4B size |
| Qwen4-35B-A3B and its fine-tunes (Swift-Qwen4…) | new: hyper-connections, n-gram embeddings, sparse-attention indexer | **no** |
| flint | its own architecture | **no** |
| Speech models (VoxCPM2, Qwen3-ASR, MOSS…), music | — | **no**: tiiny-export has no speech or audio exporters |

Two more limits:
- **No Turbo.** The store's "-Turbo" models add a small speculative-decoding helper to the
  normal model, with draft and verify graphs. tiiny-export does not build that helper, so a
  converted model runs at normal speed.
- **GGUF, MLX and FP8 uploads do not work.** tiiny-export needs the original Hugging Face
  weights, BF16 recommended.

## The invisible model

A package started with `tiiny_example` talks straight to the NPU runtime. In the beta notes,
the Pocket reported only its embedding model in memory, at about 2 % of NPU memory, while the
converted model was generating.

What that means for you:
- **TiinyOS thinks the memory is free.** The Device window, the tray gauge and anything else
  that asks TiinyOS for the list of loaded models (a router, an agent) will load another model
  into the same memory, and the two will compete for it. Weights, context cache and sessions
  share one pool.
- **So while a converted model runs, do not load models from TiinyOS.** Unload what you do not
  need first, and keep the Pocket for that job until it ends.
- If it fails, the error is only in your SSH terminal. TiinyOS shows nothing.

For converted models to work like the stock ones, TiinyOS would need what the beta notes list:
- **Catalogue import:** register a package from local storage or the network, with its name,
  size, quantization and source checkpoint.
- **Residency accounting:** a loaded package shown as loaded and counted in NPU memory.
- **Memory-pool visibility:** how much of the shared pool it holds, and the headroom left.
- **Lifecycle:** load, unload, keep resident and eviction, as for stock models.
- **Capability metadata:** type (chat, embedding, vision, ASR, TTS…), context length,
  quantization.
- **Provenance:** which checkpoint, toolkit version and settings produced it.
- **Health reporting:** load failures and faults shown in TiinyOS, not only in a terminal.

This port adds a button to the Device window only once TiinyOS offers at least the first two.
Today there is nothing to connect it to.

## Licences and trust

- **Converting a model gives you no new right to distribute it.** Check each checkpoint's
  licence, as tiiny-export's docs say.
- tiiny-export's exporters load the checkpoint with `trust_remote_code=False`. The demo
  scripts on the Pocket load some tokenizers and processors with `trust_remote_code=True`,
  which runs Python code shipped with the model on the Pocket. Convert only models whose
  source you trust.
- The toolkit is beta, and its own docs say so. Pin the commit, as the script does, and expect
  breaking changes.
