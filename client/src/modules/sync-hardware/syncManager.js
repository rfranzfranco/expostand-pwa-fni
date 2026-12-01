/**
 * Módulo 6 (Integrante 6) — Orquestador de sincronización en el cliente.
 *
 * Responsabilidades:
 *  - Encolar votos/evaluaciones en IndexedDB cuando no hay red o falla el POST.
 *  - Registrar Background Sync ('sync-votos' / 'sync-evaluaciones') si el navegador lo soporta.
 *  - Fallback progresivo con el evento `online` para Safari/Firefox (sin SyncManager).
 *  - Publicar cambios de la cola por BroadcastChannel('expostand-sync') y actualizar el Badge.
 */
import {
  API_ROUTES,
  IDB_CONFIG,
  SYNC_STATUS,
  SYNC_TAGS,
  SW_MESSAGES,
} from '../../../../shared/contracts.js';
import { openExpoDb } from '../storage/db.js';
import { setAppBadgeCount } from './badgeHelper.js';

const VOTE_STORE = IDB_CONFIG.STORES.OUTBOX_VOTOS;
const EVAL_STORE = IDB_CONFIG.STORES.OUTBOX_EVALUACIONES;
const LOG_STORE = IDB_CONFIG.STORES.SYNC_LOGS;

const ROUTE_BY_STORE = {
  [VOTE_STORE]: API_ROUTES.VOTES,
  [EVAL_STORE]: API_ROUTES.EVALUATIONS,
};

const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL) || '';

export const IS_MOCK_MODE =
  typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_USE_MOCKS === 'true';

let broadcastChannel = null;
let broadcastChannelResolved = false;
let activeFlush = null;

export function uuidv4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function getDeviceAlias() {
  const key = 'expo_device_alias';

  try {
    let alias = sessionStorage.getItem(key);
    if (!alias) {
      alias = `anon-${Math.random().toString(36).slice(2, 6)}`;
      sessionStorage.setItem(key, alias);
    }
    return alias;
  } catch {
    return 'anon-local';
  }
}

function getChannel() {
  if (broadcastChannelResolved) return broadcastChannel;
  broadcastChannelResolved = true;

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      broadcastChannel = new BroadcastChannel(SW_MESSAGES.BROADCAST_CHANNEL);
    }
  } catch {
    broadcastChannel = null;
  }

  return broadcastChannel;
}

function broadcast(payload) {
  const channel = getChannel();
  if (!channel) return;

  try {
    channel.postMessage(payload);
  } catch {
    // El canal puede estar cerrado tras recargar la pestaña.
  }
}

export async function addSyncLog(type, detail, ok) {
  try {
    const db = await openExpoDb();
    await db.add(LOG_STORE, {
      timestamp: new Date().toISOString(),
      type,
      detail,
      ok: Boolean(ok),
    });
  } catch {
    // El log es informativo; nunca debe romper la sincronización.
  }
}

async function getStore(store) {
  const db = await openExpoDb();
  return db.getAll(store);
}

export async function getPendingItems(store) {
  const items = await getStore(store);
  return items.filter((item) => item.status === SYNC_STATUS.PENDING);
}

export async function getPendingCount() {
  try {
    const [votes, evaluations] = await Promise.all([
      getPendingItems(VOTE_STORE),
      getPendingItems(EVAL_STORE),
    ]);
    return votes.length + evaluations.length;
  } catch {
    return 0;
  }
}

export async function refreshAppBadge() {
  const pending = await getPendingCount();
  await setAppBadgeCount(pending);
  return pending;
}

async function putItem(store, item) {
  const db = await openExpoDb();
  await db.put(store, item);
}

async function patchItem(store, clientSubmissionId, patch) {
  const db = await openExpoDb();
  const current = await db.get(store, clientSubmissionId);
  if (!current) return null;

  const updated = { ...current, ...patch };
  await db.put(store, updated);
  return updated;
}

export async function enqueueVote(vote) {
  const item = {
    ...vote,
    clientSubmissionId: vote.clientSubmissionId || uuidv4(),
    deviceAlias: vote.deviceAlias || getDeviceAlias(),
    status: SYNC_STATUS.PENDING,
    intentos: 0,
    encoladoEn: new Date().toISOString(),
  };

  await putItem(VOTE_STORE, item);
  await addSyncLog('voto-encolado', `${item.standCode} · ${item.clientSubmissionId}`, true);

  const pending = await refreshAppBadge();
  await requestBackgroundSync(SYNC_TAGS.VOTOS);
  broadcast({ type: 'OUTBOX_CHANGED', store: VOTE_STORE, tag: SYNC_TAGS.VOTOS, pending });

  return item;
}

