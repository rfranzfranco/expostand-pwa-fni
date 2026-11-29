import { Route, Routes } from 'react-router-dom';
import AppShell from './modules/shell/AppShell.jsx';
import StandCatalog from './modules/install/StandCatalog.jsx';
import StandDetail from './modules/install/StandDetail.jsx';
import ScheduleView from './modules/install/ScheduleView.jsx';
import FavoritesView from './modules/storage/FavoritesView.jsx';
import JuryRubricView from './modules/storage/JuryRubricView.jsx';
import QrScannerView from './modules/sync-hardware/QrScannerView.jsx';
import RankingView from './modules/admin-inspector/RankingView.jsx';
import AdminPanel from './modules/admin-inspector/AdminPanel.jsx';
import LoginView from './modules/admin-inspector/LoginView.jsx';
import PwaInspectorView from './modules/admin-inspector/PwaInspectorView.jsx';

/**
 * Archivo puente único de rutas (SDD §2).
 * Cada integrante implementa la vista correspondiente dentro de su propia carpeta en src/modules/.
 */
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
