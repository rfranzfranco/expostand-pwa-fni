import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/', label: 'Stands', end: true },
  { to: '/horarios', label: 'Horarios' },
  { to: '/escaner', label: 'QR' },
  { to: '/favoritos', label: 'Favoritos' },
  { to: '/jurado', label: 'Jurado' },
  { to: '/ranking', label: 'Ranking' },
  { to: '/admin', label: 'Admin' },
  { to: '/inspector', label: 'Inspector PWA' },
];

/**
 * Base del App Shell (Integrante 1: ampliar con menú móvil responsive, skeletons y refinamiento CWV).
 */
export default function AppShell() {
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="header-inner">
          <NavLink className="site-brand" to="/">
            ExpoStand <span>PWA</span>
          </NavLink>

          <span className={`net-pill ${online ? 'is-online' : 'is-offline'}`} role="status">
            {online ? 'En línea' : 'Sin conexión'}
          </span>
        </div>

        <nav className="site-nav" aria-label="Navegación principal">
          <ul className="nav-list">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink className="nav-link" to={item.to} end={item.end}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main className="shell-main">
        <Outlet />
      </main>
    </div>
  );
}
