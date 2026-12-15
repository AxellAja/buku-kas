// Halaman tambahan dari menu Mulai: utang piutang, aset, split bill.
import { $, esc, rp, today, dshort, dueText, grp } from './util.js';
import * as store from './store.js';
import { debtInfo, netWorth } from './calc.js';
import { lcdSVG } from './lcd.js';
import { U, win, tbtn, empty, walletOptions, defaultWallet, opts, moneyVal, amtField, toast, leavePage, openPage, rerender, showErr } from './ui.js';

const head = title => `<div class="page-h"><button type="button" class="btn" data-act="page-back" aria-label="Kembali">←</button><h2>${esc(title)}</h2></div>`;

// ---------- utang dan piutang ----------
function debtRow(x) {
  const d = x.d, utang = d.kind === 'utang', sub = [d.note, d.due && !x.i.done ? dueText(d.due) : ''].filter(Boolean).join(' · ');
  return `<button type="button" class="row" data-act="d-open" data-id="${esc(d.id)}"><span class="gl ${utang ? 'out' : 'in'}">${utang ? '−' : '+'}</span><span class="m"><b>${esc(d.person)}</b><small>${esc(sub)}</small></span><span class="rt"><span class="num ${x.i.done ? '' : utang ? 'out-c' : 'in-c'}">${rp(x.i.left)}</span>${x.i.paid && !x.i.done ? `<small>dari ${rp(d.amount)}</small>` : ''}</span></button>`;
}
function debtsPage(s) {
  const all = s.debts.map(d => ({ d, i: debtInfo(s, d) }));
  const open = all.filter(x => !x.i.done), done = all.filter(x => x.i.done);
  const pu = open.filter(x => x.d.kind === 'piutang'), ut = open.filter(x => x.d.kind === 'utang');
  const sum = a => a.reduce((t, x) => t + x.i.left, 0);
  const list = (a, msg) => a.length ? `<div class="lv sunk">${a.map(debtRow).join('')}</div>` : `<div class="empty">${msg}</div>`;
  return head('Utang dan piutang') +
    win('Ringkasan', `<div class="kv"><span>Orang berutang padamu</span><b class="num in-c">${rp(sum(pu))}</b></div><div class="kv"><span>Kamu berutang</span><b class="num out-c">${rp(sum(ut))}</b></div>`) +
    win('Piutang', list(pu, 'Tidak ada yang berutang padamu.'), { tools: tbtn('+ Catat', 'd-new', 'data-v="piutang"') }) +
    win('Utang', list(ut, 'Kamu tidak punya utang tercatat.'), { tools: tbtn('+ Catat', 'd-new', 'data-v="utang"') }) +
    (done.length ? win('Sudah lunas', `<div class="lv sunk">${done.slice(0, 10).map(debtRow).join('')}</div>${done.length > 10 ? `<p class="hint" style="margin-top:6px">${done.length - 10} catatan lunas lainnya disembunyikan.</p>` : ''}`) : '') +
    '<div class="note">Uang yang keluar masuk karena utang piutang mengubah saldo dompet, tetapi tidak dihitung sebagai pemasukan atau pengeluaran di laporan.</div>';
}

