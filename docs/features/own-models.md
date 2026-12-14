# Convert your own models (tiiny-export)

> **Turn a Hugging Face checkpoint into a Pocket package on your PC, with Tiiny's own toolkit, without installing it on your PC.**

`Experimental` · since 0.7.0 · people who want a model the Pocket's Import does not accept

<!-- image wanted: a terminal running tools/tiiny_export.sh, ending with "Packages written:" and the package folder -->

Read the limits first. A model converted this way runs on the Pocket, but **TiinyOS does not
see it**: it is not in the Models list and not in the memory gauge.

- **Invisible to TiinyOS.** The converted model talks straight to the Pocket's NPU. TiinyOS
  thinks that memory is free and may load another model on top of it.
- **You need SSH on the Pocket** to copy and run the package: device service 0.1.62 or later,
  switched on with `tiiny ssh enable`, port 3588, user `tiiny` ([Tiiny's SDK docs, SSH](https://dev.tiiny.ai/#/api-reference-ssh)).
- **Import is better when it works.** If Device › Models › Import accepts your model, use
  Import: the model is then listed, loaded and unloaded like the others.

## Why it is useful

- Import only takes fine-tunes of models the Pocket already runs. tiiny-export covers 60+
  model families (LLM, vision-language, embedding, reranker, OCR, image generation).
- Tiiny's toolkit pulls PyTorch, a compiler toolchain and prebuilt binaries. The script runs
  all of that in a throw-away container, so none of it lands on your PC.
- The toolkit is beta. The script pins the commit it was written against, so an upstream
  change does not break your run by surprise.
- Your checkpoint is mounted read-only: the conversion cannot change it.

## How to use it

1. Install a container engine: `sudo apt install podman` (or use docker). No NVIDIA GPU is
   needed; the CPU image works.
2. Download the checkpoint, BF16 recommended:
   `hf download Qwen/Qwen3-4B --local-dir ~/models/Qwen3-4B`
3. Check the command without running anything:

   ```bash
   tools/tiiny_export.sh --model-dir ~/models/Qwen3-4B --model-type qwen3_4b --out ~/tiiny-export-out --dry-run
   ```

4. Convert:

   ```bash
   tools/tiiny_export.sh --model-dir ~/models/Qwen3-4B --model-type qwen3_4b --out ~/tiiny-export-out
   ```

   Options (from `tools/tiiny_export.sh --help`):
   - `--int8`: 8-bit weights instead of the default 4-bit.
   - `--quant-groups 'attention=8,ffn=4,moe=4'`: per-group quantization, for MoE models.
   - `--gpu`: CUDA image (needs the NVIDIA container toolkit).
   - `--engine podman|docker`: podman if present, else docker.
   - `--commit SHA`: another tiiny-export commit.
   - `--dry-run`: print the container command, run nothing.

5. The package is in `~/tiiny-export-out/output/<package>/`. With docker, its files may belong
   to root; with rootless podman they are yours.
6. On the Pocket, over SSH, follow tiiny-export's own steps: copy the package, set up
   `tiiny_export/vendor/tiiny_example` with `uv sync`, run its demo. The full steps are in
   [docs/tiiny-export.md](../tiiny-export.md#running-it-on-the-pocket).

Disk space: plan on a few times the checkpoint size (checkpoint, package and `work_dirs/`).
tiiny-export does not document an exact figure.

## What was verified

| What | How | When | Result |
|---|---|---|---|
| Script syntax | `bash -n tools/tiiny_export.sh` in CI (`.github/workflows/ci.yml`) | every PR since #45 | passes |
| Input checks | `--model-type 'a;b'` refused before anything runs | 2026-12-14 | `error: --model-type has unexpected characters`, exit 1 |
| `--dry-run` | run on a folder with a `config.json` | 2026-12-14 | prints the podman command: checkpoint mounted `:ro`, pinned commit `46c548e60a20`, CPU image; exit 0 |

**Not verified yet:** a real conversion with this script; anything on the Pocket (our Pocket
has service 0.1.62 and SSH port 3588 answers, but SSH was not switched on and nothing was copied). The sizes, times and speeds in
[docs/tiiny-export.md](../tiiny-export.md) (for example 23.8 tokens/s for Qwen3-4B 4-bit) come
from tiiny-export beta field notes by others. They are reported, not measured by this project.

## Show it in a demo

A live conversion is not a booth demo: it takes minutes, needs a checkpoint of several
gigabytes, and the result cannot be run on a Pocket without SSH. Show instead:

1. The table *Two ways to get a model on the Pocket* in [docs/tiiny-export.md](../tiiny-export.md).
   The visitor sees why Import comes first.
2. `tools/tiiny_export.sh --help`: the visitor sees the options.
3. A `--dry-run` on a downloaded checkpoint: the visitor sees the exact container command,
   the read-only mount and the pinned commit, in a second.
4. The section *The invisible model*: the visitor sees what is missing in TiinyOS today.

## Limits

- Converted models are invisible to TiinyOS: no list entry, no memory accounting, no load or
  unload, errors only in your SSH terminal. While one runs, do not load models from TiinyOS.
- Needs device service 0.1.62 or later for SSH; with an older service the package cannot be run.
- tiiny-export is beta (its own docs say so). Expect breaking changes.
- Converting a model gives no new right to distribute it. Check each checkpoint's licence.
- The demo scripts on the Pocket load some tokenizers with `trust_remote_code=True`. Convert
  only models whose source you trust.
- No button in the Device window: it comes only once TiinyOS can register a package and count
  its memory.

## More

- Full guide: [docs/tiiny-export.md](../tiiny-export.md)
- Import from Hugging Face instead: [docs/guide/device-models.md](../guide/device-models.md)
- Script: [tools/tiiny_export.sh](../../tools/tiiny_export.sh)
- Upstream toolkit: [github.com/Tiiny-AI/tiiny-export](https://github.com/Tiiny-AI/tiiny-export)
