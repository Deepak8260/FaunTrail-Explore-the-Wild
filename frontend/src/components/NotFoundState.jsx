import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function NotFoundState({ title = 'Page not found', code = '404', children }) {
  useDocumentTitle(code === '403' ? 'No access' : 'Not found');
  return (
    <div className="container page">
      <div className="state state--notfound" role="alert">
        <p className="state__code" aria-hidden="true">{code}</p>
        <h1 className="state__title">{title}</h1>
        <p>{children || 'It may have been moved, or the address might be mistyped.'}</p>
        <p className="state__actions">
          <Link to="/explore" className="btn btn--primary">Explore wildlife</Link>
          <Link to="/" className="btn btn--ghost">Back to home</Link>
        </p>
      </div>
    </div>
  );
}
