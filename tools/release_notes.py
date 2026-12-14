#!/usr/bin/env python3
"""CHANGELOG.md helpers for a release (standard library only).

    release_notes.py cut X.Y.Z [--date YYYY-MM-DD] [--summary TEXT] [--file CHANGELOG.md]
        Moves everything under "## [Unreleased]" into a new "## [X.Y.Z] — date"
        section (with TEXT as its first paragraph), leaves an empty Unreleased
        section and updates the compare links at the bottom. Refuses an empty
        Unreleased section, a version that exists or one not above the last.

    release_notes.py notes X.Y.Z [--file CHANGELOG.md]
        Prints the GitHub release text: the install commands, then the body of
        the X.Y.Z section. Exit 1 when the section is missing.

Used by tools/release.sh (cut) and .github/workflows/release.yml (notes).
"""
import argparse
import datetime
import re
import sys

REPO = "https://github.com/3p4dm4/tiinyos-linux"
SEMVER = re.compile(r"^(\d+)\.(\d+)\.(\d+)$")
HEAD = re.compile(r"^## \[([^\]]+)\]", re.M)

INSTALL = """Install (fresh Ubuntu 24.04 or derivative, x86-64):

```bash
sudo apt install git
git clone {repo} && cd tiinyos-linux && ./setup.sh
```

Already installed: `./update.sh` in the repository folder (pulls, re-applies, restarts TiinyOS).
"""


class ReleaseError(Exception):
    pass


def semver(v):
    m = SEMVER.match(v)
    if not m:
        raise ReleaseError("not a version: %r (X.Y.Z)" % v)
    return tuple(int(x) for x in m.groups())


def sections(text):
    """[(name, start, end)] for every '## [name]' section, end = next '## [' or link block."""
    heads = list(HEAD.finditer(text))
    links = re.search(r"^\[Unreleased\]: ", text, re.M)
    limit = links.start() if links else len(text)
    out = []
    for i, h in enumerate(heads):
        end = heads[i + 1].start() if i + 1 < len(heads) else limit
        out.append((h.group(1), h.start(), end))
    return out


def body_of(text, name):
    for n, start, end in sections(text):
        if n == name:
            first_nl = text.index("\n", start)
            return text[first_nl + 1:end].strip("\n")
    return None


def cut(text, version, date, summary=""):
    new = semver(version)
    secs = sections(text)
    names = [n for n, _, _ in secs]
    if "Unreleased" not in names:
        raise ReleaseError("no '## [Unreleased]' section")
    if version in names:
        raise ReleaseError("version %s already in the CHANGELOG" % version)
    released = [n for n in names if SEMVER.match(n)]
    prev = max(released, key=semver) if released else None
    if prev and semver(prev) >= new:
        raise ReleaseError("%s is not above the last release %s" % (version, prev))
    body = body_of(text, "Unreleased")
    if not re.search(r"^- ", body, re.M):
        raise ReleaseError("nothing under Unreleased: no release to make")
    _, start, end = next(s for s in secs if s[0] == "Unreleased")
    intro = summary.strip() + "\n\n" if summary.strip() else ""
    block = "## [Unreleased]\n\n## [%s] — %s\n\n%s%s\n\n" % (version, date, intro, body)
    text = text[:start] + block + text[end:]
    unrel = "[Unreleased]: %s/compare/v%s...HEAD" % (REPO, version)
    link = ("[%s]: %s/compare/v%s...v%s" % (version, REPO, prev, version) if prev
            else "[%s]: %s/releases/tag/v%s" % (version, REPO, version))
    if re.search(r"^\[Unreleased\]: .*$", text, re.M):
        text = re.sub(r"^\[Unreleased\]: .*$", unrel + "\n" + link, text, count=1, flags=re.M)
    else:
        text = text.rstrip("\n") + "\n\n" + unrel + "\n" + link + "\n"
    return text


def notes(text, version):
    semver(version)
    body = body_of(text, version)
    if body is None:
        raise ReleaseError("no '## [%s]' section in the CHANGELOG" % version)
    return INSTALL.format(repo=REPO) + "\n" + body + "\n"


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = p.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("cut")
    c.add_argument("version")
    c.add_argument("--date", default=datetime.date.today().isoformat())
    c.add_argument("--summary", default="")
    c.add_argument("--file", default="CHANGELOG.md")
    n = sub.add_parser("notes")
    n.add_argument("version")
    n.add_argument("--file", default="CHANGELOG.md")
    a = p.parse_args(argv)
    try:
        with open(a.file, encoding="utf-8") as f:
            text = f.read()
        if a.cmd == "cut":
            if not re.match(r"^\d{4}-\d{2}-\d{2}$", a.date):
                raise ReleaseError("not a date: %r (YYYY-MM-DD)" % a.date)
            out = cut(text, a.version, a.date, a.summary)
            with open(a.file, "w", encoding="utf-8") as f:
                f.write(out)
            print("CHANGELOG: Unreleased is now [%s] — %s" % (a.version, a.date))
        else:
            sys.stdout.write(notes(text, a.version))
    except (ReleaseError, OSError) as e:
        print("release_notes: %s" % e, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
