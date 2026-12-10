#!/bin/sh
# tiinyos-linux: (re)start Tiiny Meeting with a fresh key handoff, as Tiiny's
# macOS open.sh does.
set -eu
# shellcheck source=env.sh
. "$(dirname "$0")/env.sh"
test -x "$meeting_electron" || { echo 'Tiiny Meeting application is not installed' >&2; exit 1; }
if test "${TIINY_CONFIGURATION_APPLIED:-}" != 1; then sh "$meeting_scripts/configure.sh"; fi
meeting_stop
cd "$HOME"
# - TMPDIR: TiinyOS's staging folder is deleted when this script ends;
# - --no-sandbox: Ubuntu 24.04+ blocks the sandbox of Electron apps that are
#   not installed system-wide; TiinyOS itself runs the same way on Linux;
# - PulseaudioLoopbackForScreenShare: Chromium's system-audio capture on Linux
#   (PulseAudio or PipeWire), which Tiiny Meeting asks for to record the other
#   side of a call.
env -u ELECTRON_RUN_AS_NODE -u TMP -u TEMP TMPDIR=/tmp \
  setsid "$meeting_electron" --no-sandbox --lang=en-US \
  --enable-features=PulseaudioLoopbackForScreenShare </dev/null >/dev/null 2>&1 &
exit 0
