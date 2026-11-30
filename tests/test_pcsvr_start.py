"""tools/pcsvr_start.sh: starts the PC service only when its port is silent, with the device address.

A fake `pcsvr` (a small Python listener) stands in for the real binary: it records the
TIINY_DEVICE_IP it was started with and its arguments, then answers on PCSVR_PORT.
"""
import os
import socket
import stat
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / "tools" / "pcsvr_start.sh"

FAKE = """#!/usr/bin/env python3
import os, socket, sys, time
open("pid.txt", "w").write(str(os.getpid()))
open("started.txt", "w").write(os.environ.get("TIINY_DEVICE_IP", "") + "|" + " ".join(sys.argv[1:]))
if os.environ.get("FAKE_SILENT"):
    time.sleep(30); sys.exit(0)
time.sleep(float(os.environ.get("FAKE_DELAY", "0")))
s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
s.bind(("127.0.0.1", int(os.environ["PCSVR_PORT"]))); s.listen(4)
deadline = time.time() + 20
s.settimeout(0.5)
while time.time() < deadline:
    try: s.accept()[0].close()
    except OSError: pass
"""


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def serve_version(port, body):
    """A listener on `port` answering every GET with `body` (stands for a running service)."""
    class H(BaseHTTPRequestHandler):
        def do_GET(self):
            data = body.encode()
            self.send_response(200)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, *a):
            pass
    srv = HTTPServer(("127.0.0.1", port), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


class PcsvrStart(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.port = free_port()
        self.env = {**os.environ, "PCSVR_PORT": str(self.port), "PCSVR_WAIT": "5"}
        self.env.pop("TIINY_DEVICE_IP", None)
        self.listeners = []

    def tearDown(self):
        pid = self.dir / "pid.txt"   # only the fake this test started, by its own pid
        if pid.exists():
            try:
                os.kill(int(pid.read_text()), 15)
            except (ProcessLookupError, ValueError):
                pass
        for srv in self.listeners:
            srv.shutdown()
            srv.server_close()
        self.tmp.cleanup()

    def fake(self):
        p = self.dir / "pcsvr"
        p.write_text(FAKE)
        p.chmod(p.stat().st_mode | stat.S_IXUSR)

    def run_script(self, *args, env=None):
        return subprocess.run(["bash", str(SCRIPT), str(self.dir), *args], env=env or self.env,
                              capture_output=True, text=True, timeout=20)

    def started(self):
        f = self.dir / "started.txt"
        for _ in range(40):
            if f.exists() and f.read_text():
                return f.read_text()
            time.sleep(0.05)
        return None

    def test_starts_with_the_device_address(self):
        self.fake()
        r = self.run_script("172.23.6.165")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("pcsvr started", r.stdout)
        self.assertEqual(self.started(), "172.23.6.165|-f pcsvr-api.yaml")

    def test_without_address_starts_with_the_config_file_only(self):
        self.fake()
        r = self.run_script()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.started(), "|-f pcsvr-api.yaml")

    def test_leaves_a_running_service_alone(self):
        self.fake()
        self.listeners.append(serve_version(self.port, '{"ok": true, "implementation": "pcsvr-rs 1.0.0"}'))
        r = self.run_script("172.23.6.165")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("already running", r.stdout)
        time.sleep(0.3)
        self.assertFalse((self.dir / "started.txt").exists(), "a second service was started")

    def test_another_program_on_the_port_is_reported(self):
        # the old Python shim, or anything else: not ours, so say so instead of "running"
        self.fake()
        self.listeners.append(serve_version(self.port, '{"ok": true, "version": "0.1.36-shim"}'))
        r = self.run_script("172.23.6.165")
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertIn("something else answers", r.stdout)
        time.sleep(0.3)
        self.assertFalse((self.dir / "started.txt").exists(), "started a service on a port already taken")

    def test_waits_for_a_slow_start(self):
        self.fake()
        env = {**self.env, "FAKE_DELAY": "1.5", "PCSVR_WAIT": "5"}
        r = self.run_script("172.23.6.165", env=env)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("pcsvr started", r.stdout)

    def test_missing_binary_fails(self):
        r = self.run_script("172.23.6.165")
        self.assertEqual(r.returncode, 1)
        self.assertIn("missing", r.stdout)

    def test_service_that_never_answers_fails(self):
        self.fake()
        env = {**self.env, "FAKE_SILENT": "1", "PCSVR_WAIT": "1"}
        r = self.run_script("172.23.6.165", env=env)
        self.assertEqual(r.returncode, 1)
        self.assertIn("not answering", r.stdout)


if __name__ == "__main__":
    unittest.main()
