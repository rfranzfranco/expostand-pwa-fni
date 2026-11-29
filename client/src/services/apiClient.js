/**
 * Cliente API base con soporte de mocks locales (VITE_USE_MOCKS=true)
 * Permite que los Integrantes 1 al 6 desarrollen en paralelo sin esperar al servidor.
 */
import mockData from '../../../shared/mockStands.json';
import { API_ROUTES } from '../../../shared/contracts.js';

const USE_MOCKS =
  typeof import.meta !== 'undefined' &&
  import.meta.env &&
  import.meta.env.VITE_USE_MOCKS === 'true';

const BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL) || '';

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });

  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} en ${path}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function getStands() {
  if (USE_MOCKS) {
    return { eventState: mockData.event.estado, stands: mockData.stands };
  }
  return request(API_ROUTES.STANDS);
}

export async function getStandByCode(code) {
  if (USE_MOCKS) {
    const found = mockData.stands.find((s) => s.code.toUpperCase() === code.toUpperCase());
    if (!found) {
      const err = new Error('Stand no encontrado');
      err.status = 404;
      throw err;
    }
    return found;
  }
  return request(API_ROUTES.STAND_DETAIL(code));
}

export async function getSchedule() {
  if (USE_MOCKS) {
    return mockData.stands.map(({ code, nombreProyecto, ubicacion, horarioExposicion }) => ({
      code,
      nombreProyecto,
      ubicacion,
      horarioExposicion,
    }));
  }
  return request(API_ROUTES.SCHEDULE);
}

export async function getRanking() {
  if (USE_MOCKS) {
    return {
      eventState: mockData.event.estado,
      updatedAt: new Date().toISOString(),
      ranking: mockData.stands.map((s, idx) => ({
        code: s.code,
        nombreProyecto: s.nombreProyecto,
        categoria: s.categoria,
        votosPublico: Math.max(1, 20 - idx * 2),
        promedioJurado: 92 - idx * 3,
      })),
    };
  }
  return request(API_ROUTES.RANKING);
}

export { request };
