import { Link, useSearchParams } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { listAdminObservations } from '../services/observationService';
import { plural } from '../utils/format';
import ObservationCard from '../components/ObservationCard';
import Pagination from '../components/Pagination';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import EmptyState from '../components/EmptyState';

const FILTERS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All' },
];
const PAGE_SIZE = 10;

export default function AdminObservationsPage() {
  useDocumentTitle('Review sightings');
  const [params, setParams] = useSearchParams();
  const status = FILTERS.some((f) => f.value === params.get('status')) ? params.get('status') : 'pending';
  const page = /^\d{1,6}$/.test(params.get('page') ?? '') ? Math.max(1, Number(params.get('page'))) : 1;
  const list = useApi((signal) => listAdminObservations({ status, page, limit: PAGE_SIZE }, { signal }), [status, page]);
  const result = list.data;
  const build = (s, p) => ({ status: s, ...(p > 1 ? { page: String(p) } : {}) });

  return (
    <div className="container page">
      <p className="breadcrumb"><Link to="/admin">← Admin dashboard</Link></p>
      <header className="page__head">
        <h1>Review sightings</h1>
        <p className="page__lead">Open a sighting to see its photographs and approve or reject it.</p>
      </header>
      <div className="tabs" role="group" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <button key={f.value} type="button" className={`tabs__btn${status === f.value ? ' is-active' : ''}`} aria-pressed={status === f.value} onClick={() => setParams(build(f.value, 1))}>{f.label}</button>
        ))}
      </div>
      <div className="results" aria-busy={list.loading}>
        <p className="results__summary" role="status" aria-live="polite">
          {list.loading ? 'Loading…' : result && result.pagination.total > 0 ? plural(result.pagination.total, 'sighting') : ''}
        </p>
        {list.loading && <LoadingSpinner label="Loading sightings…" />}
        {list.error && <ErrorMessage title="We could not load the sightings" message={list.error.message} onRetry={list.reload} />}
        {result && result.observations.length > 0 && (
          <>
            <div className="obs-list">
              {result.observations.map((o) => <ObservationCard key={o.id} observation={o} to={`/admin/observations/${o.id}`} showStatus />)}
            </div>
            <Pagination page={page} totalPages={result.pagination.totalPages} onChange={(p) => setParams(build(status, p))} />
          </>
        )}
        {result && result.observations.length === 0 && (
          <EmptyState title={status === 'pending' ? 'Nothing to review' : 'No sightings here'}>
            {status === 'pending' ? 'The queue is empty. New submissions will show up here.' : 'There are no sightings with this status.'}
          </EmptyState>
        )}
      </div>
    </div>
  );
}
