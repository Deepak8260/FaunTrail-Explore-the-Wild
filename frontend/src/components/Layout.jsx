import { NavLink, Link, Outlet } from 'react-router-dom';
import { config } from '../config';

export default function Layout() {
  return (
    <div className="app">
      <header className="site-header">
        <div className="container">
          <Link to="/" className="brand">{config.appName}</Link>
          <nav className="nav" aria-label="Main">
            <NavLink to="/" end>Home</NavLink>
            <NavLink to="/explore">Explore</NavLink>
            <NavLink to="/observations/new">Submit Sighting</NavLink>
            <NavLink to="/login">Login</NavLink>
          </nav>
        </div>
      </header>
      <main className="app-main">
        <div className="container"><Outlet /></div>
      </main>
      <footer className="site-footer">
        <div className="container">© {new Date().getFullYear()} {config.appName} · {config.tagline}</div>
      </footer>
    </div>
  );
}
