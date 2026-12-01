/**
 * Tarjeta reutilizable de stand (catálogo y favoritos).
 *
 * El corazón solo aparece cuando se pasa `onToggleFavorite`. Se muestra como
 * icono sin texto y queda alineado a la derecha de código + categoría.
 */
import { Link } from 'react-router-dom';
import StandPoster from './StandPoster.jsx';

export default function StandCard({
  stand,
  priority = 'normal',
  favorite = false,
  favoriteBusy = false,
  onToggleFavorite,
}) {
  const hasMeta = Boolean(stand.ubicacion || stand.horarioExposicion);

  return (
    <article className="card stand-card">
      <StandPoster stand={stand} priority={priority} />

      <div className="stand-card-body">
        <span className="badge-code">{stand.code}</span>
        {stand.categoria && <span className="badge-category">{stand.categoria}</span>}

        {onToggleFavorite && (
          <button
            type="button"
            className={`btn-favorite btn-favorite--icon${favorite ? ' is-active' : ''}`}
            onClick={() => onToggleFavorite(stand)}
            aria-pressed={favorite}
            aria-label={
              favorite
                ? `Quitar ${stand.nombreProyecto} de favoritos`
                : `Agregar ${stand.nombreProyecto} a favoritos`
            }
            title={favorite ? 'Quitar de favoritos' : 'Agregar a favoritos'}
            disabled={favoriteBusy}
          >
            <span className="btn-favorite-icon" aria-hidden="true">
              {favorite ? '♥' : '♡'}
            </span>
          </button>
        )}
      </div>

      <h2 className="stand-card-title">{stand.nombreProyecto}</h2>
      {stand.resumen && <p className="stand-card-summary">{stand.resumen}</p>}

      {hasMeta && (
        <p className="stand-card-meta">
          {stand.ubicacion && <>📍 {stand.ubicacion}</>}
          {stand.ubicacion && stand.horarioExposicion && <> &nbsp;·&nbsp; </>}
          {stand.horarioExposicion && <>🕐 {stand.horarioExposicion}</>}
        </p>
      )}

      <Link className="stand-card-link" to={`/stand/${stand.code}`}>
        Ver ficha del stand →
      </Link>
    </article>
  );
}
