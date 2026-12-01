import { Router } from 'express';
import { API_ROUTES, ROLES } from '../../../shared/contracts.js';
import {
  authenticateUser,
  createSessionToken,
  getCookieOptions,
  requireRole,
  SESSION_COOKIE_NAME,
} from '../auth.js';
import { closeEvent, getAdminSummary, reopenEvent } from '../db.js';
import { getVapidStatus } from '../push.js';

const router = Router();

router.post(API_ROUTES.AUTH_LOGIN, (req, res) => {
  const { username, password } = req.body || {};
  const user = authenticateUser(username, password);
  if (!user) {
    return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
  }
  const token = createSessionToken(user);
  res.cookie(SESSION_COOKIE_NAME, token, getCookieOptions(req));
  return res.json({ user });
});

router.post(API_ROUTES.AUTH_LOGOUT, (req, res) => {
  const opts = getCookieOptions(req);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: opts.httpOnly,
    sameSite: opts.sameSite,
    secure: opts.secure,
    path: opts.path,
  });
  return res.json({ ok: true });
});

router.get(API_ROUTES.AUTH_ME, (req, res) => {
  if (!req.user) {
    return res.status(401).json({ error: 'No autenticado.' });
  }
  return res.json({ user: req.user });
});

router.get('/api/admin/summary', requireRole(ROLES.ADMIN), (_req, res) => {
  const summary = getAdminSummary();
  return res.json({
    ...summary,
    pushConfigured: getVapidStatus().configured,
  });
});

router.post(API_ROUTES.ADMIN_CLOSE_EVENT, requireRole(ROLES.ADMIN), (req, res) => {
  if (req.body?.confirm !== true) {
    return res.status(422).json({
      error: 'Debes confirmar explícitamente el cierre oficial del evento ({ confirm: true }).',
    });
  }
  const event = closeEvent();
  return res.json({
    estado: event.estado,
    fechaCierre: event.fechaCierre,
    event,
  });
});

router.post('/api/admin/reopen-event', requireRole(ROLES.ADMIN), (_req, res) => {
  const event = reopenEvent();
  return res.json({
    estado: event.estado,
    fechaCierre: event.fechaCierre,
    event,
  });
});

export default router;
