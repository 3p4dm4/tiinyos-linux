"""tools/setup_hosts.sh: the managed /etc/hosts block, against a temp file.

The script is run with --hosts-file <tmp> and --ip 10.0.0.2, so nothing here
touches /etc/hosts, needs sudo, or touches the network (the device probe only
runs when --ip is missing).
"""
import re
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / "tools" / "setup_hosts.sh"

BEGIN = "# BEGIN tiinyos-linux api names (managed by tools/setup_hosts.sh)"
END = "# END tiinyos-linux api names"
LINE1 = ("10.0.0.2 api.tiiny auth.api.tiiny wifi.api.tiiny kb.api.tiiny chat-history.api.tiiny "
         "tts.api.tiiny p8800.api.tiiny openai.api.tiiny connector.api.tiiny backup.managed.tiiny")
LINE2 = ("10.0.0.2 agent-services.api.tiiny hardware-upgrade.api.tiiny "
         "anthropic.api.tiiny ollama.api.tiiny")
BLOCK = f"{BEGIN}\n{LINE1}\n{LINE2}\n{END}\n"
BASE = "127.0.0.1\tlocalhost\n127.0.1.1\tlaptop\n::1\tlocalhost ip6-localhost\n"


class SetupHosts(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.hosts = Path(self.tmp.name) / "hosts"
        self.hosts.write_text(BASE)

    def tearDown(self):
        self.tmp.cleanup()

    def run_script(self, *args):
        return subprocess.run(["bash", str(SCRIPT), "--hosts-file", str(self.hosts), *args],
                              capture_output=True, text=True, timeout=30)

    def content(self):
        return self.hosts.read_text()

    def test_appends_the_block_and_keeps_the_original_lines(self):
        r = self.run_script("--ip", "10.0.0.2")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        out = self.content()
        self.assertTrue(out.startswith(BASE), "the lines that were there must survive untouched")
        self.assertIn(f"\n{BLOCK}", out)
        self.assertEqual(out.count(BEGIN), 1)
        self.assertEqual(out.count(END), 1)

    def test_second_run_is_up_to_date(self):
        self.run_script("--ip", "10.0.0.2")
        after_first = self.content()
        r = self.run_script("--ip", "10.0.0.2")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("already up to date", r.stdout)
        self.assertEqual(self.content(), after_first)

    def test_existing_block_is_replaced_in_place(self):
        old = BLOCK.replace("10.0.0.2", "10.0.0.9")
        self.hosts.write_text(BASE + old + "# keep me\n")
        r = self.run_script("--ip", "10.0.0.2")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.content(), BASE + BLOCK + "# keep me\n")
        self.assertEqual(self.content().count(BEGIN), 1, "more than one block")

    def test_all_names_pinned_by_hand_on_the_same_ip_are_left_alone(self):
        hand = BASE + LINE1 + "\n" + LINE2 + "\n"
        self.hosts.write_text(hand)
        r = self.run_script("--ip", "10.0.0.2")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("already configured by hand, nothing to do", r.stdout)
        self.assertEqual(self.content(), hand)

    def test_some_names_by_hand_on_the_same_ip_get_the_block_for_the_rest(self):
        # an older hand-made setup: only the first line, the last four names missing
        hand = BASE + LINE1 + "\n"
        self.hosts.write_text(hand)
        r = self.run_script("--ip", "10.0.0.2")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("4 of the 14 names are missing", r.stdout)
        out = self.content()
        self.assertTrue(out.startswith(hand), "the hand-made line is never edited")
        self.assertIn(BLOCK, out)

    def test_names_pinned_by_hand_on_another_ip_stop_the_run(self):
        hand = BASE + "192.168.1.5 api.tiiny ollama.api.tiiny\n"
        self.hosts.write_text(hand)
        r = self.run_script("--ip", "10.0.0.2")
        self.assertEqual(r.returncode, 3, r.stdout + r.stderr)
        self.assertIn("192.168.1.5 api.tiiny ollama.api.tiiny", r.stdout)
        self.assertEqual(self.content(), hand, "lines outside the block are never edited")

    def test_remove_drops_the_block_and_nothing_else(self):
        self.hosts.write_text(BASE + BLOCK)
        r = self.run_script("--remove")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.content(), BASE)
        again = self.run_script("--remove")
        self.assertEqual(again.returncode, 0, again.stdout + again.stderr)
        self.assertIn("nothing to remove", again.stdout)
        self.assertEqual(self.content(), BASE)

    def test_dry_run_changes_nothing_and_shows_the_block(self):
        r = self.run_script("--ip", "10.0.0.2", "--dry-run")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("+# BEGIN tiinyos-linux", r.stdout)
        self.assertEqual(self.content(), BASE)

    def test_invalid_ip_is_refused(self):
        r = self.run_script("--ip", "300.1.1.1")
        self.assertNotEqual(r.returncode, 0)
        self.assertEqual(self.content(), BASE, "nothing is written")

    def test_block_names_match_the_app_list(self):
        """The copy in the script must stay the list the app actually uses."""
        js = (ROOT / "src" / "m3_netcheck.js").read_text()
        names = re.findall(r"'([^']+)'", re.search(r"const HOSTS = \[(.*?)\];", js, re.S).group(1))
        self.assertEqual(len(names), 14)
        in_block = (" ".join(line.split(" ", 1)[1] for line in BLOCK.splitlines()[1:3])).split()
        self.assertEqual(in_block, names)


if __name__ == "__main__":
    unittest.main()
