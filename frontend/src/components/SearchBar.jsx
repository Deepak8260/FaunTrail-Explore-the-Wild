import { useEffect, useId, useRef, useState } from 'react';

// Search box that commits to the parent after a short pause (or immediately on Enter / Clear).
// While the user is typing, `draft` holds the text; otherwise the box mirrors `value` (so Back/Forward keep it in sync).
export default function SearchBar({ value = '', onCommit, label = 'Search animals', placeholder = 'Search by common or scientific name', debounceMs = 350, maxLength = 100 }) {
  const id = useId();
  const [draft, setDraft] = useState(null);
  const timer = useRef(null);
  const shown = draft ?? value;

  useEffect(() => () => clearTimeout(timer.current), []);

  const commit = (text) => {
    clearTimeout(timer.current);
    setDraft(null);
    const next = text.trim();
    if (next !== value) onCommit(next);
  };

  return (
    <form
      className="searchbar"
      role="search"
      onSubmit={(e) => { e.preventDefault(); commit(shown); }}
    >
      <label htmlFor={id} className="visually-hidden">{label}</label>
      <svg className="searchbar__icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="m20 20-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <input
        id={id}
        className="searchbar__input"
        type="search"
        value={shown}
        maxLength={maxLength}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => {
          const text = e.target.value;
          setDraft(text);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => commit(text), debounceMs);
        }}
      />
      {shown && (
        <button type="button" className="searchbar__clear" aria-label="Clear search" onClick={() => commit('')}>
          <span aria-hidden="true">×</span>
        </button>
      )}
      <button type="submit" className="btn btn--primary searchbar__submit">Search</button>
    </form>
  );
}
