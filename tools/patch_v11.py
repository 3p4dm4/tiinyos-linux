#!/usr/bin/env python3
"""M3 — all main-process patches for the TiinyOS 1.1.0 bundle (dist/main/index.js).

1.1.0 rewrote the desktop app: the 1.0.3 patches (patch_main, patch_ball_blur,
patch_ball_click, patch_skip_taskbar, patch_activity) find none of their
anchors. What each one did, in 1.1.0 (observed 2026-11-27 on the 1.1.0 code):

* ball click-through on Linux (patch_ball_click): done by 1.1.0 itself
  (updateBallInputShape: the ball window is shaped to the ball) -> not ported.
* panel closing on blur (patch_ball_blur): 1.1.0 hides the panel only on its
  own window's blur, no app-wide listener -> not ported.
* tray items Device + Control Panel (patch_main): src/m3_tray.js extends the
  menu right before 1.1.0 hands it to the tray.
* activity indicator (patch_activity): capture the tray at construction and
  the ball window, start src/m3_activity.js.
* taskbar entries on Linux/X11 (patch_skip_taskbar): same wmctrl helper, on
  the ball and the panel windows.
* Linux has no native `local-log-files.node` (Windows/macOS only) and 1.1.0
  refuses to start without it: its three loads point to src/m3_logfiles.js on
  Linux (two of them are Tiiny test-fixture paths, patched for consistency).
* device key for the extras: after sign-in the app hands the device auth key
  to the PC service (synchronize -> POST /account/update_auth_key, on every
  reconnect). The same key is kept in memory for src/m3_device.js
  (globalThis.__m3AuthKey), so the extras work with only the app signed in —
  without it every device endpoint they use answers 401 unless the `tiiny`
  CLI is also logged in. Never written to disk or logged.
* web agents in their own window: the store's "Open" hands a running web
  agent's URL to the system browser (on every OS). It now asks
  globalThis.__m3OpenWebAgent (src/m3_agents.js) first, which opens our app
  window when "Open web agents in their own window" is on and answers false
  otherwise, so the browser stays the default.

Idempotent (marker at the top); fails loudly if an anchor is not unique, so a
future upstream release is reported, never half-patched.
"""
import sys

F = sys.argv[1] if len(sys.argv) > 1 else "dist/main/index.js"
MARK = "/*M3-V11*/"

SKIPTB = ('globalThis.__m3SkipTb=function(w){if(process.platform!=="linux"||!w)return;'
          'const cp=require("child_process");'
          'const f=()=>{try{if(w.isDestroyed()||!w.isVisible())return;'
          'const id="0x"+w.getNativeWindowHandle().readUInt32LE(0).toString(16);'
          'cp.execFile("wmctrl",["-i","-r",id,"-b","add,skip_taskbar"],e=>{if(e&&!globalThis.__m3SkipTbWarned){globalThis.__m3SkipTbWarned=1;'
          'console.log("[M3-skiptb] wmctrl failed (install wmctrl to hide panels from the taskbar):",e.message)}})}catch(e){}};'
          'w.on("show",()=>{f();setTimeout(f,150);setTimeout(f,600)});setTimeout(f,1000)};\n')

LOGFILES_OLD = '(0, node_path.join)(__dirname, "local-log-files.node")'
LOGFILES_NEW = ('(0, node_path.join)(__dirname, process.platform === "linux" '
                '? "m3_logfiles.js" : "local-log-files.node")')

SYNC_OLD = ('\t\tasync synchronize(session, signal) {\n\t\t\ttry {\n'
            '\t\t\t\tconst result = await json("pc", "/account/update_auth_key", signal, {')
SYNC_NEW = ('\t\tasync synchronize(session, signal) {\n'
            '\t\t\ttry { if (typeof session?.authKey === "string" && session.authKey) '
            'globalThis.__m3AuthKey = session.authKey; } catch {}\n'
            '\t\t\ttry {\n'
            '\t\t\t\tconst result = await json("pc", "/account/update_auth_key", signal, {')

OPEN_OLD = '\t\t\t\t\t\tconst opened = await options.openExternal(url, allowed);\n'
OPEN_NEW = ('\t\t\t\t\t\tconst opened = (globalThis.__m3OpenWebAgent && await globalThis.__m3OpenWebAgent(url, options.catalogId)'
            '.catch((e) => { console.error("[M3] web agent window:", e); return false; }))'
            ' || await options.openExternal(url, allowed);\n')

# (anchor, replacement, expected occurrences)
SITES = [
    # tray constructed: keep it, start the activity indicator (+ e2e hook)
    ('\t\ttray.setToolTip(applicationName);\n',
     '\t\ttray.setToolTip(applicationName);\n'
     '\t\tglobalThis.__m3Tray = tray;\n'
     '\t\tsetTimeout(() => { try { require("./m3_activity").start(globalThis.__m3Tray); }'
     ' catch (e) { console.error("[M3] activity:", e); } }, 4000);\n'
     '\t\tif (process.env.M3_OPEN_DEVICE) setTimeout(() => { try { require("./m3_performance").open(); }'
     ' catch (e) { console.error("[M3] open device window:", e); } }, 5000);\n', 1),
    # tray menu built, not yet handed to the tray: add Device + Control Panel
    ('\t\tif (platform === "darwin") {\n\t\t\treplacement.on("menu-will-show", onTrayPopupShow);',
     '\t\ttry { require("./m3_tray").extend(replacement); } catch (e) { console.error("[M3] tray items:", e); }\n'
     '\t\tif (platform === "darwin") {\n\t\t\treplacement.on("menu-will-show", onTrayPopupShow);', 1),
    # ball window created: activity badge target + taskbar fix
    ('\twindow.once("ready-to-show", onReady);\n\twindow.loadURL(options.floatingEntry);',
     '\tglobalThis.__m3Ball = window;\n\tglobalThis.__m3SkipTb?.(window);\n'
     '\twindow.once("ready-to-show", onReady);\n\twindow.loadURL(options.floatingEntry);', 1),
    # panel window created: taskbar fix
    ('\tcaptureReadiness(window);\n',
     '\tcaptureReadiness(window);\n\tglobalThis.__m3SkipTb?.(window);\n', 1),
    (LOGFILES_OLD, LOGFILES_NEW, 3),
    # device key handed to the PC service: keep it in memory for the extras
    (SYNC_OLD, SYNC_NEW, 1),
    # store "Open" of a running web agent: our own window when the user chose
    # it (src/m3_agents.js answers false otherwise), else the system browser
    (OPEN_OLD, OPEN_NEW, 1),
]


def patch(s):
    """Return the patched text, or raise ValueError naming the drifted anchor."""
    if s.startswith(MARK):
        return None
    for old, _, n in SITES:
        c = s.count(old)
        if c != n:
            raise ValueError(f"anchor occurrences = {c} (expected {n}) for {old.strip()[:60]!r}")
    for old, new, _ in SITES:
        s = s.replace(old, new)
    return MARK + SKIPTB + s


def main():
    s = open(F).read()
    try:
        out = patch(s)
    except ValueError as e:
        sys.exit(f"patch_v11: {e} — bundle drifted, review manually")
    if out is None:
        print("patch_v11: already patched")
        return
    open(F, "w").write(out)
    print(f"patch_v11: applied ({len(SITES)} sites: tray items, activity, ball, panel, log files, device key, web agent window)")


if __name__ == "__main__":
    main()
