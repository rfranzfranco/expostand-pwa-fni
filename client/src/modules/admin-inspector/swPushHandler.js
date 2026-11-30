/**
 * Módulo 7 (Integrante 7) — Manejadores Push API y Notification API en el Service Worker.
 * Invocado desde client/src/sw.js.
 */
export function registerPushHandlers() {
  self.addEventListener('push', (event) => {
    let data = {
      title: 'ExpoStand PWA — Nuevo aviso',
      body: 'Hay novedades disponibles en la Feria de Proyectos FNI.',
      url: '/ranking',
      tag: 'expostand-aviso',
    };

    if (event.data) {
      try {
        const parsed = event.data.json();
        data = { ...data, ...parsed };
      } catch {
        const text = event.data.text();
        if (text) data.body = text;
      }
    }

    const uniqueTag = `${data.tag || 'expostand-aviso'}-${Date.now()}`;
    console.info('[SW Push] Mensaje recibido:', data);

    event.waitUntil(
      self.registration.showNotification(data.title, {
        body: data.body,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: uniqueTag,
        renotify: true,
        vibrate: [150, 80, 150],
        data: {
          url: typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/ranking',
        },
      }),
    );
  });

  self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetPath = event.notification.data?.url || '/ranking';
    const targetUrl = new URL(targetPath, self.location.origin).href;

    event.waitUntil(
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((windowClients) => {
          for (const client of windowClients) {
            if (client.url.startsWith(self.location.origin) && 'focus' in client) {
              if ('navigate' in client && client.url !== targetUrl) {
                return client.navigate(targetUrl).then(() => client.focus());
              }
              return client.focus();
            }
          }
          if (self.clients.openWindow) {
            return self.clients.openWindow(targetUrl);
          }
          return undefined;
        }),
    );
  });
}
