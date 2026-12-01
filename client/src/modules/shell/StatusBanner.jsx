import { useEffect, useState } from 'react';

export default function StatusBanner() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncMessage, setSyncMessage] = useState('');

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setSyncMessage('Conexión recuperada. Verificando envíos pendientes...');
      setTimeout(() => setSyncMessage(''), 4000);
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    let channel;
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel('expostand-sync');
      channel.onmessage = (event) => {
        if (event.data?.message) {
          setSyncMessage(event.data.message);
          setTimeout(() => setSyncMessage(''), 4000);
        }
      };
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (channel) channel.close();
    };
  }, []);

  return (
    <>
      {!isOnline && (
        <div className="status-banner status-banner--offline" role="status">
          <span>Sin conexión (Modo Offline): tus votos y actas se guardarán localmente.</span>
        </div>
      )}

      {isOnline && syncMessage && (
        <div className="status-banner status-banner--syncing" role="status">
          <span>{syncMessage}</span>
        </div>
      )}
    </>
  );
}
