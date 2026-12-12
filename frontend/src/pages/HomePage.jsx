import { Link, useNavigate } from 'react-router-dom';
import { config } from '../config';
import { useApi } from '../hooks/useApi';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getAnimals, getCategories } from '../services/wildlifeService';
import { isHighRisk } from '../utils/conservation';
import { plural } from '../utils/format';
import AnimalCard from '../components/AnimalCard';
import SafeImage from '../components/SafeImage';
import SearchBar from '../components/SearchBar';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';

const FEATURED_COUNT = 4;

// "Featured" = species at highest risk (Endangered / Critically Endangered), topped up with others if there are too few.
// Chosen from real API data; nothing is hardcoded.
export function pickFeatured(animals, count = FEATURED_COUNT) {
  const atRisk = animals.filter((a) => isHighRisk(a.conservationStatus));
  const rest = animals.filter((a) => !isHighRisk(a.conservationStatus));
  return [...atRisk, ...rest].slice(0, count);
}

// One representative picture per category, taken from the animals already loaded.
function categoryArt(animals) {
  const art = new Map();
  for (const a of animals) if (a.primaryImage && !art.has(a.category.id)) art.set(a.category.id, a.primaryImage.url);
  return art;
}

export default function HomePage() {
  useDocumentTitle('');
  const navigate = useNavigate();
  const { data, error, loading, reload } = useApi(async (signal) => {
    const [categories, all, recent] = await Promise.all([
      getCategories({ signal }),
      getAnimals({ limit: 50, sort: 'name' }, { signal }),
      getAnimals({ limit: 4, sort: 'newest' }, { signal }),
    ]);
    return { categories, all: all.animals, total: all.pagination.total, recent: recent.animals };
  }, []);

  const featured = data ? pickFeatured(data.all) : [];
  const heroAnimal = featured[0];
  const art = data ? categoryArt(data.all) : new Map();
  const popular = data ? [...data.categories].sort((a, b) => b.animalCount - a.animalCount || a.name.localeCompare(b.name)) : [];

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="container hero__inner">
          <div className="hero__copy">
            <p className="eyebrow">Wildlife discovery platform</p>
            <h1 id="hero-title">{config.tagline}</h1>
            <p className="hero__lead">
              Meet the animals of the world: where they live, what they eat, how long they live and how they are
              faring in the wild. Browse species, look through the photographs and find out what makes each one remarkable.
            </p>
            <div className="hero__search">
              <SearchBar
                label="Search wildlife"
                placeholder="Try “tiger”, “Panthera” or “frog”"
                debounceMs={60_000}
                onCommit={(q) => navigate(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore')}
              />
            </div>
            <p className="hero__actions">
              <Link to="/explore" className="btn btn--light">Explore wildlife</Link>
              {data && <span className="hero__count">{plural(data.total, 'species', 'species')} · {plural(data.categories.length, 'category', 'categories')}</span>}
            </p>
          </div>
          <div className="hero__art" aria-hidden={heroAnimal ? undefined : 'true'}>
            {heroAnimal ? (
              <Link to={`/animals/${heroAnimal.slug}`} className="hero__feature" aria-label={`Featured: ${heroAnimal.commonName}`}>
                <div className="media media--hero"><SafeImage src={heroAnimal.primaryImage?.url} alt={heroAnimal.commonName} eager /></div>
                <span className="hero__feature-label">Featured · {heroAnimal.commonName}</span>
              </Link>
            ) : (
              <div className="media media--hero media--skeleton" />
            )}
          </div>
        </div>
      </section>

      <div className="container">
        {loading && <LoadingSpinner label="Loading wildlife…" />}
        {error && <ErrorMessage title="We could not load the wildlife" message={error.message} onRetry={reload} />}

        {data && (
          <>
            <section className="section" aria-labelledby="featured-title">
              <div className="section__head">
                <div>
                  <h2 id="featured-title">Featured species</h2>
                  <p className="section__sub">Animals facing the greatest risk in the wild.</p>
                </div>
                <Link to="/explore" className="section__more">View all animals <span aria-hidden="true">→</span></Link>
              </div>
              <div className="grid grid--cards">
                {featured.map((a) => <AnimalCard key={a.id} animal={a} />)}
              </div>
            </section>

            <section className="section" aria-labelledby="categories-title">
              <div className="section__head">
                <div>
                  <h2 id="categories-title">Popular categories</h2>
                  <p className="section__sub">Start with the kind of animal that interests you.</p>
                </div>
              </div>
              <ul className="grid grid--categories">
                {popular.map((c) => (
                  <li key={c.id}>
                    <Link to={`/explore?categoryId=${c.id}`} className="category-card">
                      <div className="media media--category"><SafeImage src={art.get(c.id)} alt="" /></div>
                      <span className="category-card__body">
                        <span className="category-card__name">{c.name}</span>
                        <span className="category-card__count">{plural(c.animalCount, 'species', 'species')}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            <section className="section" aria-labelledby="recent-title">
              <div className="section__head">
                <div>
                  <h2 id="recent-title">Recently added</h2>
                  <p className="section__sub">The newest species in the collection.</p>
                </div>
              </div>
              <div className="grid grid--cards">
                {data.recent.map((a) => <AnimalCard key={a.id} animal={a} />)}
              </div>
            </section>
          </>
        )}
      </div>

      <section className="cta" aria-labelledby="cta-title">
        <div className="container cta__inner">
          <h2 id="cta-title">Ready to explore?</h2>
          <p>Search by name, filter by category and read the full profile of every species.</p>
          <Link to="/explore" className="btn btn--light">Explore wildlife</Link>
        </div>
      </section>
    </>
  );
}
