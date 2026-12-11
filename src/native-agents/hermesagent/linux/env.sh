#!/bin/sh
# tiinyos-linux: shared setup for the Hermes Agent Linux scripts (Linux
# counterpart of Tiiny's macos/env.sh). Hermes on Linux is the official
# AppImage, kept as one file in the install folder.
set -eu
hermes_scripts=$(CDPATH='' cd -- "$(dirname "$0")" && pwd)
hermes_appimage="$TIINY_INSTALL_DIR/Hermes.AppImage"
# shellcheck disable=SC2034  # used by the scripts that source this file
hermes_receipt="$TIINY_INSTALL_DIR/linux-appimage.json"
# Tiiny's own rule for the Hermes data folder (~/.hermes unless overridden)
HERMES_HOME=$(ELECTRON_RUN_AS_NODE=1 "$TIINY_NODE_EXECUTABLE" -e \
  'process.stdout.write(require(process.argv[1]).hermesHome())' "$hermes_scripts/../hermes-config.cjs")
export HERMES_HOME

# PIDs of this user's processes started from this AppImage: the AppImage
# runtime exports APPIMAGE=<its path> to everything it starts. Other users'
# processes are unreadable and skipped without a word: TiinyOS stops a
# lifecycle script whose output passes 64 KB.
hermes_pids() {
  for environ in /proc/[0-9]*/environ; do
    pid=${environ#/proc/}; pid=${pid%/environ}
    test "$pid" != "$$" && test -r "$environ" || continue
    if grep -sqzFx "APPIMAGE=$hermes_appimage" "$environ"; then
      printf '%s\n' "$pid"
    fi
  done
}

# Stop a running Hermes before its configuration (and key) is rewritten.
hermes_stop() {
  pids=$(hermes_pids)
  test -n "$pids" || return 0
  for pid in $pids; do kill -TERM "$pid" 2>/dev/null || true; done
  attempt=0
  while test "$attempt" -lt 25; do
    test -n "$(hermes_pids)" || return 0
    sleep 0.2
    attempt=$((attempt + 1))
  done
  for pid in $(hermes_pids); do kill -KILL "$pid" 2>/dev/null || true; done
  sleep 0.5
  test -z "$(hermes_pids)" || { echo 'Hermes is still running' >&2; return 1; }
}
