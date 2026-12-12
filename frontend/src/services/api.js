import axios from 'axios';
import { config } from '../config';

export const api = axios.create({
  baseURL: config.apiBaseUrl,
  timeout: 15000,
  withCredentials: true, // sends the HTTP-only refresh cookie to the API
  headers: { 'Content-Type': 'application/json' },
});

// Unwrap the { success, data } envelope and normalise errors to { message, code, status }.
api.interceptors.response.use(
  (response) => response.data?.data ?? response.data,
  (error) => {
    if (axios.isCancel(error)) return Promise.reject({ message: 'Request cancelled', code: 'CANCELED' });
    const apiError = error.response?.data?.error;
    return Promise.reject({
      message: apiError?.message || (error.response ? 'Something went wrong' : 'Cannot reach the server. Check your connection and try again.'),
      code: apiError?.code || (error.response ? 'HTTP_ERROR' : 'NETWORK_ERROR'),
      status: error.response?.status,
      details: apiError?.details,
    });
  }
);
