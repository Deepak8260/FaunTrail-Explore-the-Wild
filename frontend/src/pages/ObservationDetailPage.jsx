import { Link, useParams } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getObservation } from '../services/observationService';
import ObservationView from '../components/ObservationView';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import NotFoundState from '../components/NotFoundState';

export default function ObservationDetailPage() {
  const { id } = useParams();
  const restoring = useAuth().status === 'loading'; // wait for the session check so the first request already carries the token
  const { data, error, loading, reload } = useApi(
    (signal) => (restoring ? new Promise(() => {}) : getObservation(id, { signal })),
    [id, restoring]
  );
  useDocumentTitle(data ? data.title : 'Sighting');

  if (loading) return <div className="container page"><LoadingSpinner label="Loading sighting…" /></div>;
  // Hidden (not yours, not approved) and missing look the same on purpose.
  if (error && (error.status === 404 || (error.status === 400 && error.code === 'VALIDATION_ERROR'))) {
    return <NotFoundState title="We could not find that sighting">It may not exist, or it may not be public yet.</NotFoundState>;
  }
  if (error) return <div className="container page"><ErrorMessage title="We could not load this sighting" message={error.message} onRetry={reload} /></div>;
  return (
    <div className="container page page--narrow">
      <p className="breadcrumb"><Link to="/observations">← All sightings</Link></p>
      <ObservationView observation={data} />
    </div>
  );
}
