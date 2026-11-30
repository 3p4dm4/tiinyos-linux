# pcsvr-rs — the Linux PC service, in Rust

Drop-in replacement for the Python `pcsvr` shim that TiinyOS starts on Linux
(`resources/pcsvr/linux/pcsvr.py`). Same wire contract, no interpreter, and
**bounded by design**: that Python shim leaks one thread per connection and
one per websocket reconnect (~50/min under the app's reconnect pattern, 13k
threads and an EMFILE death after ~1.5 days — `docs/pcsvr-thread-leak.md`),
so every resource here has an explicit cap and every thread has an exit
condition. The leak is in our compat shim, not in Tiiny's own code.

Zero runtime dependencies (`std` only), `#![forbid(unsafe_code)]`, one static-ish
binary (~640 KB, links libc + libgcc only).

## Build

```bash
tools/build_pcsvr.sh --test          # test + build, stages in dist/pcsvr/
tools/build_pcsvr.sh --dest /tmp/x   # build only, stage elsewhere
```

or directly:

```bash
cd pcsvr-rs && cargo build --release && ./target/release/pcsvr --help
```

## Run

```bash
./pcsvr -f pcsvr-api.yaml            # exactly how TiinyOS starts the shim
TIINY_DEVICE_IP=172.20.31.109 ./pcsvr --port 60000
```

The device identity is **never hardcoded**: at startup and every
`ProbeIntervalMs` the service reads
`http://<DeviceIp>:<DeviceDiscovery.HTTPPort>/device.json` and builds its
device snapshot from the answer (serial, name, ip; a uuid too if the device ever sends one). The `Shim.*` identity
keys in the config are only fallbacks for a device that does not answer —
leave them empty and the values come from the device itself.
`pcsvr-api.yaml.example` shows the file; the real one is per machine and is
not committed.

## Contract (what the TiinyOS app sees)

JSON shape matches the Python shim byte-for-byte in ordering and spacing
(`{"ok": true, ...}`), because the app parses it.

| method | path | response |
|---|---|---|
| `GET` | `/status` | `{"ok":true,"status":"running","service_status":"running","running":true,"installed":true,"enabled":true,"platform":"linux","version":"0.1.36-shim","device_count":N}` |
| `GET` | `/devices`, `/api/v1/devices` | `{"ok":true,"device_count":N,"devices":[snap],"local_devices":[snap],"selected_device":null}` |
| `POST` | `/devices`, `/api/v1/devices` | same, but a reachable device is reported as selected (shim behaviour) |
| `POST` | `/select_device` | `{"ok":true,"selected_device":"<serial>","auto_selected":false,"devices":[...]}` |
| `GET` | `/devices_list/ws` | WebSocket upgrade (see below) |
| anything else | any | `404 {"ok":false,"error":"not implemented","path":"<path>"}` |

The version string stays `0.1.36-shim` on `/status` because the app may gate on
it; the Rust build identifies itself with `pcsvr --version`.

A device that is not answering is simply absent from the snapshots
(`device_count: 0`) — no crash, no retry storm; the probe loop keeps trying on
its own interval.

### WebSocket `/devices_list/ws`

Standard RFC 6455 server (masked client frames required, ping/pong, close
handshake). The first frame and every `WsIntervalMs` after it:

```json
{"event":"connection","data":{"devices":[snap],"local_devices":[snap],"selected_device":null}}
```

`selected_device` is the snapshot object once a device has been selected, `null`
before. Outgoing frames are never masked (server → client). A frame larger than
4 MB or more than 16 live sessions → oldest session evicted.

## Bounds (the leak-proof part)

| resource | cap | what happens at the cap |
|---|---|---|
| websocket sessions | 16 (`MaxWebSockets`) | oldest is closed and evicted |
| connection threads | 256 (`MaxConnections`) | new connection is closed immediately (fail fast, no queue) |
| requests per keep-alive connection | 1000 | connection closed after the response |
| connection lifetime | 600 s | closed after the response |
| websocket lifetime | 3600 s | session ends (the app reconnects) |
| idle HTTP connection | 15 s | closed |
| websocket read | 500 ms per turn | loop re-checks timers, interval and liveness |
| log file | 2 MB | rotated to `<log>.old` |

Every thread is either the accept thread, the probe thread, or a connection
thread that exits on socket close, read/write error, idle timeout, request cap
or lifetime cap. Nothing is retried forever and nothing is spawned per timer tick.

`tests/leak.rs` proves it: 500 sequential websockets and 500 HTTP connections
against a live server, then thread count and fd count must return to baseline.

## Config

Precedence: **env > file > default**. Keys read from `pcsvr-api.yaml`:

| key | env | default |
|---|---|---|
| `Host` | `PCSVR_HOST` | `127.0.0.1` |
| `Port` | `PCSVR_PORT` | `60000` |
| `Shim.DeviceIp` | `TIINY_DEVICE_IP` | `172.20.31.109` (USB /30 example from the device docs) |
| `DeviceDiscovery.HTTPPort` | `TIINY_DEVICE_PORT` | `39218` |
| `Shim.DeviceId` / `Shim.SerialNumber` | — | empty (identity comes from `device.json`) |
| `Shim.Uuid` | — | empty |
| `Shim.DeviceName` | — | empty |
| `Shim.WsIntervalMs` | `PCSVR_WS_INTERVAL_MS` | `3000` |
| `Shim.WsReadTimeoutMs` | `PCSVR_WS_READ_TIMEOUT_MS` | `500` |
| `Shim.ProbeIntervalMs` | `PCSVR_PROBE_INTERVAL_MS` | `5000` |
| `Shim.ProbeTimeoutMs` | `PCSVR_PROBE_TIMEOUT_MS` | `3000` |
| `Shim.MaxWebSockets` | `PCSVR_MAX_WS` | `16` |
| `Shim.MaxConnections` | `PCSVR_MAX_CONNECTIONS` | `256` |
| `Shim.LogPath` | `PCSVR_LOG` | `pcsvr-rs.log` (empty = no file) |
| `Shim.LogMaxBytes` | `PCSVR_LOG_MAX_BYTES` | `2000000` |

