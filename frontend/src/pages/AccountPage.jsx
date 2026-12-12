import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getCurrentUser } from '../services/authService';
import { formatDateTime } from '../utils/format';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';

export default function AccountPage() {
  useDocumentTitle('My account');
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  // Asks the server who you are (rather than trusting what the browser remembers).
  const { data: user, error, loading, reload } = useApi((signal) => getCurrentUser({ signal }), []);

  const signOut = async () => {
    setLeaving(true);
    await logout();
    navigate('/');
  };

  return (
    <div className="container page page--narrow">
      <header className="page__head">
        <h1>My account</h1>
      </header>
      {loading && <LoadingSpinner label="Loading your account…" />}
      {error && <ErrorMessage title="We could not load your account" message={error.message} onRetry={reload} />}
      {user && (
        <div className="auth-card">
          <dl className="facts__list">
            <div className="facts__row"><dt>Name</dt><dd>{user.name}</dd></div>
            <div className="facts__row"><dt>Email</dt><dd>{user.email}</dd></div>
            <div className="facts__row"><dt>Role</dt><dd>{user.role === 'admin' ? 'Administrator' : 'Member'}</dd></div>
            <div className="facts__row"><dt>Member since</dt><dd>{formatDateTime(user.createdAt)}</dd></div>
          </dl>
          <p className="state__actions">
            <Link to="/favourites" className="btn btn--ghost">My favourites</Link>
            <Link to="/observations?view=mine" className="btn btn--ghost">My sightings</Link>
            <button type="button" className="btn btn--primary" onClick={signOut} disabled={leaving}>{leaving ? 'Signing out…' : 'Sign out'}</button>
          </p>
        </div>
      )}
    </div>
  );
}
