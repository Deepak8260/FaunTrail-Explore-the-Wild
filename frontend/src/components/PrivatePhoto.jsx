import { useState } from 'react';
import { useApi } from '../hooks/useApi';
import { getPhotoUrl } from '../services/observationService';

// Private photographs have no permanent address. Each one is requested through the API (which checks that the signed-in user is
// the owner or an admin) and arrives as a link that works for about five minutes. If the browser later needs the image again
// after the link has expired, the image fails to load and we quietly ask for a fresh link (twice at most).
export default function PrivatePhoto({ observationId, image, alt }) {
  const [attempt, setAttempt] = useState(0);
  const { data, error, loading } = useApi((signal) => getPhotoUrl(observationId, image.id, { signal }), [observationId, image.id, attempt]);
  const [failedUrl, setFailedUrl] = useState(null);

  if (error) return <div className="photo photo--missing" role="img" aria-label={alt}>This photograph could not be loaded.</div>;
  if (loading || !data) return <div className="photo photo--loading" aria-busy="true"><span className="visually-hidden">Loading photograph…</span></div>;
  if (failedUrl === data.url && attempt >= 2) {
    return <div className="photo photo--missing" role="img" aria-label={alt}>This photograph could not be loaded.</div>;
  }
  return (
    <img
      className="photo"
      src={data.url}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => { setFailedUrl(data.url); setAttempt((a) => a + 1); }}
    />
  );
}
