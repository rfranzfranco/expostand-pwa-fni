import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorkerEnv } from './helpers/swEnv.js';

test('SPEC-04: expostand-images-v1 conserva como máximo 30 imágenes tras 35 consultas', async () => {
  const { cacheStorage, dispatchFetch } = await createWorkerEnv({
    manifest: [{ url: '/index.html', revision: 'shell-v2' }],
    fetchImpl: async () =>
      new Response('poster', {
        status: 200,
        headers: { 'content-type': 'image/webp' },
      }),
  });

  for (let index = 0; index < 35; index += 1) {
    const response = await dispatchFetch(`https://expo.test/posters/st-01.webp?spec04=${index}`, {
      destination: 'image',
    });
    assert.equal(response.status, 200);
  }

  const entries = await cacheStorage.entryUrls('expostand-images-v1');
  assert.equal(entries.length, 30, `se esperaban 30 entradas, hay ${entries.length}`);
});
