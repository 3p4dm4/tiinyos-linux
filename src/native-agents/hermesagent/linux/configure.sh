#!/bin/sh
# tiinyos-linux: same as Tiiny's macOS configure.sh: stop a running Hermes,
# then Tiiny's configure.js writes the Tiiny provider in the Hermes folder.
set -eu
# shellcheck source=env.sh
. "$(dirname "$0")/env.sh"
hermes_stop
ELECTRON_RUN_AS_NODE=1 "$TIINY_NODE_EXECUTABLE" "$hermes_scripts/configure.js"
