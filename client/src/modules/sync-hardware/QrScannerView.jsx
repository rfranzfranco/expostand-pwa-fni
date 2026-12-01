import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getStands } from '../../services/apiClient.js';
import { SYNC_STATUS } from '../../../../shared/contracts.js';
import { getBadgingCapabilities } from './badgeHelper.js';
import {
  flushOutbox,
  getPendingCount,
  initSyncManager,
  isBackgroundSyncSupported,
  IS_MOCK_MODE,
  submitVoteOrQueue,
} from './syncManager.js';
import './sync-hardware.css';

function extractStandCode(raw) {
  if (typeof raw !== 'string') return '';

  const match = raw.match(/ST-\d{1,3}/i);
  if (match) return match[0].toUpperCase();

  const cleaned = raw.trim().toUpperCase();
  return /^[A-Z0-9-]{2,20}$/.test(cleaned) ? cleaned : '';
}

function summarize(summary) {
  const synced = (summary?.votos?.synced || 0) + (summary?.evaluaciones?.synced || 0);
  const rejected = (summary?.votos?.rejected || 0) + (summary?.evaluaciones?.rejected || 0);
  const pending = summary?.pendientes ?? 0;
  return `${synced} enviado(s), ${rejected} rechazado(s), ${pending} pendiente(s).`;
}

