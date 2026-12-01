import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';

import { IDB_CONFIG, SYNC_STATUS, SYNC_TAGS, SW_MESSAGES } from '../../shared/contracts.js';

class FakeBroadcastChannel {
  constructor(name) {
    this.name = name;
  }

  postMessage() {}

  addEventListener() {}

  removeEventListener() {}

  close() {}
}

test('SPEC-02: voto offline queda pending con badge 1 y se envía una sola vez al reconectar', async () => {
  let badge = 0;
  let online = false;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      get onLine() {
        return online;
      },
      setAppBadge(value) {
        badge = value;
        return Promise.resolve();
      },
      clearAppBadge() {
        badge = 0;
        return Promise.resolve();
      },
      serviceWorker: { getRegistration: async () => null },
    },
  });
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: { getItem: () => null, setItem: () => {} },
  });
  Object.defineProperty(globalThis, 'BroadcastChannel', {
    configurable: true,
    value: FakeBroadcastChannel,
  });

  const delivered = [];
  const seenSubmissions = new Set();
  globalThis.fetch = async (url, init) => {
    const payload = JSON.parse(init.body);
    delivered.push(payload.clientSubmissionId);
    const idempotent = seenSubmissions.has(payload.clientSubmissionId);
    seenSubmissions.add(payload.clientSubmissionId);
    return new Response(JSON.stringify({ idempotent, vote: payload }), {
      status: idempotent ? 200 : 201,
      headers: { 'content-type': 'application/json' },
    });
  };

  const syncListeners = new Map();
  globalThis.self = {
    location: new URL('https://expo.test/'),
    addEventListener(type, handler) {
      if (!syncListeners.has(type)) syncListeners.set(type, []);
      syncListeners.get(type).push(handler);
    },
  };

  const syncManagerUrl = new URL(
    '../../client/src/modules/sync-hardware/syncManager.js',
    import.meta.url,
  ).href;
  const swSyncUrl = new URL(
    '../../client/src/modules/sync-hardware/swSyncHandler.js',
    import.meta.url,
  ).href;
  const dbUrl = new URL(
    '../../client/src/modules/storage/db.js',
    import.meta.url,
  ).href;

  const { submitVoteOrQueue } = await import(syncManagerUrl);
  const { registerSyncHandlers } = await import(swSyncUrl);
  const { openExpoDb } = await import(dbUrl);

  const result = await submitVoteOrQueue({
    clientSubmissionId: 'spec-02-vote',
    standCode: 'ST-01',
    calificacion: 5,
    comentario: 'Voto en Modo Avión',
  });

  assert.equal(result.queued, true);
  assert.equal(result.status, SYNC_STATUS.PENDING);
  assert.equal(badge, 1, 'el badge debe mostrar 1 pendiente');

  const db = await openExpoDb();
  const queued = await db.getAll(IDB_CONFIG.STORES.OUTBOX_VOTOS);
  assert.equal(queued.length, 1);
  assert.equal(queued[0].status, SYNC_STATUS.PENDING);
  assert.equal(queued[0].clientSubmissionId, 'spec-02-vote');

  online = true;
  registerSyncHandlers();

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const pending = [];
    const event = {
      tag: SYNC_TAGS.VOTOS,
      waitUntil(promise) {
        pending.push(Promise.resolve(promise));
      },
    };
    for (const handler of syncListeners.get('sync') || []) handler(event);
    await Promise.all(pending);
  }

  assert.equal(seenSubmissions.size, 1, 'el servidor solo debe recibir un clientSubmissionId');
  assert.equal(delivered.length, 1, 'disparar sync dos veces no debe reenviar el voto');

  const afterSync = await db.getAll(IDB_CONFIG.STORES.OUTBOX_VOTOS);
  assert.equal(afterSync[0].status, SYNC_STATUS.SYNCED);
  assert.equal(badge, 0, 'el badge se limpia al vaciar la cola');

  const logs = await db.getAll(IDB_CONFIG.STORES.SYNC_LOGS);
  assert.ok(logs.some((log) => log.type === `bg-sync-${SYNC_TAGS.VOTOS}`));
  assert.equal(SW_MESSAGES.BROADCAST_CHANNEL, 'expostand-sync');
});