Unknown keys and the vendor file's other blocks (WireGuard, DNS, SSHProxy,
WebUI, …) are ignored, so the vendor `pcsvr-api.yaml` can be reused as-is.
Log timestamps are **UTC** (same clock as the HTTP `Date` header).
Request bodies are never logged — the app posts the device auth key on every
reconnect — only their size and top-level JSON key names.

## Tests

```bash
cargo test --offline                      # 72 tests
cargo test --offline -- --test-threads=1  # required for tests/leak.rs
```

* unit: SHA-1 (FIPS vectors), base64 (RFC 4648), JSON round-trip + CPython
  shape, YAML-subset config, log rotation, websocket framing, arg parsing.
* `tests/http_contract.rs`: payload shapes, keep-alive, split bodies, malformed
  requests, offline device, identity fallback, no device at all.
* `tests/websocket.rs`: handshake (RFC accept value), connection frame, repeat
  interval, ping/pong (incl. split across TCP writes), close handshake, cap
  eviction, unmasked frame rejection, HTTP while a WS is open.
* `tests/leak.rs`: thread/fd reclamation after 500 websockets, 500 HTTP
  connections, stalled clients, and connection-cap recovery.

Tests bind `127.0.0.1` on an **ephemeral** port (port 0) against a fake device
in-process: they never touch port 60000, a real Pocket, or `~/.config/TiinyOS`.
Tests that read process-wide counters take a lock so they never overlap.

## How it gets installed

`install.sh` runs `tools/build_pcsvr.sh` (needs `cargo`) and puts the binary at
`<clone>/electron/resources/pcsvr/linux/pcsvr`; if no `pcsvr-api.yaml` is there
it copies the example. TiinyOS 1.0.3 spawns `pcsvr -f <dir>/pcsvr-api.yaml`
(cwd = that dir, detached) whenever nothing answers on port 60000; TiinyOS 1.1
never does, so `launch.sh` (the desktop icon) starts it the same way through
`tools/pcsvr_start.sh`, with `TIINY_DEVICE_IP` from the `/etc/hosts` line of
the device names — no watchdog, no unit file. `install.sh` also disables and removes the old
`pcsvr-watchdog` timer, which only existed to restart the leaking Python shim,
and keeps that shim as `pcsvr.before-install` for `--uninstall`.

Switching a running machine over:

```bash
./install.sh                                    # build + install, retires the watchdog
pkill -xf 'python3 ./pcsvr -f pcsvr-api.yaml'   # stop the old shim
# quit the app and start it from the desktop icon (launch.sh starts the new pcsvr); check with
curl -s localhost:60000/status
```

## Device fields: verified vs assumed

Written without a device (an evaluation was running), then checked on a real
Tiiny Pocket over USB on 2026-11-19 after the install (key names of
`device.json` read, values not recorded):

| fact | status |
|---|---|
| `GET http://<ip>:39218/device.json`, no auth, is the reachability probe | **verified** in the device docs (`DEVICE-API.md`) and in what the Python shim did |
| device.json carries name, IPv4/IPv6, `usb.network`, `device_ip`, `host_ip`, metadata URLs | **verified** in the device docs |
| device.json carries the serial as `serial_number` | **verified** on a real device: the service's `device_id` equals it, and the app connects with it (no "PC service snapshot unavailable" after the switch) |
| device.json carries a uuid | **verified absent** on a real device (identity-like keys: `device_name`, `serial_number`, `hostname`, `service.instance_name`). The `uuid` in the snapshot is empty unless `Shim.Uuid` is set; the code still tries `uuid`/`device_uuid`/`guid` in case a firmware adds it |
| the `device_id` the app compares is the **serial** (`TNYM…`), not the uuid | **verified** from the shim's own comment and the app's connect flow |
| the snapshot field names (`device_ip`, `local`, `usb`, `reachable`, `connection_type`, `is_activated`, `addresses`, `preferred_endpoints`, `last_seen_at`, `metadata_url`) | copied from the Python shim, which is what the app was seen to accept |

If a device answers device.json with different key names, the only file to
touch is `src/device.rs` (`identity_from`). Not checked yet: whether the app
needs a uuid in any flow (with `Shim.Uuid` empty, on a fresh install).

## Known limits

* No signal handler (std cannot install one without a libc dependency):
  SIGTERM/SIGINT use the default disposition, the process dies and the kernel
  closes its sockets. That is what the app expects.
* Only what the app actually calls is implemented; the Windows pcsvr's extra
  subsystems (WireGuard, DNS, SSH proxy, Web UI) are not reproduced and their
  config keys are ignored on purpose.
* `device.json` is read over HTTP with no TLS, same as the shim.
