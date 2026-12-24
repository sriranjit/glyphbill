#!/bin/bash
set -e

# Register 'glyphbill' command in /usr/bin
if [ -x /opt/GlyphBill/glyphbill ]; then
  ln -sf /opt/GlyphBill/glyphbill /usr/bin/glyphbill 2>/dev/null || true
fi

# Refresh desktop & icon caches quietly
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database -q /usr/share/applications 2>/dev/null || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor 2>/dev/null || true
fi

exit 0
