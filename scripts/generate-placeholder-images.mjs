// Generates original SVG placeholder illustrations for every seeded animal.
// Output: database/seeds/images/<slug>/{primary,gallery-1,gallery-2}.svg
// These are our own artwork (no third-party images, no licensing concerns).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'database/seeds/data.json'), 'utf8'));
const outDir = path.join(root, 'database/seeds/images');

const palettes = {
  Mammals:    { sky: ['#f3e3c3', '#e8c48a'], far: '#9a7b4f', near: '#5a4632', accent: '#c8742b' },
  Birds:      { sky: ['#cfe6ee', '#9cc7d6'], far: '#5f8f8a', near: '#2f4a35', accent: '#d9a441' },
  Reptiles:   { sky: ['#e3ecc9', '#bcd08a'], far: '#7d9b55', near: '#3f5a2b', accent: '#a8742c' },
  Amphibians: { sky: ['#d7ecd0', '#a5d29a'], far: '#5e9a5a', near: '#27502f', accent: '#d9503a' },
  Fish:       { sky: ['#bfe3ef', '#6fb7d1'], far: '#3b86a8', near: '#1d5675', accent: '#f08a2c' },
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function scene(variant, p) {
  if (variant === 0) {
    return `<circle cx="930" cy="220" r="90" fill="${p.accent}" opacity=".85"/>
  <path d="M0 520 Q200 380 420 500 T800 470 T1200 520 V800 H0Z" fill="${p.far}"/>
  <path d="M0 620 Q260 520 520 610 T1200 600 V800 H0Z" fill="${p.near}"/>`;
  }
  if (variant === 1) {
    const waves = [0, 1, 2, 3].map((i) =>
      `<path d="M0 ${470 + i * 70} Q150 ${440 + i * 70} 300 ${470 + i * 70} T600 ${470 + i * 70} T900 ${470 + i * 70} T1200 ${470 + i * 70} V800 H0Z" fill="${i % 2 ? p.near : p.far}" opacity="${0.55 + i * 0.12}"/>`
    ).join('\n  ');
    return `<circle cx="250" cy="230" r="70" fill="${p.accent}" opacity=".8"/>\n  ${waves}`;
  }
  const trees = [90, 260, 430, 640, 820, 1030].map((x, i) => {
    const h = 260 + ((i * 53) % 110);
    return `<path d="M${x} 640 L${x + 60} ${640 - h} L${x + 120} 640Z" fill="${i % 2 ? p.near : p.far}"/>`;
  }).join('\n  ');
  return `<circle cx="1000" cy="200" r="60" fill="${p.accent}" opacity=".8"/>\n  ${trees}\n  <rect y="640" width="1200" height="160" fill="${p.near}"/>`;
}

function svg(animal, variant) {
  const p = palettes[animal.category];
  const label = variant === 0 ? 'Illustration' : `Gallery ${variant}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" role="img" aria-label="${esc(animal.commonName)} illustration">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${p.sky[0]}"/>
      <stop offset="1" stop-color="${p.sky[1]}"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="800" fill="url(#sky)"/>
  ${scene(variant, p)}
  <rect y="650" width="1200" height="150" fill="#1f2a22" opacity=".72"/>
  <text x="60" y="725" font-family="Georgia, 'Times New Roman', serif" font-size="58" font-weight="700" fill="#ffffff">${esc(animal.commonName)}</text>
  <text x="60" y="768" font-family="system-ui, Arial, sans-serif" font-size="26" font-style="italic" fill="#e6ecd9">${esc(animal.scientificName)}</text>
  <text x="1140" y="768" text-anchor="end" font-family="system-ui, Arial, sans-serif" font-size="22" fill="#cdd6c0">FaunTrail · ${label}</text>
</svg>
`;
}

let count = 0;
for (const animal of data.animals) {
  const dir = path.join(outDir, animal.slug);
  fs.mkdirSync(dir, { recursive: true });
  ['primary', 'gallery-1', 'gallery-2'].forEach((name, variant) => {
    fs.writeFileSync(path.join(dir, `${name}.svg`), svg(animal, variant));
    count++;
  });
}
console.log(`Generated ${count} SVG files in ${path.relative(root, outDir)}`);
