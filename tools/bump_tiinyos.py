#!/usr/bin/env python3
"""bump_tiinyos.py — make a new TiinyOS release the default of this repository.

    python3 tools/bump_tiinyos.py X.Y.Z [--repo DIR]

Edits two files, nothing else:
  * build_clone.sh: TIINYOS_VERSION=X.Y.Z and X.Y.Z first in TESTED;
  * CHANGELOG.md: one line under Unreleased › Changed.
Used by the upstream-check workflow after the patches applied to X.Y.Z and the
tests passed; it can be run by hand the same way. Exit 0 = changed, 1 = refused
(bad version, already the default, a file not in the expected shape).
"""
import os
import re
import sys

VERSION = re.compile(r"^\d+\.\d+\.\d+$")
DEFAULT = re.compile(r"^TIINYOS_VERSION=(\S+)$", re.M)
TESTED = re.compile(r'^TESTED="([^"]*)"$', re.M)
UNRELEASED = "## [Unreleased]\n"


def key(v):
    return tuple(int(x) for x in v.split("."))


def bump_build_clone(text, version):
    """Return build_clone.sh text with `version` as default and first tested; ValueError if not newer."""
    d, t = DEFAULT.search(text), TESTED.search(text)
    if not d or not t:
        raise ValueError("build_clone.sh: TIINYOS_VERSION= or TESTED= line not found")
    if key(version) <= key(d.group(1)):
        raise ValueError(f"{version} is not newer than the default {d.group(1)}")
    tested = [version] + [v for v in t.group(1).split() if v != version]
    text = DEFAULT.sub(f"TIINYOS_VERSION={version}", text, count=1)
    return TESTED.sub(f'TESTED="{" ".join(tested)}"', text, count=1)


def changelog_line(version, previous):
    return (f"- **TiinyOS {version} is the default** (was {previous}). Found by the daily upstream check; "
            f"the patches applied to it and the tests passed on GitHub. Not yet tried on a real Pocket.\n")


def bump_changelog(text, line):
    """Return CHANGELOG.md text with `line` under Unreleased › Changed."""
    start = text.find(UNRELEASED)
    if start < 0:
        raise ValueError("CHANGELOG.md: no '## [Unreleased]' section")
    body = start + len(UNRELEASED)
    end = text.find("\n## [", body)
    end = len(text) if end < 0 else end + 1
    section = text[body:end]
    if "### Changed\n" in section:
        at = body + section.index("### Changed\n") + len("### Changed\n")
        return text[:at] + line + text[at:]
    # Keep a Changelog order: Changed after Added, so a new heading goes at the end
    head = text[:end].rstrip("\n")
    return head + "\n\n### Changed\n" + line + "\n" + text[end:]


def main(argv):
    args = argv[1:]
    repo = "."
    if "--repo" in args:
        i = args.index("--repo")
        repo = args[i + 1]
        del args[i:i + 2]
    if len(args) != 1 or not VERSION.match(args[0]):
        print(__doc__.strip().splitlines()[2].strip(), file=sys.stderr)
        return 1
    version = args[0]
    bc_path, cl_path = os.path.join(repo, "build_clone.sh"), os.path.join(repo, "CHANGELOG.md")
    try:
        bc = open(bc_path, encoding="utf-8").read()
        previous = DEFAULT.search(bc).group(1) if DEFAULT.search(bc) else "?"
        new_bc = bump_build_clone(bc, version)
        new_cl = bump_changelog(open(cl_path, encoding="utf-8").read(), changelog_line(version, previous))
    except (OSError, ValueError) as e:
        print(f"bump_tiinyos: {e}", file=sys.stderr)
        return 1
    for path, text in ((bc_path, new_bc), (cl_path, new_cl)):
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(text)
        os.replace(tmp, path)
    os.chmod(bc_path, 0o755)
    print(f"bump_tiinyos: default TiinyOS {previous} -> {version}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
