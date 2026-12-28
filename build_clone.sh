#!/usr/bin/env bash
# build_clone.sh — assemble a runnable TiinyOS Linux "clone": official bundle
# (downloaded by you from Tiiny's public CDN) + the upstream Electron it was built with.
# Nothing proprietary is shipped in this repository: you download the official
# artifacts yourself, exactly as the vendor's updater would.
#
# Usage: ./build_clone.sh [--dest DIR] [--version X.Y.Z|latest]
#
#   --version  default TIINYOS_VERSION below, the newest release tested with this
#              repo (the others tested are in TESTED; tools/bump_tiinyos.py keeps
#              both up to date). `latest` takes the newest release on Tiiny's
#              server; any other X.Y.Z is accepted too. An untested release is fine
#              when Tiiny changed nothing the patches hook into — if it did,
#              install.sh stops and names the place ("bundle drifted"), it never
#              half-patches.
set -euo pipefail
DEST="${HOME}/.local/tiinyos-clone"
TIINYOS_VERSION=1.1.7
TESTED="1.1.7 1.1.2 1.1.1 1.1.0 1.0.3"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --dest) DEST="$2"; shift 2 ;;
    --version) TIINYOS_VERSION="$2"; shift 2 ;;
    -h|--help) sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 1 ;;
  esac
done

CDN="https://files.tiinycdn.com/update/blobs"
on_cdn() { curl -sfI -m 10 -o /dev/null "$CDN/tiinyos-$1-windows-amd64.exe"; }

for t in curl 7z unzip; do command -v "$t" >/dev/null || { echo "missing: $t" >&2; exit 1; }; done

if [[ "$TIINYOS_VERSION" == latest ]]; then
  # Tiiny publishes no index: walk the patch numbers of minors 1.1–1.3 and keep
  # the highest one that exists (three misses in a row end a minor).
  best=""
  for minor in 1 2 3; do
    p=0; miss=0
    while (( miss < 3 && p < 50 )); do
      if on_cdn "1.$minor.$p"; then best="1.$minor.$p"; miss=0; else miss=$((miss + 1)); fi
      p=$((p + 1))
    done
  done
  [[ -n "$best" ]] || { echo "could not find any TiinyOS release on $CDN" >&2; exit 1; }
  TIINYOS_VERSION="$best"
  echo "latest TiinyOS on Tiiny's server: $TIINYOS_VERSION"
fi
[[ "$TIINYOS_VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "not a version: $TIINYOS_VERSION (X.Y.Z or latest)" >&2; exit 1; }
if [[ " $TESTED " != *" $TIINYOS_VERSION "* ]]; then
  echo "note: TiinyOS $TIINYOS_VERSION has not been tested with this repo (tested: $TESTED)."
  echo "      install.sh will stop and say so if Tiiny moved anything the patches need."
fi

BUNDLE_URL="$CDN/tiinyos-${TIINYOS_VERSION}-windows-amd64.exe"

mkdir -p "$DEST/tools"
cd "$DEST"

echo "[1/4] official bundle"
[[ -f "bundle-${TIINYOS_VERSION}.exe" ]] || curl -fL --retry 3 -o "bundle-${TIINYOS_VERSION}.exe" "$BUNDLE_URL"
echo "[2/4] extract app.asar from the NSIS installer"
rm -rf nsis; mkdir nsis
7z x -onsis "bundle-${TIINYOS_VERSION}.exe" '$PLUGINSDIR/app-64.7z' >/dev/null
A7Z="$(find nsis -name 'app-64.7z' | head -1)"; [ -n "$A7Z" ] || { echo "app-64.7z not found inside the installer" >&2; exit 1; }
7z x -oapp "$A7Z" 'resources/app.asar' 'resources/app.asar.unpacked/*' 'TiinyOS.exe' >/dev/null
rm -rf nsis

# Each TiinyOS release runs on the Electron it was built with: read it from the
# Windows executable ("Electron/<version>"), so a new release needs no edit here.
ELECTRON_VERSION="$(grep -aoE 'Electron/[0-9]+\.[0-9]+\.[0-9]+' app/TiinyOS.exe 2>/dev/null | head -1 | cut -d/ -f2 || true)"
rm -f app/TiinyOS.exe
if [[ -z "$ELECTRON_VERSION" ]]; then
  case "$TIINYOS_VERSION" in             # the releases we know, if the read fails
    1.1.0|1.1.1|1.1.2) ELECTRON_VERSION=45.2.2 ;;
    1.0.3) ELECTRON_VERSION=37.4.0 ;;
    *) echo "could not read the Electron version from TiinyOS $TIINYOS_VERSION" >&2; exit 1 ;;
  esac
fi
ELECTRON_URL="https://github.com/electron/electron/releases/download/v${ELECTRON_VERSION}/electron-v${ELECTRON_VERSION}-linux-x64.zip"

echo "[3/4] Electron ${ELECTRON_VERSION} (linux-x64)"
[[ -f "electron-${ELECTRON_VERSION}.zip" ]] || curl -fL --retry 3 -o "electron-${ELECTRON_VERSION}.zip" "$ELECTRON_URL"
rm -rf electron electron-bin; mkdir electron-bin
unzip -q "electron-${ELECTRON_VERSION}.zip" -d electron-bin
mv electron-bin electron
mv electron/electron electron/tiinyos 2>/dev/null || true
chmod +x electron/tiinyos
mkdir -p electron/resources
mv -f app/resources/app.asar electron/resources/app.asar
cp -a app/resources/app.asar.unpacked electron/resources/ 2>/dev/null || true
rm -rf app

echo "[4/4] launcher"
cat > run.sh <<EOF
#!/bin/bash
exec $DEST/electron/tiinyos --no-sandbox --ozone-platform=x11 "\$@" $DEST/electron/resources/app.asar
EOF
chmod +x run.sh

# setup.sh does the remaining steps itself
[[ -n "${TIINY_FROM_SETUP:-}" ]] && { echo "Clone assembled in $DEST."; exit 0; }

cat <<'EOF'

Clone assembled. Two manual steps remain (they need root / per-network knowledge):

  1. Device name resolution — the app resolves *.api.tiiny hostnames to the
     Pocket's USB network IP. Add to /etc/hosts (IP of the device, e.g. from
     `ip addr` on the usb0/usb1 interface):
        the two lines in docs/network.md (14 names), with your device IP

  2. Run it:  ~/.local/tiinyos-clone/run.sh
     Then apply the feature pack:  ./install.sh --clone-dir <DIR>
EOF
