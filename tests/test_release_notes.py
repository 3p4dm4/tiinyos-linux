"""tools/release_notes.py: cutting Unreleased into a version and the release text."""
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.join(os.path.dirname(HERE), "tools")
sys.path.insert(0, TOOLS)
import release_notes as rn  # noqa: E402

SAMPLE = """# Changelog

Every pull request that changes code adds a line under **Unreleased** (CI checks it).

## [Unreleased]

### Added
- New thing.

### Fixed
- A bug.

## [0.5.0] — 2026-12-09

Old summary.

### Added
- Old thing.

[Unreleased]: https://github.com/3p4dm4/tiinyos-linux/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/3p4dm4/tiinyos-linux/compare/v0.4.0...v0.5.0
"""


class Cut(unittest.TestCase):
    def test_moves_unreleased_into_the_version(self):
        out = rn.cut(SAMPLE, "0.6.0", "2026-12-14", "Agents on Linux.")
        self.assertIn("## [Unreleased]\n\n## [0.6.0] — 2026-12-14\n\nAgents on Linux.\n\n### Added\n- New thing.", out)
        self.assertEqual(rn.body_of(out, "Unreleased"), "")
        self.assertIn("- Old thing.", rn.body_of(out, "0.5.0"))

    def test_updates_the_links(self):
        out = rn.cut(SAMPLE, "0.6.0", "2026-12-14")
        self.assertIn("[Unreleased]: https://github.com/3p4dm4/tiinyos-linux/compare/v0.6.0...HEAD\n"
                      "[0.6.0]: https://github.com/3p4dm4/tiinyos-linux/compare/v0.5.0...v0.6.0\n"
                      "[0.5.0]:", out)

    def test_refusals(self):
        with self.assertRaisesRegex(rn.ReleaseError, "not above"):
            rn.cut(SAMPLE, "0.4.9", "2026-12-14")
        with self.assertRaisesRegex(rn.ReleaseError, "already"):
            rn.cut(SAMPLE, "0.5.0", "2026-12-14")
        with self.assertRaisesRegex(rn.ReleaseError, "not a version"):
            rn.cut(SAMPLE, "v0.6", "2026-12-14")
        once = rn.cut(SAMPLE, "0.6.0", "2026-12-14")
        with self.assertRaisesRegex(rn.ReleaseError, "nothing under Unreleased"):
            rn.cut(once, "0.6.1", "2026-12-15")


class Notes(unittest.TestCase):
    def test_install_block_then_the_section(self):
        out = rn.notes(SAMPLE, "0.5.0")
        self.assertTrue(out.startswith("Install (fresh Ubuntu 24.04"))
        self.assertIn("./setup.sh", out)
        self.assertIn("Old summary.\n\n### Added\n- Old thing.\n", out)
        self.assertNotIn("[Unreleased]:", out)

    def test_missing_section(self):
        with self.assertRaisesRegex(rn.ReleaseError, "no '## \\[0.7.0\\]'"):
            rn.notes(SAMPLE, "0.7.0")

    def test_real_changelog_has_every_release(self):
        with open(os.path.join(os.path.dirname(HERE), "CHANGELOG.md"), encoding="utf-8") as f:
            text = f.read()
        for v in ("0.5.0", "0.4.0", "0.3.0"):
            self.assertIn("### ", rn.notes(text, v))


class Cli(unittest.TestCase):
    def test_cut_writes_the_file_and_bad_date_is_refused(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "CHANGELOG.md")
            with open(p, "w", encoding="utf-8") as f:
                f.write(SAMPLE)
            run = lambda *a: subprocess.run([sys.executable, os.path.join(TOOLS, "release_notes.py"), *a],
                                            capture_output=True, text=True)
            self.assertEqual(run("cut", "0.6.0", "--date", "14/12", "--file", p).returncode, 1)
            r = run("cut", "0.6.0", "--date", "2026-12-14", "--file", p)
            self.assertEqual(r.returncode, 0, r.stderr)
            with open(p, encoding="utf-8") as f:
                self.assertIn("## [0.6.0] — 2026-12-14", f.read())
            self.assertEqual(run("notes", "0.6.0", "--file", p).returncode, 0)


if __name__ == "__main__":
    unittest.main()
