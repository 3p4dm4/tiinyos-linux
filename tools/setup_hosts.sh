#!/usr/bin/env bash
# setup_hosts.sh — point the device names the TiinyOS app uses at the Pocket,
# inside a marked block of /etc/hosts, so the change is idempotent and removable.
#
# Usage:
#   tools/setup_hosts.sh [--ip ADDR] [--dry-run] [--remove] [--status] [--hosts-file PATH]
#
#   --ip ADDR      the Pocket's address. Without it the device is looked for on
#                  the USB link: every interface holding a /30 is one, and the
#                  Pocket is the OTHER usable host of that /30 (local
#                  172.23.6.166/30 -> device 172.23.6.165), accepted only when
#                  it answers GET http://PEER:39218/device.json with 200 + JSON.
#                  Over Wi-Fi there is no /30 to read: pass the address the
#                  Tiiny app (or your router) shows for the device.
#   --dry-run      print a unified diff, change nothing
#   --remove       drop the managed block, leave the rest of the file alone
#   --status       print one JSON line (block, addresses, names present, hand-made
#                  lines) and change nothing; used by Device › Connection
#   --hosts-file   file to edit (default /etc/hosts; env TIINY_HOSTS_FILE)
#   agent apps: names listed in ${TIINY_AGENT_HOSTS_FILE:-~/.config/tiinyos-linux/agent-hosts} (written by the Device window › Connection check after sign-in) add a third block line
#
# Lines outside the block are never edited: names pinned by hand on the target IP
# are left as they are, names pinned on another IP stop the script and are
# printed, so nothing gets silently shadowed.
#
# Exit codes: 0 done or nothing to do, 1 usage / cannot write,
# 2 no device found, 3 the names are pinned to a different address.
set -euo pipefail

# The 14 device names, same order as HOSTS in src/m3_netcheck.js and the manual
# block in docs/network.md. Two lines only because some lines get long; the
# split is after the 10th name.
NAMES=(
  api.tiiny auth.api.tiiny wifi.api.tiiny kb.api.tiiny chat-history.api.tiiny
  tts.api.tiiny p8800.api.tiiny openai.api.tiiny connector.api.tiiny backup.managed.tiiny
  agent-services.api.tiiny hardware-upgrade.api.tiiny anthropic.api.tiiny ollama.api.tiiny
)
BEGIN_MARK="# BEGIN tiinyos-linux api names (managed by tools/setup_hosts.sh)"
END_MARK="# END tiinyos-linux api names"
declare -A IS_NAME=()
for n in "${NAMES[@]}"; do IS_NAME["$n"]=1; done

usage() {
  sed -n '2,27p' "$0" | sed 's/^# \{0,1\}//'
}
say() { printf '[setup_hosts] %s\n' "$*"; }
die() { printf '[setup_hosts] %s\n' "$*" >&2; exit 1; }

# ---- arguments -------------------------------------------------------------
IP=""
DRY=0
REMOVE=0
STATUS=0
HOSTS_FILE="${TIINY_HOSTS_FILE:-/etc/hosts}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --ip)         IP="${2:-}"; shift 2 ;;
    --dry-run)    DRY=1; shift ;;
    --remove)     REMOVE=1; shift ;;
    --status)     STATUS=1; shift ;;
    --hosts-file) HOSTS_FILE="${2:-}"; shift 2 ;;
    -h|--help)    usage; exit 0 ;;
    *) printf 'unknown argument: %s\n\n' "$1" >&2; usage >&2; exit 1 ;;
  esac
done

# ---- device address ---------------------------------------------------------
valid_ipv4() { # dotted IPv4, each octet 0-255, no leading zeros
  local ip="$1" o
  [[ "$ip" =~ ^(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})$ ]] || return 1
  local IFS=.
  for o in $ip; do (( o <= 255 )) || return 1; done
  return 0
}

ip_to_int() { local a b c d; IFS=. read -r a b c d <<<"$1"; echo $(( (a << 24) + (b << 16) + (c << 8) + d )); }
int_to_ip() { local n=$1; echo "$(( (n >> 24) & 255 )).$(( (n >> 16) & 255 )).$(( (n >> 8) & 255 )).$(( n & 255 ))"; }

peer_of_30() { # the other usable host of the /30 that holds $1 (prints an int)
  local n host
  n="$(ip_to_int "$1")"
  host=$(( n & 3 ))
  (( host == 1 || host == 2 )) || return 1
  echo $(( (n & ~3) + (3 - host) ))
}

