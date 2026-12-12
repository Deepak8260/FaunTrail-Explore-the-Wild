import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import LoadingSpinner from './LoadingSpinner';
import NotFoundState from './NotFoundState';
import ErrorMessage from './ErrorMessage';

// UX only: it keeps signed-out visitors away from pages that cannot work for them. The backend is the real security boundary.
// Shown when the server could not be reached to confirm the session: the user is NOT sent to the login page.
function SessionUnavailable({ retry }) {
  return (
    <div className="container page">
      <ErrorMessage title="We could not check your session" message="The server is not reachable right now. Your account is fine; please try again in a moment." onRetry={retry} />
    </div>
  );
}

export function ProtectedRoute() {
  const { status, retrySession } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <div className="container page"><LoadingSpinner label="Checking your session…" /></div>;
  if (status === 'unavailable') return <SessionUnavailable retry={retrySession} />;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

export function AdminRoute() {
  const { status, isAdmin, retrySession } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <div className="container page"><LoadingSpinner label="Checking your session…" /></div>;
  if (status === 'unavailable') return <SessionUnavailable retry={retrySession} />;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location }} />;
  if (!isAdmin) {
    return <NotFoundState code="403" title="You do not have access to this page">This area is for administrators only.</NotFoundState>;
  }
  return <Outlet />;
}
