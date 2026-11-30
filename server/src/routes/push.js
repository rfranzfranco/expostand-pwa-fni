import { Router } from 'express';
import { API_ROUTES, ROLES } from '../../../shared/contracts.js';
import { requireRole } from '../auth.js';
import { upsertSubscription } from '../db.js';
import { getVapidStatus, sendBroadcast, sendPushToSubscription } from '../push.js';

const router = Router();

function isValidPushSubscription(sub) {
  return Boolean(
    sub &&
      typeof sub === 'object' &&
      typeof sub.endpoint === 'string' &&
      sub.endpoint.startsWith('https://') &&
      sub.keys &&
      typeof sub.keys.p256dh === 'string' &&
      typeof sub.keys.auth === 'string',
  );
}

router.get(API_ROUTES.PUSH_VAPID_PUBLIC_KEY, (_req, res) => {
  const status = getVapidStatus();
  return res.json(status);
});

router.post(API_ROUTES.PUSH_SUBSCRIBE, (req, res) => {
  const { subscription, rol } = req.body || {};
  if (!isValidPushSubscription(subscription)) {
    return res.status(422).json({ error: 'Objeto PushSubscription inválido.' });
  }
  const resolvedRole = req.user?.rol || rol || ROLES.VISITANTE;
  const result = upsertSubscription({ subscription, rol: resolvedRole });
  return res.status(201).json({ saved: true, ...result });
});

router.post(API_ROUTES.PUSH_BROADCAST, requireRole(ROLES.ADMIN), async (req, res) => {
  const { title, body, url } = req.body || {};
  if (!title || !String(title).trim() || !body || !String(body).trim()) {
    return res.status(422).json({ error: 'Debes indicar título y mensaje para el aviso Push.' });
  }

  try {
    const result = await sendBroadcast({
      title: String(title).trim().slice(0, 90),
      body: String(body).trim().slice(0, 240),
      url: typeof url === 'string' && url.startsWith('/') ? url : '/ranking',
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.post('/api/push/test-self', async (req, res) => {
  const { subscription } = req.body || {};
  if (!isValidPushSubscription(subscription)) {
    return res.status(422).json({ error: 'Primero suscribe este dispositivo a avisos Push.' });
  }
  try {
    await sendPushToSubscription(subscription, {
      title: 'Prueba Push VAPID — ExpoStand PWA',
      body: 'Este aviso fue firmado por el servidor Express con web-push y entregado al Service Worker.',
      url: '/ranking',
      tag: 'expostand-test-self',
    });
    return res.json({ sent: true });
  } catch (err) {
    return res.status(err.status || err.statusCode || 500).json({
      error: err.message || 'No se pudo enviar el Push de prueba.',
    });
  }
});

export default router;
