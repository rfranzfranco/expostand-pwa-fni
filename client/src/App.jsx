import { useEffect } from 'react';
import AppRoutes from './AppRoutes.jsx';
import UpdateToast from './modules/sw-lifecycle/UpdateToast.jsx';
import { initSyncManager } from './modules/sync-hardware/syncManager.js';

export default function App() {
  useEffect(() => initSyncManager(), []);

  return (
    <>
      <AppRoutes />
      <UpdateToast />
    </>
  );
}