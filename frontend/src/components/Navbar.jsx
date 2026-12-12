import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { config } from '../config';
import { useAuth } from '../hooks/useAuth';

export function LogoMark() {
  return (
    <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" focusable="false" className="brand__mark">
      <defs>
        <linearGradient id="leaf-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6e2a8" />
          <stop offset="1" stopColor="#c8923a" />
        </linearGradient>
      </defs>
      <path d="M6 24C6 12 14 5 27 5c-1 13-7 22-17 22-1.8 0-3-.8-4-3z" fill="url(#leaf-gold)" />
      <path d="M8 25c5-7 10-11 16-15" stroke="#1b2e21" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { status, user, isAdmin, logout, retrySession } = useAuth();
  const navigate = useNavigate();
  const close = () => setOpen(false);
  const signedIn = status === 'authenticated';

  const signOut = async () => {
    close();
    await logout();
    navigate('/');
  };

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link to="/" className="brand" onClick={close}>
          <LogoMark />
          <span className="brand__name">{config.appName}</span>
        </Link>
        <button type="button" className="nav-toggle" aria-expanded={open} aria-controls="main-nav" onClick={() => setOpen((o) => !o)}>
          <span className="visually-hidden">{open ? 'Close menu' : 'Open menu'}</span>
          <span className="nav-toggle__bars" aria-hidden="true" />
        </button>
        <nav id="main-nav" className={`nav${open ? ' is-open' : ''}`} aria-label="Main">
          <div className="nav__links">
            <NavLink to="/" end onClick={close}>Home</NavLink>
            <NavLink to="/explore" onClick={close}>Explore</NavLink>
            <NavLink to="/observations" end onClick={close}>Sightings</NavLink>
            {signedIn && <NavLink to="/observations/submit" onClick={close}>Report a sighting</NavLink>}
            {signedIn && <NavLink to="/favourites" onClick={close}>Favourites</NavLink>}
            {isAdmin && <NavLink to="/admin" onClick={close}>Admin</NavLink>}
          </div>
          <span className="nav__account">
            {signedIn ? (
              <>
                <NavLink to="/account" className="nav__user" title={user.email} onClick={close}>{user.name}</NavLink>
                <button type="button" className="btn btn--glass nav__btn" onClick={signOut}>Sign out</button>
              </>
            ) : status === 'anonymous' ? (
              <>
                <NavLink to="/login" onClick={close}>Log in</NavLink>
                <Link to="/register" className="btn btn--gold nav__btn" onClick={close}>Sign up</Link>
              </>
            ) : status === 'unavailable' ? (
              <button type="button" className="btn btn--glass nav__btn" onClick={retrySession}>Reconnect</button>
            ) : null}
          </span>
        </nav>
      </div>
    </header>
  );
}
