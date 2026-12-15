// Tampilan angka gaya LCD 7-segmen (SVG). Dipakai untuk saldo di Beranda dan ikon aplikasi.
import { grp, isHidden } from './util.js';

const W = 24, H = 40, T = 4, CELL = 32; // lebar digit, tinggi, tebal segmen, lebar sel (digit + titik)
const hx = (x1, x2, y) => `M${x1},${y} L${x1 + T / 2},${y - T / 2} L${x2 - T / 2},${y - T / 2} L${x2},${y} L${x2 - T / 2},${y + T / 2} L${x1 + T / 2},${y + T / 2}Z`;
const vx = (x, y1, y2) => `M${x},${y1} L${x + T / 2},${y1 + T / 2} L${x + T / 2},${y2 - T / 2} L${x},${y2} L${x - T / 2},${y2 - T / 2} L${x - T / 2},${y1 + T / 2}Z`;
// a atas, b kanan atas, c kanan bawah, d bawah, e kiri bawah, f kiri atas, g tengah
const SEG = {
  a: hx(3.5, 20.5, 2.5), g: hx(3.5, 20.5, 20), d: hx(3.5, 20.5, 37.5),
  f: vx(2.5, 3.5, 18.5), b: vx(21.5, 3.5, 18.5), e: vx(2.5, 21.5, 36.5), c: vx(21.5, 21.5, 36.5)
};
const DIGIT = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgecd', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' };
const segPath = keys => keys.split('').map(k => SEG[k]).join('');
const GHOST = segPath('abcdefg');

// Menghasilkan SVG. text contoh "12.345.678" atau "-250.000". Sel kosong di kiri tetap tampak samar seperti kalkulator asli.
export function lcdSVG(n, cells = 11, label = '') {
  const hidden = isHidden();
  const txt = (n < 0 ? '-' : '') + grp(n);
  const items = []; // dari kanan ke kiri: { ch, dot }
  if (hidden) { for (let i = 0; i < 7; i++) items.unshift({ ch: '-', dot: false }); }
  else {
    let dotNext = false; // titik ribuan menempel pada angka di sebelah kirinya, yaitu angka yang diproses berikutnya
    for (let i = txt.length - 1; i >= 0; i--) {
      const ch = txt[i];
      if (ch === '.') { dotNext = true; continue; }
      items.unshift({ ch, dot: dotNext }); dotNext = false;
    }
  }
  if (items.length > cells) return '';
  const total = cells, off = total - items.length;
  let ghost = '', lit = '', dots = '';
  for (let i = 0; i < total; i++) {
    const x = i * CELL, it = i >= off ? items[i - off] : null;
    ghost += `<path transform="translate(${x},0)" d="${GHOST}"/>`;
    if (it) {
      const keys = DIGIT[it.ch] || '';
      if (keys) lit += `<path transform="translate(${x},0)" d="${segPath(keys)}"/>`;
      if (it.dot) dots += `<rect x="${x + W + 2}" y="35" width="4" height="4"/>`;
    }
  }
  const vw = total * CELL - 4;
  const aria = hidden ? 'Saldo disembunyikan' : label + ' ' + (n < 0 ? 'minus ' : '') + grp(n) + ' rupiah';
  return `<svg viewBox="0 0 ${vw} ${H}" role="img" aria-label="${aria.trim()}" shape-rendering="geometricPrecision"><g fill="var(--lcd-off)">${ghost}</g><g fill="currentColor">${lit}${dots}</g></svg>`;
}
export const lcdFits = (n, cells = 11) => (n < 0 ? 1 : 0) + String(Math.abs(Math.round(n))).length <= cells;
