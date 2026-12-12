import { useState } from 'react';

// Two-step button for actions that should not happen by accident: first click asks, second click confirms.
export default function ConfirmButton({ label, confirmLabel = 'Yes, confirm', question, onConfirm, busy = false, className = 'btn btn--ghost', confirmClassName = 'btn btn--primary' }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return <button type="button" className={className} onClick={() => setAsking(true)} disabled={busy}>{label}</button>;
  }
  return (
    <span className="confirm" role="group" aria-label={question}>
      <span className="confirm__question">{question}</span>
      <button type="button" className={confirmClassName} disabled={busy} autoFocus onClick={async () => { await onConfirm(); setAsking(false); }}>
        {busy ? 'Working…' : confirmLabel}
      </button>
      <button type="button" className="btn btn--light" disabled={busy} onClick={() => setAsking(false)}>Cancel</button>
    </span>
  );
}
