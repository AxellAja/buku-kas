// Formulir rencana: anggaran, tagihan berulang, utang piutang, aset.
import { $, $$, esc, today, rp, grp, ymOf, dueText, dshort, addDays } from './util.js';
import * as store from './store.js';
import { avgByCat, debtInfo } from './calc.js';
import { openSheet, closeSheet, toast, arm, moneyVal, moneyAttr, showErr, seg, prog, isSheetOpen, walletOptions, defaultWallet, opts, amtField } from './ui.js';

const state = store.state;

// ---------- anggaran ----------
export function openBudget() {
  const s = state(), cats = store.catList(s, 'out');
  openSheet('Atur anggaran bulanan', `
    <p class="hint" style="margin-bottom:10px">Isi batas per bulan untuk kategori yang ingin dipantau. Kosongkan kalau tidak perlu.</p>
    ${cats.map(c => `<label class="field"><span class="lab">${esc(c)}</span><div class="amt sunk sm"><i>Rp</i><input class="bi" data-cat="${esc(c)}" data-money inputmode="numeric" autocomplete="off" placeholder="0" value="${moneyAttr(s.budgets[c] || 0)}"></div></label>`).join('')}
    <div class="actions"><button type="button" class="btn" data-act="b-fill">Isi dari rata-rata</button><button type="button" class="btn def" data-act="b-save">Simpan</button></div>
    <p class="hint" style="margin-top:8px">Isi dari rata-rata memakai pengeluaran 3 bulan terakhir, dibulatkan ke atas.</p>`);
}

