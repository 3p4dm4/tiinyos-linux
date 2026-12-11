#!/bin/sh
# tiinyos-linux: build the Linux Tiiny Meeting in the install folder from
# - Tiiny's package TiinyOS downloaded and verified (its app code: app.asar),
# - the official Electron 43.1.1 for Linux,
# - the official Linux build of better-sqlite3 for that Electron.
# Nothing outside the install folder is touched.
set -eu
# shellcheck source=env.sh
. "$(dirname "$0")/env.sh"
test -f "${TIINY_APP_ARCHIVE:-}" || { echo 'Tiiny Meeting package is missing' >&2; exit 1; }
mkdir -p "$TIINY_INSTALL_DIR"
work=$(mktemp -d "$TIINY_INSTALL_DIR/.install.XXXXXX")
trap 'rm -rf "$work"' EXIT

# 1. Tiiny's app code, from the package's resources folder only
unzip -q "$TIINY_APP_ARCHIVE" 'TiinyMeeting.app/Contents/Resources/app.asar' \
  'TiinyMeeting.app/Contents/Resources/app.asar.unpacked/*' -d "$work/package"
resources="$work/package/TiinyMeeting.app/Contents/Resources"
test -f "$resources/app.asar" || { echo 'Tiiny Meeting package has no app.asar' >&2; exit 1; }

# 2. Electron for Linux
meeting_fetch "$meeting_electron_url" "$meeting_electron_size" "$meeting_electron_sha256" "$work/electron.zip"
unzip -q "$work/electron.zip" -d "$work/app"
rm -f "$work/electron.zip" "$work/app/resources/default_app.asar"
mv "$work/app/electron" "$work/app/tiiny-meeting"

# 3. better-sqlite3 for that Electron on Linux
meeting_fetch "$meeting_sqlite_url" "$meeting_sqlite_size" "$meeting_sqlite_sha256" "$work/sqlite.tgz"
mkdir "$work/sqlite"
tar -xzf "$work/sqlite.tgz" -C "$work/sqlite" --no-same-owner
test -f "$work/sqlite/build/Release/better_sqlite3.node" || { echo 'better-sqlite3 build is missing' >&2; exit 1; }

# 4. Assemble: the app code is loaded by Electron from resources/app.asar
cp "$resources/app.asar" "$work/app/resources/app.asar"
cp -R "$resources/app.asar.unpacked" "$work/app/resources/app.asar.unpacked"
native="$work/app/resources/app.asar.unpacked/node_modules/better-sqlite3/build/Release/better_sqlite3.node"
test -f "$native" || { echo 'Tiiny Meeting package layout changed' >&2; exit 1; }
cp "$work/sqlite/build/Release/better_sqlite3.node" "$native"
test -x "$work/app/tiiny-meeting"

meeting_stop
rm -rf "$meeting_root"
mv "$work/app" "$meeting_root"
version=${TIINY_APP_VERSION#v}
printf '{"version":"%s"}\n' "$version" > "$TIINY_INSTALL_DIR/runtime-version.json"
printf '{"layout":"electron-v1","version":"%s"}\n' "$version" > "$meeting_receipt"
