/**
 * Módulo 3 (Integrante 3) — Banner de actualización controlada (v1 -> v2).
 * Se muestra únicamente cuando existe un Service Worker nuevo en estado 'waiting'
 * y envía SKIP_WAITING vía postMessage al confirmar el usuario.
 */
import { useEffect, useState } from 'react';
import {
  applyServiceWorkerUpdate,
  subscribeServiceWorkerState,
} from './registerSW.js';

export default function UpdateToast() {
  const [swState, setSwState] = useState({
    supported: true,
    status: 'idle',
    hasUpdate: false,
    scope: null,
  });
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeServiceWorkerState((nextState) => {
      setSwState(nextState);
      if (nextState.hasUpdate) {
        setDismissed(false);
      }
    });
    return unsubscribe;
  }, []);

  if (!swState.hasUpdate || dismissed) {
    return null;
  }

  const handleUpdate = () => {
    applyServiceWorkerUpdate();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: '1rem',
        right: '1rem',
        left: '1rem',
        maxWidth: '420px',
        marginLeft: 'auto',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        padding: '0.875rem 1rem',
        borderRadius: '0.75rem',
        backgroundColor: '#1E40AF',
        color: '#FFFFFF',
        boxShadow: '0 10px 25px rgba(15, 23, 42, 0.25)',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '0.9rem',
      }}
    >
      <div>
        <strong style={{ display: 'block', fontSize: '0.95rem' }}>
          Nueva versión disponible
        </strong>
        <span style={{ opacity: 0.9, fontSize: '0.82rem' }}>
          Actualiza cuando termines tu acción actual.
        </span>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          style={{
            padding: '0.45rem 0.7rem',
            borderRadius: '0.5rem',
            border: '1px solid rgba(255,255,255,0.4)',
            background: 'transparent',
            color: '#FFFFFF',
            cursor: 'pointer',
            fontSize: '0.82rem',
          }}
        >
          Luego
        </button>
        <button
          type="button"
          onClick={handleUpdate}
          style={{
            padding: '0.45rem 0.85rem',
            borderRadius: '0.5rem',
            border: 'none',
            background: '#0D9488',
            color: '#FFFFFF',
            fontWeight: 600,
            cursor: 'pointer',
            fontSize: '0.82rem',
          }}
        >
          Actualizar
        </button>
      </div>
    </div>
  );
}