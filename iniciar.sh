#!/data/data/com.termux/files/usr/bin/bash
# Mantiene el bot encendido y actualizado: antes de cada arranque descarga los cambios de GitHub
cd "$(dirname "$0")"
termux-wake-lock 2>/dev/null
# Mantiene los atajos al día
sed -i '/alias respuestas=/d' ~/.bashrc 2>/dev/null
echo "alias respuestas='node ~/bot-ventas/ver-respuestas.js'" >> ~/.bashrc
while true; do
  if git pull --ff-only -q 2>/dev/null; then
    echo "⬇️  Bot actualizado ($(git log -1 --format=%cd --date=format:'%d/%m %H:%M'))"
  else
    echo "⚠️  No se pudo buscar actualizaciones (sin internet). Sigo con la versión actual."
  fi
  # Reinstala dependencias solo si cambiaron
  HASH=$(md5sum package.json | cut -d' ' -f1)
  if [ ! -d node_modules ] || [ "$HASH" != "$(cat .deps-hash 2>/dev/null)" ]; then
    echo "📦 Instalando dependencias..."
    npm install --no-audit --no-fund >/dev/null 2>&1 && echo "$HASH" > .deps-hash
  fi
  node bot.js
  echo "🔁 Reiniciando en 15 segundos... (Ctrl+C para salir)"
  sleep 15
done
