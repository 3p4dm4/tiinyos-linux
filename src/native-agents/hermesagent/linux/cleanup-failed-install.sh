#!/bin/sh
# tiinyos-linux: after a failed install, remove what install.sh wrote.
set -eu
# shellcheck source=env.sh
. "$(dirname "$0")/env.sh"
hermes_stop || true
rm -f "$hermes_appimage" "$hermes_appimage".tmp-* "$hermes_receipt" "$TIINY_INSTALL_DIR/runtime-version.json"
