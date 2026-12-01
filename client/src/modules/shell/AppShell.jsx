import { Suspense } from 'react';
import { Link, Outlet } from 'react-router-dom';
import StatusBanner from './StatusBanner.jsx';
import Navbar from './Navbar.jsx';
import SkeletonCard from './SkeletonCard.jsx';
import './styles/theme.css';

export default function AppShell() {
  return (
    <div className="app-shell">
      <header className="app-header">
        <Link to="/" className="app-header-title app-header-link">
          ExpoStand FNI
        </Link>
        <div className="app-header-actions">
          <Link to="/horarios" className="app-header-badge app-header-link">
            Horarios
          </Link>
          <Link to="/inspector" className="app-header-badge app-header-link">
            PWA
          </Link>
        </div>
      </header>

      <StatusBanner />
      <Navbar />

      <main className="app-main">
        <Suspense fallback={<SkeletonCard count={6} />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
