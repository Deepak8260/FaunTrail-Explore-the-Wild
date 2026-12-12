// IUCN Red List categories as stored by the API. The label is always shown as text, never by colour alone.
const TONES = {
  'Least Concern': { tone: 'safe', hint: 'Not currently at risk of extinction.' },
  'Near Threatened': { tone: 'watch', hint: 'Close to qualifying as threatened.' },
  Vulnerable: { tone: 'vulnerable', hint: 'Faces a high risk of extinction in the wild.' },
  Endangered: { tone: 'endangered', hint: 'Faces a very high risk of extinction in the wild.' },
  'Critically Endangered': { tone: 'critical', hint: 'Faces an extremely high risk of extinction in the wild.' },
  'Extinct in the Wild': { tone: 'critical', hint: 'Survives only in captivity or outside its natural range.' },
  'Data Deficient': { tone: 'unknown', hint: 'Not enough information to assess.' },
  'Not Evaluated': { tone: 'unknown', hint: 'Not yet assessed.' },
};

export const conservationInfo = (status) => TONES[status] ?? { tone: 'unknown', hint: '' };
export const isThreatened = (status) => ['Vulnerable', 'Endangered', 'Critically Endangered'].includes(status);
export const isHighRisk = (status) => ['Endangered', 'Critically Endangered'].includes(status);
