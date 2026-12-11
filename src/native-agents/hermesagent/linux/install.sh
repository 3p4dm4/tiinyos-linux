#!/bin/sh
# tiinyos-linux: install the Hermes AppImage TiinyOS downloaded and verified
# (size and SHA-256 pinned). Nothing outside the install folder is touched.
set -eu
# shellcheck source=env.sh
. "$(dirname "$0")/env.sh"
test -f "${TIINY_APP_ARCHIVE:-}" || { echo 'Hermes AppImage is missing' >&2; exit 1; }
test "$(head -c 4 "$TIINY_APP_ARCHIVE" | od -An -c | tr -d ' ')" = '177ELF' ||
  { echo 'Hermes package is not a Linux executable' >&2; exit 1; }
mkdir -p "$TIINY_INSTALL_DIR"
hermes_stop
tmp="$hermes_appimage.tmp-$$"
trap 'rm -f "$tmp"' EXIT
cp "$TIINY_APP_ARCHIVE" "$tmp"
chmod 0755 "$tmp"
mv -f "$tmp" "$hermes_appimage"
version=${TIINY_APP_VERSION#v}
printf '{"version":"%s"}\n' "$version" > "$TIINY_INSTALL_DIR/runtime-version.json"
printf '{"layout":"appimage-v1","version":"%s"}\n' "$version" > "$hermes_receipt"
