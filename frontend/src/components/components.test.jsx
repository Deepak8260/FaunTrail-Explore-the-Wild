import { render, screen, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import Navbar from './Navbar';
import SearchBar from './SearchBar';
import Pagination, { pageItems } from './Pagination';
import AnimalCard from './AnimalCard';
import CategoryFilter from './CategoryFilter';
import { animal, categories } from '../test/fixtures';
import AuthProvider from '../context/AuthProvider';

test('Navbar menu toggle updates aria-expanded', async () => {
  render(<MemoryRouter><AuthProvider><Navbar /></AuthProvider></MemoryRouter>);
  const toggle = screen.getByRole('button', { name: /open menu/i });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await userEvent.click(toggle);
  expect(screen.getByRole('button', { name: /close menu/i })).toHaveAttribute('aria-expanded', 'true');
});

test('SearchBar debounces typing and commits once, trimmed', () => {
  vi.useFakeTimers();
  try {
    const onCommit = vi.fn();
    render(<SearchBar value="" onCommit={onCommit} debounceMs={300} />);
    const input = screen.getByRole('searchbox');
    fireEvent.change(input, { target: { value: 'ti' } });
    fireEvent.change(input, { target: { value: '  tiger ' } });
    act(() => { vi.advanceTimersByTime(299); });
    expect(onCommit).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(2); });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith('tiger');
  } finally {
    vi.useRealTimers();
  }
});

test('SearchBar commits immediately on submit and clears', async () => {
  const onCommit = vi.fn();
  render(<SearchBar value="owl" onCommit={onCommit} />);
  await userEvent.click(screen.getByRole('button', { name: /clear search/i }));
  expect(onCommit).toHaveBeenCalledWith('');
});

test('pageItems shows first, last and a window with gaps', () => {
  expect(pageItems(1, 3)).toEqual([1, 2, 3]);
  expect(pageItems(5, 10)).toEqual([1, 'gap-4', 4, 5, 6, 'gap-10', 10]);
});

test('Pagination hides for one page, disables Previous on first, and navigates', async () => {
  const { container, rerender } = render(<Pagination page={1} totalPages={1} onChange={() => {}} />);
  expect(container).toBeEmptyDOMElement();
  const onChange = vi.fn();
  rerender(<Pagination page={1} totalPages={3} onChange={onChange} />);
  expect(screen.getByRole('button', { name: /previous/i })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
  await userEvent.click(screen.getByRole('button', { name: /next/i }));
  expect(onChange).toHaveBeenCalledWith(2);
});

test('AnimalCard links to the detail page and shows status as text', () => {
  render(<MemoryRouter><AnimalCard animal={animal()} /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'Bengal Tiger' })).toHaveAttribute('href', '/animals/bengal-tiger');
  expect(screen.getByText('Endangered')).toBeInTheDocument();
  expect(screen.getByText('Mammals')).toBeInTheDocument();
});

test('CategoryFilter marks the active category and reports changes', async () => {
  const onChange = vi.fn();
  render(<CategoryFilter categories={categories} value="2" onChange={onChange} />);
  expect(screen.getByRole('button', { name: /^Birds/ })).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(screen.getByRole('button', { name: /^All/ }));
  expect(onChange).toHaveBeenCalledWith('');
});
