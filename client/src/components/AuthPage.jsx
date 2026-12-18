import { useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import Brand from './Brand.jsx';
import ThemeToggle from './ThemeToggle.jsx';

export default function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });
  const switchMode = (next) => { setMode(next); setErrors([]); };

  async function submit(e) {
    e.preventDefault();
    setErrors([]);
    setBusy(true);
    try {
      if (isLogin) await login(form.email, form.password);
      else await register(form.name, form.email, form.password);
    } catch (err) {
      setErrors(err.details?.length ? err.details : [err.message]);
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-theme"><ThemeToggle /></div>
      <div className="auth-card panel">
        <Brand size="lg" />
        <p className="muted auth-lead">Report, track and resolve incidents with your team.</p>

        <div className="tabs" role="tablist" aria-label="Sign in or create an account">
          <button role="tab" aria-selected={isLogin} className={isLogin ? 'active' : ''} onClick={() => switchMode('login')}>Sign in</button>
          <button role="tab" aria-selected={!isLogin} className={!isLogin ? 'active' : ''} onClick={() => switchMode('register')}>Create account</button>
        </div>

        <form className="form" onSubmit={submit} noValidate>
          {errors.length > 0 && (
            <ul className="error-list" role="alert">
              {errors.map((m) => <li key={m}>{m}</li>)}
            </ul>
          )}
          {!isLogin && (
            <label>
              Name
              <input value={form.name} onChange={set('name')} autoComplete="name" maxLength={50} />
            </label>
          )}
          <label>
            Email
            <input type="email" value={form.email} onChange={set('email')} autoComplete="email" maxLength={100} />
          </label>
          <label>
            Password
            <input
              type="password"
              value={form.password}
              onChange={set('password')}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              maxLength={100}
            />
            {!isLogin && <span className="hint">At least 8 characters.</span>}
          </label>
          <button type="submit" className="primary block" disabled={busy}>
            {busy ? 'Please wait…' : isLogin ? 'Sign in' : 'Create account'}
          </button>
        </form>

        {!isLogin && (
          <p className="muted small">The first account on a new install becomes the admin. Everyone after that starts as a reporter.</p>
        )}
      </div>
    </main>
  );
}
