#!/bin/sh
# tiinyos-linux: write the one-time key handoff Tiiny Meeting reads at start.
set -eu
ELECTRON_RUN_AS_NODE=1 "$TIINY_NODE_EXECUTABLE" "$(dirname "$0")/configure.js"
