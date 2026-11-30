# Guía de Despliegue HTTPS — ExpoStand PWA (Integrante 7)

Los Service Workers, la instalación móvil, la cámara QR y las **Notificaciones Push (VAPID)** exigen obligatoriamente un **contexto seguro (`HTTPS`)** fuera de `localhost`.

El servidor Express está configurado en modo **Same-Origin unificado**: sirve automáticamente el build de producción `client/dist` y todos los endpoints `/api/*` bajo el mismo dominio HTTPS, garantizando que las cookies `HttpOnly` (`SameSite=Lax; Secure`) funcionen sin bloqueos en **Android Chrome** e **iOS Safari**.

---

## 1. Generar claves VAPID (solo una vez)

Desde la raíz `expostand-pwa-fni/`:

```bash
npm --prefix server run vapid:generate
```

Guarda `Public Key` y `Private Key` en `server/.env` (para local) o en las variables de entorno de tu plataforma de despliegue. **Nunca subas `server/.env` a Git.**

---

## 2. Opción A — Despliegue permanente gratuito en Render.com

1. Ingresa a https://dashboard.render.com y elige **New → Blueprint** (o **Web Service**) conectando el repositorio `rfranzfranco/expostand-pwa-fni`.
2. Si usas **Blueprint**, Render leerá automáticamente `render.yaml` con:
   - **Build Command:** `npm run install:all && npm run build:client`
   - **Start Command:** `npm --prefix server run start`
   - **Health Check:** `/api/health`
3. Completa las variables de entorno secretas en el panel de Render:
   - `VAPID_PUBLIC_KEY`: tu clave pública generada
   - `VAPID_PRIVATE_KEY`: tu clave privada generada
   - *(Opcional)* cambia `ADMIN_PASSWORD` y `JURY_PASSWORD` antes de la exposición.
4. Al finalizar el deploy, Render entrega una URL HTTPS lista para proyectar en QR (ej. `https://expostand-pwa-fni.onrender.com`).

---

## 3. Opción B — Respaldo instantáneo para el aula con Cloudflare Tunnel

Si deseas exponer tu propia laptop en HTTPS en 10 segundos durante la clase:

```bash
# Terminal 1: compilar frontend y levantar el servidor unificado en puerto 4000
npm run build:client
npm --prefix server run start

# Terminal 2: abrir túnel HTTPS público hacia localhost:4000
cloudflared tunnel --url http://localhost:4000
```

Cloudflare imprimirá una URL `https://<subdominio>.trycloudflare.com` válida con certificado TLS real para que todos los celulares del aula entren, instalen la PWA y reciban Push Notifications.

---

## 4. Checklist de verificación antes de exponer

- [ ] `GET /api/health` devuelve `"ok": true` y `"pushConfigured": true`.
- [ ] En `/inspector` figura **Contexto seguro: Sí (`https:`)**, **Service Worker: activated** y cachés activas.
- [ ] En `/login` iniciar sesión como `admin` → en *DevTools → Application → Cookies* aparece `expostand_session` con `HttpOnly` y `Secure`.
- [ ] En un celular Android (y en iOS 16.4+ añadido a pantalla de inicio) pulsar **Activar avisos de ganadores** y probar **Broadcast Push** desde `/admin` con la app minimizada.
