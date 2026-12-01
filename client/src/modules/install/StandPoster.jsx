import { useEffect, useState } from 'react';
import './install.css';

/**
 * Renderiza el póster real del stand (<img> WebP 16:9 con dimensiones explícitas
 * para evitar CLS) y mantiene respaldo visual al placeholder si falla la carga
 * (por ejemplo, una imagen aún no cacheada en modo offline).
 */
export default function StandPoster({ stand, variant = 'card', priority = 'normal' }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [stand?.posterUrl]);

  const isLarge = variant === 'large';

  if (!stand?.posterUrl || failed) {
    return (
      <div
        className={`stand-poster-placeholder${isLarge ? ' stand-poster-placeholder--large' : ''}`}
        aria-hidden="true"
      >
        {stand.code}
        {stand.categoria ? ` · ${stand.categoria}` : ''}
      </div>
    );
  }

  return (
    <div className={`stand-poster-frame${isLarge ? ' stand-poster-frame--large' : ''}`}>
      <img
        src={stand.posterUrl}
        alt={`Póster del proyecto ${stand.code}: ${stand.nombreProyecto}`}
        width={1600}
        height={900}
        className="stand-poster-img"
        decoding="async"
        fetchPriority={priority === 'high' ? 'high' : undefined}
        loading={priority === 'lazy' ? 'lazy' : undefined}
        onError={() => setFailed(true)}
      />
    </div>
  );
}
