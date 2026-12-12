import { api } from './api';

// Only meaningful values are sent: undefined, null and '' are dropped.
const clean = (params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));

export const getCategories = ({ signal } = {}) => api.get('/categories', { signal }).then((d) => d.categories);

// Returns { animals, pagination }. Search, category filter, sorting and paging all happen on the server.
export const getAnimals = (params = {}, { signal } = {}) => api.get('/animals', { params: clean(params), signal });

export const getAnimalBySlug = (slug, { signal } = {}) =>
  api.get(`/animals/slug/${encodeURIComponent(slug)}`, { signal }).then((d) => d.animal);
