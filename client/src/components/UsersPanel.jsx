import { useEffect, useState } from 'react';
import * as authApi from '../api/auth';
import { useToast } from './Toasts.jsx';
import { initials } from '../lib/format';

export default function UsersPanel({ currentUserId, onClose }) {
  const toast = useToast();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    authApi.listUsers().then(setUsers).catch((err) => setError(err.message));
  }, []);

  async function changeRole(user, role) {
    try {
      const updated = await authApi.setUserRole(user._id, role);
      setUsers((list) => list.map((u) => (u._id === updated._id ? updated : u)));
      toast.success(`${user.name} is now ${role === 'admin' ? 'an admin' : 'a reporter'}`);
    } catch (err) {
      toast.error(err.details?.[0] || err.message);
    }
  }

  return (
    <section className="panel users" aria-label="Users">
      <header className="panel-head">
        <h2>Users</h2>
        <button onClick={onClose}>Close</button>
      </header>
      {error && <p className="error-list" role="alert">{error}</p>}
      {!users && !error && <p className="muted">Loading users…</p>}
      {users && (
        <ul className="user-list">
          {users.map((u) => (
            <li key={u._id}>
              <span className="avatar" aria-hidden="true">{initials(u.name)}</span>
              <span className="user-info">
                <strong>{u.name}{u._id === currentUserId && <span className="muted"> (you)</span>}</strong>
                <span className="muted">{u.email}</span>
              </span>
              <select
                value={u.role}
                onChange={(e) => changeRole(u, e.target.value)}
                disabled={u._id === currentUserId}
                aria-label={`Role for ${u.name}`}
                title={u._id === currentUserId ? "You can't change your own role" : undefined}
              >
                <option value="reporter">Reporter</option>
                <option value="admin">Admin</option>
              </select>
            </li>
          ))}
        </ul>
      )}
      <p className="muted small">Admins can change or delete any incident, export CSV and manage users. Reporters can report incidents and change their own.</p>
    </section>
  );
}
