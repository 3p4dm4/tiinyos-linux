# Device › Power

What happens after a power cut. A Pocket that loses power comes back with
nothing in memory; this tab decides whether it switches on by itself and which
models this PC loads back for you.

![Device › Power: "Power on automatically" checked, the three reload choices, and the Keep loaded table](../assets/guide/device-power.png)

## What you see

**When power returns** has two parts:

- **Power on automatically**: a setting stored on the Pocket. On: after a cut
  it switches on as soon as power is back. Off: it stays off until its button is
  pressed. It takes effect at the next cut.
- **Reload missing models from this PC**, one choice:
  - **Nothing**: no models are reloaded after an outage;
  - **Models marked Keep loaded**: only those, and only the ones missing when
    the device answers again, in the order they were last loaded;
  - **Everything that was in memory**: what the last reading before the
    outage showed in memory (the label says how many).

**Keep loaded**: every installed model, whether it is in memory now, and a
**Keep loaded** checkbox. The order is the order they were last loaded.

**Restore in progress**: during a restore, each model with its state, and **Stop**.

**Outages seen from this PC**: the last 30 days: when the device stopped
answering, when it answered again, how long it was away, what was in memory
before, what came back on its own and what the restore did.

## What you can do

- Tick **Power on automatically** so the Pocket recovers without anyone
  pressing its button. This is what the booth demo needs.
- Pick the reload choice, and tick **Keep loaded** for the models that matter
  (for example the chat model your app uses).
- **Stop** a restore that is running.
- **Open in Control Panel** for firmware updates and backups.

## Why it helps

- After a cut the device is ready again on its own, with the models you use.
- Models come back one at a time, and the restore never unloads anything to
  make room: a model that no longer fits is reported, not forced in.
- The outage history tells you whether the Pocket's power is reliable.
- Demo moment: unplug the Pocket's power, plug it back, and watch the models
  return by themselves (Status shows them loading).

## Good to know

- The reload is done by this PC: the TiinyOS app or the *Tiiny Device* window
  must be open. If both run, only one of them restores.
- The Pocket may bring a model back on its own after a restart; the restore
  loads only what is still missing.
- The restore is covered by automated tests against a simulated Pocket, but it
  has not been timed on a real one yet: rehearse it once before showing it.
- Settings and the outage journal are kept in `~/.config/tiinyos-linux/`.
