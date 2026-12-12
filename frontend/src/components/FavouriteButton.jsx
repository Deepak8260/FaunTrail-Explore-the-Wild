import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../hooks/useAuth';
import { addFavourite, getFavourites, removeFavourite } from '../services/favouriteService';

export default function FavouriteButton({ animal }) {
  const { status, user } = useAuth();
  const location = useLocation();
  const signedIn = status === 'authenticated';
  const saved = useApi(
    (signal) => (signedIn ? getFavourites({ signal }) : Promise.resolve(null)),
    [signedIn, user?.id]
  );
  const [override, setOverride] = useState(null); // the user's latest click, until the list is reloaded
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  if (status === 'loading' || status === 'unavailable') return null;
  if (!signedIn) {
    return <Link className="btn btn--ghost" to="/login" state={{ from: location }}>Sign in to save this animal</Link>;
  }
  if (saved.loading) return <button type="button" className="btn btn--ghost" disabled>Loading…</button>;

  const isSaved = override ?? Boolean(saved.data?.some((f) => f.animal.id === animal.id));

  const toggle = async () => {
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      if (isSaved) {
        await removeFavourite(animal.id).catch((e) => { if (e.code !== 'FAVOURITE_NOT_FOUND') throw e; }); // already gone = same result
        setOverride(false); setMessage(`${animal.commonName} was removed from your favourites.`);
      } else {
        await addFavourite(animal.id).catch((e) => { if (e.code !== 'ALREADY_FAVOURITED') throw e; }); // already saved = same result
        setOverride(true); setMessage(`${animal.commonName} was added to your favourites.`);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fav">
      <button type="button" className={`btn ${isSaved ? 'btn--primary' : 'btn--ghost'}`} aria-pressed={isSaved} disabled={busy} onClick={toggle}>
        <span aria-hidden="true">{isSaved ? '♥' : '♡'}</span> {busy ? 'Saving…' : isSaved ? 'Saved to favourites' : 'Add to favourites'}
      </button>
      <p className="visually-hidden" role="status" aria-live="polite">{message}</p>
      {error && <p className="field__error" role="alert">{error}</p>}
    </div>
  );
}
