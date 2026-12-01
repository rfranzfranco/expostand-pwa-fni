import webpush from 'web-push';
import { getSubscriptions, removeSubscriptionsByEndpoints } from './db.js';

let configured = false;

export function initPushService() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:contacto@expostand-fni.edu.bo';

  if (publicKey && privateKey && !publicKey.startsWith('reemplazar') && !privateKey.startsWith('reemplazar')) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    configured = true;
  } else {
    configured = false;
    console.warn(
      '[ExpoStand Push] VAPID no configurado. Ejecuta "npm --prefix server run vapid:generate" y configura server/.env.',
    );
  }
  return configured;
}

export function getVapidStatus() {
  return {
    configured,
    publicKey: configured ? process.env.VAPID_PUBLIC_KEY.trim() : null,
  };
}

export async function sendPushToSubscription(subscription, payloadObj) {
  if (!configured) {
    const err = new Error('El servidor no tiene configuradas las claves VAPID.');
    err.status = 503;
    throw err;
  }
  const payload = JSON.stringify({
    title: payloadObj.title || 'ExpoStand PWA',
    body: payloadObj.body || '',
    url: payloadObj.url || '/ranking',
    tag: payloadObj.tag || 'expostand-aviso',
    sentAt: new Date().toISOString(),
  });
  return webpush.sendNotification(subscription, payload);
}

export async function sendBroadcast({ title, body, url = '/ranking', tag = 'expostand-resultados' }) {
  if (!configured) {
    const err = new Error('Claves VAPID no configuradas en el servidor.');
    err.status = 503;
    throw err;
  }

  const allSubs = getSubscriptions();
  const payload = JSON.stringify({
    title,
    body,
    url,
    tag,
    sentAt: new Date().toISOString(),
  });

  const expiredEndpoints = [];
  let sent = 0;
  let failed = 0;

  await Promise.allSettled(
    allSubs.map(async (item) => {
      try {
        await webpush.sendNotification(item.subscription, payload);
        sent += 1;
      } catch (err) {
        failed += 1;
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          expiredEndpoints.push(item.subscription.endpoint);
        }
      }
    }),
  );

  const removedExpired = removeSubscriptionsByEndpoints(expiredEndpoints);
  return { totalTargets: allSubs.length, sent, failed, removedExpired };
}
