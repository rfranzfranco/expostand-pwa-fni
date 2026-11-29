/**
 * Contratos compartidos congelados — ExpoStand PWA (v1.0)
 * Referencia normativa: docs/02_SDD_ExpoStand_PWA.md
 *
 * IMPORTANTE: Cualquier cambio en estas constantes o esquemas debe
 * acordarse en grupo y actualizarse en el SDD antes de fusionar a develop.
 */

export const API_ROUTES = {
  STANDS: '/api/stands',
  STAND_DETAIL: (code) => `/api/stands/${encodeURIComponent(code)}`,
  SCHEDULE: '/api/schedule',
  RANKING: '/api/ranking',
  VOTES: '/api/votes',
  EVALUATIONS: '/api/evaluations',
  AUTH_LOGIN: '/api/auth/login',
  AUTH_LOGOUT: '/api/auth/logout',
  AUTH_ME: '/api/auth/me',
  ADMIN_CLOSE_EVENT: '/api/admin/close-event',
  PUSH_VAPID_PUBLIC_KEY: '/api/push/vapid-public-key',
  PUSH_SUBSCRIBE: '/api/push/subscribe',
  PUSH_BROADCAST: '/api/push/broadcast',
};

export const EVENT_STATES = {
  ACTIVO: 'activo',
  CERRADO: 'cerrado',
};

export const SYNC_STATUS = {
  PENDING: 'pending',
  SYNCED: 'synced',
  REJECTED: 'rejected',
};

export const ROLES = {
  VISITANTE: 'visitante',
  JURADO: 'jurado',
  ADMIN: 'admin',
};

export const IDB_CONFIG = {
  DB_NAME: 'expoStandDB',
  DB_VERSION: 1,
  STORES: {
    FAVORITOS: 'favoritos',
    OUTBOX_VOTOS: 'outbox_votos',
    OUTBOX_EVALUACIONES: 'outbox_evaluaciones',
    SYNC_LOGS: 'sync_logs',
  },
};

export const CACHE_NAMES = {
  IMAGES: 'expostand-images-v1',
  CATALOG: 'expostand-catalog-v1',
  RANKING: 'expostand-ranking-v1',
};

export const SYNC_TAGS = {
  VOTOS: 'sync-votos',
  EVALUACIONES: 'sync-evaluaciones',
};

export const SW_MESSAGES = {
  SKIP_WAITING: 'SKIP_WAITING',
  BROADCAST_CHANNEL: 'expostand-sync',
};

export const RUBRIC_CRITERIA = [
  { key: 'innovacion', label: 'Innovación y originalidad', max: 25 },
  { key: 'funcionalidad', label: 'Funcionalidad técnica', max: 25 },
  { key: 'presentacion', label: 'Defensa y presentación', max: 25 },
  { key: 'impacto', label: 'Impacto y aplicabilidad', max: 25 },
];

/**
 * @typedef {Object} StandProyecto
 * @property {string} code
 * @property {string} nombreProyecto
 * @property {string} categoria
 * @property {string[]} integrantes
 * @property {string} resumen
 * @property {string} ubicacion
 * @property {string} horarioExposicion
 * @property {string} posterUrl
 */

/**
 * @typedef {Object} VoteSubmission
 * @property {string} clientSubmissionId - UUID v4 generado en cliente (idempotencia)
 * @property {string} standCode
 * @property {string} deviceAlias
 * @property {number} calificacion - Entero de 1 a 5
 * @property {string} comentario
 * @property {string} creadoEn - ISO-8601
 */

/**
 * @typedef {Object} JuryEvaluationSubmission
 * @property {string} clientSubmissionId - UUID v4 generado en cliente (idempotencia)
 * @property {string} standCode
 * @property {{ innovacion: number, funcionalidad: number, presentacion: number, impacto: number }} criterios
 * @property {number} puntajeTotal - Suma 0..100
 * @property {string} observaciones
 * @property {string} creadoEn - ISO-8601
 */
