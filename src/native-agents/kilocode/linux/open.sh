#!/bin/sh
# tiinyos-linux: open the KiloCode extension page in the editor (Linux
# counterpart of Tiiny's extension/open.sh, which uses macOS `open`).
set -eu
extension_id=$(ELECTRON_RUN_AS_NODE=1 "${TIINY_NODE_EXECUTABLE:-node}" -e "const h=JSON.parse(process.env.TIINY_INTEGRATION_HANDOFF||'null'); process.stdout.write(String(h?.extension_id||''))")
test -n "$extension_id" || { echo 'VS Code handoff extension_id is unavailable' >&2; exit 1; }
cli="$(sh "$(dirname "$0")/find-editor.sh" | head -n 1)"
if test -z "$cli"; then
  echo 'KiloCode requires VS Code, VS Code Insiders, or Cursor. Install one of them and try again.' >&2
  exit 2
fi
case "$(basename "$cli")" in
  code-insiders) scheme=vscode-insiders ;;
  cursor) scheme=cursor ;;
  *) scheme=vscode ;;
esac
cd "$HOME"
setsid "$cli" --open-url "$scheme:extension/$extension_id" </dev/null >/dev/null 2>&1 &
exit 0
