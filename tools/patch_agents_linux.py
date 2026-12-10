#!/usr/bin/env python3
"""M3 — desktop agents of the Agent Store on Linux (TiinyOS 1.1 bundle).

How TiinyOS 1.1 installs a desktop agent (observed in dist/main/index.js,
2026-12-10): each agent has one lifecycle per OS under dist/main/native-agents/
<family>/<host>/ (manifest.json + preflight/detect/install/configure/open/
uninstall/rollback scripts). nativeAdapterPrefix() maps win32 -> "windows",
darwin -> "macos"/"extension" and Linux -> nothing, so no agent is offered on
Linux. Every script must also match a SHA-256 in the built-in approved table,
and the download comes from the catalog, which has no Linux entries.

This tool, run by install.sh after the files are copied:

1. adds <family>/linux/ for each supported agent: a copy of Tiiny's macOS (or
   extension) lifecycle of the installed TiinyOS — manifest and OS-neutral
   POSIX scripts, unchanged — with our Linux scripts from src/native-agents/
   on top (the macOS-only steps: unpacking, opening a terminal or the editor).
   Tiiny's files are never shipped in this repository, and the copy follows
   whatever TiinyOS 1.1.x is installed;
2. adds the SHA-256 of every new file to the approved table;
3. maps Linux to the "linux" host;
4. on Linux, selects the pinned official release of the agent (URL, size and
   SHA-256 below; the download is verified by TiinyOS against them), and lets
   KiloCode (a VS Code extension, no download) through like on macOS/Windows;
5. passes the desktop session variables (DISPLAY, WAYLAND_DISPLAY, D-Bus...)
   to the scripts on Linux, so Open can start a terminal or the editor;
6. post-install inspection (native-agents/inspection/<agent>.json): the
   macOS entries are copied as Linux ones where the layout is the same, and
   the approved SHA-256 of that file is updated; without it an install ends
   "uncertain" on Linux;
7. store page (renderer chunk agent-store-entry-*.js): on Linux TiinyOS shows
   a desktop agent only when the catalog lists a Linux (or "extension")
   platform for it; it is also shown when Main offers it as "available",
   which on Linux happens only for the agents with a lifecycle added here.

Idempotent (marker in the file; run before patch_v11, which puts its own
marker first); fails loudly when an anchor is not unique.
Usage: patch_agents_linux.py <dist/main> <src/native-agents>
"""
import hashlib
import json
import os
import re
import sys

MARK = "/*M3-AGENTS*/"

# family -> Tiiny's lifecycle the Linux one starts from
BORROW = {"opencode": "macos", "kilocode": "extension"}

# Official upstream releases, pinned (sizes and SHA-256 read from the GitHub
# release API on 2026-12-10; the same version the catalog offers on macOS/Windows).
OPENCODE_VERSION = "1.18.35"
RELEASES = {
    "opencode": {
        "linux-x64": ("opencode-linux-x64.tar.gz", 60669097,
                      "c8f888b451f5494a18f858fffb0e0b68f4e4baa9c241761c5f206884f0fa640d"),
        "linux-arm64": ("opencode-linux-arm64.tar.gz", 60487957,
                        "f7f2ba59ee8aa94d388f9696575a32d20e71c2ee48def9f80fc693a60fec6c72"),
    },
}
RELEASE_URL = {"opencode": "https://github.com/anomalyco/opencode/releases/download/v%s/%s"}
RELEASE_VERSION = {"opencode": OPENCODE_VERSION}

DIGESTS_OLD = "var native_agent_script_digests_default = {\n"

PREFIX_OLD = 'platform === "darwin" ? ["macos", "extension"] : []).map((host) => `${family}/${host}/`)'
PREFIX_NEW = ('platform === "darwin" ? ["macos", "extension"] : platform === "linux" ? ["linux"] : [])'
              '.map((host) => `${family}/${host}/`)')

SELECT_OLD = ('function selectBundledAgentArtifact(metadata, appId, platform, family, versions = {}) {\n')
SELECT_NEW = SELECT_OLD + '\tif (platform.startsWith("linux-")) return globalThis.__m3LinuxArtifact?.(family, platform);\n'

HANDOFF_OLD = ('if (!artifact && !(handoff && (platform.startsWith("darwin-") || platform.startsWith("win32-")))')
HANDOFF_NEW = ('if (!artifact && !(handoff && (platform.startsWith("darwin-") || platform.startsWith("win32-")'
               ' || platform.startsWith("linux-")))')

ENV_OLD = ('\t\t\t\t\tLANG: "en_US.UTF-8",\n\t\t\t\t\tTIINY_NODE_EXECUTABLE: executable,\n'
           '\t\t\t\t\tTIINY_INSTALL_DIR: installDir,\n')
ENV_NEW = ('\t\t\t\t\tLANG: "en_US.UTF-8",\n\t\t\t\t\t...globalThis.__m3AgentEnv?.(),\n'
           '\t\t\t\t\tTIINY_NODE_EXECUTABLE: executable,\n\t\t\t\t\tTIINY_INSTALL_DIR: installDir,\n')

SITES = [(PREFIX_OLD, PREFIX_NEW), (SELECT_OLD, SELECT_NEW), (HANDOFF_OLD, HANDOFF_NEW), (ENV_OLD, ENV_NEW)]


