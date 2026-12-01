import { useEffect, useRef, useState } from 'react';

export default function StatusBanner() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [syncMessage, setSyncMessage] = useState('');
  const timerRef = useRef(null);

  useEffect(() => {
    const showTemporaryMessage = (text) => {
      setSyncMessage(text);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setSyncMessage('');
        timerRef.current = null;
      }, 4000);
    };

    const handleOnline = () => {
      setIsOnline(true);
      showTemporaryMessage('Conexión recuperada. Verificando envíos pendientes...');
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    let channel;
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel('expostand-sync');
      channel.onmessage = (event) => {
        const data = event.data || {};
        if (data.message) {
          showTemporaryMessage(data.message);
        } else if (data.type === 'SYNC_COMPLETE') {
          const synced =
            (data.summary?.synced ?? 0) +
            (data.summary?.votos?.synced ?? 0) +
            (data.summary?.evaluaciones?.synced ?? 0);
          const pending = data.pending ?? data.summary?.pendientes ?? 0;
          if (synced > 0) {
            showTemporaryMessage(
              `Sincronización completada: ${synced} envío(s) guardado(s) en el servidor (${pending} pendiente(s)).`,
            );
          }
        }
      };
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (channel) channel.close();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <>
      {!isOnline && (
        <div className="status-banner status-banner--offline" role="status" aria-live="polite">
          <span>Sin conexión (Modo Offline): tus votos y actas se guardarán localmente.</span>
        </div>
      )}

      {isOnline && syncMessage && (
        <div className="status-banner status-banner--syncing" role="status" aria-live="polite">
          <span>{syncMessage}</span>
        </div>
      )}
    </>
  );
}