export default function QrScannerView() {
  const manualInputId = useId();
  const commentId = useId();

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const detectorRef = useRef(null);
  const detectedHandlerRef = useRef(null);
  const standsRef = useRef([]);

  const [cameraState, setCameraState] = useState('idle');
  const [scanError, setScanError] = useState(null);
  const [manualCode, setManualCode] = useState('');
  const [detectedStand, setDetectedStand] = useState(null);

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [voteStatus, setVoteStatus] = useState('idle');

  const [pendingCount, setPendingCount] = useState(0);
  const [flushing, setFlushing] = useState(false);
  const [syncMessage, setSyncMessage] = useState(null);
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [syncSupported, setSyncSupported] = useState(false);
  const [badgeCaps, setBadgeCaps] = useState({ supported: false, canClear: false });

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    detectorRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraState((prev) => (prev === 'scanning' || prev === 'requesting' ? 'idle' : prev));
  }, []);

  const handleDetected = useCallback(
    (rawValue) => {
      const code = extractStandCode(rawValue);

      if (!code) {
        setScanError('No se reconoció un código de stand válido. Usa el ingreso manual.');
        return;
      }

      stopCamera();
      setManualCode(code);

      const found = standsRef.current.find(
        (stand) => stand.code.toUpperCase() === code.toUpperCase(),
      );

      if (found) {
        setDetectedStand(found);
        setScanError(null);
        setVoteStatus('idle');
        setRating(0);
        setComment('');
      } else {
        setDetectedStand(null);
        setScanError(`El código ${code} no pertenece a ningún stand de la feria.`);
      }
    },
    [stopCamera],
  );

  detectedHandlerRef.current = handleDetected;

  const startCamera = useCallback(async () => {
    setScanError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('unsupported');
      setScanError('Este navegador no expone MediaDevices. Usa el ingreso manual de código.');
      return;
    }

    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      setCameraState('unsupported');
      setScanError('La cámara requiere HTTPS (o localhost). Usa el ingreso manual de código.');
      return;
    }

    if (typeof window === 'undefined' || !('BarcodeDetector' in window)) {
      setCameraState('unsupported');
      setScanError(
        'BarcodeDetector no está disponible en este navegador. Ingresa el código manualmente (ej. ST-01).',
      );
      return;
    }

    setCameraState('requesting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      });

      streamRef.current = stream;

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        video.setAttribute('playsinline', '');
        await video.play().catch(() => {});
      }

      detectorRef.current = new window.BarcodeDetector({ formats: ['qr_code'] });
      setCameraState('scanning');

      const tick = async () => {
        const currentVideo = videoRef.current;
        const currentDetector = detectorRef.current;

        if (!currentVideo || !currentDetector || !streamRef.current) return;

        if (currentVideo.readyState >= 2) {
          try {
            const codes = await currentDetector.detect(currentVideo);
            if (codes && codes.length > 0) {
              const value = codes[0].rawValue;
              if (detectedHandlerRef.current) detectedHandlerRef.current(value);
              return;
            }
          } catch {
            // Fotograma no decodificable: continuar con el siguiente.
          }
        }

        rafRef.current = requestAnimationFrame(() => {
          tick();
        });
      };

      rafRef.current = requestAnimationFrame(() => {
        tick();
      });
    } catch (error) {
      const denied =
        error &&
        (error.name === 'NotAllowedError' ||
          error.name === 'PermissionDeniedError' ||
          error.name === 'SecurityError');

      setCameraState(denied ? 'denied' : 'error');
      setScanError(
        denied
          ? 'Permiso de cámara denegado. Puedes ingresar el código manualmente.'
          : 'No se pudo iniciar la cámara. Verifica que no esté siendo usada por otra aplicación.',
      );
      stopCamera();
    }
  }, [stopCamera]);

  useEffect(() => {
    let mounted = true;

    getStands()
      .then((data) => {
        if (!mounted) return;
        standsRef.current = Array.isArray(data?.stands) ? data.stands : [];
      })
      .catch(() => {
        if (mounted) standsRef.current = [];
      });

    const cleanup = initSyncManager((event) => {
      if (!mounted) return;

      if (event?.type === 'ONLINE') {
        setOnline(true);
        setSyncMessage('Conexión restablecida; procesando la cola pendiente…');
      }

      if (event?.type === 'OFFLINE') {
        setOnline(false);
        setSyncMessage('Sin conexión: los votos se guardarán en la cola local.');
      }

      if (event?.type === 'SYNC_REQUESTED') {
        setSyncMessage('Background Sync registrado; el Service Worker vaciará la cola.');
      }

      if (event?.type === 'PENDING_CHANGED' || event?.type === 'OUTBOX_CHANGED') {
        if (typeof event.pending === 'number') setPendingCount(event.pending);
      }

      if (event?.type === 'SYNC_COMPLETE') {
        if (typeof event.pending === 'number') setPendingCount(event.pending);
        if (event.summary) setSyncMessage(`Sincronización completada: ${summarize(event.summary)}`);
      }
    });

    getPendingCount()
      .then((count) => {
        if (mounted) setPendingCount(count);
      })
      .catch(() => {});

    if (mounted) {
      setSyncSupported(isBackgroundSyncSupported());
      setBadgeCaps(getBadgingCapabilities());
    }

    return () => {
      mounted = false;
      cleanup();
      stopCamera();
    };
  }, [stopCamera]);

  async function handleVoteSubmit(event) {
    event.preventDefault();
    if (!detectedStand || rating < 1) return;

    setVoteStatus('sending');
    setSyncMessage(null);

    try {
      const result = await submitVoteOrQueue({
        standCode: detectedStand.code,
        calificacion: rating,
        comentario: comment.trim(),
      });

      if (result.queued) {
        setVoteStatus('queued');
        setSyncMessage('Guardado en la cola local; se enviará al recuperar la conexión.');
      } else if (result.status === SYNC_STATUS.REJECTED) {
        setVoteStatus('rejected');
        setSyncMessage(result.message || 'El servidor rechazó el voto.');
      } else {
        setVoteStatus('sent');
        setRating(0);
        setComment('');
        setSyncMessage(
          IS_MOCK_MODE
            ? 'Voto registrado en modo mocks (sin backend). Desactiva VITE_USE_MOCKS para probar el POST real.'
            : 'Voto enviado al servidor.',
        );
      }

      setPendingCount(await getPendingCount());
    } catch {
      setVoteStatus('idle');
      setSyncMessage('No se pudo procesar el voto. Revisa el almacenamiento del navegador.');
    }
  }

  async function handleManualSync() {
    setFlushing(true);
    setSyncMessage('Procesando la cola local…');

    try {
      const summary = await flushOutbox();
      setPendingCount(summary.pendientes);
      setSyncMessage(`Sincronización manual: ${summarize(summary)}`);
    } catch {
      setSyncMessage('No se pudo completar la sincronización manual.');
    } finally {
      setFlushing(false);
    }
  }

  return (
    <section className="m6-stack">
      <header className="m6-header">
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>
            Escáner QR de Stands
          </h1>
          <p className="m6-subtitle">
            Usa la cámara trasera o escribe el código del stand. Los votos funcionan sin conexión.
          </p>
        </div>
        <span className={`m6-connection ${online ? 'is-online' : 'is-offline'}`}>
          {online ? 'Online' : 'Offline'}
        </span>
      </header>

      <div className="m6-status-grid">
        <article className="m6-card">
          <span className="m6-status-label">Pendientes por sincronizar</span>
          <strong className="m6-pending-count" aria-live="polite">
            {pendingCount}
          </strong>
          <span className="m6-status-hint">
            Badging API: {badgeCaps.supported ? 'disponible' : 'no soportada'}
          </span>
        </article>

        <article className="m6-card">
          <span className="m6-status-label">Background Sync</span>
          <strong className={`m6-status-value ${syncSupported ? 'is-ok' : 'is-warn'}`}>
            {syncSupported ? 'Nativo' : 'Fallback online'}
          </strong>
          <span className="m6-status-hint">
            {syncSupported
              ? 'El Service Worker procesa la cola al reconectar.'
              : 'Se vaciará la cola al detectar el evento online.'}
          </span>
        </article>

        <article className="m6-card m6-card--actions">
          <button
            type="button"
            className="m6-btn m6-btn--primary"
            onClick={handleManualSync}
            disabled={flushing}
          >
            {flushing ? 'Sincronizando…' : 'Forzar sincronización'}
          </button>
          <span className="m6-status-hint">También puedes hacerlo desde el Inspector PWA.</span>
        </article>
      </div>

      {syncMessage && (
        <p className="m6-feedback" role="status" aria-live="polite">
          {syncMessage}
        </p>
      )}

      <div className="m6-scan-grid">
        <article className="m6-card m6-camera-card">
          <h2 className="m6-card-title">Cámara</h2>

          <div className={`m6-video-wrapper ${cameraState === 'scanning' ? 'is-active' : ''}`}>
            <video ref={videoRef} className="m6-video" muted playsInline />
            {cameraState !== 'scanning' && (
              <div className="m6-video-placeholder">
                <span className="m6-video-icon" aria-hidden="true">
                  QR
                </span>
                <span>La cámara se activará al pulsar el botón.</span>
              </div>
            )}
          </div>

          <div className="m6-btn-row">
            <button
              type="button"
              className="m6-btn m6-btn--primary"
              onClick={startCamera}
              disabled={cameraState === 'scanning' || cameraState === 'requesting'}
            >
              {cameraState === 'requesting' ? 'Solicitando permiso…' : 'Activar cámara'}
            </button>
            <button
              type="button"
              className="m6-btn"
              onClick={stopCamera}
              disabled={cameraState === 'idle' || cameraState === 'unsupported'}
            >
              Detener
            </button>
          </div>

          {scanError && (
            <p className="m6-feedback m6-feedback--warn" role="alert">
              {scanError}
            </p>
          )}
        </article>

        <article className="m6-card">
          <h2 className="m6-card-title">Ingreso manual de código</h2>
          <form
            className="m6-manual-form"
            onSubmit={(event) => {
              event.preventDefault();
              handleDetected(manualCode);
            }}
          >
            <label htmlFor={manualInputId}>Código del stand (ej. ST-01)</label>
            <div className="m6-input-row">
              <input
                id={manualInputId}
                className="m6-input"
                value={manualCode}
                onChange={(event) => setManualCode(event.target.value)}
                placeholder="ST-01"
                autoComplete="off"
                inputMode="text"
              />
              <button type="submit" className="m6-btn m6-btn--primary">
                Buscar
              </button>
            </div>
          </form>

          {detectedStand ? (
            <div className="m6-stand">
              <span className="m6-stand-code">{detectedStand.code}</span>
              <h3 className="m6-stand-title">{detectedStand.nombreProyecto}</h3>
              <p className="m6-stand-meta">{detectedStand.categoria}</p>
              <p className="m6-stand-meta">
                {detectedStand.ubicacion} · {detectedStand.horarioExposicion}
              </p>
              <Link className="m6-link" to={`/stand/${detectedStand.code}`}>
                Ver ficha completa
              </Link>

              <form className="m6-vote-form" onSubmit={handleVoteSubmit}>
                <fieldset className="m6-stars-fieldset">
                  <legend>Calificación (1 a 5)</legend>
                  <div className="m6-stars" role="radiogroup" aria-label="Calificación del stand">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={`m6-star ${rating >= value ? 'is-active' : ''}`}
                        aria-pressed={rating === value}
                        onClick={() => setRating(value)}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                </fieldset>

                <label htmlFor={commentId}>Comentario (opcional)</label>
                <textarea
                  id={commentId}
                  className="m6-textarea"
                  rows={3}
                  maxLength={200}
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder="¿Qué destacarías de este proyecto?"
                />

                {voteStatus === 'sent' && (
                  <p className="m6-feedback m6-feedback--ok" role="status">
                    Voto enviado correctamente.
                  </p>
                )}
                {voteStatus === 'queued' && (
                  <p className="m6-feedback m6-feedback--queued" role="status">
                    Voto encolado sin conexión. Se enviará automáticamente al reconectar.
                  </p>
                )}
                {voteStatus === 'rejected' && (
                  <p className="m6-feedback m6-feedback--error" role="alert">
                    El servidor rechazó el voto (evento cerrado o sesión inválida).
                  </p>
                )}

                <button
                  type="submit"
                  className="m6-btn m6-btn--primary"
                  disabled={rating < 1 || voteStatus === 'sending'}
                >
                  {voteStatus === 'sending' ? 'Enviando…' : 'Enviar voto'}
                </button>
              </form>
            </div>
          ) : (
            <p className="m6-empty">
              Escanea un QR o escribe un código para ver el stand y votar.
            </p>
          )}
        </article>
      </div>
    </section>
  );
}