def prelude():
    table = {}
    for family, rows in RELEASES.items():
        for target, (name, size, sha) in rows.items():
            table.setdefault(family, {})[target] = {
                "kind": "archive", "filename": name, "version": RELEASE_VERSION[family],
                "url": RELEASE_URL[family] % (RELEASE_VERSION[family], name),
                "bytes": size, "sha256": sha}
    return ('globalThis.__m3LinuxArtifact=function(family,platform){const t=%s;'
            'const a=t[family]&&t[family][platform];return a?Object.freeze({...a}):void 0};\n'
            'globalThis.__m3AgentEnv=function(){if(process.platform!=="linux")return{};const o={};'
            'for(const k of ["DISPLAY","WAYLAND_DISPLAY","XAUTHORITY","XDG_RUNTIME_DIR",'
            '"DBUS_SESSION_BUS_ADDRESS","XDG_CURRENT_DESKTOP","XDG_SESSION_TYPE"]){'
            'const v=process.env[k];if(typeof v==="string"&&v&&!/[\\0\\r\\n]/.test(v))o[k]=v}return o};\n'
            % json.dumps(table, separators=(",", ":")))


def linux_files(main, ours):
    """The Linux lifecycles to add: {asset name: bytes} (nothing written)."""
    agents = os.path.join(main, "native-agents")
    out = {}
    for family, host in BORROW.items():
        base, mine = os.path.join(agents, family, host), os.path.join(ours, family, "linux")
        if not os.path.isfile(os.path.join(base, "manifest.json")):
            raise ValueError(f"missing {family}/{host}/manifest.json")
        files = {n: os.path.join(base, n) for n in os.listdir(base) if os.path.isfile(os.path.join(base, n))}
        files.update({n: os.path.join(mine, n) for n in os.listdir(mine)})  # ours win
        for name, src in sorted(files.items()):
            out[f"{family}/linux/{name}"] = open(src, "rb").read()
    return out


# Post-install inspection configs whose macOS entries also hold on Linux (same
# managed layout: ~/.opencode/bin, opencode-install.json): copied as "linux".
INSPECTION = ["opencode"]


def linux_inspection(main):
    """Inspection configs with Linux twins of the macOS entries: {asset name: (old bytes, new bytes)}."""
    out = {}
    for family in INSPECTION:
        name = f"inspection/{family}.json"
        raw = open(os.path.join(main, "native-agents", name), "rb").read()
        conf = json.loads(raw)
        for key in ("locations", "managedLayouts"):
            rows = conf.get(key) or []
            if not any(r.get("platform") == "linux" for r in rows):
                conf[key] = rows + [{**r, "platform": "linux"} for r in rows if r.get("platform") == "darwin"]
        out[name] = (raw, (json.dumps(conf, indent=2) + "\n").encode())
    return out


def sha(data):
    return hashlib.sha256(data).hexdigest()


def patch(s, files, inspections):
    """Return the patched index.js text, or raise ValueError naming the drifted anchor."""
    if MARK in s:
        return None
    pinned = [(f'\t{json.dumps(n)}: "{sha(a)}",\n', f'\t{json.dumps(n)}: "{sha(b)}",\n')
              for n, (a, b) in inspections.items()]
    for old, _ in SITES + pinned + [(DIGESTS_OLD, None)]:
        c = s.count(old)
        if c != 1:
            raise ValueError(f"anchor occurrences = {c} (expected 1) for {old.strip()[:60]!r}")
    for old, new in SITES + pinned:
        s = s.replace(old, new)
    rows = "".join(f'\t{json.dumps(k)}: "{sha(v)}",\n' for k, v in sorted(files.items()))
    s = s.replace(DIGESTS_OLD, DIGESTS_OLD + rows)
    return MARK + prelude() + s


# minified names differ between builds: matched by shape, (entry, app) captured
VISIBLE = re.compile(r'(\w+)\?\.availability!==`unsupported`&&\((\w+)\.platforms\.length===0\|\|'
                     r'\2\.platforms\.some\(\w+=>\w+\.name===`extension`\)\|\|!!\w+\(\2\.platforms,\w+\)\)')


def patch_store_page(renderer):
    """Return (path, patched text) of the one store chunk holding the Linux visibility rule."""
    hits = []
    for name in sorted(os.listdir(renderer)):
        if name.endswith(".js"):
            path = os.path.join(renderer, name)
            s = open(path, encoding="utf-8").read()
            n = len(VISIBLE.findall(s))
            if n:
                hits.append((path, s, n))
    if len(hits) != 1 or hits[0][2] != 1:
        raise ValueError(f"store visibility rule found {sum(h[2] for h in hits)} times (expected 1)")
    path, s, _ = hits[0]
    return path, VISIBLE.sub(lambda m: m.group(0)[:-1] + f"||{m.group(1)}?.availability===`available`)", s)


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__.strip().splitlines()[-1])
    main_dir, ours = sys.argv[1], sys.argv[2]
    index = os.path.join(main_dir, "index.js")
    s = open(index).read()
    if MARK in s:
        print("patch_agents_linux: already patched")
        return
    try:  # everything is computed and checked before anything is written
        page, page_text = patch_store_page(os.path.join(main_dir, "..", "renderer", "assets"))
        files = linux_files(main_dir, ours)
        inspections = linux_inspection(main_dir)
        out = patch(s, files, inspections)
    except (ValueError, OSError) as e:
        sys.exit(f"patch_agents_linux: {e} — bundle drifted, review manually")
    agents = os.path.join(main_dir, "native-agents")
    for name, data in list(files.items()) + [(n, b) for n, (_, b) in inspections.items()]:
        os.makedirs(os.path.dirname(os.path.join(agents, name)), exist_ok=True)
        open(os.path.join(agents, name), "wb").write(data)
    open(page, "w", encoding="utf-8").write(page_text)
    open(index, "w").write(out)
    print(f"patch_agents_linux: applied ({', '.join(BORROW)}; {len(files)} files approved; store page)")


if __name__ == "__main__":
    main()
