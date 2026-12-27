#!/usr/bin/env bash
set -euo pipefail

echo "=== Despliegue de exportt en Raspberry Pi ==="

if ! command -v docker >/dev/null 2>&1; then
  echo "[1/3] Instalando Docker..."
  curl -fsSL https://get.docker.com | sh
  sudo usermod -aG docker "$USER" || true
else
  echo "[1/3] Docker ya está instalado."
fi

echo "[2/3] Construyendo e iniciando contenedores (exportt-web + exportt-tunnel)..."
sudo docker compose up -d --build

echo "[3/3] Esperando URL HTTPS del túnel..."
TUNNEL_URL=""
for _ in $(seq 1 20); do
  TUNNEL_URL=$(sudo docker logs exportt-tunnel 2>&1 | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -n 1 || true)
  if [[ -n "$TUNNEL_URL" ]]; then
    break
  fi
  sleep 1
done

LOCAL_IP=$(hostname -I | awk '{print $1}')

echo ""
echo "=================================================="
echo " exportt está activo en tu Raspberry Pi 4"
echo " Red local (Wi-Fi): http://${LOCAL_IP:-localhost}"
if [[ -n "$TUNNEL_URL" ]]; then
  echo " Internet HTTPS (cámara habilitada): $TUNNEL_URL"
else
  echo " Túnel iniciando: ejecuta 'sudo docker logs exportt-tunnel' en unos segundos para ver la URL HTTPS."
fi
echo "=================================================="
