# Device network

The TiinyOS client resolves a fixed set of hostnames to the Pocket's USB
network address. The vendor's official client does this internally; in the
Linux clone we point them at the device via `/etc/hosts`.

## Automatic: `tools/setup_hosts.sh`

```bash
tools/setup_hosts.sh                      # finds the Pocket on the USB link
tools/setup_hosts.sh --ip 172.23.6.165    # Wi-Fi: the IP the Tiiny app / router shows
tools/setup_hosts.sh --dry-run            # show the diff, write nothing
tools/setup_hosts.sh --remove             # take the block back out
```

It writes the lines below into a marked block (`# BEGIN tiinyos-linux api names`),
so running it again replaces them and `--remove` deletes them; no line outside the
block is ever edited, and names you pinned by hand are left alone. `setup.sh` runs
it as step 3 and `install.sh --uninstall` undoes it.

## Managing it from the app: Device › Connection

The **Device names in /etc/hosts** section, at the top of the Connection tab, runs
the same script (the copy `install.sh` puts in `~/.local/share/tiinyos-linux/`):

- **Status:** whether the managed block is there and which address it uses, how
  many of the 14 device names and of the agent-app names resolve to the Pocket, and
  how many lines you added by hand (counted, never changed). If the Pocket moved
  to another address, it says so.
- **Preview change:** the exact lines Apply would add or remove. Nothing is written.
- **Apply:** writes or updates the block. Your password is asked once, in the
  desktop's own dialog (pkexec). The connection check then runs again by itself.
- **Change IP…:** for Wi-Fi, type the address the Tiiny app or your router shows.
  **Find on USB** goes back to finding the Pocket on the cable.
- **Remove block:** asks for confirmation, then takes the block out. Lines you
  added by hand stay.

`tools/setup_hosts.sh --status` prints the same status as one JSON line.

## What changes in /etc/hosts

Only this block, appended at the end the first time and replaced in place after:

```
# BEGIN tiinyos-linux api names (managed by tools/setup_hosts.sh)
172.23.6.165 api.tiiny auth.api.tiiny wifi.api.tiiny … backup.managed.tiiny
172.23.6.165 agent-services.api.tiiny hardware-upgrade.api.tiiny anthropic.api.tiiny ollama.api.tiiny
172.23.6.165 n8n.agent.tiiny.local odysseus.agent.tiiny.local …
# END tiinyos-linux api names
```

- Lines 1–2: the 14 names the TiinyOS app uses (full list in *Manual* below).
- Line 3, only when there is something to put on it: one `<id>.agent.tiiny.local`
  name per agent-store web app installed on the Pocket. The list comes from the
  Pocket after sign-in: the Connection check writes it to
  `~/.config/tiinyos-linux/agent-hosts`, and the script reads it from there
  ([agent-store.md](agent-store.md)).
- Everything outside the BEGIN/END markers is left exactly as it was.

To undo it: **Remove block** in the app, `tools/setup_hosts.sh --remove`, or
`./install.sh --uninstall` (which also restores the original app).

## Manual

Find the device IP (interface created when you plug the Pocket in, usually
`usb0`/`usb1` — run `ip addr` right after connecting):

```
ip -brief addr show dev usb0
```

Then add to `/etc/hosts` (replace the IP with yours):

```
172.23.6.165 api.tiiny auth.api.tiiny wifi.api.tiiny kb.api.tiiny chat-history.api.tiiny tts.api.tiiny p8800.api.tiiny openai.api.tiiny connector.api.tiiny backup.managed.tiiny
172.23.6.165 agent-services.api.tiiny hardware-upgrade.api.tiiny anthropic.api.tiiny ollama.api.tiiny
```

Two lines only because some lines get long; one line is fine too.

Verify: `curl -s -m 3 http://api.tiiny/` should answer from the device.

Notes

- The IP is whatever the device hands out on the USB link; it can differ per
  machine/distro. It is local to your machine — nothing leaves it.
- Cloud features (model store downloads, account) still go through Tiiny's
  public cloud over the normal interface; only the device API hostnames above
  are pinned.
