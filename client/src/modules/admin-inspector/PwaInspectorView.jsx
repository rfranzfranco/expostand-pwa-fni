import { useCallback, useEffect, useState } from 'react';
import { IDB_CONFIG, SYNC_TAGS } from '../../../../shared/contracts.js';
import { openExpoDb } from '../storage/db.js';
import { getServerHealth, IS_MOCK_MODE, sendSelfTestPush } from './adminApi.js';
import {
  getPushCapabilities,
  isStandaloneMode,
  showLocalNotificationDemo,
} from './pushClient.js';
import PushOptInBanner from './PushOptInBanner.jsx';
import './admin.css';

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function PwaInspectorView() {
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const inspectAll = useCallback(async () => {
    setBusy(true);
    try {
      const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
      const secureContext = typeof window !== 'undefined' ? window.isSecureContext : false;
      const protocol = typeof window !== 'undefined' ? window.location.protocol : '';
      const standalone = isStandaloneMode();

      // 1. Service Worker
      let swInfo = { supported: 'serviceWorker' in navigator, state: 'Sin registrar', scope: '—', hasWaiting: false };
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          const worker = reg.active || reg.waiting || reg.installing;
          swInfo = {
            supported: true,
            state: worker ? worker.state : 'registrado',
            scope: reg.scope,
            hasWaiting: Boolean(reg.waiting),
          };
        }
      }

      // 2. Cache Storage API
      const cachesSummary = [];
      if ('caches' in window) {
        const names = await caches.keys();
        for (const name of names) {
          const cache = await caches.open(name);
          const keys = await cache.keys();
          cachesSummary.push({ name, entries: keys.length });
        }
      }

      // 3. IndexedDB (expoStandDB)
      let idbSummary = { favoritos: 0, votosTotal: 0, votosPendientes: 0, evalsTotal: 0, evalsPendientes: 0, logs: 0 };
      if ('indexedDB' in window) {
        try {
          const db = await openExpoDb();
          const [favs, votos, evals, logs] = await Promise.all([
            db.getAll(IDB_CONFIG.STORES.FAVORITOS),
            db.getAll(IDB_CONFIG.STORES.OUTBOX_VOTOS),
            db.getAll(IDB_CONFIG.STORES.OUTBOX_EVALUACIONES),
            db.getAll(IDB_CONFIG.STORES.SYNC_LOGS),
          ]);
          idbSummary = {
            favoritos: favs.length,
            votosTotal: votos.length,
            votosPendientes: votos.filter((v) => v.status === 'pending').length,
            evalsTotal: evals.length,
            evalsPendientes: evals.filter((e) => e.status === 'pending').length,
            logs: logs.length,
          };
        } catch {
          idbSummary.error = true;
        }
      }

      // 4. Cuota de almacenamiento
      let quota = { usage: 0, quota: 0, percent: '0 %' };
      if (navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        const usage = est.usage || 0;
        const total = est.quota || 0;
        quota = {
          usage,
          quota: total,
          percent: total > 0 ? `${((usage / total) * 100).toFixed(3)} %` : '0 %',
        };
      }

      // 5. Push Capabilities & Backend Health
      const pushCaps = await getPushCapabilities();
      let serverHealth = null;
      if (!IS_MOCK_MODE) {
        try {
          serverHealth = await getServerHealth();
        } catch {
          serverHealth = { ok: false };
        }
      }

      setReport({
        online,
        secureContext,
        protocol,
        standalone,
        swInfo,
        cachesSummary,
        idbSummary,
        quota,
        pushCaps,
        serverHealth,
        checkedAt: new Date().toLocaleTimeString(),
      });
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    inspectAll();
    window.addEventListener('online', inspectAll);
    window.addEventListener('offline', inspectAll);
    return () => {
      window.removeEventListener('online', inspectAll);
      window.removeEventListener('offline', inspectAll);
    };
  }, [inspectAll]);

  async function handleLocalNotif() {
    setFeedback(null);
    try {
      await showLocalNotificationDemo();
      setFeedback({
        type: 'ok',
        text: 'Notificación Local mostrada directamente desde el navegador (sin servidor Push).',
      });
      await inspectAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err.message });
    }
  }

  async function handleServerPushSelf() {
    setFeedback(null);
    try {
      const caps = await getPushCapabilities();
      if (!caps.subscription) {
        throw new Error('Primero pulsa "Activar avisos de ganadores" para crear tu PushSubscription.');
      }
      await sendSelfTestPush(caps.subscription.toJSON());
      setFeedback({
        type: 'ok',
        text: 'Push VAPID enviado desde Express al servicio Push del navegador. Toca la notificación para ir a /ranking.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err.message });
    }
  }

  async function handleForceSync() {
    setFeedback(null);
    try {
      if (!('serviceWorker' in navigator)) {
        throw new Error('Service Worker no soportado.');
      }
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) throw new Error('No hay Service Worker registrado en este origen.');
      if ('sync' in reg) {
        await reg.sync.register(SYNC_TAGS.VOTOS);
        await reg.sync.register(SYNC_TAGS.EVALUACIONES);
        setFeedback({
          type: 'ok',
          text: `Background Sync registrado (${SYNC_TAGS.VOTOS}, ${SYNC_TAGS.EVALUACIONES}).`,
        });
      } else {
        setFeedback({
          type: 'warn',
          text: 'Este navegador no soporta SyncManager nativo; se usa el fallback automático del evento online.',
        });
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err.message });
    }
  }

  async function handleCheckSwUpdate() {
    setFeedback(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) throw new Error('No hay Service Worker activo.');
      await reg.update();
      await inspectAll();
      setFeedback({ type: 'ok', text: 'Comprobación de actualización de sw.js ejecutada.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err.message });
    }
  }

  return (
    <section className="m7-stack">
      <div className="m7-header-row">
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>
            Inspector Técnico PWA
          </h1>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem', color: 'var(--color-muted)' }}>
            Panel proyectable para la defensa en aula (última lectura: {report?.checkedAt || '—'})
          </p>
        </div>

        <button type="button" className="m7-btn m7-btn-primary" disabled={busy} onClick={inspectAll}>
          {busy ? 'Inspeccionando…' : 'Actualizar diagnóstico'}
        </button>
      </div>

      {feedback && (
        <p
          className={`m7-feedback ${
            feedback.type === 'ok' ? 'is-ok' : feedback.type === 'warn' ? 'is-warn' : 'is-err'
          }`}
          role="status"
        >
          {feedback.text}
        </p>
      )}

      {report && (
        <>
          <div className="card-grid">
            <article className="card">
              <h2 style={{ marginBlock: '0 0.6rem', fontSize: '1rem' }}>Red, HTTPS y Entorno</h2>
              <dl className="m7-kv-list">
                <div className="m7-kv-row">
                  <dt>Conectividad</dt>
                  <dd>{report.online ? 'Online' : 'Offline'}</dd>
                </div>
                <div className="m7-kv-row">
                  <dt>Contexto seguro</dt>
                  <dd>
                    {report.secureContext ? 'Sí' : 'No'} ({report.protocol})
                  </dd>
                </div>
                <div className="m7-kv-row">
                  <dt>Modo visual</dt>
                  <dd>{report.standalone ? 'Standalone (Instalada)' : 'Browser (Pestaña)'}</dd>
                </div>
                <div className="m7-kv-row">
                  <dt>Backend Express</dt>
                  <dd>
                    {IS_MOCK_MODE
                      ? 'Mocks locales'
                      : report.serverHealth?.ok
                        ? `Activo (${report.serverHealth.eventState})`
                        : 'Sin respuesta'}
                  </dd>
                </div>
              </dl>
            </article>

            <article className="card">
              <h2 style={{ marginBlock: '0 0.6rem', fontSize: '1rem' }}>Service Worker</h2>
              <dl className="m7-kv-list">
                <div className="m7-kv-row">
                  <dt>Estado</dt>
                  <dd>{report.swInfo.state}</dd>
                </div>
                <div className="m7-kv-row">
                  <dt>Versión en espera</dt>
                  <dd>{report.swInfo.hasWaiting ? 'Sí (waiting)' : 'No'}</dd>
                </div>
                <div className="m7-kv-row">
                  <dt>Scope</dt>
                  <dd>{report.swInfo.scope}</dd>
                </div>
              </dl>
              <div className="m7-btn-row" style={{ marginBlockStart: '0.75rem' }}>
                <button type="button" className="m7-btn" onClick={handleCheckSwUpdate}>
                  Buscar update SW
                </button>
                <button type="button" className="m7-btn" onClick={handleForceSync}>
                  Forzar Sync
                </button>
              </div>
            </article>

            <article className="card">
              <h2 style={{ marginBlock: '0 0.6rem', fontSize: '1rem' }}>
                Cache Storage API ({report.cachesSummary.length})
              </h2>
              {report.cachesSummary.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--color-muted)', fontSize: '0.9rem' }}>
                  Sin cachés registradas aún (en desarrollo usa <code>build:client</code> + servidor
                  en <code>localhost:4000</code>).
                </p>
              ) : (
                <dl className="m7-kv-list">
                  {report.cachesSummary.map((c) => (
                    <div key={c.name} className="m7-kv-row">
                      <dt>{c.name}</dt>
                      <dd>{c.entries} recurso(s)</dd>
                    </div>
                  ))}
                </dl>
              )}
            </article>

            <article className="card">
              <h2 style={{ marginBlock: '0 0.6rem', fontSize: '1rem' }}>
                IndexedDB (expoStandDB) y Cuota
              </h2>
              <dl className="m7-kv-list">
                <div className="m7-kv-row">
                  <dt>Favoritos</dt>
                  <dd>{report.idbSummary.favoritos}</dd>
                </div>
                <div className="m7-kv-row">
                  <dt>Outbox Votos</dt>
                  <dd>
                    {report.idbSummary.votosPendientes} pend. / {report.idbSummary.votosTotal} total
                  </dd>
                </div>
                <div className="m7-kv-row">
                  <dt>Outbox Evaluaciones</dt>
                  <dd>
                    {report.idbSummary.evalsPendientes} pend. / {report.idbSummary.evalsTotal} total
                  </dd>
                </div>
                <div className="m7-kv-row">
                  <dt>Uso / Cuota</dt>
                  <dd>
                    {formatBytes(report.quota.usage)} / {formatBytes(report.quota.quota)} (
                    {report.quota.percent})
                  </dd>
                </div>
              </dl>
            </article>
          </div>

          <PushOptInBanner rol="visitante" onSubscribed={inspectAll} />

          <article className="card m7-stack">
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
              Laboratorio en Vivo: Notificación Local vs Push API (VAPID)
            </h2>
            <p style={{ margin: 0, color: 'var(--color-muted)', fontSize: '0.9rem' }}>
              Permite demostrar la diferencia teórica expuesta por el Grupo 2: la{' '}
              <strong>Notificación Local</strong> nace en el navegador con la app abierta, mientras
              que la <strong>Push API</strong> viaja firmada con claves VAPID desde Express hacia el
              Service Worker incluso con la app cerrada.
            </p>
            <div className="m7-btn-row">
              <button type="button" className="m7-btn" onClick={handleLocalNotif}>
                1. Probar Notificación Local
              </button>
              <button
                type="button"
                className="m7-btn m7-btn-secondary"
                disabled={IS_MOCK_MODE || !report.pushCaps.subscription}
                onClick={handleServerPushSelf}
              >
                2. Probar Push VAPID (desde Express)
              </button>
            </div>
          </article>
        </>
      )}
    </section>
  );
}
