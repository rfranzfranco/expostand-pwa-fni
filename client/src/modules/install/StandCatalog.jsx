import { useEffect, useState, useMemo } from 'react';
import { getStands } from '../../services/apiClient.js';
import { getFavorites, toggleFavorite } from '../storage/db.js';
import InstallButton from './InstallButton.jsx';
import StandCard from './StandCard.jsx';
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

  // Favoritos (Integrante 5 — IndexedDB)
  const [favoriteCodes, setFavoriteCodes] = useState(() => new Set());
  const [favoriteBusyCode, setFavoriteBusyCode] = useState(null);
  const [favoriteError, setFavoriteError] = useState(null);

  useEffect(() => {
    getStands()
      .then((data) => setStands(data.stands || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  // Carga los códigos favoritos para pintar el corazón en cada tarjeta.
  useEffect(() => {
    let active = true;
    getFavorites()
      .then((favoritos) => {
        if (active) setFavoriteCodes(new Set(favoritos.map((f) => f.standCode)));
      })
      .catch(() => {
        // IndexedDB no disponible: el catálogo sigue funcionando sin corazones activos.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!favoriteError) return undefined;
    const timer = setTimeout(() => setFavoriteError(null), 3000);
    return () => clearTimeout(timer);
  }, [favoriteError]);

  // Agrega o quita el favorito desde la tarjeta del catálogo.
  async function handleToggleFavorite(stand) {
    setFavoriteBusyCode(stand.code);
    try {
      const saved = await toggleFavorite({
        standCode: stand.code,
        nombreProyecto: stand.nombreProyecto,
      });
      setFavoriteCodes((prev) => {
        const next = new Set(prev);
        if (saved) next.add(stand.code);
        else next.delete(stand.code);
        return next;
      });
    } catch {
      setFavoriteError('No se pudo guardar el favorito en este dispositivo.');
    } finally {
      setFavoriteBusyCode(null);
    }
  }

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

      {favoriteError && (
        <p role="alert" style={{ color: 'var(--color-danger)' }}>
          {favoriteError}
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
            <StandCard
              key={stand.code}
              stand={stand}
              priority={idx === 0 ? 'high' : idx < 3 ? 'normal' : 'lazy'}
              favorite={favoriteCodes.has(stand.code)}
              favoriteBusy={favoriteBusyCode === stand.code}
              onToggleFavorite={handleToggleFavorite}
            />
          ))}
        </div>
      )}

      <p className="catalog-count" aria-live="polite">
        {!loading && `${filtered.length} stand${filtered.length !== 1 ? 's' : ''} encontrado${filtered.length !== 1 ? 's' : ''}`}
      </p>
    </section>
  );
}

