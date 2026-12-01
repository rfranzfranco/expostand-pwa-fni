export default function SkeletonCard({ count = 6 }) {
  return (
    <div className="stands-grid" aria-busy="true" aria-label="Cargando stands">
      {Array.from({ length: count }).map((_, index) => (
        <article key={index} className="skeleton-card">
          <div className="skeleton-poster" />
          <div className="skeleton-line skeleton-line--title" />
          <div className="skeleton-line" />
          <div className="skeleton-line skeleton-line--short" />
        </article>
      ))}
    </div>
  );
}
