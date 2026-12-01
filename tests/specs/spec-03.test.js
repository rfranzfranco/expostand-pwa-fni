import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorkerEnv } from './helpers/swEnv.js';

test('SPEC-03: sin red, login y cierre oficial fallan por Network Only sin servir caché falsa', async () => {
  const { cacheStorage, fetchSpy, dispatchFetch } = await createWorkerEnv({
    manifest: [{ url: '/index.html', revision: 'shell-v2' }],
  });

  fetchSpy.setImpl(async () => {
    throw new Error('Modo Avión: sin red');
  });

  const loginResponse = await dispatchFetch('https://expo.test/api/auth/login', {
    method: 'POST',
  });
  const closeResponse = await dispatchFetch('https://expo.test/api/admin/close-event', {
    method: 'POST',
  });
  const meResponse = await dispatchFetch('https://expo.test/api/auth/me');

  for (const response of [loginResponse, closeResponse, meResponse]) {
    assert.ok(response, 'Network Only debe responder la petición, nunca una ruta de caché');
    assert.equal(response.type, 'error');
    assert.equal(response.status, 0);
  }

  assert.deepEqual(await cacheStorage.entryUrls('expostand-catalog-v1'), []);
  assert.deepEqual(await cacheStorage.entryUrls('expostand-ranking-v1'), []);

  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { onLine: false },
  });
  const adminApiUrl = new URL(
    '../../client/src/modules/admin-inspector/adminApi.js',
    import.meta.url,
  ).href;
  const { closeOfficialEvent, login } = await import(adminApiUrl);
  const callsBefore = fetchSpy.calls.length;

  await assert.rejects(closeOfficialEvent(), (error) => error.isOffline === true);
  await assert.rejects(
    login({ username: 'admin', password: 'admin123' }),
    (error) => error.isOffline === true,
  );
  assert.equal(fetchSpy.calls.length, callsBefore, 'la UI no debe llegar a fetch cuando está offline');
});
