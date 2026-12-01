import AppRoutes from './AppRoutes.jsx';
import UpdateToast from './modules/sw-lifecycle/UpdateToast.jsx';

export default function App() {
  return (
    <>
      <AppRoutes />
      <UpdateToast />
    </>
  );
}