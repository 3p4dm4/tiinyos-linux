"""tools/upstream_check.py with a fake server (no network)."""
import os
import sys
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, "tools"))
import upstream_check as uc  # noqa: E402


def server(*versions):
    have = set(versions)
    return lambda v: v in have


class Newest(unittest.TestCase):
    def test_walks_patches_and_minors(self):
        probe = server("1.0.0", "1.0.1", "1.0.3", "1.1.0", "1.1.1", "1.1.2")
        self.assertEqual(uc.newest(probe), "1.1.2")

    def test_finds_a_new_minor_and_major(self):
        self.assertEqual(uc.newest(server("1.1.2", "1.2.0")), "1.2.0")
        self.assertEqual(uc.newest(server("1.1.2", "2.0.1")), "2.0.1")

    def test_three_gaps_end_a_minor(self):
        # 1.1.6 sits after three missing numbers: not reached, as in build_clone.sh
        self.assertEqual(uc.newest(server("1.1.0", "1.1.2", "1.1.6")), "1.1.2")

    def test_nothing_found_is_an_error(self):
        with self.assertRaises(RuntimeError):
            uc.newest(server())


class Tested(unittest.TestCase):
    def test_reads_build_clone(self):
        t = uc.tested_versions(os.path.join(ROOT, "build_clone.sh"))
        self.assertIn("1.1.2", t)
        self.assertEqual(t, sorted(t, key=uc.key))


class Main(unittest.TestCase):
    def run_main(self, latest):
        with mock.patch.object(uc, "newest", return_value=latest):
            return uc.main(["--build-clone", os.path.join(ROOT, "build_clone.sh"), "--json"])

    def test_exit_codes(self):
        newest_tested = uc.tested_versions(os.path.join(ROOT, "build_clone.sh"))[-1]
        self.assertEqual(self.run_main(newest_tested), 0)
        self.assertEqual(self.run_main("9.9.9"), uc.NEWER)
        with mock.patch.object(uc, "newest", side_effect=RuntimeError("down")):
            self.assertEqual(uc.main(["--build-clone", os.path.join(ROOT, "build_clone.sh")]), 1)


if __name__ == "__main__":
    unittest.main()
