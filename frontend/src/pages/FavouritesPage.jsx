import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getFavourites, removeFavourite } from '../services/favouriteService';
import { plural } from '../utils/format';
import AnimalCard from '../components/AnimalCard';
import ConfirmButton from '../components/ConfirmButton';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import EmptyState from '../components/EmptyState';
import Alert from '../components/Alert';

export default function FavouritesPage() {
  useDocumentTitle('My favourites');
  const { data, error, loading, reload } = useApi((signal) => getFavourites({ signal }), []);
  const [removing, setRemoving] = useState(null);
  const [message, setMessage] = useState('');
  const [removeError, setRemoveError] = useState('');

  const remove = async (animal) => {
    setRemoving(animal.id); setRemoveError(''); setMessage('');
    try {
      await removeFavourite(animal.id).catch((e) => { if (e.code !== 'FAVOURITE_NOT_FOUND') throw e; });
      setMessage(`${animal.commonName} was removed from your favourites.`);
      reload();
    } catch (e) {
      setRemoveError(e.message);
    } finally {
      setRemoving(null);
    }
  };

  return (
    <div className="container page">
      <header className="page__head">
        <h1>My favourites</h1>
        <p className="page__lead">Animals you have saved.</p>
      </header>
      {message && <Alert variant="success">{message}</Alert>}
      {removeError && <Alert variant="error">{removeError}</Alert>}
      {loading && <LoadingSpinner label="Loading your favourites…" />}
      {error && <ErrorMessage title="We could not load your favourites" message={error.message} onRetry={reload} />}
      {data && data.length === 0 && (
        <EmptyState title="No favourites yet" action={<Link to="/explore" className="btn btn--primary">Explore wildlife</Link>}>
          Open any animal and choose “Add to favourites” to keep it here.
        </EmptyState>
      )}
      {data && data.length > 0 && (
        <>
          <p className="results__summary">{plural(data.length, 'saved animal')}</p>
          <ul className="grid grid--cards">
            {data.map(({ animal }) => (
              <li key={animal.id} className="fav-item">
                <AnimalCard animal={animal} />
                <div className="fav-item__actions">
                  <ConfirmButton
                    label="Remove"
                    question={`Remove ${animal.commonName}?`}
                    confirmLabel="Yes, remove"
                    busy={removing === animal.id}
                    onConfirm={() => remove(animal)}
                  />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
