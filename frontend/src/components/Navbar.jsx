import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { config } from '../config';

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
  const close = () => setOpen(false);
  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link to="/" className="brand" onClick={close}>
          <LogoMark />
          <span className="brand__name">{config.appName}</span>
        </Link>
        <button
          type="button"
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="main-nav"
          onClick={() => setOpen((o) => !o)}
        >
          <span className="visually-hidden">{open ? 'Close menu' : 'Open menu'}</span>
          <span className="nav-toggle__bars" aria-hidden="true" />
        </button>
        <nav id="main-nav" className={`nav${open ? ' is-open' : ''}`} aria-label="Main">
          <NavLink to="/" end onClick={close}>Home</NavLink>
          <NavLink to="/explore" onClick={close}>Explore</NavLink>
        </nav>
      </div>
    </header>
  );
}
