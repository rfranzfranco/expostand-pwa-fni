import { API_ROUTES } from '../../../../shared/contracts.js';

const BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL) || '';

export const IS_MOCK_MODE =
  typeof import.meta !== 'undefined' &&
  import.meta.env &&
  import.meta.env.VITE_USE_MOCKS === 'true';

async function apiFetch(path, options = {}) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const offlineErr = new Error('Sin conexión a internet (operación Network Only bloqueada).');
    offlineErr.isOffline = true;
    throw offlineErr;
  }

  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
  } catch {
    const netErr = new Error('No se pudo contactar al servidor (sin red o backend apagado).');
    netErr.isOffline = true;
    throw netErr;
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => ({}))
    : {};

  if (!response.ok) {
    const err = new Error(data.error || `Error HTTP ${response.status}`);
    err.status = response.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function getServerHealth() {
  return apiFetch('/api/health');
}

export function getRankingData() {
  return apiFetch(API_ROUTES.RANKING);
}

export function login({ username, password }) {
  return apiFetch(API_ROUTES.AUTH_LOGIN, {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function logout() {
  return apiFetch(API_ROUTES.AUTH_LOGOUT, { method: 'POST' });
}

export function getCurrentUser() {
  return apiFetch(API_ROUTES.AUTH_ME);
}

export function getAdminSummary() {
  return apiFetch('/api/admin/summary');
}

export function closeOfficialEvent() {
  return apiFetch(API_ROUTES.ADMIN_CLOSE_EVENT, {
    method: 'POST',
    body: JSON.stringify({ confirm: true }),
  });
}

export function reopenOfficialEvent() {
  return apiFetch('/api/admin/reopen-event', { method: 'POST' });
}

export function getVapidPublicKey() {
  return apiFetch(API_ROUTES.PUSH_VAPID_PUBLIC_KEY);
}

export function registerPushSubscription(subscription, rol = 'visitante') {
  return apiFetch(API_ROUTES.PUSH_SUBSCRIBE, {
    method: 'POST',
    body: JSON.stringify({ subscription, rol }),
  });
}

export function broadcastPushMessage({ title, body, url = '/ranking' }) {
  return apiFetch(API_ROUTES.PUSH_BROADCAST, {
    method: 'POST',
    body: JSON.stringify({ title, body, url }),
  });
}

export function sendSelfTestPush(subscription) {
  return apiFetch('/api/push/test-self', {
    method: 'POST',
    body: JSON.stringify({ subscription }),
  });
}
