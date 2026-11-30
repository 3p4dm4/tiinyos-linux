#!/usr/bin/env bash
# pcsvr_start.sh — start the Linux PC service if nothing answers on its port.
#
# TiinyOS 1.0.3 spawned <resources>/pcsvr/linux/pcsvr itself; 1.1.0 never does
# (on Windows the service is installed separately), so launch.sh calls this for
# both. The device address comes from the caller (the /etc/hosts line of the
# device names) and is passed as TIINY_DEVICE_IP, which wins over the sample
# address in pcsvr-api.yaml.
#
# Usage: pcsvr_start.sh <pcsvr-dir> [device-ip]
# Env:   PCSVR_PORT (default 60000), PCSVR_WAIT (seconds, default 5)
# Exit:  0 already running or started and answering; 1 missing binary or no answer.
set -uo pipefail
DIR="${1:?usage: pcsvr_start.sh <pcsvr-dir> [device-ip]}"
IP="${2:-}"
PORT="${PCSVR_PORT:-60000}"
WAIT="${PCSVR_WAIT:-5}"

answers() { timeout 1 bash -c "</dev/tcp/127.0.0.1/$PORT" 2>/dev/null; }

if answers; then echo "pcsvr already running on :$PORT"; exit 0; fi
[[ -x "$DIR/pcsvr" ]] || { echo "pcsvr missing in $DIR"; exit 1; }

# cwd = its folder: pcsvr reads pcsvr-api.yaml and writes its log there.
# setsid + no inherited fds: the service outlives the launcher and the app. The
# redirections are on the whole subshell: on the command alone, the background
# subshell kept the caller's stdout open (a `$(pcsvr_start.sh)` never returned).
(
  cd "$DIR" || exit 1
  [[ -n $IP ]] && export TIINY_DEVICE_IP="$IP"
  exec setsid ./pcsvr -f pcsvr-api.yaml
) >/dev/null 2>&1 </dev/null &

for _ in $(seq 1 $((WAIT * 4))); do
  if answers; then echo "pcsvr started on :$PORT${IP:+ (device $IP)}"; exit 0; fi
  sleep 0.25
done
echo "pcsvr started but not answering on :$PORT after ${WAIT}s (see $DIR/pcsvr-rs.log)"
exit 1
