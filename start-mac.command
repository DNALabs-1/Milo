#!/bin/bash
# Double-click to start Milo on a Mac.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1 || ! node -e "process.exit(+process.versions.node.split('.')[0] < 22 ? 1 : 0)"; then
  echo ""
  echo "  Milo needs Node.js (free) to run, version 22 or newer."
  echo "  Opening the download page now: click the LTS button, install it,"
  echo "  then double-click start-mac.command again."
  echo ""
  open "https://nodejs.org/en/download" 2>/dev/null
  read -n 1 -s -r -p "  Press any key to close."
  exit 1
fi
echo "Starting Milo... Keep this window open while you use it."
export MILO_LAUNCHER=loop
node server.js --open
# Milo exits with 75 after installing an update: start the new version.
while [ $? -eq 75 ]; do node server.js; done
read -n 1 -s -r -p "Milo stopped. Press any key to close."
