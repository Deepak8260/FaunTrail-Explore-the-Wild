import { useRef, useState } from 'react';
import SafeImage from './SafeImage';

export default function ImageGallery({ images, name }) {
  const [selected, setSelected] = useState(0);
  const thumbs = useRef([]);
  if (!images?.length) {
    return <div className="gallery"><div className="media media--large"><SafeImage src={null} alt={name} /></div></div>;
  }
  const current = images[Math.min(selected, images.length - 1)];

  // Arrow keys move between thumbnails (and select them), like a standard toolbar/radio group.
  const onKeyDown = (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (selected + step + images.length) % images.length;
    setSelected(next);
    thumbs.current[next]?.focus();
  };

  return (
    <div className="gallery">
      <figure className="gallery__main">
        <div className="media media--large">
          <SafeImage src={current.url} alt={`${name}, photo ${selected + 1} of ${images.length}`} eager />
        </div>
        {current.attribution && <figcaption className="gallery__caption">{current.attribution}</figcaption>}
      </figure>
      {images.length > 1 && (
        <div className="gallery__thumbs" role="group" aria-label={`${name} photos`} onKeyDown={onKeyDown}>
          {images.map((img, i) => (
            <button
              key={img.id}
              ref={(el) => { thumbs.current[i] = el; }}
              type="button"
              className={`gallery__thumb${i === selected ? ' is-active' : ''}`}
              aria-label={`Show photo ${i + 1} of ${images.length}`}
              aria-current={i === selected ? 'true' : undefined}
              tabIndex={i === selected ? 0 : -1}
              onClick={() => setSelected(i)}
            >
              <span className="media media--thumb"><SafeImage src={img.url} alt="" /></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
