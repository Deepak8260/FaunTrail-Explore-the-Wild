import axios from 'axios';
import { config } from '../config';

export const api = axios.create({
  baseURL: config.apiBaseUrl,
  timeout: 15000,
  withCredentials: true, // sends the HTTP-only refresh cookie to the API
  headers: { 'Content-Type': 'application/json' },
});

// Unwrap the { success, data } envelope and normalise errors to { message, code }.
api.interceptors.response.use(
  (response) => response.data?.data ?? response.data,
  (error) => {
    const apiError = error.response?.data?.error;
    return Promise.reject({
      message: apiError?.message || error.message || 'Network error',
      code: apiError?.code || 'NETWORK_ERROR',
      status: error.response?.status,
    });
  }
);
