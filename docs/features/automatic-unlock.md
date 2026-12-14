# Automatic unlock after a restart

> **The Pocket unlocks itself after it restarts, so you do not type its password every time.**

`New in 0.7.0` · since 0.7.0 · for people whose Pocket restarts often (power cuts, updates) or runs unattended; TiinyOS 1.1 only

<p align="center"><img src="../assets/guide/unlock-window.png" alt="The Unlock Pocket automatically window: a password field, Cancel and Save" width="460"/></p>

<!-- image wanted: the tray menu with "Unlock Pocket automatically" ticked -->

## Why it is useful

- Every time the Pocket restarts, it locks its data. Until someone types the password, the models and every device page answer nothing.
- With this on, the Pocket is usable again a few seconds after it comes back, with nobody at the keyboard.
- Together with [power-cut care](power-cut-care.md), the Pocket recovers from a power cut fully on its own: it unlocks, then your models are loaded back.

## How to use it

It is off by default.

1. In the tray, tick **Unlock Pocket automatically**.
2. The first time, a small window asks for the Pocket password. If the Pocket is locked right then, the password is checked by unlocking it.
3. That is all. To undo it, choose **Forget Pocket password** in the tray: the password is deleted and the feature switches off.

`./setup.sh` also asks once: *Unlock the Pocket automatically after it restarts? [y/N]*. It records only your answer; the password is asked later, in the window, never in the terminal.

What it does while TiinyOS runs:

- It reads the Pocket's lock state at start and every 30 seconds. That read needs no password.
- When the Pocket stops answering, as it does while restarting, it looks every 10 seconds for 2 minutes, then backs off up to 5 minutes.
- Only when the Pocket asks to be unlocked does it send the saved password, once per lock.
- A wrong password is never retried, not even after an app restart. The tray shows **Pocket unlock failed: check the password**, which opens the window to type it again.

Where the password is kept:

- Encrypted with your system keyring (GNOME Keyring, KWallet) through Electron `safeStorage`, in `~/.config/tiinyos-linux/unlock.bin`, mode 0600.
- Without a system keyring it is not saved at all, and the window says why.
- It never goes to logs, the command line or the environment.

## What was verified

| What | How | When | Result |
|---|---|---|---|
| Unlock after a real restart | a real Pocket over USB, restarted twice by hand; test copy of TiinyOS 1.1.2, GNOME keyring (TEST_REPORT, *0.7.0 features on a real Pocket*) | 2026-12-14 | unlocked by itself both times: 71 s (restart 1, before the faster looks), then 14 s (restart 2: locked 15:05:53, password sent once 15:05:58, unlocked 15:06:07) |
| Sign-in kept afterwards | the real TiinyOS install and the `tiiny` CLI after the unlock | 2026-12-14 | TiinyOS restored its saved sign-in without asking the password; `tiiny ls` worked |
| Off by default, one POST per lock, never retries a wrong password | `tests/js/unlock.test.js` against the simulated Pocket (`tests/fake_pocket.py`) | 0.7.0 | passes |
| Restart timing (10 s for 2 min, then back off to 5 min) | `tests/js/unlock.test.js` | 0.7.0 | passes |
| No keyring, nothing saved; file 0600, encrypted bytes only | `tests/js/unlock.test.js` | 0.7.0 | passes |
| Tray checkbox and *Forget Pocket password* | `tests/js/unlock.test.js` | 0.7.0 | passes |

**Not verified yet:** a wrong password on a real Pocket (simulated Pocket only), KWallet as the keyring, TiinyOS 1.0.3 (not supported by this feature).

## Show it in a demo

1. Before the visitor arrives: tick **Unlock Pocket automatically** and save the password.
2. Show **Device › Status**: the Pocket answers.
3. Restart the Pocket (or pull its power, with **Device › Power › Power on automatically** ticked).
4. Wait with the visitor: the Pocket comes back locked and is unlocked within about 30 seconds of answering again, with no password typed. Device › Status shows live numbers again.
5. Point at the tray: **Forget Pocket password** is there to undo it.

Never type the password on a screen the public can see. Set it up before the booth opens.

## Limits

- TiinyOS 1.1 only.
- TiinyOS must be running on this PC. With the PC off or the app closed, the Pocket stays locked.
- It can take up to about 30 seconds after the Pocket answers again, when the restart falls between two looks.
- It needs a system keyring. Without one the password is not saved and the feature cannot work.
- Trade-off: with this on, anyone who can use your unlocked Linux session can get the Pocket unlocked after a restart. Leave it off if that is not what you want.
- A wrong password stops it until you save the right one.
- `./install.sh --uninstall` keeps the saved password; `--purge` deletes it.

## More

- Evidence: [TEST_REPORT.md, 0.7.0 features on a real Pocket](../TEST_REPORT.md#070-features-on-a-real-pocket--2026-12-14)
- Works with: [Recovers after a power cut](power-cut-care.md), guide page [Device › Power](../guide/device-power.md)
- Changelog: [Unreleased](../../CHANGELOG.md)
- Source: [`src/m3_unlock.js`](../../src/m3_unlock.js), [`src/unlock.html`](../../src/unlock.html), [`setup.sh`](../../setup.sh)
- Tests: [`tests/js/unlock.test.js`](../../tests/js/unlock.test.js), [`tests/fake_pocket.py`](../../tests/fake_pocket.py)
