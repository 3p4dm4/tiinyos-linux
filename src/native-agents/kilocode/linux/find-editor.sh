#!/bin/sh
# tiinyos-linux: print every usable VS Code-family CLI, one per line (Linux
# counterpart of Tiiny's extension/find-editor.sh). Scripts run with a fixed
# PATH, so the user's own PATH (TIINY_USER_PATH) and the usual install places
# (deb/rpm, snap, flatpak exports) are searched too.
set -eu
PATH="${TIINY_USER_PATH:-}:$PATH:/snap/bin:/var/lib/flatpak/exports/bin:$HOME/.local/share/flatpak/exports/bin:$HOME/.local/bin"
for name in code code-insiders cursor; do
  command -v "$name" 2>/dev/null || true
done
