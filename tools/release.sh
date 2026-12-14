#!/usr/bin/env bash
# release.sh — prepare a release as one pull request.
#
#   tools/release.sh X.Y.Z [--summary "one paragraph"] [--dry-run]
#
# From an up-to-date, clean main it:
#   1. checks X.Y.Z is above VERSION and Unreleased in CHANGELOG.md is not empty;
#   2. runs the local gates (unit tests, node tests, secrets scan);
#   3. on branch release/vX.Y.Z: moves Unreleased into "## [X.Y.Z] — today"
#      (tools/release_notes.py cut), writes VERSION, commits, pushes and opens
#      the pull request.
# Merging that pull request is the release: .github/workflows/release.yml sees
# VERSION change on main, tags vX.Y.Z and publishes the GitHub release with the
# notes of that CHANGELOG section. Nothing is tagged from this machine.
#
# --dry-run changes nothing: it prints the release notes the cut would give.
# Exit codes: 0 done; 1 refused (wrong state or input); 2 a gate failed.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$HERE"
NEW=""; SUMMARY=""; DRY=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --summary) SUMMARY="${2:-}"; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    -h|--help) sed -n '2,16p' "$0"; exit 0 ;;
    -*) echo "unknown option: $1" >&2; exit 1 ;;
    *) [[ -z "$NEW" ]] || { echo "one version only" >&2; exit 1; }; NEW="$1"; shift ;;
  esac
done
say() { echo "[release] $*"; }
die() { echo "[release] $*" >&2; exit 1; }

[[ "$NEW" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "usage: tools/release.sh X.Y.Z [--summary TEXT] [--dry-run]"
OLD="$(cat VERSION)"
[[ "$(printf '%s\n%s\n' "$OLD" "$NEW" | sort -V | tail -1)" == "$NEW" && "$OLD" != "$NEW" ]] \
  || die "$NEW is not above the current version $OLD"

if [[ $DRY == 1 ]]; then
  tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
  cp CHANGELOG.md "$tmp/CHANGELOG.md"
  python3 tools/release_notes.py cut "$NEW" --summary "$SUMMARY" --file "$tmp/CHANGELOG.md" >/dev/null
  say "dry run: VERSION $OLD -> $NEW; release notes:"
  echo
  python3 tools/release_notes.py notes "$NEW" --file "$tmp/CHANGELOG.md"
  exit 0
fi

command -v gh >/dev/null || die "gh (GitHub CLI) is needed to open the pull request"
[[ "$(git rev-parse --abbrev-ref HEAD)" == main ]] || die "run it on main"
[[ -z "$(git status --porcelain)" ]] || die "the working tree is not clean"
git fetch -q origin main
[[ "$(git rev-parse HEAD)" == "$(git rev-parse origin/main)" ]] || die "main is not the same as origin/main: pull first"
git rev-parse -q --verify "refs/tags/v$NEW" >/dev/null && die "tag v$NEW exists already"
git ls-remote --exit-code --tags origin "v$NEW" >/dev/null 2>&1 && die "tag v$NEW exists on GitHub already"

say "gates: unit tests, node tests, secrets scan"
python3 -m unittest discover -s tests -q >/dev/null 2>&1 || { echo "[release] unit tests failed: python3 -m unittest discover -s tests -v" >&2; exit 2; }
node --test tests/js/*.test.js examples/hello/hello.test.js >/dev/null 2>&1 || { echo "[release] node tests failed: node --test tests/js/*.test.js" >&2; exit 2; }
bash tools/check_secrets.sh >/dev/null || { echo "[release] secrets scan failed: bash tools/check_secrets.sh" >&2; exit 2; }

BR="release/v$NEW"
git checkout -q -b "$BR"
python3 tools/release_notes.py cut "$NEW" --summary "$SUMMARY"
printf '%s\n' "$NEW" > VERSION
git add CHANGELOG.md VERSION
git commit -q -m "release: v$NEW"
git push -q -u origin "$BR"
body="$(python3 tools/release_notes.py notes "$NEW")"
gh pr create --base main --head "$BR" --title "Release v$NEW" --body "Merging this pull request publishes **v$NEW**: the release workflow tags it and posts the notes below as the GitHub release.

Before merging:
- [ ] \`tools/cleanroom/run.sh --ip <pocket>\` on a clean Ubuntu 24.04 (docs/TEST_REPORT.md), result in the summary paragraph.

---

$body"
say "pull request opened; merge it to publish v$NEW"
