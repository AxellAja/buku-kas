// Beranda: saldo, catat cepat, pengingat, dompet, transaksi terbaru.
import { $, esc, today, rp, short, ymOf, addDays, dlabel, dshort } from './util.js';
import * as store from './store.js';
import { balances, netWorth, monthStats, dueList, debtDueList, budgetStatus, lowBalances, backupDue } from './calc.js';
import { parseQuick } from './parse.js';
import { lcdSVG } from './lcd.js';
import { makeDemo } from './demo.js';
import { U, win, tbtn, txRow, tag, walletOptions, defaultWallet, toast, rerender } from './ui.js';
import { remRow } from './view-plan.js';
import { ENV } from './env.js';

const TIPS = [
  'Catat sebelum lupa. Ketik "kopi 18rb" di kolom Catat cepat, nominal dan kategorinya dibaca otomatis.',
  'Aturan 50/30/20: kira-kira 50% kebutuhan, 30% keinginan, 20% tabungan. Pakai sebagai titik awal saja.',
  'Dana darurat idealnya 3 sampai 6 kali pengeluaran bulanan. Mulai dari satu bulan dulu.',
  'Bayar dirimu sendiri lebih dulu. Atur Nabung otomatis di tab Rencana supaya tabungan jalan tanpa diingat.',
  'Tombol mata di pojok kanan atas menyembunyikan semua angka saat ada orang di sebelahmu.',
  'Simpan cadangan sebulan sekali. Data hanya ada di perangkat ini, jadi ganti HP berarti harus memulihkan dari cadangan.',
  'Buka tab Laporan di akhir bulan. Kategori terbesar biasanya tempat berhemat yang paling mudah.',
  'Pasang Buku Kas ke layar utama supaya terbuka seperti aplikasi biasa dan datanya lebih awet.'
];
const WGL = { Tunai: '$', Bank: 'B', 'E-wallet': 'E' };

