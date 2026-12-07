import { useState } from 'react';
import { api, saveSession } from '../api';

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('morolake@intshi.ca');
  const [password, setPassword] = useState('staff123');
  const [remember, setRemember] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        auth: false,
      });
      saveSession(data.token, data.user, remember);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <div className="card login-card">
        <h1>SalonFlow</h1>
        <p className="muted">Intshi Hair · staff hours, pay &amp; client records</p>
        <form onSubmit={submit}>
          <label>
            Email
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <div className="login-options">
            <label className="checkbox">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              Remember me
            </label>
            <button type="button" className="link-btn dark" onClick={() => setShowForgot(!showForgot)}>
              Forgot password?
            </button>
          </div>
          {showForgot && (
            <p className="note">
              Ask the salon owner to set a new password for you. The owner can do this in the
              Admin console → Edit staff member → New password.
            </p>
          )}
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={busy} className="full">
            {busy ? 'Signing in…' : 'Log in'}
          </button>
        </form>
        <div className="demo-box">
          <strong>Demo logins</strong>
          <p>Staff: morolake@intshi.ca / staff123</p>
          <p>Owner: ruth@intshi.ca / owner123</p>
        </div>
      </div>
    </div>
  );
}
