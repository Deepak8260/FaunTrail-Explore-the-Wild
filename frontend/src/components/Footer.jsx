import { Link } from 'react-router-dom';
import { config } from '../config';
import { LogoMark } from './Navbar';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <div>
          <p className="site-footer__brand"><LogoMark /> {config.appName}</p>
          <p className="site-footer__tag">{config.tagline}</p>
        </div>
        <nav aria-label="Footer">
          <Link to="/">Home</Link>
          <Link to="/explore">Explore wildlife</Link>
        </nav>
      </div>
      <div className="container site-footer__legal">
        <p>© {new Date().getFullYear()} {config.appName}. Conservation statuses follow the IUCN Red List categories.</p>
      </div>
    </footer>
  );
}
