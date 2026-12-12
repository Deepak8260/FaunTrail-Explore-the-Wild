import { Link } from 'react-router-dom';
import ObservationStatus from './ObservationStatus';
import { formatDate } from '../utils/format';

// `to` lets the admin list link to the review page instead of the public detail page. showStatus is for owner/admin lists.
export default function ObservationCard({ observation, to, showStatus = false }) {
  const { id, title, location, observationDate, description, status, submittedBy, imageCount, rejectionReason } = observation;
  return (
    <article className="obs-card">
      <div className="obs-card__top">
        <h3 className="obs-card__title"><Link to={to || `/observations/${id}`}>{title}</Link></h3>
        {showStatus && <ObservationStatus status={status} />}
      </div>
      <p className="obs-card__meta">
        <span>{location}</span> · <time dateTime={observationDate}>{formatDate(observationDate)}</time>
        {submittedBy?.name && <> · by {submittedBy.name}</>}
        {typeof imageCount === 'number' && <> · {imageCount} {imageCount === 1 ? 'photo' : 'photos'}</>}
      </p>
      <p className="obs-card__text">{description.length > 180 ? `${description.slice(0, 180).trimEnd()}…` : description}</p>
      {status === 'rejected' && rejectionReason && (
        <p className="obs-card__reason"><strong>Reason for rejection:</strong> {rejectionReason}</p>
      )}
    </article>
  );
}
