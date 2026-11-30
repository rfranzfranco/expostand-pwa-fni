import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import 'dotenv/config';
import { attachSession } from './auth.js';
import { getEvent, getStands, initDb } from './db.js';
import { getVapidStatus, initPushService } from './push.js';
import publicRoutes from './routes/public.js';
import juryRoutes from './routes/jury.js';
import adminRoutes from './routes/admin.js';
import pushRoutes from './routes/push.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST_DIR = path.resolve(__dirname, '../../client/dist');

export function createApp({ dataFilePath } = {}) {
  initDb(dataFilePath);
  initPushService();

  const app = express();
  const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
  const allowedOrigins = CLIENT_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);

  // Necesario detrás de proxy inverso HTTPS (Render, Railway, Cloudflare Tunnel)
  app.set('trust proxy', 1);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(attachSession);

  // Cabeceras de seguridad base (CSP compatible con React, Service Worker, cámara QR y blobs)
  app.use((_req, res, next) => {
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "media-src 'self' blob:",
        "worker-src 'self'",
        "connect-src 'self'",
        "manifest-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; '),
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    const event = getEvent();
    res.json({
      ok: true,
      service: 'expostand-server',
      eventState: event.estado,
      standsLoaded: getStands().length,
      pushConfigured: getVapidStatus().configured,
    });
  });

  app.use(publicRoutes);
  app.use(juryRoutes);
  app.use(adminRoutes);
  app.use(pushRoutes);

  // Despliegue unificado Same-Origin: sirve client/dist si ya fue compilado
  if (existsSync(CLIENT_DIST_DIR)) {
    app.use(
      express.static(CLIENT_DIST_DIR, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (base === 'sw.js' || base === 'index.html' || base === 'manifest.webmanifest') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      }),
    );

    const indexHtml = path.join(CLIENT_DIST_DIR, 'index.html');
    app.use((req, res, next) => {
      const hasFileExtension = Boolean(path.extname(req.path));
      if (
        req.method === 'GET' &&
        !req.path.startsWith('/api/') &&
        !hasFileExtension &&
        existsSync(indexHtml)
      ) {
        res.setHeader('Cache-Control', 'no-cache');
        return res.sendFile(indexHtml);
      }
      return next();
    });
  }

  // Fallback JSON 404 para rutas /api/* inexistentes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint de API no encontrado.' });
  });

  return app;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const PORT = Number(process.env.PORT) || 4000;
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`[ExpoStand Server] Escuchando en http://localhost:${PORT}`);
    if (existsSync(CLIENT_DIST_DIR)) {
      console.log(`[ExpoStand Server] Sirviendo frontend compilado desde ${CLIENT_DIST_DIR}`);
    }
  });
}
