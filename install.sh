#!/usr/bin/env bash
# install.sh — apply the TiinyOS-Linux feature pack to an existing TiinyOS clone.
#
# Adds (all reversible):
#   * Performance window: capability-aware benchmark of the Tiiny Pocket device
#   * Control Panel window: the community Tiiny Control Panel embedded in the app
#   * Tray menu entries for both
#   * Linux PC service (pcsvr, built from pcsvr-rs/ with cargo)
#
# Usage:
#   ./install.sh [--clone-dir DIR] [--dry-run] [--desktop]
#      --desktop: write the shared menu/desktop entries even for a clone outside
#                 ~/.local/tiinyos-clone (setup.sh always passes it)
#   ./install.sh --uninstall [--clone-dir DIR]
#   ./install.sh --purge [--clone-dir DIR]   # --uninstall + delete our settings and logs
#                                            # (~/.config/tiinyos-linux: restore policy, kept models,
#                                            #  activity log, update journal, standalone profiles,
#                                            #  auto-unlock switch and encrypted Pocket password)
#
# The pristine bundle is never touched: the first run saves app.asar.orig and
# every apply regenerates app.asar from it. Rollback is --uninstall (or
# restoring app.asar.orig by hand).
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLONE="${TIINYOS_CLONE_DIR:-$HOME/.local/tiinyos-clone}"
DRY=0; ACTION=install; PURGE=0; DESKTOP=auto
while [[ $# -gt 0 ]]; do
  case "$1" in
    --clone-dir) CLONE="$2"; shift 2 ;;
    --dry-run)   DRY=1; shift ;;
    --desktop)   DESKTOP=force; shift ;;
    --uninstall) ACTION=uninstall; shift ;;
    --purge)     ACTION=uninstall; PURGE=1; shift ;;
    -h|--help)   sed -n '2,22p' "$0"; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 1 ;;
  esac
done

RES="$CLONE/electron/resources"
# Desktop entries, the /etc/hosts block and the copies in ~/.local/share are
# SHARED (one per user): they belong to the real install. A clone outside the
# default location is taken as a test/throwaway clone: installing or
# uninstalling it leaves them alone (incident 19/11: a /tmp test clone took over
# ~/Desktop/TiinyOS.desktop and the icon died with the tmpfs). --desktop forces.
SHARED=0
if [[ "$(realpath -m "$CLONE")" == "$(realpath -m "$HOME/.local/tiinyos-clone")" || $DESKTOP == force ]]; then SHARED=1; fi
UNP="$RES/app-unpacked"
run() { if [[ $DRY == 1 ]]; then echo "DRY: $*"; else "$@"; fi }

need() { command -v "$1" >/dev/null 2>&1 || { echo "missing dependency: $1" >&2; exit 1; }; }
say() { printf '[tiinyos-linux] %s\n' "$*"; }

if [[ $ACTION == uninstall ]]; then
  [[ -f "$RES/app.asar.orig" ]] || { say "nothing to uninstall (no app.asar.orig)"; exit 0; }
  run cp "$RES/app.asar.orig" "$RES/app.asar"
  if [[ $SHARED == 1 ]]; then
    run rm -f "$HOME/Desktop/TiinyOS.desktop" "$HOME/Desktop/Tiiny Control Panel.desktop"
    # standalone Device entry: added in both the applications dir and the Desktop,
    # so --uninstall removes both (existing entries' behaviour left as before)
    run rm -f "$HOME/Desktop/Tiiny Device.desktop" "$HOME/.local/share/applications/tiiny-device.desktop"
  fi
  run rm -f "$CLONE/launch.sh" "$CLONE/tools/pcsvr_start.sh" "$CLONE/tiinyos-linux.json"
  # the Linux PC service is not part of the pristine bundle: put back what was there before
  PCS="$RES/pcsvr/linux"
  if [[ -f "$PCS/pcsvr.before-install" ]]; then run mv -f "$PCS/pcsvr.before-install" "$PCS/pcsvr"
  elif [[ -f "$PCS/pcsvr" && $(head -c2 "$PCS/pcsvr") != '#!' ]]; then run rm -f "$PCS/pcsvr"; fi  # only ours (binary)
  if [[ $SHARED == 1 ]]; then
    # the device names in /etc/hosts are ours to remove too. Non-fatal: writing
    # /etc/hosts can need a password, and the app is already back to pristine.
    if [[ $DRY == 1 ]]; then
      echo "DRY: $HERE/tools/setup_hosts.sh --remove"
    else
      "$HERE/tools/setup_hosts.sh" --remove \
        || say "could not remove the /etc/hosts block: run tools/setup_hosts.sh --remove yourself"
    fi
    # the copies the app used (Device › Connection script, project icon)
    run rm -f "$HOME/.local/share/tiinyos-linux/setup_hosts.sh" "$HOME/.local/share/tiinyos-linux/tiinyos-linux.png"
  else
    say "test clone: /etc/hosts block, menu entries and shared copies left to the real install (--desktop to include them)"
  fi
  if [[ $PURGE == 1 && $SHARED == 0 ]]; then
    say "test clone: --purge leaves ~/.config/tiinyos-linux (the real install's settings) alone"
  elif [[ $PURGE == 1 ]]; then
    # our own state only: the clone, the device and your generated files are untouched
    run rm -rf "$HOME/.config/tiinyos-linux"
    say "purged: ~/.config/tiinyos-linux removed"
  else
    say "kept your settings in ~/.config/tiinyos-linux (remove them with --purge)"
  fi
  say "uninstalled: pristine app.asar restored. Restart the app."
  exit 0
