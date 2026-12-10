#!/bin/sh
# tiinyos-linux: open OpenCode in a terminal window. Tiiny's macOS open.sh does
# the same through Terminal.app; on Linux the first installed terminal is used
# ($TERMINAL first, when the desktop session sets it).
set -eu
sh "$(dirname "$0")/configure.sh"
launcher="$TIINY_INSTALL_DIR/opencode"
test -x "$launcher"
cd "$HOME"
start() { setsid "$@" "$launcher" </dev/null >/dev/null 2>&1 & exit 0; }
for term in ${TERMINAL:-} gnome-terminal ptyxis kgx konsole xfce4-terminal kitty alacritty wezterm foot x-terminal-emulator xterm; do
  command -v "$term" >/dev/null 2>&1 || continue
  case "$(basename "$term")" in
    gnome-terminal|ptyxis|kgx) start "$term" -- ;;
    xfce4-terminal) start "$term" -x ;;
    wezterm) start "$term" start -- ;;
    kitty|foot) start "$term" ;;
    *) start "$term" -e ;;
  esac
done
echo 'No terminal emulator found: install one (for example gnome-terminal or xterm), or run the command opencode.' >&2
exit 1
