import { Link, useParams } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getAnimalBySlug, getAnimals } from '../services/wildlifeService';
import { conservationInfo } from '../utils/conservation';
import ImageGallery from '../components/ImageGallery';
import ConservationBadge from '../components/ConservationBadge';
import AnimalCard from '../components/AnimalCard';
import FavouriteButton from '../components/FavouriteButton';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import NotFoundState from '../components/NotFoundState';

// 404 (unknown slug) and 400 (malformed slug) both mean "there is no such animal".
const isMissing = (error) => error?.status === 404 || error?.code === 'ANIMAL_NOT_FOUND' || (error?.status === 400 && error?.code === 'VALIDATION_ERROR');

function RelatedAnimals({ animal }) {
  const { data } = useApi(
    (signal) => getAnimals({ categoryId: animal.category.id, limit: 5 }, { signal }),
    [animal.category.id]
  );
  const others = data?.animals.filter((a) => a.id !== animal.id).slice(0, 4) ?? [];
  if (!others.length) return null;
  return (
    <section className="section" aria-labelledby="related-title">
      <div className="section__head">
        <h2 id="related-title">More {animal.category.name.toLowerCase()}</h2>
        <Link to={`/explore?categoryId=${animal.category.id}`} className="section__more">See all <span aria-hidden="true">→</span></Link>
      </div>
      <div className="grid grid--cards">{others.map((a) => <AnimalCard key={a.id} animal={a} />)}</div>
    </section>
  );
}

export default function AnimalDetailPage() {
  const { slug } = useParams();
  const { data: animal, error, loading, reload } = useApi((signal) => getAnimalBySlug(slug, { signal }), [slug]);
  useDocumentTitle(animal ? animal.commonName : error && isMissing(error) ? 'Animal not found' : '');

  if (loading) return <div className="container page"><LoadingSpinner label="Loading animal…" /></div>;
  if (error && isMissing(error)) return <NotFoundState title="We could not find that animal" />;
  if (error) {
    return (
      <div className="container page">
        <ErrorMessage title="We could not load this animal" message={error.message} onRetry={reload} />
      </div>
    );
  }

  const { hint } = conservationInfo(animal.conservationStatus);
  const facts = [
    ['Habitat', animal.habitat],
    ['Geographic distribution', animal.geographicDistribution],
    ['Diet', animal.diet],
    ['Average lifespan', animal.averageLifespan],
  ].filter(([, value]) => value);

  return (
    <div className="container page">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <ol>
          <li><Link to="/">Home</Link></li>
          <li><Link to="/explore">Explore</Link></li>
          <li><Link to={`/explore?categoryId=${animal.category.id}`}>{animal.category.name}</Link></li>
          <li aria-current="page">{animal.commonName}</li>
        </ol>
      </nav>

      <article className="animal">
        <header className="animal__head">
          <div className="animal__titles">
            <Link to={`/explore?categoryId=${animal.category.id}`} className="chip chip--link">{animal.category.name}</Link>
            <h1>{animal.commonName}</h1>
            <p className="animal__scientific"><em>{animal.scientificName}</em></p>
          </div>
          <div className="animal__actions"><FavouriteButton animal={animal} /></div>
        </header>

        <div className="animal__layout">
          <ImageGallery images={animal.images} name={animal.commonName} />

          <aside className="facts" aria-labelledby="facts-title">
            <h2 id="facts-title">At a glance</h2>
            <dl className="facts__list">
              <div className="facts__row">
                <dt>Conservation status</dt>
                <dd>
                  <ConservationBadge status={animal.conservationStatus} />
                  {hint && <span className="facts__hint">{hint}</span>}
                </dd>
              </div>
              {facts.map(([label, value]) => (
                <div className="facts__row" key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </aside>
        </div>

        <section className="prose" aria-labelledby="about-title">
          <h2 id="about-title">About the {animal.commonName.toLowerCase()}</h2>
          <p>{animal.description}</p>
        </section>

        {animal.interestingFacts?.length > 0 && (
          <section className="prose" aria-labelledby="facts-list-title">
            <h2 id="facts-list-title">Interesting facts</h2>
            <ul className="fact-list">
              {animal.interestingFacts.map((f) => <li key={f}>{f}</li>)}
            </ul>
          </section>
        )}
      </article>

      <RelatedAnimals animal={animal} />
    </div>
  );
}
