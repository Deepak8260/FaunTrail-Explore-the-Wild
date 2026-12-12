import { useState } from 'react';

// An image that degrades gracefully: if it cannot load, a labelled placeholder is shown instead of a broken icon.
export default function SafeImage({ src, alt, className = '', eager = false }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const failed = !src || failedSrc === src;
  if (failed) {
    return (
      <div className={`media__fallback ${className}`} role="img" aria-label={`${alt} (image unavailable)`}>
        <span aria-hidden="true">{alt}</span>
      </div>
    );
  }
  return (
    <img
      className={className}
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailedSrc(src)}
    />
  );
}
