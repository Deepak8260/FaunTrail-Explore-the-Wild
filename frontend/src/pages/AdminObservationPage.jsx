import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getObservation, reviewObservation } from '../services/observationService';
import ObservationView from '../components/ObservationView';
import ConfirmButton from '../components/ConfirmButton';
import FormField from '../components/FormField';
import Alert from '../components/Alert';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import NotFoundState from '../components/NotFoundState';

function ReviewPanel({ observation, onReviewed, onConflict }) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [error, setError] = useState('');

  // Every decision is saved by the server; the screen only updates from the server's answer.
  const decide = async (body) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      onReviewed(await reviewObservation(observation.id, body));
    } catch (e) {
      if (e.code === 'ALREADY_REVIEWED') onConflict();
      else setError(e.message);
      setBusy(false);
    }
  };

  const submitRejection = (e) => {
    e.preventDefault();
    const text = reason.trim();
    if (text.length < 3) { setReasonError('Give a reason of at least 3 characters so the submitter understands'); return; }
    if (text.length > 500) { setReasonError('The reason must be at most 500 characters'); return; }
    setReasonError('');
    decide({ decision: 'rejected', rejectionReason: text });
  };

  return (
    <section className="review" aria-labelledby="review-title">
      <h2 id="review-title">Your decision</h2>
      {error && <Alert variant="error">{error}</Alert>}
      {!rejecting ? (
        <div className="review__actions">
          <ConfirmButton
            label="Approve"
            question="Approve and publish this sighting?"
            confirmLabel="Yes, approve"
            busy={busy}
            className="btn btn--primary"
            onConfirm={() => decide({ decision: 'approved' })}
          />
          <button type="button" className="btn btn--danger" onClick={() => setRejecting(true)} disabled={busy}>Reject…</button>
        </div>
      ) : (
        <form onSubmit={submitRejection} noValidate className="form">
          <FormField label="Reason for rejection" as="textarea" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} error={reasonError} maxLength={500} disabled={busy} hint="The submitter will see this reason." autoFocus />
          <div className="review__actions">
            <button type="submit" className="btn btn--danger" disabled={busy}>{busy ? 'Rejecting…' : 'Confirm rejection'}</button>
            <button type="button" className="btn btn--light" onClick={() => setRejecting(false)} disabled={busy}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  );
}

export default function AdminObservationPage() {
  const { id } = useParams();
  const { data, error, loading, reload } = useApi((signal) => getObservation(id, { signal }), [id]);
  const [reviewed, setReviewed] = useState(null);
  const [conflict, setConflict] = useState(false);
  useDocumentTitle(data ? `Review: ${data.title}` : 'Review sighting');

  if (loading) return <div className="container page"><LoadingSpinner label="Loading sighting…" /></div>;
  if (error && (error.status === 404 || (error.status === 400 && error.code === 'VALIDATION_ERROR'))) {
    return <NotFoundState title="We could not find that sighting" />;
  }
  if (error) return <div className="container page"><ErrorMessage title="We could not load this sighting" message={error.message} onRetry={reload} /></div>;

  const observation = reviewed ?? data;
  return (
    <div className="container page page--narrow">
      <p className="breadcrumb"><Link to="/admin/observations">← Back to the review queue</Link></p>
      {reviewed && (
        <Alert variant="success">
          {reviewed.status === 'approved' ? 'Approved. This sighting is now publicly listed.' : 'Rejected. The submitter can see your reason.'}{' '}
          <Link to="/admin/observations?status=pending">Next pending sighting</Link>
        </Alert>
      )}
      {conflict && <Alert variant="error">Someone else already reviewed this sighting. The latest details are shown below.</Alert>}
      <ObservationView observation={observation} />
      {observation.status === 'pending' && !reviewed && !conflict && (
        <ReviewPanel observation={observation} onReviewed={setReviewed} onConflict={() => { setConflict(true); reload(); }} />
      )}
    </div>
  );
}
