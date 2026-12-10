#!/bin/sh
# tiinyos-linux: shared setup for the Tiiny Meeting Linux scripts.
# Tiiny publishes Tiiny Meeting for macOS and Windows only. Its app code (the
# same on both) runs here on the official Linux build of the Electron version
# Tiiny ships it with, with the Linux build of its one native module.
set -eu
meeting_scripts=$(CDPATH='' cd -- "$(dirname "$0")" && pwd)
meeting_root="$TIINY_INSTALL_DIR/app"
meeting_electron="$meeting_root/tiiny-meeting"
# shellcheck disable=SC2034  # used by the scripts that source this file
meeting_receipt="$TIINY_INSTALL_DIR/linux-meeting.json"

# Pinned official releases (size and SHA-256 from the GitHub release data and,
# for Electron, its SHASUMS256.txt; read 2026-12-10). Tiiny Meeting 1.1.3 is
# built on Electron 43.1.1 and better-sqlite3 12.12.0 (Electron ABI 148).
# shellcheck disable=SC2034
meeting_electron_url='https://github.com/electron/electron/releases/download/v43.1.1/electron-v43.1.1-linux-x64.zip'
# shellcheck disable=SC2034
meeting_electron_size=124861804
# shellcheck disable=SC2034
meeting_electron_sha256='c1f479c52747caf1510e17500e1c8a556d0e40802837bd48c5647a84688a3880'
# shellcheck disable=SC2034
meeting_sqlite_url='https://github.com/WiseLibs/better-sqlite3/releases/download/v12.12.0/better-sqlite3-v12.12.0-electron-v148-linux-x64.tar.gz'
# shellcheck disable=SC2034
meeting_sqlite_size=1147018
# shellcheck disable=SC2034
meeting_sqlite_sha256='39ce5a7c00c64dda91719c4de880e891815cbd1f6c70c367a05b79a7438b5b1f'

# PIDs of this user's processes running this install's Tiiny Meeting.
meeting_pids() {
  for exe in /proc/[0-9]*/exe; do
    pid=${exe#/proc/}; pid=${pid%/exe}
    test "$pid" != "$$" || continue
    test "$(readlink "$exe" 2>/dev/null)" = "$meeting_electron" && printf '%s\n' "$pid"
  done
  return 0
}

meeting_stop() {
  pids=$(meeting_pids)
  test -n "$pids" || return 0
  for pid in $pids; do kill -TERM "$pid" 2>/dev/null || true; done
  attempt=0
  while test "$attempt" -lt 25; do
    test -n "$(meeting_pids)" || return 0
    sleep 0.2
    attempt=$((attempt + 1))
  done
  for pid in $(meeting_pids); do kill -KILL "$pid" 2>/dev/null || true; done
  sleep 0.5
  test -z "$(meeting_pids)" || { echo 'Tiiny Meeting is still running' >&2; return 1; }
}

# Download one pinned file with TiinyOS's own runtime (size and SHA-256 checked).
meeting_fetch() {
  ELECTRON_RUN_AS_NODE=1 "$TIINY_NODE_EXECUTABLE" "$meeting_scripts/fetch.js" "$1" "$2" "$3" "$4"
}
