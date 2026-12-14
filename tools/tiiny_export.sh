#!/usr/bin/env bash
# tiiny_export.sh — convert a Hugging Face checkpoint into a Tiiny Pocket package with Tiiny's
# own toolkit, tiiny-export (https://github.com/Tiiny-AI/tiiny-export, Apache-2.0, beta),
# inside a throw-away container. EXPERIMENTAL: see docs/tiiny-export.md before using it.
#
# Why a container: tiiny-export installs PyTorch, a compiler toolchain and prebuilt binaries
# (pip/uv, PyPI). In a container none of that touches this PC, and the toolkit commit is pinned.
#
# Usage: tools/tiiny_export.sh --model-dir DIR --model-type TYPE [--out DIR] [--int8]
#                              [--quant-groups SPEC] [--gpu] [--engine podman|docker]
#                              [--commit SHA] [--dry-run]
#
#   --model-dir     the downloaded Hugging Face checkpoint (BF16 recommended). Mounted read-only.
#   --model-type    the exporter name, e.g. qwen3_4b, qwen3_30b_a3b (list: tiiny-export docs/models).
#   --out           where output/ (the package) and work_dirs/ (kept for re-runs) go.
#                   Default: ./tiiny-export-out
#   --int8          8-bit weights instead of the default 4-bit.
#   --quant-groups  per-group quantization, e.g. 'attention=8,ffn=4,moe=4'.
#   --gpu           CUDA image + NVIDIA GPU (needs the NVIDIA container toolkit). Default: CPU.
#   --engine        podman if present, else docker.
#   --commit        tiiny-export commit to use (default: the one this script was tested against).
#   --dry-run       print the container command, run nothing.
#
# The result is NOT visible to TiinyOS: read "Running it on the Pocket" in docs/tiiny-export.md.
set -euo pipefail

# Pinned toolkit commit (2026-12-11). Change it deliberately, not by accident.
COMMIT_DEFAULT="46c548e60a206e3381c55d00140760f9fe5672b5"
REPO_URL="https://github.com/Tiiny-AI/tiiny-export.git"

MODEL_DIR="" MODEL_TYPE="" OUT="./tiiny-export-out" INT8=0 QGROUPS="" GPU=0 ENGINE=""
COMMIT="$COMMIT_DEFAULT" DRY=0
usage() { sed -n '3,24p' "$0" | sed 's/^# \{0,1\}//'; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --model-dir)    MODEL_DIR="${2:?--model-dir needs a directory}"; shift 2 ;;
    --model-type)   MODEL_TYPE="${2:?--model-type needs a name}"; shift 2 ;;
    --out)          OUT="${2:?--out needs a directory}"; shift 2 ;;
    --int8)         INT8=1; shift ;;
    --quant-groups) QGROUPS="${2:?--quant-groups needs a spec}"; shift 2 ;;
    --gpu)          GPU=1; shift ;;
    --engine)       ENGINE="${2:?--engine needs podman or docker}"; shift 2 ;;
    --commit)       COMMIT="${2:?--commit needs a SHA}"; shift 2 ;;
    --dry-run)      DRY=1; shift ;;
    -h|--help)      usage; exit 0 ;;
    *) echo "unknown argument: $1" >&2; usage >&2; exit 1 ;;
  esac
done

die() { echo "error: $*" >&2; exit 1; }
[[ -n "$MODEL_DIR" ]]  || { usage >&2; die "--model-dir is required"; }
[[ -n "$MODEL_TYPE" ]] || { usage >&2; die "--model-type is required"; }
[[ -d "$MODEL_DIR" ]]  || die "--model-dir is not a directory: $MODEL_DIR"
[[ -f "$MODEL_DIR/config.json" ]] || die "no config.json in $MODEL_DIR: is it a Hugging Face checkpoint?"
# Values below end up inside a command string run by bash in the container: allow only
# characters that cannot start a shell construct.
[[ "$MODEL_TYPE" =~ ^[A-Za-z0-9._-]+$ ]] || die "--model-type has unexpected characters: $MODEL_TYPE"
[[ -z "$QGROUPS" || "$QGROUPS" =~ ^[A-Za-z0-9_=,.-]+$ ]] || die "--quant-groups has unexpected characters: $QGROUPS"
[[ "$COMMIT" =~ ^[0-9a-f]{7,40}$ ]] || die "--commit is not a commit SHA: $COMMIT"

