# Device › Connection

The TiinyOS app talks to the Pocket through fixed names (`api.tiiny`,
`auth.api.tiiny` and twelve more), and each agent app has a name of its own.
On Linux those names live in `/etc/hosts`. This tab writes them for you, and
checks every name in one click.

![Device › Connection: the /etc/hosts status (14 of 14 device names, 1 of 3 agent apps), its buttons, and the connection check table where every name answers](../assets/guide/device-connection.png)

## What you see

**Device names in /etc/hosts**:
- whether the block managed by this app is in `/etc/hosts`, and its address;
- how many of the 14 device names, and of the agent apps installed on the
  Pocket, point at it;
- how many lines you added by hand: counted, never changed;
- the address **Apply** would use, and how it was found (on the USB link, or
  typed). If the Pocket moved to another address, it says so.

**Connection check**: one row per name: the address it resolves to, whether it
answers (any HTTP answer counts, even 404: it means the right machine replied),
and what to do when it does not. Agent apps that are installed but stopped show
as *Not running*, which is not a fault.

## What you can do

- **Preview change**: shows the exact lines **Apply** would add or remove.
  Nothing is written.
- **Apply**: writes or updates the block. The password is asked once, in the
  desktop's own dialog. The connection check then runs again by itself.
- **Change IP…**: when the Pocket is on Wi-Fi, type the address the Tiiny app
  or your router shows into **Pocket address**, then **Use**. **Find on USB**
  goes back to finding the Pocket on the cable.
- **Remove block**: asks first, then removes the block. Your own lines stay.
- **Check connection**: checks every name now.
- **Copy**: copies the line to add by hand, for a machine where the app cannot
  write `/etc/hosts`.
- **Open in Control Panel** (Wi-Fi setup): puts the Pocket on your Wi-Fi.

## Why it helps

- Without these names the TiinyOS sign-in fails; with this tab nobody needs a
  terminal to fix it.
- You see what will change before it changes, and your own lines are never touched.
- One click tells you which name is wrong and what to do about it.

## Good to know

- The block sits between the markers
  `# BEGIN tiinyos-linux api names` and `# END tiinyos-linux api names`; it is
  added at the end of `/etc/hosts` the first time and replaced in place after that.
- Uninstalling the feature pack removes the block too.
- The same tool works from a terminal: `tools/setup_hosts.sh` (`--status`,
  `--dry-run`, `--remove`). Details in [network.md](../network.md).
