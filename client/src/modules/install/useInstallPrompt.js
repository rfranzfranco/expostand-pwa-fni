/**
 * Módulo 2 (Integrante 2) — Hook de instalabilidad PWA.
 *
 * Captura el evento `beforeinstallprompt` (Chrome/Edge/Android),
 * detecta si ya fue instalada (`appinstalled`) y detecta iOS/Safari
 * donde no existe el prompt nativo.
 *
 * Uso:
 *   const { canInstall, isIOS, isInstalled, triggerInstall } = useInstallPrompt();
 */
import { useEffect, useState, useCallback } from 'react';

function detectIOS() {
  if (typeof navigator === 'undefined') return false;
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    // iPad con UA de escritorio (iPadOS 13+)
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function detectStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

export function useInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(detectStandalone);
  const isIOS = detectIOS();

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const installedHandler = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      console.info('[PWA] App instalada (appinstalled)');
    };

    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', installedHandler);

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installedHandler);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.info('[PWA] beforeinstallprompt outcome:', outcome);
    setDeferredPrompt(null);
  }, [deferredPrompt]);

  return {
    /** true si el navegador ofrece instalación nativa (Chrome/Edge) */
    canInstall: Boolean(deferredPrompt),
    /** true en Safari/iOS donde no hay prompt nativo */
    isIOS,
    /** true si la app ya está instalada en pantalla de inicio */
    isInstalled,
    /** Dispara el prompt nativo de instalación */
    triggerInstall,
  };
}
