/**
 * Módulo 5 (Integrante 5) — Hook de cuota de almacenamiento.
 *
 * Expone usage/quota de navigator.storage.estimate() con actualización manual
 * y refresco automático al volver a la pestaña o recuperar conexión.
 */
import { useCallback, useEffect, useState } from 'react';

const SUPPORTED =
  typeof navigator !== 'undefined' && typeof navigator.storage?.estimate === 'function';

const INITIAL_STATE = {
  usage: 0,
  quota: 0,
  percent: 0,
  supported: SUPPORTED,
  loading: SUPPORTED,
  error: null,
};

export default function useStorageQuota() {
  const [state, setState] = useState(INITIAL_STATE);

  // Consulta la cuota; conserva el último valor válido si falla.
  const refresh = useCallback(async () => {
    if (!SUPPORTED) {
      setState((prev) => ({ ...prev, loading: false, supported: false }));
      return;
    }

    setState((prev) => ({ ...prev, loading: true }));
    try {
      const estimate = await navigator.storage.estimate();
      const usage = Number(estimate.usage) || 0;
      const quota = Number(estimate.quota) || 0;
      setState({
        usage,
        quota,
        percent: quota > 0 ? (usage / quota) * 100 : 0,
        supported: true,
        loading: false,
        error: null,
      });
    } catch (error) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: error instanceof Error ? error.message : 'No se pudo leer la cuota',
      }));
    }
  }, []);

  useEffect(() => {
    refresh();

    // Recalcula cuando el usuario vuelve a la app o recupera conexión.
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', refresh);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', refresh);
    };
  }, [refresh]);

  return { ...state, refresh };
}
