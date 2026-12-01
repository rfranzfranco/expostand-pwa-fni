import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

class FakeWorker {
  constructor(state) {
    this.state = state;
    this.messages = [];
    this.listeners = new Map();
  }

  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(handler);
  }

  emit(type) {
    for (const handler of this.listeners.get(type) || []) handler({ type });
  }

  postMessage(message) {
    this.messages.push(message);
  }
}

test('SPEC-06: la actualización v1 → v2 avisa, envía SKIP_WAITING y activa la nueva versión', async () => {
  let reloads = 0;
  const windowTarget = new EventTarget();
  windowTarget.location = {
    reload() {
      reloads += 1;
    },
  };
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: windowTarget,
  });

  const controller = new FakeWorker('activated');
  const activeWorker = new FakeWorker('activated');
  const waitingWorker = new FakeWorker('installed');
  const installingWorker = new FakeWorker('installing');
  const registrationListeners = new Map();
  const swListeners = new Map();
  const registration = {
    scope: 'https://expo.test/',
    active: activeWorker,
    waiting: null,
    installing: null,
    addEventListener(type, handler) {
      if (!registrationListeners.has(type)) registrationListeners.set(type, []);
      registrationListeners.get(type).push(handler);
    },
    update: async () => {},
  };

  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      serviceWorker: {
        controller,
        register: async () => registration,
        addEventListener(type, handler) {
          if (!swListeners.has(type)) swListeners.set(type, []);
          swListeners.get(type).push(handler);
        },
      },
    },
  });

  const moduleUrl = new URL(
    '../../client/src/modules/sw-lifecycle/registerSW.js',
    import.meta.url,
  ).href;
  const { registerServiceWorker, applyServiceWorkerUpdate, getServiceWorkerState } =
    await import(moduleUrl);

  const updates = [];
  registerServiceWorker((state) => updates.push(state));
  windowTarget.dispatchEvent(new Event('load'));
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(getServiceWorkerState().status, 'active');

  registration.waiting = waitingWorker;
  registration.installing = installingWorker;
  for (const handler of registrationListeners.get('updatefound') || []) handler({});
  installingWorker.state = 'installed';
  installingWorker.emit('statechange');

  assert.equal(getServiceWorkerState().status, 'waiting');
  assert.equal(getServiceWorkerState().hasUpdate, true);
  assert.ok(updates.some((state) => state.hasUpdate), 'debe avisar a la UI para mostrar el banner');

  assert.equal(applyServiceWorkerUpdate(), true);
  assert.deepEqual(waitingWorker.messages, [{ type: 'SKIP_WAITING' }]);

  for (const handler of swListeners.get('controllerchange') || []) handler({});
  assert.equal(reloads, 1, 'la página debe recargar una sola vez al activar v2');

  const swSource = readFileSync(
    new URL('../../client/src/sw.js', import.meta.url),
    'utf8',
  );
  assert.match(swSource, /SW_MESSAGES\.SKIP_WAITING/);
  assert.match(swSource, /self\.skipWaiting\(\)/);
});
