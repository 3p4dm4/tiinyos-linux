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
