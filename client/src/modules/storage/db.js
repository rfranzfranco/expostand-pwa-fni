/**
 * Módulo 5 (Integrante 5) — Capa de persistencia IndexedDB (expoStandDB v1).
 *
 * Implementa el esquema del SDD §3.2 y la API que consumirán la UI de M5 y el
 * Integrante 6 (Background Sync). No guarda credenciales ni tokens: cada payload
 * se sanea con una lista blanca de campos del contrato.
 */
import { openDB } from 'idb';
import {
  IDB_CONFIG,
  RUBRIC_CRITERIA,
  SYNC_STATUS,
} from '../../../../shared/contracts.js';

const { STORES } = IDB_CONFIG;
const OUTBOX_STORES = new Set([STORES.OUTBOX_VOTOS, STORES.OUTBOX_EVALUACIONES]);
const ALL_STORES = new Set(Object.values(STORES));

/** Fecha ISO usada en registros y bitácora. */
const now = () => new Date().toISOString();

// ── Conexión ──────────────────────────────────────────────────────
// Promesa memoizada: una sola conexión por pestaña.
let dbPromise = null;

export function openExpoDb() {
  if (!dbPromise) {
    dbPromise = openDB(IDB_CONFIG.DB_NAME, IDB_CONFIG.DB_VERSION, {
      // Crea los 4 object stores e índices exactos del SDD §3.2.
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORES.FAVORITOS)) {
          db.createObjectStore(STORES.FAVORITOS, { keyPath: 'standCode' });
        }

        if (!db.objectStoreNames.contains(STORES.OUTBOX_VOTOS)) {
          const store = db.createObjectStore(STORES.OUTBOX_VOTOS, {
            keyPath: 'clientSubmissionId',
          });
          store.createIndex('by_status', 'status');
          store.createIndex('by_stand', 'standCode');
        }

        if (!db.objectStoreNames.contains(STORES.OUTBOX_EVALUACIONES)) {
          const store = db.createObjectStore(STORES.OUTBOX_EVALUACIONES, {
            keyPath: 'clientSubmissionId',
          });
          store.createIndex('by_status', 'status');
          store.createIndex('by_stand', 'standCode');
        }

        if (!db.objectStoreNames.contains(STORES.SYNC_LOGS)) {
          const store = db.createObjectStore(STORES.SYNC_LOGS, {
            keyPath: 'id',
            autoIncrement: true,
          });
          store.createIndex('by_time', 'timestamp');
        }
      },
      // Otra pestaña pide actualizar el esquema: cerramos para no bloquearla.
      blocking() {
        if (!dbPromise) return;
        dbPromise
          .then((db) => {
            db.close();
            dbPromise = null;
          })
          .catch(() => {
            dbPromise = null;
          });
      },
      terminated() {
        dbPromise = null;
      },
    }).catch((error) => {
      // Permite reintentar la apertura (modo privado, cuota, etc.).
      dbPromise = null;
      throw error;
    });
  }

  return dbPromise;
}

// ── Validaciones y saneamiento ────────────────────────────────────
function requireString(value, field) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError(`Campo requerido: ${field}`);
  }
  return value.trim();
}

function assertStore(storeName) {
  if (!ALL_STORES.has(storeName)) {
    throw new TypeError(`Object store desconocido: ${storeName}`);
  }
}

function assertOutboxStore(storeName) {
  if (!OUTBOX_STORES.has(storeName)) {
    throw new TypeError(`Se esperaba un store de cola: ${storeName}`);
  }
}

/** Copia solo los campos de VoteSubmission (descarta datos ajenos al contrato). */
function sanitizeVote(payload = {}) {
  const clientSubmissionId = requireString(payload.clientSubmissionId, 'clientSubmissionId');
  const standCode = requireString(payload.standCode, 'standCode');
  const calificacion = Number(payload.calificacion);

  if (!Number.isInteger(calificacion) || calificacion < 1 || calificacion > 5) {
    throw new RangeError('calificacion debe ser un entero entre 1 y 5');
  }

  return {
    clientSubmissionId,
    standCode,
    deviceAlias:
      typeof payload.deviceAlias === 'string' && payload.deviceAlias.trim()
        ? payload.deviceAlias
        : 'anon',
    calificacion,
    comentario: typeof payload.comentario === 'string' ? payload.comentario : '',
    creadoEn: typeof payload.creadoEn === 'string' ? payload.creadoEn : now(),
  };
}

