#!/bin/bash
# Installs Ember and the neon status bar for Claude Code. Keeps a backup of what it changes.
set -e
here="$(cd "$(dirname "$0")" && pwd)"
conf="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
command -v claude >/dev/null || { echo "Claude Code is not installed."; exit 1; }
command -v python3 >/dev/null || { echo "python3 is not installed."; exit 1; }
command -v pw-play >/dev/null || echo "Note: pw-play was not found, so there will be no sound. The rest works."

mkdir -p "$conf"
stamp="$(date +%F-%H%M%S)"
for f in settings.json statusline.py; do
  if [ -f "$conf/$f" ]; then cp "$conf/$f" "$conf/$f.bak-$stamp"; echo "Backup: $conf/$f.bak-$stamp"; fi
done

python3 - "$conf" <<'PY'
import json, os, shlex, sys
conf = sys.argv[1]
path = os.path.join(conf, "settings.json")
settings = json.load(open(path)) if os.path.exists(path) else {}
settings["statusLine"] = {"type": "command", "command": "python3 " + shlex.quote(os.path.join(conf, "statusline.py"))}
with open(path + ".tmp", "w") as f:
    json.dump(settings, f, indent=2, ensure_ascii=False)
os.replace(path + ".tmp", os.path.realpath(path))
PY
cp "$here/statusline.py" "$conf/statusline.py"
claude plugin marketplace add "$here"
claude plugin install ember@my-mods --scope user
echo
echo "Done. Start a new Claude Code session, or type /reload-plugins in an open one."
echo "Keep this folder where it is: Claude Code reads Ember from $here"
