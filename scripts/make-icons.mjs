// Draws the app icons from public/icons/icon.svg. Run with: node scripts/make-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const dir = path.resolve(import.meta.dirname, '../public/icons');
const svg = fs.readFileSync(path.join(dir, 'icon.svg'));

const sizes = [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['icon-maskable-512.png', 512],
  ['apple-touch-icon.png', 180],
];
for (const [name, size] of sizes) {
  await sharp(svg, { density: 300 }).resize(size, size).png().toFile(path.join(dir, name));
}

// The small monochrome mark Android shows in the status bar: white on transparent.
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <circle cx="48" cy="48" r="34" fill="none" stroke="#fff" stroke-width="6"/>
  <circle cx="48" cy="48" r="8" fill="#fff"/>
</svg>`;
await sharp(Buffer.from(badge), { density: 300 }).resize(96, 96).png().toFile(path.join(dir, 'badge.png'));
console.log('Ícones criados em public/icons');
