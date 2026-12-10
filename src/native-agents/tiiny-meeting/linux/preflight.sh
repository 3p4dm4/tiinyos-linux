#!/bin/sh
# tiinyos-linux: what the Linux install of Tiiny Meeting needs.
set -eu
test "$(uname -m)" = x86_64 || { echo 'Tiiny Meeting on Linux needs x86_64' >&2; exit 1; }
for tool in unzip tar; do
  command -v "$tool" >/dev/null 2>&1 || { echo "Tiiny Meeting needs $tool: sudo apt install $tool" >&2; exit 1; }
done
