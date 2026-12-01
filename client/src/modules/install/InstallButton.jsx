/**
 * Módulo 2 (Integrante 2) — Botón de instalación PWA.
 *
 * Muestra:
 * - Botón "Instalar ExpoStand" en Chrome/Edge (beforeinstallprompt)
 * - Modal guía para Safari/iOS (Compartir → Añadir a pantalla de inicio)
 * - Nada si la app ya está instalada en modo standalone
 */
import { useState } from 'react';
import { useInstallPrompt } from './useInstallPrompt.js';
import './install.css';

export default function InstallButton() {
  const { canInstall, isIOS, isInstalled, triggerInstall } = useInstallPrompt();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  return (
    <>
      {/* Botón para Chrome / Edge / Android */}
      {canInstall && (
        <button
          className="btn-install"
          onClick={triggerInstall}
          aria-label="Instalar ExpoStand como aplicación"
        >
          📲 Instalar ExpoStand
        </button>
      )}

      {/* Guía para Safari / iOS */}
      {isIOS && !canInstall && (
        <>
          <button
            className="btn-install btn-install--ios"
            onClick={() => setShowIOSGuide(true)}
            aria-label="Instrucciones para instalar en iOS"
          >
            📲 Añadir a pantalla de inicio
          </button>

          {showIOSGuide && (
            <div
              className="ios-guide-backdrop"
              role="dialog"
              aria-modal="true"
              aria-label="Guía de instalación en iOS"
              onClick={(e) => e.target === e.currentTarget && setShowIOSGuide(false)}
            >
              <div className="ios-guide-modal">
                <button
                  className="ios-guide-close"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar guía"
                >
                  ✕
                </button>
                <h2 style={{ marginBlockStart: 0 }}>Instalar en iPhone / iPad</h2>
                <ol className="ios-guide-steps">
                  <li>
                    Toca el botón <strong>Compartir</strong>{' '}
                    <span aria-hidden="true">⬆️</span> en la barra de Safari
                  </li>
                  <li>
                    Desplázate y selecciona{' '}
                    <strong>«Añadir a pantalla de inicio»</strong>
                  </li>
                  <li>
                    Confirma tocando <strong>«Añadir»</strong> en la esquina
                    superior derecha
                  </li>
                </ol>
                <p style={{ color: 'var(--color-muted)', fontSize: '0.85rem' }}>
                  Requiere iOS 16.4 o superior para notificaciones push.
                </p>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
