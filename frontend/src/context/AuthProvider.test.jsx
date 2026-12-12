import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import AuthProvider from './AuthProvider';
import { useAuth } from '../hooks/useAuth';
import * as authService from '../services/authService';
import { sessionHint } from '../services/tokenStore';

vi.mock('../services/authService');
const Probe = () => { const { status, user } = useAuth(); return <p>{status}:{user?.name ?? '-'}</p>; };
const mount = () => render(<AuthProvider><Probe /></AuthProvider>);

beforeEach(() => { vi.resetAllMocks(); localStorage.clear(); });

test('no session hint: anonymous immediately, no request is made', () => {
  mount();
  expect(screen.getByText('anonymous:-')).toBeInTheDocument();
  expect(authService.restoreSession).not.toHaveBeenCalled();
});

test('a valid session is restored', async () => {
  sessionHint.set();
  authService.restoreSession.mockResolvedValue({ name: 'Asha' });
  mount();
  expect(await screen.findByText('authenticated:Asha')).toBeInTheDocument();
});

test('a rejected refresh token (401) means signed out and forgets the hint', async () => {
  sessionHint.set();
  authService.restoreSession.mockRejectedValue({ response: { status: 401 } });
  mount();
  expect(await screen.findByText('anonymous:-')).toBeInTheDocument();
  expect(sessionHint.has()).toBe(false);
});

test('a network or server failure is NOT treated as signed out, and the hint is kept', async () => {
  sessionHint.set();
  authService.restoreSession.mockRejectedValue(new Error('Network Error'));
  mount();
  expect(await screen.findByText('unavailable:-')).toBeInTheDocument();
  expect(sessionHint.has()).toBe(true);
});

test('a 503 from a database outage is also "unavailable", not "signed out"', async () => {
  sessionHint.set();
  authService.restoreSession.mockRejectedValue({ response: { status: 503 } });
  mount();
  await waitFor(() => expect(screen.getByText('unavailable:-')).toBeInTheDocument());
});
