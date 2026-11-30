import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { EVENT_STATES } from '../../../../shared/contracts.js';
import { getRanking as getMockRanking } from '../../services/apiClient.js';
import { getRankingData, IS_MOCK_MODE } from './adminApi.js';
import PushOptInBanner from './PushOptInBanner.jsx';
import './admin.css';

export default function RankingView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadRanking = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (IS_MOCK_MODE) {
        const mock = await getMockRanking();
        const normalized = (mock.ranking || []).map((row, idx) => ({
          posicion: idx + 1,
          ...row,
          promedioEstrellas: 4.5,
          puntajePublicoNorm: 90,
          evaluacionesJurado: 2,
          puntajeFinal: Number((row.promedioJurado * 0.7 + 90 * 0.3).toFixed(2)),
        }));
        setData({ ...mock, ranking: normalized });
      } else {
        const live = await getRankingData();
        setData(live);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRanking();
  }, [loadRanking]);

  const ranking = data?.ranking || [];
  const isClosed = data?.eventState === EVENT_STATES.CERRADO;
  const top3 = ranking.slice(0, 3);

  return (
    <section className="m7-stack">
      <div className="m7-header-row">
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>
            Ranking de Proyectos — Feria FNI
          </h1>
          {data?.updatedAt && (
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--color-muted)' }}>
              Última lectura: {new Date(data.updatedAt).toLocaleTimeString()}
            </p>
          )}
        </div>

        <div className="m7-btn-row">
          <span className={`m7-pill ${isClosed ? 'm7-pill-danger' : 'm7-pill-ok'}`}>
            {isClosed ? 'Votación Cerrada — Oficial' : 'Feria Activa (En vivo)'}
          </span>
          <button type="button" className="m7-btn" disabled={loading} onClick={loadRanking}>
            {loading ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
      </div>

      <PushOptInBanner rol="visitante" />

      {error && (
        <p className="m7-feedback is-err" role="alert">
          No se pudo actualizar el ranking: {error}
        </p>
      )}

      {top3.length > 0 && (
        <div className="m7-podium" aria-label="Podio de los tres primeros proyectos">
          {top3.map((item) => (
            <article key={item.code} className={`m7-podium-card pos-${item.posicion}`}>
              <div className="m7-header-row">
                <span className="badge-code">
                  #{item.posicion} · {item.code}
                </span>
                <strong>{item.puntajeFinal} pts</strong>
              </div>
              <h2 style={{ fontSize: '1rem', marginBlock: '0.5rem 0.25rem' }}>
                <Link to={`/stand/${item.code}`}>{item.nombreProyecto}</Link>
              </h2>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--color-muted)' }}>
                Jurado: <strong>{item.promedioJurado}/100</strong> ({item.evaluacionesJurado ?? 0}) ·
                Público: <strong>{item.votosPublico}</strong> voto(s)
              </p>
            </article>
          ))}
        </div>
      )}

      {ranking.length > 0 && (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="ranking-table-caption"
          className="m7-table-wrapper"
        >
          <table className="m7-table">
            <caption id="ranking-table-caption">
              Tabla consolidada (70 % promedio de jurados + 30 % valoración del público)
            </caption>
            <thead>
              <tr>
                <th scope="col">Posición y Proyecto</th>
                <th scope="col">Categoría</th>
                <th scope="col">Jurado (70 %)</th>
                <th scope="col">Público (30 %)</th>
                <th scope="col">Puntaje Final</th>
              </tr>
            </thead>
            <tbody>
              {ranking.map((item) => (
                <tr key={item.code}>
                  <th scope="row">
                    #{item.posicion} · <Link to={`/stand/${item.code}`}>{item.code}</Link> —{' '}
                    {item.nombreProyecto}
                  </th>
                  <td>{item.categoria}</td>
                  <td>
                    {item.promedioJurado}/100 ({item.evaluacionesJurado ?? 0})
                  </td>
                  <td>
                    {item.votosPublico} voto(s)
                    {item.promedioEstrellas ? ` (${item.promedioEstrellas}★)` : ''}
                  </td>
                  <td>
                    <strong>{item.puntajeFinal}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
