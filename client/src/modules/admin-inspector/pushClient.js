import { getVapidPublicKey, registerPushSubscription } from './adminApi.js';

export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isIosDevice() {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function isStandaloneMode() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

export async function getPushCapabilities() {
  const hasNotification = typeof window !== 'undefined' && 'Notification' in window;
  const hasSW = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const hasPushManager = typeof window !== 'undefined' && 'PushManager' in window;
  const iosNeedsInstall = isIosDevice() && !isStandaloneMode();

  let subscription = null;
  let swReady = false;

  if (hasSW) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.active) {
        swReady = true;
        if (hasPushManager) {
          subscription = await reg.pushManager.getSubscription();
        }
      }
    } catch {
      subscription = null;
    }
  }

  return {
    supported: hasNotification && hasSW && hasPushManager && window.isSecureContext,
    hasNotification,
    hasSW,
    hasPushManager,
    swReady,
    iosNeedsInstall,
    permission: hasNotification ? Notification.permission : 'unsupported',
    subscription,
  };
}

/**
 * Flujo completo de suscripción Push (6 pasos del SDD §5.5).
 * Debe invocarse SIEMPRE tras una interacción explícita del usuario.
 */
export async function subscribeToPush(rol = 'visitante') {
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('Este navegador no soporta Push API / Service Worker.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Permiso bloqueado en el navegador. Actívalo desde los ajustes del sitio.'
        : 'Permiso de notificaciones no concedido.',
    );
  }

  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg || !reg.active) {
    throw new Error(
      'No hay un Service Worker activo. Ejecuta el build de producción (npm run build:client) y abre http://localhost:4000 o HTTPS.',
    );
  }

  const vapid = await getVapidPublicKey();
  if (!vapid.configured || !vapid.publicKey) {
    throw new Error('El servidor no tiene configuradas las claves VAPID en server/.env.');
  }

  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapid.publicKey),
    });
  }

  const saved = await registerPushSubscription(subscription.toJSON(), rol);
  return { subscription: subscription.toJSON(), ...saved };
}

/**
 * Muestra una Notificación Local (generada en el cliente, sin servidor)
 * para contrastarla durante la defensa frente a una Push API real.
 */
export async function showLocalNotificationDemo() {
  if (!('Notification' in window)) {
    throw new Error('Notification API no disponible en este navegador.');
  }
  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();

  if (permission !== 'granted') {
    throw new Error('Permiso de notificaciones requerido para mostrar la prueba local.');
  }

  const title = 'Notificación Local — ExpoStand PWA';
  const options = {
    body: 'Generada directamente desde JavaScript del cliente (no requiere servidor Push ni VAPID).',
    icon: '/icons/icon-192.png',
    tag: 'expostand-local-demo',
  };

  if ('serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg?.active) {
      await reg.showNotification(title, options);
      return;
    }
  }
  new Notification(title, options);
}