/** Copia solo los campos de JuryEvaluationSubmission y recalcula el total. */
function sanitizeEvaluation(payload = {}) {
  const clientSubmissionId = requireString(payload.clientSubmissionId, 'clientSubmissionId');
  const standCode = requireString(payload.standCode, 'standCode');
  const criterios = {};

  for (const { key, max } of RUBRIC_CRITERIA) {
    const valor = Number(payload.criterios?.[key]);
    if (!Number.isInteger(valor) || valor < 0 || valor > max) {
      throw new RangeError(`Criterio ${key} debe ser un entero entre 0 y ${max}`);
    }
    criterios[key] = valor;
  }

  return {
    clientSubmissionId,
    standCode,
    criterios,
    // El total siempre se deriva de los criterios, nunca se confía en el cliente.
    puntajeTotal: Object.values(criterios).reduce((suma, valor) => suma + valor, 0),
    observaciones:
      typeof payload.observaciones === 'string' ? payload.observaciones : '',
    creadoEn: typeof payload.creadoEn === 'string' ? payload.creadoEn : now(),
  };
}

// ── Outbox (votos y evaluaciones) ─────────────────────────────────
/** Inserta un voto como pendiente; repetir el mismo id no lo duplica. */
export async function enqueueVote(payload) {
  return enqueueOutbox(STORES.OUTBOX_VOTOS, sanitizeVote(payload));
}

/** Inserta una evaluación de jurado como pendiente (idempotente por id). */
export async function enqueueEvaluation(payload) {
  return enqueueOutbox(STORES.OUTBOX_EVALUACIONES, sanitizeEvaluation(payload));
}

async function enqueueOutbox(storeName, data) {
  const db = await openExpoDb();
  const existente = await db.get(storeName, data.clientSubmissionId);
  if (existente) return existente; // Misma submission: se conserva el registro original.

  const record = { ...data, status: SYNC_STATUS.PENDING };
  await db.put(storeName, record);
  return record;
}

/** Devuelve los registros pendientes de un store de cola, del más antiguo al más nuevo. */
export async function getPendingItems(storeName) {
  assertOutboxStore(storeName);
  const db = await openExpoDb();
  const items = await db.getAllFromIndex(storeName, 'by_status', SYNC_STATUS.PENDING);
  return items.sort((a, b) => String(a.creadoEn).localeCompare(String(b.creadoEn)));
}

export function getPendingVotes() {
  return getPendingItems(STORES.OUTBOX_VOTOS);
}

export function getPendingEvaluations() {
  return getPendingItems(STORES.OUTBOX_EVALUACIONES);
}

/**
 * Guarda una evaluación que el servidor ya confirmó, para conservar el
 * historial local con estado `synced`. No vuelve a entrar en la cola.
 */
export async function recordSyncedEvaluation(payload) {
  const db = await openExpoDb();
  const record = {
    ...sanitizeEvaluation(payload),
    status: SYNC_STATUS.SYNCED,
  };
  await db.put(STORES.OUTBOX_EVALUACIONES, record);
  await addSyncLog({
    type: `${STORES.OUTBOX_EVALUACIONES}:${SYNC_STATUS.SYNCED}`,
    detail: `${record.standCode} · ${record.clientSubmissionId}`,
    ok: true,
  });
  return record;
}

/** Todas las evaluaciones locales (cualquier estado), de la más reciente a la más antigua. */
export async function getEvaluations() {
  assertOutboxStore(STORES.OUTBOX_EVALUACIONES);
  const db = await openExpoDb();
  const items = await db.getAll(STORES.OUTBOX_EVALUACIONES);
  return items.sort((a, b) =>
    String(b.creadoEn).localeCompare(String(a.creadoEn)),
  );
}

/** Totales usados por la UI y, más adelante, por el badge del Integrante 6. */
export async function getPendingCounts() {
  const db = await openExpoDb();
  const [votos, evaluaciones] = await Promise.all([
    db.countFromIndex(STORES.OUTBOX_VOTOS, 'by_status', SYNC_STATUS.PENDING),
    db.countFromIndex(STORES.OUTBOX_EVALUACIONES, 'by_status', SYNC_STATUS.PENDING),
  ]);
  return { votos, evaluaciones, total: votos + evaluaciones };
}

