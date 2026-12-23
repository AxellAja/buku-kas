// Komponen UI bersama: jendela bergaya retro, formulir, toast, dan tumpukan layar untuk tombol Back.
import { $, esc, clamp, grp, rp, ymOf, mname, dlabel } from './util.js';
import { balances } from './calc.js';
import { getLastWallet, state } from './store.js';

export const U = { tab: 'home', plan: 'budget', month: ymOf(new Date()), filter: 'all', hq: '', hw: '', hc: '', page: null };
let renderFn = () => {};
export const setRender = fn => { renderFn = fn; };
export const rerender = () => renderFn();

// ---- potongan HTML ----
export const win = (title, body, o = {}) =>
  `<section class="win raised${o.cls ? ' ' + o.cls : ''}"${o.id ? ' id="' + o.id + '"' : ''}><div class="tb"><span class="t">${esc(title)}</span>${o.tools || ''}</div><div class="wb">${body}</div></section>`;
export const tbtn = (label, act, attrs = '') => `<button type="button" class="tbtn" data-act="${act}" ${attrs}>${esc(label)}</button>`;
export const btn = (label, act, o = {}) => `<button type="button" class="btn${o.cls ? ' ' + o.cls : ''}" data-act="${act}"${o.attrs ? ' ' + o.attrs : ''}${o.dis ? ' disabled' : ''}>${label}</button>`;
export const seg = (items, cur, act) => `<div class="seg" role="group">${items.map(([v, l]) => `<button type="button" aria-pressed="${v === cur}" data-act="${act}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
export const prog = (p, cls = '') => `<div class="prog sunk ${cls}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p)}"><i style="width:${clamp(p, 0, 100)}%"></i></div>`;
export const empty = msg => `<div class="empty">${msg}</div>`;
export const opts = (items, sel) => items.map(([v, l]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`).join('');
// Batas navigasi bulan: dari bulan transaksi paling lama sampai bulan transaksi paling baru (atau bulan ini).
export const maxMonth = () => { const cur = ymOf(new Date()), t = state().tx[0]; return t && t.date.slice(0, 7) > cur ? t.date.slice(0, 7) : cur; };
export const minMonth = () => { const a = state().tx, t = a[a.length - 1], cur = ymOf(new Date()); return t && t.date.slice(0, 7) < cur ? t.date.slice(0, 7) : cur; };
export const monthNav = ym => `<div class="mnav"><button class="btn" data-act="month" data-v="-1" aria-label="Bulan sebelumnya"${ym <= minMonth() ? ' disabled' : ''}>‹</button><b>${esc(mname(ym))}</b><button class="btn" data-act="month" data-v="1" aria-label="Bulan berikutnya"${ym >= maxMonth() ? ' disabled' : ''}>›</button></div>`;
export const tag = (txt, cls = '') => `<span class="tag ${cls}">${esc(txt)}</span>`;

export function walletOptions(s, sel, exclude) {
  const { bal } = balances(s);
  return s.wallets.filter(w => w.id !== exclude).map(w => `<option value="${esc(w.id)}"${w.id === sel ? ' selected' : ''}>${esc(w.name)} · ${rp(bal[w.id] || 0)}</option>`).join('');
}
export function defaultWallet(s) {
  const id = getLastWallet();
  return s.wallets.some(w => w.id === id) ? id : (s.wallets[0] ? s.wallets[0].id : '');
}

// Satu baris transaksi, dipakai di Beranda dan Riwayat.
export function txRow(t, s, withDate) {
  const wn = id => { const w = s.wallets.find(x => x.id === id); return w ? w.name : (id ? 'Dompet dihapus' : 'Tanpa dompet'); };
  const gn = id => { const g = s.goals.find(x => x.id === id); return g ? g.name : 'target'; };
  const a = +t.amount || 0;
  let title, meta, amt, cls = '', gl, glc = '';
  if (t.type === 'in') { title = t.note || t.cat || 'Pemasukan'; meta = (t.cat || 'Pemasukan') + ' · ' + wn(t.wallet); amt = '+' + rp(a); cls = 'in-c'; gl = '+'; glc = 'in'; }
  else if (t.type === 'out') { title = t.note || t.cat || 'Pengeluaran'; meta = (t.cat || 'Lainnya') + ' · ' + wn(t.wallet); amt = '−' + rp(a); cls = 'out-c'; gl = '−'; glc = 'out'; }
  else if (t.type === 'transfer') { title = t.note || 'Pindah dompet'; meta = wn(t.wallet) + ' → ' + wn(t.toWallet); amt = rp(a); gl = '→'; }
  else if (t.type === 'save') {
    const up = t.dir !== -1;
    title = t.note || ((up ? 'Setor ke ' : 'Tarik dari ') + gn(t.goal));
    meta = (t.auto ? 'Otomatis' : (up ? 'Tabungan' : 'Tarik tabungan')) + ' · ' + wn(t.wallet);
    amt = rp(a); cls = 'save-c'; gl = up ? '▲' : '▼'; glc = 'save';
  } else {
    const d = s.debts.find(x => x.id === t.debt), who = d ? d.person : 'seseorang';
    const opening = t.role === 'open', utang = d && d.kind === 'utang';
    title = opening ? (utang ? 'Pinjam dari ' : 'Pinjamkan ke ') + who : (utang ? 'Bayar utang ke ' : 'Terima dari ') + who;
    meta = 'Utang piutang · ' + wn(t.wallet); amt = (t.dir === -1 ? '−' : '+') + rp(a); cls = t.dir === -1 ? 'out-c' : 'in-c'; gl = '$';
  }
  if (withDate) meta += ' · ' + dlabel(t.date);
  return `<button class="row" data-act="tx-edit" data-id="${esc(t.id)}"><span class="gl ${glc}">${esc(gl)}</span><span class="m"><b>${esc(title)}</b><small>${esc(meta)}</small></span><span class="num ${cls}">${esc(amt)}</span></button>`;
}

// ---- isian angka ----
export const moneyVal = el => parseInt(String((el && el.value) || '').replace(/\D/g, ''), 10) || 0;
// Teks yang ditempel bisa memuat sen ("Rp12.345,00" atau "Rp 12,345.00"). Sen dibuang supaya nominalnya tidak jadi seratus kali lipat.
// Titik saja tidak dianggap sen: saat satu angka dihapus, "12.345" sesaat menjadi "12.34".
export function moneyFmt(el) { const d = el.value.replace(/,\d{1,2}(?=\D*$)/, '').replace(/(,\d{3})\.\d{1,2}(?=\D*$)/, '$1').replace(/\D/g, '').slice(0, 12); el.value = d ? grp(+d) : ''; }
export const moneyAttr = n => n ? grp(n) : '';
export const amtField = (id, label, val, sm) => `<label class="field"><span class="lab">${label}</span><div class="amt sunk${sm ? ' sm' : ''}"><i>Rp</i><input id="${id}" data-money inputmode="numeric" autocomplete="off" placeholder="0" value="${moneyAttr(val)}"></div></label>`;
export function showErr(msg) { const e = $('#fErr'); if (!e) return; e.textContent = msg; e.hidden = false; e.scrollIntoView({ block: 'nearest' }); }

// ---- toast dan konfirmasi dua langkah ----
let toastT = null, toastMs = 2800, pendingUndo = null;
function hideToast() {
  const t = $('#toast');
  t.classList.remove('show', 'act'); pendingUndo = null;
  const b = t.querySelector('button'); if (b) b.remove();
}
function startTimer() { clearTimeout(toastT); toastT = setTimeout(hideToast, toastMs); }
// Hitungan mundur berhenti selama toast disentuh penunjuk atau berfokus, supaya tombol Urungkan sempat dipakai.
function holdToast(t) {
  if (t.dataset.hold) return;
  t.dataset.hold = '1';
  const hold = () => clearTimeout(toastT);
  const release = () => { if (t.classList.contains('show') && !t.matches(':hover') && !t.contains(document.activeElement)) startTimer(); };
  t.addEventListener('mouseenter', hold); t.addEventListener('focusin', hold);
  t.addEventListener('mouseleave', release); t.addEventListener('focusout', () => setTimeout(release, 0));
}
// toast(pesan) biasa hilang sendiri. Dengan { undo } muncul tombol Urungkan (hint = label pembaca layar) minimal 8 detik.
export function toast(msg, o = {}) {
  const t = $('#toast');
  holdToast(t);
  pendingUndo = o.undo || null;
  t.textContent = msg;
  t.classList.toggle('act', !!pendingUndo);
  if (pendingUndo) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn sm'; b.dataset.act = 'toast-undo'; b.textContent = 'Urungkan';
    if (o.hint) b.setAttribute('aria-label', o.hint);
    t.appendChild(b);
  }
  t.classList.add('show');
  toastMs = pendingUndo ? Math.max(o.ms || 0, 8000) : (o.ms || 2800);
  startTimer();
}
// Menjalankan Urungkan dari toast yang sedang tampil (tombol atau Ctrl/Cmd+Z). Mengembalikan false bila tidak ada.
export function runUndo() {
  const undo = pendingUndo; if (!undo) return false;
  pendingUndo = null;
  toast(undo() === false ? 'Tidak bisa dikembalikan' : 'Dikembalikan');
  return true;
}
export const acts = { 'toast-undo': () => { runUndo(); } };

export function arm(b, fn, label = 'Tekan lagi untuk hapus') {
  // ketukan ganda yang tidak disengaja tidak boleh langsung menghapus
  if (b.dataset.armed) { if (Date.now() - +b.dataset.armed >= 500) fn(); return; }
  b.dataset.armed = String(Date.now()); b.dataset.old = b.innerHTML; b.classList.add('armed'); b.textContent = label;
  setTimeout(() => { if (b.isConnected && b.dataset.armed) { delete b.dataset.armed; b.classList.remove('armed'); b.innerHTML = b.dataset.old; } }, 4000);
}

// ---- lapisan layar (formulir dan halaman) supaya tombol Back menutup yang paling atas ----
const stack = []; let sheetOpen = false;
export function initNav() {
  try { history.replaceState({ o: 0 }, ''); } catch (e) { /* diabaikan */ }
  window.addEventListener('popstate', () => {
    const top = stack.pop();
    if (top === 'sheet') hideSheet();
    else if (top === 'page') { U.page = null; rerender(); }
  });
}
const pushLayer = k => { stack.push(k); try { history.pushState({ o: stack.length }, ''); } catch (e) { /* diabaikan */ } };
export function openSheet(title, body) {
  const sh = $('#sheet');
  sh.innerHTML = `<div class="tb"><span class="t">${esc(title)}</span><button type="button" class="tbtn" data-act="sheet-close" aria-label="Tutup">×</button></div><div class="sb">${body}</div>`;
  sh.hidden = false; $('#scrim').hidden = false; document.body.classList.add('lock');
  sh.querySelector('.sb').scrollTop = 0;
  if (!sheetOpen) { sheetOpen = true; pushLayer('sheet'); }
  return sh;
}
function hideSheet() { sheetOpen = false; const sh = $('#sheet'); sh.hidden = true; sh.innerHTML = ''; ['type', 'dir', 'edit', 'kind', 'id', 'rtype', 'dkind'].forEach(k => { delete sh.dataset[k]; }); $('#scrim').hidden = true; document.body.classList.remove('lock'); }
export function closeSheet() { if (!sheetOpen) return; if (stack.includes('sheet')) { try { history.back(); return; } catch (e) { /* lanjut */ } } hideSheet(); }
export const isSheetOpen = () => sheetOpen;
// Fokus otomatis ke kolom pertama sesaat setelah formulir terbuka, kecuali pengguna sudah pindah ke kolom lain di formulir.
export function autoFocus(id) {
  setTimeout(() => { const el = $('#' + id), sh = $('#sheet'); if (el && !sh.contains(document.activeElement)) el.focus(); }, 60);
}
export function openPage(name) {
  const had = stack.includes('page');
  U.page = name;
  if (!had) pushLayer('page');
  window.scrollTo(0, 0); rerender();
}
export function leavePage() {
  if (!U.page) return;
  U.page = null;
  if (stack.includes('page')) { try { history.back(); } catch (e) { /* diabaikan */ } }
  rerender();
}

// Gambar ulang tanpa merusak isian yang sedang diketik.
export function keepFocus(fn) {
  const a = document.activeElement, view = $('#view');
  const keep = a && a.id && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && view.contains(a) ? { id: a.id, v: a.value, s: a.selectionStart, e: a.selectionEnd } : null;
  fn();
  if (keep) {
    const el = document.getElementById(keep.id);
    if (el) { if (el.value !== keep.v) el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.s, keep.e); } catch (e) { /* tipe isian tanpa seleksi */ } }
  }
}
