import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import AppShell from './modules/shell/AppShell.jsx';
import StandCatalog from './modules/install/StandCatalog.jsx';

const StandDetail = lazy(() => import('./modules/install/StandDetail.jsx'));
const ScheduleView = lazy(() => import('./modules/install/ScheduleView.jsx'));
const FavoritesView = lazy(() => import('./modules/storage/FavoritesView.jsx'));
const JuryRubricView = lazy(() => import('./modules/storage/JuryRubricView.jsx'));
const QrScannerView = lazy(() => import('./modules/sync-hardware/QrScannerView.jsx'));
const RankingView = lazy(() => import('./modules/admin-inspector/RankingView.jsx'));
const AdminPanel = lazy(() => import('./modules/admin-inspector/AdminPanel.jsx'));
const LoginView = lazy(() => import('./modules/admin-inspector/LoginView.jsx'));
const PwaInspectorView = lazy(() => import('./modules/admin-inspector/PwaInspectorView.jsx'));

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        {/* Integrante 2 — Catálogo, Detalle y Horarios */}
        <Route path="/" element={<StandCatalog />} />
        <Route path="/stand/:code" element={<StandDetail />} />
        <Route path="/horarios" element={<ScheduleView />} />

        {/* Integrante 5 — Favoritos y Modo Jurado Offline */}
        <Route path="/favoritos" element={<FavoritesView />} />
        <Route path="/jurado" element={<JuryRubricView />} />

        {/* Integrante 6 — Escáner QR con cámara + respaldo manual */}
        <Route path="/escaner" element={<QrScannerView />} />

        {/* Integrante 7 — Ranking, Admin, Login e Inspector PWA */}
        <Route path="/ranking" element={<RankingView />} />
        <Route path="/admin" element={<AdminPanel />} />
        <Route path="/login" element={<LoginView />} />
        <Route path="/inspector" element={<PwaInspectorView />} />
      </Route>
    </Routes>
  );
}

