# Device › Usage

What the Pocket did, week by week: how many tokens, with which models, and for
which apps. It answers "who is using the device, and how much?"

![Device › Usage: week totals, a stacked chart of tokens per day by model, the By model table and the By app table](../assets/guide/device-usage.png)

## What you see

**Week navigation**: **This week**, **Previous week** and **Next week** (disabled
when it would be in the future).

**Week totals**: tokens, prompt tokens, completion tokens, requests, and the
busiest day of the week.

**Tokens per day by model**: one stacked column per day, Monday to Sunday, one
color per model. A model keeps its color from week to week, so weeks can be
compared by eye. **Table view of the chart** opens the same numbers as a table.

**By model**: the top models of the week, sorted by total: prompt, completion,
total, share of the week, requests, and tokens per request.

**By app**: tokens per app, with a column for each of the top models. The
TiinyOS app names itself; requests without that name, such as agents and other
API clients, are counted as **API clients (default)**.

## What you can do

- Move between weeks with **Previous week**, **Next week** and **This week**.
- Open **Table view of the chart** to read the exact daily numbers (also what a
  screen reader reads instead of the chart).

## Why it helps

- See which model does the work, and which app or agent sends it.
- *Tokens per request* shows which models get the heavy requests (a transcription
  or an image costs far more than a chat reply).
- The busiest day and the weekly totals show how the device is really used.

## Good to know

- The numbers come from the Pocket. When it cannot be read the tab says why;
  it never shows invented numbers.
- The device reports apps as totals, not per day, so **By app** has no daily
  breakdown.
