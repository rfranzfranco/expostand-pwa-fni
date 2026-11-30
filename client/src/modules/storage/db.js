/**
 * Módulo 5 (Integrante 5) — Capa base de IndexedDB (expoStandDB v1 con idb).
 * Completar los 4 stores e índices definidos en docs/02_SDD_ExpoStand_PWA.md (§3.2).
 */
import { openDB } from 'idb';
import { IDB_CONFIG } from '../../../../shared/contracts.js';

export function openExpoDb() {
  return openDB(IDB_CONFIG.DB_NAME, IDB_CONFIG.DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(IDB_CONFIG.STORES.FAVORITOS)) {
        db.createObjectStore(IDB_CONFIG.STORES.FAVORITOS, { keyPath: 'standCode' });
      }
      if (!db.objectStoreNames.contains(IDB_CONFIG.STORES.OUTBOX_VOTOS)) {
        const store = db.createObjectStore(IDB_CONFIG.STORES.OUTBOX_VOTOS, {
          keyPath: 'clientSubmissionId',
        });
        store.createIndex('by_status', 'status');
        store.createIndex('by_stand', 'standCode');
      }
      if (!db.objectStoreNames.contains(IDB_CONFIG.STORES.OUTBOX_EVALUACIONES)) {
        const store = db.createObjectStore(IDB_CONFIG.STORES.OUTBOX_EVALUACIONES, {
          keyPath: 'clientSubmissionId',
        });
        store.createIndex('by_status', 'status');
        store.createIndex('by_stand', 'standCode');
      }
      if (!db.objectStoreNames.contains(IDB_CONFIG.STORES.SYNC_LOGS)) {
        const store = db.createObjectStore(IDB_CONFIG.STORES.SYNC_LOGS, {
          keyPath: 'id',
          autoIncrement: true,
        });
        store.createIndex('by_time', 'timestamp');
      }
    },
  });
}