// ---------- tagihan dan transaksi berulang ----------
const FREQ = [['monthly', 'Tiap bulan'], ['weekly', 'Tiap minggu'], ['yearly', 'Tiap tahun']];
const RPRE = { Wifi: { cat: 'Tagihan' }, Listrik: { cat: 'Tagihan' }, Kos: { cat: 'Tagihan' }, Cicilan: { cat: 'Tagihan' }, Netflix: { cat: 'Hiburan' }, Spotify: { cat: 'Hiburan' }, Gaji: { type: 'in', cat: 'Gaji' } };
const catOpts = (type, sel) => store.catList(state(), type).map(c => `<option${c === sel ? ' selected' : ''}>${esc(c)}</option>`).join('');
export function openRec(id, preset) {
  const s = state();
  if (!s.wallets.length) { toast('Tambah dompet dulu.'); return; }
  const r = id ? s.recurring.find(x => x.id === id) : null, p = RPRE[preset] || {};
  const type = r ? r.type : (p.type || 'out');
  const v = r || { name: preset || '', amount: 0, wallet: defaultWallet(s), cat: p.cat || '', freq: 'monthly', next: today(), auto: false };
  const sh = openSheet(r ? 'Ubah tagihan' : 'Tagihan baru', `
    <div id="rTypeWrap">${seg([['out', 'Tagihan'], ['in', 'Pemasukan']], type, 'r-type')}</div>
    ${r ? '' : `<div class="field"><span class="lab">Pilih cepat</span><div class="chips">${Object.keys(RPRE).map(n => `<button type="button" class="btn sm" data-act="r-pre" data-v="${n}">${n}</button>`).join('')}</div></div>`}
    <label class="field"><span class="lab">Nama</span><input id="rName" type="text" maxlength="30" autocomplete="off" placeholder="Misalnya Wifi atau Gaji" value="${esc(v.name)}"></label>
    ${amtField('rAmt', 'Nominal', v.amount, true)}
    <div class="grid2"><label class="field"><span class="lab">Dompet</span><select id="rWallet">${walletOptions(s, v.wallet)}</select></label>
    <label class="field"><span class="lab">Kategori</span><select id="rCat">${catOpts(type, v.cat)}</select></label></div>
    <div class="grid2"><label class="field"><span class="lab">Ulangi</span><select id="rFreq">${opts(FREQ, v.freq)}</select></label>
    <label class="field"><span class="lab">Jatuh tempo berikutnya</span><input id="rNext" type="date" value="${esc(v.next)}"></label></div>
    <label class="check"><input id="rAuto" type="checkbox"${v.auto ? ' checked' : ''}><span>Catat otomatis saat jatuh tempo</span></label>
    <p class="hint" style="margin:-4px 0 10px">Dicatat sendiri saat aplikasi dibuka. Kalau tidak dicentang, kamu diingatkan dan menekan Bayar. Tanggal yang sudah lewat dimajukan ke jadwal berikutnya.</p>
    ${r ? `<label class="check"><input id="rActive" type="checkbox"${v.active !== false ? ' checked' : ''}><span>Aktif</span></label>
      <div class="actions" style="margin-bottom:10px"><button type="button" class="btn" data-act="r-pay" data-id="${esc(r.id)}">${r.type === 'in' ? 'Terima sekarang' : 'Bayar sekarang'}</button><button type="button" class="btn" data-act="r-skip" data-id="${esc(r.id)}">Lewati</button></div>` : ''}
    <p class="err" id="fErr" role="alert" hidden></p>
    <div class="actions">${r ? '<button type="button" class="btn danger" data-act="r-del">Hapus</button>' : ''}<button type="button" class="btn def" data-act="r-save">Simpan</button></div>`);
  sh.dataset.edit = r ? r.id : ''; sh.dataset.rtype = type;
  if (!r && !preset) setTimeout(() => { const n = $('#rName'); if (n) n.focus(); }, 60);
}
function submitRec() {
  const sh = $('#sheet'), s = state(), type = sh.dataset.rtype || 'out';
  const name = $('#rName').value.trim(), amount = moneyVal($('#rAmt')), wallet = $('#rWallet').value, next = $('#rNext').value;
  if (!name) return showErr('Beri nama tagihannya.');
  if (!amount) return showErr('Isi nominalnya.');
  if (!wallet || !s.wallets.some(w => w.id === wallet)) return showErr('Pilih dompet.');
  if (!next) return showErr('Pilih tanggal jatuh tempo.');
  const o = { name, type, amount, wallet, cat: $('#rCat').value || 'Lainnya', freq: $('#rFreq').value, next, auto: $('#rAuto').checked };
  if (sh.dataset.edit) { o.id = sh.dataset.edit; o.active = $('#rActive') ? $('#rActive').checked : true; }
  const editing = !!o.id;
  store.saveRec(o); closeSheet(); toast(editing ? 'Tagihan diperbarui' : 'Tagihan ditambahkan');
}

