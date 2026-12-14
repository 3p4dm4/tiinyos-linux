# Knows when Tiiny ships a new TiinyOS

> **When Tiiny puts out a TiinyOS release this repo has not tested, an issue opens by itself with the steps to test it.**

`For maintainers` · since 0.7.0 · maintainers

<!-- image wanted: a GitHub issue "TiinyOS X.Y.Z is on Tiiny's server: test it with the patches" with its to-do list -->

## Why it is useful

- Tiiny publishes no list of releases. Without this, a new TiinyOS goes unnoticed until a user
  reports that something broke.
- The patches depend on anchors in Tiiny's bundle. A new release must be built and checked
  before it is offered as tested.
- One issue per version, never two, with the exact commands to test it.

## How to use it

It runs by itself every day (`.github/workflows/upstream-check.yml`, 06:17 UTC). It can also
be started by hand from the Actions tab.

To check from your PC:

```bash
python3 tools/upstream_check.py           # one line
python3 tools/upstream_check.py --json    # for scripts
```

Exit codes: 0 the newest release is tested, 10 a newer one exists, 1 an error (server not
reachable, `TESTED` not found).

How it decides: it walks the version numbers on Tiiny's server with HEAD requests, the way
`build_clone.sh --version latest` does, and compares the newest with the `TESTED` list in
`build_clone.sh` (today `1.1.2 1.1.1 1.1.0 1.0.3`). Nothing is downloaded.

When an issue opens, its to-do list says:
1. `./build_clone.sh --version <new> --dest <test dir>` and
   `./install.sh --clone-dir <test dir>`: the patch tools stop with "bundle drifted" if an
   anchor moved.
2. Run it against a Pocket (Device window, Agent Store, agents).
3. Add the version to `TESTED` in `build_clone.sh`, and a CHANGELOG line.

## What was verified

| What | How | When | Result |
|---|---|---|---|
| Version walk, `TESTED` parsing, exit codes | `tests/test_upstream_check.py` (6 tests), in CI | every PR since #43; rerun 2026-12-14 | passing |
| Real check against Tiiny's server | `tools/upstream_check.py` from the development PC (docs/TEST_REPORT.md, *Release and upstream check*) | 2026-12-14 | 1.1.2 is the newest and is tested, exit 0 |

**Not verified yet:** the scheduled workflow had not run yet when the test record was
written, so no issue has been opened by it so far.

## Show it in a demo

1. Run `python3 tools/upstream_check.py`: the visitor sees the newest TiinyOS on Tiiny's
   server and whether this repo has tested it (needs internet).
2. Show the `TESTED` line in `build_clone.sh`.
3. Open `.github/workflows/upstream-check.yml`: the issue text with the steps to test.

## Limits

- It finds releases only by walking version numbers (majors 1 and 2; a minor ends after three
  missing patch numbers in a row). A release with an unusual number may be missed.
- It checks the Windows installer file on Tiiny's server, the file `build_clone.sh` builds
  from.
- It does not test anything: a maintainer still builds, installs and tries the new release.
- Closing an issue does not silence the check for a later version.

## More

- [CONTRIBUTING.md](../../CONTRIBUTING.md), §8 *New TiinyOS releases*
- [tools/upstream_check.py](../../tools/upstream_check.py)
- [.github/workflows/upstream-check.yml](../../.github/workflows/upstream-check.yml)
- [build_clone.sh](../../build_clone.sh)
- [Releases in one command](releases.md)
