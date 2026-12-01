/**
 * Módulo 5 (Integrante 5) — Favoritos persistidos en IndexedDB.
 *
 * Reutiliza la tarjeta `StandCard` del catálogo (Integrante 2). El corazón se
 * muestra pintado porque aquí cada tarjeta ya es un favorito; al pulsarlo se
 * elimina. Los datos del catálogo se combinan con el registro local y, si no
 * están disponibles sin conexión, la tarjeta se renderiza con lo persistido.
 */
import { useCallback, useEffect, useState } from 'react';
import { getStands } from '../../services/apiClient.js';
import StandCard from '../install/StandCard.jsx';
import { getFavorites, toggleFavorite } from './db.js';
import useStorageQuota from './useStorageQuota.js';
import './storage.css';

/** Formatea bytes de navigator.storage.estimate() para mostrarlos en la UI. */
function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

export default function FavoritesView() {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [busyCode, setBusyCode] = useState(null);
  const { usage, quota, percent, supported } = useStorageQuota();

  // Combina el favorito local (esquema fijo del SDD) con los datos del catálogo.
  const load = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      const [favoritos, catalogo] = await Promise.all([
        getFavorites(),
        getStands().catch(() => ({ stands: [] })),
      ]);

      const detallesPorCodigo = new Map(
        (catalogo?.stands || []).map((stand) => [stand.code, stand]),
      );

      setItems(
        favoritos.map((favorito) => {
          const detalles = detallesPorCodigo.get(favorito.standCode);
          return {
            favorite: favorito,
            stand: {
              code: favorito.standCode,
              nombreProyecto: detalles?.nombreProyecto || favorito.nombreProyecto,
              categoria: detalles?.categoria || '',
              resumen: detalles?.resumen || '',
              ubicacion: detalles?.ubicacion || '',
              horarioExposicion: detalles?.horarioExposicion || '',
              posterUrl: detalles?.posterUrl || '',
            },
          };
        }),
      );
      setStatus('ready');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo abrir IndexedDB');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Oculta el aviso de éxito/error pasados unos segundos.
  useEffect(() => {
    if (!feedback) return undefined;
    const timer = setTimeout(() => setFeedback(null), 3000);
    return () => clearTimeout(timer);
  }, [feedback]);

  // En favoritos el corazón está pintado: al pulsarlo se quita el stand.
  async function handleRemove(stand) {
    setBusyCode(stand.code);
    try {
      await toggleFavorite({ standCode: stand.code });
      setItems((prev) => prev.filter((item) => item.favorite.standCode !== stand.code));
      setFeedback({ type: 'ok', text: `“${stand.nombreProyecto}” se quitó de favoritos.` });
    } catch {
      setFeedback({
        type: 'error',
        text: 'No se pudo quitar el favorito. Revisa el almacenamiento del navegador.',
      });
    } finally {
      setBusyCode(null);
    }
  }

  const percentLabel = !supported
    ? '—'
    : percent > 0 && percent < 0.01
      ? '< 0.01 %'
      : `${percent.toFixed(2)} %`;

  return (
    <section className="m5-favorites">
      <header className="m5-header">
        <h1 className="page-title" style={{ marginBlockEnd: 0 }}>
          Mis Favoritos
        </h1>
        <span className="m5-pill">
          {status === 'ready' && items.length > 0
            ? `${items.length} ${items.length === 1 ? 'guardado' : 'guardados'}`
            : 'Guardados offline'}
        </span>
      </header>

      {feedback && (
        <p
          role="status"
          className={`m5-feedback${feedback.type === 'error' ? ' is-error' : ''}`}
        >
          {feedback.text}
        </p>
      )}

      {status === 'loading' && <p aria-busy="true">Cargando favoritos…</p>}

      {status === 'error' && (
        <div className="m5-empty card" role="alert">
          <p>No se pudo leer el almacenamiento local: {error}</p>
          <button type="button" className="m5-retry" onClick={load}>
            Reintentar
          </button>
        </div>
      )}

      {status === 'ready' && items.length === 0 && (
        <div className="m5-empty card">
          <p>Aún no tienes favoritos.</p>
          <p>
            Toca el <strong>corazón</strong> de una tarjeta o de la ficha de un stand para
            guardarlo aquí. Funciona sin conexión.
          </p>
        </div>
      )}

      {status === 'ready' && items.length > 0 && (
        <div className="card-grid">
          {items.map(({ favorite, stand }) => (
            <StandCard
              key={favorite.standCode}
              stand={stand}
              favorite
              favoriteBusy={busyCode === stand.code}
              onToggleFavorite={handleRemove}
            />
          ))}
        </div>
      )}

      <footer className="m5-quota card">
        <div className="m5-quota-head">
          <span>Almacenamiento local</span>
          <span>
            {supported
              ? `${formatBytes(usage)} de ${formatBytes(quota)} (${percentLabel})`
              : 'No disponible en este navegador'}
          </span>
        </div>
        <div
          className="m5-quota-bar"
          role="progressbar"
          aria-label="Uso de almacenamiento local"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(percent)}
        >
          <span
            className="m5-quota-fill"
            style={{ inlineSize: `${Math.min(percent, 100)}%` }}
          />
        </div>
        <p className="m5-quota-note">
          IndexedDB guarda favoritos y evaluaciones pendientes en este dispositivo.
        </p>
      </footer>
    </section>
  );
}
