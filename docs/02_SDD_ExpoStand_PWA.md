# SDD (Spec-Driven Development): ExpoStand PWA

> **Proyecto:** ExpoStand PWA — Feria de Proyectos Universitarios FNI  
> **Versión de Especificación:** 1.0 (Contratos Congelados para Desarrollo Paralelo)  
> **Stack Confirmado:** `React + Vite` + `Workbox` (`vite-plugin-pwa` en modo `injectManifest` con `src/sw.js` explícito) + `idb` + `Node.js / Express` (`SQLite / JSON` + `web-push` VAPID) sobre `HTTPS`.

---

## 1. Arquitectura del Sistema

ExpoStand adopta una arquitectura **Offline-First con App Shell** donde el cliente separa la interfaz estática de los datos de feria, enruta peticiones según 5 estrategias de caché explícitas y encola escrituras offline en IndexedDB para sincronizarlas de forma idempotente con el servidor Node.js.

```mermaid
flowchart LR
  UI["App Shell (React + Vite)"] --> IDB["IndexedDB (idb: expoStandDB)"]
  UI --> SW["Service Worker (src/sw.js + Workbox)"]
  SW --> CACHE["Cache Storage (5 Estrategias)"]
  SW --> API["Backend Node.js + Express (HTTPS)"]
  UI -. "BroadcastChannel / postMessage" .-> SW
  API --> DB["Persistencia (SQLite / JSON Seed)"]
  API --> PUSH["Servicio Web Push (VAPID)"]
  PUSH --> SW
```

### Principios Arquitectónicos Obligatorios
1. **Código PWA explícito:** Aunque se usa `vite-plugin-pwa`, se configura con `strategies: 'injectManifest'` apuntando a `client/src/sw.js` para poder inspeccionar y exponer en vivo cada evento (`install`, `activate`, `fetch`, `sync`, `push`, `notificationclick`, `message`).
2. **Solo cachear peticiones seguras:** Únicamente las peticiones `GET` pasan por estrategias de `Cache Storage`. Todo `POST`, autenticación y cierre oficial de evento opera en `Network Only`.
3. **Idempotencia en sincronización:** Cada voto o evaluación genera un `clientSubmissionId` (UUID v4) en cliente para evitar duplicados si `Background Sync` o el fallback `online` reintentan el envío.
4. **Seguridad local:** La sesión de jurado/admin viaja exclusivamente en cookies `httpOnly` (`SameSite=Lax`, `Secure` en producción). Está prohibido almacenar contraseñas o tokens en `localStorage`, `IndexedDB` o `Cache Storage`.

---

## 2. Estructura Desacoplada del Monorepo

Diseñada para que los **7 integrantes** trabajen sobre carpetas propias sin colisiones en Git:

```text
expo-stand-pwa/
├── shared/
│   ├── contracts.js          # Constantes, rutas API, enums de estado y esquemas JSDoc
│   └── mockStands.json       # Semilla compartida (8 stands + cronograma) para mocks offline
├── client/
│   ├── public/
│   │   ├── manifest.webmanifest
│   │   ├── offline.html      # Página fallback estática precacheada
│   │   └── icons/            # icon-192.png, icon-512.png, maskable-512.png
│   ├── src/
│   │   ├── sw.js             # Service Worker explícito (Ciclo de vida + Workbox + Sync + Push)
│   │   ├── main.jsx
│   │   ├── AppRoutes.jsx     # Archivo puente único para registrar rutas
│   │   ├── modules/
│   │   │   ├── shell/        # [Int. 1] AppShell, Navbar, Skeletons, estilos base, CWV
│   │   │   ├── install/      # [Int. 2] beforeinstallprompt, guía iOS, Web Share, Catálogo/Detalle
│   │   │   ├── sw-lifecycle/ # [Int. 3] Registro SW, detector de update v1->v2, postMessage
│   │   │   ├── cache-rules/  # [Int. 4] Configuración de las 5 estrategias Workbox
│   │   │   ├── storage/      # [Int. 5] Wrapper IndexedDB (idb), Favoritos, Rúbrica Jurado, CSP
│   │   │   ├── sync-hardware/# [Int. 6] Outbox + Background Sync + Fallback, Lector QR, Badging
│   │   │   └── admin-inspector/ # [Int. 7] Login rol, Panel Admin, Push UI, Inspector PWA
│   │   └── services/
│   │       └── apiClient.js  # Cliente fetch con soporte VITE_USE_MOCKS=true
│   └── vite.config.js        # vite-plugin-pwa (injectManifest)
└── server/
    ├── src/
    │   ├── index.js          # Servidor Express + cabeceras CSP/CORS + estáticos opcionales
    │   ├── db.js             # Persistencia JSON/SQLite + carga inicial de shared/mockStands.json
    │   ├── auth.js           # Autenticación con cookie httpOnly (jurado / admin)
    │   ├── push.js           # Gestión de claves VAPID y envío con web-push
    │   └── routes/
    │       ├── public.js     # /api/stands, /api/schedule, /api/ranking, /api/votes
    │       ├── jury.js       # /api/evaluations
    │       ├── admin.js      # /api/admin/close-event
    │       └── push.js       # /api/push/vapid-public-key, /subscribe, /broadcast
    └── .env.example          # VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, SESSION_SECRET, PORT
```

