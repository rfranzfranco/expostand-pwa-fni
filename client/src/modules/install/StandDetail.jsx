import { useEffect, useState, useId } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getStandByCode } from '../../services/apiClient.js';
import { SYNC_STATUS } from '../../../../shared/contracts.js';
import StandPoster from './StandPoster.jsx';
import './install.css';

/**
 * Módulo 2 (Integrante 2) — Ficha detallada del stand.
 * Incluye:
 *  - Botón Web Share API (con fallback a copiar enlace)
 *  - Formulario de voto visitante (1–5 estrellas + comentario)
 *    que invoca onVoteSubmit del contrato (o lo encola si está offline)
 */

/** Genera un UUID v4 simple para clientSubmissionId */
function uuidv4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Alias de dispositivo anónimo persistido en sessionStorage */
function getDeviceAlias() {
  const KEY = 'expo_device_alias';
  let alias = sessionStorage.getItem(KEY);
  if (!alias) {
    alias = 'anon-' + Math.random().toString(36).slice(2, 6);
    sessionStorage.setItem(KEY, alias);
  }
  return alias;
}

export default function StandDetail() {
  const { code } = useParams();
  const formId = useId();

  const [stand, setStand] = useState(null);
  const [error, setError] = useState(null);

  // Estado del formulario de voto
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [voteStatus, setVoteStatus] = useState(null); // 'sending' | 'sent' | 'queued' | 'error'
  const [shareStatus, setShareStatus] = useState(null); // 'copied' | null

  useEffect(() => {
    getStandByCode(code)
      .then(setStand)
      .catch((err) => setError(err.message));
  }, [code]);

  // ── Web Share API ──────────────────────────────────────────────
  async function handleShare() {
    const url = window.location.href;
    const shareData = {
      title: stand ? `${stand.code}: ${stand.nombreProyecto}` : 'ExpoStand',
      text: stand ? stand.resumen : '',
      url,
    };

    try {
      if (navigator.share && navigator.canShare?.(shareData)) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(url);
        setShareStatus('copied');
        setTimeout(() => setShareStatus(null), 2500);
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        await navigator.clipboard.writeText(url).catch(() => {});
        setShareStatus('copied');
        setTimeout(() => setShareStatus(null), 2500);
      }
    }
  }

  // ── Formulario de voto visitante ───────────────────────────────
  async function handleVoteSubmit(e) {
    e.preventDefault();
    if (rating === 0) return;

    const payload = {
      clientSubmissionId: uuidv4(),
      standCode: stand.code,
      deviceAlias: getDeviceAlias(),
      calificacion: rating,
      comentario: comment.trim(),
      creadoEn: new Date().toISOString(),
    };

    setVoteStatus('sending');

    try {
      // Intenta envío directo; si falla o está offline → encola en outbox_votos
      if (!navigator.onLine) throw new Error('offline');

      const res = await fetch('/api/votes', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok || res.status === 200) {
        setVoteStatus('sent');
      } else if (res.status === 409) {
        setVoteStatus('error');
      } else {
        throw new Error(`HTTP ${res.status}`);
      }
    } catch {
      // Encolar en IndexedDB (el Integrante 5 expone enqueueVote)
      try {
        const { enqueueVote } = await import('../storage/db.js');
        await enqueueVote(payload);
        setVoteStatus('queued');
      } catch {
        // db.js todavía no disponible → guardar en localStorage como respaldo mínimo
        const pending = JSON.parse(localStorage.getItem('expo_pending_votes') || '[]');
        pending.push({ ...payload, status: SYNC_STATUS.PENDING });
        localStorage.setItem('expo_pending_votes', JSON.stringify(pending));
        setVoteStatus('queued');
      }
    }
  }

  // ── Render ─────────────────────────────────────────────────────
  if (error) return <p role="alert">No se encontró el stand {code}.</p>;
  if (!stand) return <p aria-busy="true">Cargando stand {code}…</p>;

  const displayRating = hoverRating || rating;

  return (
    <article className="stand-detail">
      <Link to="/" className="back-link">← Volver al catálogo</Link>

      <header className="stand-detail-header">
        <StandPoster stand={stand} variant="large" priority="high" />

        <div className="stand-detail-info">
          <div className="stand-detail-meta">
            <span className="badge-code">{stand.code}</span>
            <span className="badge-category">{stand.categoria}</span>
          </div>

          <h1 className="page-title" style={{ marginBlockStart: '0.5rem' }}>
            {stand.nombreProyecto}
          </h1>

          <p className="stand-detail-summary">{stand.resumen}</p>

          <dl className="stand-detail-dl">
            <dt>Ubicación</dt>
            <dd>📍 {stand.ubicacion}</dd>
            <dt>Horario</dt>
            <dd>🕐 {stand.horarioExposicion}</dd>
            <dt>Equipo</dt>
            <dd>👥 {stand.integrantes.join(', ')}</dd>
          </dl>

          {/* Botón Web Share */}
          <button className="btn-share" onClick={handleShare} aria-live="polite">
            {shareStatus === 'copied' ? '✅ Enlace copiado' : '🔗 Compartir este stand'}
          </button>
        </div>
      </header>

      {/* Formulario de voto visitante */}
      <section className="vote-section card" aria-labelledby={`${formId}-title`}>
        <h2 id={`${formId}-title`} style={{ marginBlockStart: 0 }}>
          ¿Qué te pareció este proyecto?
        </h2>

        {voteStatus === 'sent' && (
          <p role="status" className="vote-feedback vote-feedback--ok">
            ✅ ¡Gracias por tu voto!
          </p>
        )}
        {voteStatus === 'queued' && (
          <p role="status" className="vote-feedback vote-feedback--queued">
            📶 Sin conexión — tu voto se enviará automáticamente al reconectar.
          </p>
        )}
        {voteStatus === 'error' && (
          <p role="alert" className="vote-feedback vote-feedback--error">
            ⚠️ La votación ya está cerrada para este stand.
          </p>
        )}

        {!voteStatus && (
          <form onSubmit={handleVoteSubmit} id={formId} noValidate>
            {/* Estrellas interactivas */}
            <fieldset className="stars-fieldset">
              <legend>Calificación (obligatorio)</legend>
              <div className="stars-row" role="radiogroup" aria-label="Calificación de 1 a 5 estrellas">
                {[1, 2, 3, 4, 5].map((n) => (
                  <label
                    key={n}
                    className={`star-label ${displayRating >= n ? 'star-label--active' : ''}`}
                    onMouseEnter={() => setHoverRating(n)}
                    onMouseLeave={() => setHoverRating(0)}
                    aria-label={`${n} estrella${n > 1 ? 's' : ''}`}
                  >
                    <input
                      type="radio"
                      name="rating"
                      value={n}
                      checked={rating === n}
                      onChange={() => setRating(n)}
                      className="install-sr-only"
                    />
                    ★
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="vote-comment-label" htmlFor={`${formId}-comment`}>
              Comentario (opcional)
            </label>
            <textarea
              id={`${formId}-comment`}
              className="vote-comment"
              rows={3}
              maxLength={200}
              placeholder="¿Qué destacarías de este proyecto?"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />

            <button
              type="submit"
              className="btn-vote"
              disabled={rating === 0 || voteStatus === 'sending'}
              aria-disabled={rating === 0}
            >
              {voteStatus === 'sending' ? 'Enviando…' : 'Enviar voto'}
            </button>
          </form>
        )}
      </section>
    </article>
  );
}