export async function enqueueEvaluation(evaluation) {
  const item = {
    ...evaluation,
    clientSubmissionId: evaluation.clientSubmissionId || uuidv4(),
    status: SYNC_STATUS.PENDING,
    intentos: 0,
    encoladoEn: new Date().toISOString(),
  };

  await putItem(EVAL_STORE, item);
  await addSyncLog('evaluacion-encolada', `${item.standCode} · ${item.clientSubmissionId}`, true);

  const pending = await refreshAppBadge();
  await requestBackgroundSync(SYNC_TAGS.EVALUACIONES);
  broadcast({
    type: 'OUTBOX_CHANGED',
    store: EVAL_STORE,
    tag: SYNC_TAGS.EVALUACIONES,
    pending,
  });

  return item;
}

async function postJson(route, payload) {
  const response = await fetch(`${API_BASE}${route}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  return { status: response.status, ok: response.ok, body };
}

function rejectionMessage(status, body) {
  if (status === 409) {
    return body?.error || 'La votación ya está cerrada para este stand.';
  }
  if (status === 401 || status === 403) {
    return body?.error || 'Tu sesión no es válida; inicia sesión otra vez como jurado.';
  }
  return body?.error || `La solicitud fue rechazada (HTTP ${status}).`;
}

async function attemptSend(route, payload) {
  if (IS_MOCK_MODE && isOnline()) {
    return { outcome: 'sent', status: 200, body: { mock: true, route } };
  }

  try {
    const { status, ok, body } = await postJson(route, payload);

    if (ok) return { outcome: 'sent', status, body };
    if (status === 409 || status === 401 || status === 403 || status === 422) {
      return { outcome: 'rejected', status, body, message: rejectionMessage(status, body) };
    }
    return { outcome: 'retry', status, body };
  } catch {
    return { outcome: 'retry', networkError: true };
  }
}

async function deliverPending(store, item) {
  const route = ROUTE_BY_STORE[store];
  const result = await attemptSend(route, item);

  if (result.outcome === 'sent') {
    await patchItem(store, item.clientSubmissionId, {
      status: SYNC_STATUS.SYNCED,
      sincronizadoEn: new Date().toISOString(),
      errorMsg: null,
    });
    return 'synced';
  }

  if (result.outcome === 'rejected') {
    await patchItem(store, item.clientSubmissionId, {
      status: SYNC_STATUS.REJECTED,
      errorMsg: result.message,
      rechazadoEn: new Date().toISOString(),
    });
    return 'rejected';
  }

  await patchItem(store, item.clientSubmissionId, {
    intentos: (item.intentos || 0) + 1,
    ultimoIntentoEn: new Date().toISOString(),
  });
  return 'retry';
}

async function runFlush(tag) {
  const stores =
    tag === SYNC_TAGS.VOTOS
      ? [VOTE_STORE]
      : tag === SYNC_TAGS.EVALUACIONES
        ? [EVAL_STORE]
        : [VOTE_STORE, EVAL_STORE];

  const summary = {
    votos: { total: 0, synced: 0, rejected: 0, retry: 0 },
    evaluaciones: { total: 0, synced: 0, rejected: 0, retry: 0 },
    pendientes: 0,
  };

  for (const store of stores) {
    const bucket = store === VOTE_STORE ? summary.votos : summary.evaluaciones;
    const pending = await getPendingItems(store);
    bucket.total = pending.length;

    for (const item of pending) {
      const outcome = await deliverPending(store, item);
      bucket[outcome] += 1;
    }
  }

  summary.pendientes = await refreshAppBadge();

  const detail = `Votos ${summary.votos.synced}/${summary.votos.total}, evaluaciones ${summary.evaluaciones.synced}/${summary.evaluaciones.total}, pendientes ${summary.pendientes}`;
  const fullySynced = summary.pendientes === 0;
  await addSyncLog('sync-manual', detail, fullySynced);

  broadcast({ type: 'SYNC_COMPLETE', tag: tag || 'all', summary, pending: summary.pendientes });

  return summary;
}

export function flushOutbox(tag) {
  if (activeFlush) return activeFlush;

  activeFlush = runFlush(tag).finally(() => {
    activeFlush = null;
  });

  return activeFlush;
}

function isOnline() {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

export async function submitVoteOrQueue(vote) {
  const payload = {
    clientSubmissionId: vote.clientSubmissionId || uuidv4(),
    standCode: vote.standCode,
    deviceAlias: vote.deviceAlias || getDeviceAlias(),
    calificacion: vote.calificacion,
    comentario: vote.comentario ?? '',
    creadoEn: vote.creadoEn || new Date().toISOString(),
  };

  if (isOnline()) {
    const result = await attemptSend(API_ROUTES.VOTES, payload);

    if (result.outcome === 'sent') {
      await addSyncLog('voto-enviado', `${payload.standCode} · ${payload.clientSubmissionId}`, true);
      await refreshAppBadge();
      return { queued: false, status: SYNC_STATUS.SYNCED, body: result.body };
    }

    if (result.outcome === 'rejected') {
      await addSyncLog('voto-rechazado', result.message, false);
      return { queued: false, status: SYNC_STATUS.REJECTED, message: result.message };
    }
  }

  const item = await enqueueVote(payload);
  return { queued: true, status: SYNC_STATUS.PENDING, item };
}

export async function submitEvaluationOrQueue(evaluation) {
  const payload = {
    clientSubmissionId: evaluation.clientSubmissionId || uuidv4(),
    standCode: evaluation.standCode,
    criterios: evaluation.criterios || {},
    puntajeTotal: evaluation.puntajeTotal,
    observaciones: evaluation.observaciones ?? '',
    creadoEn: evaluation.creadoEn || new Date().toISOString(),
  };

  if (isOnline()) {
    const result = await attemptSend(API_ROUTES.EVALUATIONS, payload);

    if (result.outcome === 'sent') {
      await addSyncLog(
        'evaluacion-enviada',
        `${payload.standCode} · ${payload.clientSubmissionId}`,
        true,
      );
      await refreshAppBadge();
      return { queued: false, status: SYNC_STATUS.SYNCED, body: result.body };
    }

    if (result.outcome === 'rejected') {
      await addSyncLog('evaluacion-rechazada', result.message, false);
      return { queued: false, status: SYNC_STATUS.REJECTED, message: result.message };
    }
  }

  const item = await enqueueEvaluation(payload);
  return { queued: true, status: SYNC_STATUS.PENDING, item };
}

export function isBackgroundSyncSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'SyncManager' in window
  );
}

export async function requestBackgroundSync(tag) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration || !('sync' in registration)) return false;

    await registration.sync.register(tag);
    return true;
  } catch {
    return false;
  }
}

export function initSyncManager(onEvent) {
  if (typeof window === 'undefined') return () => {};

  const emit = (payload) => {
    if (typeof onEvent === 'function') onEvent(payload);
  };

  const handleMessage = (event) => {
    const data = event.data || {};
    refreshAppBadge();
    emit(data);
  };

  const handleOnline = async () => {
    emit({ type: 'ONLINE' });

    const [votesRegistered, evaluationsRegistered] = await Promise.all([
      requestBackgroundSync(SYNC_TAGS.VOTOS),
      requestBackgroundSync(SYNC_TAGS.EVALUACIONES),
    ]);

    if (!votesRegistered || !evaluationsRegistered) {
      const summary = await flushOutbox();
      emit({ type: 'SYNC_COMPLETE', tag: 'fallback-online', summary, pending: summary.pendientes });
    } else {
      emit({ type: 'SYNC_REQUESTED' });
    }
  };

  const handleOffline = () => emit({ type: 'OFFLINE' });

  const handleQueueChanged = () => {
    requestBackgroundSync(SYNC_TAGS.EVALUACIONES);
    requestBackgroundSync(SYNC_TAGS.VOTOS);
    refreshAppBadge().then((pending) => emit({ type: 'PENDING_CHANGED', pending }));
  };

  const channel = getChannel();
  if (channel) channel.addEventListener('message', handleMessage);

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  window.addEventListener('expostand:queue-changed', handleQueueChanged);

  refreshAppBadge().then((pending) => emit({ type: 'PENDING_CHANGED', pending }));

  return () => {
    if (channel) channel.removeEventListener('message', handleMessage);
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    window.removeEventListener('expostand:queue-changed', handleQueueChanged);
  };
}