// ---------- catat cepat ----------
const Q = { text: '', cat: '', wal: '', type: '' };
function quickParse() {
  const s = store.state(), r = parseQuick(Q.text, s.wallets, Q.type || undefined);
  if (!r) return null;
  const cats = store.catList(s, r.type);
  if (Q.cat && cats.includes(Q.cat)) r.cat = Q.cat;
  r.walletId = Q.wal && s.wallets.some(w => w.id === Q.wal) ? Q.wal : (r.wallet || defaultWallet(s));
  r.date = r.yesterday ? addDays(today(), -1) : today();
  return r;
}
function qMeta(r) {
  const s = store.state(), cats = store.catList(s, r.type);
  return `<button type="button" class="pill ${r.type}" data-act="q-type" aria-label="Jenis: ${r.type === 'in' ? 'masuk' : 'keluar'}. Ketuk untuk mengubah">${r.type === 'in' ? 'Masuk' : 'Keluar'}</button>
    <b class="num" id="qAmt">${rp(r.amount)}</b>
    <select id="qCat" data-chg="q-cat" aria-label="Kategori">${cats.map(c => `<option${c === r.cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <select id="qWal" data-chg="q-wal" aria-label="Dompet">${walletOptions(s, r.walletId)}</select>
    <span class="qd">${esc(dlabel(r.date))}</span>`;
}
function qHint(r) {
  if (!Q.text.trim()) {
    return 'Contoh: ' + ['kopi 18rb', 'gaji +7,5jt', 'bensin 30rb kemarin'].map(x => `<button type="button" data-act="q-ex" data-v="${esc(x)}">${esc(x)}</button>`).join(' · ');
  }
  if (!r) return 'Tambahkan nominalnya, misalnya 25rb atau 1,5jt.';
  if (r.scaled) return `"${(r.amount / 1000)}" dibaca ${rp(r.amount)}. Tulis ${r.amount / 1000}jt atau ${r.amount / 1000}.000.000 kalau maksudnya lebih besar.`;
  return 'Cek kategori dan dompet, lalu tekan Catat.';
}
function updateQuick() {
  const meta = $('#qMeta'); if (!meta) return;
  const r = quickParse();
  meta.innerHTML = r ? qMeta(r) : '';
  $('#qHint').innerHTML = qHint(r);
  $('#qBtn').disabled = !r;
}
function quickSave() {
  const s = store.state();
  if (!s.wallets.length) { toast('Tambah dompet dulu.'); return; }
  const r = quickParse(), box = $('#qText');
  if (!r) { toast('Tulis nominalnya, misalnya "kopi 18rb".'); if (box) box.focus(); return; }
  Q.text = ''; Q.cat = ''; Q.wal = ''; Q.type = '';
  if (box) box.value = ''; // dikosongkan dulu supaya gambar ulang tidak memulihkan ketikan lama
  store.setLastWallet(r.walletId);
  const ids = store.addTx({ type: r.type, amount: r.amount, wallet: r.walletId, cat: r.cat, date: r.date, note: r.note });
  toast('Tercatat: ' + (r.type === 'in' ? '+' : '−') + rp(r.amount) + (ids.length > 1 ? ' + tabungan otomatis' : ''));
  if (box) box.focus();
}

// ---------- pengingat ----------
function reminders(s, td) {
  const rows = [], ver = store.version();
  for (const x of dueList(s, td, 7)) rows.push(remRow(x.r, td));
  for (const x of debtDueList(s, td, 7)) {
    const utang = x.d.kind === 'utang', late = x.days < 0;
    rows.push(`<div class="rem"><span class="m"><b>${utang ? 'Utang ke ' : 'Piutang dari '}${esc(x.d.person)}${late ? tag('Terlambat', 'bad') : x.days === 0 ? tag('Hari ini', 'warn') : ''}</b><small>Sisa ${rp(x.info.left)} · jatuh tempo ${esc(dshort(x.d.due))}</small></span><button type="button" class="btn sm" data-act="d-open" data-id="${esc(x.d.id)}">Lihat</button></div>`);
  }
  for (const { w, bal } of lowBalances(s, s.settings.lowAt)) {
    rows.push(`<div class="rem"><span class="m"><b>${esc(w.name)}${tag('Menipis', 'warn')}</b><small>Saldo ${rp(bal)}, di bawah batas ${rp(+s.settings.lowAt)}</small></span><button type="button" class="btn sm" data-act="w-edit" data-id="${esc(w.id)}">Lihat</button></div>`);
  }
  for (const r of budgetStatus(s, ymOf(td), ver, td).rows.filter(r => r.pct >= 0.8)) {
    rows.push(`<div class="rem"><span class="m"><b>${esc(r.cat)}${tag(r.pct >= 1 ? 'Lewat' : 'Hampir', r.pct >= 1 ? 'bad' : 'warn')}</b><small>${Math.round(r.pct * 100)}% dari ${rp(r.limit)} terpakai</small></span><button type="button" class="btn sm" data-act="plan-go" data-v="budget">Lihat</button></div>`);
  }
  const bk = backupDue(s, td);
  if (!store.isDemo() && bk.due) {
    rows.push(`<div class="rem"><span class="m"><b>Cadangan data</b><small>${bk.days === null ? 'Belum pernah dicadangkan' : 'Terakhir ' + bk.days + ' hari lalu'}</small></span><button type="button" class="btn sm" data-act="backup-now">Cadangkan</button></div>`);
  }
  return rows.length ? win('Pengingat', rows.join('')) : '';
}

// ---------- tampilan ----------
function welcome() {
  return win('Selamat datang', `
    <p>Buku Kas mencatat uangmu langsung di perangkat ini. Tanpa akun, tanpa internet, dan tidak ada data yang dikirim ke mana pun.</p>
    <p style="margin-top:8px">Mulai dengan menambah dompet, yaitu tempat uangmu berada sekarang: tunai, rekening bank, atau e-wallet.</p>
    <div class="chips" style="margin:12px 0">${['Tunai', 'BCA', 'Mandiri', 'BRI', 'GoPay', 'DANA'].map(n => `<button type="button" class="btn sm" data-act="w-new" data-v="${n}">${n}</button>`).join('')}</div>
    <div class="actions"><button type="button" class="btn def" data-act="w-new">Tambah dompet</button><button type="button" class="btn" data-act="demo">Coba contoh</button></div>`) +
    win('Sudah punya cadangan?', '<p>Pulihkan dari berkas cadangan yang pernah kamu simpan.</p><div class="actions"><button type="button" class="btn" data-act="go" data-v="settings">Buka pengaturan</button></div>');
}

export function renderHome(s) {
  if (!s.wallets.length) return welcome();
  const td = today(), { bal } = balances(s), st = monthStats(s, ymOf(td), store.version()), nw = netWorth(s);
  const total = s.wallets.reduce((x, w) => x + (bal[w.id] || 0), 0);
  const lcd = lcdSVG(total, 11, 'Saldo dompet') || `<div class="num" style="font-size:24px;line-height:40px">${rp(total)}</div>`;
  const extra = s.goals.length || s.assets.length || s.debts.length;
  const sumWin = win('Saldo dompet', `
    <div class="lcd sunk"><div class="cap"><span>TOTAL</span><span>IDR</span></div>${lcd}</div>
    <div class="mini3">
      <div class="sunk"><span>Masuk bulan ini</span><b class="in-c">${short(st.in)}</b></div>
      <div class="sunk"><span>Keluar</span><b class="out-c">${short(st.out)}</b></div>
      <div class="sunk"><span>Ditabung</span><b class="save-c">${short(st.save)}</b></div>
    </div>
    ${extra ? `<div class="nw sunk"><span>Kekayaan bersih</span><b class="num">${rp(nw.total)}</b></div>` : ''}`);
  const quick = win('Catat cepat', `
    <div class="qrow"><input id="qText" type="text" enterkeyhint="done" autocomplete="off" autocapitalize="sentences" placeholder="makan siang 25rb" value="${esc(Q.text)}" aria-label="Catat cepat"><button type="button" class="btn def" id="qBtn" data-act="q-save"${quickParse() ? '' : ' disabled'}>Catat</button></div>
    <div class="qmeta" id="qMeta">${(() => { const r = quickParse(); return r ? qMeta(r) : ''; })()}</div>
    <p class="qh" id="qHint">${qHint(quickParse())}</p>`);
  const wallets = win('Dompet', `<div class="lv sunk">${s.wallets.map(w => `<button type="button" class="row" data-act="w-edit" data-id="${esc(w.id)}"><span class="gl">${WGL[w.type] || '$'}</span><span class="m"><b>${esc(w.name)}</b><small>${w.checked ? 'Cocok ' + esc(dshort(w.checked)) : esc(w.type || 'Tunai')}</small></span><span class="num ${(bal[w.id] || 0) < 0 ? 'out-c' : ''}">${rp(bal[w.id] || 0)}</span></button>`).join('')}<button type="button" class="row add" data-act="w-new">+ Tambah dompet</button></div>`);
  const recent = s.tx.slice(0, 5);
  const last = win('Terbaru', recent.length ? `<div class="lv sunk">${recent.map(t => txRow(t, s, true)).join('')}</div>` : '<div class="empty">Belum ada transaksi.<br>Ketik di kolom Catat cepat atau tekan tombol Catat.</div>',
    { tools: recent.length ? tbtn('Semua', 'tab', 'data-v="hist"') : '' });
  const doy = Math.floor((new Date() - new Date(new Date().getFullYear(), 0, 0)) / 864e5);
  const tips = ENV.native ? TIPS.slice(0, -1) : TIPS; // tip terakhir ajakan pasang ke layar utama, tidak relevan di aplikasi Android
  return sumWin + quick + reminders(s, td) + wallets + last + win('Tip hari ini', `<p style="font-size:13px">${esc(tips[doy % tips.length])}</p>`);
}

export const acts = {
  'q-save': () => quickSave(),
  'q-ex': el => { Q.text = el.dataset.v; const i = $('#qText'); if (i) { i.value = Q.text; i.focus(); } updateQuick(); },
  'q-type': () => { const r = quickParse(); if (!r) return; Q.type = r.type === 'in' ? 'out' : 'in'; Q.cat = ''; updateQuick(); },
  'demo': () => { store.enterDemo(makeDemo()); U.tab = 'home'; window.scrollTo(0, 0); rerender(); },
  'demo-exit': () => { store.exitDemo(); U.tab = 'home'; U.page = null; rerender(); }
};
export const chg = {
  'q-cat': el => { Q.cat = el.value; },
  'q-wal': el => { Q.wal = el.value; }
};
export const inp = {
  qText: el => { Q.text = el.value; if (!Q.text.trim()) { Q.cat = ''; Q.wal = ''; Q.type = ''; } updateQuick(); }
};
export const enter = { qText: () => quickSave() };