// ---------- aset dan kekayaan ----------
function assetsPage(s) {
  const nw = netWorth(s);
  const lcd = lcdSVG(nw.total, 11, 'Kekayaan bersih') || `<div class="num" style="font-size:24px;line-height:40px">${rp(nw.total)}</div>`;
  const kv = (l, v, cls = '') => `<div class="kv"><span>${l}</span><span class="num ${cls}">${v}</span></div>`;
  const cost = s.assets.reduce((t, a) => t + (+a.cost || 0), 0), val = nw.assets, gain = val - cost;
  const rows = s.assets.map(a => {
    const g = (+a.value || 0) - (+a.cost || 0), p = a.cost > 0 ? Math.round(g / a.cost * 100) : null;
    return `<button type="button" class="row" data-act="a-edit" data-id="${esc(a.id)}"><span class="gl">${esc((a.type || 'A')[0].toUpperCase())}</span><span class="m"><b>${esc(a.name)}</b><small>${esc(a.type || '')}${a.updated ? ' · diperbarui ' + esc(dshort(a.updated)) : ''}</small></span><span class="rt"><span class="num">${rp(a.value)}</span>${p === null ? '' : `<small class="${g >= 0 ? 'in-c' : 'out-c'}">${g >= 0 ? '+' : '−'}${Math.abs(p)}%</small>`}</span></button>`;
  }).join('');
  return head('Aset dan kekayaan') +
    win('Kekayaan bersih', `<div class="lcd sunk"><div class="cap"><span>NET WORTH</span><span>IDR</span></div>${lcd}</div>
      <div style="margin-top:8px">${kv('Saldo dompet', rp(nw.wallets))}${kv('Isi target tabungan', rp(nw.goals))}${kv('Aset', rp(nw.assets))}${kv('Piutang', '+' + rp(nw.piutang))}${kv('Utang', '−' + rp(nw.utang))}
      <div class="kv"><b>Total</b><b class="num">${rp(nw.total)}</b></div></div>`) +
    win('Aset', `<div class="lv sunk">${rows}<button type="button" class="row add" data-act="a-new">+ Tambah aset</button></div>` +
      (s.assets.length && cost > 0 ? `<div class="kv" style="margin-top:8px"><span>Untung atau rugi sejak beli</span><span class="num ${gain >= 0 ? 'in-c' : 'out-c'}">${gain >= 0 ? '+' : ''}${rp(gain)}</span></div>` : '') +
      '<p class="hint" style="margin-top:6px">Nilai aset diperbarui manual. Ketuk satu aset untuk mengubah nilainya.</p>');
}

