/**
 * Módulo 5 (Integrante 5) — Rúbrica de evaluación para jurados.
 *
 * Permite elegir un stand (catálogo o código manual), calificar los cuatro
 * criterios del contrato, ver el total en tiempo real y registrar la evaluación:
 *
 *  - Con red y sesión: intenta `POST /api/evaluations` (Network Only).
 *  - Sin red, modo demo o fallo de red: la guarda en `outbox_evaluaciones`
 *    con estado `pending` para que M6 la sincronice.
 *
 * El envío nunca guarda usuario, cookie ni token en el cliente: la sesión viaja
 * en la cookie httpOnly que el navegador añade con `credentials: 'include'`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  API_ROUTES,
  RUBRIC_CRITERIA,
  SW_MESSAGES,
  SYNC_STATUS,
} from '../../../../shared/contracts.js';
import { getStands, request } from '../../services/apiClient.js';
import {
  enqueueEvaluation,
  getEvaluations,
  getPendingCounts,
  recordSyncedEvaluation,
} from './db.js';
import './storage.css';

/** Límite del campo de observaciones, alineado con el formulario. */
const MAX_OBSERVACIONES = 500;

/** Evento para que M6 actualice el badge y la UI al cambiar la cola. */
const QUEUE_CHANGED_EVENT = 'expostand:queue-changed';

const USE_MOCKS =
  typeof import.meta !== 'undefined' &&
  import.meta.env &&
  import.meta.env.VITE_USE_MOCKS === 'true';

/** Etiquetas legibles para los estados de la cola definidos en el contrato. */
const STATUS_LABELS = {
  [SYNC_STATUS.PENDING]: 'Pendiente',
  [SYNC_STATUS.SYNCED]: 'Sincronizada',
  [SYNC_STATUS.REJECTED]: 'Rechazada',
};

/** Valores vacíos de los criterios del contrato (todos empiezan sin calificar). */
function emptyCriteria() {
  return Object.fromEntries(RUBRIC_CRITERIA.map(({ key }) => [key, '']));
}

/**
 * UUID v4 para `clientSubmissionId`. Usa `crypto.randomUUID()` cuando el
 * navegador lo ofrece (requiere contexto seguro) y si no, un respaldo simple.
 */
function createSubmissionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

