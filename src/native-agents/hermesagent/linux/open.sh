#!/bin/sh
# tiinyos-linux: configure, then start the Hermes AppImage as a desktop app
# (Tiiny's macOS open.sh does the same with `open`).
set -eu
# shellcheck source=env.sh
. "$(dirname "$0")/env.sh"
sh "$hermes_scripts/configure.sh"
test -x "$hermes_appimage"
cd "$HOME"
# TiinyOS runs this script with TMPDIR set to its staging folder and deletes
# that folder when the script ends; the AppImage mounts itself under TMPDIR,
# so Hermes gets the system temp folder instead.
env -u ELECTRON_RUN_AS_NODE -u TMP -u TEMP TMPDIR=/tmp HERMES_HOME="$HERMES_HOME" \
  setsid "$hermes_appimage" </dev/null >/dev/null 2>&1 &
exit 0
