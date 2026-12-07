import { useEffect, useState } from 'react';
import { api, clearSession, getStoredUser } from './api';
import { Toaster } from './toast.jsx';
import Login from './screens/Login.jsx';
import Dashboard from './screens/Dashboard.jsx';
import ClockInOut from './screens/ClockInOut.jsx';
import Timesheets from './screens/Timesheets.jsx';
import Clients from './screens/Clients.jsx';
import Payroll from './screens/Payroll.jsx';
import Profile from './screens/Profile.jsx';
import Settings from './screens/Settings.jsx';
import Admin from './screens/Admin.jsx';
import ClockCode from './screens/ClockCode.jsx';

// Sidebar menu (per the spec): Timesheets, Clients, Payroll, Profile, Settings.
const SIDEBAR = [
  ['timesheets', 'Timesheets'],
  ['clients', 'Clients'],
  ['payroll', 'Payroll'],
  ['profile', 'Profile'],
  ['settings', 'Settings'],
];

export default function App() {
  const [user, setUser] = useState(getStoredUser);
  // ?view=clock (home-screen shortcuts) opens that screen directly.
  const [view, setView] = useState(() => {
    const v = new URLSearchParams(window.location.search).get('view');
    return ['clock', 'clients', 'timesheets', 'payroll'].includes(v) ? v : 'dashboard';
  });
  const [installPrompt, setInstallPrompt] = useState(null);

  // PWA install button (Chrome / Edge / Android). On iPhone: Share → Add to Home Screen.
  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const onInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }
  const [salonName, setSalonName] = useState('');

  // Salon name (Admin → Salon settings) shown in the top bar.
  useEffect(() => {
    if (!user) return;
    api('/api/settings')
      .then((s) => setSalonName(s.salon_name))
      .catch(() => {});
    const onSettings = (e) => setSalonName(e.detail.salon_name);
    window.addEventListener('salonflow:settings', onSettings);
    return () => window.removeEventListener('salonflow:settings', onSettings);
  }, [user]);

  // Any 401 from the API (expired token) signs the user out.
  useEffect(() => {
    const onLogout = () => {
      setUser(null);
      setView('dashboard');
    };
    window.addEventListener('salonflow:logout', onLogout);
    return () => window.removeEventListener('salonflow:logout', onLogout);
  }, []);

  async function logout() {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch {
      // Logging out works even if the server is unreachable.
    }
    clearSession();
    setUser(null);
    setView('dashboard');
  }

  if (!user)
    return (
      <>
        <Login onLogin={(u) => setUser(u)} />
        <Toaster />
      </>
    );

  const isOwner = user.role === 'owner';
  const tab = (id, label) => (
    <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>
      {label}
    </button>
  );

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          SalonFlow{salonName && <span className="brand-salon">{salonName}</span>}
        </div>
        <nav>
          {tab('dashboard', 'Dashboard')}
          {tab('clock', 'Clock In / Out')}
          {isOwner && tab('code', 'Clock code')}
          {isOwner && tab('admin', 'Admin')}
        </nav>
        <div className="user-chip">
          {installPrompt && (
            <button className="install-btn" onClick={install}>
              ⤓ Install app
            </button>
          )}
          {user.name} · {user.role}
          <button className="link-btn" onClick={logout}>
            Log out
          </button>
        </div>
      </header>
      <div className="layout">
        <aside className="sidebar">
          <nav>{SIDEBAR.map(([id, label]) => tab(id, label))}</nav>
        </aside>
        <main>
          {view === 'dashboard' && <Dashboard user={user} go={setView} />}
          {view === 'clock' && <ClockInOut user={user} />}
          {view === 'timesheets' && <Timesheets user={user} />}
          {view === 'clients' && <Clients user={user} />}
          {view === 'payroll' && <Payroll user={user} />}
          {view === 'profile' && <Profile user={user} />}
          {view === 'settings' && <Settings user={user} onLogout={logout} />}
          {view === 'admin' && <Admin user={user} />}
          {view === 'code' && <ClockCode user={user} />}
        </main>
      </div>
      <Toaster />
    </div>
  );
}
