/**
 * Módulo 3 (Integrante 3) — Registro del Service Worker y ciclo de vida v1 -> v2.
 * Implementar aquí detección de updatefound, estado waiting y envío de SKIP_WAITING vía postMessage.
 * 
 * y recarga limpiamente al producirse controllerchange.
 */
import { SW_MESSAGES } from '../../../../shared/contracts.js';

let pendingRegistration = null;
let hasReloadedOnControllerChange = false;

const listeners = new Set();

const swState = {
  supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
  status: 'idle', // 'idle' | 'installing' | 'waiting' | 'active' | 'unsupported'
  hasUpdate: false,
  scope: null,
};

function emitStateChange() {
  const snapshot = getServiceWorkerState();
  listeners.forEach((cb) => cb(snapshot));
  window.dispatchEvent(new CustomEvent('sw-lifecycle-change', { detail: snapshot }));
}

export function getServiceWorkerState() {
  return { ...swState };
}

export function subscribeServiceWorkerState(callback) {
  listeners.add(callback);
  callback(getServiceWorkerState());
  return () => listeners.delete(callback);
}

/**
 * Envía SKIP_WAITING al Service Worker en espera para activar la nueva versión
 * cuando el usuario lo confirme (evitando cortar formularios abiertos).
 */
export function applyServiceWorkerUpdate() {
  const waitingWorker = pendingRegistration?.waiting;
  if (!waitingWorker) return false;

  waitingWorker.postMessage({ type: SW_MESSAGES.SKIP_WAITING });
  return true;
}

function attachUpdateListeners(registration) {
  pendingRegistration = registration;
  swState.scope = registration.scope;

  if (registration.waiting && navigator.serviceWorker.controller) {
    swState.status = 'waiting';
    swState.hasUpdate = true;
    emitStateChange();
  } else if (registration.active) {
    swState.status = 'active';
    emitStateChange();
  }

  registration.addEventListener('updatefound', () => {
    const installingWorker = registration.installing;
    if (!installingWorker) return;

    swState.status = 'installing';
    emitStateChange();

    installingWorker.addEventListener('statechange', () => {
      if (installingWorker.state === 'installed') {
        if (navigator.serviceWorker.controller) {
          swState.status = 'waiting';
          swState.hasUpdate = true;
          emitStateChange();
        } else {
          swState.status = 'active';
          swState.hasUpdate = false;
          emitStateChange();
        }
      }
    });
  });
}

export function registerServiceWorker(onUpdateAvailable) {
  if (!('serviceWorker' in navigator)) {
    swState.status = 'unsupported';
    emitStateChange();
    return;
  }

  if (typeof onUpdateAvailable === 'function') {
    window.addEventListener('sw-lifecycle-change', (event) => {
      if (event.detail?.hasUpdate) {
        onUpdateAvailable(event.detail);
      }
    });
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    swState.status = 'active';
    swState.hasUpdate = false;
    emitStateChange();

    if (hasReloadedOnControllerChange) return;
    hasReloadedOnControllerChange = true;
    window.location.reload();
  });

  if (import.meta.env?.DEV) {
    return;
  }

  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      console.info('[SW] Registrado en scope:', registration.scope);

      attachUpdateListeners(registration);

      // Fuerza revisión de actualización en cada carga
      await registration.update();
    } catch (error) {
      console.error('[SW] Error al registrar Service Worker:', error);
    }
  });
}
