#!/bin/sh
# tiinyos-linux: installed when the receipt and the app are there; TiinyOS
# reads the installed version from stdout.
set -eu
receipt="$TIINY_INSTALL_DIR/linux-meeting.json"
test -f "$receipt" && test -x "$TIINY_INSTALL_DIR/app/tiiny-meeting" || exit 1
sed -n 's/.*"version":"\([0-9A-Za-z.+-]*\)".*/\1/p' "$receipt"
