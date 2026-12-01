/**
 * Módulo 6 (Integrante 6) — Background Sync dentro del Service Worker.
 *
 * Procesa las colas 'outbox_votos' y 'outbox_evaluaciones' de expoStandDB cuando
 * el navegador (Chromium) dispara los tags 'sync-votos' / 'sync-evaluaciones'.
 * Es idempotente gracias a clientSubmissionId y notifica a la UI por BroadcastChannel.
 */
import {
  API_ROUTES,
  IDB_CONFIG,
  SYNC_STATUS,
  SYNC_TAGS,
  SW_MESSAGES,
} from '../../../../shared/contracts.js';
import { openExpoDb } from '../storage/db.js';

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL) || '';

const VOTE_STORE = IDB_CONFIG.STORES.OUTBOX_VOTOS;
const EVAL_STORE = IDB_CONFIG.STORES.OUTBOX_EVALUACIONES;
const LOG_STORE = IDB_CONFIG.STORES.SYNC_LOGS;

const TAGS = {
  [SYNC_TAGS.VOTOS]: { store: VOTE_STORE, route: API_ROUTES.VOTES },
  [SYNC_TAGS.EVALUACIONES]: { store: EVAL_STORE, route: API_ROUTES.EVALUATIONS },
};

async function addLog(type, detail, ok) {
  try {
    const db = await openExpoDb();
    await db.add(LOG_STORE, {
      timestamp: new Date().toISOString(),
      type,
      detail,
      ok: Boolean(ok),
    });
  } catch {
    // Log best-effort.
  }
}

function broadcast(payload) {
  try {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(SW_MESSAGES.BROADCAST_CHANNEL);
    channel.postMessage(payload);
    channel.close();
  } catch {
    // Sin BroadcastChannel: la UI se actualizará al reconectar o por sondeo.
  }
}

async function countPending() {
  const db = await openExpoDb();
  const [votes, evaluations] = await Promise.all([
    db.getAll(VOTE_STORE),
    db.getAll(EVAL_STORE),
  ]);

  return (
    votes.filter((item) => item.status === SYNC_STATUS.PENDING).length +
    evaluations.filter((item) => item.status === SYNC_STATUS.PENDING).length
  );
}

async function updateBadge(pending) {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.setAppBadge !== 'function') return;

    if (pending > 0) {
      await navigator.setAppBadge(pending);
    } else if (typeof navigator.clearAppBadge === 'function') {
      await navigator.clearAppBadge();
    }
  } catch {
    // Badging API opcional.
  }
}

async function postItem(route, payload) {
  return fetch(`${API_BASE}${route}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

async function readError(response) {
  try {
    const body = await response.json();
    return body?.error || `HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
}

async function processTag(tag) {
  const config = TAGS[tag];
  if (!config) return null;

  const db = await openExpoDb();
  const all = await db.getAll(config.store);
  const pending = all.filter((item) => item.status === SYNC_STATUS.PENDING);

  const summary = { tag, total: pending.length, synced: 0, rejected: 0, retry: 0 };

  for (const item of pending) {
    try {
      const response = await postItem(config.route, item);

      if (response.ok) {
        await db.put(config.store, {
          ...item,
          status: SYNC_STATUS.SYNCED,
          sincronizadoEn: new Date().toISOString(),
          errorMsg: null,
        });
        summary.synced += 1;
        continue;
      }

      if ([409, 401, 403, 422].includes(response.status)) {
        const message = await readError(response);
        await db.put(config.store, {
          ...item,
          status: SYNC_STATUS.REJECTED,
          errorMsg: message,
          rechazadoEn: new Date().toISOString(),
        });
        summary.rejected += 1;
        continue;
      }

      await db.put(config.store, {
        ...item,
        intentos: (item.intentos || 0) + 1,
        ultimoIntentoEn: new Date().toISOString(),
      });
      summary.retry += 1;
    } catch {
      await db.put(config.store, {
        ...item,
        intentos: (item.intentos || 0) + 1,
        ultimoIntentoEn: new Date().toISOString(),
      });
      summary.retry += 1;
    }
  }

  const pendingLeft = await countPending();
  await updateBadge(pendingLeft);
  await addLog(
    `bg-sync-${tag}`,
    `${summary.synced}/${summary.total} sincronizados, ${summary.rejected} rechazados, ${summary.retry} reintentos`,
    summary.retry === 0,
  );

  broadcast({
    type: 'SYNC_COMPLETE',
    source: 'service-worker',
    tag,
    summary,
    pending: pendingLeft,
  });

  return { summary, pendingLeft };
}

async function handleSync(event) {
  const result = await processTag(event.tag);
  if (result && result.summary.retry > 0) {
    // Rechazar la promesa hace que el navegador reintente el tag con backoff.
    throw new Error(`Reintento pendiente para ${event.tag}`);
  }
}

export function registerSyncHandlers() {
  if (self.__expoSyncHandlersRegistered) return;
  self.__expoSyncHandlersRegistered = true;

  self.addEventListener('sync', (event) => {
    if (!TAGS[event.tag]) return;
    event.waitUntil(handleSync(event));
  });
}
