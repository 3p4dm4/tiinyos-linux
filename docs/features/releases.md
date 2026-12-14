# Releases in one command

> **A maintainer types one command, merges one pull request, and the release is tagged and published with its notes.**

`For maintainers` · since 0.6.0 · maintainers

<!-- image wanted: the GitHub release page of v0.6.0, with the install commands above the CHANGELOG section -->

## Why it is useful

- No hand-edited version numbers or copied release notes: the notes come from the CHANGELOG
  section, the version from `VERSION`.
- The local gates run before anything changes: unit tests, node tests and the secrets scan.
- Nothing is tagged from a laptop. The tag and the release are made by a GitHub workflow when
  the release pull request is merged.
- A version that is already tagged is never published twice, even if the workflow runs again.

## How to use it

From an up-to-date, clean `main` (CONTRIBUTING.md §8):

1. Preview the release notes, changing nothing:

   ```bash
   tools/release.sh X.Y.Z --dry-run --summary "one paragraph"
   ```

2. Prepare the release:

   ```bash
   tools/release.sh X.Y.Z --summary "one paragraph"
   ```

   It checks that X.Y.Z is above `VERSION` and that **Unreleased** in CHANGELOG.md is not
   empty, runs the gates, moves Unreleased into `## [X.Y.Z] — today`
   (`tools/release_notes.py cut`), writes `VERSION`, and opens the pull request
   `release/vX.Y.Z`. It needs `gh` (GitHub CLI).
3. Run the clean-machine test (`tools/cleanroom/run.sh --ip <pocket>`) and wait for CI.
4. Merge the pull request. `.github/workflows/release.yml` sees `VERSION` change on `main`,
   tags `vX.Y.Z` on the merge commit and publishes the GitHub release: install commands, then
   the CHANGELOG section (`tools/release_notes.py notes X.Y.Z`). It can also be started by hand
   from the Actions tab.

Exit codes of `tools/release.sh`: 0 done, 1 refused (wrong state or input), 2 a gate failed.

## What was verified

| What | How | When | Result |
|---|---|---|---|
| CHANGELOG cut and release notes | `tests/test_release_notes.py` (7 tests), in CI | every PR since #41; rerun 2026-12-14 | passing |
| Real release 0.6.0 | `tools/release.sh 0.6.0` opened PR #42; merging it ran `release.yml` (docs/TEST_REPORT.md, *Release and upstream check*) | 2026-12-14 | `v0.6.0` tagged and published with the notes from the CHANGELOG |
| Script syntax | `bash -n tools/release.sh` in CI | every PR | passes |

**Not verified yet:** one release only so far (0.6.0). A gate failure (exit 2) and a refusal
on a dirty or outdated `main` are in the script but are not reported in the test record.

## Show it in a demo

1. Run `tools/release.sh 0.7.0 --dry-run --summary "Demo"`: the visitor sees the full
   release text, install commands first, and nothing changes in the repo.
2. Open the v0.6.0 release on GitHub: the same text, published by the workflow.
3. Open `.github/workflows/release.yml`: the visitor sees that the tag is made on GitHub,
   only when `VERSION` changes on `main`.

## Limits

- It runs only on `main`, clean and equal to `origin/main`. It refuses a tag that exists
  locally or on GitHub.
- It needs `gh` to open the pull request.
- The clean-machine test is not part of the script: the maintainer runs it before merging.

## More

- [CONTRIBUTING.md](../../CONTRIBUTING.md), §8 *Making a release*
- [tools/release.sh](../../tools/release.sh), [tools/release_notes.py](../../tools/release_notes.py)
- [.github/workflows/release.yml](../../.github/workflows/release.yml)
- [CHANGELOG.md](../../CHANGELOG.md)
- [Tested on a clean machine](clean-machine-test.md)
