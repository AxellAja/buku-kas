// Formulir inti: transaksi, dompet, target tabungan.
import { $, esc, today, rp, addMonthsClamp, dshort } from './util.js';
import * as store from './store.js';
import { balances } from './calc.js';
import { reconcile } from './reconcile.js';
import { APPS, appsFor } from './apps.js';
import { openApp } from './native.js';
import { ENV } from './env.js';
import { openSheet, closeSheet, toast, arm, moneyVal, showErr, walletOptions, defaultWallet, seg, amtField, autoFocus } from './ui.js';
import { openDebtDetail } from './sheets-plan.js';

const state = store.state;
const TYPES = [['out', 'Keluar'], ['in', 'Masuk'], ['transfer', 'Pindah'], ['save', 'Tabung']];

// ---------- transaksi ----------
function collect() {
  const g = id => { const e = $('#' + id); return e ? e.value : undefined; };
  return { wallet: g('fWallet'), to: g('fTo'), goal: g('fGoal'), cat: g('fCat'), dir: $('#sheet').dataset.dir === '-1' ? -1 : 1 };
}
function dynHTML(type, v) {
  const s = state();
  if (type === 'out' || type === 'in') {
    const cats = store.catList(s, type);
    if (v.cat && v.cat !== '__new' && !cats.includes(v.cat)) cats.splice(cats.length - 1, 0, v.cat);
    const cat = cats.includes(v.cat) ? v.cat : 'Lainnya';
    return `<label class="field"><span class="lab">Dompet</span><select id="fWallet">${walletOptions(s, v.wallet)}</select></label>
      <label class="field"><span class="lab">Kategori</span><select id="fCat" data-chg="f-cat">${cats.map(c => `<option${c === cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}<option value="__new">+ Kategori baru...</option></select></label>
      <label class="field" id="fNewWrap" hidden><span class="lab">Nama kategori baru</span><input id="fNewCat" type="text" maxlength="24" autocomplete="off"></label>`;
  }
  if (type === 'transfer') {
    return `<div class="grid2"><label class="field"><span class="lab">Dari</span><select id="fWallet" data-chg="f-from">${walletOptions(s, v.wallet)}</select></label>
      <label class="field"><span class="lab">Ke</span><select id="fTo">${walletOptions(s, v.to, v.wallet)}</select></label></div>` +
      (s.wallets.length < 2 ? '<p class="err">Kamu perlu minimal dua dompet untuk memindahkan uang.</p>' : '');
  }
  return (s.goals.length ? '' : '<p class="err">Buat target tabungan dulu di tab Rencana.</p>') +
    `<div id="fDirWrap">${seg([['1', 'Setor'], ['-1', 'Tarik']], String(v.dir), 'f-dir')}</div>
    <div class="grid2"><label class="field"><span class="lab">Target</span><select id="fGoal">${s.goals.map(g => `<option value="${esc(g.id)}"${g.id === v.goal ? ' selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>
    <label class="field"><span class="lab">${v.dir === -1 ? 'Ke dompet' : 'Dari dompet'}</span><select id="fWallet">${walletOptions(s, v.wallet)}</select></label></div>`;
}
export function openTx(o = {}) {
  const s = state();
  if (!s.wallets.length) { toast('Tambah dompet dulu.'); return; }
  const ed = o.id ? s.tx.find(t => t.id === o.id) : null;
  if (ed && ed.type === 'debt') { openDebtDetail(ed.debt); return; }
  const type = ed ? ed.type : (o.type || 'out');
  const v = ed ? { wallet: ed.wallet, to: ed.toWallet, goal: ed.goal, cat: ed.cat, dir: ed.dir === -1 ? -1 : 1 }
    : { wallet: o.wallet || defaultWallet(s), to: '', goal: o.goal || (s.goals[0] && s.goals[0].id) || '', cat: o.cat || '', dir: o.dir || 1 };
  const kids = ed ? store.childrenOf(ed.id).length : 0;
  const sh = openSheet(ed ? 'Ubah transaksi' : 'Catat transaksi', `
    <div id="fTypeWrap">${seg(TYPES, type, 'f-type')}</div>
    ${amtField('fAmt', 'Nominal', ed ? ed.amount : o.amount)}
    <div id="fDyn">${dynHTML(type, v)}</div>
    <div class="grid2"><label class="field"><span class="lab">Tanggal</span><input id="fDate" type="date" value="${esc(ed ? ed.date : (o.date || today()))}"></label>
    <label class="field"><span class="lab">Catatan</span><input id="fNote" type="text" maxlength="80" autocomplete="off" placeholder="Opsional" value="${esc(ed ? (ed.note || '') : (o.note || ''))}"></label></div>
    <p class="err" id="fErr" role="alert" hidden></p>
    <div class="actions">${ed ? '<button type="button" class="btn danger" data-act="f-del">Hapus</button>' : ''}<button type="button" class="btn def" data-act="f-save">Simpan</button></div>
    ${kids ? `<p class="hint" style="margin-top:8px">Menghapus transaksi ini juga menghapus ${kids} setoran otomatis yang menempel padanya.</p>` : ''}`);
  sh.dataset.type = type; sh.dataset.dir = String(v.dir); sh.dataset.edit = ed ? ed.id : '';
  if (!ed && !o.amount) autoFocus('fAmt');
}
function submitTx() {
  const sh = $('#sheet'), s = state(), type = sh.dataset.type, edId = sh.dataset.edit;
  const amount = moneyVal($('#fAmt')), date = $('#fDate').value, note = $('#fNote').value.trim();
  if (!amount) return showErr('Isi nominalnya dulu.');
  if (!date) return showErr('Pilih tanggal.');
  const wallet = $('#fWallet') ? $('#fWallet').value : '';
  if (!wallet || !s.wallets.some(w => w.id === wallet)) return showErr('Pilih dompet.');
  const o = { type, amount, wallet, date, note };
  if (type === 'in' || type === 'out') {
    let cat = $('#fCat').value;
    if (cat === '__new') { cat = store.addCat(type, $('#fNewCat').value); if (!cat) return showErr('Tulis nama kategori barunya.'); }
    o.cat = cat;
  } else if (type === 'transfer') {
    const to = $('#fTo') ? $('#fTo').value : '';
    if (!to || to === wallet) return showErr('Pilih dua dompet yang berbeda.');
    o.toWallet = to;
  } else {
    const goal = $('#fGoal') ? $('#fGoal').value : '', dir = sh.dataset.dir === '-1' ? -1 : 1;
    if (!goal || !s.goals.some(g => g.id === goal)) return showErr('Pilih target tabungan.');
    if (dir === -1) {
      let have = balances(s).gs[goal] || 0;
      const old = edId ? s.tx.find(t => t.id === edId) : null;
      if (old && old.type === 'save' && old.goal === goal) have -= (+old.amount || 0) * (old.dir === -1 ? -1 : 1);
      if (amount > have) return showErr('Jumlah melebihi isi target (' + rp(have) + ').');
    }
    o.goal = goal; o.dir = dir;
  }
  store.setLastWallet(wallet);
  if (edId) { store.replaceTx(edId, o); closeSheet(); toast('Perubahan disimpan'); return; }
  const ids = store.addTx(o);
  closeSheet(); toast('Tercatat: ' + rp(amount) + (ids.length > 1 ? ' + tabungan otomatis' : ''));
}

// ---------- dompet ----------
const WPRE = [['Tunai', 'Tunai'], ['BCA', 'Bank'], ['Mandiri', 'Bank'], ['BRI', 'Bank'], ['BNI', 'Bank'], ['Jago', 'Bank'], ['GoPay', 'E-wallet'], ['OVO', 'E-wallet'], ['DANA', 'E-wallet'], ['ShopeePay', 'E-wallet']];
const KINDS = [['Tunai', 'Tunai'], ['Bank', 'Bank'], ['E-wallet', 'E-wallet']];
export function openWallet(id, preset) {
  const s = state(), w = id ? s.wallets.find(x => x.id === id) : null;
  const kind = w ? (w.type || 'Tunai') : ((WPRE.find(p => p[0] === preset) || [0, 'Tunai'])[1]);
  const saldo = w ? (balances(s).bal[w.id] || 0) : 0;
  const sh = openSheet(w ? 'Ubah dompet' : 'Tambah dompet', `
    ${w ? `<div class="kv"><span>Saldo sekarang${w.checked ? `<br><small class="dim">Dicocokkan ${esc(dshort(w.checked))}</small>` : ''}</span><span class="num${saldo < 0 ? ' out-c' : ''}">${rp(saldo)}</span></div>
    <div class="actions" style="margin:6px 0 14px"><button type="button" class="btn" data-act="w-check">Cocokkan saldo</button></div>` : ''}
    ${w ? '' : `<div class="field"><span class="lab">Pilih cepat</span><div class="chips">${WPRE.map(p => `<button type="button" class="btn sm" data-act="w-pre" data-v="${p[0]}">${p[0]}</button>`).join('')}</div></div>`}
    <label class="field"><span class="lab">Nama dompet</span><input id="wName" type="text" maxlength="24" autocomplete="off" placeholder="Misalnya BCA utama" value="${esc(w ? w.name : (preset || ''))}"></label>
    <div class="field"><span class="lab">Jenis</span><div id="wKind">${seg(KINDS, kind, 'w-kind')}</div></div>
    ${amtField('wStart', w ? 'Saldo awal' : 'Saldo saat ini', w ? w.start : 0)}
    ${w ? '<p class="hint">Saldo awal adalah titik mulai. Transaksi dihitung di atasnya.</p>' : ''}
    <p class="err" id="fErr" role="alert" hidden></p>
    <div class="actions">${w ? '<button type="button" class="btn danger" data-act="w-del">Hapus</button>' : ''}<button type="button" class="btn def" data-act="w-save">Simpan</button></div>`);
  sh.dataset.edit = w ? w.id : ''; sh.dataset.kind = kind;
  if (!w && !preset) autoFocus('wName');
}
function submitWallet() {
  const sh = $('#sheet'), name = $('#wName').value.trim();
  if (!name) return showErr('Beri nama dompetnya.');
  const w = { name, type: sh.dataset.kind || 'Tunai', start: moneyVal($('#wStart')) };
  if (sh.dataset.edit) w.id = sh.dataset.edit;
  const editing = !!w.id;
  store.saveWallet(w);
  if (!store.state().settings.onboarded) store.setSettings({ onboarded: true });
  closeSheet(); toast(editing ? 'Dompet diperbarui' : 'Dompet ditambahkan');
}
function deleteWallet(el) {
  const id = $('#sheet').dataset.edit, n = store.walletUsage(id);
  if (n) return showErr('Dompet ini dipakai di ' + n + ' transaksi atau tagihan. Hapus atau pindahkan dulu.');
  arm(el, () => { store.deleteWallet(id); closeSheet(); toast('Dompet dihapus'); });
}

// ---------- cocokkan saldo ----------
const isCash = w => (w.type || 'Tunai') === 'Tunai';
const HOW = {
  Tunai: 'Hitung uang tunaimu, lalu ketik jumlahnya di bawah.',
  Bank: 'Lihat saldo di aplikasi bank atau buku tabunganmu, lalu ketik angkanya di bawah.',
  'E-wallet': 'Lihat saldo di aplikasinya, lalu ketik angkanya di bawah.'
};
// Membandingkan saldo asli (dilihat di aplikasi e-wallet atau bank) dengan saldo menurut Buku Kas. actual = isian awal.
export function openReconcile(id, actual) {
  const s = state(), w = s.wallets.find(x => x.id === id);
  if (!w) return;
  const cash = isCash(w), apps = ENV.native ? appsFor(w) : [];
  const sh = openSheet('Cocokkan saldo', `
    <div class="kv"><span>Dompet</span><span>${esc(w.name)}</span></div>
    <div class="kv"><span>Saldo di Buku Kas</span><span class="num">${rp(balances(s).bal[w.id] || 0)}</span></div>
    <p class="hint" style="margin:10px 0">${apps.length ? 'Buka aplikasinya, lihat saldo, lalu kembali ke sini dan ketik angkanya.' : HOW[w.type] || HOW.Tunai}</p>
    ${apps.length ? `<div class="field"><span class="lab">Cek saldo asli</span><div class="chips">${apps.map(a => `<button type="button" class="btn sm" data-act="rc-open" data-v="${a.id}">Buka ${esc(a.name)}</button>`).join('')}</div></div>` : ''}
    ${amtField('rcAmt', cash ? 'Uang yang ada' : 'Saldo di aplikasi', actual)}
    <div aria-live="polite"><p class="note" id="rcOut" hidden></p></div>
    <p class="err" id="fErr" role="alert" hidden></p>
    <div class="actions"><button type="button" class="btn def" data-act="rc-save">Catat penyesuaian</button></div>
    <p class="hint" style="margin-top:8px">Selisih dicatat sebagai transaksi Penyesuaian dan bisa diurungkan.</p>`);
  sh.dataset.edit = w.id;
  // bila ada tombol aplikasi, papan ketik tidak dimunculkan dulu supaya tombolnya terlihat
  if (actual !== undefined) showDiff(); else if (!apps.length) autoFocus('rcAmt');
}
async function openMoneyApp(id) {
  const a = APPS.find(x => x.id === id);
  if (!a) return;
  const r = await openApp(a.pkgs);
  if (!r.ok) toast(a.name + (r.reason === 'notfound' ? ' belum terpasang di ponsel ini' : ' belum bisa dibuka dari sini'));
}
function showDiff() {
  const s = state(), w = s.wallets.find(x => x.id === $('#sheet').dataset.edit), out = $('#rcOut');
  if (!w || !out) return;
  const typed = $('#rcAmt').value.trim(), diff = typed ? reconcile(s, w.id, moneyVal($('#rcAmt'))).diff : 0;
  out.hidden = !typed;
  out.textContent = !typed ? '' : !diff ? 'Cocok, tidak ada selisih'
    : 'Selisih ' + rp(Math.abs(diff)) + ', ' + (isCash(w) ? 'uang yang ada' : 'saldo di aplikasi') + (diff > 0 ? ' lebih banyak' : ' lebih sedikit');
  $('#sheet [data-act="rc-save"]').textContent = typed && !diff ? 'Tandai cocok' : 'Catat penyesuaian';
}
function submitReconcile() {
  const s = state(), w = s.wallets.find(x => x.id === $('#sheet').dataset.edit);
  if (!w) return;
  if (!$('#rcAmt').value.trim()) return showErr(isCash(w) ? 'Isi jumlah uang yang ada.' : 'Isi saldo di aplikasi.');
  const { diff } = reconcile(s, w.id, moneyVal($('#rcAmt'))), name = w.name, r = store.applyReconcile(w.id, diff);
  closeSheet();
  if (!diff) { toast('Saldo ' + name + ' sudah cocok'); return; }
  toast('Saldo ' + name + ' disesuaikan: ' + (diff > 0 ? '+' : '−') + rp(Math.abs(diff)), { undo: r.undo, hint: 'Urungkan penyesuaian saldo' });
}

// ---------- target tabungan ----------
export function openGoal(id, preset) {
  const s = state(), g = id ? s.goals.find(x => x.id === id) : null;
  const saved = g ? (balances(s).gs[g.id] || 0) : 0;
  const sh = openSheet(g ? 'Ubah target' : 'Target baru', `
    <label class="field"><span class="lab">Nama target</span><input id="gName" type="text" maxlength="30" autocomplete="off" placeholder="Misalnya Dana darurat" value="${esc(g ? g.name : (preset || ''))}"></label>
    ${amtField('gTarget', 'Jumlah yang dituju', g ? g.target : 0)}
    <div class="grid2"><label class="field"><span class="lab">Tenggat (opsional)</span><input id="gDl" type="date" value="${esc(g ? (g.deadline || '') : '')}"></label>
    ${amtField('gStart', 'Sudah terkumpul', g ? g.start : 0, true)}</div>
    <div class="field"><span class="lab">Tenggat cepat</span><div class="chips">${[[6, '6 bulan'], [12, '1 tahun'], [24, '2 tahun'], [60, '5 tahun']].map(x => `<button type="button" class="btn sm" data-act="g-dl" data-v="${x[0]}">${x[1]}</button>`).join('')}<button type="button" class="btn sm" data-act="g-dl" data-v="0">Tanpa</button></div></div>
    <p class="err" id="fErr" role="alert" hidden></p>
    <div class="actions">${g ? '<button type="button" class="btn danger" data-act="g-del">Hapus</button>' : ''}<button type="button" class="btn def" data-act="g-save">Simpan</button></div>
    ${g && saved ? `<p class="hint" style="margin-top:8px">Menghapus target mengembalikan ${rp(saved)} ke dompet asal.</p>` : ''}`);
  sh.dataset.edit = g ? g.id : '';
  if (!g && !preset) autoFocus('gName');
}
function submitGoal() {
  const sh = $('#sheet'), name = $('#gName').value.trim(), target = moneyVal($('#gTarget'));
  if (!name) return showErr('Beri nama targetnya.');
  if (!target) return showErr('Isi jumlah yang dituju.');
  const g = { name, target, start: moneyVal($('#gStart')), deadline: $('#gDl').value || '' };
  if (sh.dataset.edit) g.id = sh.dataset.edit;
  const editing = !!g.id;
  store.saveGoal(g); closeSheet(); toast(editing ? 'Target diperbarui' : 'Target dibuat');
}

export const acts = {
  'tx-new': () => openTx(),
  'tx-edit': el => openTx({ id: el.dataset.id }),
  'sheet-close': () => closeSheet(),
  'f-type': el => { const sh = $('#sheet'), v = collect(); sh.dataset.type = el.dataset.v; $('#fTypeWrap').innerHTML = seg(TYPES, el.dataset.v, 'f-type'); $('#fDyn').innerHTML = dynHTML(el.dataset.v, v); },
  'f-dir': el => { const sh = $('#sheet'), v = collect(); v.dir = +el.dataset.v; sh.dataset.dir = String(v.dir); $('#fDyn').innerHTML = dynHTML('save', v); },
  'f-save': () => submitTx(),
  'f-del': el => { const id = $('#sheet').dataset.edit; arm(el, () => { const r = store.deleteTx(id); closeSheet(); toast('Transaksi dihapus' + (r.extra ? ', ' + r.extra + ' setoran otomatis ikut terhapus' : ''), { undo: r.undo, hint: 'Urungkan hapus transaksi' }); }); },
  'w-new': el => openWallet(null, el.dataset.v),
  'w-edit': el => openWallet(el.dataset.id),
  'w-pre': el => { const p = WPRE.find(x => x[0] === el.dataset.v), sh = $('#sheet'); $('#wName').value = el.dataset.v; if (p) { sh.dataset.kind = p[1]; $('#wKind').innerHTML = seg(KINDS, p[1], 'w-kind'); } },
  'w-kind': el => { $('#sheet').dataset.kind = el.dataset.v; $('#wKind').innerHTML = seg(KINDS, el.dataset.v, 'w-kind'); },
  'w-save': () => submitWallet(),
  'w-del': el => deleteWallet(el),
  'w-check': () => openReconcile($('#sheet').dataset.edit),
  'rc-save': () => submitReconcile(),
  'rc-open': el => openMoneyApp(el.dataset.v),
  'g-new': el => openGoal(null, el.dataset.v),
  'g-edit': el => openGoal(el.dataset.id),
  'g-dl': el => { const n = +el.dataset.v; $('#gDl').value = n ? addMonthsClamp(today(), n) : ''; },
  'g-save': () => submitGoal(),
  'g-del': el => { const id = $('#sheet').dataset.edit; arm(el, () => { const g = state().goals.find(x => x.id === id), r = store.deleteGoal(id); closeSheet(); toast('Target ' + (g ? g.name + ' ' : '') + 'dihapus' + (r.extra ? ', ' + r.extra + ' catatan tabungan ikut terhapus' : ''), { undo: r.undo, hint: 'Urungkan hapus target' }); }); }
};
export const inp = { rcAmt: () => showDiff() };
export const chg = {
  'f-cat': el => { const w = $('#fNewWrap'); w.hidden = el.value !== '__new'; if (!w.hidden) $('#fNewCat').focus(); },
  'f-from': () => { if ($('#sheet').dataset.type === 'transfer') $('#fDyn').innerHTML = dynHTML('transfer', collect()); }
};
