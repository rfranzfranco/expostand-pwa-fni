# Módulo 2 — Manifest, Instalabilidad, Catálogo y Web Share

- **Dueño:** Integrante 2 (`hendrix`)
- **Rama:** `feat/m2-manifest-catalog-hendrix` (basada en `main`)
- **Referencia:** `docs/02_SDD_ExpoStand_PWA.md` (§5.1) y ficha del Integrante 2 en `docs/03_Planificacion_7_Integrantes.md`.

---

## 1. Archivos implementados y modificados

### Propiedad exclusiva del Módulo 2
- `client/public/manifest.webmanifest` — Manifest completo (`name`, `short_name`, `start_url`, `scope`, `display: standalone`, `theme_color: #1E40AF`, `background_color: #F8FAFC`, `icons` y `shortcuts`).
- `client/public/icons/` — Generados a partir de `logo_expo.jpg`:
  - `icon-192.png` (`192x192`, `purpose: any`)
  - `icon-512.png` (`512x512`, `purpose: any`)
  - `maskable-512.png` (`512x512`, `purpose: maskable`, logo escalado a `400x400` centrado sobre fondo `#1E40AF` para respetar la zona segura).
- `client/src/modules/install/useInstallPrompt.js` — Hook que captura `beforeinstallprompt`, escucha `appinstalled`, detecta modo `standalone` e identifica Safari/iOS (incluyendo iPadOS con `MacIntel` + `maxTouchPoints > 1`).
- `client/src/modules/install/InstallButton.jsx` — Botón **Instalar ExpoStand** cuando hay `beforeinstallprompt`, o botón + modal instructivo paso a paso para Safari/iOS. Se oculta automáticamente si la app ya corre en modo `standalone`.
- `client/src/modules/install/StandCatalog.jsx` — Catálogo filtrable por categoría (chips dinámicos) y búsqueda de texto (código, nombre, resumen o integrantes), con skeletons de carga y `<InstallButton />` en el encabezado.
- `client/src/modules/install/StandDetail.jsx` — Ficha detallada del stand con botón **Web Share API** (`navigator.share` + fallback a `navigator.clipboard.writeText`) y formulario de voto visitante (1–5 estrellas + comentario opcional).
- `client/src/modules/install/ScheduleView.jsx` — Tabla de cronograma que consume `getSchedule()` desde `apiClient.js`.

### Archivos fuera de `modules/install/` modificados (tener en cuenta al hacer merge)
- `client/src/modules/shell/styles/theme.css` — Se añadieron al final del archivo las clases CSS del Módulo 2 (filtros, tarjetas, skeletons, modal iOS, detalle, estrellas de voto y tabla de horarios) usando los tokens de color definidos por el Integrante 1.
- `client/src/modules/storage/db.js` (línea 6) — Se corrigió la ruta de importación de `../../../shared/contracts.js` a `../../../../shared/contracts.js`, ya que `vite build` fallaba al compilar el Service Worker con `vite-plugin-pwa`.

---

## 2. Decisiones técnicas tomadas

1. **Íconos generados desde `logo_expo.jpg`:** Se usó ImageMagick (`convert`) para generar los tres tamaños requeridos. Para `maskable-512.png` se dejó margen alrededor del logo (`400x400` dentro de `512x512` con fondo `#1E40AF`) para evitar recortes en lanzadores Android con máscara circular.
2. **Instalabilidad multi-plataforma:** En Chrome/Edge/Android se difiere `beforeinstallprompt` con `e.preventDefault()` para mostrar el botón propio `<InstallButton />`. Como Safari/iOS no soporta ese evento, se implementó un modal guía (*Compartir → Añadir a pantalla de inicio*).
3. **Filtrado en cliente en `StandCatalog.jsx`:** Los filtros por categoría y búsqueda se calculan con `useMemo` sobre la respuesta de `getStands()`, evitando peticiones adicionales y funcionando igual tanto con `VITE_USE_MOCKS=true` como con el backend real o respuestas cacheadas (*SWR*).
4. **Web Share con fallback silencioso:** En `StandDetail.jsx`, si `navigator.share` no está disponible o falla (por ejemplo en escritorio), copia `window.location.href` al portapapeles y muestra confirmación temporal (`✅ Enlace copiado`). Si el usuario cancela el diálogo nativo (`AbortError`), no se muestra error.
5. **Envío de voto visitante preparado para Integrantes 5 y 6:** `StandDetail.jsx` construye el payload exacto `VoteSubmission` de `shared/contracts.js` (con `clientSubmissionId` UUID v4 y `deviceAlias` persistido en `sessionStorage`). Primero intenta `POST /api/votes` si `navigator.onLine` es `true`; si está offline o falla la red, intenta importar dinámicamente `enqueueVote` de `../storage/db.js` (Integrante 5) y, si aún no existe esa función, usa `localStorage` (`expo_pending_votes`) como respaldo temporal.

---

## 3. Pendientes para continuar / integrar

- **Integración con Outbox y Background Sync (Integrantes 5 y 6):** Cuando `enqueueVote` (Int. 5) y `submitVoteOrQueue` (Int. 6) estén listos, conviene reemplazar el bloque `try/catch` de `handleVoteSubmit` en `StandDetail.jsx` para delegar directamente en `submitVoteOrQueue(payload)` y registrar `sync-votos` + `setAppBadge`.
- **Pósters reales de stands:** Actualmente `StandCatalog.jsx` y `StandDetail.jsx` muestran `.stand-poster-placeholder` (`ST-01 · IoT`) porque los archivos `/posters/st-01.webp` aún no existen en `client/public/posters/`. Cuando se agreguen las imágenes, se pueden renderizar `<img>` con `width`/`height` o `aspect-ratio: 16/9` fijo para mantener `CLS ≤ 0.1`.
- **Archivo `logo_expo.jpg` en la raíz:** Quedó sin trackear en la raíz; decidir antes de hacer merge a `develop`/`main` si se conserva como asset fuente o se elimina tras validar los PNGs.

---

## 4. Cómo probar este módulo

```bash
cd client
npm install
VITE_USE_MOCKS=true npm run build
VITE_USE_MOCKS=true npm run preview
```

Abrir `http://localhost:4173` en Chrome/Edge y verificar:
- **DevTools → Application → Manifest:** sin errores ni advertencias en íconos y shortcuts.
- **Catálogo (`/`):** búsqueda, filtros por categoría y botón de instalación.
- **Detalle (`/stand/ST-01`):** botón compartir y formulario de votación.
- **Horarios (`/horarios`):** tabla ordenada de exposiciones con enlaces a cada stand.
