#!/data/data/com.termux/files/usr/bin/bash
# Instalación única del bot de ventas
cd "$(dirname "$0")"
chmod +x iniciar.sh

# Trae la sesión de WhatsApp y el registro de la versión anterior (para no vincular de nuevo ni repetir mensajes)
if [ -d ~/bot-lavaderos ]; then
  for f in .sesion enviados.json respuestas.json mi-numero.txt; do
    [ -e ~/bot-lavaderos/$f ] && [ ! -e ./$f ] && cp -r ~/bot-lavaderos/$f ./ && echo "↪️  Traído $f"
  done
  rm -f ~/.termux/boot/bot-lavaderos.sh
fi

# Arranque automático al reiniciar el celular (requiere la app Termux:Boot)
mkdir -p ~/.termux/boot
cat > ~/.termux/boot/bot-ventas.sh <<'B'
#!/data/data/com.termux/files/usr/bin/bash
termux-wake-lock
cd ~/bot-ventas && ./iniciar.sh >> ~/bot-ventas/registro.log 2>&1
B
chmod +x ~/.termux/boot/bot-ventas.sh

# Atajos
sed -i '/alias bot=/d;/alias respuestas=/d' ~/.bashrc 2>/dev/null
cat >> ~/.bashrc <<'A'
alias bot='cd ~/bot-ventas && ./iniciar.sh'
alias respuestas='cat ~/bot-ventas/respuestas.json 2>/dev/null || echo "Aún no hay respuestas"'
A
echo "✅ Listo. Arrancando el bot..."
./iniciar.sh
