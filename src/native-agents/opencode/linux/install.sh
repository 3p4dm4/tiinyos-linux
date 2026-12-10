#!/bin/sh
# tiinyos-linux: OpenCode install on Linux. Same steps as Tiiny's macOS
# install.sh, for the official Linux release (a .tar.gz, not a .zip): the
# binary is handed to Tiiny's own runtime.js, which installs and records it.
set -eu
test -f "$TIINY_APP_ARCHIVE"
tmp="$(mktemp -d "${TMPDIR:-/tmp}/tiiny-opencode.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT
tar -xzf "$TIINY_APP_ARCHIVE" -C "$tmp" --no-same-owner
binary="$(find "$tmp" -type f -name opencode -print -quit)"
test -n "$binary"
runtime="$(dirname "$0")/runtime.js"
test -f "$runtime" || runtime="$(dirname "$0")/../runtime.js"
ELECTRON_RUN_AS_NODE=1 "${TIINY_NODE_EXECUTABLE:-node}" "$runtime" install "$binary"
