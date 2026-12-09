#!/usr/bin/env bash
# build_clone.sh — assemble a runnable TiinyOS Linux "clone": official bundle
# (downloaded by you from Tiiny's public CDN) + the upstream Electron it was built with.
# Nothing proprietary is shipped in this repository: you download the official
# artifacts yourself, exactly as the vendor's updater would.
#
# Usage: ./build_clone.sh [--dest DIR] [--version 1.1.2|1.1.1|1.1.0|1.0.3]
set -euo pipefail
DEST="${HOME}/.local/tiinyos-clone"
TIINYOS_VERSION=1.1.2
while [[ $# -gt 0 ]]; do
  case "$1" in
    --dest) DEST="$2"; shift 2 ;;
    --version) TIINYOS_VERSION="$2"; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 1 ;;
  esac
done
# Each TiinyOS release runs on the Electron it was built with (read from the
# Windows TiinyOS.exe: "Electron/<version>").
case "$TIINYOS_VERSION" in
  1.1.0|1.1.1|1.1.2) ELECTRON_VERSION=45.2.2 ;;
  1.0.3) ELECTRON_VERSION=37.4.0 ;;
  *) echo "unsupported TiinyOS version: $TIINYOS_VERSION (1.1.2, 1.1.1, 1.1.0 or 1.0.3)" >&2; exit 1 ;;
esac

BUNDLE_URL="https://files.tiinycdn.com/update/blobs/tiinyos-${TIINYOS_VERSION}-windows-amd64.exe"
ELECTRON_URL="https://github.com/electron/electron/releases/download/v${ELECTRON_VERSION}/electron-v${ELECTRON_VERSION}-linux-x64.zip"
# NOTE: verify both URLs and the Electron version against
# analysis/00_artifact_manifest.md in the project before trusting mirrors.

for t in curl 7z unzip; do command -v "$t" >/dev/null || { echo "missing: $t" >&2; exit 1; }; done
mkdir -p "$DEST/tools"
cd "$DEST"

echo "[1/4] official bundle"
[[ -f "bundle-${TIINYOS_VERSION}.exe" ]] || curl -fL --retry 3 -o "bundle-${TIINYOS_VERSION}.exe" "$BUNDLE_URL"
echo "[2/4] extract app.asar from the NSIS installer"
rm -rf nsis; mkdir nsis
7z x -onsis "bundle-${TIINYOS_VERSION}.exe" '$PLUGINSDIR/app-64.7z' >/dev/null
A7Z="$(find nsis -name 'app-64.7z' | head -1)"; [ -n "$A7Z" ] || { echo "app-64.7z not found inside the installer" >&2; exit 1; }
7z x -oapp "$A7Z" 'resources/app.asar' 'resources/app.asar.unpacked/*' >/dev/null
rm -rf nsis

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