device_answers() { # 200 + a JSON body on the Pocket's unauthenticated endpoint
  local code
  code="$(curl -s -m 2 -o "$WORK/device.json" -w '%{http_code}' "http://$1:39218/device.json" 2>/dev/null || true)"
  [[ "$code" == "200" ]] || return 1
  grep -Eq '^[[:space:]]*[\[{]' "$WORK/device.json" || return 1
  return 0
}

detect_device_ip() { # the Pocket on the USB link, by its /30; prints its address
  command -v ip >/dev/null 2>&1 || return 1
  local addr cidr peer_int peer
  while read -r cidr; do
    [[ "$cidr" == */30 ]] || continue
    addr="${cidr%%/*}"
    peer_int="$(peer_of_30 "$addr")" || continue
    peer="$(int_to_ip "$peer_int")"
    if device_answers "$peer"; then echo "$peer"; return 0; fi
  done < <(ip -4 -o addr show | awk '{ for (i = 1; i <= NF; i++) if ($i == "inet") { print $(i + 1); break } }')
  return 1
}

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

if [[ -n "$IP" ]]; then
  valid_ipv4 "$IP" || die "not an IPv4 address: $IP (expected e.g. --ip 172.23.6.165)"
elif (( STATUS == 1 )); then
  IP="$(detect_device_ip)" || IP=""            # status: no device is an answer, not an error
elif (( REMOVE == 0 )); then
  IP="$(detect_device_ip)" || {
    say "no Tiiny Pocket found on a USB /30 link."
    say "  plug the Pocket in via USB, or pass --ip <address>"
    say "  (Wi-Fi: the IP shown in the Tiiny app, or your router's client list)"
    exit 2
  }
  say "device found on the USB link: $IP"
fi

[[ -f "$HOSTS_FILE" ]] || die "no such file: $HOSTS_FILE"

