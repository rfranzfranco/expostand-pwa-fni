import { useCallback, useEffect, useState } from 'react';
import { getPushCapabilities, subscribeToPush } from './pushClient.js';

export default function PushOptInBanner({ rol = 'visitante', onSubscribed }) {
  const [caps, setCaps] = useState(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const refresh = useCallback(async () => {
    const next = await getPushCapabilities();
    setCaps(next);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function handleEnable() {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await subscribeToPush(rol);
      setFeedback({
        type: 'ok',
        text: `Avisos activados correctamente (${res.totalSubscriptions} dispositivo(s) registrados).`,
      });
      await refresh();
      onSubscribed?.(res.subscription);
    } catch (err) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  if (!caps) return null;

  return (
    <aside className="m7-banner" aria-label="Suscripción a notificaciones Push">
      <div className="m7-banner-text">
        <strong>Avisos en tiempo real de ganadores (Push API)</strong>
        {caps.iosNeedsInstall ? (
          <p>
            En iPhone/iPad (iOS 16.4+), primero pulsa <em>Compartir → Añadir a pantalla de inicio</em>{' '}
            y abre la app instalada para activar notificaciones Push.
          </p>
        ) : caps.subscription ? (
          <p>Este dispositivo ya está suscrito al servicio Push VAPID.</p>
        ) : caps.permission === 'denied' ? (
          <p>
            Las notificaciones están bloqueadas en tu navegador. Habilítalas en el candado de la
            barra de direcciones para suscribirte.
          </p>
        ) : (
          <p>
            Recibe una notificación automática en tu dispositivo cuando el Comité cierre la votación
            y publique los ganadores, incluso con la app cerrada.
          </p>
        )}
      </div>

      <div className="m7-banner-actions">
        {!caps.iosNeedsInstall && caps.permission !== 'denied' && (
          <button
            type="button"
            className="m7-btn m7-btn-primary"
            disabled={busy || !caps.supported}
            onClick={handleEnable}
          >
            {busy
              ? 'Activando…'
              : caps.subscription
                ? 'Re-sincronizar suscripción'
                : 'Activar avisos de ganadores'}
          </button>
        )}
      </div>

      {feedback && (
        <p className={`m7-feedback ${feedback.type === 'ok' ? 'is-ok' : 'is-err'}`} role="status">
          {feedback.text}
        </p>
      )}
    </aside>
  );
}
