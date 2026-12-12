import ObservationStatus from './ObservationStatus';
import PrivatePhoto from './PrivatePhoto';
import { formatDate, formatDateTime } from '../utils/format';

// Details + photos for one observation. Photos exist only in the owner/admin view of the API (their entries carry `contentType`);
// the public view lists image ids only, and requesting those photos would be refused, so they are not requested.
export default function ObservationView({ observation }) {
  const { id, title, description, location, observationDate, status, createdAt, submittedBy, rejectionReason, reviewedAt, images = [] } = observation;
  const photos = images.filter((img) => img.contentType);
  return (
    <article className="obs">
      <header className="obs__head">
        <ObservationStatus status={status} />
        <h1>{title}</h1>
        <p className="obs__meta">
          {location} · <time dateTime={observationDate}>{formatDate(observationDate)}</time> · reported by {submittedBy?.name}
        </p>
      </header>

      {status === 'pending' && <p className="obs__note">This sighting is waiting for an administrator to review it. Only you and the administrators can see it until then.</p>}
      {status === 'rejected' && (
        <div className="alert alert--error" role="note">
          <strong>This sighting was not approved.</strong>
          {rejectionReason && <p>Reason: {rejectionReason}</p>}
          {reviewedAt && <p className="obs__small">Reviewed {formatDateTime(reviewedAt)}</p>}
        </div>
      )}

      <section aria-labelledby="obs-desc"><h2 id="obs-desc" className="visually-hidden">Description</h2><p className="obs__desc">{description}</p></section>

      {photos.length > 0 && (
        <section aria-labelledby="obs-photos">
          <h2 id="obs-photos">Photographs</h2>
          <div className="obs__photos">
            {photos.map((img, i) => <PrivatePhoto key={img.id} observationId={id} image={img} alt={`${title}, photo ${i + 1} of ${photos.length}`} />)}
          </div>
        </section>
      )}
      {photos.length === 0 && images.length > 0 && (
        <p className="obs__small">Photographs from sightings are private and visible only to the person who submitted them and to administrators.</p>
      )}
      <p className="obs__small">Submitted {formatDateTime(createdAt)}</p>
    </article>
  );
}