/** `navigator.onLine` puede no existir en entornos de prueba. */
function isOnline() {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Fecha desconocida';
  return date.toLocaleString('es-BO', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function JuryRubricView() {
  // Catálogo (dependencia opcional: si falla, se usa el código manual).
  const [stands, setStands] = useState([]);
  const [catalogStatus, setCatalogStatus] = useState('loading'); // loading | ready | error
  const [catalogError, setCatalogError] = useState(null);
  const [manualMode, setManualMode] = useState(false);

  // Verificación suave de sesión: no bloquea el formulario.
  const [sessionState, setSessionState] = useState('checking'); // checking | ok | anonymous | unknown | demo

  // Formulario de rúbrica.
  const [standCode, setStandCode] = useState('');
  const [values, setValues] = useState(emptyCriteria);
  const [observaciones, setObservaciones] = useState('');
  const [feedback, setFeedback] = useState(null); // { type: 'ok' | 'error', text }
  const [saving, setSaving] = useState(false);

  // Se conserva el id del intento actual para no duplicar si el envío falla.
  const submissionIdRef = useRef(null);
  // Cerrojo síncrono: evita dos POST antes de que React repinte el botón.
  const submittingRef = useRef(false);

  // Evaluaciones locales (todos los estados) y contador de pendientes.
  const [evaluations, setEvaluations] = useState([]);
  const [counts, setCounts] = useState({ votos: 0, evaluaciones: 0, total: 0 });
  const [queueStatus, setQueueStatus] = useState('loading'); // loading | ready | error
  const [queueError, setQueueError] = useState(null);

  // Carga el catálogo para el selector. Es opcional: sin él se ingresa el código.
  useEffect(() => {
    let active = true;
    getStands()
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data?.stands) ? data.stands : [];
        setStands(list);
        setCatalogStatus('ready');
        if (!list.length) setManualMode(true);
      })
      .catch((err) => {
        if (!active) return;
        setCatalogError(
          err instanceof Error ? err.message : 'No se pudo cargar el catálogo',
        );
        setCatalogStatus('error');
        setManualMode(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Verificación suave de sesión (SDD §4). No guarda usuario ni token.
  useEffect(() => {
    if (USE_MOCKS) {
      setSessionState('demo');
      return undefined;
    }

    let active = true;
    request(API_ROUTES.AUTH_ME)
      .then(() => {
        if (active) setSessionState('ok');
      })
      .catch((error) => {
        if (!active) return;
        // 401: aviso con enlace a /login. Sin red u otro error: no bloquear.
        setSessionState(error?.status === 401 ? 'anonymous' : 'unknown');
      });

    return () => {
      active = false;
    };
  }, []);

  // Lee todas las evaluaciones locales y el contador de pendientes.
  const refreshQueue = useCallback(async () => {
    setQueueStatus('loading');
    setQueueError(null);
    try {
      const [items, pendingCounts] = await Promise.all([
        getEvaluations(),
        getPendingCounts(),
      ]);
      setEvaluations(items);
      setCounts(pendingCounts);
      setQueueStatus('ready');
    } catch (err) {
      setQueueError(
        err instanceof Error ? err.message : 'No se pudo leer IndexedDB',
      );
      setQueueStatus('error');
    }
  }, []);

  useEffect(() => {
    refreshQueue();
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const channel = new BroadcastChannel(SW_MESSAGES.BROADCAST_CHANNEL);
    const onMessage = () => refreshQueue();
    channel.addEventListener('message', onMessage);
    return () => {
      channel.removeEventListener('message', onMessage);
      channel.close();
    };
  }, [refreshQueue]);

  // Oculta los avisos: los errores duran más que las confirmaciones.
  useEffect(() => {
    if (!feedback) return undefined;
    const timer = setTimeout(
      () => setFeedback(null),
      feedback.type === 'error' ? 8000 : 4000,
    );
    return () => clearTimeout(timer);
  }, [feedback]);

  // Puntaje total en tiempo real: suma de los criterios con valor numérico.
  const total = useMemo(
    () =>
      RUBRIC_CRITERIA.reduce((sum, { key }) => {
        const raw = values[key];
        if (raw === '' || raw === null || raw === undefined) return sum;
        const value = Number(raw);
        return sum + (Number.isFinite(value) ? value : 0);
      }, 0),
    [values],
  );

  function handleCriterionChange(key, value) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  function handleCatalogSelect(event) {
    const value = event.target.value;
    if (value === '__manual__') {
      setManualMode(true);
      setStandCode('');
      return;
    }
    setStandCode(value);
  }

  function toggleManualMode() {
    setManualMode((prev) => !prev);
    setStandCode('');
  }

  function resetForm() {
    setValues(emptyCriteria());
    setObservaciones('');
    setStandCode('');
  }

  /** Guarda el intento en la cola local y avisa a M6 para el badge. */
  async function enqueueLocal(payload, code, reason) {
    await enqueueEvaluation(payload);
    submissionIdRef.current = null;
    resetForm();

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(QUEUE_CHANGED_EVENT));
    }

    await refreshQueue();
    setFeedback({
      type: 'ok',
      text:
        reason === 'server'
          ? `El servidor no pudo recibir la evaluación de ${code}; quedó guardada para reintentar.`
          : `Evaluación de ${code} guardada. Se enviará al reconectar.`,
    });
  }

  /**
   * Traduce la respuesta HTTP. Los errores de sesión/negocio no se encolan;
   * los fallos de red o del servidor sí, para no perder la evaluación.
   */
  async function handleSendError(error, payload, code) {
    const status = error && typeof error === 'object' ? error.status : undefined;

    if (status === 401) {
      setFeedback({
        type: 'error',
        text: 'No hay sesión de jurado activa. Inicia sesión para enviar; la evaluación no se guardó.',
      });
      return;
    }
    if (status === 403) {
      setFeedback({
        type: 'error',
        text: 'Tu usuario no tiene rol de jurado. La evaluación no se guardó.',
      });
      return;
    }
    if (status === 409) {
      setFeedback({
        type: 'error',
        text: 'El evento ya está cerrado; no se pueden enviar más evaluaciones.',
      });
      return;
    }
    if (status === 422) {
      setFeedback({
        type: 'error',
        text: 'El servidor rechazó los datos. Revisa los criterios e intenta de nuevo.',
      });
      return;
    }

    // Sin respuesta HTTP (red caída) o error 5xx: encolar para reintentar.
    await enqueueLocal(payload, code, status ? 'server' : 'offline');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submittingRef.current || saving) return; // Evita dobles envíos.
    setFeedback(null);

    const code = standCode.trim();
    if (!code) {
      setFeedback({
        type: 'error',
        text: 'Selecciona un stand o ingresa su código.',
      });
      return;
    }

    // Validación estricta: enteros dentro del rango de cada criterio.
    const criterios = {};
    for (const { key, label, max } of RUBRIC_CRITERIA) {
      const raw = values[key];
      if (raw === '' || raw === null || raw === undefined) {
        setFeedback({
          type: 'error',
          text: `Completa el criterio “${label}”.`,
        });
        return;
      }
      const valor = Number(raw);
      if (!Number.isInteger(valor) || valor < 0 || valor > max) {
        setFeedback({
          type: 'error',
          text: `“${label}” debe ser un entero entre 0 y ${max}.`,
        });
        return;
      }
      criterios[key] = valor;
    }

    if (observaciones.length > MAX_OBSERVACIONES) {
      setFeedback({
        type: 'error',
        text: `Las observaciones superan los ${MAX_OBSERVACIONES} caracteres.`,
      });
      return;
    }

    // Si ya había un intento fallido, se reutiliza su id (idempotencia).
    if (!submissionIdRef.current) submissionIdRef.current = createSubmissionId();

    const payload = {
      clientSubmissionId: submissionIdRef.current,
      standCode: code,
      criterios,
      puntajeTotal: Object.values(criterios).reduce((sum, value) => sum + value, 0),
      observaciones: observaciones.trim(),
      creadoEn: new Date().toISOString(),
    };

    setSaving(true);
    submittingRef.current = true;
    try {
      // Modo demo o sin conexión: no se intenta red, se encola directamente.
      if (USE_MOCKS || !isOnline()) {
        await enqueueLocal(payload, code, 'offline');
        return;
      }

      // Envío online (Network Only, cookie httpOnly vía credentials include).
      try {
        await request(API_ROUTES.EVALUATIONS, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } catch (error) {
        await handleSendError(error, payload, code);
        return;
      }

      // 201/200: el servidor aceptó la evaluación.
      submissionIdRef.current = null;
      resetForm();

      // Se conserva el registro local como `synced` para el historial y la UI.
      try {
        await recordSyncedEvaluation(payload);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(QUEUE_CHANGED_EVENT));
        }
        await refreshQueue();
      } catch {
        // El envío ya fue exitoso: un fallo local no debe reportarse como error.
      }

      setFeedback({
        type: 'ok',
        text: `Evaluación de ${code} enviada al servidor.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: `No se pudo procesar la evaluación: ${
          err instanceof Error ? err.message : 'error desconocido'
        }.`,
      });
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  }

  const showManualInput =
    manualMode ||
    catalogStatus === 'error' ||
    (catalogStatus === 'ready' && stands.length === 0);

  return (
    <section className="m5-jury">
      <header className="m5-header">
        <h1 className="page-title" style={{ marginBlockEnd: 0 }}>
          Modo Jurado — Rúbrica de Evaluación
        </h1>
        <span className="m5-pill">Envío online + offline</span>
      </header>

      {USE_MOCKS && (
        <p className="m5-demo-banner" role="status">
          Modo demo: catálogo simulado y sin backend. Las evaluaciones se guardan
          en este dispositivo y quedan pendientes de envío.
        </p>
      )}

      {sessionState === 'anonymous' && (
        <p className="m5-auth-note" role="status">
          No hay sesión de jurado iniciada. Puedes guardar en el dispositivo,
          pero para enviar directamente necesitas{' '}
          <Link to="/login">iniciar sesión</Link>.
        </p>
      )}

      {feedback && (
        <p
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`m5-feedback${feedback.type === 'error' ? ' is-error' : ''}`}
        >
          {feedback.text}
        </p>
      )}

      <form className="m5-form card" onSubmit={handleSubmit} noValidate>
        {/* Selector de stand con respaldo de código manual */}
        <div className="m5-field">
          <label
            className="m5-label"
            htmlFor={showManualInput ? 'm5-stand-code' : 'm5-stand-select'}
          >
            Stand evaluado
          </label>

          {catalogStatus === 'loading' && (
            <p className="m5-hint" aria-busy="true">
              Cargando stands…
            </p>
          )}

          {!showManualInput && catalogStatus === 'ready' && stands.length > 0 && (
            <select
              id="m5-stand-select"
              className="m5-select"
              value={standCode}
              onChange={handleCatalogSelect}
            >
              <option value="">— Selecciona un stand —</option>
              {stands.map((stand) => (
                <option key={stand.code} value={stand.code}>
                  {stand.code} · {stand.nombreProyecto}
                </option>
              ))}
              <option value="__manual__">Otro código manual…</option>
            </select>
          )}

          {showManualInput && (
            <input
              id="m5-stand-code"
              className="m5-input"
              type="text"
              autoComplete="off"
              placeholder="Ej. ST-01"
              value={standCode}
              onChange={(event) => setStandCode(event.target.value)}
              aria-describedby="m5-stand-help"
            />
          )}

          <div className="m5-inline-row">
            <span id="m5-stand-help" className="m5-hint">
              {catalogStatus === 'error'
                ? 'No se pudo cargar el catálogo; ingresa el código manualmente.'
                : showManualInput
                  ? 'Escribe el código del stand tal como figura en la feria.'
                  : 'Elige un stand del catálogo o ingresa su código manual.'}
            </span>

            {stands.length > 0 && (
              <button
                type="button"
                className="m5-link-button"
                onClick={toggleManualMode}
              >
                {manualMode ? 'Elegir de la lista' : 'Ingresar código manual'}
              </button>
            )}
          </div>

          {catalogError && <span className="m5-hint">{catalogError}</span>}
        </div>

        {/* Criterios de la rúbrica (0–25 cada uno) */}
        <fieldset className="m5-fieldset">
          <legend className="m5-label">
            Criterios de evaluación (0–25 cada uno)
          </legend>
          <div className="m5-criteria">
            {RUBRIC_CRITERIA.map(({ key, label, max }) => (
              <div key={key} className="m5-criterion">
                <label className="m5-criterion-label" htmlFor={`m5-${key}`}>
                  {label}
                </label>
                <div className="m5-criterion-inputs">
                  <input
                    id={`m5-${key}`}
                    className="m5-input m5-input--number"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={max}
                    step={1}
                    value={values[key]}
                    onChange={(event) =>
                      handleCriterionChange(key, event.target.value)
                    }
                  />
                  <span className="m5-criterion-max">/ {max}</span>
                </div>
              </div>
            ))}
          </div>
        </fieldset>

        {/* Puntaje total calculado, no editable */}
        <div className="m5-total" role="group" aria-label="Puntaje total">
          <span className="m5-total-label">
            Puntaje total <small>(automático)</small>
          </span>
          <output className="m5-total-value">
            {total}
            <span className="m5-total-max">/100</span>
          </output>
        </div>

        {/* Observaciones con contador */}
        <div className="m5-field">
          <label className="m5-label" htmlFor="m5-observaciones">
            Observaciones <span className="m5-hint">(opcional)</span>
          </label>
          <textarea
            id="m5-observaciones"
            className="m5-textarea"
            rows={3}
            maxLength={MAX_OBSERVACIONES}
            value={observaciones}
            onChange={(event) => setObservaciones(event.target.value)}
            placeholder="Comentarios para el acta del jurado…"
          />
          <span className="m5-counter">
            {observaciones.length} / {MAX_OBSERVACIONES}
          </span>
        </div>

        <div className="m5-actions">
          <button type="submit" className="m5-primary" disabled={saving}>
            {saving ? 'Procesando…' : 'Guardar evaluación'}
          </button>
        </div>
        <p className="m5-hint m5-actions-hint">
          Con conexión se envía al servidor; si no hay red, queda pendiente en
          este dispositivo.
        </p>
      </form>

      {/* Evaluaciones guardadas localmente */}
      <section className="m5-queue" aria-label="Evaluaciones guardadas">
        <div className="m5-header">
          <h2 className="m5-subtitle">Evaluaciones en este dispositivo</h2>
          <span className="m5-pill">
            {counts.evaluaciones}{' '}
            {counts.evaluaciones === 1 ? 'pendiente' : 'pendientes'}
          </span>
        </div>

        {queueStatus === 'loading' && (
          <p aria-busy="true">Leyendo evaluaciones…</p>
        )}

        {queueStatus === 'error' && (
          <div className="m5-empty card" role="alert">
            <p>No se pudo leer la cola local: {queueError}</p>
            <button type="button" className="m5-retry" onClick={refreshQueue}>
              Reintentar
            </button>
          </div>
        )}

        {queueStatus === 'ready' && evaluations.length === 0 && (
          <div className="m5-empty card">
            <p>No hay evaluaciones guardadas.</p>
            <p>
              Completa la rúbrica y pulsa <strong>Guardar evaluación</strong>. Si
              no hay conexión, quedará pendiente aquí.
            </p>
          </div>
        )}

        {queueStatus === 'ready' && evaluations.length > 0 && (
          <ul className="m5-eval-list">
            {evaluations.map((evaluacion) => (
              <li
                key={evaluacion.clientSubmissionId}
                className="card m5-eval-item"
              >
                <div className="m5-eval-main">
                  <div className="m5-eval-head">
                    <span className="badge-code">{evaluacion.standCode}</span>
                    <span
                      className={`m5-status m5-status--${evaluacion.status}`}
                    >
                      {STATUS_LABELS[evaluacion.status] || evaluacion.status}
                    </span>
                  </div>
                  <p className="m5-eval-meta">
                    Total <strong>{evaluacion.puntajeTotal}/100</strong> ·{' '}
                    {formatDate(evaluacion.creadoEn)}
                  </p>
                  {evaluacion.observaciones && (
                    <p className="m5-eval-obs">{evaluacion.observaciones}</p>
                  )}
                  {evaluacion.status === SYNC_STATUS.REJECTED &&
                    evaluacion.errorMsg && (
                      <p className="m5-eval-error" role="note">
                        Motivo: {evaluacion.errorMsg}
                      </p>
                    )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
