import { Routes, Route } from 'react-router-dom';
import AuthProvider from './context/AuthProvider';
import Layout from './components/Layout';
import { ProtectedRoute, AdminRoute } from './components/ProtectedRoute';
import HomePage from './pages/HomePage';
import ExplorePage from './pages/ExplorePage';
import AnimalDetailPage from './pages/AnimalDetailPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import AccountPage from './pages/AccountPage';
import FavouritesPage from './pages/FavouritesPage';
import SubmitObservationPage from './pages/SubmitObservationPage';
import ObservationsPage from './pages/ObservationsPage';
import ObservationDetailPage from './pages/ObservationDetailPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AdminObservationsPage from './pages/AdminObservationsPage';
import AdminObservationPage from './pages/AdminObservationPage';
import NotFoundPage from './pages/NotFoundPage';

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="explore" element={<ExplorePage />} />
          <Route path="animals/:slug" element={<AnimalDetailPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="observations" element={<ObservationsPage />} />
          <Route path="observations/:id" element={<ObservationDetailPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="account" element={<AccountPage />} />
            <Route path="favourites" element={<FavouritesPage />} />
            <Route path="observations/submit" element={<SubmitObservationPage />} />
          </Route>
          <Route element={<AdminRoute />}>
            <Route path="admin" element={<AdminDashboardPage />} />
            <Route path="admin/observations" element={<AdminObservationsPage />} />
            <Route path="admin/observations/:id" element={<AdminObservationPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
