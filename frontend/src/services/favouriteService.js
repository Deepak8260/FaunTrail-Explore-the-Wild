import { api } from './api';

export const getFavourites = ({ signal } = {}) => api.get('/favourites', { signal }).then((d) => d.favourites);
export const addFavourite = (animalId) => api.post(`/favourites/${animalId}`);
export const removeFavourite = (animalId) => api.delete(`/favourites/${animalId}`);
