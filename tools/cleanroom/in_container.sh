#!/usr/bin/env bash
# cleanroom/in_container.sh — clean-machine test, INSIDE the container, as user "demo".
#
# Started by tools/cleanroom/run.sh (host side). Env: POCKET_IP (required), BRANCH.
# It follows only the README, on a machine that starts with nothing: install what setup.sh
# names, install Rust, run setup.sh, launch the app on a virtual screen, then check the result.
#
# Not a failure: launch.sh exits 1 here. Its last step asks the window manager to prove a window
# is visible, and Xvfb has none — the app is running. The checks in the summary decide the verdict,
# which is why "app processes running" is checked separately from launch.sh's exit code.
#
# Privacy: the summary prints counts only — never device_name, never a serial. The raw
# /devices_list payload is not echoed for the same reason.
set -uo pipefail
POCKET_IP="${POCKET_IP:?}"; BRANCH="${BRANCH:-main}"
CLONE="$HOME/.local/tiinyos-clone"
log() { printf '\n##### %s\n' "$*"; }

RESULTS=()
# check "<what it proves>" <exit status of the test> [detail]
check() {
  local what="$1" rc="$2" detail="${3:-}"
  if [[ "$rc" -eq 0 ]]; then RESULTS+=("PASS  $what${detail:+  ($detail)}")
  else RESULTS+=("FAIL  $what${detail:+  ($detail)}"); fi
}

cd ~

log "STEP 1: README: sudo apt install git; git clone; (branch $BRANCH)"
sudo apt-get install -y -qq git >/dev/null 2>&1
git clone -q -b "$BRANCH" https://github.com/3p4dm4/tiinyos-linux && cd tiinyos-linux && git log --oneline -1

log "STEP 2: ./setup.sh -> install what it names"
PKGS="$(./setup.sh --ip "$POCKET_IP" </dev/null 2>&1 | sed -n 's/.*sudo apt install //p' | head -1)"
echo "setup.sh asked for: $PKGS"; sudo apt-get install -y -qq $PKGS >/dev/null 2>&1; node --version

log "STEP 3: Rust from rustup.rs (README Known issues)"
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y -q --profile minimal >/dev/null 2>&1
. "$HOME/.cargo/env"; cargo --version

log "STEP 4: ./setup.sh --ip (no terminal: sudo -n path)"
./setup.sh --ip "$POCKET_IP" </dev/null 2>&1 | grep -vE 'npm notice|^ +[0-9]|% Total|Dload' ; SETUP_EXIT=${PIPESTATUS[0]}
echo "RESULT setup exit=$SETUP_EXIT"
[[ "$SETUP_EXIT" -eq 0 ]]; check "setup exit 0" $? "exit=$SETUP_EXIT"

log "STEP 5: names resolve to the Pocket"
RESOLVED="$(getent hosts api.tiiny | awk '{print $1}' | head -1)"
echo "api.tiiny -> ${RESOLVED:-nothing} (expected $POCKET_IP)"
[[ -n "$RESOLVED" && "$RESOLVED" == "$POCKET_IP" ]]; check "api.tiiny resolves to the Pocket" $? "$RESOLVED"
HTTP_CODE="$(curl -s -m4 -o /dev/null -w '%{http_code}' http://api.tiiny:39218/device.json)"
echo "device.json by name: HTTP $HTTP_CODE"
[[ "$HTTP_CODE" == 200 ]]; check "device.json by name = 200" $? "HTTP $HTTP_CODE"

log "STEP 6: launch on a virtual screen"
Xvfb :99 -screen 0 1280x800x24 >/dev/null 2>&1 &
export DISPLAY=:99; sleep 2
"$CLONE/launch.sh" >/tmp/launch.out 2>&1; echo "launch.sh exit=$? (1 is expected under Xvfb: no window manager)"
sleep 40
for f in "$HOME/.cache/tiinyos/launch.log" "$CLONE/logs/launch.log"; do
  [[ -f "$f" ]] && { echo "--- $f"; tail -20 "$f"; }
done
echo "--- electron processes"
# By /proc/PID/exe, never by command-line text: a shell whose arguments contain
# "tiinyos-clone/electron/tiinyos" would otherwise be counted as the app (AGENTS.md, 17/11).
APP_COUNT=0; MAIN_COUNT=0
for p in $(pgrep -x tiinyos 2>/dev/null); do
  [[ "$(readlink "/proc/$p/exe" 2>/dev/null)" == */electron/tiinyos ]] || continue
  APP_COUNT=$((APP_COUNT + 1))
  tr '\0' ' ' <"/proc/$p/cmdline" 2>/dev/null | grep -q -- '--type=' || MAIN_COUNT=$((MAIN_COUNT + 1))
done
echo "app processes: $APP_COUNT (main: $MAIN_COUNT, the rest are renderers/GPU helpers)"
[[ "$APP_COUNT" -ge 1 ]]; check "app processes running (>=1)" $? "$APP_COUNT"
echo "--- pcsvr devices_list (count only: names and serials are private)"
DEVICE_COUNT="$(curl -s -m3 localhost:60000/devices_list | python3 -c '
import json, sys
try:
    print(int(json.load(sys.stdin).get("device_count", 0)))
except Exception:
    print(0)')"
echo "device_count: $DEVICE_COUNT"
[[ "$DEVICE_COUNT" -ge 1 ]]; check "PC service lists >=1 device" $? "device_count=$DEVICE_COUNT"
APPLOG="$(ls -t "$HOME/.config/TiinyOS Next/logs/"*.jsonl "$HOME/.config/TiinyOS/logs/"*.jsonl 2>/dev/null | head -1)"
echo "--- app log codes${APPLOG:+ ($APPLOG)}"
[[ -n "$APPLOG" ]] && python3 -c "
import json,sys,collections
c=collections.Counter()
for l in open(sys.argv[1]):
    try: d=json.loads(l)
    except Exception: continue
    c[(d.get('level'), str(d.get('code') or d.get('message'))[:90])]+=1
for k,n in c.most_common(25): print(n,*k)" "$APPLOG"
STARTUP_HITS=0
[[ -n "$APPLOG" ]] && STARTUP_HITS="$(grep -c 'desktop-startup' "$APPLOG" 2>/dev/null || true)"
echo "desktop-startup lines in app log: ${STARTUP_HITS:-0}"
[[ "${STARTUP_HITS:-0}" -ge 1 ]]; check "app log has desktop-startup" $? "$STARTUP_HITS lines"
echo "--- M3 lines"; grep -hE '\[M3\]' "$CLONE/logs/"*.log /tmp/launch.out 2>/dev/null | sort | uniq -c | head
xwd -root -silent > /out/screen.xwd && echo "screenshot saved as /out/screen.xwd (convert it on the host: convert xwd:screen.xwd screen.png)"

log "SUMMARY — one line per check"
pass=0; fail=0
for line in "${RESULTS[@]}"; do
  printf '%s\n' "$line"
  [[ "$line" == PASS* ]] && pass=$((pass+1)) || fail=$((fail+1))
done
printf 'clean-machine test: %d PASS, %d FAIL\n' "$pass" "$fail"
if (( fail > 0 )); then exit 1; fi
exit 0
