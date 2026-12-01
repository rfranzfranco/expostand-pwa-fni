# Módulo 6 — Background Sync, Lector QR con Cámara y Badging API

- **Dueño:** Integrante 6
- **Rama:** `feat/m6-BackgroundSync-LectorQRCámara-Badging-API`
- **Ruta de demo:** `/escaner`
- **Referencia:** `docs/02_SDD_ExpoStand_PWA.md` (§5.4 y §5.6) y ficha del Integrante 6 en `docs/03_Planificacion_7_Integrantes.md`.

## Archivos

| Archivo | Rol |
| :--- | :--- |
| `syncManager.js` | Encolado offline, envío directo con fallback, `flushOutbox()`, `BroadcastChannel('expostand-sync')`, registro de Background Sync y fallback `online`. |
| `swSyncHandler.js` | Handler `sync` del Service Worker para `sync-votos` y `sync-evaluaciones`; idempotente por `clientSubmissionId`, maneja `409`/`422` como `rejected`. |
| `QrScannerView.jsx` | Escáner QR con `getUserMedia` + `BarcodeDetector`, ingreso manual `ST-01`, formulario de voto y panel de cola/badge. |
| `badgeHelper.js` | `setAppBadge` / `clearAppBadge` con detección de soporte y degradación segura. |

El registro del módulo en el Service Worker ya está conectado en `client/src/sw.js` mediante `registerSyncHandlers()`.

## API expuesta

```js
import {
  submitVoteOrQueue,
  submitEvaluationOrQueue,
  enqueueVote,
  enqueueEvaluation,
  getPendingItems,
  getPendingCount,
  flushOutbox,
  refreshAppBadge,
  requestBackgroundSync,
  initSyncManager,
} from './syncManager.js';
```

- `submitVoteOrQueue(vote)` / `submitEvaluationOrQueue(evaluation)` intentan el `POST`; si no hay red o falla, encolan en IndexedDB.
- `flushOutbox()` procesa la cola desde la UI o en el fallback `online`.
- `initSyncManager(callback)` registra listeners de red y `BroadcastChannel`, y devuelve una función de limpieza.

## Prueba autónoma (Modo Offline → reconexión)

1. `npm run dev:server` y `npm run dev:client` (o `build:client` + `preview:client` para probar el Service Worker real).
2. Entrar a `/escaner`, activar **Modo Offline** en DevTools (Network) o el Modo Avión del dispositivo.
3. Escanear un QR o escribir `ST-01`, calificar y pulsar **Enviar voto**.
4. Verificar en DevTools → *Application → IndexedDB → expoStandDB → outbox_votos* el registro con `status: "pending"` y el contador/badge incrementado.
5. Volver a **Online**:
   - Chromium: el Service Worker procesa `sync-votos`/`sync-evaluaciones` automáticamente.
   - Safari/Firefox: el listener `online` ejecuta `flushOutbox()` como fallback.
6. El contador vuelve a `0`, el registro pasa a `status: "synced"` y la UI se actualiza vía `BroadcastChannel`. Un `409` (evento cerrado) marca `status: "rejected"`.

> **Modo mocks (`VITE_USE_MOCKS=true`, activo en `client/.env.development`):** con red disponible el envío se simula como exitoso (no requiere backend); sin red se encola igual y el fallback `online` la vacía. Para probar el `POST` real, usa `client/.env.local` con `VITE_USE_MOCKS=false` y levanta `npm run dev:server`.

## Compatibilidad y permisos

- **Background Sync:** Chromium/Edge. Safari (16.4+) y Firefox no lo soportan de forma nativa → fallback `online`.
- **Badging API:** Chrome/Edge en app instalada. Si no está disponible, el contador interno de la UI sigue funcionando.
- **Cámara/QR:** requiere contexto seguro (HTTPS o `localhost`), permiso de cámara y `BarcodeDetector`. Si se deniega o no existe, el ingreso manual es el respaldo.
