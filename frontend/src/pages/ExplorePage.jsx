import { useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getAnimals, getCategories } from '../services/wildlifeService';
import { plural } from '../utils/format';
import AnimalCard from '../components/AnimalCard';
import SearchBar from '../components/SearchBar';
import CategoryFilter from '../components/CategoryFilter';
import Pagination from '../components/Pagination';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import EmptyState from '../components/EmptyState';

const PAGE_SIZE = 12;
const SORTS = [
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'name_desc', label: 'Name (Z–A)' },
  { value: 'newest', label: 'Newest first' },
];

// The URL is the single source of truth (shareable, works with Back/Forward). Bad values are ignored, not sent to the API.
function readParams(params) {
  const page = /^\d{1,6}$/.test(params.get('page') ?? '') ? Math.max(1, Number(params.get('page'))) : 1;
  const categoryId = /^\d{1,15}$/.test(params.get('categoryId') ?? '') ? params.get('categoryId') : '';
  const sort = SORTS.some((s) => s.value === params.get('sort')) ? params.get('sort') : 'name';
  const q = (params.get('q') ?? '').trim().slice(0, 100);
  return { q, categoryId, sort, page };
}

export default function ExplorePage() {
  useDocumentTitle('Explore wildlife');
  const [searchParams, setSearchParams] = useSearchParams();
  const { q, categoryId, sort, page } = readParams(searchParams);
  const resultsTop = useRef(null);

  const categories = useApi((signal) => getCategories({ signal }), []);
  const list = useApi((signal) => getAnimals({ q, categoryId, sort, page, limit: PAGE_SIZE }, { signal }), [q, categoryId, sort, page]);

  // Changing any filter returns to page 1. Defaults are omitted to keep URLs clean.
  const update = (changes, { resetPage = true } = {}) => {
    const next = { q, categoryId, sort, page, ...changes };
    if (resetPage && !('page' in changes)) next.page = 1;
    const out = {};
    if (next.q) out.q = next.q;
    if (next.categoryId) out.categoryId = next.categoryId;
    if (next.sort !== 'name') out.sort = next.sort;
    if (next.page > 1) out.page = String(next.page);
    setSearchParams(out);
  };
  const goToPage = (p) => {
    update({ page: p });
    resultsTop.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const activeCategory = categories.data?.find((c) => String(c.id) === categoryId);
  const filtered = Boolean(q || categoryId);
  const result = list.data;
  const total = result?.pagination.total ?? 0;
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = result ? Math.min(page * PAGE_SIZE, total) : 0;

  return (
    <div className="container page">
      <header className="page__head">
        <h1>Explore wildlife</h1>
        <p className="page__lead">Search by common or scientific name, or narrow things down by category.</p>
      </header>

      <div className="toolbar">
        <SearchBar value={q} onCommit={(value) => update({ q: value })} />
        {categories.data && (
          <CategoryFilter categories={categories.data} value={categoryId} onChange={(id) => update({ categoryId: id })} />
        )}
        {categories.error && <p className="toolbar__note" role="status">Categories could not be loaded. Search still works.</p>}
        <div className="toolbar__row">
          <label className="select">
            <span>Sort by</span>
            <select value={sort} onChange={(e) => update({ sort: e.target.value })}>
              {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          {filtered && (
            <button type="button" className="btn btn--ghost" onClick={() => setSearchParams({})}>Clear filters</button>
          )}
        </div>
      </div>

      <div ref={resultsTop} className="results" aria-busy={list.loading}>
        <p className="results__summary" role="status" aria-live="polite">
          {list.loading && 'Loading…'}
          {result && total > 0 && `Showing ${from}–${to} of ${plural(total, 'animal')}${activeCategory ? ` in ${activeCategory.name}` : ''}${q ? ` matching “${q}”` : ''}`}
          {result && total === 0 && 'No animals found'}
        </p>

        {list.loading && <LoadingSpinner label="Loading animals…" />}
        {list.error && <ErrorMessage title="We could not load the animals" message={list.error.message} onRetry={list.reload} />}

        {result && result.animals.length > 0 && (
          <>
            <div className="grid grid--cards">
              {result.animals.map((a) => <AnimalCard key={a.id} animal={a} />)}
            </div>
            <Pagination page={page} totalPages={result.pagination.totalPages} onChange={goToPage} />
          </>
        )}

        {result && result.animals.length === 0 && total > 0 && (
          <EmptyState
            title="That page does not exist"
            action={<button type="button" className="btn btn--primary" onClick={() => goToPage(1)}>Go to the first page</button>}
          >
            There are only {plural(result.pagination.totalPages, 'page')} of results.
          </EmptyState>
        )}

        {result && total === 0 && (
          <EmptyState
            title={filtered ? 'No matching animals' : 'No animals yet'}
            action={filtered && <button type="button" className="btn btn--primary" onClick={() => setSearchParams({})}>Clear filters</button>}
          >
            {filtered ? 'Try a different spelling, a shorter search or another category.' : 'Check back soon: new species are added regularly.'}
          </EmptyState>
        )}
      </div>
    </div>
  );
}
