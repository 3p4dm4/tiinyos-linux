# The official TiinyOS app on Linux

> **You use Tiiny's own app on Linux, not a look-alike: sign in, chat, model manager and stores, talking to your Pocket.**

`Stable` · since 0.1.0 (TiinyOS 1.1.x since 0.5.0) · for Linux users with a Tiiny Pocket

<p align="center"><img src="../assets/app-agent-store.png" alt="The official TiinyOS app running on a Linux desktop, showing the Agent Store" width="720"/></p>

## Why it is useful

- Tiiny ships the desktop app for macOS and Windows only. There is no Linux build.
- This project downloads Tiiny's own bundle from Tiiny's server and patches it on your machine. Nothing of Tiiny's is redistributed.
- Two pieces Tiiny builds only for other systems are replaced: the PC service the app needs to see the device (`pcsvr-rs`, a small Rust binary with a cap on every resource) and the log store TiinyOS 1.1 needs to start (`src/m3_logfiles.js`).
- The pristine bundle is kept; every install regenerates the app from it, and `./install.sh --uninstall` restores it.

## How to use it

1. Install with [one-command setup](setup.md):

   ```bash
   git clone https://github.com/3p4dm4/tiinyos-linux && cd tiinyos-linux && ./setup.sh
   ```

2. Start it and sign in with the Pocket's password:

   ```bash
   ~/.local/tiinyos-clone/launch.sh     # or the "TiinyOS" desktop icon
   ```

3. For another supported TiinyOS version (default 1.1.7; also tested 1.1.2, 1.1.1, 1.1.0, 1.0.3):

   ```bash
   ./setup.sh --version 1.0.3
   # or step by step: ./build_clone.sh --version 1.0.3 && ./install.sh --clone-dir <DEST>
   ```

   `--version latest` takes the newest release on Tiiny's server. An untested release gets a note; if Tiiny changed something the patches hook into, `install.sh` stops and names the place ("bundle drifted") instead of half-patching.

`launch.sh` starts the Linux PC service when nothing answers on port 60000 (TiinyOS 1.1 does not start it itself), and falls back to `--disable-gpu` if Electron crashes on start. Logs: `~/.cache/tiinyos/launch.log` and `~/.cache/tiinyos/app.log`.

## What was verified

| What | How | When | Result |
|---|---|---|---|
| TiinyOS 1.1.7 (default) | Built by `build_clone.sh`, installed in place of 1.1.2 with the user's data kept, started against a Pocket over USB | 2026-12-29 | Signed in; agents and chats shown. The day before, on a test copy with a copy of the same data: Tailscale sign-in and enable, a chat answer, the Device window |
| TiinyOS 1.1.2 | Built, installed and started against a Pocket over USB (README › What is verified) | 2026-12-09 | Signed in, chat history and the device's models shown, extras running |
| TiinyOS 1.1.2 on a clean machine | `tools/cleanroom/run.sh` (TEST_REPORT › Clean-machine test; CHANGELOG 0.6.0) | 2026-12-09, 2026-12-14 | Reached the Pocket's password screen; 6 PASS, 0 FAIL on 2026-12-14 |
| TiinyOS 1.1.1 | Same Electron (45.2.2) and every anchor of `tools/patch_v11.py` matches (CHANGELOG 0.5.0) | 0.5.0 | Patches apply. Not reported as run against a Pocket. |
| TiinyOS 1.1.0 | Started, connected over USB, logged in, stayed connected across PC service restarts (README › Version notes) | 2026-11-27/28 | Worked, SlimbookOS 24.0, device OS 0.1.58 |
| TiinyOS 1.0.3 | Full chain: build → install → launch (login and logged-in) → uninstall → pristine restored and runnable (TEST_REPORT, steps 1–5) | 2026-11-17 | Passed; restored bundle byte-identical |
| 1.0.3 in daily use | Chat replies, benchmark, Control Panel, reconnect after a PC service restart (TEST_REPORT step 7) | November 2026 | Worked |
| Patches stop on drift | `tests/test_patches.py` | CI | Passing |
| Log store for 1.1 | `tests/js/logfiles.test.js`, checked against the app's own rules | CI | Passing |
| PC service: no thread or fd leak | `pcsvr-rs/tests/leak.rs`: 500 sequential websockets and 500 HTTP connections | CI | Passing |
| Full install, apply and uninstall against a simulated Pocket | `tests/e2e/run_e2e.sh` | 0.4.0 | Pristine bundle restored byte for byte |

**Not verified yet:** pages of the official app this port does not exercise may still have rough edges on Linux. Images in chat on 1.1.x are not verified (on 1.0.3 they failed: "no image parts after conversion", docs/FEATURES.md). TiinyOS 1.1.1 is not reported as run against a real Pocket.

## Show it in a demo

1. Start the app from the **TiinyOS** desktop icon. Say: "This is the official Tiiny app, running on Linux."
2. Open the chat, pick a model on the Pocket, send a short message. You see the real app and a reply from the device.
3. Open the **Agent Store** or **Model Store** tab: the same screens as on macOS and Windows.
4. If asked "how?": the bundle is downloaded from Tiiny at install time and patched locally; `./install.sh --uninstall` puts the original back.

## Limits

- x86_64 only; X11 only today (run Wayland sessions under XWayland).
- `install.sh` needs Rust (`cargo`) to build the PC service; without it the app may not see the device.
- The app's own update offers Tiiny's Windows installer, which cannot run on Linux. Update TiinyOS with `build_clone.sh --version <new>` once this repo supports that version.
- TiinyOS 1.1.2 logs one harmless warning on Linux, `network-risk-observer-unavailable`; the app starts without that helper.
- No uuid in `device.json` unless you set `Shim.Uuid` in `pcsvr-api.yaml` (`pcsvr-rs/README.md`).
- Two app instances cannot hold the device session at once; that is the product's single-client design.
- Hugging Face gated repositories and in-app TiinyOS updates still need the official app on another system.

## More

- [README › The official app on Linux](../../README.md#the-official-app-on-linux)
- [Test report](../TEST_REPORT.md) · [Troubleshooting](../TROUBLESHOOTING.md)
- [Why the PC service is in Rust: the thread leak](../pcsvr-thread-leak.md)
- Source: [`build_clone.sh`](../../build_clone.sh), [`install.sh`](../../install.sh), [`pcsvr-rs/`](../../pcsvr-rs/README.md), [`src/m3_logfiles.js`](../../src/m3_logfiles.js), [`tools/patch_v11.py`](../../tools/patch_v11.py)
