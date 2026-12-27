// Penyimpanan dan operasi data. Semua data hidup di perangkat (localStorage), tidak ada server.
import { newId, today, parseISO, iso, addDays, dim, addMonthsClamp, setHide } from './util.js';

export const KEY = 'bukukas.v2';
const THEME_KEY = 'bukukas.theme', LASTW_KEY = 'bukukas.lastw';
export const CATS_OUT = ['Makan & minum', 'Transportasi', 'Belanja', 'Tagihan', 'Hiburan', 'Kesehatan', 'Pendidikan', 'Sosial', 'Lainnya'];
export const CATS_IN = ['Gaji', 'Bonus', 'Usaha', 'Lainnya'];

const blank = () => ({
  v: 2, created: new Date().toISOString(),
  wallets: [], goals: [], tx: [], budgets: {}, recurring: [], debts: [], assets: [],
  cats: { out: [], in: [] },
  rules: { incomePct: 0, incomeGoal: '', roundTo: 0, roundGoal: '' },
  settings: { theme: 'auto', hide: false, lastBackup: '', onboarded: false, lowAt: 0, nOn: false, nBills: true, nDebts: true, nLow: true, nDaily: false, nBackup: true, wBal: true }
});
let S = blank(), ver = 0, demoOn = false, realKeep = null, memOnly = false, loadError = '';
const subs = new Set();