mkdir -p "$OUT"
MODEL_ABS="$(cd "$MODEL_DIR" && pwd)"
OUT_ABS="$(cd "$OUT" && pwd)"
# A ':' or ',' in a path breaks the -v option of both engines.
[[ "$MODEL_ABS$OUT_ABS" != *[:,]* ]] || die "paths with ':' or ',' cannot be mounted; move or rename the folder"

if [[ -z "$ENGINE" ]]; then
  if command -v podman >/dev/null 2>&1; then ENGINE=podman
  elif command -v docker >/dev/null 2>&1; then ENGINE=docker
  elif [[ "$DRY" == 1 ]]; then ENGINE=podman; echo "note: neither podman nor docker is installed; showing the podman command"
  else die "neither podman nor docker is installed (Ubuntu: sudo apt install podman)"; fi
fi
[[ "$ENGINE" == podman || "$ENGINE" == docker ]] || die "--engine must be podman or docker"

if [[ "$GPU" == 1 ]]; then
  IMAGE="docker.io/tiinyinc/tiiny_export_env:cuda-latest" EXTRA=""
  if [[ "$ENGINE" == podman ]]; then GPUARGS=(--device nvidia.com/gpu=all); else GPUARGS=(--gpus all); fi
else
  IMAGE="docker.io/tiinyinc/tiiny_export_env:cpu-latest" EXTRA="--extra cpu" GPUARGS=()
fi

EXPORT_ARGS="--model-type $MODEL_TYPE --model-dir /model"
[[ "$INT8" == 1 ]] && EXPORT_ARGS+=" --int8"
[[ -n "$QGROUPS" ]] && EXPORT_ARGS+=" --quant-groups '$QGROUPS'"

# Inside the container: the steps of tiiny-export's README (Option 1), non-interactive and pinned.
INNER="set -e
apt-get update -qq && apt-get install -y -qq git cmake ninja-build >/dev/null
git clone -q $REPO_URL /src && cd /src && git checkout -q $COMMIT
echo \"tiiny-export at \$(git rev-parse HEAD)\"
uv venv -q --python 3.12 && . .venv/bin/activate && uv sync -q $EXTRA
cd /out && tiiny-export $EXPORT_ARGS
echo; echo 'Packages written:'; ls -1 /out/output"

run_cmd() {  # $1 = image reference to run
  CMD=("$ENGINE" run --rm "${GPUARGS[@]}"
       -v "$MODEL_ABS:/model:ro" -v "$OUT_ABS:/out"
       "$1" bash -c "$INNER")
}

echo "model:  $MODEL_ABS ($MODEL_TYPE, $([[ $INT8 == 1 ]] && echo 8-bit || echo 4-bit))"
echo "output: $OUT_ABS"
echo "image:  $IMAGE ($([[ $GPU == 1 ]] && echo CUDA || echo CPU)), tiiny-export ${COMMIT:0:12}, engine $ENGINE"
if [[ "$DRY" == 1 ]]; then
  run_cmd "$IMAGE"
  echo "--- dry run, would execute (after the pull, the tag is replaced by the pulled digest):"
  printf '%q ' "${CMD[@]}"; echo
  exit 0
fi

"$ENGINE" pull -q "$IMAGE" >/dev/null
# Run the image just pulled by its digest, not by the tag: a tag can move between pull and run.
REF="$("$ENGINE" image inspect --format '{{index .RepoDigests 0}}' "$IMAGE" 2>/dev/null || true)"
[[ "$REF" == *@sha256:* ]] || die "cannot read the digest of $IMAGE after pulling it"
echo "image digest: $REF"
run_cmd "$REF"
"${CMD[@]}"
echo
echo "Done. The package is NOT visible to TiinyOS: see docs/tiiny-export.md, 'Running it on the Pocket'."
