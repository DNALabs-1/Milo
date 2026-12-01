#!/bin/bash
# Double-click to start Jarvis on a Mac.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1 || ! node -e "process.exit(+process.versions.node.split('.')[0] < 22 ? 1 : 0)"; then
  echo "Jarvis needs Node.js version 22 or newer."
  echo "Download it from https://nodejs.org (the LTS button), install it, then double-click this file again."
  open "https://nodejs.org" 2>/dev/null
  read -n 1 -s -r -p "Press any key to close."
  exit 1
fi
echo "Starting Jarvis... Keep this window open while you use it."
node server.js --open
read -n 1 -s -r -p "Jarvis stopped. Press any key to close."
