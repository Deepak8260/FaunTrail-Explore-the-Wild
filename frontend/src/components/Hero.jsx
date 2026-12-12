import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { config } from '../config';
import { conservationInfo } from '../utils/conservation';
import { plural } from '../utils/format';
import SearchBar from './SearchBar';
import SafeImage from './SafeImage';

// Small decorative emoji per category (hidden from screen readers; the category name is always the real label).
const CATEGORY_ICON = { Mammals: '🐘', Birds: '🦅', Reptiles: '🦎', Amphibians: '🐸', Fish: '🐠' };

// "Discover the Wild. Explore the Extraordinary." -> ["Discover the Wild.", "Explore the", "Extraordinary."]
// First sentence white; the second sentence in gold, with its last word on its own line.
function splitTagline(text) {
  const i = text.indexOf('. ');
  if (i === -1) return [text];
  const second = text.slice(i + 2);
  const j = second.lastIndexOf(' ');
  return [text.slice(0, i + 1), ...(j === -1 ? [second] : [second.slice(0, j), second.slice(j + 1)])];
}

function FeaturedCard({ animals, loading }) {
  const [index, setIndex] = useState(0);
  const animal = animals[Math.min(index, animals.length - 1)];

  if (!animal) {
    return (
      <div className="glass glass--card hero-card hero-card--loading" aria-busy={loading}>
        <div className="hero-card__photo hero-card__photo--skeleton" />
      </div>
    );
  }
  const { tone } = conservationInfo(animal.conservationStatus);
  const image = animal.primaryImage;
  return (
    <div className="glass glass--card hero-card">
      <header className="hero-card__head">
        <div>
          <p className="hero-card__kicker">Featured species</p>
          <h2 className="hero-card__title">{animal.commonName}</h2>
          <p className="hero-card__sci"><em>{animal.scientificName}</em></p>
        </div>
        <span className={`glass glass--pill status status--${tone}`}>
          <span className="status__dot" aria-hidden="true" />
          <span className="visually-hidden">Conservation status: </span>{animal.conservationStatus}
        </span>
      </header>

      <Link to={`/animals/${animal.slug}`} className="hero-card__photo" aria-label={`Open the ${animal.commonName} profile`}>
        <SafeImage key={animal.id} src={image?.url} alt={`${animal.commonName}`} eager />
        <span className="glass glass--pill hero-card__tag">{animal.category.name}</span>
        {animal.shortDescription && <span className="glass hero-card__caption"><span className="hero-card__clamp">{animal.shortDescription}</span></span>}
      </Link>

      <footer className="hero-card__foot">
        <div className="hero-card__picker" role="group" aria-label="Choose a featured species">
          {animals.map((a, i) => (
            <button
              key={a.id}
              type="button"
              className={`thumb${i === index ? ' is-active' : ''}`}
              aria-pressed={i === index}
              aria-label={a.commonName}
              title={a.commonName}
              onClick={() => setIndex(i)}
            >
              {a.primaryImage?.url ? <img src={a.primaryImage.url} alt="" loading="lazy" decoding="async" /> : <span aria-hidden="true">{a.commonName[0]}</span>}
            </button>
          ))}
        </div>
        <Link to={`/animals/${animal.slug}`} className="glass glass--pill chip-btn chip-btn--link">View profile <span aria-hidden="true">→</span></Link>
      </footer>
      {image?.attribution && <p className="hero-card__credit">{image.attribution}</p>}
    </div>
  );
}

export default function Hero({ categories = [], featured = [], totals, loading }) {
  const navigate = useNavigate();
  const lines = splitTagline(config.tagline);
  const stats = totals
    ? [plural(totals.species, 'species', 'species'), plural(categories.length, 'category', 'categories'), totals.sightings > 0 && plural(totals.sightings, 'sighting')].filter(Boolean)
    : [];

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__bg" aria-hidden="true" />
      <div className="container hero__inner">
        <div className="hero__copy">
          <p className="glass glass--pill hero__eyebrow"><span className="pulse-dot" aria-hidden="true" /> Wildlife discovery platform</p>
          <h1 id="hero-title">
            {lines.map((line, i) => (
              <span key={line}>{i > 0 && ' '}<span className={`hero__line${i > 0 ? ' hero__line--gold' : ''}`}>{line}</span></span>
            ))}
          </h1>
          <p className="hero__lead">Browse species, read their stories and report the wildlife you see. Every sighting is reviewed before it is shared.</p>

          <div className="hero__search">
            <SearchBar
              label="Search wildlife"
              placeholder="Search species (e.g. “African Elephant”)"
              debounceMs={60_000}
              onCommit={(q) => navigate(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore')}
            />
          </div>

          {categories.length > 0 && (
            <ul className="hero__chips" aria-label="Browse by category">
              {categories.map((c) => (
                <li key={c.id}>
                  <Link to={`/explore?categoryId=${c.id}`} className="glass glass--pill chip-btn chip-btn--link">
                    {CATEGORY_ICON[c.name] && <span aria-hidden="true">{CATEGORY_ICON[c.name]}</span>} {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="hero__actions">
            <Link to="/explore" className="btn btn--gold btn--lg">Explore Wildlife <span aria-hidden="true">→</span></Link>
            {stats.length > 0 && (
              <p className="glass glass--pill hero__stats">
                {stats.map((s, i) => <span key={s}>{i > 0 && <span className="hero__sep" aria-hidden="true">·</span>}{s}</span>)}
              </p>
            )}
          </div>
        </div>

        <div className="hero__art">
          <FeaturedCard animals={featured} loading={loading} />
        </div>
      </div>
    </section>
  );
}
