/**
 * Service Worker explícito — ExpoStand PWA (Workbox injectManifest)
 *
 * Punto de encuentro modular para evitar conflictos de merge:
 * - Integrante 3: ciclo de vida (install, activate, message SKIP_WAITING, versionado v1 -> v2)
 * - Integrante 4: las 5 estrategias de caché en modules/cache-rules/registerRoutes.js
 * - Integrante 6: Background Sync en modules/sync-hardware/swSyncHandler.js
 * - Integrante 7: Push y notificationclick en modules/admin-inspector/swPushHandler.js
 */
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { SW_MESSAGES } from '../../shared/contracts.js';
import { registerCacheRoutes } from './modules/cache-rules/registerRoutes.js';
import { registerSyncHandlers } from './modules/sync-hardware/swSyncHandler.js';
import { registerPushHandlers } from './modules/admin-inspector/swPushHandler.js';

export const SW_VERSION = 'v1';

// Precaché inyectado automáticamente por vite-plugin-pwa durante npm run build
precacheAndRoute(self.__WB_MANIFEST || []);
cleanupOutdatedCaches();

// Integrante 3: completar ciclo de vida y gestión de actualizaciones controladas
self.addEventListener('message', (event) => {
  if (event.data?.type === SW_MESSAGES.SKIP_WAITING) {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Registro desacoplado de los módulos de caché, sync y push
registerCacheRoutes();
registerSyncHandlers();
registerPushHandlers();