function lsGet(k) { try { return globalThis.localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { globalThis.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
export const state = () => S;
export const version = () => ver;
export const isDemo = () => demoOn;
export const isMemOnly = () => memOnly;
export const getLoadError = () => loadError;
export const subscribe = fn => { subs.add(fn); return () => subs.delete(fn); };
const emit = () => subs.forEach(f => { try { f(); } catch (e) { console.error(e); } });

function migrate(o) {
  const b = blank(), r = Object.assign(b, o || {});
  r.cats = Object.assign({ out: [], in: [] }, (o && o.cats) || {});
  r.rules = Object.assign(blank().rules, (o && o.rules) || {});
  r.settings = Object.assign(blank().settings, (o && o.settings) || {});
  ['wallets', 'goals', 'tx', 'recurring', 'debts', 'assets'].forEach(k => { if (!Array.isArray(r[k])) r[k] = []; });
  if (!r.budgets || typeof r.budgets !== 'object' || Array.isArray(r.budgets)) r.budgets = {};
  r.tx = r.tx.filter(t => t && typeof t.date === 'string' && t.type);
  return r;
}
function normalize() {
  S.wallets.sort((a, b) => (a.order || 0) - (b.order || 0));
  S.goals.sort((a, b) => (a.order || 0) - (b.order || 0));
  S.tx.sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0));
  S.recurring.sort((a, b) => String(a.next).localeCompare(String(b.next)));
  S.debts.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  setHide(S.settings.hide);
}
function persist() { if (!demoOn) memOnly = !lsSet(KEY, JSON.stringify(S)); }
export function commit(fn) { fn(S); normalize(); ver++; persist(); emit(); }

export function load() {
  const raw = lsGet(KEY);
  loadError = '';
  if (raw) {
    try { S = migrate(JSON.parse(raw)); }
    catch (e) { lsSet(KEY + '.bad', raw); S = blank(); loadError = 'Data tersimpan rusak. Salinannya disimpan terpisah dan aplikasi dimulai dari kosong.'; }
  } else S = blank();
  normalize(); ver++;
}
// Data bisa sudah diganti tab lain (dipulihkan atau dihapus semua): urungkan yang tertunda ikut dibatalkan.
export function reloadFromStorage() { if (!demoOn) { load(); epoch++; emit(); } }
export function enterDemo(obj) { if (!demoOn) realKeep = S; S = migrate(obj); demoOn = true; epoch++; normalize(); ver++; emit(); }
export function exitDemo() { if (!demoOn) return; S = realKeep; realKeep = null; demoOn = false; epoch++; normalize(); ver++; emit(); }

export const getLastWallet = () => lsGet(LASTW_KEY);
export const setLastWallet = id => { lsSet(LASTW_KEY, id); };
export const themePref = () => lsGet(THEME_KEY) || 'auto';

// ---- urungkan hapus ----
// Penghapusan mengembalikan { undo, extra }. undo() memasang kembali persis yang terhapus tanpa menimpa perubahan lain,
// hanya sekali, dan tidak berbuat apa-apa kalau datanya sudah diganti (pulihkan cadangan, hapus semua, data contoh).
let epoch = 0;
// Mencabut isi daftar yang cocok dan mencatat posisinya.
function takeOut(list, match) {
  const taken = [];
  for (let i = list.length - 1; i >= 0; i--) if (match(list[i])) taken.unshift([i, list.splice(i, 1)[0]]);
  return taken;
}
// Memasang kembali di posisi semula; id yang sudah ada lagi dilewati.
function putBack(list, taken) {
  taken.forEach(([i, item]) => { if (!list.some(x => x.id === item.id)) list.splice(Math.min(i, list.length), 0, item); });
}
function undoFn(restoreInto) {
  const at = epoch;
  let used = false;
  return () => {
    if (used || at !== epoch) return false;
    used = true; commit(restoreInto); return true;
  };
}

// ---- kategori ----
export function catList(s, type) {
  const base = type === 'in' ? CATS_IN : CATS_OUT, custom = (s.cats && s.cats[type]) || [];
  return [...base.filter(c => c !== 'Lainnya'), ...custom, 'Lainnya'];
}
export function addCat(type, name) {
  name = String(name || '').trim().slice(0, 24);
  if (!name) return '';
  const hit = catList(S, type).find(c => c.toLowerCase() === name.toLowerCase());
  if (hit) return hit;
  commit(s => { s.cats[type].push(name); });
  return name;
}
export function catUsage(name) {
  return S.tx.filter(t => t.cat === name).length + S.recurring.filter(r => r.cat === name).length + (S.budgets[name] ? 1 : 0);
}
export function removeCat(type, name) {
  if (!(S.cats[type] || []).includes(name) || catUsage(name)) return false;
  commit(s => { s.cats[type] = s.cats[type].filter(c => c !== name); });
  return true;
}

// ---- transaksi ----
const roundPct = x => x >= 10000 ? Math.round(x / 1000) * 1000 : Math.round(x);
// Setoran otomatis yang menempel pada satu transaksi (aturan persen pemasukan dan pembulatan pengeluaran).
function kidsFor(s, t, opts = {}) {
  const r = s.rules || {}, goalOk = id => !!id && s.goals.some(g => g.id === id), kids = [];
  if (opts.pct !== false && t.type === 'in' && r.incomePct > 0 && goalOk(r.incomeGoal) && t.wallet) {
    const amt = Math.min(t.amount, roundPct(t.amount * r.incomePct / 100));
    if (amt > 0) kids.push({ id: newId('t'), ts: t.ts + 1, type: 'save', dir: 1, amount: amt, wallet: t.wallet, goal: r.incomeGoal, date: t.date, note: 'Otomatis ' + r.incomePct + '% dari ' + (t.note || t.cat || 'pemasukan'), parent: t.id, auto: 'pct' });
  }
  if (opts.round !== false && t.type === 'out' && r.roundTo > 0 && goalOk(r.roundGoal) && t.wallet) {
    const up = Math.ceil(t.amount / r.roundTo) * r.roundTo - t.amount;
    if (up > 0) kids.push({ id: newId('t'), ts: t.ts + 1, type: 'save', dir: 1, amount: up, wallet: t.wallet, goal: r.roundGoal, date: t.date, note: 'Pembulatan ' + (t.note || t.cat || 'pengeluaran'), parent: t.id, auto: 'round' });
  }
  return kids;
}
function pushTx(s, t, opts = {}) {
  t.id = t.id || newId('t'); t.ts = t.ts || Date.now(); t.date = t.date || today();
  s.tx.push(t);
  const kids = kidsFor(s, t, opts);
  kids.forEach(k => s.tx.push(k));
  return [t.id, ...kids.map(k => k.id)];
}
export function addTx(t, opts) { let ids = []; commit(s => { ids = pushTx(s, t, opts); }); return ids; }
export function updateTx(id, patch) { commit(s => { const t = s.tx.find(x => x.id === id); if (t) Object.assign(t, patch); }); }
// Mengganti isi transaksi seluruhnya (dipakai saat jenis diubah), dengan mempertahankan id dan penanda asal.
// Setoran otomatis yang menempel dibuat ulang mengikuti isi baru, supaya nominalnya tidak tertinggal.
export function replaceTx(id, next) {
  commit(s => {
    const i = s.tx.findIndex(t => t.id === id); if (i < 0) return;
    const old = s.tx[i], keep = { id: old.id, ts: old.ts };
    ['parent', 'auto', 'rec', 'due', 'split', 'adj'].forEach(k => { if (old[k] !== undefined) keep[k] = old[k]; });
    const hadKids = s.tx.some(x => x.parent === id);
    const t = Object.assign({}, next, keep);
    s.tx[i] = t;
    if (hadKids) {
      s.tx = s.tx.filter(x => x.parent !== id);
      kidsFor(s, t, old.rec || old.split ? { round: false } : {}).forEach(k => s.tx.push(k));
    }
  });
}
export function deleteTx(id) {
  let taken = [];
  commit(s => { taken = takeOut(s.tx, t => t.id === id || t.parent === id); });
  return { extra: taken.filter(([, t]) => t.id !== id).length, undo: undoFn(s => putBack(s.tx, taken)) };
}
export const childrenOf = id => S.tx.filter(t => t.parent === id);
// Menutup selisih sesudah saldo dicocokkan dengan aplikasi aslinya. Bukan pemasukan atau belanja baru,
// jadi tidak memicu nabung otomatis.
export function addAdjustment(wallet, diff, date) {
  if (!diff) return '';
  return addTx({ type: diff > 0 ? 'in' : 'out', amount: Math.abs(diff), wallet, cat: 'Penyesuaian', note: 'Penyesuaian saldo', adj: true, date: date || today() }, { pct: false, round: false })[0];
}

// ---- dompet dan target ----
export function saveWallet(w) {
  let id = w.id;
  commit(s => {
    const i = s.wallets.findIndex(x => x.id === w.id);
    if (i >= 0) Object.assign(s.wallets[i], w);
    else { id = newId('w'); s.wallets.push(Object.assign({}, w, { id, order: Date.now() })); }
  });
  return id;
}
export const walletUsage = id => S.tx.filter(t => t.wallet === id || t.toWallet === id).length + S.recurring.filter(r => r.wallet === id).length;
export function deleteWallet(id) { commit(s => { s.wallets = s.wallets.filter(w => w.id !== id); }); }
// Hasil mencocokkan saldo: catat selisihnya (kalau ada) dan tandai dompet cocok. Urungkan membalik keduanya sekaligus.
export function applyReconcile(id, diff) {
  const w = S.wallets.find(x => x.id === id);
  if (!w) return null;
  const before = w.checked, tx = addAdjustment(id, diff);
  markChecked(id);
  return { tx, undo: undoFn(s => {
    s.tx = s.tx.filter(t => t.id !== tx);
    const x = s.wallets.find(y => y.id === id); if (!x) return;
    if (before) x.checked = before; else delete x.checked;
  }) };
}
// Tanggal terakhir saldo dompet dipastikan cocok. date kosong menghapus tandanya.
export function markChecked(id, date = today()) {
  commit(s => { const w = s.wallets.find(x => x.id === id); if (!w) return; if (date) w.checked = date; else delete w.checked; });
}
export function saveGoal(g) {
  let id = g.id;
  commit(s => {
    const i = s.goals.findIndex(x => x.id === g.id);
    if (i >= 0) Object.assign(s.goals[i], g);
    else { id = newId('g'); s.goals.push(Object.assign({}, g, { id, order: Date.now() })); }
  });
  return id;
}
// Menghapus target mengembalikan dana ke dompet asal, karena setoran ikut dihapus.
export function deleteGoal(id) {
  let goals = [], tx = [];
  const cleared = [];
  commit(s => {
    tx = takeOut(s.tx, t => t.goal === id);
    goals = takeOut(s.goals, g => g.id === id);
    ['incomeGoal', 'roundGoal'].forEach(k => { if (s.rules[k] === id) { s.rules[k] = ''; cleared.push(k); } });
  });
  return { extra: tx.length, undo: undoFn(s => {
    putBack(s.goals, goals); putBack(s.tx, tx);
    cleared.forEach(k => { if (!s.rules[k]) s.rules[k] = id; });
  }) };
}

// ---- anggaran dan aturan ----
export function setBudgets(map) {
  let before = {};
  commit(s => { before = s.budgets; const b = {}; Object.entries(map).forEach(([k, v]) => { v = Math.round(+v || 0); if (v > 0) b[k] = v; }); s.budgets = b; });
  // Urungkan hanya mengisi kategori yang sekarang kosong, supaya anggaran yang diisi lagi tidak tertimpa.
  return { undo: undoFn(s => { s.budgets = Object.assign({}, before, s.budgets); }) };
}
export function setRules(patch) { commit(s => { Object.assign(s.rules, patch); }); }
export function setSettings(patch) {
  if ('theme' in patch) lsSet(THEME_KEY, patch.theme);
  commit(s => { Object.assign(s.settings, patch); });
}

// ---- tagihan dan transaksi berulang ----
export function advance(r, from) {
  if (r.freq === 'weekly') return addDays(from, 7);
  if (r.freq === 'yearly') {
    const d = parseISO(from), y = d.getFullYear() + 1, m = d.getMonth();
    return iso(new Date(y, m, Math.min(r.day || d.getDate(), dim(y, m))));
  }
  return addMonthsClamp(from, 1, r.day);
}
export function nextOnOrAfter(r, from, td = today()) { let n = from, g = 0; while (n < td && g++ < 800) n = advance(r, n); return n; }
export function saveRec(r) {
  let id = r.id;
  const o = Object.assign({ active: true, freq: 'monthly', auto: false }, r);
  o.amount = Math.round(+o.amount || 0);
  o.day = parseISO(o.next).getDate();
  if (o.auto && o.next < today()) o.next = nextOnOrAfter(o, o.next);
  commit(s => {
    const i = s.recurring.findIndex(x => x.id === o.id);
    if (i >= 0) s.recurring[i] = Object.assign(s.recurring[i], o);
    else { id = newId('r'); s.recurring.push(Object.assign(o, { id })); }
  });
  return id;
}
export function deleteRec(id) {
  let taken = [];
  commit(s => { taken = takeOut(s.recurring, r => r.id === id); });
  return { extra: 0, undo: undoFn(s => putBack(s.recurring, taken)) };
}
export function payRec(id, on = today()) {
  commit(s => {
    const r = s.recurring.find(x => x.id === id); if (!r) return;
    pushTx(s, { type: r.type, amount: r.amount, wallet: r.wallet, cat: r.cat, date: on, note: r.name, rec: r.id, due: r.next }, { round: false });
    r.next = advance(r, r.next);
  });
}
export function skipRec(id) { commit(s => { const r = s.recurring.find(x => x.id === id); if (r) r.next = advance(r, r.next); }); }
// Mencatat otomatis tagihan bertanda "otomatis" yang sudah jatuh tempo. Aman dipanggil berulang.
export function runAuto(td = today()) {
  if (!S.recurring.some(r => r.auto && r.active !== false && r.next <= td)) return 0;
  let n = 0;
  commit(s => {
    s.recurring.forEach(r => {
      if (!r.auto || r.active === false) return;
      let g = 0;
      while (r.next <= td && g++ < 60) {
        const id = 'r_' + r.id + '_' + r.next;
        if (!s.tx.some(t => t.id === id)) { pushTx(s, { id, type: r.type, amount: r.amount, wallet: r.wallet, cat: r.cat, date: r.next, note: r.name, rec: r.id }, { round: false }); n++; }
        r.next = advance(r, r.next);
      }
    });
  });
  return n;
}

// ---- utang dan piutang ----
// Uang yang keluar masuk karena utang tidak dihitung sebagai pemasukan atau pengeluaran, hanya mengubah saldo dompet.
function debtTx(d, role, amount, wallet, date, note) {
  const out = (d.kind === 'utang') === (role === 'pay'); // bayar utang atau beri pinjaman = uang keluar
  return { id: newId('t'), ts: Date.now(), type: 'debt', debt: d.id, role, dir: out ? -1 : 1, amount, wallet, date, note: note || d.person };
}
export function addDebt(d, cashWallet) {
  let id = d.id;
  commit(s => {
    const o = Object.assign({}, d, { id: newId('d') }); id = o.id; s.debts.push(o);
    if (cashWallet) s.tx.push(debtTx(o, 'open', o.amount, cashWallet, o.date, o.person));
  });
  return id;
}
export function updateDebt(id, patch) { commit(s => { const d = s.debts.find(x => x.id === id); if (d) Object.assign(d, patch); }); }
export function payDebt(id, { amount, wallet, date, note }) {
  commit(s => { const d = s.debts.find(x => x.id === id); if (d) s.tx.push(debtTx(d, 'pay', amount, wallet || '', date || today(), note)); });
}
export function deleteDebt(id) {
  let debts = [], tx = [];
  commit(s => { debts = takeOut(s.debts, d => d.id === id); tx = takeOut(s.tx, t => t.debt === id); });
  // extra = pembayaran yang ikut terhapus; catatan awal utang bagian dari utangnya sendiri.
  return { extra: tx.filter(([, t]) => t.role === 'pay').length, undo: undoFn(s => { putBack(s.debts, debts); putBack(s.tx, tx); }) };
}
// Patungan: saya bayar semua, bagian teman jadi piutang.
export function addSplit({ wallet, date, cat, note, myShare, people }) {
  commit(s => {
    if (myShare > 0) pushTx(s, { type: 'out', amount: myShare, wallet, cat, date, note, split: true }, { round: false });
    people.forEach(p => {
      const d = { id: newId('d'), kind: 'piutang', person: p.name, amount: p.amount, date, due: '', note: note || 'Patungan' };
      s.debts.push(d); s.tx.push(debtTx(d, 'open', d.amount, wallet, date, p.name));
    });
  });
}

// ---- aset ----
export function saveAsset(a) {
  let id = a.id;
  commit(s => {
    const i = s.assets.findIndex(x => x.id === a.id);
    if (i >= 0) Object.assign(s.assets[i], a); else { id = newId('a'); s.assets.push(Object.assign({}, a, { id })); }
  });
  return id;
}
export function deleteAsset(id) {
  let taken = [];
  commit(s => { taken = takeOut(s.assets, a => a.id === id); });
  return { extra: 0, undo: undoFn(s => putBack(s.assets, taken)) };
}

// ---- cadangan ----
export function exportJSON() { return JSON.stringify(Object.assign({ app: 'bukukas', exported: new Date().toISOString() }, S), null, 1); }
export function parseBackup(text) {
  let o; try { o = JSON.parse(text); } catch (e) { throw new Error('Berkas bukan JSON yang valid.'); }
  if (!o || typeof o !== 'object' || !Array.isArray(o.wallets) || !Array.isArray(o.tx)) throw new Error('Berkas ini bukan cadangan Buku Kas.');
  if (o.wallets.some(w => !w || !w.id)) throw new Error('Ada dompet yang formatnya tidak dikenali.');
  if (o.tx.some(t => !t || typeof t.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t.date) || !t.type || !(+t.amount >= 0))) throw new Error('Ada transaksi yang formatnya tidak dikenali.');
  const data = migrate(o);
  return { data, summary: { wallets: data.wallets.length, tx: data.tx.length, goals: data.goals.length, debts: data.debts.length } };
}
export function restore(data) {
  lsSet(KEY + '.prev', JSON.stringify(S)); epoch++;
  commit(s => { Object.keys(s).forEach(k => { delete s[k]; }); Object.assign(s, data); });
}
export function resetAll() { lsSet(KEY + '.prev', JSON.stringify(S)); epoch++; commit(s => { Object.keys(s).forEach(k => { delete s[k]; }); Object.assign(s, blank()); }); }
export function markBackup() { commit(s => { s.settings.lastBackup = today(); }); }
