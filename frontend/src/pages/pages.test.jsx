import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import ExplorePage from './ExplorePage';
import HomePage from './HomePage';
import AnimalDetailPage from './AnimalDetailPage';
import * as svc from '../services/wildlifeService';
import { animal, categories, detail, listResponse } from '../test/fixtures';
import AuthProvider from '../context/AuthProvider';

vi.mock('../services/wildlifeService');
vi.mock('../services/observationService', () => ({ listObservations: vi.fn(() => Promise.resolve({ observations: [], pagination: { total: 3 } })) }));

const Where = () => { const l = useLocation(); return <div data-testid="loc">{l.pathname}{l.search}</div>; };

beforeEach(() => {
  vi.resetAllMocks();
  svc.getCategories.mockResolvedValue(categories);
  svc.getAnimals.mockResolvedValue(listResponse([animal(), animal({ id: 2, slug: 'snow-leopard', commonName: 'Snow Leopard', conservationStatus: 'Vulnerable' })]));
});

const explore = (url) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes><Route path="/explore" element={<ExplorePage />} /></Routes>
    <Where />
  </MemoryRouter>
);

test('Explore loads records from the API with URL params', async () => {
  explore('/explore?q=tiger&categoryId=1&page=2');
  expect(await screen.findByRole('link', { name: 'Bengal Tiger' })).toBeInTheDocument();
  expect(svc.getAnimals).toHaveBeenCalledWith(
    expect.objectContaining({ q: 'tiger', categoryId: '1', page: 2, limit: 12 }),
    expect.anything()
  );
});

test('Explore ignores invalid URL params instead of sending them', async () => {
  explore('/explore?categoryId=abc&page=-3&sort=evil');
  await screen.findByRole('link', { name: 'Bengal Tiger' });
  expect(svc.getAnimals).toHaveBeenCalledWith(
    expect.objectContaining({ q: '', categoryId: '', page: 1, sort: 'name' }),
    expect.anything()
  );
});

test('choosing a category updates the URL and calls the API with it', async () => {
  explore('/explore');
  await screen.findByRole('link', { name: 'Bengal Tiger' });
  await userEvent.click(screen.getByRole('button', { name: /^Birds/ }));
  await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent('/explore?categoryId=2'));
  await waitFor(() => expect(svc.getAnimals).toHaveBeenLastCalledWith(expect.objectContaining({ categoryId: '2', page: 1 }), expect.anything()));
});

test('Explore shows an empty state and clear-filters when nothing matches', async () => {
  svc.getAnimals.mockResolvedValue(listResponse([], { total: 0, totalPages: 0 }));
  explore('/explore?q=zzz');
  expect(await screen.findByText('No matching animals')).toBeInTheDocument();
  await userEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
  await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent(/^\/explore$/));
});

test('Explore shows the error message and retries', async () => {
  svc.getAnimals.mockRejectedValueOnce({ message: 'Cannot reach the server', code: 'NETWORK_ERROR' });
  explore('/explore');
  expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('link', { name: 'Bengal Tiger' })).toBeInTheDocument();
});

test('Home shows categories and animals from the API', async () => {
  render(<MemoryRouter><HomePage /></MemoryRouter>);
  expect((await screen.findAllByText('Bengal Tiger')).length).toBeGreaterThan(0);
  expect(screen.getAllByText('Mammals').length).toBeGreaterThan(0);
});

test('Home hero shows real data: featured species card, category chips, totals, and lets you switch species', async () => {
  svc.getAnimals.mockResolvedValue(listResponse([animal(), animal({ id: 2, slug: 'snow-leopard', commonName: 'Snow Leopard', scientificName: 'Panthera uncia', conservationStatus: 'Vulnerable' })], { total: 2 }));
  render(<MemoryRouter><HomePage /></MemoryRouter>);
  const card = await screen.findByRole('link', { name: 'Open the Bengal Tiger profile' });
  expect(card).toHaveAttribute('href', '/animals/bengal-tiger');
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Discover the Wild. Explore the Extraordinary.');
  expect(within(screen.getByRole('list', { name: 'Browse by category' })).getByRole('link', { name: /Birds/ })).toHaveAttribute('href', '/explore?categoryId=2');
  expect(await screen.findByText('3 sightings')).toBeInTheDocument();
  expect(screen.getAllByText('2 species').length).toBeGreaterThan(0);
  await userEvent.click(screen.getByRole('button', { name: 'Snow Leopard' }));
  expect(screen.getByRole('link', { name: 'Open the Snow Leopard profile' })).toHaveAttribute('href', '/animals/snow-leopard');
});

test('Home hero search sends the visitor to Explore with the query', async () => {
  render(<MemoryRouter initialEntries={['/']}><Routes><Route path="/" element={<HomePage />} /><Route path="/explore" element={<p>Explore page</p>} /></Routes></MemoryRouter>);
  await screen.findByRole('link', { name: /Open the/ });
  await userEvent.type(screen.getByRole('searchbox'), 'tiger{Enter}');
  expect(await screen.findByText('Explore page')).toBeInTheDocument();
});

const detailAt = (slug) => render(
  <MemoryRouter initialEntries={[`/animals/${slug}`]}>
    <AuthProvider><Routes><Route path="/animals/:slug" element={<AnimalDetailPage />} /></Routes></AuthProvider>
  </MemoryRouter>
);

test('Animal detail renders the record', async () => {
  svc.getAnimalBySlug.mockResolvedValue(detail());
  detailAt('bengal-tiger');
  expect(await screen.findByRole('heading', { level: 1, name: 'Bengal Tiger' })).toBeInTheDocument();
  expect(screen.getByText('Forests')).toBeInTheDocument();
  expect(screen.getByText('Stripes are unique.')).toBeInTheDocument();
});

test('Animal detail shows not-found for an unknown slug', async () => {
  svc.getAnimalBySlug.mockRejectedValue({ status: 404, code: 'ANIMAL_NOT_FOUND', message: 'x' });
  detailAt('nope');
  expect(await screen.findByText(/could not find that animal/i)).toBeInTheDocument();
});

test('Animal detail shows a retryable error for server failures', async () => {
  svc.getAnimalBySlug.mockRejectedValue({ status: 500, code: 'INTERNAL_ERROR', message: 'Server broke' });
  detailAt('bengal-tiger');
  expect(await screen.findByRole('alert')).toHaveTextContent('Server broke');
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
});
