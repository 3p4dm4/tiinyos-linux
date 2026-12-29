# Update notice for TiinyOS on Linux

> **The tray tells you when a new version of TiinyOS on Linux (this project) is out, and installs it for you.**

`New in 0.7.0` · since 0.7.0 · for everyone who installed with `setup.sh` or `install.sh`

<!-- image wanted: the tray menu with "Update available: X.Y.Z" and "Check for updates" ticked, and the dialog with Update now, Release notes, Later -->

## What it checks, and what it does not

Three different things can be updated. This feature looks after the first one only.

| What | Who updates it | How you hear about it |
|---|---|---|
| **TiinyOS on Linux** (this project: the patches, the Device window, the tray tools) | this project, as releases on GitHub | **this feature:** *Update available: X.Y.Z* in the tray |
| **TiinyOS**, Tiiny's desktop app | Tiiny publishes it; this project tests each version before making it the default | not in the tray. The maintainers get an issue when Tiiny publishes one ([Knows when Tiiny ships](upstream-check.md)); a later release of this project makes it the default; your install moves to it once, by hand ([Moving to a newer TiinyOS](setup.md#moving-to-a-newer-tiinyos)) |
| **The Pocket's own software** (its device service) | Tiiny, for the device | not by this feature |

Tiiny's own in-app updater offers the Windows installer, which cannot run on Linux: ignore
it and update through this project.

## Why it is useful

- You do not have to watch GitHub to know a new release is out.
- One click updates: no terminal, no remembering where you cloned the repository.
- You see what changed before you update.
- It asks GitHub only, with no account data, and you can switch it off.

## How to use it

1. Nothing to set up. TiinyOS asks GitHub for the latest release of this repository 30 seconds after start and then once a day.
2. When a newer release exists, the tray shows **Update available: X.Y.Z**.
3. Click it. A dialog shows the release summary and three buttons:
   - **Update now** runs `update.sh --no-restart` in your copy of the repository, then offers a restart.
   - **Release notes** opens the release page.
   - **Later** closes the dialog.
4. To switch it off, untick **Check for updates** in the tray (saved in `~/.config/tiinyos-linux/update.json`). Or start TiinyOS with:

   ```bash
   TIINYOS_LINUX_NO_UPDATE_CHECK=1 ~/.local/tiinyos-clone/launch.sh
   ```

From a terminal the same update is `./update.sh` in the repository (`--dry-run` to see what would change, `--no-restart` to keep the app running).

`install.sh` writes the installed version and the repository folder in `<clone>/tiinyos-linux.json`. Without that file, no check is started.

## What was verified

| What | How | When | Result |
|---|---|---|---|
| Notice with a real GitHub answer | a test copy with its installed version set to 0.5.0 (TEST_REPORT, *Update notice (#44)*) | 2026-12-14 | tray showed **Update available: 0.6.0** and **Check for updates** ticked |
| Version comparison, hidden when up to date or on error | `tests/js/update.test.js` | 0.7.0 | passes |
| Off switch: saved setting, environment variable wins | `tests/js/update.test.js` | 0.7.0 | passes |
| No `tiinyos-linux.json`: no check | `tests/js/update.test.js` | 0.7.0 | passes |
| **Update now** runs `update.sh --no-restart` and reports the exit | `tests/js/update.test.js` | 0.7.0 | passes |

**Not verified yet:** **Update now** from the dialog on a real install, followed by **Restart now**, end to end. The test copy check stopped at the tray notice.

## Show it in a demo

It cannot be shown on an up-to-date install: the notice appears only when a newer release exists. What to show instead:

1. Open the tray menu: **Check for updates** is ticked.
2. Open the [releases page](https://github.com/3p4dm4/tiinyos-linux/releases) and say: "When the next one is out, the tray says so and installs it in one click."
3. Optional, prepared beforehand: a test copy whose `<clone>/tiinyos-linux.json` names an older version shows **Update available**. Click it and show the dialog, then press **Later**, not **Update now**.

## Limits

- It updates this port only, not TiinyOS itself. TiinyOS's own in-app update offers Tiiny's Windows installer, which cannot run on Linux ([TROUBLESHOOTING.md, Known issues](../TROUBLESHOOTING.md#known-issues)).
- `update.sh` refuses a dirty checkout and a clone that was never installed.
- It needs internet access to `api.github.com`.
- Only installs made by `install.sh` are checked (they have `tiinyos-linux.json`).

## More

- Evidence: [TEST_REPORT.md, 0.7.0 features on a real Pocket](../TEST_REPORT.md#070-features-on-a-real-pocket--2026-12-14)
- Guide page: [Tray menu, activity indicator and Floating Ball](../guide/tray-and-activity.md)
- Changelog: [CHANGELOG.md](../../CHANGELOG.md)
- Source: [`src/m3_update.js`](../../src/m3_update.js), [`update.sh`](../../update.sh)
- Tests: [`tests/js/update.test.js`](../../tests/js/update.test.js)
