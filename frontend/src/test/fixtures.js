export const categories = [
  { id: 1, name: 'Mammals', description: 'Mammals', animalCount: 2 },
  { id: 2, name: 'Birds', description: 'Birds', animalCount: 1 },
];

export const animal = (over = {}) => ({
  id: 1,
  commonName: 'Bengal Tiger',
  scientificName: 'Panthera tigris tigris',
  slug: 'bengal-tiger',
  category: { id: 1, name: 'Mammals' },
  conservationStatus: 'Endangered',
  shortDescription: 'A big cat.',
  primaryImage: { id: 1, url: 'http://localhost:9000/b/tiger.svg', imageType: 'primary', isPrimary: true, attribution: null },
  ...over,
});

export const listResponse = (animals, over = {}) => ({
  animals,
  pagination: { page: 1, limit: 12, total: animals.length, totalPages: 1, ...over },
});

export const detail = (over = {}) => ({
  ...animal(),
  habitat: 'Forests',
  geographicDistribution: 'India',
  diet: 'Carnivore',
  averageLifespan: '10 years',
  description: 'Long description.',
  interestingFacts: ['Stripes are unique.'],
  images: [{ id: 1, url: 'http://localhost:9000/b/tiger.svg', imageType: 'primary', isPrimary: true, attribution: null }],
  ...over,
});
