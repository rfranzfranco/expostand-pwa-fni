import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSchedule } from '../../services/apiClient.js';
import './install.css';

/**
 * Módulo 2 (Integrante 2) — Cronograma de exposiciones (/horarios).
 * Consume getSchedule() de apiClient.js (soporta VITE_USE_MOCKS=true).
 */
export default function ScheduleView() {
  const [schedule, setSchedule] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getSchedule()
      .then(setSchedule)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <section>
      <h1 className="page-title">Horarios de Exposición</h1>

      {error && (
        <p role="alert" style={{ color: 'var(--color-danger)' }}>
          Error cargando horarios: {error}
        </p>
      )}

      {loading && (
        <p aria-busy="true" style={{ color: 'var(--color-muted)' }}>
          Cargando horarios…
        </p>
      )}

      {!loading && schedule.length === 0 && (
        <p style={{ color: 'var(--color-muted)' }}>
          No hay horarios disponibles.
        </p>
      )}

      {!loading && schedule.length > 0 && (
        <div className="schedule-table-wrap">
          <table className="schedule-table" role="table" aria-label="Cronograma de stands">
            <thead>
              <tr>
                <th scope="col">Horario</th>
                <th scope="col">Código</th>
                <th scope="col">Proyecto</th>
                <th scope="col">Ubicación</th>
              </tr>
            </thead>
            <tbody>
              {schedule.map((item) => (
                <tr key={item.code}>
                  <td className="schedule-time">
                    <time>{item.horarioExposicion}</time>
                  </td>
                  <td>
                    <span className="badge-code">{item.code}</span>
                  </td>
                  <td>
                    <Link to={`/stand/${item.code}`} className="schedule-link">
                      {item.nombreProyecto}
                    </Link>
                  </td>
                  <td className="schedule-location">📍 {item.ubicacion}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

