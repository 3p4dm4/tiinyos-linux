"""tools/bump_tiinyos.py: a new TiinyOS release becomes the default (build_clone.sh + CHANGELOG)."""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOL = os.path.join(ROOT, "tools", "bump_tiinyos.py")
sys.path.insert(0, os.path.join(ROOT, "tools"))
import bump_tiinyos as bt  # noqa: E402

BUILD = 'set -e\nTIINYOS_VERSION=1.1.2\nTESTED="1.1.2 1.1.1 1.0.3"\necho ok\n'


class BumpTest(unittest.TestCase):
    def test_build_clone_default_and_tested(self):
        out = bt.bump_build_clone(BUILD, "1.1.7")
        self.assertIn("TIINYOS_VERSION=1.1.7\n", out)
        self.assertIn('TESTED="1.1.7 1.1.2 1.1.1 1.0.3"\n', out)
        self.assertTrue(out.endswith("echo ok\n"))

    def test_build_clone_refuses_older_or_same(self):
        for v in ("1.1.2", "1.1.1", "1.0.9"):
            with self.assertRaises(ValueError):
                bt.bump_build_clone(BUILD, v)
        with self.assertRaises(ValueError):
            bt.bump_build_clone("echo nothing\n", "1.1.7")

    def test_changelog_adds_changed_section_or_line(self):
        line = bt.changelog_line("1.1.7", "1.1.2")
        bare = "# C\n\n## [Unreleased]\n\n### Added\n- a\n\n## [0.7.1] — x\n### Changed\n- old\n"
        out = bt.bump_changelog(bare, line)
        self.assertEqual(out.count(line), 1)
        self.assertLess(out.index(line), out.index("## [0.7.1]"))
        self.assertIn("### Added\n- a\n\n### Changed\n" + line + "\n## [0.7.1]", out)
        empty = bt.bump_changelog("## [Unreleased]\n\n## [0.1.0]\n", line)
        self.assertEqual(empty, "## [Unreleased]\n\n### Changed\n" + line + "\n## [0.1.0]\n")
        last = bt.bump_changelog("## [Unreleased]\n\n### Added\n- a\n", line)
        self.assertEqual(last, "## [Unreleased]\n\n### Added\n- a\n\n### Changed\n" + line + "\n")
        with_changed = "## [Unreleased]\n\n### Changed\n- b\n\n## [0.7.1]\n"
        out2 = bt.bump_changelog(with_changed, line)
        self.assertIn("### Changed\n" + line + "- b\n", out2)
        with self.assertRaises(ValueError):
            bt.bump_changelog("# no section\n", line)

    def test_cli_edits_both_files(self):
        d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, d)
        open(os.path.join(d, "build_clone.sh"), "w").write(BUILD)
        open(os.path.join(d, "CHANGELOG.md"), "w").write("## [Unreleased]\n\n## [0.1.0]\n")
        r = subprocess.run([sys.executable, TOOL, "1.1.7", "--repo", d], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("1.1.2 -> 1.1.7", r.stdout)
        self.assertIn("TIINYOS_VERSION=1.1.7", open(os.path.join(d, "build_clone.sh")).read())
        self.assertIn("TiinyOS 1.1.7 is the default", open(os.path.join(d, "CHANGELOG.md")).read())
        self.assertTrue(os.access(os.path.join(d, "build_clone.sh"), os.X_OK))
        again = subprocess.run([sys.executable, TOOL, "1.1.7", "--repo", d], capture_output=True, text=True)
        self.assertEqual(again.returncode, 1)
        bad = subprocess.run([sys.executable, TOOL, "1.1", "--repo", d], capture_output=True, text=True)
        self.assertEqual(bad.returncode, 1)

    def test_real_build_clone_has_the_lines(self):
        text = open(os.path.join(ROOT, "build_clone.sh")).read()
        self.assertIsNotNone(bt.DEFAULT.search(text))
        self.assertIsNotNone(bt.TESTED.search(text))


if __name__ == "__main__":
    unittest.main()
