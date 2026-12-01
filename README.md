# ExpoStand PWA — Feria de Proyectos Universitarios (FNI)

Aplicación Web Progresiva (*Offline-First*) para ferias académicas y tecnológicas universitarias. Permite consultar stands y horarios sin conexión, escanear códigos QR, votar como visitante y evaluar con rúbrica como jurado en zonas sin Wi-Fi, sincronizar automáticamente al recuperar señal y recibir notificaciones Push de resultados.

> **Trabajo colaborativo de 7 integrantes** · **INF3911A — Desarrollo de Aplicaciones Web**

---

## Documentación del Proyecto (`docs/`)

Antes de escribir código, revisa los documentos base en Markdown (o sus versiones PDF en `docs/pdf/`):

1. **PRD (Requerimientos del Producto):** [`docs/01_PRD_ExpoStand_PWA.md`](docs/01_PRD_ExpoStand_PWA.md)
2. **SDD (Especificación Técnica y Contratos):** [`docs/02_SDD_ExpoStand_PWA.md`](docs/02_SDD_ExpoStand_PWA.md)
3. **Planificación Asíncrona de los 7 Integrantes:** [`docs/03_Planificacion_7_Integrantes.md`](docs/03_Planificacion_7_Integrantes.md)

---

## Stack Tecnológico

- **Frontend:** React + Vite + Workbox (`vite-plugin-pwa` en modo `injectManifest` con `client/src/sw.js` explícito) + `idb` (IndexedDB).
- **Backend:** Node.js + Express + persistencia ligera (`SQLite` / JSON transaccional) + `web-push` (claves VAPID).
- **Despliegue de prueba:** HTTPS obligatorio para Service Worker, instalación móvil y Push API.

---

## Estructura Desacoplada y Asignación de Ramas

Cada integrante trabaja en su propia carpeta y rama sin pisar los archivos de los demás:

| Integrante | Módulo / Carpeta Exclusiva | Rama Sugerida | Responsabilidad Principal |
| :---: | :--- | :--- | :--- |
| **1** | `client/src/modules/shell/` + `client/public/offline.html` | `feat/m1-shell` | App Shell, diseño responsive, skeletons y Core Web Vitals |
| **2** | `client/public/manifest.webmanifest`, `icons/`, `client/src/modules/install/` | `feat/m2-manifest-catalog` | Manifest, `beforeinstallprompt`, guía iOS, catálogo y Web Share |
| **3** | `client/src/modules/sw-lifecycle/` + base `client/src/sw.js` | `feat/m3-sw-lifecycle` | Registro SW, ciclo `v1 → v2` y actualización vía `postMessage` |
| **4** | `client/src/modules/cache-rules/` | `feat/m4-cache-strategies` | Las 5 estrategias de caché con Workbox y `ExpirationPlugin` |
| **5** | `client/src/modules/storage/` | `feat/m5-indexeddb-jury` | IndexedDB (`idb`), favoritos, rúbrica Jurado offline y seguridad |
| **6** | `client/src/modules/sync-hardware/` | `feat/m6-sync-qr` | Background Sync (+ fallback `online`), lector QR y Badging API |
| **7** | `server/` + `client/src/modules/admin-inspector/` | `feat/m7-backend-admin` | Backend Express, Push VAPID, Panel Admin, Inspector PWA e HTTPS |

> **Contratos congelados:** `shared/contracts.js` y `shared/mockStands.json` permiten que los Integrantes 1 al 6 desarrollen y prueben de forma asíncrona con `VITE_USE_MOCKS=true` (ya activo por defecto en `client/.env.development`) sin esperar al backend.

---

## Arranque Rápido en `localhost`

Requisitos: **Node.js 20+** y **npm**.

```bash
# 1. Instalar dependencias de cliente y servidor (desde la raíz expostand-pwa-fni/)
npm run install:all

# 2. Levantar el frontend React + Vite (http://localhost:5173)
npm run dev:client

# 3. (Opcional / Integrante 7) Levantar el servidor Express en otra terminal (http://localhost:4000)
npm run dev:server

# 4. Probar build de producción con Service Worker compilado (http://localhost:4173)
npm run build:client
npm run preview:client
```

> Para conectar tu frontend contra el servidor local real en lugar de `mockStands.json`, crea `client/.env.local` con `VITE_USE_MOCKS=false` (el archivo `.env.local` está ignorado en Git).

### Verificación automática (SPEC-01..06)

```bash
npm install          # instala fake-indexeddb para el arnés de pruebas
npm run test:specs   # criterios ejecutables SPEC-01 a SPEC-06 (node:test)
npm run test:smoke   # endpoints, RBAC, idempotencia y cierre del backend
npm test             # ambos
```

Cada escenario vive en `tests/specs/spec-0N.test.js` y simula el Service Worker, IndexedDB, el badge, Push y el ciclo de actualización sin necesitar navegador.

---

## Flujo de Trabajo en Git (Para los 7 Integrantes)

> **Prerrequisito:** Acepta primero la invitación como colaborador del repositorio privado en GitHub (revisa tu correo o notificaciones de GitHub).

1. **Clonar el repositorio y cambiar a `develop`:**
   ```bash
   git clone https://github.com/rfranzfranco/expostand-pwa-fni.git
   cd expostand-pwa-fni
   git checkout develop
   git pull origin develop
   ```

2. **Crear tu rama asignada desde `develop`** (ejemplo para el Integrante 2):
   ```bash
   git checkout -b feat/m2-manifest-catalog
   ```

3. **Guardar tus avances periódicamente:**
   ```bash
   git status
   git add .
   git commit -m "feat(m2): agrega manifest y boton beforeinstallprompt"
   git push -u origin feat/m2-manifest-catalog
   ```

4. **Integrar mediante Pull Request (PR):**
   - En GitHub, abre un **Pull Request** desde tu rama `feat/mX-...` hacia **`develop`** (nunca hagas push directo a `main`).
   - Antes de abrir el PR, actualiza tu rama con `git pull origin develop` para evitar conflictos.
   - Cuando la integración en `develop` pase las pruebas del checklist del Hito correspondiente, se fusiona `develop` → `main`.