---

## 3. Contratos de Datos e IndexedDB (`expoStandDB`)

### 3.1 Contratos JSON (`shared/contracts.js`)

```javascript
// StandProyecto
{
  code: "ST-01",
  nombreProyecto: "Sistema IoT de Calidad del Aire",
  categoria: "IoT",
  integrantes: ["Ana Mamani", "Luis Quispe"],
  resumen: "Monitoreo ambiental de laboratorios con sensores de bajo costo.",
  ubicacion: "Pabellón A - Mesa 1",
  horarioExposicion: "10:00 - 11:30",
  posterUrl: "/posters/st-01.webp"
}

// VoteSubmission (Visitante -> Outbox -> POST /api/votes)
{
  clientSubmissionId: "550e8400-e29b-41d4-a716-446655440000",
  standCode: "ST-01",
  deviceAlias: "anon-9a8f",
  calificacion: 5, // entero 1..5
  comentario: "Excelente prototipo funcional",
  creadoEn: "2026-11-29T18:10:00.000Z"
}

// JuryEvaluationSubmission (Jurado -> Outbox -> POST /api/evaluations)
{
  clientSubmissionId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  standCode: "ST-01",
  criterios: {
    innovacion: 23,     // 0..25
    funcionalidad: 24,  // 0..25
    presentacion: 22,   // 0..25
    impacto: 23         // 0..25
  },
  puntajeTotal: 92,
  observaciones: "Buen manejo de errores sin conexión",
  creadoEn: "2026-11-29T18:15:00.000Z"
}
```

### 3.2 Esquema IndexedDB (`expoStandDB`, versión `1`)

Implementado con la librería `idb`:

| Object Store | `keyPath` | Índices | Campos y Propósito |
| :--- | :--- | :--- | :--- |
| `favoritos` | `standCode` | — | `{ standCode, nombreProyecto, guardadoEn }` |
| `outbox_votos` | `clientSubmissionId` | `by_status` (`status`), `by_stand` (`standCode`) | Payload de `VoteSubmission` + `status`: `'pending' \| 'synced' \| 'rejected'`, `errorMsg?` |
| `outbox_evaluaciones` | `clientSubmissionId` | `by_status` (`status`), `by_stand` (`standCode`) | Payload de `JuryEvaluationSubmission` + `status`: `'pending' \| 'synced' \| 'rejected'` |
| `sync_logs` | `id` (`autoIncrement: true`) | `by_time` (`timestamp`) | Bitácora legible para el Inspector PWA (`{ timestamp, type, detail, ok }`) |

---

## 4. Especificación de API REST

