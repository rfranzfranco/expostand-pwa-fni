/**
 * Módulo 3 (Integrante 3) — Registro del Service Worker y ciclo de vida v1 -> v2.
 * Implementar aquí detección de updatefound, estado waiting y envío de SKIP_WAITING vía postMessage.
 */
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  // En desarrollo Vite no sirve /sw.js a menos que devOptions.enabled sea true;
  // en build/preview (npm run build:client && npm run preview:client) sí existe /sw.js.
  if (import.meta.env.DEV) return;

  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      console.info('[SW] Registrado en scope:', registration.scope);
    } catch (error) {
      console.error('[SW] Error al registrar Service Worker:', error);
    }
  });
}