# ---- split the current file into "outside the block" and the block ----------
declare -a CUR=()
mapfile -t CUR < "$HOSTS_FILE"
declare -a BODY=()          # every line outside a managed block
declare -a INBLOCK=()       # the lines inside it
INSERT=-1                   # where in BODY the block was (-1 = there was none)
in_block=0
for line in "${CUR[@]}"; do
  if (( in_block == 0 )); then
    if [[ "$line" == "# BEGIN tiinyos-linux api names"* ]]; then
      in_block=1
      (( INSERT < 0 )) && INSERT=${#BODY[@]}
      continue
    fi
    [[ "$line" == "# END tiinyos-linux api names"* ]] && continue   # stray END: dropped
    BODY+=("$line")
  else
    if [[ "$line" == "# END tiinyos-linux api names"* ]]; then in_block=0; else INBLOCK+=("$line"); fi
  fi
done
(( in_block == 1 )) && say "warning: BEGIN without END — the rest of the file is treated as our block and rewritten"

# ---- agent-store app names (optional third block line) ----------------------
# Names the Device window › Connection check wrote for the agent-store web apps
# installed on the Pocket (docs/agent-store.md). Only well-formed
# <id>.agent.tiiny.local names count; every other line is ignored silently.
# Read before the hand-pinned check: "everything is already there by hand" must
# include these names too.
AGENT_HOSTS_FILE="${TIINY_AGENT_HOSTS_FILE:-$HOME/.config/tiinyos-linux/agent-hosts}"
AGENT_RE='^[a-z0-9][a-z0-9-]{0,62}\.agent\.tiiny\.local$'
declare -a AGENT_NAMES=()
if [[ -f "$AGENT_HOSTS_FILE" ]]; then
  while IFS= read -r line; do
    [[ "$line" =~ $AGENT_RE ]] && AGENT_NAMES+=("$line")
  done < "$AGENT_HOSTS_FILE"
  if (( ${#AGENT_NAMES[@]} > 0 )); then
    mapfile -t AGENT_NAMES < <(printf '%s\n' "${AGENT_NAMES[@]}" | sort -u)
  fi
fi

# ---- --status: one JSON line, nothing written -------------------------------
if (( STATUS == 1 )); then
  json_str() { local v="${1//\\/\\\\}"; v="${v//\"/\\\"}"; printf '"%s"' "$v"; }
  block_ip=""
  for line in "${INBLOCK[@]}"; do
    read -r first _ <<< "${line%%#*}"
    [[ -n "$first" ]] && { block_ip="$first"; break; }
  done
  # where each name resolves in this file: the first line naming it wins (glibc)
  declare -A WHERE=()
  for line in "${CUR[@]}"; do
    line="${line%%#*}"
    read -ra parts <<< "$line"
    (( ${#parts[@]} > 1 )) || continue
    for name in "${parts[@]:1}"; do [[ -n "${WHERE[${name,,}]:-}" ]] || WHERE["${name,,}"]="${parts[0]}"; done
  done
  target="${IP:-$block_ip}"
  count_present() { local n c=0; for n in "$@"; do
      if [[ -n "$target" ]]; then [[ "${WHERE[$n]:-}" == "$target" ]] && c=$((c + 1))
      else [[ -n "${WHERE[$n]:-}" ]] && c=$((c + 1)); fi
    done; echo "$c"; }
  declare -A WATCH=()
  for n in "${NAMES[@]}" "${AGENT_NAMES[@]}"; do WATCH["$n"]=1; done
  hand=0
  for line in "${BODY[@]}"; do
    line="${line%%#*}"
    read -ra parts <<< "$line"
    (( ${#parts[@]} > 1 )) || continue
    for name in "${parts[@]:1}"; do [[ -n "${WATCH[${name,,}]:-}" ]] && { hand=$((hand + 1)); break; }; done
  done
  printf '{"hostsFile":%s,"block":%s,"blockIp":%s,"deviceIp":%s,"names":{"total":%d,"present":%d},"agents":{"total":%d,"present":%d},"handLines":%d}\n' \
    "$(json_str "$HOSTS_FILE")" "$( (( INSERT >= 0 )) && echo true || echo false )" \
    "$( [[ -n "$block_ip" ]] && json_str "$block_ip" || echo null )" \
    "$( [[ -n "$IP" ]] && json_str "$IP" || echo null )" \
    "${#NAMES[@]}" "$(count_present "${NAMES[@]}")" \
    "${#AGENT_NAMES[@]}" "$( (( ${#AGENT_NAMES[@]} )) && count_present "${AGENT_NAMES[@]}" || echo 0 )" "$hand"
  exit 0
fi

# ---- names pinned by hand, outside the block --------------------------------
if (( REMOVE == 0 )); then
  declare -a FOREIGN=()
  for line in "${BODY[@]}"; do
    line="${line%%#*}"
    [[ -n "${line//[[:space:]]/}" ]] || continue
    read -r hand_ip rest <<< "$line"
    read -ra rest_parts <<< "$rest"
    for name in "${rest_parts[@]}"; do
      [[ -n "${IS_NAME[${name,,}]:-}" ]] && { FOREIGN+=("$line"); break; }
    done
  done
  if (( ${#FOREIGN[@]} > 0 )); then
    conflict=0
    for line in "${FOREIGN[@]}"; do
      read -r hand_ip _rest <<< "$line"
      [[ "$hand_ip" != "$IP" ]] && conflict=1
    done
    if (( conflict == 1 )); then
      say "these lines already pin the device names to another address:"
      for line in "${FOREIGN[@]}"; do printf '  %s\n' "$line"; done
      say "remove them (they win over our block) or rerun with the right --ip."
      exit 3
    fi
    # all on the right address: done only if every name is there (an older
    # hand-made line often lacks the last four); otherwise the block adds the
    # missing ones — a repeated name on the same address is harmless
    # every name on a hand-made line for this address (agent names may sit on a
    # line of their own, without any of the 14)
    declare -A HAND=()
    for line in "${BODY[@]}"; do
      line="${line%%#*}"
      read -ra parts <<< "$line"
      [[ ${#parts[@]} -gt 1 && "${parts[0]}" == "$IP" ]] || continue
      for name in "${parts[@]:1}"; do HAND["${name,,}"]=1; done
    done
    WANTED=("${NAMES[@]}" "${AGENT_NAMES[@]}")
    missing=0
    for n in "${WANTED[@]}"; do [[ -n "${HAND[$n]:-}" ]] || missing=$((missing + 1)); done
    if (( missing == 0 )); then
      say "already configured by hand, nothing to do: $HOSTS_FILE"
      exit 0
    fi
    say "$missing of the ${#WANTED[@]} names are missing from the lines added by hand: adding the block"
  fi
fi

# ---- build the new file -----------------------------------------------------
declare -a BLOCK=()
if (( REMOVE == 0 )); then
  BLOCK=("$BEGIN_MARK" "$IP ${NAMES[*]:0:10}" "$IP ${NAMES[*]:10}")
  if (( ${#AGENT_NAMES[@]} > 0 )); then BLOCK+=("$IP ${AGENT_NAMES[*]}"); fi
  BLOCK+=("$END_MARK")
fi
if (( REMOVE == 1 && INSERT < 0 )); then
  say "no tiinyos-linux block in $HOSTS_FILE, nothing to remove"
  exit 0
fi
if (( REMOVE == 1 && INSERT >= ${#BODY[@]} && ${#BODY[@]} > 0 )); then
  # the block sat at the end: also drop the blank line append() had to add
  last=$(( ${#BODY[@]} - 1 ))
  [[ -z "${BODY[$last]}" ]] && unset "BODY[$last]"
fi

: > "$WORK/new"
if (( INSERT >= 0 )); then                      # rewrite the block in place
  if (( INSERT > 0 )); then printf '%s\n' "${BODY[@]:0:INSERT}" >> "$WORK/new"; fi
  if (( ${#BLOCK[@]} > 0 )); then printf '%s\n' "${BLOCK[@]}" >> "$WORK/new"; fi
  if (( INSERT < ${#BODY[@]} )); then printf '%s\n' "${BODY[@]:INSERT}" >> "$WORK/new"; fi
else                                           # no block yet: append at the end
  if (( ${#BODY[@]} > 0 )); then
    printf '%s\n' "${BODY[@]}" >> "$WORK/new"
    [[ -n "${BODY[${#BODY[@]} - 1]}" ]] && printf '\n' >> "$WORK/new"
  fi
  if (( ${#BLOCK[@]} > 0 )); then printf '%s\n' "${BLOCK[@]}" >> "$WORK/new"; fi
fi

if cmp -s "$HOSTS_FILE" "$WORK/new"; then
  say "already up to date: $HOSTS_FILE"
  exit 0
fi

if (( DRY == 1 )); then
  diff -u "$HOSTS_FILE" "$WORK/new" || true
  say "dry run: $HOSTS_FILE left untouched"
  exit 0
fi

# ---- write ------------------------------------------------------------------
if [[ -w "$HOSTS_FILE" ]]; then
  cat "$WORK/new" > "$HOSTS_FILE"
elif command -v sudo >/dev/null 2>&1 && sudo -n true 2>/dev/null; then
  # sudo without a prompt (cached credentials or NOPASSWD): works with no terminal too
  sudo -n tee "$HOSTS_FILE" < "$WORK/new" >/dev/null || die "could not write $HOSTS_FILE"
elif [[ -t 0 ]] && command -v sudo >/dev/null 2>&1; then
  say "Updating /etc/hosts (one password prompt)"
  sudo tee "$HOSTS_FILE" < "$WORK/new" >/dev/null || die "could not write $HOSTS_FILE"
elif [[ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]] && command -v pkexec >/dev/null 2>&1; then
  say "Updating /etc/hosts (one password prompt)"
  pkexec tee "$HOSTS_FILE" < "$WORK/new" >/dev/null || die "could not write $HOSTS_FILE"
else
  say "cannot write $HOSTS_FILE: it needs root, and there is no terminal or desktop to ask for"
  say "your password. Run tools/setup_hosts.sh from a terminal, or add these lines as root:"
  printf '%s\n' "${BLOCK[@]}" >&2
  exit 1
fi

if (( REMOVE == 1 )); then
  say "removed the tiinyos-linux block from $HOSTS_FILE"
  exit 0
fi

say "$IP pinned to ${#NAMES[@]} device names in $HOSTS_FILE"

# ---- verify (a warning only: the resolver may not read the file we wrote) ----
if ! command -v getent >/dev/null 2>&1; then
  say "warning: getent not available, resolution not verified"
  exit 0
fi
resolved="$(getent hosts api.tiiny 2>/dev/null | awk '{ print $1; exit }' || true)"
if [[ "$resolved" == "$IP" ]]; then
  say "OK: api.tiiny resolves to $resolved"
else
  say "warning: api.tiiny resolves to '${resolved:-nothing}' (expected $IP) — check $HOSTS_FILE and your resolver"
fi
