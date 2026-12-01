import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorkerEnv } from './helpers/swEnv.js';

const manifest = [
  { url: '/index.html', revision: 'shell-v2' },
  { url: '/offline.html', revision: 'offline-v2' },
];

test('SPEC-01: el App Shell y el fallback offline se sirven sin red tras la primera visita', async () => {
  const { cacheStorage, fetchSpy, dispatchFetch } = await createWorkerEnv({ manifest });

  const precached = await cacheStorage.entryUrls('workbox-precache-v2');
  assert.ok(precached.some((url) => url.includes('/index.html')), 'index.html debe estar precacheado');
  assert.ok(precached.some((url) => url.includes('/offline.html')), 'offline.html debe estar precacheado');

  fetchSpy.setImpl(async () => {
    throw new Error('Modo Avión: sin red');
  });

  const shellResponse = await dispatchFetch('https://expo.test/', { mode: 'navigate' });
  assert.ok(shellResponse, 'la navegación a / debe tener respuesta del Service Worker');
  assert.equal(shellResponse.status, 200);
  assert.match(await shellResponse.text(), /index\.html/);

  const unknownRouteResponse = await dispatchFetch('https://expo.test/stand/ST-999', {
    mode: 'navigate',
  });
  assert.ok(unknownRouteResponse, 'una ruta no visitada debe caer al App Shell offline');
  assert.equal(unknownRouteResponse.status, 200);
  assert.match(await unknownRouteResponse.text(), /offline\.html/);
});
