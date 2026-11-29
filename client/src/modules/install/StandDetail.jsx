import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getStandByCode } from '../../services/apiClient.js';

/**
 * Módulo 2 (Integrante 2) — Detalle de stand.
 * Ampliar con botón Web Share, favoritos locales y formulario de voto visitante (outbox).
 */
export default function StandDetail() {
  const { code } = useParams();
  const [stand, setStand] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getStandByCode(code)
      .then(setStand)
      .catch((err) => setError(err.message));
  }, [code]);

  if (error) return <p role="alert">No se encontró el stand {code}.</p>;
  if (!stand) return <p>Cargando stand {code}…</p>;

  return (
    <section className="card">
      <Link to="/">← Volver al catálogo</Link>
      <h1 className="page-title" style={{ marginBlockStart: '0.75rem' }}>
        {stand.code}: {stand.nombreProyecto}
      </h1>
      <p>{stand.resumen}</p>
      <p>
        <strong>Categoría:</strong> {stand.categoria} · <strong>Ubicación:</strong> {stand.ubicacion}
      </p>
      <p>
        <strong>Horario:</strong> {stand.horarioExposicion}
      </p>
      <p>
        <strong>Integrantes:</strong> {stand.integrantes.join(', ')}
      </p>
    </section>
  );
}
