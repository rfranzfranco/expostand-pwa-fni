import { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { getStands } from '../../services/apiClient.js';
import InstallButton from './InstallButton.jsx';
import StandPoster from './StandPoster.jsx';
import './install.css';

/**
 * Módulo 2 (Integrante 2) — Catálogo filtrable de stands con botón de instalación.
 * Filtros por categoría + búsqueda de texto libre.
 */
export default function StandCatalog() {
  const [stands, setStands] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Todas');

  useEffect(() => {
    getStands()
      .then((data) => setStands(data.stands || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  // Categorías únicas derivadas de los datos
  const categories = useMemo(() => {
    const cats = [...new Set(stands.map((s) => s.categoria))].sort();
    return ['Todas', ...cats];
  }, [stands]);

  // Stands filtrados por categoría y búsqueda de texto
  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return stands.filter((s) => {
      const matchCat = categoryFilter === 'Todas' || s.categoria === categoryFilter;
      const matchSearch =
        !q ||
        s.nombreProyecto.toLowerCase().includes(q) ||
        s.resumen.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.integrantes.some((i) => i.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });
  }, [stands, search, categoryFilter]);

  return (
    <section>
      {/* Encabezado con botón de instalación */}
      <div className="catalog-header">
        <h1 className="page-title" style={{ marginBottom: 0 }}>
          Catálogo de Stands — Feria FNI
        </h1>
        <InstallButton />
      </div>

      {/* Controles de filtrado */}
      <div className="catalog-filters">
        <input
          type="search"
          className="filter-search"
          placeholder="Buscar stand, proyecto o integrante…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Buscar stands"
        />
        <div className="filter-chips" role="group" aria-label="Filtrar por categoría">
          {categories.map((cat) => (
            <button
              key={cat}
              className={`chip ${categoryFilter === cat ? 'chip--active' : ''}`}
              onClick={() => setCategoryFilter(cat)}
              aria-pressed={categoryFilter === cat}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Estado de carga / error */}
      {error && (
        <p role="alert" style={{ color: 'var(--color-danger)' }}>
          Error cargando stands: {error}
        </p>
      )}

      {loading && (
        <div className="card-grid">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="card catalog-skeleton-card" aria-hidden="true">
              <div className="catalog-skeleton catalog-skeleton-poster" />
              <div className="catalog-skeleton catalog-skeleton-line" style={{ width: '40%' }} />
              <div className="catalog-skeleton catalog-skeleton-line" style={{ width: '80%' }} />
              <div className="catalog-skeleton catalog-skeleton-line" style={{ width: '65%' }} />
            </div>
          ))}
        </div>
      )}

      {/* Grid de tarjetas */}
      {!loading && filtered.length === 0 && (
        <p style={{ color: 'var(--color-muted)' }}>
          No se encontraron stands con ese criterio.
        </p>
      )}

      {!loading && (
        <div className="card-grid">
          {filtered.map((stand, idx) => (
            <article key={stand.code} className="card stand-card">
              <StandPoster
                stand={stand}
                priority={idx === 0 ? 'high' : idx < 3 ? 'normal' : 'lazy'}
              />
              <div className="stand-card-body">
                <span className="badge-code">{stand.code}</span>
                <span className="badge-category">{stand.categoria}</span>
              </div>
              <h2 className="stand-card-title">{stand.nombreProyecto}</h2>
              <p className="stand-card-summary">{stand.resumen}</p>
              <p className="stand-card-meta">
                📍 {stand.ubicacion} &nbsp;·&nbsp; 🕐 {stand.horarioExposicion}
              </p>
              <Link className="stand-card-link" to={`/stand/${stand.code}`}>
                Ver ficha del stand →
              </Link>
            </article>
          ))}
        </div>
      )}

      <p className="catalog-count" aria-live="polite">
        {!loading && `${filtered.length} stand${filtered.length !== 1 ? 's' : ''} encontrado${filtered.length !== 1 ? 's' : ''}`}
      </p>
    </section>
  );
}

