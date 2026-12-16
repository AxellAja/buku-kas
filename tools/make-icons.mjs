// Membuat ikon aplikasi (SVG dan PNG) dari satu gambar dasar bergaya jendela retro dengan layar LCD.
// Jalankan sekali: node tools/make-icons.mjs  (butuh Playwright untuk PNG). Hasilnya sudah disertakan di icons/.
// Dengan --android yang dibuat ikon peluncur untuk aplikasi Android, hasilnya masuk ke native/icons/.
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { lcdSVG } from '../js/lcd.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
const lcd = lcdSVG(50000, 5, 'x');
const inner = lcd.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '').replace('var(--lcd-off)', 'rgba(27,38,22,0.12)');
const lw = 5 * 32 - 4;

function art(scale) {
  const cx = 256, cy = 256, w = 376, h = 316, x = cx - w / 2, y = cy - h / 2 - 4;
  const bevel = (bx, by, bw, bh, t, hi, dk, face) => `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="${face}"/>` +
    `<path d="M${bx},${by + bh} V${by} H${bx + bw} v${t} H${bx + t} V${by + bh - t} Z" fill="${hi}"/>` +
    `<path d="M${bx + bw},${by} V${by + bh} H${bx} v-${t} H${bx + bw - t} V${by + t} Z" fill="${dk}"/>`;
  const sunk = (bx, by, bw, bh, t, face) => bevel(bx, by, bw, bh, t, '#808080', '#FFFFFF', face).replace(/fill="#808080"/, 'fill="#0A0A0A"');
  const tb = y + 14;
  return `<g transform="translate(${cx} ${cy}) scale(${scale}) translate(${-cx} ${-cy})">
    <rect x="${x + 10}" y="${y + 10}" width="${w}" height="${h}" fill="#003C3C" opacity="0.55"/>
    ${bevel(x, y, w, h, 6, '#FFFFFF', '#0A0A0A', '#C0C0C0')}
    <defs><linearGradient id="tg" x1="0" x2="1"><stop offset="0" stop-color="#000080"/><stop offset="1" stop-color="#1084D0"/></linearGradient></defs>
    <rect x="${x + 14}" y="${tb}" width="${w - 28}" height="44" fill="url(#tg)"/>
    <rect x="${x + 26}" y="${tb + 15}" width="92" height="14" fill="#FFFFFF" opacity="0.92"/>
    ${bevel(x + w - 14 - 38, tb + 6, 32, 32, 3, '#FFFFFF', '#0A0A0A', '#C0C0C0')}
    ${sunk(x + 22, tb + 68, w - 44, 128, 6, '#A9B78A')}
    <svg x="${x + 44}" y="${tb + 86}" width="${w - 88}" height="${(w - 88) * 40 / lw}" viewBox="0 0 ${lw} 40" style="color:#1B2616">${inner}</svg>
    ${sunk(x + 22, tb + 214, w - 44, 36, 5, '#FFFFFF')}
    ${[0, 1, 2, 3, 4].map(i => `<rect x="${x + 32 + i * 34}" y="${tb + 222}" width="28" height="20" fill="#000080"/>`).join('')}
  </g>`;
}
const svg = (scale, bg = true) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${bg ? '<rect width="512" height="512" fill="#008080"/>' : ''}${art(scale)}</svg>`;

// Ikon peluncur Android: lapisan depan adaptif (isi di dalam zona aman 66dp dari kanvas 108dp), ikon bulat, dan ikon klasik.
async function makeAndroid() {
  const out = join(root, '..', 'native', 'icons');
  const { chromium } = createRequire(import.meta.url)('playwright');
  const b = await chromium.launch(); const ctx = await b.newContext({ deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const open = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">';
  const full = svg(1.0);
  const round = `${open}<defs><clipPath id="rc"><circle cx="256" cy="256" r="256"/></clipPath></defs><g clip-path="url(#rc)"><rect width="512" height="512" fill="#008080"/>${art(0.72)}</g></svg>`;
  const fore = `${open}${art(0.58)}</svg>`;
  for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    const dir = join(out, 'mipmap-' + d); mkdirSync(dir, { recursive: true });
    for (const [name, markup, size] of [['ic_launcher.png', full, 48 * k], ['ic_launcher_round.png', round, 48 * k], ['ic_launcher_foreground.png', fore, 108 * k]]) {
      const m = markup.replace('width="512" height="512"', `width="${size}" height="${size}" style="display:block"`);
      await p.setViewportSize({ width: size, height: size });
      await p.setContent(`<body style="margin:0;background:transparent">${m}</body>`);
      await p.screenshot({ path: join(dir, name), clip: { x: 0, y: 0, width: size, height: size }, omitBackground: true });
    }
  }
  await b.close();
  console.log('ikon Android selesai');
}
if (process.argv.includes('--android')) { await makeAndroid(); process.exit(0); }

writeFileSync(join(root, 'favicon.svg'), svg(1.0));
writeFileSync(join(root, '_any.svg'), svg(1.0));
writeFileSync(join(root, '_mask.svg'), svg(0.74));
writeFileSync(join(root, '_apple.svg'), svg(0.94));

const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch(); const ctx = await b.newContext({ deviceScaleFactor: 1 });
const p = await ctx.newPage();
for (const [src, out, size] of [['_any.svg', 'icon-512.png', 512], ['_any.svg', 'icon-192.png', 192], ['_mask.svg', 'maskable-512.png', 512], ['_apple.svg', 'apple-touch-icon.png', 180]]) {
  const markup = readFileSync(join(root, src), 'utf8').replace('width="512" height="512"', `width="${size}" height="${size}" style="display:block"`);
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<body style="margin:0;background:#008080">${markup}</body>`);
  await p.screenshot({ path: join(root, out), clip: { x: 0, y: 0, width: size, height: size } });
}
await b.close();
for (const f of ['_any.svg', '_mask.svg', '_apple.svg']) (await import('node:fs')).unlinkSync(join(root, f));
console.log('ikon selesai');
