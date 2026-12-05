#!/usr/bin/env bash
# Puts Milo in your apps menu (no admin password needed), then opens it.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/milo/launcher"
mkdir -p "$DEST" "$HOME/.local/share/applications" "$HOME/.local/share/icons/hicolor/512x512/apps"
rm -rf "$DEST.new" && cp -R "$HERE" "$DEST.new" && rm -rf "$DEST" && mv "$DEST.new" "$DEST"
chmod +x "$DEST/milo" "$DEST/install.sh"
cp "$HERE/milo.png" "$HOME/.local/share/icons/hicolor/512x512/apps/milo.png" 2>/dev/null || true
cat > "$HOME/.local/share/applications/milo.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=Milo
Comment=Every AI, one launch pad
Exec="$DEST/milo"
Icon=milo
Terminal=false
Categories=Utility;Development;
StartupWMClass=Milo
DESK
command -v update-desktop-database >/dev/null && update-desktop-database "$HOME/.local/share/applications" >/dev/null 2>&1 || true
echo "Milo is in your apps menu. Opening it now…"
exec "$DEST/milo"
