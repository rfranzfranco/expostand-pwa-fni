import { cacheNames } from 'workbox-core';
import { getCacheKeyForURL, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { registerRoute, setCatchHandler } from 'workbox-routing';
import { CacheOnly, CacheFirst, StaleWhileRevalidate, NetworkFirst, NetworkOnly } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CACHE_NAMES, IMAGE_EXPIRATION, NETWORK_TIMEOUT_SECONDS, OFFLINE_URL } from './cacheConfig.js';

const isApi = (url) => url.pathname === '/api' || url.pathname.startsWith('/api/');
const isProtected = (url) => /^\/api\/(auth|admin|push)(\/|$)/.test(url.pathname);
const isCatalog = (url) => /^\/api\/stands(?:\/[^/]+)?\/?$/.test(url.pathname) ||
  /^\/api\/schedule\/?$/.test(url.pathname);

// Solo guardar respuestas correctas; nunca páginas HTML de error como datos JSON.
const cacheJson = {
  cacheWillUpdate: async ({ response }) =>
    response.status === 200 && /application\/json/i.test(response.headers.get('content-type') || '')
      ? response : null,
};

function precacheKey(url) {
  if (url.origin !== self.location.origin || isApi(url)) return undefined;
  // La entrada instalada /?source=pwa debe usar el App Shell precacheado.
  if (url.pathname === '/') return getCacheKeyForURL('/index.html');
  return getCacheKeyForURL(url.href);
}

export function registerCacheRoutes(manifest) {
  // 5. Network Only: prioridad sobre cualquier regla de GET, incluso imágenes.
  const networkOnly = new NetworkOnly({ fetchOptions: { cache: 'no-store' } });
  registerRoute(({ url }) => isProtected(url), networkOnly, 'GET');
  for (const method of ['HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    registerRoute(() => true, networkOnly, method);
  }
  // Otros métodos (p. ej. OPTIONS) no tienen reglas de caché y pasan a la red.

  // 1. Cache Only: usar la clave revisionada de Workbox, no una caché vacía nueva.
  // Esta ruta se registra antes de precacheAndRoute para que tenga prioridad.
  registerRoute(({ url }) => Boolean(precacheKey(url)), new CacheOnly({
    cacheName: cacheNames.precache,
    plugins: [{ cacheKeyWillBeUsed: async ({ request }) => precacheKey(new URL(request.url)) }],
  }));
  // Instala el App Shell y offline.html; mantiene las rutas estándar de precaché.
  precacheAndRoute(manifest);

  // 3. Stale While Revalidate: catálogo y cronograma públicos.
  registerRoute(({ url }) => isCatalog(url), new StaleWhileRevalidate({
    cacheName: CACHE_NAMES.catalog,
    plugins: [cacheJson],
  }));

  // 4. Network First: ranking y navegación en cachés separadas.
  registerRoute(({ url }) => /^\/api\/ranking\/?$/.test(url.pathname), new NetworkFirst({
    cacheName: CACHE_NAMES.ranking,
    networkTimeoutSeconds: NETWORK_TIMEOUT_SECONDS,
    plugins: [cacheJson],
  }));
  registerRoute(({ request, url, sameOrigin }) => sameOrigin && request.mode === 'navigate' && !isApi(url),
    new NetworkFirst({
      cacheName: CACHE_NAMES.navigation,
      networkTimeoutSeconds: NETWORK_TIMEOUT_SECONDS,
      plugins: [{ cacheWillUpdate: async ({ response }) =>
        response.status === 200 && /text\/html/i.test(response.headers.get('content-type') || '')
          ? response : null }],
    }));

  // 2. Cache First: pósteres e imágenes no precacheadas.
  registerRoute(({ request, url }) => request.destination === 'image' && !isApi(url), new CacheFirst({
    cacheName: CACHE_NAMES.images,
    plugins: [new ExpirationPlugin(IMAGE_EXPIRATION)],
  }));

  // El fallback HTML solo corresponde a navegación, nunca a endpoints REST.
  setCatchHandler(async ({ request }) => {
    const url = new URL(request.url);
    if (request.method === 'GET' && request.mode === 'navigate' && url.origin === self.location.origin && !isApi(url)) {
      return (await matchPrecache(OFFLINE_URL)) || Response.error();
    }
    return Response.error();
  });
}
