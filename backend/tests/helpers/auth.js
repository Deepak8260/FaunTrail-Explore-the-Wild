import request from 'supertest';

export const CSRF = { 'X-Requested-With': 'FaunTrail' };
export const validUser = (over = {}) => ({ name: 'Test User', email: 'test@example.com', password: 'Password123', ...over });

export const register = (app, body = validUser()) => request(app).post('/api/v1/auth/register').send(body);
export const login = (app, body) => request(app).post('/api/v1/auth/login').send(body);
export const me = (app, token) => request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);

export const cookieOf = (res) => (res.headers['set-cookie'] ?? []).find((c) => c.startsWith('ft_refresh='));
export const cookieValue = (res) => cookieOf(res)?.split(';')[0];
