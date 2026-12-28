# Knows when Tiiny ships a new TiinyOS

> **When Tiiny puts out a TiinyOS release this repo has not tested, GitHub tries it by itself: it applies the patches, runs the tests and opens a pull request that makes it the default, assigned to the owner. Or it says in an issue what broke.**

`For maintainers` · since 0.7.0 (the try and the pull request since 0.8.0) · maintainers

<!-- image wanted: the pull request "TiinyOS X.Y.Z becomes the default" opened by the workflow -->

## Why it is useful

- Tiiny publishes no list of releases. Without this, a new TiinyOS goes unnoticed until a user
  reports that something broke.
- The patches depend on anchors in Tiiny's bundle. A new release must be built and checked
  before it is offered as tested.
- An issue alone was not enough: 1.1.5 and 1.1.7 had issues (#53, #54) that nobody saw for days.
  Now the owner is assigned, so GitHub notifies them, and the work up to the test on a real
  Pocket is already done.

## How to use it

It runs by itself every day (`.github/workflows/upstream-check.yml`, 06:17 UTC). It can also
be started by hand from the Actions tab.

When a newer release is on Tiiny's server:
1. **Issue:** one per version, never two, assigned to the repository owner.
2. **Try:** on the GitHub runner, `./build_clone.sh --version <new>` downloads it (the bundle
   stays on the runner, it is never committed) and `./install.sh` applies every patch; then
   `tools/bump_tiinyos.py <new>` makes it the default and the unit and node tests run.
3. **Pull request:** if all of that passed, branch `upstream/tiinyos-<new>` is pushed and a pull
   request *TiinyOS <new> becomes the default* opens, assigned to the owner. It changes only
   `build_clone.sh` (`TIINYOS_VERSION`, `TESTED`) and adds a CHANGELOG line.
   If it failed, the issue gets a comment with the last lines of the log ("bundle drifted" names
   the anchor that moved).
4. **By hand:** run it against a real Pocket, then merge. Nothing is merged or released by the
   workflow.

Once the branch exists, later runs leave that version alone.

To check from your PC:

```bash
python3 tools/upstream_check.py           # one line
python3 tools/upstream_check.py --json    # for scripts
python3 tools/bump_tiinyos.py 1.1.7       # make a release the default, as the workflow does
```

Exit codes of `upstream_check.py`: 0 the newest release is tested, 10 a newer one exists, 1 an
error (server not reachable, `TESTED` not found). `bump_tiinyos.py`: 0 changed, 1 refused (not
newer than the default, files not in the expected shape).

How it finds releases: it walks the version numbers on Tiiny's server with HEAD requests, the
way `build_clone.sh --version latest` does, and compares the newest with the `TESTED` list in
`build_clone.sh`.

**Repository setting:** for the workflow to open the pull request itself, *Settings › Actions ›
General › Workflow permissions › Allow GitHub Actions to create and approve pull requests* must
be on. When it is off, the branch is still pushed and the issue gets a link that opens the pull
request in one click. A pull request opened by a workflow does not start the `ci` checks: close
and reopen it to run them.

## What was verified

| What | How | When | Result |
|---|---|---|---|
| Version walk, `TESTED` parsing, exit codes | `tests/test_upstream_check.py` (6 tests), in CI | every PR since #43 | passing |
| Real check against Tiiny's server | `tools/upstream_check.py` from the development PC | 2026-12-28 | 1.1.7 is the newest, exit 10 |
| The scheduled run opens issues | issues #53 (1.1.5, 2026-12-18) and #54 (1.1.7, 2026-12-21) | 2026-12-18, 2026-12-21 | opened, once each |
| Patches on 1.1.7 | `build_clone.sh --version 1.1.7` and `install.sh` on the development PC, after the agents patch learned 1.1.7's download rule | 2026-12-28 | every patch applied |
| Making a release the default | `tests/test_bump_tiinyos.py` (5 tests); a rehearsal of the bump to 1.1.7 followed by all tests | 2026-12-28 | passing |

**Not verified yet:** the new *try* job has not run on GitHub yet (it runs once this is on
`main`), so no pull request has been opened by it so far.

## Show it in a demo

1. Run `python3 tools/upstream_check.py`: you see the newest TiinyOS on Tiiny's
   server and whether this repo has tested it (needs internet).
2. Show the `TESTED` line in `build_clone.sh`.
3. Open the pull request the workflow opened, and its run in the Actions tab.

## Limits

- It finds releases only by walking version numbers (majors 1 and 2; a minor ends after three
  missing patch numbers in a row). A release with an unusual number may be missed.
- It checks the Windows installer file on Tiiny's server, the file `build_clone.sh` builds
  from.
- The tests on GitHub use a simulated Pocket. A change in the Pocket's own answers (such as
  the model statuses renamed in device service 0.1.62) is caught only by the test on a real
  Pocket, which stays a manual step.
- Closing an issue does not silence the check for a later version.

## More

- [CONTRIBUTING.md](../../CONTRIBUTING.md), §8 *New TiinyOS releases*
- [tools/upstream_check.py](../../tools/upstream_check.py)
- [tools/bump_tiinyos.py](../../tools/bump_tiinyos.py)
- [.github/workflows/upstream-check.yml](../../.github/workflows/upstream-check.yml)
- [build_clone.sh](../../build_clone.sh)
- [Releases in one command](releases.md)
