import { Link } from 'react-router-dom';
import SafeImage from './SafeImage';
import ConservationBadge from './ConservationBadge';

export default function AnimalCard({ animal }) {
  const { slug, commonName, scientificName, category, conservationStatus, shortDescription, primaryImage } = animal;
  return (
    <article className="card">
      <div className="card__media media">
        <SafeImage src={primaryImage?.url} alt={`${commonName}`} />
      </div>
      <div className="card__body">
        <div className="card__meta">
          <span className="chip">{category.name}</span>
          <ConservationBadge status={conservationStatus} />
        </div>
        <h3 className="card__title">
          {/* The link's ::after covers the whole card, so the entire card is clickable with one tab stop. */}
          <Link to={`/animals/${slug}`} className="card__link">{commonName}</Link>
        </h3>
        <p className="card__scientific"><em>{scientificName}</em></p>
        {shortDescription && <p className="card__text">{shortDescription}</p>}
        <span className="card__cta" aria-hidden="true">Explore Profile →</span>
      </div>
    </article>
  );
}
