/**
 * Service Worker explícito — ExpoStand PWA (Workbox injectManifest)
 *
 * Punto de encuentro modular para evitar conflictos de merge:
 * - Integrante 3: ciclo de vida (install, activate, message SKIP_WAITING, versionado v1 -> v2)
 * - Integrante 4: las 5 estrategias de caché en modules/cache-rules/registerRoutes.js
 * - Integrante 6: Background Sync en modules/sync-hardware/swSyncHandler.js
 * - Integrante 7: Push y notificationclick en modules/admin-inspector/swPushHandler.js
 */
import { cleanupOutdatedCaches } from 'workbox-precaching';
import { SW_MESSAGES } from '../../shared/contracts.js';
import { registerCacheRoutes } from './modules/cache-rules/registerRoutes.js';
import { registerSyncHandlers } from './modules/sync-hardware/swSyncHandler.js';
import { registerPushHandlers } from './modules/admin-inspector/swPushHandler.js';

export const SW_VERSION = 'v2';

// El precaché inyectado por vite-plugin-pwa se entrega al módulo 4, que registra
// las rutas en el orden correcto (Network Only y Cache Only antes que el resto).
cleanupOutdatedCaches();

// Integrante 3: completar ciclo de vida y gestión de actualizaciones controladas
self.addEventListener('message', (event) => {
  if (event.data?.type === SW_MESSAGES.SKIP_WAITING) {
    self.skipWaiting();
  }
});

// Integrante 3: toma de control inmediata al activarse la nueva versión
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();

      const clients = await self.clients.matchAll({ type: 'window' });
      for (const client of clients) {
        client.postMessage({
          type: 'SW_ACTIVATED',
          version: SW_VERSION,
        });
      }
    })()
  );
});

// Registro desacoplado de los módulos de caché, sync y push
registerCacheRoutes(self.__WB_MANIFEST || []);
registerSyncHandlers();
registerPushHandlers();
