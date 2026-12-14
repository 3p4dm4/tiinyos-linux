#!/usr/bin/env python3
"""Is there a TiinyOS release on Tiiny's server newer than the ones this repo tested?

    upstream_check.py [--build-clone build_clone.sh] [--json]

Tiiny publishes no index, so this walks the version numbers the way
`build_clone.sh --version latest` does: for each minor of majors 1 and 2, the
patch numbers from 0 until three in a row are missing (a HEAD request per
number on files.tiinycdn.com). The tested versions are the TESTED list in
build_clone.sh. Prints one line (or JSON) and exits 0 when the newest release
is tested, 10 when a newer one exists, 1 on an error (server not reachable,
TESTED not found). Used daily by .github/workflows/upstream-check.yml.
Standard library only; nothing is downloaded.
"""
import argparse
import json
import re
import sys
import urllib.error
import urllib.request

CDN = "https://files.tiinycdn.com/update/blobs/tiinyos-{v}-windows-amd64.exe"
NEWER = 10


def key(v):
    return tuple(int(x) for x in v.split("."))


def tested_versions(path):
    with open(path, encoding="utf-8") as f:
        m = re.search(r'^TESTED="([0-9. ]+)"', f.read(), re.M)
    if not m:
        raise ValueError("no TESTED=\"...\" line in %s" % path)
    return sorted(m.group(1).split(), key=key)


def exists(version, timeout=10):
    """True when the release file is on the server (200 to a HEAD request)."""
    req = urllib.request.Request(CDN.format(v=version), method="HEAD",
                                 headers={"User-Agent": "tiinyos-linux-upstream-check"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status == 200
    except urllib.error.HTTPError as e:
        if e.code in (403, 404):
            return False
        raise


def newest(probe=exists, majors=(1, 2), minors=10, misses=3):
    """The highest X.Y.Z the server has, walking patches until `misses` gaps in a row."""
    best, seen = None, 0
    for major in majors:
        for minor in range(minors):
            p, miss = 0, 0
            while miss < misses and p < 60:
                v = "%d.%d.%d" % (major, minor, p)
                if probe(v):
                    best, miss = v, 0
                    seen += 1
                else:
                    miss += 1
                p += 1
    if not seen:
        raise RuntimeError("no TiinyOS release found on the server (is it reachable?)")
    return best


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--build-clone", default="build_clone.sh")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)
    try:
        tested = tested_versions(a.build_clone)
        latest = newest()
    except (OSError, ValueError, RuntimeError, urllib.error.URLError) as e:
        print("upstream_check: %s" % e, file=sys.stderr)
        return 1
    newer = key(latest) > key(tested[-1])
    if a.json:
        print(json.dumps({"latest": latest, "tested": tested, "newer": newer}))
    elif newer:
        print("TiinyOS %s is on Tiiny's server; newest tested here: %s" % (latest, tested[-1]))
    else:
        print("TiinyOS %s is the newest on Tiiny's server and it is tested here" % latest)
    return NEWER if newer else 0


if __name__ == "__main__":
    sys.exit(main())
