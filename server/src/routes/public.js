import { Router } from 'express';
import { API_ROUTES, EVENT_STATES } from '../../../shared/contracts.js';
import {
  computeRanking,
  getEvent,
  getSchedule,
  getStandByCode,
  getStands,
  saveVote,
} from '../db.js';

const router = Router();

router.get(API_ROUTES.STANDS, (_req, res) => {
  const event = getEvent();
  res.json({
    eventState: event.estado,
    event,
    stands: getStands(),
  });
});

router.get('/api/stands/:code', (req, res) => {
  const stand = getStandByCode(req.params.code);
  if (!stand) {
    return res.status(404).json({ error: 'Stand no encontrado.' });
  }
  return res.json(stand);
});

router.get(API_ROUTES.SCHEDULE, (_req, res) => {
  res.json(getSchedule());
});

router.get(API_ROUTES.RANKING, (_req, res) => {
  const event = getEvent();
  res.json({
    eventState: event.estado,
    fechaCierre: event.fechaCierre,
    updatedAt: new Date().toISOString(),
    ranking: computeRanking(),
  });
});

router.post(API_ROUTES.VOTES, (req, res) => {
  const event = getEvent();
  if (event.estado === EVENT_STATES.CERRADO) {
    return res.status(409).json({
      error: 'La votación oficial ya fue cerrada por el Comité Organizador.',
      eventState: event.estado,
    });
  }

  const { clientSubmissionId, standCode, deviceAlias, calificacion, comentario, creadoEn } =
    req.body || {};

  if (!clientSubmissionId || typeof clientSubmissionId !== 'string' || clientSubmissionId.trim().length < 6) {
    return res.status(422).json({ error: 'clientSubmissionId inválido o ausente.' });
  }

  const stand = getStandByCode(standCode);
  if (!stand) {
    return res.status(422).json({ error: `El stand "${standCode || ''}" no existe.` });
  }

  const rating = Number(calificacion);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(422).json({ error: 'La calificación debe ser un entero entre 1 y 5.' });
  }

  const { created, record } = saveVote({
    clientSubmissionId: clientSubmissionId.trim(),
    standCode: stand.code,
    deviceAlias: typeof deviceAlias === 'string' && deviceAlias.trim() ? deviceAlias.trim() : 'visitante-anonimo',
    calificacion: rating,
    comentario: comentario || '',
    creadoEn,
  });

  return res.status(created ? 201 : 200).json({
    idempotent: !created,
    vote: record,
  });
});

export default router;
