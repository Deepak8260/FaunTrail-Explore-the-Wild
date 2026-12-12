import { useId } from 'react';

// Label + control + hint + error, wired together for screen readers. `as` may be 'input' (default) or 'textarea'.
export default function FormField({ label, error, hint, as: Control = 'input', className = '', ...controlProps }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`field${error ? ' field--invalid' : ''} ${className}`.trim()}>
      <label htmlFor={id} className="field__label">{label}</label>
      <Control id={id} className="field__control" aria-invalid={error ? 'true' : undefined} aria-describedby={describedBy} {...controlProps} />
      {hint && <p id={hintId} className="field__hint">{hint}</p>}
      {error && <p id={errorId} className="field__error">{error}</p>}
    </div>
  );
}
