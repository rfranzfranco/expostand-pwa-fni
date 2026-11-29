# Planificación de Trabajo en Equipo (7 Integrantes): ExpoStand PWA

> **Modalidad:** Desarrollo **asíncrono y desacoplado** (sin cronograma fijo por días ni horarios rígidos). Cada integrante avanza según su disponibilidad horaria y se integra mediante contratos congelados y checklists de entregables.  
> **Base técnica:** [01_PRD_ExpoStand_PWA.md](file:///d:/SEM%202-26/INF3911A%20-%20Desarrollo%20de%20aplicaciones%20web/expo_PWA_Ejemplo_Practico/docs/01_PRD_ExpoStand_PWA.md) y [02_SDD_ExpoStand_PWA.md](file:///d:/SEM%202-26/INF3911A%20-%20Desarrollo%20de%20aplicaciones%20web/expo_PWA_Ejemplo_Practico/docs/02_SDD_ExpoStand_PWA.md).

---

## 1. Metodología de Trabajo Asíncrono sin Bloqueos

Para que nadie tenga que esperar a que otro compañero termine su parte para poder programar y probar:

1. **Punto de partida único (Base compartida):** Antes de que cada miembro tome su módulo, se crea la estructura inicial con `shared/contracts.js` y `shared/mockStands.json` (8 stands de prueba).
2. **Aislamiento con `VITE_USE_MOCKS=true`:** El archivo `client/src/services/apiClient.js` responde localmente con `mockStands.json` cuando el backend aún no está levantado. Así, los Integrantes 1 al 6 pueden programar y probar todo el frontend en `localhost` sin depender del Integrante 7.
3. **Propiedad exclusiva de carpetas:** Cada integrante modifica únicamente su carpeta bajo `client/src/modules/...` (o `server/` para el Integrante 7).
4. **Ramas Git independientes:**
   - Rama base de integración: `develop` (y `main` solo para versión verificada).
   - Ramas individuales: `feat/m1-shell`, `feat/m2-manifest-catalog`, `feat/m3-sw-lifecycle`, `feat/m4-cache-strategies`, `feat/m5-indexeddb-jury`, `feat/m6-sync-qr`, `feat/m7-backend-admin`.
5. **Solo dos archivos compartidos (regla anti-conflictos):**
   - `client/src/AppRoutes.jsx`: cada integrante registra su ruta en una línea asignada.
   - `client/src/sw.js`: el Integrante 3 define la estructura y el ciclo de vida; el Integrante 4 añade las rutas de caché desde `modules/cache-rules/`; el Integrante 6 conecta los handlers `sync`; y el Integrante 7 conecta `push` y `notificationclick`.

---

## 2. Matriz General de los 7 Integrantes

| Integrante | Rol Técnico | Carpeta / Propiedad Exclusiva | Prueba en Solitario (sin esperar a otros) | Tema Teórico G1/G2 que Defiende |
| :---: | :--- | :--- | :--- | :--- |
| **1** | App Shell, UI & Core Web Vitals | `client/src/modules/shell/`, `offline.html` | Renderizando vistas placeholder + Lighthouse | Patrón App Shell, diseño responsive y métricas `LCP / INP / CLS` |
| **2** | Manifest, Instalación & Catálogo | `manifest.webmanifest`, `icons/`, `modules/install/` | `mockStands.json` + DevTools *Application → Manifest* | Identidad de la PWA, `beforeinstallprompt`, `appinstalled`, `Web Share` |
| **3** | Service Worker & Ciclo de Vida | `modules/sw-lifecycle/`, base `src/sw.js` | Simulación de actualización `v1 → v2` en `localhost` | Hilo separado, `scope`, `install → waiting → activate`, `postMessage` |
| **4** | Motor de 5 Estrategias de Caché | `modules/cache-rules/` + registro rutas en `sw.js` | DevTools *Network → Offline* + *Cache Storage* | Cache API, *Cache/Network First*, *SWR*, *Network/Cache Only* y Workbox `ExpirationPlugin` |
| **5** | IndexedDB, Jurado Offline & Seguridad | `modules/storage/` | DevTools *Application → IndexedDB* y pruebas `CSP` | Almacenamiento cliente (`localStorage` vs IndexedDB `idb`) y seguridad |
| **6** | Background Sync, Lector QR & Badging | `modules/sync-hardware/` + `sync` en `sw.js` | Modo Offline en DevTools + webcam o código manual | `Background Sync` (+ fallback `online`), mejora progresiva y APIs de dispositivo |
| **7** | Backend Node.js, Push VAPID, Admin & HTTPS | `server/`, `modules/admin-inspector/`, `push` en `sw.js` | `curl`/Postman + `web-push` en `localhost` / túnel HTTPS | Push API vs Notification API, claves VAPID, HTTPS obligatorio e Inspector PWA |

---

## 3. Fichas Individuales de Trabajo (Autónomas)

### Integrante 1 — App Shell, Diseño Responsive y Core Web Vitals
- **Responsabilidad:** Construir el cascarón visual persistente de la aplicación (*App Shell*), barra de navegación adaptativa (móvil y escritorio), skeletons de carga estables, vista `/offline.html` y optimización de rendimiento.
- **Archivos a cargo:**
  - `client/index.html` (metadatos viewport, `<meta name="theme-color" content="#1E40AF">`, enlace al manifest).
  - `client/public/offline.html` (pantalla amigable offline autosuficiente con CSS inline).
  - `client/src/modules/shell/AppShell.jsx`, `Navbar.jsx`, `StatusBanner.jsx` (indicador *Online / Offline*), `SkeletonCard.jsx` y `styles/theme.css`.
- **Checklist de tareas:**
  - [ ] Definir layout responsive *mobile-first* con la paleta oficial (`#1E40AF`, `#6D28D9`, `#0D9488`, `#D97706`, `#F8FAFC`).
  - [ ] Reservar dimensiones fijas (`aspect-ratio` / `width` y `height`) en tarjetas e imágenes para mantener `CLS ≤ 0.1`.
  - [ ] Aplicar carga diferida (`React.lazy`) en vistas secundarias para cuidar `LCP ≤ 2.5 s` e `INP ≤ 200 ms`.
  - [ ] Diseñar `/offline.html` coherente con la marca para navegación sin caché.
- **Cómo prueba en solitario:** Ejecuta `npm run build && npm run preview` y corre **Lighthouse** en Chrome DevTools verificando métricas *Core Web Vitals* y comportamiento en anchos de 360px a 1280px.
- **Qué entrega al integrar:** Contenedor `<AppShell>` que envuelve las rutas de todos sus compañeros.
- **Qué demuestra en la exposición:** Qué es el patrón *App Shell*, por qué separa interfaz de datos y cómo se miden `LCP`, `INP` y `CLS`.

---

### Integrante 2 — Web App Manifest, Instalabilidad, Catálogo y Web Share
- **Responsabilidad:** Hacer que ExpoStand sea reconocible e instalable como aplicación, diseñar los íconos y construir las pantallas públicas del **Modo Visitante** (Directorio de stands, Horarios, Detalle del stand, QR compartible del stand y botón de compartir).
- **Archivos a cargo:**
  - `client/public/manifest.webmanifest` y carpeta `client/public/icons/` (`icon-192.png`, `icon-512.png`, `maskable-512.png`).
  - `client/src/modules/install/useInstallPrompt.js` (captura de `beforeinstallprompt` + `appinstalled` + detección iOS).
  - `client/src/modules/install/InstallButton.jsx`, `StandCatalog.jsx`, `StandDetail.jsx`, `ScheduleView.jsx`.
- **Checklist de tareas:**
  - [ ] Configurar `manifest.webmanifest` completo (`name`, `short_name`, `start_url`, `scope`, `display: standalone`, `icons` 192/512/maskable, `shortcuts`).
  - [ ] Implementar botón propio *"Instalar App"* + modal guía para Safari/iOS.
  - [ ] Mostrar catálogo filtrable de stands y ficha detallada con botón **Web Share API** (`navigator.share` con fallback a copiar enlace).
  - [ ] Incluir un formulario simple de voto visitante en `StandDetail.jsx` que invoque la función de envío/cola definida en `contracts.js`.
- **Cómo prueba en solitario:** Con `VITE_USE_MOCKS=true`, verifica en *DevTools → Application → Manifest* que no haya advertencias de iconos ni campos faltantes y prueba el prompt de instalación en Chrome/Edge.
- **Qué entrega al integrar:** Vistas de catálogo/detalle y componente `<InstallButton />` listo en el App Shell.
- **Qué demuestra en la exposición:** Criterios de instalabilidad, diferencias Android/Escritorio vs iOS, `beforeinstallprompt`, `appinstalled` y PWA enlazable por URL (`Web Share`).

---

### Integrante 3 — Registro del Service Worker y Ciclo de Vida (`v1 → v2`)
- **Responsabilidad:** Configurar `vite-plugin-pwa` en modo `injectManifest`, escribir la estructura base de `src/sw.js`, gestionar su registro seguro y construir el flujo visual de actualización controlada mediante `postMessage`.
- **Archivos a cargo:**
  - `client/vite.config.js` (configuración `VitePWA({ strategies: 'injectManifest', srcDir: 'src', filename: 'sw.js' })`).
  - `client/src/modules/sw-lifecycle/registerSW.js` (registro en `load`, detección de `updatefound`, listener de `controllerchange`).
  - `client/src/modules/sw-lifecycle/UpdateToast.jsx` (aviso *"Nueva versión disponible — Actualizar"*).
  - Esqueleto inicial de `client/src/sw.js` (`install`, `activate`, limpieza de cachés viejas, `message` con `SKIP_WAITING` y `clients.claim()`).
- **Checklist de tareas:**
  - [ ] Registrar el Service Worker verificando `'serviceWorker' in navigator`.
  - [ ] Implementar limpieza de cachés antiguas en `activate` y control de clientes con `clients.claim()`.
  - [ ] Conectar `UpdateToast.jsx` para enviar `waitingWorker.postMessage({ type: 'SKIP_WAITING' })` solo cuando el usuario presiona actualizar.
  - [ ] Exponer estado actual del SW (`installing`, `waiting`, `active`) mediante un hook para que el Inspector PWA pueda leerlo.
- **Cómo prueba en solitario:** Compila con `npm run build && npm run preview`, cambia la constante de versión (`SW_VERSION = 'v1'` a `'v2'`), vuelve a compilar y verifica en *DevTools → Application → Service Workers* el paso por `waiting` y el aviso de actualización en pantalla.
- **Qué entrega al integrar:** Ciclo de vida del SW operativo donde los Integrantes 4, 6 y 7 registran sus handlers.
- **Qué demuestra en la exposición:** Diferencia entre JS normal y Service Worker (hilo aparte, sin acceso al DOM), `scope`, ciclo `install → waiting → activate` y comunicación `postMessage`.

---

### Integrante 4 — Motor de las 5 Estrategias de Caché y Workbox
- **Responsabilidad:** Implementar y exportar las reglas de enrutamiento de Workbox en `sw.js` asegurando que las **5 estrategias de caché** convivan exactamente como define el SDD, además del respaldo hacia `/offline.html`.
- **Archivos a cargo:**
  - `client/src/modules/cache-rules/cacheConfig.js` (nombres de caché versionados y parámetros de expiración).
  - `client/src/modules/cache-rules/registerRoutes.js` (función invocada desde `src/sw.js` con `precacheAndRoute`, `registerRoute`, `CacheOnly`, `CacheFirst`, `StaleWhileRevalidate`, `NetworkFirst`, `NetworkOnly` y `ExpirationPlugin`).
- **Checklist de tareas:**
  - [ ] **Cache Only:** Precaché del App Shell (`self.__WB_MANIFEST`) y `/offline.html`.
  - [ ] **Cache First:** Imágenes/pósters con `ExpirationPlugin({ maxEntries: 30, maxAgeSeconds: 7 * 24 * 60 * 60 })`.
  - [ ] **Stale-While-Revalidate:** Rutas `/api/stands`, `/api/stands/:code` y `/api/schedule`.
  - [ ] **Network First:** Ruta `/api/ranking` (`networkTimeoutSeconds: 3`) + navegación HTML con fallback a `/offline.html`.
  - [ ] **Network Only:** Rutas `/api/auth/*`, `/api/admin/*`, `/api/push/*` y cualquier petición no-`GET`.
- **Cómo prueba en solitario:** Abre *DevTools → Network* e inspecciona de dónde proviene cada respuesta (*ServiceWorker* vs *network*), prueba simular *Offline* y verifica en *Application → Cache Storage* las cachés separadas y el límite de 30 imágenes.
- **Qué entrega al integrar:** Módulo `registerRoutes.js` conectado limpiamente en `src/sw.js`.
- **Qué demuestra en la exposición:** Precaché vs caché en ejecución y demostración práctica de las 5 estrategias (incluyendo por qué el cierre/login falla en *Network Only* sin red).

---

### Integrante 5 — Almacenamiento IndexedDB (`idb`), Rúbrica Offline del Jurado y Seguridad
- **Responsabilidad:** Construir toda la capa de persistencia estructurada en cliente (`expoStandDB`), la vista del **Modo Jurado** (rúbrica de evaluación utilizable offline), la vista de Favoritos y las validaciones de seguridad local.
- **Archivos a cargo:**
  - `client/src/modules/storage/db.js` (apertura de `expoStandDB` v1 con `idb`, CRUD para `favoritos`, `outbox_votos`, `outbox_evaluaciones`, `sync_logs`).
  - `client/src/modules/storage/useStorageQuota.js` (consulta `navigator.storage.estimate()`).
  - `client/src/modules/storage/FavoritesView.jsx` y `JuryRubricView.jsx` (cálculo de puntaje total 0–100 y guardado local + envío).
- **Checklist de tareas:**
  - [ ] Crear los 4 object stores e índices exactos definidos en el SDD.
  - [ ] Implementar funciones limpias exportadas (`enqueueVote`, `enqueueEvaluation`, `getPendingItems`, `markSynced`, `toggleFavorite`, `addSyncLog`) para que el Integrante 6 las consuma al sincronizar.
  - [ ] Verificar que **ninguna** credencial ni token se guarde en `localStorage` ni en `IndexedDB`.
  - [ ] Validar junto al Integrante 7 la política `CSP` básica en el servidor/HTML.
- **Cómo prueba en solitario:** Usando `JuryRubricView` con `VITE_USE_MOCKS=true`, registra favoritos y evaluaciones, recarga la pestaña sin conexión e inspecciona los datos persistidos en *DevTools → Application → IndexedDB*.
- **Qué entrega al integrar:** API local de base de datos en cliente (`db.js`) y pantalla completa del Modo Jurado.
- **Qué demuestra en la exposición:** Comparativa `localStorage` vs `IndexedDB` (capacidad, asincronía, acceso desde el Service Worker) y buenas prácticas de seguridad de almacenamiento.

---

### Integrante 6 — Background Sync, Lector QR con Cámara y Badging API
- **Responsabilidad:** Orquestar el envío confiable de votos y evaluaciones encoladas cuando vuelve internet (usando *Background Sync* + fallback `online`), desarrollar el escáner QR con cámara y mantener actualizado el contador del ícono (*Badging API*).
- **Archivos a cargo:**
  - `client/src/modules/sync-hardware/syncManager.js` (registro `reg.sync.register(...)`, listener `online` para navegadores sin Sync API, y `BroadcastChannel('expostand-sync')`).
  - `client/src/modules/sync-hardware/swSyncHandler.js` (función importada por `src/sw.js` para atender eventos `sync` leyendo `expoStandDB`).
  - `client/src/modules/sync-hardware/QrScannerView.jsx` (cámara trasera vía `getUserMedia` + decodificación QR con `BarcodeDetector`/`jsQR` + input manual `ST-01` de respaldo).
  - `client/src/modules/sync-hardware/badgeHelper.js` (`navigator.setAppBadge` / `clearAppBadge`).
- **Checklist de tareas:**
  - [ ] Encolar en IndexedDB si falla la red o `navigator.onLine === false`, registrando el tag `sync-votos` o `sync-evaluaciones`.
  - [ ] Implementar envío idempotente usando `clientSubmissionId` y manejar respuesta `409` (evento cerrado) marcando `'rejected'` con aviso claro al usuario.
  - [ ] Actualizar la UI automáticamente cuando el SW termine de sincronizar vía `BroadcastChannel`.
  - [ ] Probar el escáner QR con cámara y verificar que el ingreso manual funcione si se deniega el permiso de cámara.
- **Cómo prueba en solitario:** Activa *Offline* en DevTools, dispara envíos de prueba desde un botón o consola, verifica el conteo pendiente en badge/UI, vuelve a *Online* y observa el vaciado automático de la cola.
- **Qué entrega al integrar:** Funciones `submitVoteOrQueue()` / `submitEvaluationOrQueue()` y ruta `/escaner`.
- **Qué demuestra en la exposición:** Cómo opera `Background Sync` en el Service Worker, por qué existe el fallback `online` (limitaciones entre Chromium y Safari/Firefox) y el uso de `MediaDevices` y `Badging`.

---

### Integrante 7 — Backend Node.js, Push Notifications (VAPID), Admin e Inspector PWA
- **Responsabilidad:** Construir el servidor `Node.js + Express`, gestionar la semilla real de datos y autenticación, implementar las notificaciones Push con `web-push`, desarrollar el **Panel Admin** + **Ranking** + **Inspector PWA**, y desplegar la solución en **HTTPS**.
- **Archivos a cargo:**
  - Toda la carpeta `server/` (`index.js`, `db.js`, `auth.js`, `push.js`, `routes/*`, generación de llaves VAPID).
  - `client/src/modules/admin-inspector/LoginView.jsx`, `RankingView.jsx`, `AdminPanel.jsx`, `PushOptInBanner.jsx`, `PwaInspectorView.jsx`.
  - `client/src/modules/admin-inspector/swPushHandler.js` (handlers `push` y `notificationclick` importados por `src/sw.js`).
- **Checklist de tareas:**
  - [ ] Levantar API Express con todos los endpoints del SDD, semilla inicial de `shared/mockStands.json`, cookies `httpOnly` para roles `jurado`/`admin` e idempotencia por `clientSubmissionId`.
  - [ ] Implementar endpoints VAPID con `web-push`, limpieza automática de suscripciones expiradas (`410 Gone`) y botón contextual *"Activar avisos"* (sin pedir permiso al cargar).
  - [ ] Construir el **Inspector PWA** mostrando en vivo: estado de red, estado del SW, caches abiertas y conteo de elementos, cola pendiente en IndexedDB, cuota usada y botón *"Forzar Sync"*.
  - [ ] Publicar frontend y backend bajo **HTTPS real** (ej. Vercel/Netlify + Render/Railway, o servidor unificado con túnel HTTPS) para pruebas en celulares reales.
- **Cómo prueba en solitario:** Prueba endpoints con `curl`/Thunder Client, genera claves VAPID locales (`npx web-push generate-vapid-keys`) y verifica Push en `localhost`.
- **Qué entrega al integrar:** URL HTTPS productiva y vistas `/ranking`, `/admin`, `/login` e `/inspector`.
- **Qué demuestra en la exposición:** Diferencia entre `Push API` y `Notification API` (flujo de 6 pasos VAPID + `web-push`), obligatoriedad de `HTTPS`, validación en *DevTools → Application* y pruebas en móvil real.

---

## 4. Checklist de Integración Asíncrona (Sin Fechas ni Plazos)

A medida que cada integrante termina su ficha, se integran las piezas siguiendo este orden de dependencias técnicas (sin calendario fijo):

1. **Hito A — Base Compilable:** `shared/contracts.js` + `AppShell` (Int. 1) + `Manifest/Catálogo` (Int. 2) unidos en `develop` funcionando con `VITE_USE_MOCKS=true`.
2. **Hito B — Núcleo PWA Activo:** Integración de `vite-plugin-pwa` + `sw.js` (Int. 3) + las 5 estrategias de caché y `/offline.html` (Int. 4). Verificación en `vite preview`: carga offline y aviso de actualización `v1 → v2`.
3. **Hito C — Persistencia y Hardware Offline:** Integración de `IndexedDB` + Jurado (Int. 5) + `Background Sync` + Escáner QR + Badging (Int. 6). Verificación: voto/rúbrica offline encola y sincroniza al reconectar.
4. **Hito D — Backend, Push e Inspector en HTTPS:** Conexión de `apiClient.js` con el servidor Node.js (Int. 7), desactivando `VITE_USE_MOCKS`. Despliegue en **HTTPS** y verificación final:
   - [ ] Auditoría en *Chrome DevTools → Application* (Manifest sin errores, SW activo, Cache Storage con nombres versionados, IndexedDB operativa).
   - [ ] Prueba de instalación y notificación Push en al menos 1 Android y 1 navegador de escritorio (y verificación de comportamiento/limitaciones documentadas en iOS si hay iPhone disponible).
   - [ ] Medición con Lighthouse (Performance / Best Practices / Accessibility / SEO) verificando `LCP`, `INP` y `CLS`.

---

## 5. Guion Sugerido de Demostración en Aula (7 Intervenciones)

Secuencia recomendada para que los 7 integrantes expongan de forma fluida entre 12 y 15 minutos totales:

1. **Integrante 1:** Presenta el problema de conectividad en ferias, muestra la URL abierta en pantalla y explica el **App Shell**, diseño responsive y **Core Web Vitals** medidos.
2. **Integrante 2:** Proyecta el **QR del evento** para que sus compañeros ingresen desde el celular, instala la app con el botón de **`beforeinstallprompt`** (`manifest.webmanifest`) y comparte un stand con **Web Share**.
3. **Integrante 6:** Escanea un stand con el **lector QR**, activa el **Modo Avión** en el dispositivo, emite un voto y muestra el contador pendiente (**Badging API**).
4. **Integrante 5:** En Modo Avión, abre el **Modo Jurado**, califica un proyecto en la rúbrica, muestra el registro guardado en **IndexedDB** y explica por qué no se guardan tokens en claro.
5. **Integrante 4:** Navega por fotos cacheadas (*Cache First* con expiración), catálogo (*SWR*), ranking (*Network First*) y muestra intencionalmente cómo el **cierre oficial de evento (*Network Only*)** y una ruta no cacheada (`/offline.html`) protegen la integridad sin señal.
6. **Integrante 3:** Reconecta la red, muestra en el **Inspector PWA** cómo se vacía la cola y simula una actualización **`v1 → v2`** disparando el banner controlado vía **`postMessage`**.
7. **Integrante 7:** Desde el **Panel Admin** (ya con internet), ejecuta el cierre oficial en *Network Only* y envía la **Notificación Push (VAPID + `web-push`)** que llega a los celulares del curso abriendo el `/ranking` al tocarla; cierra mostrando rápidamente el panel *Application* en DevTools.
