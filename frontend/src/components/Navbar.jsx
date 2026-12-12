import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { config } from '../config';
import { useAuth } from '../hooks/useAuth';

export function LogoMark() {
  return (
    <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" focusable="false" className="brand__mark">
      <circle cx="16" cy="16" r="15" fill="#f4efe3" />
      <path d="M8 22c0-8 6-13 15-13-1 9-5 15-12 15-1.2 0-2-.6-3-2z" fill="#3f6148" />
      <path d="M9 23c4-5 8-8 13-11" stroke="#f4efe3" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { status, user, isAdmin, logout } = useAuth();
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
          <NavLink to="/" end onClick={close}>Home</NavLink>
          <NavLink to="/explore" onClick={close}>Explore</NavLink>
          <NavLink to="/observations" end onClick={close}>Sightings</NavLink>
          {signedIn && <NavLink to="/observations/submit" onClick={close}>Report a sighting</NavLink>}
          {signedIn && <NavLink to="/favourites" onClick={close}>Favourites</NavLink>}
          {isAdmin && <NavLink to="/admin" onClick={close}>Admin</NavLink>}
          <span className="nav__account">
            {signedIn ? (
              <>
                <span className="nav__user" title={user.email}>{user.name}</span>
                <button type="button" className="btn btn--light nav__btn" onClick={signOut}>Sign out</button>
              </>
            ) : status === 'anonymous' ? (
              <>
                <NavLink to="/login" onClick={close}>Log in</NavLink>
                <Link to="/register" className="btn btn--light nav__btn" onClick={close}>Sign up</Link>
              </>
            ) : null}
          </span>
        </nav>
      </div>
    </header>
  );
}
