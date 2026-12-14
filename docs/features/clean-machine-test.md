# Tested on a clean machine

> **Before each release, one command checks that the README alone takes a stranger from a fresh Ubuntu to a running app.**

`For maintainers` · since 0.6.0 · maintainers preparing a release

<!-- image wanted: the end of cleanroom-out/run.log with the PASS/FAIL summary block -->

## Why it is useful

- A developer's PC already has git, curl, Node and Rust. A new user's PC does not. Bugs that
  only show on an empty machine stay hidden on yours.
- On 2026-12-09 it found two such bugs that no other check in the repo saw: `setup_hosts.sh`
  waited for a sudo password with no terminal, and `npx` pulled an `@electron/asar` that needs
  Node 22 while Ubuntu 24.04 ships Node 18.
- Your own host does not have to be clean: the test runs in a container that is removed
  afterwards.

## How to use it

You need podman or docker, and a Pocket this host can reach.

```bash
tools/cleanroom/run.sh --ip <pocket-ip>
```

Options (from the script's usage text):
- `--branch BRANCH`: the branch to clone, default the current one. It must be on GitHub,
  because the container clones from github.com.
- `--engine podman|docker`: podman if present, else docker.
- `--out DIR`: where the evidence goes, default `./cleanroom-out`.

What it does: it starts a fresh `ubuntu:24.04` container with only what a desktop install has
(python3, wget, sudo, the libraries Electron needs) and, on purpose, no git, curl, 7z, unzip,
Node or cargo. As an unprivileged user it follows the README: `apt install git`, clone,
`setup.sh --ip`, Rust from rustup.rs, `setup.sh --ip` again, then `launch.sh` on Xvfb.

Read the verdict at the end of `cleanroom-out/run.log`: one `PASS`/`FAIL` line per check.
The script exits 0 only when all pass. The checks:
1. `setup.sh` exits 0;
2. `api.tiiny` resolves to the Pocket;
3. `device.json` answers 200 by name;
4. the app processes are running;
5. the PC service lists at least one device;
6. the app log contains `desktop-startup`.

Device names and serials are never printed, only counts.

## What was verified

| What | How | When | Result |
|---|---|---|---|
| First clean-machine runs | three fresh containers (docs/TEST_REPORT.md, *Clean-machine test*) | 2026-12-09 | runs 1 and 2 found the sudo and asar bugs; after the fixes, run 3 reached the Pocket's password screen |
| Release 0.6.0 | `tools/cleanroom/run.sh`, branch `main`, TiinyOS 1.1.2, Pocket over Wi-Fi | 2026-12-14 | `6 PASS, 0 FAIL`: setup exit 0, `api.tiiny` resolves, `device.json` 200, 6 app processes, 1 device listed, `desktop-startup` in the log |
| Script syntax | `bash -n` on `run.sh` and `in_container.sh` in CI | every PR | passes |

**Not verified yet (not covered by the test):** a sudo password typed in a real terminal
(sudo needs no password in the container), signing in to a Tiiny account, a real desktop
with a window manager (no window is proven on screen), USB on the test machine.

## Show it in a demo

Not a live booth demo: one run downloads and builds everything from scratch, which takes far
more than 2 minutes, and it needs a Pocket. Show instead:

1. The usage line `tools/cleanroom/run.sh --ip <pocket-ip>`.
2. The summary block of a saved `run.log`: six `PASS` lines.
3. The 2026-12-09 story in docs/TEST_REPORT.md: two real bugs found only this way.

## Limits

- It needs a Pocket, so CI does not run it. A maintainer runs it before each release
  (CONTRIBUTING.md §8).
- `launch.sh` exits 1 inside the container: its last step asks the window manager to prove a
  window is visible, and Xvfb has none. This is a known non-defect; the process and
  `desktop-startup` checks show the app runs.
- `--branch` must exist on GitHub; a branch only on your PC is not what gets tested.
- The Pocket is reached over the host's network (`--ip`), not over USB on the test machine.

## More

- [docs/TEST_REPORT.md](../TEST_REPORT.md), section *Clean-machine test*
- [CONTRIBUTING.md](../../CONTRIBUTING.md), §8
- Scripts: [tools/cleanroom/run.sh](../../tools/cleanroom/run.sh),
  [tools/cleanroom/in_container.sh](../../tools/cleanroom/in_container.sh)
