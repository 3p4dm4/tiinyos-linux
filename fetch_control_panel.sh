#!/usr/bin/env bash
# fetch_control_panel.sh — install the community Tiiny Control Panel
# (https://github.com/0xStian/tiiny-control-panel, by 0xStian, MIT licence)
# where the app expects it. It is NOT part of this repository: tiinyos-linux
# only downloads it and opens it in a window (tray › Control Panel).
#
# By default the version tested with this repo is installed (PINNED below), so
# a new machine never runs third-party code nobody here has tried.
#
# Usage: ./fetch_control_panel.sh [--latest] [DEST]
#   --latest   take the newest commit of their main branch instead (untested)
#   DEST       default ~/.local/share/tiinyos-linux/control-panel
# Pure Python 3 stdlib on their side, no dependencies.
set -euo pipefail
REPO="https://github.com/0xStian/tiiny-control-panel"
PINNED=2c4751a66b7ba64fd8513bcc16e1ffeb035a1fde   # 2026-11-23, tested (docs/TEST_REPORT.md)
REF="$PINNED"
DEST="$HOME/.local/share/tiinyos-linux/control-panel"
for a in "$@"; do
  case "$a" in
    --latest) REF=HEAD ;;
    -h|--help) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) echo "unknown option: $a" >&2; exit 1 ;;
    *) DEST="$a" ;;
  esac
done
command -v git >/dev/null || { echo "git is required" >&2; exit 1; }

if [[ ! -d "$DEST/.git" ]]; then
  mkdir -p "$DEST"
  git -C "$DEST" init -q
  git -C "$DEST" remote add origin "$REPO"
fi
git -C "$DEST" fetch -q --depth 1 origin "$REF"
git -C "$DEST" checkout -q --force FETCH_HEAD
got="$(git -C "$DEST" rev-parse HEAD)"
python3 -c "import ast,sys; ast.parse(open(sys.argv[1]).read())" "$DEST/tiiny_ui.py"
if [[ "$got" == "$PINNED" ]]; then
  echo "Control Panel (community, by 0xStian, MIT) ready at $DEST — tested version ${got:0:7}"
else
  echo "Control Panel (community, by 0xStian, MIT) ready at $DEST — version ${got:0:7}, NOT the tested ${PINNED:0:7}"
fi
