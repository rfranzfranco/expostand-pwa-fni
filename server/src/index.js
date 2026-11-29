import { readFileSync } from 'node:fs';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import 'dotenv/config';
import { API_ROUTES } from '../../shared/contracts.js';

const app = express();
const PORT = Number(process.env.PORT) || 4000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

const seedData = JSON.parse(
  readFileSync(new URL('../../shared/mockStands.json', import.meta.url), 'utf8'),
);

app.use(
  cors({
    origin: CLIENT_ORIGIN,
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());

// Cabecera CSP base (Integrantes 5 y 7: ajustar dominios permitidos para despliegue HTTPS)
app.use((_req, res, next) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'",
  );
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'expostand-server',
    eventState: seedData.event.estado,
    standsLoaded: seedData.stands.length,
  });
});

// Endpoints semilla iniciales (Integrante 7: mover a routes/public.js, jury.js, admin.js y push.js)
app.get(API_ROUTES.STANDS, (_req, res) => {
  res.json({
    eventState: seedData.event.estado,
    stands: seedData.stands,
  });
});

app.get('/api/stands/:code', (req, res) => {
  const stand = seedData.stands.find(
    (item) => item.code.toUpperCase() === String(req.params.code).toUpperCase(),
  );
  if (!stand) {
    return res.status(404).json({ error: 'Stand no encontrado' });
  }
  return res.json(stand);
});

app.listen(PORT, () => {
  console.log(`[ExpoStand Server] Escuchando en http://localhost:${PORT}`);
});