fi

need python3
VERSION="$(cat "$HERE/VERSION" 2>/dev/null || echo unknown)"
say "TiinyOS on Linux $VERSION"
[[ -f "$RES/app.asar" ]] || { say "no app.asar under $RES — point --clone-dir at your TiinyOS clone"; exit 1; }

ASAR_BIN="${ASAR_BIN:-}"
if [[ -z "$ASAR_BIN" ]]; then
  if [[ -x "$CLONE/tools/node_modules/.bin/asar" ]]; then ASAR_BIN="$CLONE/tools/node_modules/.bin/asar"
  # pinned: @electron/asar 4.x needs Node >= 22.12, Ubuntu 24.04 ships Node 18
  # (found on a clean machine: SyntaxError on 'with'); 3.4.1 needs Node >= 10.12
  else need npx; ASAR_BIN="npx --yes @electron/asar@3.4.1"; fi
fi

# 1. pristine backup (once; every apply starts from it, never chains)
if [[ ! -f "$RES/app.asar.orig" ]]; then
  say "saving pristine backup app.asar.orig"
  run cp "$RES/app.asar" "$RES/app.asar.orig"
fi

# 2. extract from the pristine copy (the asar CLI derives the unpacked dir
#    from the filename, so extract through a temp dir)
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
run cp "$RES/app.asar.orig" "$TMP/app.asar"
[[ -d "$RES/app.asar.unpacked" ]] && run ln -s "$RES/app.asar.unpacked" "$TMP/app.asar.unpacked"
run rm -rf "$UNP"
run sh -c "$ASAR_BIN extract '$TMP/app.asar' '$UNP'"

# Bundle layout: TiinyOS 1.1 ships dist/{main,renderer}, 1.0 out/{main,renderer}.
# (In dry-run nothing was extracted: read the layout from the pristine asar header.)
if [[ -f "$UNP/dist/main/index.js" ]] || { [[ $DRY == 1 ]] && grep -aq '"dist":{"files":{' "$RES/app.asar.orig" 2>/dev/null; }; then
  LAYOUT=dist; MAIN="$UNP/dist/main"; REND="$UNP/dist/renderer"; LOGO="dist/main/product-icon.png"
else
  LAYOUT=out; MAIN="$UNP/out/main"; REND="$UNP/out/renderer"; LOGO="out/main/tiiny-logo.png"
fi
say "bundle layout: $LAYOUT/ ($([[ $LAYOUT == dist ]] && echo 'TiinyOS 1.1' || echo 'TiinyOS 1.0'))"

# 3. feature files
run cp "$HERE"/src/m3_performance.js "$HERE"/src/m3_device.js "$HERE"/src/m3_bench.js \
       "$HERE"/src/m3_preload.js "$HERE"/src/m3_cp.js "$HERE"/src/m3_activity.js "$HERE"/src/m3_ballshape.js \
       "$HERE"/src/m3_models.js "$HERE"/src/m3_care_store.js "$HERE"/src/m3_care.js "$HERE"/src/m3_lock.js "$HERE"/src/m3_netcheck.js \
       "$HERE"/src/m3_agents.js "$HERE"/src/m3_webapps.js "$HERE"/src/m3_store.js "$HERE"/src/m3_hosts.js "$HERE"/src/m3_tray.js "$HERE"/src/m3_logfiles.js "$HERE"/src/m3_update.js \
       "$HERE"/src/m3_unlock.js "$HERE"/src/m3_unlock_preload.js "$MAIN/"
# project icon: agent-app windows (m3_agents.appIcon) and the desktop entries below
run cp "$HERE"/src/icons/tiinyos-linux.png "$MAIN/"
run cp "$HERE"/src/performance.html "$HERE"/src/performance.css "$HERE"/src/unlock.html "$HERE"/src/unlock.css "$REND/"
run rm -rf "$REND/m3perf"
run cp -r "$HERE/src/m3perf" "$REND/m3perf"
# "Unlock Pocket automatically" password window (src/m3_unlock.js)
run rm -rf "$REND/m3unlock"
run cp -r "$HERE/src/m3unlock" "$REND/m3unlock"

