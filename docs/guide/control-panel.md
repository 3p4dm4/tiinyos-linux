# Control Panel window

The [Tiiny Control Panel](https://github.com/0xStian/tiiny-control-panel) is a
community project by **0xStian** (MIT licence): chat, models, projects, studio,
device settings and more, for the Tiiny Pocket. It normally runs in a web
browser; here the tray opens it in a window of its own, already signed in.

**It is not part of this repository.** This project only downloads the version
tested with it and opens it. Its features, fixes and issues belong to
[its own repository](https://github.com/0xStian/tiiny-control-panel). Please
credit 0xStian when you show it.

![The Control Panel by 0xStian in its own window, on its Models page](../assets/control-panel.png)

## What you see

The Control Panel itself, in a window titled
"Control Panel — community, by 0xStian". What it contains is up to its author;
the screenshot shows its Models page.

## What you can do

- Open it from **tray › Control Panel** (or the *Tiiny Control Panel* entry in
  the applications menu).
- Install or refresh it: `./fetch_control_panel.sh` installs the tested version;
  `./fetch_control_panel.sh --latest` takes the newest one from its author
  (not tested here). The script says whether the installed copy is the tested one.
- Some Device window tabs link to it for what they do not cover yet: firmware
  updates and backups (Power), Wi-Fi setup (Connection).

## Why it helps

- A rich community tool one click away, with no browser tab and no separate sign-in.
- The pinned version means a new machine never runs third-party code nobody has tried with this project.

## Good to know

- It is optional: `setup.sh --no-control-panel` skips it.
- It is pure Python 3 on its side, with no dependencies to install.
- Installed in `~/.local/share/tiinyos-linux/control-panel`.
