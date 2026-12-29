# One-command setup

> **One command takes a Linux machine from a fresh clone to a running TiinyOS app, and one command takes it all back.**

`Stable` · since 0.5.0 · for anyone installing TiinyOS on Linux for the first time

<p align="center"><img src="../assets/guide/device-connection.png" alt="Device › Connection after setup: 14 of 14 device names in /etc/hosts and every name answering" width="720"/></p>

## Why it is useful

- On Linux the app needs system changes before it can even sign in: the device names in `/etc/hosts`, the official bundle assembled, a PC service built. By hand that is many steps and a system file to edit.
- `./setup.sh` does all of it and names any missing package with the exact `apt install` line.
- The 14 device names go into a marked block of `/etc/hosts`. Lines outside that block are never edited.
- Re-running it is safe, and undoing it is one command.

## How to use it

1. Install and run:

   ```bash
   sudo apt install git     # a fresh Ubuntu has no git; setup.sh names anything else missing
   git clone https://github.com/3p4dm4/tiinyos-linux && cd tiinyos-linux && ./setup.sh
   ```

   It runs five steps: checks the tools, downloads the official bundle and the Electron it was built with (one time, about 1 GB), writes the device names to `/etc/hosts` (one password prompt), fetches the community Control Panel, and applies the feature pack. At the end it asks whether to unlock the Pocket automatically after restarts (default no).

2. Start the app:

   ```bash
   ~/.local/tiinyos-clone/launch.sh     # or the "TiinyOS" desktop icon
   ```

### Options

Options: `--ip <address>` when the Pocket is on Wi-Fi (the address the Tiiny app
or your router shows — over USB it is found by itself), `--version X.Y.Z` for
another release (default 1.1.7, the newest tested; `--version latest` takes the
newest on Tiiny's server, and the install stops and says so if it changed
something the patches need), `--dest DIR` for another clone location,
`--no-control-panel` to skip the community panel. `./setup.sh --help` lists them; re-running setup.sh is
safe.

Tested versions: 1.1.7 (default), 1.1.2, 1.1.1, 1.1.0 and 1.0.3 (`TESTED` in `build_clone.sh`).

