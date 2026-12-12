import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import App from './App';
import { categories, animal, listResponse } from './test/fixtures';

vi.mock('./services/wildlifeService', () => ({
  getCategories: vi.fn(() => Promise.resolve(categories)),
  getAnimals: vi.fn(() => Promise.resolve(listResponse([animal()]))),
  getAnimalBySlug: vi.fn(),
}));

vi.mock('./services/observationService', () => ({ listObservations: vi.fn(() => Promise.resolve({ observations: [], pagination: { total: 0 } })) }));

test('renders the app shell with navigation and the home page', async () => {
  render(<MemoryRouter><App /></MemoryRouter>);
  expect(screen.getAllByText('FaunTrail').length).toBeGreaterThan(0);
  expect(screen.getByRole('link', { name: 'Explore' })).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: /Popular categories/i })).toBeInTheDocument();
});

test('unknown route shows not found page', () => {
  render(<MemoryRouter initialEntries={['/nowhere']}><App /></MemoryRouter>);
  expect(screen.getByText('Page not found')).toBeInTheDocument();
});