// ---------- utang dan piutang ----------
const DKINDS = [['piutang', 'Saya pinjamkan'], ['utang', 'Saya pinjam']];
function debtLabels(k) {
  $('#dWho').textContent = k === 'utang' ? 'Pinjam dari siapa' : 'Dipinjam oleh siapa';
  const wl = $('#dWalLab'); if (wl) wl.textContent = k === 'utang' ? 'Uang masuk ke dompet' : 'Uang keluar dari dompet';
}
export function openDebt(kind, id) {
  const s = state(), d = id ? s.debts.find(x => x.id === id) : null;
  kind = d ? d.kind : (kind || 'utang');
  const sh = openSheet(d ? 'Ubah catatan' : 'Catat utang atau piutang', `
    ${d ? '' : `<div id="dKindWrap">${seg(DKINDS, kind, 'd-kind')}</div>`}
    <label class="field"><span class="lab" id="dWho"></span><input id="dPerson" type="text" maxlength="30" autocomplete="off" placeholder="Nama" value="${esc(d ? d.person : '')}"></label>
    ${d ? `<div class="kv" style="margin-bottom:10px"><span>Jumlah</span><span class="num">${rp(d.amount)}</span></div>` : amtField('dAmt', 'Jumlah', 0)}
    <div class="grid2"><label class="field"><span class="lab">Tanggal</span><input id="dDate" type="date" value="${esc(d ? d.date : today())}"></label>
    <label class="field"><span class="lab">Jatuh tempo (opsional)</span><input id="dDue" type="date" value="${esc(d ? (d.due || '') : '')}"></label></div>
    ${d ? '' : `<label class="field"><span class="lab" id="dWalLab"></span><select id="dWallet"><option value="">Tidak dicatat ke dompet</option>${walletOptions(s, defaultWallet(s))}</select></label>`}
    <label class="field"><span class="lab">Catatan</span><input id="dNote" type="text" maxlength="80" autocomplete="off" placeholder="Opsional" value="${esc(d ? (d.note || '') : '')}"></label>
    <p class="err" id="fErr" role="alert" hidden></p>
    <div class="actions"><button type="button" class="btn def" data-act="d-save">Simpan</button></div>`);
  sh.dataset.edit = d ? d.id : ''; sh.dataset.dkind = kind;
  debtLabels(kind);
  if (!d) setTimeout(() => { const n = $('#dPerson'); if (n) n.focus(); }, 60);
}
function submitDebt() {
  const sh = $('#sheet'), edit = sh.dataset.edit, kind = sh.dataset.dkind || 'utang';
  const person = $('#dPerson').value.trim(), date = $('#dDate').value || today(), due = $('#dDue').value || '', note = $('#dNote').value.trim();
  if (!person) return showErr('Tulis nama orangnya.');
  if (due && due < date) return showErr('Jatuh tempo tidak boleh sebelum tanggal pinjam.');
  if (edit) { store.updateDebt(edit, { person, date, due, note }); closeSheet(); toast('Catatan diperbarui'); return; }
  const amount = moneyVal($('#dAmt'));
  if (!amount) return showErr('Isi jumlahnya.');
  store.addDebt({ kind, person, amount, date, due, note }, $('#dWallet').value);
  closeSheet(); toast(kind === 'utang' ? 'Utang dicatat' : 'Piutang dicatat');
}
export function openDebtDetail(id) {
  const s = state(), d = s.debts.find(x => x.id === id);
  if (!d) { toast('Catatan tidak ditemukan.'); return; }
  const info = debtInfo(s, d), utang = d.kind === 'utang';
  const pays = s.tx.filter(t => t.type === 'debt' && t.debt === id && t.role === 'pay').sort((a, b) => a.date.localeCompare(b.date));
  const wn = wid => (s.wallets.find(w => w.id === wid) || {}).name || 'Tanpa dompet';
  const sh = openSheet((utang ? 'Utang ke ' : 'Piutang dari ') + d.person, `
    <div class="kv"><span>Jumlah awal</span><span class="num">${rp(d.amount)}</span></div>
    <div class="kv"><span>${utang ? 'Sudah dibayar' : 'Sudah diterima'}</span><span class="num in-c">${rp(info.paid)}</span></div>
    <div class="kv"><span>Sisa</span><span class="num ${utang ? 'out-c' : 'in-c'}">${rp(info.left)}</span></div>
    ${prog(info.pct, info.done ? 'ok' : '')}
    ${d.due ? `<div class="kv"><span>Jatuh tempo</span><span>${esc(dshort(d.due))}${info.done ? '' : ' (' + dueText(d.due) + ')'}</span></div>` : ''}
    ${d.note ? `<div class="kv"><span>Catatan</span><span>${esc(d.note)}</span></div>` : ''}
    ${pays.length ? `<div class="lab" style="margin-top:12px">Riwayat</div><div class="sunk lv">${pays.map(t => `<div class="row"><span class="m"><b class="num">${rp(t.amount)}</b><small>${esc(dshort(t.date))} · ${esc(wn(t.wallet))}</small></span></div>`).join('')}</div>` : ''}
    ${info.done ? '<p class="note" style="margin-top:12px">Sudah lunas.</p>' : `
      <div class="lab" style="margin-top:14px">${utang ? 'Catat pembayaran' : 'Catat penerimaan'}</div>
      ${amtField('pAmt', 'Jumlah', info.left, true)}
      <div class="grid2"><label class="field"><span class="lab">${utang ? 'Dari dompet' : 'Ke dompet'}</span><select id="pWallet"><option value="">Tanpa dompet</option>${walletOptions(s, defaultWallet(s))}</select></label>
      <label class="field"><span class="lab">Tanggal</span><input id="pDate" type="date" value="${today()}"></label></div>`}
    <p class="err" id="fErr" role="alert" hidden></p>
    <div class="actions">${info.done ? '' : '<button type="button" class="btn def" data-act="d-pay">Catat</button>'}<button type="button" class="btn" data-act="d-edit">Ubah</button><button type="button" class="btn danger" data-act="d-del">Hapus</button></div>
    <p class="hint" style="margin-top:8px">Menghapus catatan ikut menghapus semua pembayarannya dan menyesuaikan saldo dompet.</p>`);
  sh.dataset.edit = id;
}
function payDebt() {
  const sh = $('#sheet'), id = sh.dataset.edit, s = state(), d = s.debts.find(x => x.id === id);
  if (!d) return;
  const info = debtInfo(s, d), amount = moneyVal($('#pAmt'));
  if (!amount) return showErr('Isi jumlahnya.');
  if (amount > info.left) return showErr('Jumlah melebihi sisa (' + rp(info.left) + ').');
  const wallet = $('#pWallet').value;
  if (wallet) store.setLastWallet(wallet);
  store.payDebt(id, { amount, wallet, date: $('#pDate').value || today() });
  closeSheet(); toast(amount >= info.left ? 'Lunas' : 'Tercatat: ' + rp(amount));
}