If Rust (`cargo`) is missing, setup says so: the Linux PC service is not built and the app may not see the device. Install Rust from [rustup.rs](https://rustup.rs) and run `./setup.sh` again.

**The device names alone** (`tools/setup_hosts.sh --help`):

```bash
tools/setup_hosts.sh                  # find the Pocket on USB and write the block
tools/setup_hosts.sh --ip <address>   # Pocket on Wi-Fi
tools/setup_hosts.sh --dry-run        # show the diff, change nothing
tools/setup_hosts.sh --status         # one JSON line, change nothing
```

The same block can be managed later from the app: **Device › Connection › Device names in /etc/hosts** (Preview change, Apply, Change IP…, Remove block).

### Step by step

If you prefer the steps one by one, or the automatic `/etc/hosts` write is not an
option on your machine:

```bash
./build_clone.sh                     # official bundle + Electron (TiinyOS 1.1.7; --version for an older one)
# then the /etc/hosts lines from docs/network.md, with your device IP —
# login fails without them. Device › Connection › Check connection tells you
# if any name is missing.
./fetch_control_panel.sh             # optional: the community Control Panel by 0xStian (tested version)
./install.sh --clone-dir <DEST>
```

The manual `/etc/hosts` lines are in [network.md](../network.md).

A clone outside `~/.local/tiinyos-clone` counts as a test copy: installing or
uninstalling it leaves the menu and desktop entries, the `/etc/hosts` block and
your settings to the real install. Add `--desktop` when such a clone *is* your
real install (`setup.sh` always does).

### Updating

The installed version is in `VERSION` (see [CHANGELOG.md](../../CHANGELOG.md); releases are tagged `vX.Y.Z`).

```bash
cd <path-to>/tiinyos-linux      # this repo
./update.sh                 # git pull + re-apply install.sh + restart if running
./update.sh --dry-run       # show what would change (fetch only)
./update.sh --no-restart    # update files, keep the app as-is
```

It refuses to run on a dirty checkout or on a clone that was never
installed, and it does nothing when you are already up to date.

You do not have to remember it: when a new release is out, the tray shows
**Update available: X.Y.Z**, and its **Update now** runs the same
`update.sh` and offers a restart. TiinyOS checks GitHub 30 seconds after
start and then once a day; untick **Check for updates** in the tray to turn
it off.
`install.sh` always regenerates `app.asar` from the pristine
`app.asar.orig`, so re-applying is idempotent. If you prefer doing it by
hand: `git pull && ./install.sh`.

### Moving to a newer TiinyOS

`update.sh` updates this project only: the TiinyOS version you built stays. When
a release of this project makes a newer TiinyOS the default (see the
CHANGELOG), move to it once by hand. Close TiinyOS first (tray › Quit), then:

```bash
cd <path-to>/tiinyos-linux
./update.sh --no-restart                              # this project first
mv ~/.local/tiinyos-clone ~/.local/tiinyos-clone.old  # keep the old app
./build_clone.sh                                      # the new default TiinyOS
./install.sh --clone-dir ~/.local/tiinyos-clone
~/.local/tiinyos-clone/launch.sh
```

Your account, agents and chats live in `~/.config/TiinyOS Next` and stay; the
Pocket asks for its password once. To go back, quit TiinyOS and move
`~/.local/tiinyos-clone.old` back. Delete it once the new one works. Done this
way from 1.1.2 to 1.1.7 on a real Pocket on 2026-12-29. Going back after the
new version has used your data was not tried, so a copy of `~/.config/TiinyOS Next`
first is a good idea.

### Uninstall

```bash
./install.sh --uninstall        # pristine app.asar back, desktop entries and PC service removed
tools/setup_hosts.sh --remove   # drop the device names from /etc/hosts
```

`--purge` also removes our settings in `~/.config/tiinyos-linux` (the saved,
encrypted Pocket password included; `--uninstall` keeps them). The clone itself
(`~/.local/tiinyos-clone`) is yours to delete whenever you like.

`--purge` is used in place of `--uninstall`: `./install.sh --purge` (`./install.sh --help`). On the default install, `--uninstall` also tries to remove the `/etc/hosts` block itself; if that needs a password it cannot get, it tells you to run `tools/setup_hosts.sh --remove`.

## What was verified

| What | How | When | Result |
|---|---|---|---|
| README-only install on a clean Ubuntu 24.04 | `tools/cleanroom/run.sh --ip` in a fresh container, no git, curl, 7z, Node or Rust (TEST_REPORT › Clean-machine test) | 2026-12-09 | Run 3 installed everything and reached the Pocket's password screen. Runs 1 and 2 found two bugs, both fixed (`sudo -n` path, asar pinned to 3.4.1). |
| Same clean-machine run, release 0.6.0 | `tools/cleanroom/run.sh` (CHANGELOG 0.6.0) | 2026-12-14 | 6 PASS, 0 FAIL |
| Install over USB | Author's machine (docs/FEATURES.md §1) | not dated | Worked |
| `/etc/hosts` block rules: append, idempotent re-run, replace in place, hand-made lines left alone, conflict stops the run, `--remove`, `--dry-run`, bad IP refused, agent-app line, `--status` | `tests/test_setup_hosts.py` on a temporary file | CI | Passing |
| In-app block management | `tests/js/hosts.test.js`, `tests/js/performance_ipc.test.js`; live against a copy of `/etc/hosts` (CHANGELOG 0.6.0) | 2026-12-09 | Status, Preview and Apply worked; hand-made lines untouched |
| Uninstall restores the pristine bundle | TEST_REPORT step 5: `cmp` against `app.asar.orig` | 2026-11-17 (TiinyOS 1.0.3) | Byte-identical, app launches again |
| Test clone vs real install on uninstall / `--purge` | Isolated home, four cases (CHANGELOG 0.6.0, Fixed) | 0.6.0 | A test clone leaves the real install's block and settings alone |

**Not verified yet:** a sudo password typed in a real terminal on the clean machine (sudo was NOPASSWD in the container); a real desktop with a window manager in the clean-machine run; USB on the clean machine (it used `--ip`); the full rollback chain on TiinyOS 1.1.x (the byte-identical check above is from 1.0.3).

## Show it in a demo

Setup downloads about 1 GB and takes 15–20 minutes (docs/DEMO.md), so do not run it live. Instead:

1. Show the terminal with a finished `./setup.sh` run: the five steps and the *Done.* summary.
2. Run `tools/setup_hosts.sh --dry-run`: you see it would change nothing (block already in place).
3. Open **Device › Connection** and press **Check connection**: every name answers.
4. Show `./install.sh --uninstall` in the summary text: "one command puts everything back".

## Limits

- x86_64 and X11 only (XWayland works); ARM64 is not started.
- `install.sh` needs Rust (`cargo`) for the PC service. Without it the rest installs, but the app may not see the device.
- If the `/etc/hosts` step fails (no sudo, no pkexec), setup goes on and exits with code 2, listing what is left. Add the lines from [network.md](../network.md) by hand.
- Names already pinned by hand to another address stop `setup_hosts.sh` (exit 3) and are printed; it never shadows them.
- A clone outside `~/.local/tiinyos-clone` counts as a test copy unless installed with `--desktop` (`setup.sh` always passes it).

## More

- [Device › Connection guide](../guide/device-connection.md)
- [Network and the 14 device names](../network.md)
- [Test report, clean-machine test](../TEST_REPORT.md#clean-machine-test-toolscleanroom)
- [Troubleshooting](../TROUBLESHOOTING.md)
- Source: [`setup.sh`](../../setup.sh), [`tools/setup_hosts.sh`](../../tools/setup_hosts.sh), [`install.sh`](../../install.sh), [`build_clone.sh`](../../build_clone.sh), [`src/m3_hosts.js`](../../src/m3_hosts.js)
