import { conservationInfo } from '../utils/conservation';

export default function ConservationBadge({ status }) {
  const { tone, hint } = conservationInfo(status);
  return (
    <span className={`badge badge--${tone}`} title={hint || undefined}>
      <span className="visually-hidden">Conservation status: </span>
      {status}
    </span>
  );
}