| Método y Ruta | Estrategia Caché | Auth | Request / Query | Response Esperada y Códigos |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/stands` | *Stale-While-Revalidate* | Pública | — | `200`: `{ eventState, stands: StandProyecto[] }` |
| `GET /api/stands/:code` | *Stale-While-Revalidate* | Pública | `code` (ej. `ST-01`) | `200`: `StandProyecto` / `404` si no existe |
| `GET /api/schedule` | *Stale-While-Revalidate* | Pública | — | `200`: lista ordenada por `horarioExposicion` |
| `GET /api/ranking` | *Network First* (timeout 3s) | Pública | — | `200`: `{ eventState, updatedAt, ranking: RankingItem[] }` |
| `POST /api/votes` | *Network Only* (+ Sync) | Pública | `VoteSubmission` | `201` creado, `200` idempotente (ya existía `clientSubmissionId`), `409` evento cerrado, `422` validación |
| `POST /api/evaluations` | *Network Only* (+ Sync) | `jurado` | `JuryEvaluationSubmission` | `201` creado, `200` idempotente, `401` sin sesión, `403` rol inválido, `409` evento cerrado |
| `POST /api/auth/login` | *Network Only* | Pública | `{ username, password }` | `200` + cookie `httpOnly` `{ user: { id, nombre, rol } }` / `401` |
| `POST /api/auth/logout` | *Network Only* | Autenticada | — | `200` limpia cookie |
| `GET /api/auth/me` | *Network Only* | Opcional | — | `200`: `{ user }` o `401` |
| `POST /api/admin/close-event` | *Network Only* | `admin` | `{ confirm: true }` | `200`: `{ estado: 'cerrado', fechaCierre }` / `401` / `403` |
| `GET /api/push/vapid-public-key` | *Network Only* | Pública | — | `200`: `{ publicKey }` |
| `POST /api/push/subscribe` | *Network Only* | Pública | `{ subscription, rol }` | `201`: `{ saved: true }` |
| `POST /api/push/broadcast` | *Network Only* | `admin` | `{ title, body, url }` | `200`: `{ sent, failed, removedExpired }` |

---

## 5. Especificación Técnica de Pilares PWA

### 5.1 Web App Manifest (`client/public/manifest.webmanifest`)

```json
{
  "name": "ExpoStand PWA — Feria de Proyectos FNI",
  "short_name": "ExpoStand",
  "description": "Catálogo offline, votación por QR y evaluación de jurados para la feria universitaria.",
  "start_url": "/?source=pwa",
  "scope": "/",
  "display": "standalone",
  "orientation": "portrait",
  "background_color": "#F8FAFC",
  "theme_color": "#1E40AF",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
    { "src": "/icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ],
  "shortcuts": [
    {
      "name": "Escanear Stand",
      "short_name": "Escanear",
      "url": "/escaner?source=shortcut",
      "icons": [{ "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" }]
    },
    {
      "name": "Ver Ranking",
      "short_name": "Ranking",
      "url": "/ranking?source=shortcut",
      "icons": [{ "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" }]
    }
  ]
}
```

- **Flujo de instalación:** Capturar `beforeinstallprompt` con `e.preventDefault()`, exponer botón *"Instalar ExpoStand"*, escuchar `appinstalled` para ocultarlo y registrar el evento. En Safari/iOS donde no existe `beforeinstallprompt`, mostrar un instructivo breve (*Compartir → Añadir a pantalla de inicio*).

### 5.2 Ciclo de Vida del Service Worker y Actualización (`v1 → v2`)

- Registro tras `window.addEventListener('load', ...)` con `navigator.serviceWorker.register('/sw.js', { scope: '/' })`.
- **Actualización controlada (sin cortar formularios abiertos):**
  1. Al detectarse un nuevo SW (`registration.addEventListener('updatefound', ...)`), cuando entra en estado `installed` habiendo ya un `navigator.serviceWorker.controller`, se muestra un banner: *"Nueva versión disponible — Actualizar"*.
  2. Al hacer clic, la página envía `waitingWorker.postMessage({ type: 'SKIP_WAITING' })`.
  3. En `sw.js`:
     - `message`: si `event.data?.type === 'SKIP_WAITING'`, ejecuta `self.skipWaiting()`.
     - `activate`: ejecuta `cleanupOutdatedCaches()` de Workbox (y limpia cachés obsoletas) + `self.clients.claim()`.
     - La página escucha `controllerchange` y recarga limpiamente.

### 5.3 Matriz Normativa de las 5 Estrategias de Caché (Workbox)

| Estrategia | Recurso / Ruta | Configuración Workbox | Comportamiento Offline |
| :--- | :--- | :--- | :--- |
| **1. Cache Only** | App Shell precacheado (`index.html`, JS/CSS compilados, `/offline.html`) | `precacheAndRoute(self.__WB_MANIFEST)` + `CacheOnly` para rutas estáticas precacheadas | Carga instantánea sin red |
| **2. Cache First** | Imágenes y pósters (`request.destination === 'image'`) | `CacheFirst` (`cacheName: 'expostand-images-v1'`, `ExpirationPlugin({ maxEntries: 30, maxAgeSeconds: 7 * 24 * 60 * 60 })`) | Sirve imágenes ya abiertas sin consumir datos |
| **3. Stale-While-Revalidate** | `/api/stands`, `/api/stands/:code`, `/api/schedule` | `StaleWhileRevalidate` (`cacheName: 'expostand-catalog-v1'`) | Muestra inmediato desde caché y refresca en segundo plano |
| **4. Network First** | `/api/ranking` y navegación HTML no precacheada | `NetworkFirst` (`cacheName: 'expostand-ranking-v1'`, `networkTimeoutSeconds: 3`) + fallback a `/offline.html` en navegación | Prioriza datos frescos; si falla o tarda >3s usa última copia |
| **5. Network Only** | `/api/auth/*`, `/api/admin/*`, `/api/push/*` y todo método != `GET` | `NetworkOnly` | Falla explícitamente sin red para proteger integridad y seguridad |

### 5.4 Background Sync + Fallback Progresivo

- Al guardar un voto o evaluación mientras `navigator.onLine === false` (o si falla `fetch` por red):
  1. Se inserta en `outbox_votos` o `outbox_evaluaciones` con `status: 'pending'`.
  2. Se actualiza el contador visual de pendientes y `navigator.setAppBadge?.(totalPendientes)`.
  3. Se intenta registrar `await reg.sync.register('sync-votos')` (o `'sync-evaluaciones'`).
- **En `sw.js`:** el evento `sync` procesa los registros `'pending'` de IndexedDB hacia `POST /api/votes` o `POST /api/evaluations`, los marca `'synced'` (o `'rejected'` si recibe `409` por evento cerrado) y notifica a la UI mediante `new BroadcastChannel('expostand-sync').postMessage(...)`.
- **Fallback automático:** En navegadores sin Background Sync (Safari/Firefox), el cliente escucha `window.addEventListener('online', ...)` y ejecuta la misma función de vaciado de cola.

### 5.5 Push API vs Notification API (VAPID + `web-push`)

1. El usuario presiona explícitamente **"Activar avisos de ganadores"** (nunca solicitar permiso al cargar la página).
2. La app llama `Notification.requestPermission()`. Si es `'granted'`, solicita `GET /api/push/vapid-public-key` y llama `reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`.
3. Envía el objeto `PushSubscription` a `POST /api/push/subscribe`.
4. Cuando el Admin pulsa **"Publicar Ganadores"** (`POST /api/push/broadcast`), Express firma el payload con la clave privada VAPID usando `web-push`.
5. El evento `push` en `sw.js` despliega `self.registration.showNotification(title, { body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url } })`.
6. El evento `notificationclick` cierra la notificación y abre o enfoca la ventana en `event.notification.data.url` (`/ranking`).
7. *Nota de compatibilidad iOS:* Funciona desde iOS 16.4+ únicamente cuando la app fue añadida a la pantalla de inicio y debe mostrar la notificación inmediatamente dentro de `event.waitUntil(...)`.

### 5.6 APIs del Dispositivo, Seguridad y Core Web Vitals

- **Lector QR:** `navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })` con detección (`BarcodeDetector` nativo o librería ligera de decodificación QR como `jsQR`) + campo de texto manual `"Ingresar código (ej. ST-01)"` para equipos sin cámara o permisos denegados.
- **Web Share API:** `navigator.share({ title, text, url })` en la ficha del stand, con fallback automático a `navigator.clipboard.writeText(url)`.
- **Seguridad:** HTTPS obligatorio en despliegue (Render/Vercel/Cloudflare Tunnel para pruebas móviles en aula), cabecera `Content-Security-Policy` restrictiva en Express, `scope: '/'` sin permisos innecesarios y cero secretos en almacenamiento cliente.
- **Metas Core Web Vitals:** `LCP ≤ 2.5 s`, `INP ≤ 200 ms`, `CLS ≤ 0.1` (imágenes con `width`/`height` explícitos, skeletons de tamaño fijo y carga diferida de rutas secundarias con `React.lazy`).

---

## 6. Criterios de Aceptación Ejecutables (Spec-Driven)

| ID | Escenario (Given / When / Then) |
| :--- | :--- |
| **SPEC-01** | **Given** la app fue visitada una vez en HTTPS, **When** el dispositivo entra en Modo Avión y abre `/`, **Then** el App Shell y los stands previamente visitados cargan sin pantalla de error del navegador. |
| **SPEC-02** | **Given** el usuario está en Modo Avión, **When** emite un voto para `ST-01`, **Then** el voto se guarda en `outbox_votos` con `status='pending'`, el badge muestra `1` y al recuperar conexión se envía una sola vez aunque se dispare `sync` dos veces (`clientSubmissionId` idempotente). |
| **SPEC-03** | **Given** el usuario está sin red, **When** el Admin intenta ejecutar `POST /api/admin/close-event` o alguien intenta iniciar sesión, **Then** la petición falla de inmediato por *Network Only* y muestra aviso de conexión requerida sin servir respuestas falsas cacheadas. |
| **SPEC-04** | **Given** más de 30 imágenes consultadas, **When** el usuario navega nuevas fichas, **Then** Workbox `ExpirationPlugin` mantiene máximo 30 entradas en `expostand-images-v1`. |
| **SPEC-05** | **Given** el Admin cierra la votación y envía broadcast Push, **When** la app está minimizada o cerrada en un celular suscrito, **Then** el dispositivo muestra la notificación nativa y al tocarla navega a `/ranking`. |
| **SPEC-06** | **Given** un nuevo despliegue cambia la versión de caché (`v1 → v2`), **When** un usuario tiene una pestaña abierta, **Then** aparece el banner de actualización y al confirmarlo envía `SKIP_WAITING` vía `postMessage` y activa `v2`. |

Estos criterios son ejecutables: `npm run test:specs` ejecuta `tests/specs/spec-01.test.js` … `spec-06.test.js` con `node:test`, simulando el Service Worker, Cache Storage, IndexedDB, Badging API y Push API. `npm test` también incluye el smoke test del servidor (`server/src/smokeTest.js`). Las pruebas de dispositivo real (Modo Avión, cámara y notificaciones del sistema) se mantienen como verificación manual complementaria.
