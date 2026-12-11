#!/bin/sh
# tiinyos-linux: Hermes is installed when its receipt and AppImage are there.
set -eu
test -f "$TIINY_INSTALL_DIR/linux-appimage.json" && test -x "$TIINY_INSTALL_DIR/Hermes.AppImage"
