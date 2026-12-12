import { vi } from 'vitest';

export const asUser = (over = {}) => ({ id: 1, name: 'Asha Rao', email: 'asha@example.com', role: 'user', createdAt: '2026-01-01T00:00:00Z', ...over });

// Builds the value useAuth() should return. Use with vi.mocked(useAuth).mockReturnValue(authValue(...)).
export const authValue = ({ user = null, status = user ? 'authenticated' : 'anonymous', ...rest } = {}) => ({
  status, user, isAdmin: user?.role === 'admin', notice: '',
  clearNotice: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn(), ...rest,
});
