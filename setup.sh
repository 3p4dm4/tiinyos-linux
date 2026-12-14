#!/usr/bin/env bash
# setup.sh — one command from a fresh clone, for someone installing this without us:
#
#   git clone https://github.com/3p4dm4/tiinyos-linux && cd tiinyos-linux && ./setup.sh
#
# It checks the tools, downloads the official bundle, points the device names at
# the Pocket, fetches the community Control Panel and applies the feature pack.
# Everything it does is reversible (see the end of the run).
#
# Usage: ./setup.sh [--version X.Y.Z] [--dest DIR] [--ip ADDR] [--no-control-panel]
#
#   --version            TiinyOS release to download (default: build_clone.sh's, the newest
#                        supported; the list is in build_clone.sh)
#   --dest               where to assemble the clone (default ~/.local/tiinyos-clone)
#   --ip ADDR            the Pocket's address for /etc/hosts. Without it the device is
#                        looked for on the USB link; over Wi-Fi pass the IP the Tiiny
#                        app (or your router) shows.
#   --no-control-panel   skip step 4 (the community Control Panel)
#
# Re-run it any time: every step is idempotent.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST="${HOME}/.local/tiinyos-clone"
VERSION_ARGS=()
IP_ARGS=()
CP=1
while [[ $# -gt 0 ]]; do
  case "$1" in
    --version)          VERSION_ARGS=(--version "$2"); shift 2 ;;
    --dest)             DEST="$2"; shift 2 ;;
    --ip)               IP_ARGS=(--ip "$2"); shift 2 ;;
    --no-control-panel) CP=0; shift ;;
    -h|--help)          sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 1 ;;
  esac
done

step() { printf '\n[%s/5] %s\n' "$1" "$2"; }

# 1. dependencies: the ones we cannot work without, and cargo, which only the
#    Linux PC service needs (the app may not see the device without it).
step 1 "checking dependencies"
declare -A APT=( [git]=git [curl]=curl [7z]=p7zip-full [unzip]=unzip [python3]=python3 [npx]="nodejs npm" )
missing=() pkgs=()
for t in git curl 7z unzip python3 npx; do
  if ! command -v "$t" >/dev/null 2>&1; then
    missing+=("$t")
    for p in ${APT[$t]}; do [[ " ${pkgs[*]-} " == *" $p "* ]] || pkgs+=("$p"); done
  fi
done
if (( ${#missing[@]} > 0 )); then
  printf 'missing: %s\n' "${missing[*]}" >&2
  printf 'install them with:  sudo apt install %s\n' "${pkgs[*]}" >&2
  exit 1
fi
echo "  git curl 7z unzip python3 npx: OK"
if ! command -v cargo >/dev/null 2>&1; then
  echo "  cargo not found: the Linux PC service (pcsvr) will NOT be built, so the app may not see the device."
  echo "  install Rust from https://rustup.rs and re-run ./setup.sh"
  if [[ -t 0 ]]; then
    read -r -p "  continue without the PC service? [y/N] " answer
    [[ "$answer" == "y" || "$answer" == "Y" ]] || { echo "stopped: install Rust first"; exit 1; }
  else
    echo "  (no terminal to ask in): continuing without the PC service"
  fi
fi

# 2. the clone: official bundle + the Electron it was built with (~1 GB, once)
step 2 "assembling the TiinyOS clone in $DEST (build_clone.sh)"
TIINY_FROM_SETUP=1 "$HERE/build_clone.sh" "${VERSION_ARGS[@]}" --dest "$DEST"

# 3. the 14 device names in /etc/hosts (asks for your password once)
step 3 "pointing the device names at the Pocket (/etc/hosts)"
# Not fatal: everything else still installs, and the summary says what is left.
HOSTS_OK=1
"$HERE/tools/setup_hosts.sh" "${IP_ARGS[@]}" || HOSTS_OK=0

# 4. the community Control Panel, where install.sh expects it
if (( CP == 1 )); then
  step 4 "fetching the community Control Panel"
  "$HERE/fetch_control_panel.sh"
else
  step 4 "Control Panel skipped (--no-control-panel)"
fi

# 5. the feature pack itself
step 5 "applying the feature pack to the clone (install.sh)"
"$HERE/install.sh" --clone-dir "$DEST" --desktop   # a real install, wherever DEST is

# Optional: unlock the Pocket automatically after it restarts (src/m3_unlock.js).
# Only the preference is recorded here; the password is typed in the app (tray ›
# "Unlock Pocket: set the password"), never in this shell. No terminal: left off.
UNLOCK_CFG="${TIINYOS_LINUX_CONFIG:-$HOME/.config/tiinyos-linux}/unlock.json"
UNLOCK_ON=""
if [[ -t 0 ]]; then
  echo
  read -r -p "Unlock the Pocket automatically after it restarts? [y/N] " answer
  if [[ "$answer" == "y" || "$answer" == "Y" ]]; then UNLOCK_ON=true
  elif [[ -f "$UNLOCK_CFG" ]]; then UNLOCK_ON=false; fi   # an earlier "yes" is switched off
else
  echo "  (no terminal to ask in): automatic unlock not switched on (the tray can do it later)"
fi
if [[ -n "$UNLOCK_ON" ]]; then
  python3 - "$UNLOCK_CFG" "$UNLOCK_ON" <<'PY'
import json, os, sys
f, on = sys.argv[1], sys.argv[2] == "true"
try:
    with open(f, encoding="utf-8") as i:
        cur = json.load(i)
except (OSError, ValueError):
    cur = {}
# keep a password refusal the app recorded: a "yes" here must not retry a wrong password
rejected = isinstance(cur, dict) and cur.get("rejected") is True
os.makedirs(os.path.dirname(f), mode=0o700, exist_ok=True)
tmp = "%s.%d.tmp" % (f, os.getpid())
fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
with os.fdopen(fd, "w", encoding="utf-8") as o:
    json.dump({"enabled": on, "rejected": rejected}, o)
    o.write("\n")
os.replace(tmp, f)
PY
fi

cat <<EOF

Done.

  Start it:      $DEST/launch.sh      (or the "TiinyOS" icon in your applications)
  Undo it:       $HERE/install.sh --uninstall --clone-dir $DEST --desktop
                 (also removes the /etc/hosts block; alone: $HERE/tools/setup_hosts.sh --remove)
  Later updates: ./update.sh

EOF
if [[ "$UNLOCK_ON" == true ]]; then
  cat <<EOF
  Auto unlock:   on. In the app, tray › "Unlock Pocket: set the password" asks for
                 the Pocket password once (kept encrypted by your system keyring).

EOF
fi
if (( HOSTS_OK == 0 )); then
  cat <<EOF
  STILL TO DO: the device names are not in /etc/hosts yet, and the app cannot
  sign in without them. Fix what step 3 said above, then run:
      $HERE/tools/setup_hosts.sh ${IP_ARGS[*]-}
  (or add the lines from docs/network.md by hand). Then start the app.

EOF
  exit 2
fi
