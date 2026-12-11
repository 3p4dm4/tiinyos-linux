#!/bin/sh
# tiinyos-linux: what the Hermes AppImage needs (Nous Research's own
# requirements): x86_64, glibc 2.35 or newer, FUSE to mount the AppImage.
set -eu
test "$(uname -m)" = x86_64 || { echo 'This Hermes package is for x86_64 Linux' >&2; exit 1; }
glibc=$(getconf GNU_LIBC_VERSION 2>/dev/null | awk '{print $2}')
major=${glibc%%.*}; minor=${glibc#*.}; minor=${minor%%.*}
if test -z "$glibc" || test "$major" -lt 2 || { test "$major" -eq 2 && test "$minor" -lt 35; }; then
  echo "Hermes requires glibc 2.35 or newer (Ubuntu 22.04, Debian 12); found ${glibc:-none}" >&2
  exit 1
fi
for lib in /usr/lib/x86_64-linux-gnu/libfuse.so.2 /usr/lib64/libfuse.so.2 /lib/x86_64-linux-gnu/libfuse.so.2 /usr/lib/libfuse.so.2; do
  test -e "$lib" && exit 0
done
echo 'Hermes needs FUSE to start: install libfuse2 (sudo apt install libfuse2t64, or libfuse2) and try again.' >&2
exit 1
