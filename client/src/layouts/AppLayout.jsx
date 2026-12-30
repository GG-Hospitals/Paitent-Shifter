import { Bell, ChevronDown, KeyRound, LogOut, Menu } from 'lucide-react';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { AlertSettings } from '../components/layout/AlertSettings.jsx';
import { AlertWatcher } from '../components/layout/AlertWatcher.jsx';
import { ChangePassword } from '../components/layout/ChangePassword.jsx';
import { IconButton, Spinner } from '../components/ui/index.jsx';
import { APP_NAME } from '../config/app.js';
import { visibleNavigation } from '../config/navigation.js';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDate, formatTime } from '../utils/format.js';

function Clock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(t); }, []);
  return <div className="clock"><strong>{formatTime(now)}</strong><span>{formatDate(now)}</span></div>;
}

function NavGroup({ group, path }) {
  const inside = group.items.some((i) => i.to && (i.end ? path === i.to : path.startsWith(i.to)));
  const [open, setOpen] = useState(inside);
  useEffect(() => { if (inside) setOpen(true); }, [inside]);
  const Icon = group.icon;
  return (
    <div className="nav-group">
      <button type="button" aria-expanded={open} className={inside ? 'current' : ''} onClick={() => setOpen(!open)}><Icon size={18} aria-hidden /> {group.label} <ChevronDown size={15} className="chevron" aria-hidden /></button>
      {open && <div className="nav-items">{group.items.map((i) => (i.heading ? <span key={i.heading} className="nav-heading">{i.heading}</span> : <NavLink key={i.to} to={i.to} end={i.end}>{i.label}</NavLink>))}</div>}
    </div>
  );
}

export function AppLayout() {
  const { user, can, logout } = useAuth();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [password, setPassword] = useState(false);
  const [alerts, setAlerts] = useState(false);
  const reports = useApi(can('reports:view') ? '/reports' : null);
  const menu = useMemo(() => visibleNavigation(can, reports.data ?? []), [can, reports.data]);
  useEffect(() => { setMenuOpen(false); }, [pathname]);
  const current = menu.flatMap((n) => n.items ?? [n]).filter((i) => i.to).sort((a, b) => b.to.length - a.to.length).find((i) => pathname.startsWith(i.to));
  useEffect(() => { document.title = current ? `${current.label} | ${APP_NAME}` : APP_NAME; }, [current]);

  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand"><img src="/favicon.svg" alt="" width="28" height="28" /> {APP_NAME}</div>
        <nav aria-label="Main">
          {menu.map((n) => (n.items ? <NavGroup key={n.label} group={n} path={pathname} /> : <NavLink key={n.to} to={n.to}><n.icon size={18} aria-hidden /> {n.label}</NavLink>))}
        </nav>
      </aside>
      {menuOpen && <button type="button" className="scrim" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
      <div className="workspace">
        <header className="topbar">
          <span className="menu-toggle"><IconButton icon={Menu} label="Open menu" onClick={() => setMenuOpen(true)} /></span>
          <Clock />
          <div className="account"><div><strong>{user.name}</strong><span>{user.area ? `${user.role}, ${user.area}` : user.role}</span></div>
            {can('notifications:view') && <IconButton icon={Bell} label="Alert settings" onClick={() => setAlerts(true)} />}
            <IconButton icon={KeyRound} label="Change password" onClick={() => setPassword(true)} /><IconButton icon={LogOut} label="Sign out" onClick={logout} /></div>
        </header>
        <main id="main"><Suspense fallback={<Spinner />}><Outlet /></Suspense></main>
      </div>
      {password && <ChangePassword onClose={() => setPassword(false)} />}
      {alerts && <AlertSettings onClose={() => setAlerts(false)} />}
      {can('notifications:view') && <AlertWatcher />}
    </div>
  );
}
