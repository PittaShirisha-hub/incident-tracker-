import { useCallback, useEffect, useRef, useState } from 'react';
import * as api from './api/incidents';
import { useAuth } from './auth/AuthContext.jsx';
import { useToast } from './components/Toasts.jsx';
import Brand from './components/Brand.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';
import StatsBar from './components/StatsBar.jsx';
import Dashboard from './components/Dashboard.jsx';
import IncidentList from './components/IncidentList.jsx';
import IncidentForm from './components/IncidentForm.jsx';
import IncidentDetail from './components/IncidentDetail.jsx';
import Pagination from './components/Pagination.jsx';
import UsersPanel from './components/UsersPanel.jsx';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import { initials } from './lib/format';

const DEFAULT_QUERY = { q: '', severity: '', status: '', sort: 'newest', overdue: false, mine: false, page: 1, limit: 10 };
const NARROW = '(max-width: 800px)';

export default function Tracker() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const isAdmin = user.role === 'admin';

  const [data, setData] = useState({ items: [], total: 0, page: 1, pages: 1, limit: 10 });
  const [stats, setStats] = useState(null);
  const [query, setQuery] = useState(DEFAULT_QUERY);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedCache, setSelectedCache] = useState(null); // keeps the open incident visible when it is not on the current page
  const [mode, setMode] = useState('view'); // 'view' | 'create' | 'edit'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showDashboard, setShowDashboard] = useState(() => !window.matchMedia(NARROW).matches); // starts hidden on phones, where it would push the list far down
  const [showUsers, setShowUsers] = useState(false);
  const [version, setVersion] = useState(0); // bumped after every change so the dashboard refetches
  const [confirming, setConfirming] = useState(null);
  const latest = useRef(0);
  const asideRef = useRef(null);

  const load = useCallback(async () => {
    const id = ++latest.current;
    try {
      const [list, s] = await Promise.all([api.listIncidents(query), api.getStats()]);
      if (id !== latest.current) return; // a newer request has started; ignore this one
      if (list.items.length === 0 && list.total > 0 && query.page > list.pages) {
        setQuery((q) => ({ ...q, page: list.pages })); // e.g. the last item on the last page was deleted
        return;
      }
      setData(list);
      setStats(s);
      setError('');
    } catch (err) {
      if (id === latest.current) setError(err.message);
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, [query]);

  // Debounce so typing in the search box doesn't fire a request per keystroke.
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const refresh = () => { load(); setVersion((v) => v + 1); };

  const selected =
  (selectedCache?._id === selectedId ? selectedCache : null) ||
  data.items.find((i) => i._id === selectedId) ||
  null;
  const canEdit = (incident) => isAdmin || incident.reportedBy === user._id;
  const hasPanel = mode !== 'view' || Boolean(selected);
  const filtered = Boolean(query.q || query.severity || query.status || query.overdue || query.mine);

  // Any change to the search, filters or sort goes back to page 1.
  const changeQuery = (patch) => setQuery((q) => ({ ...q, page: 1, ...patch }));
  const field = (name) => (e) => changeQuery({ [name]: e.target.value });
  const clearFilters = () => changeQuery({ q: '', severity: '', status: '', overdue: false, mine: false });

  function select(incident) {
    setSelectedId(incident._id);
    setSelectedCache(incident);
    setMode('view');
  }
  const closePanel = () => { setSelectedId(null); setSelectedCache(null); setMode('view'); };

  // On phones the detail panel is shown above the list; bring it into view.
  useEffect(() => {
    if (hasPanel && window.matchMedia(NARROW).matches) asideRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [selectedId, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Escape closes the open incident (unless the person is typing in a field).
  useEffect(() => {
    function onKey(e) {
      if (e.key !== 'Escape' || mode !== 'view' || !selectedId) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      closePanel();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, selectedId]);

  async function handleCreate(body) {
    const created = await api.createIncident(body);
    select(created);
    toast.success('Incident reported');
    refresh();
  }
  async function handleUpdate(body) {
    const updated = await api.updateIncident(selected._id, body);
    setSelectedCache(updated);
    setMode('view');
    toast.success('Changes saved');
    refresh();
  }
  async function handleStatus(id, status, note) {
    const updated = await api.changeStatus(id, status, note);
    setSelectedCache(updated);
    toast.success(`Moved to ${status}`);
    refresh();
  }
  async function confirmDelete() {
    const incident = confirming;
    setConfirming(null);
    try {
      await api.deleteIncident(incident._id);
      closePanel();
      toast.success('Incident deleted');
      refresh();
    } catch (err) {
      toast.error(err.message);
    }
  }
  async function handleExport() {
    try {
      await api.downloadCsv(query);
      toast.success('CSV downloaded');
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div className="app">
      <header className="top">
        <Brand />
        <div className="top-actions">
          <span className="user-chip">
            <span className="avatar" aria-hidden="true">{initials(user.name)}</span>
            <span className="user-name">{user.name}</span>
            <span className={`badge role-${user.role}`}>{user.role}</span>
          </span>
          {isAdmin && (
            <button className="ghost" aria-pressed={showUsers} onClick={() => setShowUsers((v) => !v)}>Users</button>
          )}
          <ThemeToggle />
          <button className="ghost" onClick={() => logout()}>Sign out</button>
        </div>
      </header>

      <div className="toolbar">
        <button className="primary" onClick={() => setMode('create')}>+ Report incident</button>
        <button onClick={() => setShowDashboard((v) => !v)}>
          {showDashboard ? 'Hide dashboard' : 'Show dashboard'}
        </button>
        {isAdmin && (
          <button onClick={handleExport} title="Downloads the incidents that match the current search and filters">Export CSV</button>
        )}
      </div>

      {error && (
        <div className="banner" role="alert">
          <span>{error}</span>
          <button onClick={load}>Retry</button>
        </div>
      )}

      <StatsBar stats={stats} overdueActive={query.overdue} onOverdue={() => changeQuery({ overdue: !query.overdue })} />
      {showDashboard && <Dashboard stats={stats} version={version} />}
      {showUsers && isAdmin && <UsersPanel currentUserId={user._id} onClose={() => setShowUsers(false)} />}

      <div className={`layout ${hasPanel ? 'has-panel' : ''}`}>
        <section aria-label="Incidents">
          <div className="filters">
            <input type="search" className="grow" placeholder="Search title, description, assignee" aria-label="Search incidents" value={query.q} onChange={field('q')} />
            <select value={query.severity} onChange={field('severity')} aria-label="Filter by severity">
              <option value="">All severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <select value={query.status} onChange={field('status')} aria-label="Filter by status">
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="investigating">Investigating</option>
              <option value="resolved">Resolved</option>
            </select>
            <select value={query.sort} onChange={field('sort')} aria-label="Sort incidents">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="updated">Recently updated</option>
              <option value="severity">Highest severity</option>
              <option value="due">Due soonest</option>
            </select>
          </div>
          <div className="chips">
            <label className="chip">
              <input type="checkbox" checked={query.overdue} onChange={(e) => changeQuery({ overdue: e.target.checked })} /> Overdue only
            </label>
            <label className="chip">
              <input type="checkbox" checked={query.mine} onChange={(e) => changeQuery({ mine: e.target.checked })} /> Reported by me
            </label>
            {filtered && <button className="link" onClick={clearFilters}>Clear filters</button>}
          </div>

          <IncidentList incidents={data.items} selectedId={selectedId} loading={loading} filtered={filtered} onSelect={select} />
          <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onPage={(page) => setQuery((q) => ({ ...q, page }))} />
        </section>

        <aside ref={asideRef} aria-label="Incident details">
          {mode === 'create' && <IncidentForm onSubmit={handleCreate} onCancel={() => setMode('view')} />}
          {mode === 'edit' && selected && <IncidentForm initial={selected} onSubmit={handleUpdate} onCancel={() => setMode('view')} />}
          {mode === 'view' && selected && (
            <IncidentDetail
              key={selected._id}
              incident={selected}
              canEdit={canEdit(selected)}
              canDelete={isAdmin}
              onStatus={handleStatus}
              onEdit={() => setMode('edit')}
              onDelete={setConfirming}
              onClose={closePanel}
            />
          )}
          {mode === 'view' && !selected && <p className="muted placeholder">Select an incident to see its timeline.</p>}
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(confirming)}
        title="Delete this incident?"
        message={confirming ? `“${confirming.title}” and its timeline will be permanently deleted. This cannot be undone.` : ''}
        confirmLabel="Delete"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setConfirming(null)}
      />
    </div>
  );
}
