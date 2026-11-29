import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getStands } from '../../services/apiClient.js';

/**
 * Módulo 2 (Integrante 2) — Catálogo base de stands.
 * Ampliar con filtros por categoría, buscador y botón de instalación (beforeinstallprompt).
 */
export default function StandCatalog() {
  const [stands, setStands] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    getStands()
      .then((data) => setStands(data.stands || []))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <section>
      <h1 className="page-title">Catálogo de Stands — Feria FNI</h1>
      {error && <p role="alert">Error cargando stands: {error}</p>}

      <div className="card-grid">
        {stands.map((stand) => (
          <article key={stand.code} className="card">
            <div className="stand-poster-placeholder" aria-hidden="true">
              {stand.code} · {stand.categoria}
            </div>
            <span className="badge-code">{stand.code}</span>
            <h2 style={{ fontSize: '1.05rem', marginBlock: '0.45rem' }}>{stand.nombreProyecto}</h2>
            <p style={{ color: 'var(--color-muted)', fontSize: '0.9rem', marginBlock: '0 0.75rem' }}>
              {stand.resumen}
            </p>
            <Link to={`/stand/${stand.code}`}>Ver ficha del stand →</Link>
          </article>
        ))}
      </div>
    </section>
  );
}
