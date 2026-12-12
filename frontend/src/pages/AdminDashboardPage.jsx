import { Link } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { listAdminObservations } from '../services/observationService';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';

const STATUSES = [
  { key: 'pending', label: 'Waiting for review', hint: 'Needs a decision' },
  { key: 'approved', label: 'Approved', hint: 'Publicly listed' },
  { key: 'rejected', label: 'Rejected', hint: 'Private to the submitter' },
];

export default function AdminDashboardPage() {
  useDocumentTitle('Admin dashboard');
  const { data, error, loading, reload } = useApi(async (signal) => {
    const totals = await Promise.all(STATUSES.map((s) => listAdminObservations({ status: s.key, limit: 1 }, { signal })));
    return Object.fromEntries(STATUSES.map((s, i) => [s.key, totals[i].pagination.total]));
  }, []);

  return (
    <div className="container page">
      <header className="page__head">
        <h1>Admin dashboard</h1>
        <p className="page__lead">Review sightings reported by the community.</p>
      </header>
      {loading && <LoadingSpinner label="Loading the review queue…" />}
      {error && <ErrorMessage title="We could not load the dashboard" message={error.message} onRetry={reload} />}
      {data && (
        <>
          <ul className="stats">
            {STATUSES.map((s) => (
              <li key={s.key} className={`stat${s.key === 'pending' && data.pending > 0 ? ' stat--attention' : ''}`}>
                <Link to={`/admin/observations?status=${s.key}`} className="stat__link">
                  <span className="stat__value">{data[s.key]}</span>
                  <span className="stat__label">{s.label}</span>
                  <span className="stat__hint">{s.hint}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p>
            <Link to="/admin/observations?status=pending" className="btn btn--primary">
              {data.pending > 0 ? `Review ${data.pending} pending ${data.pending === 1 ? 'sighting' : 'sightings'}` : 'Open the review queue'}
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
