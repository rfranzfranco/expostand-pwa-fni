import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ROLES } from '../../../../shared/contracts.js';
import { getCurrentUser, IS_MOCK_MODE, login, logout } from './adminApi.js';
import './admin.css';

export default function LoginView() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (IS_MOCK_MODE) {
      setChecking(false);
      return;
    }
    getCurrentUser()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await login({ username, password });
      setUser(res.user);
      setPassword('');
      setFeedback({
        type: 'ok',
        text: `Sesión iniciada como ${res.user.nombre} (cookie HttpOnly activa).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err.isOffline
          ? 'Inicio de sesión bloqueado sin conexión (regla Network Only de seguridad).'
          : err.message,
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setSubmitting(true);
    setFeedback(null);
    try {
      await logout();
      setUser(null);
      setFeedback({ type: 'ok', text: 'Sesión cerrada y cookie HttpOnly eliminada.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="m7-stack">
      <div className="m7-header-row">
        <h1 className="page-title" style={{ margin: 0 }}>
          Iniciar Sesión (Jurado / Comité)
        </h1>
        <span className="m7-pill m7-pill-info">Estrategia: Network Only · Cookie HttpOnly</span>
      </div>

      {IS_MOCK_MODE && (
        <p className="m7-feedback is-warn" role="status">
          Estás en modo <code>VITE_USE_MOCKS=true</code>. Para probar autenticación real con cookie{' '}
          <code>HttpOnly</code>, levanta el servidor Express y crea <code>client/.env.local</code>{' '}
          con <code>VITE_USE_MOCKS=false</code>.
        </p>
      )}

      {checking ? (
        <p>Verificando sesión activa…</p>
      ) : user ? (
        <div className="card m7-stack">
          <div>
            <span className="m7-pill m7-pill-ok">Sesión autenticada</span>
            <h2 style={{ marginBlock: '0.5rem 0.25rem', fontSize: '1.15rem' }}>{user.nombre}</h2>
            <p style={{ margin: 0, color: 'var(--color-muted)' }}>
              Usuario: <code>{user.username}</code> · Rol: <strong>{user.rol}</strong>
            </p>
            <p style={{ marginBlock: '0.5rem 0', fontSize: '0.86rem', color: 'var(--color-muted)' }}>
              Seguridad: la credencial de sesión vive en una cookie <code>HttpOnly</code>; ningún
              token se guarda en <code>localStorage</code> ni en <code>IndexedDB</code>.
            </p>
          </div>

          <div className="m7-btn-row">
            {user.rol === ROLES.ADMIN && (
              <Link className="m7-btn m7-btn-primary" to="/admin">
                Ir al Panel Admin
              </Link>
            )}
            {user.rol === ROLES.JURADO && (
              <Link className="m7-btn m7-btn-secondary" to="/jurado">
                Ir a Rúbrica de Jurado
              </Link>
            )}
            <button
              type="button"
              className="m7-btn m7-btn-danger"
              disabled={submitting}
              onClick={handleLogout}
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      ) : (
        <div className="card m7-stack" style={{ maxInlineSize: '30rem' }}>
          <form className="m7-form" onSubmit={handleSubmit}>
            <div className="m7-field">
              <label htmlFor="m7-username">Usuario</label>
              <input
                id="m7-username"
                name="username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin o jurado1"
              />
            </div>

            <div className="m7-field">
              <label htmlFor="m7-password">Contraseña</label>
              <input
                id="m7-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <div className="m7-btn-row">
              <button
                type="submit"
                className="m7-btn m7-btn-primary"
                disabled={submitting || IS_MOCK_MODE}
              >
                {submitting ? 'Ingresando…' : 'Iniciar sesión'}
              </button>
            </div>
          </form>

          <div>
            <p style={{ marginBlock: '0 0.45rem', fontSize: '0.84rem', color: 'var(--color-muted)' }}>
              Cuentas de demostración rápida para la exposición:
            </p>
            <div className="m7-btn-row">
              <button
                type="button"
                className="m7-btn"
                onClick={() => {
                  setUsername('admin');
                  setPassword('admin123');
                }}
              >
                Cargar Admin
              </button>
              <button
                type="button"
                className="m7-btn"
                onClick={() => {
                  setUsername('jurado1');
                  setPassword('jurado123');
                }}
              >
                Cargar Jurado 1
              </button>
              <button
                type="button"
                className="m7-btn"
                onClick={() => {
                  setUsername('jurado2');
                  setPassword('jurado123');
                }}
              >
                Cargar Jurado 2
              </button>
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <p className={`m7-feedback ${feedback.type === 'ok' ? 'is-ok' : 'is-err'}`} role="status">
          {feedback.text}
        </p>
      )}
    </section>
  );
}
