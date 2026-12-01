import { Router } from 'express';
import { API_ROUTES, EVENT_STATES, ROLES, RUBRIC_CRITERIA } from '../../../shared/contracts.js';
import { requireRole } from '../auth.js';
import { getEvaluationsByJurado, getEvent, getStandByCode, saveEvaluation } from '../db.js';

const router = Router();

router.get('/api/evaluations/mine', requireRole(ROLES.JURADO), (req, res) => {
  res.json({
    jurado: req.user,
    evaluations: getEvaluationsByJurado(req.user.id),
  });
});

router.post(API_ROUTES.EVALUATIONS, requireRole(ROLES.JURADO), (req, res) => {
  const event = getEvent();
  if (event.estado === EVENT_STATES.CERRADO) {
    return res.status(409).json({
      error: 'El evento ya está cerrado; no se admiten nuevas evaluaciones.',
      eventState: event.estado,
    });
  }

  const { clientSubmissionId, standCode, criterios, observaciones, creadoEn } = req.body || {};

  if (!clientSubmissionId || typeof clientSubmissionId !== 'string' || clientSubmissionId.trim().length < 6) {
    return res.status(422).json({ error: 'clientSubmissionId inválido o ausente.' });
  }

  const stand = getStandByCode(standCode);
  if (!stand) {
    return res.status(422).json({ error: `El stand "${standCode || ''}" no existe.` });
  }

  if (!criterios || typeof criterios !== 'object') {
    return res.status(422).json({ error: 'Debes enviar el objeto de criterios de la rúbrica.' });
  }

  const normalizedCriteria = {};
  let puntajeTotal = 0;

  for (const criterion of RUBRIC_CRITERIA) {
    const val = Number(criterios[criterion.key]);
    if (!Number.isFinite(val) || val < 0 || val > criterion.max) {
      return res.status(422).json({
        error: `El criterio "${criterion.label}" debe estar entre 0 y ${criterion.max}.`,
      });
    }
    normalizedCriteria[criterion.key] = val;
    puntajeTotal += val;
  }

  const { created, record } = saveEvaluation({
    clientSubmissionId: clientSubmissionId.trim(),
    standCode: stand.code,
    juradoId: req.user.id,
    juradoNombre: req.user.nombre,
    criterios: normalizedCriteria,
    puntajeTotal: Number(puntajeTotal.toFixed(2)),
    observaciones: observaciones || '',
    creadoEn,
  });

  return res.status(created ? 201 : 200).json({
    idempotent: !created,
    evaluation: record,
  });
});

export default router;
