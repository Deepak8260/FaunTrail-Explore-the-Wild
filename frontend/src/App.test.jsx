import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

test('renders the app shell and home placeholder', () => {
  render(<MemoryRouter><App /></MemoryRouter>);
  expect(screen.getAllByText('FaunTrail').length).toBeGreaterThan(0);
  expect(screen.getByRole('heading', { name: /Discover the Wild/ })).toBeTruthy();
});

test('unknown route shows not found page', () => {
  render(<MemoryRouter initialEntries={['/nowhere']}><App /></MemoryRouter>);
  expect(screen.getByText('Page not found')).toBeTruthy();
});
