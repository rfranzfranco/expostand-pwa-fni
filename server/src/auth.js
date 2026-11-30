import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import { ROLES } from '../../shared/contracts.js';

export const SESSION_COOKIE_NAME = 'expostand_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const PASSWORD_SALT = 'expostand-fni-2026-salt';

function getSessionSecret() {
  return process.env.SESSION_SECRET || 'dev-only-insecure-session-secret-change-in-env';
}

function hashPassword(plain) {
  return scryptSync(String(plain), PASSWORD_SALT, 32);
}

function verifyPassword(plain, expectedHash) {
  const actual = hashPassword(plain);
  return actual.length === expectedHash.length && timingSafeEqual(actual, expectedHash);
}

function buildDemoUsers() {
  const adminPass = process.env.ADMIN_PASSWORD || 'admin123';
  const juryPass = process.env.JURY_PASSWORD || 'jurado123';
  return [
    {
      id: 'usr-admin-1',
      username: 'admin',
      nombre: 'Comité Organizador FNI',
      rol: ROLES.ADMIN,
      passwordHash: hashPassword(adminPass),
    },
    {
      id: 'usr-jurado-1',
      username: 'jurado1',
      nombre: 'Ing. Roberto Morales (Jurado)',
      rol: ROLES.JURADO,
      passwordHash: hashPassword(juryPass),
    },
    {
      id: 'usr-jurado-2',
      username: 'jurado2',
      nombre: 'Ing. Patricia Quispe (Jurado)',
      rol: ROLES.JURADO,
      passwordHash: hashPassword(juryPass),
    },
  ];
}

const DEMO_USERS = buildDemoUsers();

export function authenticateUser(username, password) {
  const normalized = String(username || '').trim().toLowerCase();
  const user = DEMO_USERS.find((u) => u.username === normalized);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return null;
  }
  return {
    id: user.id,
    username: user.username,
    nombre: user.nombre,
    rol: user.rol,
  };
}

function signPayload(payloadB64) {
  return createHmac('sha256', getSessionSecret()).update(payloadB64).digest('base64url');
}

export function createSessionToken(user) {
  const payload = {
    id: user.id,
    username: user.username,
    nombre: user.nombre,
    rol: user.rol,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signPayload(payloadB64);
  return `${payloadB64}.${signature}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payloadB64, providedSig] = token.split('.');
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = signPayload(payloadB64);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return {
      id: parsed.id,
      username: parsed.username,
      nombre: parsed.nombre,
      rol: parsed.rol,
    };
  } catch {
    return null;
  }
}

export function getCookieOptions(req) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' || isHttps,
    maxAge: SESSION_TTL_MS,
    path: '/',
  };
}

export function attachSession(req, _res, next) {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  req.user = verifySessionToken(rawToken);
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Debes iniciar sesión para realizar esta acción.' });
  }
  return next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Sesión requerida.' });
    }
    if (!allowedRoles.includes(req.user.rol)) {
      return res.status(403).json({
        error: `Acceso denegado: se requiere rol ${allowedRoles.join(' o ')}.`,
      });
    }
    return next();
  };
}
