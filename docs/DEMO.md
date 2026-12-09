# Booth demo script

A script for someone who has never seen this project, to run a demo of the
TiinyOS Linux port at a booth. Plain steps, in order.

## What you need

- An x86-64 laptop with Ubuntu 24.04 (or a derivative) desktop.
- An X11 session is preferred (XWayland works too).
- Internet for the first setup (about 1 GB to download).
- A Tiiny Pocket and the account password for it.
- A USB-C cable.
- `sudo` on the laptop (setup writes device names to `/etc/hosts`).
- A spare power strip or switch, for the power-cut moment.

## Setup (once, about 15–20 minutes)

From a terminal:

```bash
sudo apt install git          # only if git is missing
git clone https://github.com/3p4dm4/tiinyos-linux
cd tiinyos-linux
./setup.sh
```

`setup.sh` downloads the official bundle and Electron, writes the device names
to `/etc/hosts` (one password prompt), and applies the feature pack.

- If it says `cargo` is missing, install Rust from https://rustup.rs , then run
  `./setup.sh` again.
- If the Pocket is on Wi-Fi, not USB, add `--ip <address>` (the address the
  Tiiny app or your router shows). Over USB it is found by itself.

Then launch the app:

```bash
~/.local/tiinyos-clone/launch.sh     # or the "TiinyOS" desktop icon
```

Sign in with the Pocket's account password.

Last setup check: open **Device › Connection › Check connection**. It should be
all green. If a name is missing, see "If something goes wrong" below.

## Before doors open (2-minute checklist)

- [ ] Pocket plugged in and answering (Device › Status shows live numbers).
- [ ] A chat model is loaded (Device › Status › models in memory).
- [ ] Device › Power: **"switch on by itself after a power cut" is ON** — without it the
      Pocket stays off after the power-cut moment and the demo stops there.
- [ ] Device › Power is set to restore the "Keep loaded" models.
- [ ] The power-cut moment was rehearsed once today, with a stopwatch: the Pocket has to
      boot and unlock its data before the models come back, so know how long it takes
      on this device and fill the wait with beat 4.
- [ ] The Floating Ball is visible on screen.
- [ ] If you will show an agent-store web app: Device › Connection › Check connection, and press **Apply** under *Device names in /etc/hosts* if it lists missing app names; check that tray › Agent apps shows it with a ● (running).

## The 5-minute demo

Say the line in quotes; the rest is what the visitor sees.

1. **"This is the official Tiiny app, running on Linux."** Open the chat, pick
   a model on the Pocket, send a message. The visitor sees the real app and a
   reply from the device.
2. **Watch the Floating Ball.** While the model generates, the dot on the ball
   turns orange and pulses. Hover it: the tooltip reads "Working · NPU nn%".
3. **Open the Device window** (tray › Device). Show live CPU, RAM and NPU, and
   the models in memory. Run **Benchmark** on one model; the visitor sees
   tokens per second.
4. **Open the Usage tab.** Tokens per day and per app, as a chart and a table.
5. **The power-cut moment.** Unplug the Pocket's power, count a few seconds,
   plug it back. Device › Status shows the outage; the models reload one by one
   on their own. Say: "after a cut it puts its own models back."
6. **(Optional)** Open the agent store in the app, or the Control Panel window
   from the tray. If an agent web app is running on the Pocket (Odysseus,
   OpenHands, n8n, …): **tray › Agent apps › that app** — it opens in its own
   window, no browser around it. A stopped app offers **Start**: the Pocket
   starts it (a few seconds) and the window opens it. Stop it afterwards from
   the agent store if memory is tight.

## If something goes wrong

| Symptom | Fix |
|---|---|
| Login fails, names missing | Run `tools/setup_hosts.sh` again (or `./setup.sh --ip <address>` for Wi-Fi). |
| App does not see the device | Run `~/.local/tiinyos-clone/launch.sh` again; check `~/.local/tiinyos-clone/logs/launch.log`. |
| Floating Ball shows in the taskbar | `sudo apt install wmctrl`, then restart the app. |
| App crashes on start | The launcher falls back to `--disable-gpu` on its own (README › Known issues). |
| Undo everything | `./install.sh --uninstall`. |

More symptoms and fixes: [TROUBLESHOOTING.md](TROUBLESHOOTING.md).

## Contact

Open an issue on GitHub.