// ---------- split bill ----------
const SP = { sub: 0, tax: '10', svc: '0', disc: 0, n: 2, names: [], note: '', cat: 'Makan & minum', wal: '' };
const pctNum = v => Math.min(100, Math.max(0, parseFloat(String(v).replace(',', '.')) || 0));
const ceilTo = (v, step) => Math.ceil(v / step - 1e-9) * step;
function spCalc() {
  // Diskon mengurangi subtotal lebih dulu. Pajak dihitung dari subtotal ditambah service, seperti struk restoran.
  const base = Math.max(0, SP.sub - SP.disc), svc = base * pctNum(SP.svc) / 100, tax = (base + svc) * pctNum(SP.tax) / 100;
  const total = Math.round(base + svc + tax), n = Math.max(2, SP.n), step = total / n >= 5000 ? 500 : 100;
  let share = ceilTo(total / n, step), mine = total - share * (n - 1);
  if (mine < 0) { share = Math.floor(total / n); mine = total - share * (n - 1); }
  return { base, svc: Math.round(svc), tax: Math.round(tax), total, n, share, mine, step };
}
function spResHTML() {
  const c = spCalc();
  if (!c.total) return '<span class="hint">Isi subtotal tagihan untuk melihat hitungannya.</span>';
  return `${c.svc ? `<div class="kv"><span>Service</span><span class="num">${rp(c.svc)}</span></div>` : ''}${c.tax ? `<div class="kv"><span>Pajak</span><span class="num">${rp(c.tax)}</span></div>` : ''}
    <div class="kv"><b>Total tagihan</b><b class="num">${rp(c.total)}</b></div>
    <span class="hint">Tiap teman bayar (${c.n - 1} orang)</span><div class="big num">${rp(c.share)}</div>
    <span class="hint">Bagianmu ${rp(c.mine)}. Dibulatkan ke atas Rp ${grp(c.step)} per teman supaya kamu tidak nombok.</span>`;
}
function spUpdate() { const r = $('#spRes'); if (r) r.innerHTML = spResHTML(); const b = $('#spSave'); if (b) b.disabled = !spCalc().total; }
function splitPage(s) {
  const names = [];
  for (let i = 0; i < SP.n - 1; i++) names.push(`<label class="field"><span class="lab">Teman ${i + 1}</span><input type="text" maxlength="30" autocomplete="off" data-inp="spName" data-i="${i}" placeholder="Nama (opsional)" value="${esc(SP.names[i] || '')}"></label>`);
  const cats = store.catList(s, 'out');
  if (!SP.wal || !s.wallets.some(w => w.id === SP.wal)) SP.wal = defaultWallet(s);
  return head('Split bill') +
    win('Hitung patungan', `
      <p class="hint" style="margin-bottom:10px">Kamu yang membayar semuanya ke kasir. Bagian teman dicatat sebagai piutang supaya tidak lupa menagih.</p>
      ${amtField('spSub', 'Subtotal tagihan', SP.sub)}
      <div class="grid2"><label class="field"><span class="lab">Pajak (%)</span><input id="spTax" inputmode="decimal" autocomplete="off" value="${esc(SP.tax)}"></label>
      <label class="field"><span class="lab">Service (%)</span><input id="spSvc" inputmode="decimal" autocomplete="off" value="${esc(SP.svc)}"></label></div>
      ${amtField('spDisc', 'Diskon atau voucher', SP.disc, true)}
      <div class="field"><span class="lab">Jumlah orang, termasuk kamu</span><div class="stepper"><button type="button" class="btn" data-act="sp-n" data-v="-1" aria-label="Kurangi orang"${SP.n <= 2 ? ' disabled' : ''}>−</button><b class="num" aria-live="polite">${SP.n}</b><button type="button" class="btn" data-act="sp-n" data-v="1" aria-label="Tambah orang"${SP.n >= 20 ? ' disabled' : ''}>+</button></div></div>
      <div class="res sunk" id="spRes" aria-live="polite">${spResHTML()}</div>`) +
    win('Catat ke buku kas', `
      ${names.join('')}
      <div class="grid2"><label class="field"><span class="lab">Bayar dari</span><select id="spWal" data-chg="sp-wal">${walletOptions(s, SP.wal)}</select></label>
      <label class="field"><span class="lab">Kategori bagianmu</span><select id="spCat" data-chg="sp-cat">${cats.map(c => `<option${c === SP.cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label></div>
      <label class="field"><span class="lab">Catatan</span><input id="spNote" type="text" maxlength="60" autocomplete="off" placeholder="Misalnya Makan malam kantor" value="${esc(SP.note)}"></label>
      <p class="err" id="fErr" role="alert" hidden></p>
      <div class="actions"><button type="button" class="btn def" id="spSave" data-act="sp-save"${spCalc().total ? '' : ' disabled'}>Catat patungan</button></div>`);
}
function spSave() {
  const s = store.state(), c = spCalc();
  if (!s.wallets.length) return showErr('Tambah dompet dulu.');
  if (!c.total) return showErr('Isi subtotal tagihan dulu.');
  if (!s.wallets.some(w => w.id === SP.wal)) return showErr('Pilih dompet.');
  const people = [];
  for (let i = 0; i < c.n - 1; i++) if (c.share > 0) people.push({ name: (SP.names[i] || '').trim() || 'Teman ' + (i + 1), amount: c.share });
  store.setLastWallet(SP.wal);
  store.addSplit({ wallet: SP.wal, date: today(), cat: SP.cat, note: SP.note.trim() || 'Patungan', myShare: c.mine, people });
  toast('Patungan tercatat: ' + people.length + ' piutang baru');
  Object.assign(SP, { sub: 0, disc: 0, n: 2, names: [], note: '' });
  openPage('debts');
}

export function renderPage(name, s) {
  return name === 'debts' ? debtsPage(s) : name === 'assets' ? assetsPage(s) : name === 'split' ? splitPage(s) : '';
}

export const acts = {
  'page-back': () => leavePage(),
  'sp-n': el => { SP.n = Math.min(20, Math.max(2, SP.n + (+el.dataset.v))); rerender(); },
  'sp-save': () => spSave()
};
export const chg = {
  'sp-wal': el => { SP.wal = el.value; },
  'sp-cat': el => { SP.cat = el.value; }
};
export const inp = {
  spSub: el => { SP.sub = moneyVal(el); spUpdate(); },
  spDisc: el => { SP.disc = moneyVal(el); spUpdate(); },
  spTax: el => { SP.tax = el.value; spUpdate(); },
  spSvc: el => { SP.svc = el.value; spUpdate(); },
  spNote: el => { SP.note = el.value; },
  spName: el => { SP.names[+el.dataset.i] = el.value; }
};
