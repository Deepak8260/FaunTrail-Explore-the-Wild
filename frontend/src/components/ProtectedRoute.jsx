import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import LoadingSpinner from './LoadingSpinner';
import NotFoundState from './NotFoundState';

// UX only: it keeps signed-out visitors away from pages that cannot work for them. The backend is the real security boundary.
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <div className="container page"><LoadingSpinner label="Checking your session…" /></div>;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

export function AdminRoute() {
  const { status, isAdmin } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <div className="container page"><LoadingSpinner label="Checking your session…" /></div>;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location }} />;
  if (!isAdmin) {
    return <NotFoundState code="403" title="You do not have access to this page">This area is for administrators only.</NotFoundState>;
  }
  return <Outlet />;
}
