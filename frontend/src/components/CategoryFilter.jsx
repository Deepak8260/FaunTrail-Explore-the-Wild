export default function CategoryFilter({ categories, value, onChange }) {
  const total = categories.reduce((sum, c) => sum + c.animalCount, 0);
  const options = [{ id: '', name: 'All', animalCount: total }, ...categories];
  return (
    <div className="filter" role="group" aria-label="Filter by category">
      {options.map((c) => {
        const active = String(c.id) === String(value);
        return (
          <button
            key={c.id || 'all'}
            type="button"
            className={`filter__btn${active ? ' is-active' : ''}`}
            aria-pressed={active}
            onClick={() => onChange(String(c.id))}
          >
            {c.name}
            <span className="filter__count" aria-label={`${c.animalCount} animals`}>{c.animalCount}</span>
          </button>
        );
      })}
    </div>
  );
}