# 4. surgical patch of the main bundle (idempotent, markers-based)
if [[ $LAYOUT == dist ]]; then
  # desktop agents of the Agent Store on Linux (before patch_v11: its marker goes first)
  run python3 "$HERE/tools/patch_agents_linux.py" "$MAIN" "$HERE/src/native-agents"
  run python3 "$HERE/tools/patch_v11.py" "$MAIN/index.js"
else
  run python3 "$HERE/tools/patch_main.py" "$MAIN/index.js"
  run python3 "$HERE/tools/patch_ball_blur.py" "$MAIN/index.js"
  run python3 "$HERE/tools/patch_ball_click.py" "$MAIN/index.js"
  run python3 "$HERE/tools/patch_skip_taskbar.py" "$MAIN/index.js"
  run python3 "$HERE/tools/patch_activity.py" "$MAIN/index.js"
fi

# 5. repack + restore unpacked flags
run sh -c "$ASAR_BIN pack '$UNP' '$RES/app.asar.new'"
run python3 "$HERE/tools/fix_unpacked.py" "$RES/app.asar.new" "$RES/app.asar.unpacked" "$RES/app.asar.new.fixed"
run mv "$RES/app.asar.new.fixed" "$RES/app.asar.new"
run mv "$RES/app.asar.new" "$RES/app.asar"

# 6. verify the header actually contains the feature files (skipped in dry-run:
#    nothing was repacked, the on-disk asar is still the pristine one)
if [[ $DRY == 0 ]]; then
python3 - "$RES/app.asar" <<'EOF'
import json, sys
d = open(sys.argv[1], "rb").read()
n = int.from_bytes(d[12:16], "little")
h = json.dumps(json.loads(d[16:16 + n]))
for f in ("performance.html", "m3_performance.js", "m3_bench.js", "m3_cp.js", "m3_activity.js", "m3_ballshape.js", "m3_models.js", "m3_care_store.js", "m3_care.js", "m3_lock.js", "m3_netcheck.js", "m3_agents.js", "m3_webapps.js", "m3_store.js", "m3_hosts.js", "tiinyos-linux.png", "m3_tray.js", "m3_logfiles.js", "m3_update.js", "m3_unlock.js", "m3_unlock_preload.js", "unlock.html", "unlock.css"):
    assert f in h, f"{f} missing from header"
if '"dist"' in h:
    agents = json.loads(d[16:16 + n])["files"]["dist"]["files"]["main"]["files"]["native-agents"]["files"]
    for fam in ("opencode", "kilocode"):
        assert "manifest.json" in agents[fam]["files"]["linux"]["files"], f"{fam}/linux missing from header"
assert "integrity" in h, "no integrity block"
print("[tiinyos-linux] verify: header OK")
EOF
fi

# 7. desktop entries (app + control panel launcher) and the shared copies
if [[ $SHARED == 0 ]]; then
  say "skip: menu/desktop entries and shared copies (clone is not ~/.local/tiinyos-clone; --desktop to force)"
elif [[ $DRY == 0 ]]; then
  mkdir -p "$HOME/.local/share/applications" "$HOME/Desktop" "$HOME/.local/share/tiinyos-linux"
  ICON="$HOME/.local/share/tiinyos-linux/tiinyos-linux.png"
  cp "$HERE/src/icons/tiinyos-linux.png" "$ICON"
  # Device › Connection runs this copy to manage the /etc/hosts block (m3_hosts.js)
  install -m 755 "$HERE/tools/setup_hosts.sh" "$HOME/.local/share/tiinyos-linux/setup_hosts.sh"
  cat > "$HOME/.local/share/applications/tiinyos.desktop" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=TiinyOS
Comment=Tiiny Pocket desktop client (Linux)
Exec=$CLONE/launch.sh
Path=$CLONE
Icon=$ICON
StartupWMClass=tiinyos
StartupNotify=false
Terminal=false
Categories=Utility;
EOF
  cat > "$HOME/.local/share/applications/tiiny-control-panel.desktop" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=Tiiny Control Panel
Comment=Local control panel for the Tiiny device (opens signed in)
Exec=python3 $HOME/.local/share/tiinyos-linux/control-panel/tiiny_ui.py
Path=$HOME/.local/share/tiinyos-linux/control-panel
Terminal=false
Categories=Utility;
EOF
  # Standalone Device window (runs without the TiinyOS app, same source).
  # Icon: the project icon (src/icons/tiinyos-linux.png). The Control Panel
  # entry keeps none: it is 0xStian's project, not ours to brand.
  cat > "$HOME/.local/share/applications/tiiny-device.desktop" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=Tiiny Device
