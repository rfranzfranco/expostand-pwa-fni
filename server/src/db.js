import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EVENT_STATES } from '../../shared/contracts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_PATH = path.resolve(__dirname, '../../shared/mockStands.json');
const DEFAULT_DATA_PATH = path.resolve(__dirname, '../data/runtime-state.json');

const seedData = JSON.parse(readFileSync(SEED_PATH, 'utf8'));

let dataFilePath = process.env.DATA_FILE_PATH
  ? path.resolve(process.env.DATA_FILE_PATH)
  : DEFAULT_DATA_PATH;

let state = null;

function buildInitialState() {
  return {
    event: {
      ...seedData.event,
      estado: seedData.event.estado || EVENT_STATES.ACTIVO,
      fechaCierre: seedData.event.fechaCierre ?? null,
    },
    stands: structuredClone(seedData.stands),
    votes: [],
    evaluations: [],
    subscriptions: [],
  };
}

function persistState() {
  const dir = path.dirname(dataFilePath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${dataFilePath}.${process.pid}.tmp`;
  writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  renameSync(tmpPath, dataFilePath);
}

export function initDb(customFilePath) {
  if (customFilePath) {
    dataFilePath = path.resolve(customFilePath);
  }
  if (existsSync(dataFilePath)) {
    try {
      const parsed = JSON.parse(readFileSync(dataFilePath, 'utf8'));
      state = {
        ...buildInitialState(),
        ...parsed,
        stands: Array.isArray(parsed.stands) && parsed.stands.length > 0
          ? parsed.stands
          : structuredClone(seedData.stands),
        votes: Array.isArray(parsed.votes) ? parsed.votes : [],
        evaluations: Array.isArray(parsed.evaluations) ? parsed.evaluations : [],
        subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
      };
      return state;
    } catch {
      // Si el archivo local estuviera dañado, regeneramos desde la semilla
    }
  }
  state = buildInitialState();
  persistState();
  return state;
}

function getState() {
  if (!state) {
    initDb();
  }
  return state;
}

export function getEvent() {
  return getState().event;
}

export function getStands() {
  const s = getState();
  return s.stands.map((stand) => {
    const standVotes = s.votes.filter((v) => v.standCode === stand.code);
    const standEvals = s.evaluations.filter((e) => e.standCode === stand.code);
    return {
      ...stand,
      votosPublico: standVotes.length,
      evaluacionesJurado: standEvals.length,
    };
  });
}

export function getStandByCode(code) {
  const normalized = String(code || '').trim().toUpperCase();
  return getStands().find((item) => item.code.toUpperCase() === normalized) || null;
}

export function getSchedule() {
  return [...getState().stands]
    .sort((a, b) => a.horarioExposicion.localeCompare(b.horarioExposicion))
    .map(({ code, nombreProyecto, categoria, ubicacion, horarioExposicion }) => ({
      code,
      nombreProyecto,
      categoria,
      ubicacion,
      horarioExposicion,
    }));
}

export function saveVote(voteInput) {
  const s = getState();
  const existing = s.votes.find((v) => v.clientSubmissionId === voteInput.clientSubmissionId);
  if (existing) {
    return { created: false, record: existing };
  }

  const record = {
    clientSubmissionId: voteInput.clientSubmissionId,
    standCode: voteInput.standCode.toUpperCase(),
    deviceAlias: voteInput.deviceAlias || 'visitante-anonimo',
    calificacion: Number(voteInput.calificacion),
    comentario: String(voteInput.comentario || '').trim().slice(0, 280),
    creadoEn: voteInput.creadoEn || new Date().toISOString(),
    recibidoEn: new Date().toISOString(),
  };

  s.votes.push(record);
  persistState();
  return { created: true, record };
}

export function saveEvaluation(evalInput) {
  const s = getState();
  const existing = s.evaluations.find((e) => e.clientSubmissionId === evalInput.clientSubmissionId);
  if (existing) {
    return { created: false, record: existing };
  }

  const record = {
    clientSubmissionId: evalInput.clientSubmissionId,
    standCode: evalInput.standCode.toUpperCase(),
    juradoId: evalInput.juradoId,
    juradoNombre: evalInput.juradoNombre,
    criterios: evalInput.criterios,
    puntajeTotal: evalInput.puntajeTotal,
    observaciones: String(evalInput.observaciones || '').trim().slice(0, 500),
    creadoEn: evalInput.creadoEn || new Date().toISOString(),
    recibidoEn: new Date().toISOString(),
  };

  s.evaluations.push(record);
  persistState();
  return { created: true, record };
}

export function getEvaluationsByJurado(juradoId) {
  return getState().evaluations.filter((e) => e.juradoId === juradoId);
}

/**
 * Ranking combinado transparente:
 * - promedioJurado (0..100) pesa 70 %
 * - promedioEstrellas normalizado a 0..100 ((estrellas / 5) * 100) pesa 30 %
 */
export function computeRanking() {
  const s = getState();
  const rows = s.stands.map((stand) => {
    const standVotes = s.votes.filter((v) => v.standCode === stand.code);
    const standEvals = s.evaluations.filter((e) => e.standCode === stand.code);

    const votosPublico = standVotes.length;
    const promedioEstrellas = votosPublico
      ? Number((standVotes.reduce((acc, v) => acc + v.calificacion, 0) / votosPublico).toFixed(2))
      : 0;
    const puntajePublicoNorm = Number(((promedioEstrellas / 5) * 100).toFixed(2));

    const evaluacionesJurado = standEvals.length;
    const promedioJurado = evaluacionesJurado
      ? Number((standEvals.reduce((acc, e) => acc + e.puntajeTotal, 0) / evaluacionesJurado).toFixed(2))
      : 0;

    const puntajeFinal = Number((promedioJurado * 0.7 + puntajePublicoNorm * 0.3).toFixed(2));

    return {
      code: stand.code,
      nombreProyecto: stand.nombreProyecto,
      categoria: stand.categoria,
      ubicacion: stand.ubicacion,
      votosPublico,
      promedioEstrellas,
      puntajePublicoNorm,
      evaluacionesJurado,
      promedioJurado,
      puntajeFinal,
    };
  });

  rows.sort((a, b) => {
    if (b.puntajeFinal !== a.puntajeFinal) return b.puntajeFinal - a.puntajeFinal;
    if (b.promedioJurado !== a.promedioJurado) return b.promedioJurado - a.promedioJurado;
    return b.votosPublico - a.votosPublico;
  });

  return rows.map((row, idx) => ({ posicion: idx + 1, ...row }));
}

export function closeEvent() {
  const s = getState();
  s.event = {
    ...s.event,
    estado: EVENT_STATES.CERRADO,
    fechaCierre: new Date().toISOString(),
  };
  persistState();
  return s.event;
}

export function reopenEvent() {
  const s = getState();
  s.event = {
    ...s.event,
    estado: EVENT_STATES.ACTIVO,
    fechaCierre: null,
  };
  persistState();
  return s.event;
}

export function upsertSubscription({ subscription, rol }) {
  const s = getState();
  const idx = s.subscriptions.findIndex((item) => item.subscription.endpoint === subscription.endpoint);
  const entry = {
    subscription,
    rol: rol || 'visitante',
    updatedAt: new Date().toISOString(),
  };
  if (idx >= 0) {
    s.subscriptions[idx] = entry;
  } else {
    s.subscriptions.push(entry);
  }
  persistState();
  return { totalSubscriptions: s.subscriptions.length };
}

export function getSubscriptions() {
  return [...getState().subscriptions];
}

export function removeSubscriptionsByEndpoints(endpoints) {
  if (!endpoints || endpoints.length === 0) return 0;
  const s = getState();
  const toRemove = new Set(endpoints);
  const before = s.subscriptions.length;
  s.subscriptions = s.subscriptions.filter((item) => !toRemove.has(item.subscription.endpoint));
  const removed = before - s.subscriptions.length;
  if (removed > 0) {
    persistState();
  }
  return removed;
}

export function getAdminSummary() {
  const s = getState();
  const ranking = computeRanking();
  return {
    event: s.event,
    totals: {
      stands: s.stands.length,
      votos: s.votes.length,
      evaluaciones: s.evaluations.length,
      suscriptoresPush: s.subscriptions.length,
    },
    top3: ranking.slice(0, 3),
    recentVotes: s.votes.slice(-5).reverse(),
    recentEvaluations: s.evaluations.slice(-5).reverse(),
  };
}
