"""Functional tests for the patch tools, run on fixtures (no vendor bundle needed).

Each patch tool must: (1) apply exactly once against a fixture containing its
anchor, (2) be idempotent, (3) fail loudly when the anchor is absent (bundle
drift). This is the CI gate that catches "the vendor bundle changed and the
patch silently stopped working".
"""
import json
import os
import shutil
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
    + "\t\t\t\t\t\tconst opened = await options.openExternal(url, allowed);\n"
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
        # the store's "Open" of a web agent asks our window first, the
        # browser stays the fallback
        self.assertIn("globalThis.__m3OpenWebAgent(url, options.catalogId)", s)
        self.assertIn("|| await options.openExternal(url, allowed);", s)
        self.assertNotIn("const opened = await options.openExternal(url, allowed);", s)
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


sys.path.insert(0, TOOLS)
import patch_agents_linux as pal  # noqa: E402

STORE_RULE = ("r?.availability!==`unsupported`&&(e.platforms.length===0||"
              "e.platforms.some(e=>e.name===`extension`)||!!de(e.platforms,n))")


class TestPatchAgentsLinux(unittest.TestCase):
    """Desktop agents on Linux, on a mini bundle laid out like TiinyOS 1.1."""

    def setUp(self):
        self.root = tempfile.mkdtemp()
        self.addCleanup(subprocess.run, ["rm", "-rf", self.root])
        self.main = os.path.join(self.root, "dist", "main")
        self.agents = os.path.join(self.main, "native-agents")
        self.inspection = b'{"locations":[{"platform":"darwin","kind":"native-binary","path":"x"}],' \
                          b'"managedLayouts":[{"platform":"darwin","root":"r"}]}'
        self._write("native-agents/opencode/macos/manifest.json", b'{"schema_version":1}')
        self._write("native-agents/opencode/macos/detect.sh", b"#!/bin/sh\nexit 1\n")
        self._write("native-agents/opencode/macos/open.sh", b"osascript\n")
        self._write("native-agents/kilocode/extension/manifest.json", b'{"schema_version":1}')
        self._write("native-agents/kilocode/extension/open.sh", b"open -a\n")
        self._write("native-agents/inspection/opencode.json", self.inspection)
        self.hermes_inspection = b'{"locations":[],"macApplications":[{"name":"Hermes Agent"}]}'
        self._write("native-agents/hermesagent/macos/manifest.json", b'{"schema_version":1}')
        self._write("native-agents/hermesagent/macos/env.sh", b"hdiutil\n")
        self._write("native-agents/hermesagent/macos/configure.js", b"//tiiny\n")
        self._write("native-agents/inspection/hermesagent.json", self.hermes_inspection)
        self.meeting_inspection = b'{"locations":[],"macBundleIds":["com.tiinyai.TiinyMeeting"]}'
        self._write("native-agents/tiiny-meeting/macos/manifest.json", b'{"schema_version":1}')
        self._write("native-agents/tiiny-meeting/macos/configure.js", b"//Library/Application Support\n")
        self._write("native-agents/tiiny-meeting/macos/locate.sh", b"#tiiny\n")
        self._write("native-agents/inspection/tiiny-meeting.json", self.meeting_inspection)
        index = (pal.DIGESTS_OLD + f'\t"inspection/opencode.json": "{pal.sha(self.inspection)}",\n'
                 f'\t"inspection/hermesagent.json": "{pal.sha(self.hermes_inspection)}",\n'
                 f'\t"inspection/tiiny-meeting.json": "{pal.sha(self.meeting_inspection)}",\n}};\n'
                 + "".join(old for old, _ in pal.SITES) + pal.FETCH_OLD)
        self._write("index.js", index.encode())
        self.page = os.path.join(self.root, "dist", "renderer", "assets", "agent-store-entry-X.js")
        os.makedirs(os.path.dirname(self.page))
        open(self.page, "w").write("function u(e){return " + STORE_RULE + "}")

    def _write(self, rel, data):
        path = os.path.join(self.main, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, "wb").write(data)

    def _run(self):
        return subprocess.run([sys.executable, os.path.join(TOOLS, "patch_agents_linux.py"), self.main,
                               os.path.join(ROOT, "src", "native-agents")], capture_output=True, text=True)

    def test_applies_then_idempotent(self):
        r = self._run()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("applied", r.stdout)
        self.assertIn("already patched", self._run().stdout)

    def test_linux_lifecycles_are_approved(self):
        self._run()
        s = open(os.path.join(self.main, "index.js")).read()
        linux = os.path.join(self.agents, "opencode", "linux")
        # Tiiny's files copied unchanged, ours on top of the macOS-only steps
        self.assertEqual(open(os.path.join(linux, "detect.sh")).read(), "#!/bin/sh\nexit 1\n")
        ours = open(os.path.join(ROOT, "src", "native-agents", "opencode", "linux", "open.sh"), "rb").read()
        self.assertEqual(open(os.path.join(linux, "open.sh"), "rb").read(), ours)
        for name in ("opencode/linux/manifest.json", "opencode/linux/install.sh",
                     "kilocode/linux/find-editor.sh", "kilocode/linux/open.sh"):
            data = open(os.path.join(self.agents, name), "rb").read()
            self.assertIn(f'"{name}": "{pal.sha(data)}"', s)
        self.assertIn('platform === "linux" ? ["linux"] : []', s)
        self.assertIn("globalThis.__m3LinuxArtifact?.(family, platform)", s)
        self.assertIn("...globalThis.__m3AgentEnv?.(),", s)

    def test_pinned_release(self):
        self._run()
        s = open(os.path.join(self.main, "index.js")).read()
        version, url, size, digest = pal.RELEASES["opencode"]["linux-x64"]
        self.assertEqual(url, "https://github.com/anomalyco/opencode/releases/download/v1.18.35/opencode-linux-x64.tar.gz")
        self.assertIn(f'"version":"{version}","url":"{url}","bytes":{size},"sha256":"{digest}"', s)
        for rows in pal.RELEASES.values():
            for _, _, _, digest in rows.values():
                self.assertRegex(digest, r"^[0-9a-f]{64}$")

    def test_only_pinned_urls_are_fetched_outside_github(self):
        self._run()
        s = open(os.path.join(self.main, "index.js")).read()
        self.assertIn(pal.FETCH_NEW, s)
        _, url, _, _ = pal.RELEASES["hermesagent"]["linux-x64"]
        self.assertTrue(url.startswith("https://hermes-assets.nousresearch.com/releases/"))
        self.assertIn(f'globalThis.__m3PinnedUrl=function(href){{return ["{url}"].includes(href)}}', s)

    def _swap_fetch(self, new_text):
        path = os.path.join(self.main, "index.js")
        s = open(path).read()
        open(path, "w").write(s.replace(pal.FETCH_OLD, new_text))

    def test_fetch_rule_of_tiinyos_117(self):
        # 1.1.7 also allows catalog-listed GitHub releases: the pinned URLs go after that rule
        self._swap_fetch(pal.FETCH117_OLD)
        r = self._run()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        s = open(os.path.join(self.main, "index.js")).read()
        self.assertIn(pal.FETCH117_NEW, s)
        self.assertNotIn(pal.FETCH_NEW, s)

    def test_fetch_rule_missing_or_doubled_stops(self):
        for text in ("", pal.FETCH_OLD + pal.FETCH117_OLD, pal.FETCH_OLD + pal.FETCH_OLD):
            self.setUp()
            self._swap_fetch(text)
            r = self._run()
            self.assertNotEqual(r.returncode, 0, repr(text[:20]))
            self.assertIn("expected one form, once", r.stdout + r.stderr)

    def test_identical_catalog_keeps_publication(self):
        self._run()
        s = open(os.path.join(self.main, "index.js")).read()
        self.assertIn(pal.PUBLICATION_NEW, s)
        self.assertIn(pal.GRANT_NEW, s)
        if not shutil.which("node"):
            self.skipTest("node not installed")
        probe = pal.prelude() + (
            'const s={};const p=(v,sc=s)=>({scope:sc,grant:{ok:true,value:v}});'
            'const yes=()=>true,no=()=>false,old=p({a:[1]});'
            'console.log([__m3SamePublication(p({a:[1]}),p({a:[1]})),'
            '__m3SamePublication(p({a:[1]}),p({a:[2]})),'
            '__m3SamePublication(p({a:[1]}),p({a:[1]},{})),'
            '__m3SamePublication(undefined,p({})),'
            '__m3SameGrant(old,{ok:true,value:{a:[1]}},s,yes)===old.grant,'
            '__m3SameGrant(old,{ok:true,value:{a:[2]}},s,yes),'
            '__m3SameGrant(old,{ok:true,value:{a:[1]}},{},yes),'
            '__m3SameGrant(old,{ok:true,value:{a:[1]}},s,no),'
            '__m3SameGrant(old,{ok:false,error:"busy"},s,yes)].join())')
        out = subprocess.run(["node", "-e", probe], capture_output=True, text=True, check=True).stdout
        self.assertEqual(out.strip(), "true,false,false,false,true,,,,")

    def test_hermes_lifecycle(self):
        self._run()
        linux = os.path.join(self.agents, "hermesagent", "linux")
        # our env.sh replaces the macOS one; Tiiny's configure.js is kept
        self.assertNotIn("hdiutil", open(os.path.join(linux, "env.sh")).read())
        self.assertEqual(open(os.path.join(linux, "configure.js")).read(), "//tiiny\n")
        conf = json.loads(open(os.path.join(self.agents, "inspection", "hermesagent.json")).read())
        self.assertEqual(conf["managedLayouts"][0]["receipt"], "linux-appimage.json")
        self.assertEqual(conf["managedLayouts"][0]["platform"], "linux")
        self.assertEqual(conf["macApplications"], [{"name": "Hermes Agent"}])

    def test_meeting_lifecycle(self):
        self._run()
        linux = os.path.join(self.agents, "tiiny-meeting", "linux")
        # our configure.js (Linux appData) replaces the macOS one; other Tiiny files kept
        self.assertIn("XDG_CONFIG_HOME", open(os.path.join(linux, "configure.js")).read())
        self.assertEqual(open(os.path.join(linux, "locate.sh")).read(), "#tiiny\n")
        manifest = json.loads(open(os.path.join(linux, "manifest.json")).read())
        self.assertEqual(manifest["credential_scope"], "enrollment")
        self.assertEqual(manifest["scripts"]["preflight"], "preflight.sh")
        conf = json.loads(open(os.path.join(self.agents, "inspection", "tiiny-meeting.json")).read())
        self.assertEqual(conf["managedLayouts"][0]["binary"], "app/tiiny-meeting")
        s = open(os.path.join(self.main, "index.js")).read()
        _, url, size, digest = pal.RELEASES["tiiny-meeting"]["linux-x64"]
        self.assertIn(f'"url":"{url}","bytes":{size},"sha256":"{digest}"', s)

    def test_inspection_gets_linux_twins(self):
        self._run()
        path = os.path.join(self.agents, "inspection", "opencode.json")
        data = open(path, "rb").read()
        conf = json.loads(data)
        self.assertEqual([r["platform"] for r in conf["managedLayouts"]], ["darwin", "linux"])
        self.assertEqual([r["platform"] for r in conf["locations"]], ["darwin", "linux"])
        s = open(os.path.join(self.main, "index.js")).read()
        self.assertIn(f'"inspection/opencode.json": "{pal.sha(data)}"', s)
        self.assertNotIn(pal.sha(self.inspection), s)

    def test_store_page_shows_available_agents(self):
        self._run()
        self.assertIn("||!!de(e.platforms,n)||r?.availability===`available`)", open(self.page).read())

    def test_drift_writes_nothing(self):
        index = os.path.join(self.main, "index.js")
        before = open(index).read().replace(pal.SELECT_OLD, "function renamed() {\n")
        open(index, "w").write(before)
        r = self._run()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("drift", r.stdout + r.stderr)
        self.assertEqual(open(index).read(), before)
        self.assertFalse(os.path.exists(os.path.join(self.agents, "opencode", "linux")))
        self.assertEqual(open(os.path.join(self.agents, "inspection", "opencode.json"), "rb").read(), self.inspection)
        self.assertNotIn("`available`", open(self.page).read())


if __name__ == "__main__":
    unittest.main()