Comment=Device window (standalone, without the TiinyOS app)
Exec=$HERE/standalone/launch.sh device
Path=$HERE/standalone
Icon=$ICON
StartupWMClass=tiiny-device
StartupNotify=false
Terminal=false
Categories=Utility;
EOF
  cp "$HOME/.local/share/applications/tiinyos.desktop" "$HOME/Desktop/TiinyOS.desktop"
  cp "$HOME/.local/share/applications/tiiny-control-panel.desktop" "$HOME/Desktop/Tiiny Control Panel.desktop"
  cp "$HOME/.local/share/applications/tiiny-device.desktop" "$HOME/Desktop/Tiiny Device.desktop"
  chmod +x "$HOME/Desktop/TiinyOS.desktop" "$HOME/Desktop/Tiiny Control Panel.desktop" "$HOME/Desktop/Tiiny Device.desktop"
fi

# 7b. launcher + Linux PC service (pcsvr-rs, built from this repo)
#     TiinyOS 1.0.3 spawns <resources>/pcsvr/linux/pcsvr -f pcsvr-api.yaml when nothing
#     answers on 127.0.0.1:60000, 1.1 never does: launch.sh starts it (tools/pcsvr_start.sh).
#     Tiiny ships no Linux build, so we build ours.
#     Needs cargo (rustup.rs); without it everything else still installs.
run install -m 0755 "$HERE/tools/launch.sh" "$CLONE/launch.sh"
run install -D -m 0755 "$HERE/tools/pcsvr_start.sh" "$CLONE/tools/pcsvr_start.sh"
PCS="$RES/pcsvr/linux"
PCSVR_NEW=0
if command -v cargo >/dev/null 2>&1; then
  if [[ $DRY == 1 ]]; then
    echo "DRY: tools/build_pcsvr.sh --dest <tmp> and install pcsvr into $PCS"
  else
    "$HERE/tools/build_pcsvr.sh" --dest "$TMP/pcsvr" >"$TMP/pcsvr-build.log" 2>&1 \
      || { cat "$TMP/pcsvr-build.log" >&2; say "pcsvr build failed (log above)"; exit 1; }
    mkdir -p "$PCS"
    # keep whatever was there (e.g. the old Python shim) once, for --uninstall
    if [[ -f "$PCS/pcsvr" && ! -f "$PCS/pcsvr.before-install" && $(head -c2 "$PCS/pcsvr") == '#!' ]]; then
      cp -p "$PCS/pcsvr" "$PCS/pcsvr.before-install"
    fi
    install -m 0755 "$TMP/pcsvr/pcsvr" "$PCS/pcsvr"
    # the app refuses to start the service without this file; device identity
    # is read from the device itself, the file only holds address and fallbacks
    [[ -f "$PCS/pcsvr-api.yaml" ]] || install -m 0644 "$HERE/pcsvr-rs/pcsvr-api.yaml.example" "$PCS/pcsvr-api.yaml"
    say "pcsvr: $("$PCS/pcsvr" --version) installed in $PCS"
    PCSVR_NEW=1
  fi
else
  say "cargo not found: Linux PC service NOT installed (the app may not see the device)."
  say "  install Rust (https://rustup.rs) and re-run ./install.sh"
fi

# 7c. retire the old pcsvr watchdog: it only guarded the leaking Python shim
if [[ -f "$HOME/.config/systemd/user/pcsvr-watchdog.timer" ]]; then
  run systemctl --user disable --now pcsvr-watchdog.timer || true
  run rm -f "$HOME/.config/systemd/user/pcsvr-watchdog.service" "$HOME/.config/systemd/user/pcsvr-watchdog.timer"
  run systemctl --user daemon-reload || true
  say "old pcsvr watchdog timer disabled and removed (no longer needed)"
fi
run rm -f "$CLONE/tools/pcsvr-watchdog.sh"

# 8. what the in-app update check (src/m3_update.js) reads: installed version
#    and the repository update.sh lives in
if [[ $DRY == 0 ]]; then
  python3 - "$CLONE/tiinyos-linux.json" "$VERSION" "$HERE" <<'EOF'
import json, os, sys
f, version, repo = sys.argv[1:4]
tmp = f + ".tmp"
with open(tmp, "w", encoding="utf-8") as o:
    json.dump({"version": version, "repo": repo}, o)
    o.write("\n")
os.replace(tmp, f)
EOF
fi

say "done: $VERSION installed. Restart the app ($CLONE/run.sh)."
if [[ $PCSVR_NEW == 1 ]] && pgrep -xf 'python3 ./pcsvr -f pcsvr-api.yaml' >/dev/null; then
  say "the old Python pcsvr is still running; stop it so the app starts the new one:"
  say "  pkill -xf 'python3 ./pcsvr -f pcsvr-api.yaml'"
fi
say "rollback anytime: ./install.sh --uninstall"
