// Riwayat: transaksi per bulan dengan pencarian dan penyaring.
import { $, esc, rp, dlabel } from './util.js';
import * as store from './store.js';
import { monthIndex } from './calc.js';
import { U, empty, monthNav, txRow, opts, rerender } from './ui.js';

const FILTERS = [['all', 'Semua'], ['in', 'Masuk'], ['out', 'Keluar'], ['transfer', 'Pindah'], ['save', 'Tabung'], ['debt', 'Utang']];
let limit = 100;

function haystack(s) {
  const w = id => (s.wallets.find(x => x.id === id) || {}).name || '';
  const g = id => (s.goals.find(x => x.id === id) || {}).name || '';
  const d = id => (s.debts.find(x => x.id === id) || {}).person || '';
  return t => [t.note, t.cat, w(t.wallet), w(t.toWallet), g(t.goal), d(t.debt), t.amount].join(' ').toLowerCase();
}
function filtered(s) {
  const list = monthIndex(s, store.version()).get(U.month) || [];
  const hay = haystack(s), words = U.hq.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter(t => {
    if (U.filter !== 'all' && t.type !== U.filter) return false;
    if (U.hw && t.wallet !== U.hw && t.toWallet !== U.hw) return false;
    if (U.hc && t.cat !== U.hc) return false;
    if (words.length) { const h = hay(t); if (!words.every(x => h.includes(x))) return false; }
    return true;
  });
}
const dayHead = (date, net) => `<div class="dh"><span>${esc(dlabel(date))}</span><span class="num">${net ? (net > 0 ? '+' : '') + rp(net) : ''}</span></div>`;
function listHTML(s) {
  const all = filtered(s);
  if (!all.length) {
    const any = (monthIndex(s, store.version()).get(U.month) || []).length;
    return '<div class="sunk">' + empty(any ? 'Tidak ada transaksi yang cocok dengan penyaring ini.' : 'Belum ada transaksi di bulan ini.') + '</div>';
  }
  // selisih harian dihitung dari semua hasil penyaringan, supaya angkanya benar walau daftar dipotong
  const dayNet = {};
  for (const t of all) {
    if (t.type === 'in') dayNet[t.date] = (dayNet[t.date] || 0) + (+t.amount || 0);
    else if (t.type === 'out') dayNet[t.date] = (dayNet[t.date] || 0) - (+t.amount || 0);
  }
  const list = all.slice(0, limit);
  let h = '', cur = '';
  for (const t of list) {
    if (t.date !== cur) { cur = t.date; h += dayHead(cur, dayNet[cur] || 0); }
    h += txRow(t, s, false);
  }
  return `<div class="lv sunk">${h}</div>` + (all.length > list.length ? `<button type="button" class="btn wide" data-act="h-more" style="margin-top:10px">Tampilkan lebih banyak (${all.length - list.length} lagi)</button>` : '');
}
function sumHTML(s) {
  const all = filtered(s); let i = 0, o = 0;
  for (const t of all) { if (t.type === 'in') i += +t.amount || 0; else if (t.type === 'out') o += +t.amount || 0; }
  return `<span>${all.length} transaksi</span><span class="in-c">Masuk ${rp(i)}</span><span class="out-c">Keluar ${rp(o)}</span>`;
}
export function updateHistList() {
  const l = $('#hList'); if (!l) return;
  const s = store.state();
  l.innerHTML = listHTML(s); $('#hSum').innerHTML = sumHTML(s);
}

export function renderHist(s) {
  const wal = [['', 'Semua dompet'], ...s.wallets.map(w => [w.id, w.name])];
  const cats = [...new Set([...store.catList(s, 'out'), ...store.catList(s, 'in')])];
  const cat = [['', 'Semua kategori'], ...cats.map(c => [c, c])];
  return monthNav(U.month) + `
    <input id="hSearch" type="search" enterkeyhint="search" autocomplete="off" placeholder="Cari catatan, kategori, atau dompet" value="${esc(U.hq)}" aria-label="Cari transaksi" style="margin-bottom:8px">
    <div class="filters" role="group" aria-label="Jenis transaksi">${FILTERS.map(([v, l]) => `<button type="button" class="btn sm${U.filter === v ? ' on' : ''}" aria-pressed="${U.filter === v}" data-act="h-filter" data-v="${v}">${l}</button>`).join('')}</div>
    <div class="grid2" style="gap:0 8px;margin-bottom:8px"><select id="hWallet" data-chg="h-wallet" aria-label="Dompet">${opts(wal, U.hw)}</select><select id="hCat" data-chg="h-cat" aria-label="Kategori">${opts(cat, U.hc)}</select></div>
    <div class="sum" id="hSum">${sumHTML(s)}</div>
    <div id="hList">${listHTML(s)}</div>`;
}

export const acts = {
  'h-filter': el => { U.filter = el.dataset.v; limit = 100; rerender(); },
  'h-more': () => { limit += 100; updateHistList(); }
};
export const chg = {
  'h-wallet': el => { U.hw = el.value; limit = 100; updateHistList(); },
  'h-cat': el => { U.hc = el.value; limit = 100; updateHistList(); }
};
export const inp = { hSearch: el => { U.hq = el.value; limit = 100; updateHistList(); } };
export const resetHistLimit = () => { limit = 100; };
