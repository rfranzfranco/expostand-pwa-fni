import { NavLink } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/', label: 'Stands', end: true },
  { to: '/escaner', label: 'QR' },
  { to: '/favoritos', label: 'Favoritos' },
  { to: '/ranking', label: 'Ranking' },
  { to: '/jurado', label: 'Jurado' },
  { to: '/admin', label: 'Admin' },
];

export default function Navbar() {
  return (
    <nav className="app-navbar" aria-label="Navegación principal">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
        >
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
