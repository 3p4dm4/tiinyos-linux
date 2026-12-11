#!/bin/sh
# tiinyos-linux: after a failed install, remove what install.sh wrote.
set -eu
# shellcheck source=env.sh
. "$(dirname "$0")/env.sh"
meeting_stop || true
rm -rf "$meeting_root" "$TIINY_INSTALL_DIR"/.install.*
rm -f "$meeting_receipt" "$TIINY_INSTALL_DIR/runtime-version.json"
