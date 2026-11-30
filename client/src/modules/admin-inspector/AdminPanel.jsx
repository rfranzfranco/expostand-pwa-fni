import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EVENT_STATES, ROLES } from '../../../../shared/contracts.js';
import {
  broadcastPushMessage,
  closeOfficialEvent,
  getAdminSummary,
  getCurrentUser,
  IS_MOCK_MODE,
  logout,
  reopenOfficialEvent,
} from './adminApi.js';
import './admin.css';

export default function AdminPanel() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [pushTitle, setPushTitle] = useState('Resultados Oficiales — Feria FNI');
  const [pushBody, setPushBody] = useState('');
  const [pushUrl, setPushUrl] = useState('/ranking');
  const closeDialogRef = useRef(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const me = await getCurrentUser();
      setUser(me.user);
      if (me.user?.rol === ROLES.ADMIN) {
        const s = await getAdminSummary();
        setSummary(s);
        const winner = s.top3?.[0];
        if (winner) {
          setPushBody((prev) =>
            prev ||
            `¡Ganador 1.er lugar: ${winner.code} — ${winner.nombreProyecto} (${winner.puntajeFinal} pts)! Toca para ver el podio completo.`,
          );
        }
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (IS_MOCK_MODE) {
      setLoading(false);
      return;
    }
    loadAll();
  }, [loadAll]);

  async function executeOfficialClose() {
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await closeOfficialEvent();
      setFeedback({
        type: 'ok',
        text: `Acta oficial cerrada el ${new Date(res.fechaCierre).toLocaleString()}. Nuevos votos/evaluaciones quedarán bloqueados (HTTP 409).`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err.isOffline
          ? 'Operación bloqueada: el cierre oficial exige conexión activa (estrategia Network Only).'
          : err.message,
      });
    } finally {
      setActionBusy(false);
    }
  }

  function handleCloseDialogDismiss() {
    const dialog = closeDialogRef.current;
    if (!dialog) return;
    const choice = dialog.returnValue;
    dialog.returnValue = '';
    if (choice === 'confirm') {
      executeOfficialClose();
    }
  }

  async function handleReopen() {
    setActionBusy(true);
    setFeedback(null);
    try {
      await reopenOfficialEvent();
      setFeedback({ type: 'ok', text: 'Evento reabierto a estado activo para ensayos.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleBroadcast(e) {
    e.preventDefault();
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await broadcastPushMessage({
        title: pushTitle,
        body: pushBody,
        url: pushUrl,
      });
      setFeedback({
        type: 'ok',
        text: `Difusión Push ejecutada: ${res.sent} enviada(s), ${res.failed} fallida(s), ${res.removedExpired} expirada(s) limpiada(s).`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleLogoutAndSwitch() {
    setActionBusy(true);
    try {
      await logout();
      setUser(null);
      setSummary(null);
      navigate('/login');
    } catch (err) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setActionBusy(false);
    }
  }

  if (IS_MOCK_MODE) {
    return (
      <section className="m7-stack">
        <h1 className="page-title">Panel del Comité Organizador</h1>
        <p className="m7-feedback is-warn">
          El Panel Admin requiere el backend Express activo (<code>VITE_USE_MOCKS=false</code> en{' '}
          <code>client/.env.local</code>).
        </p>
      </section>
    );
  }

  if (loading) {
    return <p>Cargando panel del Comité Organizador…</p>;
  }

  if (!user || user.rol !== ROLES.ADMIN) {
    return (
      <section className="card m7-stack" style={{ maxInlineSize: '34rem' }}>
        <h1 className="page-title" style={{ margin: 0 }}>
          Acceso restringido al Comité Organizador
        </h1>
        <p style={{ margin: 0, color: 'var(--color-muted)' }}>
          {user ? (
            <>
              Tu sesión actual es <strong>{user.nombre}</strong> (rol <code>{user.rol}</code>).
              Necesitas cambiar a una cuenta de rol <strong>admin</strong> para gestionar el cierre
              oficial y las notificaciones Push masivas.
            </>
          ) : (
            <>
              Necesitas iniciar sesión con una cuenta de rol <strong>admin</strong> para cerrar la
              votación oficial o emitir avisos Push masivos.
            </>
          )}
        </p>
        <div className="m7-btn-row">
          <Link className="m7-btn m7-btn-primary" to="/login">
            {user ? 'Cambiar de usuario' : 'Ir a Iniciar Sesión'}
          </Link>
        </div>
      </section>
    );
  }

  const isClosed = summary?.event?.estado === EVENT_STATES.CERRADO;

  return (
    <section className="m7-stack">
      <div className="m7-header-row">
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>
            Panel del Comité Organizador
          </h1>
          <p style={{ margin: '0.2rem 0 0', color: 'var(--color-muted)', fontSize: '0.88rem' }}>
            Sesión activa: <strong>{user.nombre}</strong> (<code>{user.username}</code>)
          </p>
        </div>

        <div className="m7-btn-row">
          <span className={`m7-pill ${isClosed ? 'm7-pill-danger' : 'm7-pill-ok'}`}>
            {isClosed ? 'Estado: Cerrado' : 'Estado: Activo'}
          </span>
          <button type="button" className="m7-btn" onClick={loadAll}>
            Refrescar métricas
          </button>
          <button
            type="button"
            className="m7-btn"
            disabled={actionBusy}
            onClick={handleLogoutAndSwitch}
          >
            Cambiar usuario / Salir
          </button>
        </div>
      </div>

      {feedback && (
        <p className={`m7-feedback ${feedback.type === 'ok' ? 'is-ok' : 'is-err'}`} role="status">
          {feedback.text}
        </p>
      )}

      {summary && (
        <div className="m7-kpi-grid">
          <div className="m7-kpi">
            <div className="m7-kpi-label">Stands registrados</div>
            <div className="m7-kpi-value">{summary.totals.stands}</div>
          </div>
          <div className="m7-kpi">
            <div className="m7-kpi-label">Votos sincronizados</div>
            <div className="m7-kpi-value">{summary.totals.votos}</div>
          </div>
          <div className="m7-kpi">
            <div className="m7-kpi-label">Evaluaciones jurado</div>
            <div className="m7-kpi-value">{summary.totals.evaluaciones}</div>
          </div>
          <div className="m7-kpi">
            <div className="m7-kpi-label">Suscriptores Push</div>
            <div className="m7-kpi-value">{summary.totals.suscriptoresPush}</div>
          </div>
        </div>
      )}

      <div className="card m7-stack">
        <div className="m7-header-row">
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>1. Cierre Oficial de Acta (Network Only)</h2>
          <span className="m7-pill m7-pill-warn">Prohibido en modo offline</span>
        </div>
        <p style={{ margin: 0, color: 'var(--color-muted)', fontSize: '0.9rem' }}>
          Al cerrar la votación, el servidor bloquea nuevos votos y evaluaciones con{' '}
          <code>HTTP 409 Conflict</code> y consolida el podio oficial. Si el dispositivo está en
          Modo Avión, la petición falla explícitamente sin encolarse.
        </p>

        <div className="m7-btn-row">
          <button
            type="button"
            className="m7-btn m7-btn-danger"
            disabled={actionBusy || isClosed}
            onClick={() => closeDialogRef.current?.showModal()}
          >
            {isClosed ? 'Votación ya cerrada' : 'Cerrar votación oficial'}
          </button>

          {isClosed && (
            <button
              type="button"
              className="m7-btn"
              disabled={actionBusy}
              onClick={handleReopen}
            >
              Reabrir evento (solo ensayos)
            </button>
          )}
        </div>
      </div>

      <div className="card m7-stack">
        <div className="m7-header-row">
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
            2. Difusión Push de Ganadores (web-push + VAPID)
          </h2>
          <span className={`m7-pill ${summary?.pushConfigured ? 'm7-pill-ok' : 'm7-pill-danger'}`}>
            {summary?.pushConfigured ? 'VAPID listo' : 'VAPID sin configurar'}
          </span>
        </div>

        <form className="m7-form" onSubmit={handleBroadcast}>
          <div className="m7-field">
            <label htmlFor="m7-push-title">Título de la notificación</label>
            <input
              id="m7-push-title"
              type="text"
              required
              maxLength={90}
              value={pushTitle}
              onChange={(e) => setPushTitle(e.target.value)}
            />
          </div>

          <div className="m7-field">
            <label htmlFor="m7-push-body">Mensaje para los dispositivos suscritos</label>
            <textarea
              id="m7-push-body"
              rows={3}
              required
              maxLength={240}
              value={pushBody}
              onChange={(e) => setPushBody(e.target.value)}
            />
          </div>

          <div className="m7-field">
            <label htmlFor="m7-push-url">Ruta que se abrirá al tocar la notificación</label>
            <input
              id="m7-push-url"
              type="text"
              required
              value={pushUrl}
              onChange={(e) => setPushUrl(e.target.value)}
            />
          </div>

          <div className="m7-btn-row">
            <button
              type="submit"
              className="m7-btn m7-btn-secondary"
              disabled={actionBusy || !summary?.pushConfigured}
            >
              {actionBusy
                ? 'Enviando Push…'
                : `Enviar Push a ${summary?.totals?.suscriptoresPush ?? 0} suscriptor(es)`}
            </button>
          </div>
        </form>
      </div>

      {/* Modal nativo <dialog> sin role/aria-modal redundantes (modern-web-guidance: dialog) */}
      <dialog
        ref={closeDialogRef}
        className="m7-dialog"
        aria-labelledby="close-event-dialog-title"
        onClose={handleCloseDialogDismiss}
      >
        <h1 id="close-event-dialog-title">¿Confirmar cierre oficial de la feria?</h1>
        <p style={{ margin: 0, color: 'var(--color-muted)', fontSize: '0.92rem' }}>
          Esta acción se ejecuta directamente contra el servidor (<em>Network Only</em>) y rechazará
          nuevos votos de visitantes y evaluaciones de jurados.
        </p>
        <form method="dialog" className="m7-dialog-actions">
          <button type="submit" value="cancel" className="m7-btn" autoFocus>
            Cancelar
          </button>
          <button type="submit" value="confirm" className="m7-btn m7-btn-danger">
            Sí, cerrar votación
          </button>
        </form>
      </dialog>
    </section>
  );
}
