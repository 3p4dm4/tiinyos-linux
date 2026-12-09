#!/usr/bin/env bash
# cleanroom/run.sh — clean-machine test, HOST side.
#
# Why this exists: on 2026-12-09 a fresh Ubuntu 24.04 container that followed only the README
# found two release-blocking bugs — setup_hosts.sh stopped without a terminal for its sudo
# prompt, and npx pulled an @electron/asar that needs Node 22 while Ubuntu 24.04 ships 18.
# This script makes that test repeatable: anyone, before every release, on a host that does
# not have to be clean itself.
#
# What it does: one fresh ubuntu:24.04 container shaped like a desktop install (python3, wget,
# sudo, ca-certs, the GTK/NSS/X libraries Electron needs; deliberately NO git, curl, 7z, unzip,
# node, cargo), then tools/cleanroom/in_container.sh as unprivileged user "demo" — the README
# flow from start to finish. The container is removed with --rm; nothing of it survives.
#
# --network host: the container reaches the Pocket through THIS host, so --ip is the address
# this host uses. The container clones from github.com, so --branch must exist on GitHub —
# a branch that lives only on your laptop is not what gets tested.
#
# Usage: tools/cleanroom/run.sh --ip <pocket-ip> [--branch BRANCH] [--engine podman|docker] [--out DIR]
#
#   --ip      required. The Pocket's address reachable from this host (Wi-Fi or USB — the
#             address the Tiiny app or your router shows).
#   --branch  branch to clone (default: the current branch of this repo). Must be on GitHub.
#   --engine  podman if present, else docker, else this script stops and says so.
#   --out     where the evidence goes (default ./cleanroom-out): run.log, screen.xwd.
#
# No sudo here: rootless podman is enough. The test needs a Pocket, so CI does not run it.
set -euo pipefail

IP="" BRANCH="" ENGINE="" OUT=""
usage() { sed -n '3,26p' "$0" | sed 's/^# \{0,1\}//'; }

T="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$T/../.." && pwd)"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --ip)      IP="${2:?--ip needs the Pocket address}"; shift 2 ;;
    --branch)  BRANCH="${2:?--branch needs a branch name}"; shift 2 ;;
    --engine)  ENGINE="${2:?--engine needs podman or docker}"; shift 2 ;;
    --out)     OUT="${2:?--out needs a directory}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown argument: $1" >&2; usage >&2; exit 1 ;;
  esac
done

[[ -n "$IP" ]] || { echo "error: --ip is required (the Pocket address this host uses)" >&2; usage >&2; exit 1; }
# Digits/dots for IPv4, hex/colons for IPv6 — and nothing that a shell could execute:
# the value crosses into the container inside a double-quoted command string.
[[ "$IP" =~ ^[0-9A-Za-z:.]+$ ]] || { echo "error: --ip is not an address: $IP" >&2; exit 1; }

if [[ -z "$BRANCH" ]]; then
  BRANCH="$(git -C "$REPO" rev-parse --abbrev-ref HEAD)"
  [[ "$BRANCH" == HEAD ]] && { echo "error: detached HEAD here, pass --branch" >&2; exit 1; }
  echo "branch not given: using the current one, $BRANCH (it must be on GitHub)"
fi
[[ "$BRANCH" =~ ^[A-Za-z0-9._/-]+$ ]] || { echo "error: not a branch name: $BRANCH" >&2; exit 1; }

if [[ -z "$ENGINE" ]]; then
  if command -v podman >/dev/null 2>&1; then ENGINE=podman
  elif command -v docker >/dev/null 2>&1; then ENGINE=docker
  else echo "error: no container engine found (need podman or docker)" >&2; exit 1; fi
fi
[[ "$ENGINE" == podman || "$ENGINE" == docker ]] || { echo "error: --engine must be podman or docker" >&2; exit 1; }

OUT="${OUT:-$PWD/cleanroom-out}"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"

echo "engine=$ENGINE  branch=$BRANCH  pocket=$IP  out=$OUT"
rc=0
"$ENGINE" run --rm --network host -t \
  -e POCKET_IP="$IP" -e BRANCH="$BRANCH" \
  -v "$T:/t:ro,Z" -v "$OUT:/out:Z" \
  docker.io/library/ubuntu:24.04 bash -c '
set -eo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
# What an Ubuntu 24.04 desktop already ships: python3, wget, sudo, ca-certs and the GTK/NSS/X
# libraries Electron needs. NOT installed on purpose: git curl p7zip-full unzip nodejs npm cargo
# wmctrl — setup.sh has to name them, that is the point. (No imagemagick: its deps 404 on some
# mirrors; the screenshot stays a raw .xwd and is converted on the host.)
apt-get install -y -qq sudo python3 wget ca-certificates iproute2 xvfb x11-apps \
  libgtk-3-0t64 libnss3 libasound2t64 libgbm1 libxss1 libxtst6 libsecret-1-0 libnotify4 xdg-utils >/dev/null
for t in git curl 7z unzip node npx cargo; do command -v $t >/dev/null && echo "UNEXPECTED preinstalled: $t"; done
useradd -m -s /bin/bash demo && echo "demo ALL=(ALL) NOPASSWD:ALL" >/etc/sudoers.d/demo
chmod 777 /out
su - demo -c "POCKET_IP=$POCKET_IP BRANCH=$BRANCH bash /t/in_container.sh" 2>&1 | tee /out/run.log
' || rc=$?

echo
echo "evidence in $OUT: run.log, screen.xwd"
echo "screenshot to png (needs imagemagick, on the host):  convert xwd:screen.xwd screen.png"
exit "$rc"
