#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${SPIDERMAN_PORT:-8765}"
BASE_URL="http://127.0.0.1:${PORT}/index.html"

ensure_server() {
  # Snap Firefox .gemini gibi gizli klasörlerdeki file:// yollarını engelleyebilir.
  # Yerel HTTP sunucusu ile bu kısıtlama tamamen aşılır.
  if ! python3 -c "import socket; s=socket.socket(); s.settimeout(0.3); s.connect(('127.0.0.1', ${PORT})); s.close()" 2>/dev/null; then
    setsid python3 -m http.server "${PORT}" --bind 127.0.0.1 --directory "${DIR}" </dev/null >/dev/null 2>&1 &
    # Sunucunun hazır olmasını kısa süre bekle
    for _ in $(seq 1 20); do
      if python3 -c "import socket; s=socket.socket(); s.settimeout(0.2); s.connect(('127.0.0.1', ${PORT})); s.close()" 2>/dev/null; then
        break
      fi
      sleep 0.1
    done
  fi
}

open_kiosk() {
  local target_url="$1"
  if command -v firefox >/dev/null 2>&1; then
    firefox --kiosk "$target_url" &
  elif command -v google-chrome >/dev/null 2>&1; then
    google-chrome --kiosk --app="$target_url" &
  elif command -v chromium >/dev/null 2>&1; then
    chromium --kiosk --app="$target_url" &
  else
    xdg-open "$target_url" &
  fi
}

case "${1:-preview}" in
  preview)
    ensure_server
    xdg-open "${BASE_URL}?mode=startup" &
    ;;
  startup)
    ensure_server
    open_kiosk "${BASE_URL}?mode=startup&hud=0"
    ;;
  shutdown-preview)
    ensure_server
    open_kiosk "${BASE_URL}?mode=shutdown&hud=0"
    ;;
  shutdown-pc)
    # Ekrana ağ atma animasyonunu tam ekran oynat, sonra PC'yi kapat
    ensure_server
    open_kiosk "${BASE_URL}?mode=shutdown&hud=0&autoclose=1"
    sleep 3.5
    systemctl poweroff
    ;;
  install-autostart)
    mkdir -p "$HOME/.config/autostart"
    cat > "$HOME/.config/autostart/spiderman-wallpaper-startup.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Spider-Man Startup Web Animation
Comment=PC açılırken Spider-Man ekrana ağ atar
Exec=${DIR}/launcher.sh startup
Hidden=false
NoDisplay=false
X-GNOME-Autostart-enabled=true
EOF
    echo "Açılış otomasyonu kuruldu: $HOME/.config/autostart/spiderman-wallpaper-startup.desktop"
    ;;
  *)
    echo "Kullanım: $0 {preview|startup|shutdown-preview|shutdown-pc|install-autostart}"
    exit 1
    ;;
esac
