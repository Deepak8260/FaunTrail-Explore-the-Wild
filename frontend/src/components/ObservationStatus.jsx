const INFO = {
  pending: { label: 'Pending review', cls: 'badge--vulnerable' },
  approved: { label: 'Approved', cls: 'badge--safe' },
  rejected: { label: 'Rejected', cls: 'badge--critical' },
};

// Status is always shown as text, not by colour alone.
export default function ObservationStatus({ status }) {
  const { label, cls } = INFO[status] || { label: status, cls: 'badge--unknown' };
  return <span className={`badge ${cls}`}>{label}</span>;
}
