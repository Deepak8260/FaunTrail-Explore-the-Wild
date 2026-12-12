import axios from 'axios';
import { config } from '../config';
import { tokenStore } from './tokenStore';
import { refreshSession } from './session';
import { normalizeError } from './errors';

export const api = axios.create({
  baseURL: config.apiBaseUrl,
  timeout: 15000,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((request) => {
  const token = tokenStore.get();
  if (token) request.headers.Authorization = `Bearer ${token}`;
  return request;
});

const SESSION_EXPIRED = 'Your session has expired. Please sign in again.';

// Unwrap the { success, data } envelope; on an expired access token refresh once and replay the request.
api.interceptors.response.use(
  (response) => response.data?.data ?? response.data,
  async (error) => {
    const request = error.config;
    const status = error.response?.status;
    const code = error.response?.data?.error?.code;

    if (status === 401 && request && tokenStore.get() && !request.skipSessionHandling) {
      if (code === 'TOKEN_EXPIRED' && !request.retried) {
        try {
          await refreshSession();
          request.retried = true;
          return api(request);
        } catch (refreshError) {
          // Only a rejected refresh means the session is over; a network blip should not sign the user out.
          if (refreshError?.response?.status === 401) tokenStore.expire(SESSION_EXPIRED);
          return Promise.reject(normalizeError(refreshError?.response ? refreshError : error));
        }
      }
      if (code === 'INVALID_TOKEN' || code === 'SESSION_ENDED') tokenStore.expire(SESSION_EXPIRED);
    }
    return Promise.reject(normalizeError(error));
  }
);
