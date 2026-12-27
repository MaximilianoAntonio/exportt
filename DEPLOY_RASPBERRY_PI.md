# Despliegue de `exportt` en Raspberry Pi 4 (8 GB RAM)

Esta guía deja **`exportt`** corriendo en tu **Raspberry Pi 4 Model B (8 GB)** para que cualquier persona entre desde su PC o celular usando su propia cámara web, **con HTTPS automático y sin necesidad de saber abrir puertos en tu router**.

---

## 1. Arrancar en la Raspberry Pi (1 solo comando)

1. Conéctate a tu Raspberry Pi (por terminal o SSH) y entra en la carpeta del proyecto (o clona tu repositorio):
   ```bash
   git clone <URL_DE_TU_REPO> exportt
   cd exportt
   ```
2. Ejecuta el instalador automático:
   ```bash
   bash deploy/rpi-setup.sh
   ```

El script realiza todo solo:
- Instala Docker si no estaba instalado.
- Compila `exportt` (`dist/` + modelos `.task` y `.wasm` locales) dentro de un contenedor Nginx ligero para ARM64.
- Levanta un túnel seguro **Cloudflare Tunnel** (`exportt-tunnel`) y te muestra en pantalla una dirección **`https://xxxx.trycloudflare.com`** lista para abrir desde cualquier celular o computadora **con la cámara funcionando**.

> **¿Por qué necesitas `https://`?** Los navegadores bloquean el acceso a la cámara (`getUserMedia`) si entras por `http://` desde otra computadora o celular. El túnel incluido resuelve eso automáticamente.

---

## 2. Cómo conectar un dominio permanente (y qué poner en tu captura DNS)

La URL `trycloudflare.com` cambia si reinicias el contenedor. Cuando quieras un dominio fijo, tienes **dos caminos**:

### Camino A — Dominio fijo SIN tocar el router (Recomendado)

Funciona incluso si tu proveedor de internet usa **CGNAT** y no te deja abrir puertos:

1. Crea una cuenta gratuita en [Cloudflare](https://dash.cloudflare.com/) y entra en **Zero Trust → Networks → Tunnels → Create a tunnel**.
2. Elige **Cloudflared**, ponle nombre `exportt-rpi` y copia el **token** que te entrega.
3. En la sección **Public Hostname** del túnel, apunta tu subdominio hacia el servicio interno `http://exportt-web:80`.
4. En tu Raspberry Pi, crea un archivo `.env` junto a `docker-compose.yml`:
   ```env
   TUNNEL_TOKEN=tu_token_aqui
   ```
5. En `docker-compose.yml`, reemplaza la línea `command:` de `exportt-tunnel` por:
   ```yaml
   command: tunnel --no-autoupdate run --token ${TUNNEL_TOKEN}
   ```
6. Reinicia con `sudo docker compose up -d`.

*(Nota sobre tu captura **"2. Configure DNS"**)*: esa pantalla pertenece a un proveedor de subdominios que cobra £2 para delegar registros `NS`. Si prefieres no tocar el router ni pagar registros `NS`, usar un dominio en Cloudflare con `TUNNEL_TOKEN` es completamente gratuito para el túnel.

---

### Camino B — Usando la pantalla "2. Configure DNS" de tu captura

Si quieres usar exactamente el formulario de tu captura:

1. **Verifica primero en 30 segundos si tu internet tiene CGNAT**:
   - Entra a [https://ip4.me](https://ip4.me) desde una PC en tu Wi-Fi y anota tu IP pública (ej. `181.45.xx.xx`).
   - Entra a la configuración de tu router (normalmente `192.168.1.1` o `192.168.0.1`) y busca **Estado / WAN IP**.
   - Si la **WAN IP** del router empieza con `100.64.x.x` – `100.127.x.x` o es **distinta** a la de `ip4.me`, tienes **CGNAT**: tu proveedor bloquea conexiones entrantes y **debes usar el Camino A** (túnel).
   - Si **coinciden**, puedes usar este formulario.
2. En el formulario **"2. Configure DNS"** completa:
   - **Type:** `A`
   - **Target / value:** *(tu IPv4 pública de `ip4.me`)*
   - **TTL:** `3600`
   - **Cloudflare proxy:** **Activado (ON)** *(obligatorio para obtener `https://` y que funcione la cámara)*
3. En tu router, crea una regla de **Port Forwarding (Reenvío de puertos)**:
   - Puerto externo `80` (TCP) → IP local de tu Raspberry Pi (`hostname -I`) puerto interno `80`.
   - En Cloudflare activa el modo SSL **Flexible** (si solo abriste puerto `80`).

---

## 3. Comandos útiles de mantenimiento

```bash
# Ver estado de los contenedores
sudo docker compose ps

# Ver de nuevo tu URL HTTPS temporal
sudo docker logs exportt-tunnel 2>&1 | grep trycloudflare

# Actualizar después de hacer git pull
sudo docker compose up -d --build
```