// ---------- aset ----------
const ATYPE = ['Emas', 'Saham', 'Reksa dana', 'Kripto', 'Properti', 'Kendaraan', 'Lainnya'];
export function openAsset(id) {
  const a = id ? state().assets.find(x => x.id === id) : null;
  const sh = openSheet(a ? 'Ubah aset' : 'Tambah aset', `
    <label class="field"><span class="lab">Nama aset</span><input id="aName" type="text" maxlength="40" autocomplete="off" placeholder="Misalnya Emas 5 gram" value="${esc(a ? a.name : '')}"></label>
    <label class="field"><span class="lab">Jenis</span><select id="aType">${opts(ATYPE.map(x => [x, x]), a ? a.type : 'Emas')}</select></label>
    ${amtField('aCost', 'Modal (harga beli)', a ? a.cost : 0, true)}
    ${amtField('aVal', 'Nilai sekarang', a ? a.value : 0, true)}
    <p class="hint">Nilai aset dicatat manual dan tidak mengubah saldo dompet. Perbarui nilainya kapan saja.</p>
    <p class="err" id="fErr" role="alert" hidden></p>
    <div class="actions">${a ? '<button type="button" class="btn danger" data-act="a-del">Hapus</button>' : ''}<button type="button" class="btn def" data-act="a-save">Simpan</button></div>`);
  sh.dataset.edit = a ? a.id : '';
  if (!a) setTimeout(() => { const n = $('#aName'); if (n) n.focus(); }, 60);
}
function submitAsset() {
  const sh = $('#sheet'), name = $('#aName').value.trim(), value = moneyVal($('#aVal'));
  if (!name) return showErr('Beri nama asetnya.');
  if (!value) return showErr('Isi nilai sekarang.');
  const old = sh.dataset.edit ? state().assets.find(x => x.id === sh.dataset.edit) : null;
  const o = { name, type: $('#aType').value, cost: moneyVal($('#aCost')), value, updated: old && old.value === value ? old.updated : today() };
  if (old) o.id = old.id;
  store.saveAsset(o); closeSheet(); toast(old ? 'Aset diperbarui' : 'Aset ditambahkan');
}

