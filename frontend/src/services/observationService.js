import { api } from './api';

const clean = (params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));

export const createObservation = (body) => api.post('/observations', body).then((d) => d.observation);
// Returns { observations, pagination }. mine=true lists the signed-in user's own submissions in every status.
export const listObservations = (params = {}, { signal } = {}) => api.get('/observations', { params: clean(params), signal });
export const getObservation = (id, { signal } = {}) => api.get(`/observations/${id}`, { signal }).then((d) => d.observation);
// Short-lived (5 min) URL for a private photograph. Use it straight away; never store it.
export const getPhotoUrl = (observationId, imageId, { signal } = {}) => api.get(`/observations/${observationId}/images/${imageId}/url`, { signal });

export const listAdminObservations = (params = {}, { signal } = {}) => api.get('/admin/observations', { params: clean(params), signal });
export const reviewObservation = (id, body) => api.patch(`/admin/observations/${id}/review`, body).then((d) => d.observation);
