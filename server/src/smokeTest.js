import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from './index.js';

const tmpFile = path.join(os.tmpdir(), `expostand-smoke-${Date.now()}.json`);
const app = createApp({ dataFilePath: tmpFile });

const server = app.listen(0);
await new Promise((resolve) => server.once('listening', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

async function api(pathname, { method = 'GET', body, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  const data = await res.json();
  return { status: res.status, data, setCookie };
}

try {
  // 1. Health & públicos
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  assert.equal(health.data.standsLoaded, 8);

  const stands = await api('/api/stands');
  assert.equal(stands.status, 200);
  assert.equal(stands.data.stands.length, 8);

  const schedule = await api('/api/schedule');
  assert.equal(schedule.status, 200);
  assert.equal(schedule.data.length, 8);

  // 2. Voto visitante + idempotencia (201 -> 200)
  const voteBody = {
    clientSubmissionId: 'smoke-vote-0001',
    standCode: 'ST-01',
    deviceAlias: 'smoke-device',
    calificacion: 5,
    comentario: 'Gran proyecto',
  };
  const v1 = await api('/api/votes', { method: 'POST', body: voteBody });
  assert.equal(v1.status, 201);
  assert.equal(v1.data.idempotent, false);

  const v2 = await api('/api/votes', { method: 'POST', body: voteBody });
  assert.equal(v2.status, 200);
  assert.equal(v2.data.idempotent, true);

  // 3. Evaluación de jurado sin sesión -> 401
  const evalBody = {
    clientSubmissionId: 'smoke-eval-0001',
    standCode: 'ST-01',
    criterios: { innovacion: 24, funcionalidad: 23, presentacion: 22, impacto: 25 },
    observaciones: 'Excelente demo offline',
  };
  const unauthEval = await api('/api/evaluations', { method: 'POST', body: evalBody });
  assert.equal(unauthEval.status, 401);

  // 4. Login Jurado -> cookie HttpOnly -> Evaluación 201 + idempotente 200
  const juryLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { username: 'jurado1', password: process.env.JURY_PASSWORD || 'jurado123' },
  });
  assert.equal(juryLogin.status, 200);
  assert.ok(juryLogin.setCookie && juryLogin.setCookie.includes('HttpOnly'), 'Cookie debe ser HttpOnly');
  const juryCookie = juryLogin.setCookie.split(';')[0];

  const e1 = await api('/api/evaluations', { method: 'POST', body: evalBody, cookie: juryCookie });
  assert.equal(e1.status, 201);
  assert.equal(e1.data.evaluation.puntajeTotal, 94);

  const e2 = await api('/api/evaluations', { method: 'POST', body: evalBody, cookie: juryCookie });
  assert.equal(e2.status, 200);
  assert.equal(e2.data.idempotent, true);

  // 5. Ranking refleja voto + evaluación en ST-01
  const ranking = await api('/api/ranking');
  assert.equal(ranking.status, 200);
  assert.equal(ranking.data.ranking[0].code, 'ST-01');
  assert.equal(ranking.data.ranking[0].votosPublico, 1);
  assert.equal(ranking.data.ranking[0].promedioJurado, 94);

  // 6. Jurado no puede cerrar evento -> 403
  const forbiddenClose = await api('/api/admin/close-event', {
    method: 'POST',
    body: { confirm: true },
    cookie: juryCookie,
  });
  assert.equal(forbiddenClose.status, 403);

  // 7. Login Admin -> Summary -> Cerrar evento -> Voto rechazado 409 -> Reabrir
  const adminLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { username: 'admin', password: process.env.ADMIN_PASSWORD || 'admin123' },
  });
  assert.equal(adminLogin.status, 200);
  const adminCookie = adminLogin.setCookie.split(';')[0];

  const summary = await api('/api/admin/summary', { cookie: adminCookie });
  assert.equal(summary.status, 200);
  assert.equal(summary.data.totals.votos, 1);
  assert.equal(summary.data.totals.evaluaciones, 1);

  const closed = await api('/api/admin/close-event', {
    method: 'POST',
    body: { confirm: true },
    cookie: adminCookie,
  });
  assert.equal(closed.status, 200);
  assert.equal(closed.data.estado, 'cerrado');

  const rejectedVote = await api('/api/votes', {
    method: 'POST',
    body: { ...voteBody, clientSubmissionId: 'smoke-vote-0002' },
  });
  assert.equal(rejectedVote.status, 409);

  const reopened = await api('/api/admin/reopen-event', {
    method: 'POST',
    cookie: adminCookie,
  });
  assert.equal(reopened.status, 200);
  assert.equal(reopened.data.estado, 'activo');

  // 8. VAPID public key endpoint
  const vapid = await api('/api/push/vapid-public-key');
  assert.equal(vapid.status, 200);
  assert.equal(typeof vapid.data.configured, 'boolean');

  console.log('[SmokeTest] OK — Todos los endpoints, RBAC, cookies HttpOnly, idempotencia y cierre 409 pasaron.');
} finally {
  server.close();
  rmSync(tmpFile, { force: true });
}
