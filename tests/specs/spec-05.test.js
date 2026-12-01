import assert from 'node:assert/strict';
import test from 'node:test';

const pushHandlerUrl = new URL(
  '../../client/src/modules/admin-inspector/swPushHandler.js',
  import.meta.url,
).href;

function installPushEnvironment(clients) {
  const listeners = new Map();
  const notifications = [];
  const openedWindows = [];

  globalThis.self = {
    location: new URL('https://expo.test/'),
    registration: {
      showNotification(title, options) {
        notifications.push({ title, options });
        return Promise.resolve();
      },
    },
    clients: {
      matchAll: async () => clients,
      openWindow: async (url) => {
        openedWindows.push(url);
        return null;
      },
    },
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
  };

  return { listeners, notifications, openedWindows };
}

async function emit(listeners, type, event) {
  const pending = [];
  event.waitUntil = (promise) => pending.push(Promise.resolve(promise));
  for (const handler of listeners.get(type) || []) handler(event);
  await Promise.all(pending);
}

test('SPEC-05: el broadcast Push muestra la notificación y al tocarla abre /ranking', async () => {
  const navigated = [];
  const focused = [];
  const windowClient = {
    url: 'https://expo.test/',
    focus() {
      focused.push(this.url);
      return Promise.resolve();
    },
    navigate(url) {
      navigated.push(url);
      this.url = url;
      return Promise.resolve();
    },
  };
  const env = installPushEnvironment([windowClient]);
  const { registerPushHandlers } = await import(pushHandlerUrl);
  registerPushHandlers();

  assert.equal(typeof env.listeners.get('push')?.[0], 'function');
  assert.equal(typeof env.listeners.get('notificationclick')?.[0], 'function');

  await emit(env.listeners, 'push', {
    data: {
      json: () => ({
        title: 'Resultados Oficiales — Feria FNI',
        body: 'Ya están disponibles los ganadores.',
        url: '/ranking',
      }),
    },
  });

  assert.equal(env.notifications.length, 1);
  assert.equal(env.notifications[0].title, 'Resultados Oficiales — Feria FNI');
  assert.equal(env.notifications[0].options.data.url, '/ranking');

  let closed = false;
  await emit(env.listeners, 'notificationclick', {
    notification: {
      data: env.notifications[0].options.data,
      close() {
        closed = true;
      },
    },
  });

  assert.equal(closed, true);
  assert.deepEqual(navigated, ['https://expo.test/ranking']);
  assert.deepEqual(focused, ['https://expo.test/ranking']);
});

test('SPEC-05: con la app cerrada, notificationclick abre una ventana en /ranking', async () => {
  const env = installPushEnvironment([]);
  const { registerPushHandlers } = await import(pushHandlerUrl);
  registerPushHandlers();

  await emit(env.listeners, 'notificationclick', {
    notification: { data: { url: '/ranking' }, close() {} },
  });

  assert.deepEqual(env.openedWindows, ['https://expo.test/ranking']);
});
