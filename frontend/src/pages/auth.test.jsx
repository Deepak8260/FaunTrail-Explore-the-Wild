import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import LoginPage from './LoginPage';
import RegisterPage from './RegisterPage';
import { ProtectedRoute, AdminRoute } from '../components/ProtectedRoute';
import AuthProvider from '../context/AuthProvider';
import { useAuth } from '../hooks/useAuth';
import * as authService from '../services/authService';
import { asUser, authValue } from '../test/auth';

vi.mock('../services/authService');
vi.mock('../hooks/useAuth', async (original) => ({ ...(await original()), useAuth: vi.fn() }));

const Where = () => { const l = useLocation(); return <div data-testid="loc">{l.pathname}{l.search}</div>; };

// For the forms we use the REAL provider with a mocked service, so the whole login/register flow is exercised.
async function realAuth() {
  const actual = await vi.importActual('../hooks/useAuth');
  vi.mocked(useAuth).mockImplementation(actual.useAuth);
}

beforeEach(() => { vi.resetAllMocks(); });

const renderForm = (ui, initial = '/login') => render(
  <MemoryRouter initialEntries={[initial]}><AuthProvider>{ui}<Where /></AuthProvider></MemoryRouter>
);

test('login validates before calling the API', async () => {
  await realAuth();
  renderForm(<Routes><Route path="/login" element={<LoginPage />} /></Routes>);
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
  expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
  expect(screen.getByText('Enter your password')).toBeInTheDocument();
  expect(authService.login).not.toHaveBeenCalled();
});

test('login success goes back to the page the user came from', async () => {
  await realAuth();
  authService.login.mockResolvedValue(asUser());
  render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: { pathname: '/favourites', search: '' } } }]}>
      <AuthProvider><Routes><Route path="/login" element={<LoginPage />} /><Route path="/favourites" element={<p>Favourites page</p>} /></Routes></AuthProvider>
    </MemoryRouter>
  );
  await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'secret123');
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
  expect(await screen.findByText('Favourites page')).toBeInTheDocument();
  expect(authService.login).toHaveBeenCalledWith({ email: 'asha@example.com', password: 'secret123' });
});

test('login refuses to redirect to another site', async () => {
  await realAuth();
  authService.login.mockResolvedValue(asUser());
  render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: { pathname: '//evil.example', search: '' } } }]}>
      <AuthProvider><Routes><Route path="/login" element={<LoginPage />} /><Route path="/" element={<p>Home</p>} /></Routes></AuthProvider>
    </MemoryRouter>
  );
  await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'secret123');
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
  expect(await screen.findByText('Home')).toBeInTheDocument();
});

test('wrong credentials show a clear message and keep the form usable', async () => {
  await realAuth();
  authService.login.mockRejectedValue({ code: 'INVALID_CREDENTIALS', status: 401, message: 'Invalid email or password' });
  renderForm(<Routes><Route path="/login" element={<LoginPage />} /></Routes>);
  await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'nope');
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('do not match an account');
  expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled();
});

test('login is disabled while the request runs (no double submit)', async () => {
  await realAuth();
  let finish;
  authService.login.mockReturnValue(new Promise((r) => { finish = r; }));
  renderForm(<Routes><Route path="/login" element={<LoginPage />} /><Route path="/" element={<p>Home</p>} /></Routes>);
  await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'secret123');
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
  expect(screen.getByRole('button', { name: 'Logging in…' })).toBeDisabled();
  finish(asUser());
  await screen.findByText('Home');
  expect(authService.login).toHaveBeenCalledTimes(1);
});

test('register validates password rules and confirmation', async () => {
  await realAuth();
  renderForm(<Routes><Route path="/register" element={<RegisterPage />} /></Routes>, '/register');
  await userEvent.type(screen.getByLabelText('Name'), 'Asha');
  await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'onlyletters');
  await userEvent.type(screen.getByLabelText('Confirm password'), 'onlyletters');
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(screen.getByText(/at least one letter and one number/)).toBeInTheDocument();
  expect(authService.register).not.toHaveBeenCalled();
});

test('register sends only name, email and password and shows EMAIL_TAKEN on the email field', async () => {
  await realAuth();
  authService.register.mockRejectedValue({ code: 'EMAIL_TAKEN', status: 409, message: 'taken' });
  renderForm(<Routes><Route path="/register" element={<RegisterPage />} /></Routes>, '/register');
  await userEvent.type(screen.getByLabelText('Name'), ' Asha ');
  await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'secret123');
  await userEvent.type(screen.getByLabelText('Confirm password'), 'secret123');
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByText(/already exists/)).toBeInTheDocument();
  expect(authService.register).toHaveBeenCalledWith({ name: 'Asha', email: 'asha@example.com', password: 'secret123' });
});

test('expired-session notice is shown on the login page', () => {
  vi.mocked(useAuth).mockReturnValue(authValue({ notice: 'Your session has expired. Please sign in again.' }));
  renderForm(<Routes><Route path="/login" element={<LoginPage />} /></Routes>);
  expect(screen.getByRole('status')).toHaveTextContent('Your session has expired');
});

const guarded = (initial) => render(
  <MemoryRouter initialEntries={[initial]}>
    <Routes>
      <Route path="/login" element={<p>Login screen</p>} />
      <Route element={<ProtectedRoute />}><Route path="/favourites" element={<p>Secret favourites</p>} /></Route>
      <Route element={<AdminRoute />}><Route path="/admin" element={<p>Admin area</p>} /></Route>
    </Routes>
  </MemoryRouter>
);

test('ProtectedRoute sends signed-out visitors to the login page', () => {
  vi.mocked(useAuth).mockReturnValue(authValue());
  guarded('/favourites');
  expect(screen.getByText('Login screen')).toBeInTheDocument();
});

test('ProtectedRoute shows a loader while the session is being restored, not the login page', () => {
  vi.mocked(useAuth).mockReturnValue(authValue({ status: 'loading' }));
  guarded('/favourites');
  expect(screen.queryByText('Login screen')).not.toBeInTheDocument();
  expect(screen.queryByText('Secret favourites')).not.toBeInTheDocument();
});

test('ProtectedRoute lets a signed-in user through', () => {
  vi.mocked(useAuth).mockReturnValue(authValue({ user: asUser() }));
  guarded('/favourites');
  expect(screen.getByText('Secret favourites')).toBeInTheDocument();
});

test('AdminRoute blocks ordinary users and admits admins', () => {
  vi.mocked(useAuth).mockReturnValue(authValue({ user: asUser() }));
  const { unmount } = guarded('/admin');
  expect(screen.getByText(/do not have access/i)).toBeInTheDocument();
  expect(screen.queryByText('Admin area')).not.toBeInTheDocument();
  unmount();
  vi.mocked(useAuth).mockReturnValue(authValue({ user: asUser({ role: 'admin' }) }));
  guarded('/admin');
  expect(screen.getByText('Admin area')).toBeInTheDocument();
});

test('AdminRoute sends signed-out visitors to login', async () => {
  vi.mocked(useAuth).mockReturnValue(authValue());
  guarded('/admin');
  await waitFor(() => expect(screen.getByText('Login screen')).toBeInTheDocument());
});

test('when the session cannot be checked (server down) the user is NOT sent to login; they can retry', () => {
  const retrySession = vi.fn();
  vi.mocked(useAuth).mockReturnValue(authValue({ status: 'unavailable', retrySession }));
  guarded('/favourites');
  expect(screen.queryByText('Login screen')).not.toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('could not check your session');
  screen.getByRole('button', { name: 'Try again' }).click();
  expect(retrySession).toHaveBeenCalled();
});
