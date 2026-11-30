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
# Something answering is not proof it is ours: the old Python shim (it leaks
# threads) or another program can hold the port. pcsvr-rs says who it is in
# GET /version ("implementation": "pcsvr-rs …"). No curl needed.
ours() {
  local r
  r=$(timeout 2 bash -c 'exec 3<>/dev/tcp/127.0.0.1/'"$PORT"'
    printf "GET /version HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n" >&3; head -c 4096 <&3' 2>/dev/null)
  [[ $r == *'"implementation"'*'pcsvr-rs'* ]]
}

if answers; then
  if ours; then echo "pcsvr already running on :$PORT"; exit 0; fi
  echo "something else answers on :$PORT, not this pcsvr (the old Python shim? see 'ss -ltnp'): stop it and start the app again"
  exit 1
fi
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
echo "pcsvr started but not answering on :$PORT after ${WAIT}s (its log: pcsvr-rs.log in $DIR, or Shim.LogPath)"
exit 1
