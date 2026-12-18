import { useAuth } from './auth/AuthContext.jsx';
import AuthPage from './components/AuthPage.jsx';
import Tracker from './Tracker.jsx';

export default function App() {
  const { user, ready } = useAuth();
  if (!ready) return <div className="splash" role="status">Loading…</div>;
  return user ? <Tracker /> : <AuthPage />;
}
