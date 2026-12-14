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
before it found the NPU, although the README says no library path is needed.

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