export const acts = {
  'b-set': () => openBudget(),
  'b-fill': () => {
    const avg = avgByCat(state(), ymOf(new Date()), 3); let n = 0;
    $$('.bi').forEach(el => { const v = avg[el.dataset.cat]; if (v) { el.value = grp(v); n++; } });
    toast(n ? 'Terisi dari rata-rata 3 bulan terakhir' : 'Belum ada riwayat pengeluaran bulan sebelumnya');
  },
  'b-save': () => {
    const map = {}; $$('.bi').forEach(el => { const v = moneyVal(el); if (v) map[el.dataset.cat] = v; });
    const had = Object.keys(state().budgets).length, r = store.setBudgets(map);
    closeSheet();
    if (Object.keys(map).length) toast('Anggaran disimpan');
    else toast('Anggaran dikosongkan', had ? { undo: r.undo, hint: 'Urungkan kosongkan anggaran' } : {});
  },
  'r-new': el => openRec(null, el.dataset.v),
  'r-edit': el => openRec(el.dataset.id),
  'r-type': el => { const sh = $('#sheet'); sh.dataset.rtype = el.dataset.v; $('#rTypeWrap').innerHTML = seg([['out', 'Tagihan'], ['in', 'Pemasukan']], el.dataset.v, 'r-type'); $('#rCat').innerHTML = catOpts(el.dataset.v, ''); },
  'r-pre': el => {
    const n = el.dataset.v, p = RPRE[n] || {}, sh = $('#sheet'), type = p.type || 'out';
    $('#rName').value = n; sh.dataset.rtype = type; $('#rTypeWrap').innerHTML = seg([['out', 'Tagihan'], ['in', 'Pemasukan']], type, 'r-type'); $('#rCat').innerHTML = catOpts(type, p.cat || '');
  },
  'r-save': () => submitRec(),
  'r-del': el => { const id = $('#sheet').dataset.edit; arm(el, () => { const x = state().recurring.find(y => y.id === id), r = store.deleteRec(id); closeSheet(); toast('Tagihan ' + (x ? x.name + ' ' : '') + 'dihapus', { undo: r.undo, hint: 'Urungkan hapus tagihan' }); }); },
  'r-pay': el => {
    const r = state().recurring.find(x => x.id === el.dataset.id); if (!r) return;
    store.payRec(r.id); if (isSheetOpen()) closeSheet();
    toast('Dicatat: ' + r.name + ' ' + rp(r.amount));
  },
  'r-skip': el => { store.skipRec(el.dataset.id); if (isSheetOpen()) closeSheet(); toast('Dilewati sampai jadwal berikutnya'); },
  'd-new': el => openDebt(el.dataset.v),
  'd-open': el => openDebtDetail(el.dataset.id),
  'd-kind': el => { $('#sheet').dataset.dkind = el.dataset.v; $('#dKindWrap').innerHTML = seg(DKINDS, el.dataset.v, 'd-kind'); debtLabels(el.dataset.v); },
  'd-save': () => submitDebt(),
  'd-pay': () => payDebt(),
  'd-edit': () => openDebt(null, $('#sheet').dataset.edit),
  'd-del': el => { const id = $('#sheet').dataset.edit; arm(el, () => { const d = state().debts.find(x => x.id === id), r = store.deleteDebt(id); closeSheet(); toast('Catatan ' + (d ? d.person + ' ' : '') + 'dihapus' + (r.extra ? ', ' + r.extra + ' pembayaran ikut terhapus' : ''), { undo: r.undo, hint: 'Urungkan hapus catatan' }); }); },
  'a-new': () => openAsset(),
  'a-edit': el => openAsset(el.dataset.id),
  'a-save': () => submitAsset(),
  'a-del': el => { const id = $('#sheet').dataset.edit; arm(el, () => { const a = state().assets.find(x => x.id === id), r = store.deleteAsset(id); closeSheet(); toast('Aset ' + (a ? a.name + ' ' : '') + 'dihapus', { undo: r.undo, hint: 'Urungkan hapus aset' }); }); }
};
export const chg = {};