/** Recupera un registro por su clientSubmissionId. */
export async function getItem(storeName, clientSubmissionId) {
  assertStore(storeName);
  requireString(clientSubmissionId, 'clientSubmissionId');
  const db = await openExpoDb();
  return db.get(storeName, clientSubmissionId);
}

/** Marca un registro de la cola como sincronizado. */
export async function markSynced(storeName, clientSubmissionId) {
  return updateOutboxStatus(storeName, clientSubmissionId, SYNC_STATUS.SYNCED);
}

/** Marca un registro como rechazado y conserva el motivo para la UI. */
export async function markRejected(storeName, clientSubmissionId, errorMsg = '') {
  return updateOutboxStatus(
    storeName,
    clientSubmissionId,
    SYNC_STATUS.REJECTED,
    errorMsg,
  );
}

async function updateOutboxStatus(storeName, clientSubmissionId, status, errorMsg = '') {
  assertOutboxStore(storeName);
  requireString(clientSubmissionId, 'clientSubmissionId');

  const db = await openExpoDb();
  const record = await db.get(storeName, clientSubmissionId);
  if (!record) {
    throw new Error(`No existe ${clientSubmissionId} en ${storeName}`);
  }

  const updated = { ...record, status };
  if (status === SYNC_STATUS.REJECTED) {
    updated.errorMsg = errorMsg || 'Rechazado por el servidor';
  } else {
    delete updated.errorMsg;
  }

  await db.put(storeName, updated);
  await addSyncLog({
    type: `${storeName}:${status}`,
    detail: clientSubmissionId,
    ok: status === SYNC_STATUS.SYNCED,
  });
  return updated;
}

/** Elimina los registros ya sincronizados para evitar que la cola crezca sin límite. */
export async function removeSyncedItems(storeName) {
  assertOutboxStore(storeName);
  const db = await openExpoDb();
  const keys = await db.getAllKeysFromIndex(
    storeName,
    'by_status',
    SYNC_STATUS.SYNCED,
  );
  if (!keys.length) return 0;

  const tx = db.transaction(storeName, 'readwrite');
  await Promise.all(keys.map((key) => tx.store.delete(key)));
  await tx.done;
  return keys.length;
}

// ── Favoritos ─────────────────────────────────────────────────────
/** Agrega o quita un favorito. Devuelve true si quedó guardado. */
export async function toggleFavorite({ standCode, nombreProyecto } = {}) {
  const code = requireString(standCode, 'standCode');
  const db = await openExpoDb();
  const existente = await db.get(STORES.FAVORITOS, code);

  if (existente) {
    await db.delete(STORES.FAVORITOS, code);
    return false;
  }

  await db.put(STORES.FAVORITOS, {
    standCode: code,
    nombreProyecto:
      typeof nombreProyecto === 'string' && nombreProyecto.trim()
        ? nombreProyecto.trim()
        : code,
    guardadoEn: now(),
  });
  return true;
}

/** Lista los favoritos, primero los guardados más recientemente. */
export async function getFavorites() {
  const db = await openExpoDb();
  const favoritos = await db.getAll(STORES.FAVORITOS);
  return favoritos.sort((a, b) =>
    String(b.guardadoEn).localeCompare(String(a.guardadoEn)),
  );
}

export async function isFavorite(standCode) {
  if (!standCode) return false;
  const db = await openExpoDb();
  return (await db.get(STORES.FAVORITOS, standCode)) !== undefined;
}

// ── Bitácora para el Inspector PWA ────────────────────────────────
/** Agrega una entrada legible a sync_logs. */
export async function addSyncLog({ type = 'info', detail = '', ok = true } = {}) {
  const db = await openExpoDb();
  const log = {
    timestamp: now(),
    type: String(type),
    detail: String(detail),
    ok: Boolean(ok),
  };
  const id = await db.add(STORES.SYNC_LOGS, log);
  return { id, ...log };
}

/** Devuelve las últimas entradas (por defecto 50), de la más reciente a la más antigua. */
export async function getSyncLogs(limit = 50) {
  const db = await openExpoDb();
  const logs = await db.getAllFromIndex(STORES.SYNC_LOGS, 'by_time');
  const max = Number.isInteger(limit) && limit > 0 ? limit : 50;
  return logs.slice(-max).reverse();
}

export async function clearSyncLogs() {
  const db = await openExpoDb();
  await db.clear(STORES.SYNC_LOGS);
}
