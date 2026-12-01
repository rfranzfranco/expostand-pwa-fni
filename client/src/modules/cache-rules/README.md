# Módulo 4 — Motor de las 5 Estrategias de Caché (Workbox)

- **Dueño:** Integrante 4
- **Rama sugerida:** `feat/m4-cache-strategies`
- **Archivos a crear:** `cacheConfig.js` y `registerRoutes.js` (importado desde `client/src/sw.js`).
- **Estrategias obligatorias:** Cache Only, Cache First + `ExpirationPlugin` (máx. 30 / 7 días), Stale-While-Revalidate, Network First (timeout 3s + `/offline.html`) y Network Only.
- **Referencia:** `docs/02_SDD_ExpoStand_PWA.md` (§5.3) y ficha del Integrante 4 en `docs/03_Planificacion_7_Integrantes.md`.

## Implementación

El Service Worker entrega `self.__WB_MANIFEST` a `registerCacheRoutes()` una sola vez.
`CacheOnly` utiliza el precaché de Workbox y las claves revisionadas; `/` y
`/?source=pwa` resuelven a `index.html`. El fallback HTML solo se aplica a
navegaciones GET del mismo origen que no sean API. Los pósteres están excluidos
del precaché por `vite.config.js`.

Cachés runtime: `expostand-images-v1` (30 entradas, 604800 segundos),
`expostand-catalog-v1`, `expostand-ranking-v1` y `expostand-navigation-v1`.
Ranking y navegación tienen timeout de 3 segundos; si no existe copia previa,
Workbox puede continuar esperando la red. Las operaciones sensibles usan
`NetworkOnly` sin caché HTTP; otros métodos no GET no se almacenan.

## Pruebas manuales (Chrome)

Desde la raíz, instalar con `npm run install:all`. En PowerShell:

```powershell
$env:VITE_USE_MOCKS = 'false'
$env:VITE_API_URL = ''
npm run build:client
npm run dev:server
```

Abrir `http://localhost:4000` (Express sirve el build y API del mismo origen).
En Application > Service Workers, confirmar que está activo y controla la página;
recargar si hace falta y aceptar la actualización si aparece. Dejar
**Bypass for network** desactivado en Application y usar Offline cuando se indique.

1. Cache Only: abrir `/` y `/offline.html`; comprobar index, JS, CSS y offline.html
   en `workbox-precache-*`. Recargar `/` en Offline.
2. Cache First: en línea abrir fichas con póster, comprobar `/posters/` en
   `expostand-images-v1`; volver a abrir sin conexión. Para probar el límite, en
   línea ejecutar en Console (con SW activo):

   ```js
   for (let i = 0; i < 35; i++) {
     await new Promise((resolve, reject) => {
       const img = new Image();
       img.onload = resolve;
       img.onerror = reject;
       img.src = `/posters/st-01.webp?m4-test=${i}`;
     });
   }
   ```

   Esperar a que Workbox termine la expiración y actualizar Cache Storage. Debe
   haber como máximo 30 entradas. Las variantes de URL son solo para la prueba.
3. SWR: en línea abrir catálogo, detalle y cronograma; confirmar sus tres rutas
   en `expostand-catalog-v1`. En Offline repetirlas; al reconectar verificar
   una nueva petición de actualización en Network.
4. Network First: abrir ranking en línea, luego simular Offline y ejecutar
   `fetch('/api/ranking').then(r => r.json())` en Console. Debe devolver la copia
   cacheada. Para probar el fallback HTML, navegar desde la barra de direcciones
   a `/prueba-offline-m4` sin haberla visitado antes, estando Offline. Debe
   aparecer el contenido de offline.html. El ranking de la interfaz tiene una
   limitación externa: `adminApi.js` bloquea todas las solicitudes si
   `navigator.onLine` es false; coordinar con el integrante 7 para permitir el
   GET público de ranking sin ese bloqueo, manteniendo el bloqueo para admin/auth.
5. Network Only: en Offline ejecutar `fetch('/api/auth/me')` y
   `fetch('/api/auth/login', {method:'POST', headers:{'Content-Type':'application/json'}, body:'{}'})`.
   Deben fallar y no aparecer en Cache Storage. El botón de cierre también debe
   fallar sin red; no realizar un cierre real en un entorno compartido.

El tiempo de expiración se comprueba por configuración y no esperando siete días.
La prueba de 30 imágenes y las comprobaciones del navegador deben ejecutarse
antes de marcar el checklist como completado.
