"""Functional tests for the patch tools, run on fixtures (no vendor bundle needed).

Each patch tool must: (1) apply exactly once against a fixture containing its
anchor, (2) be idempotent, (3) fail loudly when the anchor is absent (bundle
drift). This is the CI gate that catches "the vendor bundle changed and the
patch silently stopped working".
"""
import os
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, "tools")


def run_tool(name, fixture_path):
    return subprocess.run(
        [sys.executable, os.path.join(TOOLS, name), fixture_path],
        capture_output=True, text=True,
    )


class PatchToolCase(unittest.TestCase):
    tool = ""
    anchor = ""

    def setUp(self):
        if not self.tool:
            self.skipTest("base class, not a case")

    def _fixture(self, content):
        f = tempfile.NamedTemporaryFile("w", suffix=".js", delete=False)
        f.write(content)
        f.close()
        self.addCleanup(os.unlink, f.name)
        return f.name

    def test_applies_once_then_idempotent(self):
        path = self._fixture("x=1;" + self.anchor + "y=2;")
        r1 = run_tool(self.tool, path)
        self.assertEqual(r1.returncode, 0, r1.stdout + r1.stderr)
        self.assertIn("applied", r1.stdout)
        r2 = run_tool(self.tool, path)
        self.assertEqual(r2.returncode, 0, r2.stdout + r2.stderr)
        self.assertIn("already patched", r2.stdout)

    def test_fails_on_drift(self):
        path = self._fixture("x=1; // anchor was renamed upstream\n")
        r = run_tool(self.tool, path)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("drift", r.stdout + r.stderr)


class TestPatchBallBlur(PatchToolCase):
    tool = "patch_ball_blur.py"
    anchor = 'shouldIgnoreTransientHide(t){if(process.platform!=="darwin")return!1;'


class TestPatchBallClick(PatchToolCase):
    tool = "patch_ball_click.py"
    anchor = 't.setIgnoreMouseEvents(!0,{forward:!0}) n.setIgnoreMouseEvents(r,{forward:i?.forward})'


class TestPatchActivity(PatchToolCase):
    tool = "patch_activity.py"
    # patch_activity runs after patch_ball_click: its second anchor is that tool's output
    anchor = ('this.tray.setToolTip("TiinyOS") ("linux"===process.platform?require("./m3_ballshape")'
              '.apply(t,!0):t.setIgnoreMouseEvents(!0,{forward:!0}))')


class TestPatchMain(PatchToolCase):
    tool = "patch_main.py"
    anchor = ',{type:"separator"},{label:t.quit,click:()=>this.quit()}].filter(Boolean)'

    def test_tray_item_is_labelled_device(self):
        path = self._fixture("x=1;" + self.anchor + "y=2;")
        r = run_tool(self.tool, path)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        out = open(path).read()
        self.assertIn('{label:"Device",click:()=>{try{require("./m3_performance").open()}', out)
        self.assertNotIn('label:"Performance"', out)

    def test_applies_once_then_idempotent(self):
        path = self._fixture("x=1;" + self.anchor + "y=2;")
        r1 = run_tool(self.tool, path)
        self.assertEqual(r1.returncode, 0, r1.stdout + r1.stderr)
        self.assertIn("applied", r1.stdout)
        r2 = run_tool(self.tool, path)
        self.assertEqual(r2.returncode, 0, r2.stdout + r2.stderr)
        self.assertIn("already patched", r2.stdout)


class TestPatchSkipTaskbar(PatchToolCase):
    tool = "patch_skip_taskbar.py"
    anchor = ('if(console.log("[TrayPanel] ensureWindow: BrowserWindow created, id:",i.id)'
              'return r.__isFloatingBallWindow=!0,'
              'this.miniWindow.setAlwaysOnTop(!0,"floating"),')

    def test_partial_anchor_is_drift(self):
        # only one of the three windows present -> must refuse, not half-patch
        path = self._fixture("x=1;return r.__isFloatingBallWindow=!0,y=2;")
        r = run_tool(self.tool, path)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("drift", r.stdout + r.stderr)
        self.assertNotIn("M3-SKIPTB", open(path).read())



# TiinyOS 1.1.0 (dist/main/index.js): one tool, five sites. The fixture holds
# each anchor in the 1.1.0 text (tabs and newlines included) the right number
# of times; the log-files load appears three times in the real bundle.
V11_LOG = '(0, node_path.join)(__dirname, "local-log-files.node")'
V11_ANCHORS = (
    "\t\ttray.setToolTip(applicationName);\n"
    + "\t\tif (platform === \"darwin\") {\n\t\t\treplacement.on(\"menu-will-show\", onTrayPopupShow);"
    + "\twindow.once(\"ready-to-show\", onReady);\n\twindow.loadURL(options.floatingEntry);"
    + "\tcaptureReadiness(window);\n"
    + (V11_LOG + ";\n") * 3
    + "\t\tasync synchronize(session, signal) {\n\t\t\ttry {\n"
    + "\t\t\t\tconst result = await json(\"pc\", \"/account/update_auth_key\", signal, {"
)


class TestPatchV11(PatchToolCase):
    tool = "patch_v11.py"
    anchor = V11_ANCHORS

    def test_sites_wired(self):
        path = self._fixture("x=1;" + self.anchor + "y=2;")
        r = run_tool(self.tool, path)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        s = open(path).read()
        self.assertTrue(s.startswith("/*M3-V11*/globalThis.__m3SkipTb="))
        self.assertIn('require("./m3_tray").extend(replacement)', s)
        self.assertIn('require("./m3_activity").start(globalThis.__m3Tray)', s)
        self.assertIn("globalThis.__m3Ball = window;", s)
        self.assertEqual(s.count('process.platform === "linux" ? "m3_logfiles.js" : "local-log-files.node"'), 3)
        self.assertNotIn(V11_LOG, s)
        # the tray items go in before the menu reaches the tray
        self.assertLess(s.index("m3_tray"), s.index('if (platform === "darwin")'))
        # the device key the app hands to the PC service is kept for the extras,
        # in memory only, before the request is made
        self.assertIn("globalThis.__m3AuthKey = session.authKey;", s)
        self.assertLess(s.index("__m3AuthKey"), s.index('"/account/update_auth_key"'))

    def test_wrong_log_count_is_drift(self):
        path = self._fixture(V11_ANCHORS.replace(V11_LOG + ";\n", "", 1))
        r = run_tool(self.tool, path)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("drift", r.stdout + r.stderr)
        self.assertNotIn("M3-V11", open(path).read())


if __name__ == "__main__":
    unittest.main()
