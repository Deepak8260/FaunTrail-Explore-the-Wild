import { Link, useSearchParams } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { listObservations } from '../services/observationService';
import { plural } from '../utils/format';
import ObservationCard from '../components/ObservationCard';
import Pagination from '../components/Pagination';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import EmptyState from '../components/EmptyState';

const PAGE_SIZE = 10;

export default function ObservationsPage() {
  useDocumentTitle('Sightings');
  const { status } = useAuth();
  const [params, setParams] = useSearchParams();
  const signedIn = status === 'authenticated';
  const restoring = status === 'loading';
  const wantsMine = params.get('view') === 'mine';
  const mine = wantsMine && signedIn;
  const page = /^\d{1,6}$/.test(params.get('page') ?? '') ? Math.max(1, Number(params.get('page'))) : 1;

  const list = useApi(
    (signal) => (restoring ? new Promise(() => {}) : listObservations({ mine: mine ? 'true' : undefined, page, limit: PAGE_SIZE }, { signal })),
    [mine, page, restoring]
  );
  const pick = (view) => setParams(view === 'mine' ? { view: 'mine' } : {});
  const goToPage = (p) => setParams({ ...(mine ? { view: 'mine' } : {}), ...(p > 1 ? { page: String(p) } : {}) });
  const result = list.data;

  return (
    <div className="container page">
      <header className="page__head page__head--row">
        <div>
          <h1>Sightings</h1>
          <p className="page__lead">Wildlife sightings reported by the FaunTrail community.</p>
        </div>
        {signedIn && <Link to="/observations/submit" className="btn btn--primary">Report a sighting</Link>}
      </header>

      <div className="tabs" role="group" aria-label="Which sightings to show">
        <button type="button" className={`tabs__btn${!mine ? ' is-active' : ''}`} aria-pressed={!mine} onClick={() => pick('approved')}>Approved sightings</button>
        {signedIn && <button type="button" className={`tabs__btn${mine ? ' is-active' : ''}`} aria-pressed={mine} onClick={() => pick('mine')}>My submissions</button>}
      </div>
      {!signedIn && status === 'anonymous' && (
        <p className="toolbar__note"><Link to="/login" state={{ from: { pathname: '/observations', search: '?view=mine' } }}>Log in</Link> to see your own submissions, including ones waiting for review.</p>
      )}

      <div className="results" aria-busy={list.loading}>
        <p className="results__summary" role="status" aria-live="polite">
          {list.loading ? 'Loading…' : result && (result.pagination.total > 0 ? `${plural(result.pagination.total, 'sighting')}` : '')}
        </p>
        {list.loading && <LoadingSpinner label="Loading sightings…" />}
        {list.error && <ErrorMessage title="We could not load the sightings" message={list.error.message} onRetry={list.reload} />}
        {result && result.observations.length > 0 && (
          <>
            <div className="obs-list">
              {result.observations.map((o) => <ObservationCard key={o.id} observation={o} showStatus={mine} />)}
            </div>
            <Pagination page={page} totalPages={result.pagination.totalPages} onChange={goToPage} />
          </>
        )}
        {result && result.observations.length === 0 && (
          mine ? (
            <EmptyState title="You have not reported anything yet" action={<Link to="/observations/submit" className="btn btn--primary">Report a sighting</Link>}>
              Saw an interesting animal? Tell us about it.
            </EmptyState>
          ) : (
            <EmptyState title="No approved sightings yet">Sightings appear here once an administrator has approved them.</EmptyState>
          )
        )}
      </div>
    </div>
  );
}
