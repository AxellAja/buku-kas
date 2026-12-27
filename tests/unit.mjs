// Uji unit logika uang. Jalankan: node tests/unit.mjs
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: k => { mem.delete(k); }, clear: () => mem.clear() };
const U = await import('../js/util.js');
const P = await import('../js/parse.js');
const C = await import('../js/calc.js');
const S = await import('../js/store.js');
const D = await import('../js/demo.js');
const L = await import('../js/lcd.js');
const IO = await import('../js/io.js');
const A = await import('../js/apps.js');
const R = await import('../js/reconcile.js');
const N = await import('../js/notify.js');
const Wg = await import('../js/widget.js');

let ok = 0;
const t = (name, fn) => { try { fn(); ok++; console.log('ok   ' + name); } catch (e) { console.error('GAGAL ' + name + '\n     ' + e.message); process.exitCode = 1; } };
const ta = async (name, fn) => { try { await fn(); ok++; console.log('ok   ' + name); } catch (e) { console.error('GAGAL ' + name + '\n     ' + e.message); process.exitCode = 1; } finally { delete globalThis.window; } };
const fresh = () => { mem.clear(); S.load(); };
const st = () => S.state();
const bal = () => C.balances(st());

t('format rupiah', () => {
  assert.equal(U.grp(1234567), '1.234.567');
  assert.equal(U.rp(25000), 'Rp 25.000');
  assert.equal(U.rp(-5000), '−Rp 5.000');
  assert.equal(U.short(7500000), '7,5 jt');
  assert.equal(U.short(25000), '25 rb');
  U.setHide(true); assert.equal(U.rp(1), 'Rp\u00a0••••••'); U.setHide(false);
});
t('tanggal', () => {
  assert.equal(U.addMonthsClamp('2026-01-31', 1, 31), '2026-02-28');
  assert.equal(U.addMonthsClamp('2024-01-31', 1, 31), '2024-02-29');
  assert.equal(U.addMonthsClamp('2026-02-28', 1, 31), '2026-03-31');
  assert.equal(U.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(U.daysBetween('2026-12-13', '2026-12-20'), 7);
  assert.equal(U.monthShift('2026-01', -1), '2025-12');
  assert.equal(U.dueText('2026-12-16', '2026-12-13'), '3 hari lagi');
  assert.equal(U.dueText('2026-12-11', '2026-12-13'), 'terlambat 2 hari');
  assert.equal(U.dlabel('2026-12-12', '2026-12-13'), 'Kemarin');
});
t('ketikan cepat', () => {
  const cases = [
    ['makan siang 25rb', 25000, 'out', 'Makan & minum'], ['gaji +7,5jt', 7500000, 'in', 'Gaji'],
    ['bensin 30.000 kemarin', 30000, 'out', 'Transportasi'], ['kopi 18', 18000, 'out', 'Makan & minum'],
    ['nasi padang 2 porsi 30rb', 30000, 'out', 'Makan & minum'], ['Beli token listrik Rp 200.000', 200000, 'out', 'Tagihan'],
    ['freelance desain 1.5jt', 1500000, 'in', 'Usaha'], ['+500rb angpao', 500000, 'in', 'Bonus'],
    ['3 kopi 75k', 75000, 'out', 'Makan & minum'], ['tagihan wifi 330000', 330000, 'out', 'Tagihan']];
  for (const [txt, amount, type, cat] of cases) {
    const r = P.parseQuick(txt);
    assert.deepEqual([r.amount, r.type, r.cat], [amount, type, cat], txt);
  }
  assert.equal(P.parseQuick('bensin 30.000 kemarin').yesterday, true);
  assert.equal(P.parseQuick('kopi 18').scaled, true);
  assert.equal(P.parseQuick('halo tanpa angka'), null);
  const w = P.parseQuick('kopi 18rb pakai gopay', [{ id: 'w1', name: 'GoPay' }, { id: 'w2', name: 'BCA' }]);
  assert.equal(w.wallet, 'w1'); assert.equal(w.note, 'Kopi');
});

t('saldo semua jenis transaksi', () => {
  fresh();
  const w1 = S.saveWallet({ name: 'Tunai', type: 'Tunai', start: 100000 }), w2 = S.saveWallet({ name: 'BCA', type: 'Bank', start: 1000000 });
  const g1 = S.saveGoal({ name: 'Darurat', target: 1000000, start: 0, deadline: '' });
  S.addTx({ type: 'in', amount: 500000, wallet: w2, cat: 'Gaji', date: '2026-12-01', note: 'Gaji' });
  S.addTx({ type: 'out', amount: 30000, wallet: w1, cat: 'Makan & minum', date: '2026-12-02', note: 'Makan' });
  S.addTx({ type: 'transfer', amount: 200000, wallet: w2, toWallet: w1, date: '2026-12-03' });
  S.addTx({ type: 'save', dir: 1, amount: 100000, wallet: w2, goal: g1, date: '2026-12-04' });
  S.addTx({ type: 'save', dir: -1, amount: 40000, wallet: w2, goal: g1, date: '2026-12-05' });
  const b = bal();
  assert.equal(b.bal[w1], 270000); assert.equal(b.bal[w2], 1240000); assert.equal(b.gs[g1], 60000);
  const m = C.monthStats(st(), '2026-12');
  assert.equal(m.in, 500000); assert.equal(m.out, 30000); assert.equal(m.save, 60000);
  const nw = C.netWorth(st());
  assert.equal(nw.total, 270000 + 1240000 + 60000);
});

t('aturan nabung otomatis (persen dan pembulatan)', () => {
  fresh();
  const w1 = S.saveWallet({ name: 'Tunai', type: 'Tunai', start: 100000 }), w2 = S.saveWallet({ name: 'BCA', type: 'Bank', start: 0 });
  const g1 = S.saveGoal({ name: 'Darurat', target: 5000000, start: 0, deadline: '' });
  S.setRules({ incomePct: 10, incomeGoal: g1, roundTo: 5000, roundGoal: g1 });
  const ids = S.addTx({ type: 'in', amount: 1000000, wallet: w2, cat: 'Gaji', date: '2026-12-06', note: 'Gaji' });
  assert.equal(ids.length, 2);
  S.addTx({ type: 'out', amount: 23500, wallet: w1, cat: 'Makan & minum', date: '2026-12-07', note: 'Makan' });
  let b = bal();
  assert.equal(b.bal[w2], 900000); assert.equal(b.gs[g1], 101500); assert.equal(b.bal[w1], 100000 - 23500 - 1500);
  S.deleteTx(ids[0]); // anak ikut terhapus
  b = bal();
  assert.equal(b.bal[w2], 0); assert.equal(b.gs[g1], 1500);
  // pembulatan tidak menambah kalau sudah genap
  S.addTx({ type: 'out', amount: 10000, wallet: w1, cat: 'Lainnya', date: '2026-12-08' });
  assert.equal(bal().gs[g1], 1500);
});

t('tagihan berulang: bayar, lewati, otomatis dan catch-up', () => {
  fresh();
  const w = S.saveWallet({ name: 'BCA', type: 'Bank', start: 1000000 });
  const r1 = S.saveRec({ name: 'Wifi', type: 'out', amount: 330000, wallet: w, cat: 'Tagihan', freq: 'monthly', next: '2026-12-05', auto: false });
  S.payRec(r1, '2026-12-05');
  assert.equal(bal().bal[w], 670000);
  assert.equal(st().recurring.find(r => r.id === r1).next, '2027-01-05');
  S.skipRec(r1);
  assert.equal(st().recurring.find(r => r.id === r1).next, '2027-02-05');
  assert.equal(bal().bal[w], 670000);
  const r2 = S.saveRec({ name: 'Netflix', type: 'out', amount: 54000, wallet: w, cat: 'Hiburan', freq: 'monthly', next: '2026-10-31', auto: false });
  S.commit(s => { s.recurring.find(r => r.id === r2).auto = true; });
  assert.equal(S.runAuto('2026-12-13'), 2); // 31 Okt dan 30 Nov
  assert.equal(st().recurring.find(r => r.id === r2).next, '2026-12-31');
  assert.equal(S.runAuto('2026-12-13'), 0); // tidak menggandakan
  assert.equal(bal().bal[w], 670000 - 108000);
  const wk = { freq: 'weekly' }, yr = { freq: 'yearly', day: 29 };
  assert.equal(S.advance(wk, '2026-12-28'), '2027-01-04');
  assert.equal(S.advance(yr, '2024-02-29'), '2025-02-28');
});

t('utang, piutang dan split bill tidak dihitung sebagai pemasukan atau pengeluaran', () => {
  fresh();
  const w1 = S.saveWallet({ name: 'Tunai', type: 'Tunai', start: 0 }), w2 = S.saveWallet({ name: 'BCA', type: 'Bank', start: 500000 });
  const d1 = S.addDebt({ kind: 'piutang', person: 'Rina', amount: 150000, date: '2026-12-01', due: '2026-12-20', note: '' }, w2);
  assert.equal(bal().bal[w2], 350000);
  S.payDebt(d1, { amount: 50000, wallet: w2, date: '2026-12-05' });
  assert.equal(bal().bal[w2], 400000);
  let info = C.debtInfo(st(), st().debts.find(d => d.id === d1));
  assert.deepEqual([info.paid, info.left, info.done], [50000, 100000, false]);
  const d2 = S.addDebt({ kind: 'utang', person: 'Ayah', amount: 1000000, date: '2026-12-02', due: '', note: '' }, w1);
  assert.equal(bal().bal[w1], 1000000);
  S.payDebt(d2, { amount: 300000, wallet: w1 });
  assert.equal(bal().bal[w1], 700000);
  const nw = C.netWorth(st());
  assert.equal(nw.piutang, 100000); assert.equal(nw.utang, 700000);
  assert.equal(nw.total, 400000 + 700000 + 100000 - 700000);
  S.payDebt(d1, { amount: 100000, wallet: '' }); // dicatat tanpa dompet
  assert.equal(C.debtInfo(st(), st().debts.find(d => d.id === d1)).done, true);
  assert.equal(bal().bal[w2], 400000);
  S.addSplit({ wallet: w2, date: '2026-12-10', cat: 'Makan & minum', note: 'Makan bareng', myShare: 47000, people: [{ name: 'A', amount: 47000 }, { name: 'B', amount: 47000 }, { name: 'C', amount: 47000 }] });
  assert.equal(bal().bal[w2], 400000 - 188000);
  const m = C.monthStats(st(), '2026-12');
  assert.equal(m.out, 47000); assert.equal(m.in, 0);
  assert.equal(C.netWorth(st()).piutang, 141000);
  S.deleteDebt(d2);
  assert.equal(bal().bal[w1], 0);
});

t('hapus target mengembalikan dana ke dompet', () => {
  fresh();
  const w = S.saveWallet({ name: 'BCA', type: 'Bank', start: 1000000 });
  const g = S.saveGoal({ name: 'Liburan', target: 500000, start: 0, deadline: '' });
  S.setRules({ roundTo: 5000, roundGoal: g });
  S.addTx({ type: 'save', dir: 1, amount: 200000, wallet: w, goal: g, date: '2026-12-01' });
  S.addTx({ type: 'out', amount: 1200, wallet: w, cat: 'Lainnya', date: '2026-12-02' });
  assert.equal(bal().bal[w], 1000000 - 200000 - 1200 - 3800);
  S.deleteGoal(g);
  assert.equal(bal().bal[w], 1000000 - 1200);
  assert.equal(st().rules.roundGoal, '');
});

t('anggaran, rencana tabungan dan usulan batas', () => {
  fresh();
  const w = S.saveWallet({ name: 'Tunai', type: 'Tunai', start: 0 });
  S.addTx({ type: 'out', amount: 60000, wallet: w, cat: 'Makan & minum', date: '2026-12-02' }, { round: false });
  S.addTx({ type: 'out', amount: 30000, wallet: w, cat: 'Makan & minum', date: '2026-12-04' }, { round: false });
  S.addTx({ type: 'out', amount: 20000, wallet: w, cat: 'Hiburan', date: '2026-12-05' }, { round: false });
  S.setBudgets({ 'Makan & minum': 100000, 'Hiburan': 0, 'Belanja': 50000 });
  const b = C.budgetStatus(st(), '2026-12', undefined, '2026-12-13');
  assert.equal(b.rows.length, 2);
  const mk = b.rows.find(r => r.cat === 'Makan & minum');
  assert.deepEqual([mk.spent, mk.left], [90000, 10000]);
  assert.equal(b.dleft, 19); assert.equal(b.unbudgeted, 20000); assert.equal(b.totalLimit, 150000);
  assert.equal(Math.round(mk.perDay), Math.round(10000 / 19));
  S.addTx({ type: 'out', amount: 100000, wallet: w, cat: 'Belanja', date: '2026-11-10' }, { round: false });
  assert.equal(C.avgByCat(st(), '2026-12', 3).Belanja, 100000);
  const gp = C.goalPlan({ target: 1200000, deadline: '2027-12-13' }, 0, '2026-12-13');
  assert.deepEqual([gp.months, gp.perMonth], [12, 100000]);
  assert.equal(C.goalPlan({ target: 100, deadline: '' }, 100, '2026-12-13').done, true);
  assert.equal(C.goalPlan({ target: 100, deadline: '2026-01-01' }, 10, '2026-12-13').overdue, true);
});

t('cadangan: ekspor, validasi, pulihkan', () => {
  fresh();
  const w = S.saveWallet({ name: 'BCA', type: 'Bank', start: 10 });
  S.addTx({ type: 'out', amount: 5, wallet: w, cat: 'Lainnya', date: '2026-12-01' });
  const before = JSON.stringify(st().tx), json = S.exportJSON();
  const { data, summary } = S.parseBackup(json);
  assert.equal(summary.tx, 1);
  S.resetAll(); assert.equal(st().tx.length, 0);
  S.restore(data); assert.equal(JSON.stringify(st().tx), before);
  assert.throws(() => S.parseBackup('bukan json'), /JSON/);
  assert.throws(() => S.parseBackup('{"wallets":[],"tx":[{"date":"x","type":"out","amount":1}]}'), /transaksi/);
  assert.throws(() => S.parseBackup('{"a":1}'), /cadangan/);
  // data tersimpan lalu dimuat ulang tetap sama
  S.load(); assert.equal(JSON.stringify(st().tx), before);
});

t('kategori kustom', () => {
  fresh();
  assert.equal(S.addCat('out', '  Hobi '), 'Hobi');
  assert.equal(S.addCat('out', 'hobi'), 'Hobi');
  assert.equal(S.addCat('out', 'makan & minum'), 'Makan & minum');
  assert.deepEqual(S.catList(st(), 'out').slice(-2), ['Hobi', 'Lainnya']);
  assert.equal(S.removeCat('out', 'Hobi'), true);
  assert.equal(S.removeCat('out', 'Belanja'), false);
});

t('data contoh konsisten dan catatan laporan tidak kosong', () => {
  const d = D.makeDemo(new Date(2026, 11, 13));
  const nw = C.netWorth(d);
  for (const v of Object.values(nw)) assert.ok(Number.isFinite(v));
  const b = C.balances(d);
  for (const v of Object.values(b.bal)) assert.ok(Number.isFinite(v));
  const ins = C.insights(d, '2026-12', undefined, '2026-12-13');
  assert.ok(ins.length >= 4);
  assert.ok(ins.every(x => !/undefined|NaN/.test(x)));
  assert.equal(C.dueList(d, '2026-12-13', 7).length, 2);
  assert.equal(C.debtDueList(d, '2026-12-13', 7).length, 1);
  assert.equal(C.yearSummary(d, 2026).length, 12);
  assert.equal(C.dailySeries(d, '2026-12').length, 31);
});

t('tampilan LCD', () => {
  assert.ok(L.lcdSVG(12345678).includes('12.345.678 rupiah'));
  assert.ok(L.lcdSVG(-250000).includes('minus 250.000'));
  assert.equal(L.lcdSVG(123456789012), '');
  assert.equal(L.lcdFits(123456789012), false);
  U.setHide(true); assert.ok(L.lcdSVG(5).includes('Saldo disembunyikan')); U.setHide(false);
});

t('ubah transaksi memperbarui setoran otomatis yang menempel', () => {
  fresh();
  const w = S.saveWallet({ name: 'BCA', type: 'Bank', start: 0 });
  const g = S.saveGoal({ name: 'Darurat', target: 5000000, start: 0, deadline: '' });
  S.setRules({ incomePct: 10, incomeGoal: g });
  const ids = S.addTx({ type: 'in', amount: 1000000, wallet: w, cat: 'Gaji', date: '2026-12-01', note: 'Gaji' });
  assert.equal(ids.length, 2);
  S.replaceTx(ids[0], { type: 'in', amount: 2000000, wallet: w, cat: 'Gaji', date: '2026-12-02', note: 'Gaji' });
  const kids = st().tx.filter(x => x.parent === ids[0]);
  assert.equal(kids.length, 1);
  assert.equal(kids[0].amount, 200000);
  assert.equal(kids[0].date, '2026-12-02');
  assert.equal(bal().bal[w], 1800000);
  assert.equal(bal().gs[g], 200000);
  S.replaceTx(ids[0], { type: 'out', amount: 50000, wallet: w, cat: 'Lainnya', date: '2026-12-02', note: 'x' });
  assert.equal(st().tx.filter(x => x.parent === ids[0]).length, 0);
  assert.equal(st().tx.find(x => x.id === ids[0]).type, 'out');
  // transaksi lama tanpa setoran tidak tiba-tiba membuat setoran saat diedit
  S.setRules({ incomePct: 0 });
  const [id2] = S.addTx({ type: 'in', amount: 100000, wallet: w, cat: 'Gaji', date: '2026-12-03', note: '' });
  S.setRules({ incomePct: 10, incomeGoal: g });
  S.replaceTx(id2, { type: 'in', amount: 300000, wallet: w, cat: 'Gaji', date: '2026-12-03', note: '' });
  assert.equal(st().tx.filter(x => x.parent === id2).length, 0);
});

t('ekspor CSV: titik koma, kutipan, urutan tanggal', () => {
  fresh();
  const w = S.saveWallet({ name: 'Tunai', type: 'Tunai', start: 0 });
  S.addTx({ type: 'out', amount: 25000, wallet: w, cat: 'Makan & minum', date: '2026-12-02', note: 'Nasi; "pedas"' });
  S.addTx({ type: 'in', amount: 3000000, wallet: w, cat: 'Gaji', date: '2026-11-30', note: '' });
  const csv = IO.toCSV(st());
  assert.ok(csv.startsWith('\ufeffTanggal;Jenis;Nominal;Dompet;Kategori;Catatan;Tujuan\r\n'));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[1].split(';')[0], '2026-11-30');
  assert.ok(lines[2].includes('"Nasi; ""pedas"""'));
  assert.equal(IO.toCSV(st(), '2026-12').trim().split('\r\n').length, 2);
});

t('titik ribuan LCD menempel di angka sebelah kirinya', () => {
  const svg = L.lcdSVG(50000, 5, 'x');
  assert.equal((svg.match(/<rect /g) || []).length, 1);
  assert.ok(svg.includes('<rect x="58" y="35"')); // titik setelah dua digit pertama: "50" lalu ".000"
  assert.equal((L.lcdSVG(12345678).match(/<rect /g) || []).length, 2);
});

t('urungkan hapus transaksi mengembalikan anak setoran dan saldo', () => {
  fresh();
  const w = S.saveWallet({ name: 'BCA', type: 'Bank', start: 0 });
  const g = S.saveGoal({ name: 'Darurat', target: 5000000, start: 0, deadline: '' });
  S.setRules({ incomePct: 10, incomeGoal: g });
  const ids = S.addTx({ type: 'in', amount: 1000000, wallet: w, cat: 'Gaji', date: '2026-12-01', note: 'Gaji' });
  const before = JSON.stringify(st().tx);
  const r = S.deleteTx(ids[0]);
  assert.equal(r.extra, 1);
  assert.equal(st().tx.length, 0);
  r.undo();
  assert.equal(JSON.stringify(st().tx), before);
  assert.equal(bal().bal[w], 900000); assert.equal(bal().gs[g], 100000);
  S.load(); assert.equal(st().tx.length, 2, 'hasil urungkan ikut tersimpan');
});

t('urungkan hapus target mengembalikan target, setoran, dan aturan', () => {
  fresh();
  const w = S.saveWallet({ name: 'BCA', type: 'Bank', start: 1000000 });
  const g = S.saveGoal({ name: 'Liburan', target: 500000, start: 0, deadline: '' });
  const g2 = S.saveGoal({ name: 'Motor', target: 900000, start: 0, deadline: '' });
  S.setRules({ incomePct: 10, incomeGoal: g, roundTo: 5000, roundGoal: g });
  S.addTx({ type: 'save', dir: 1, amount: 200000, wallet: w, goal: g, date: '2026-12-01' });
  S.addTx({ type: 'out', amount: 1200, wallet: w, cat: 'Lainnya', date: '2026-12-02' });
  const goals = JSON.stringify(st().goals), txs = JSON.stringify(st().tx);
  const r = S.deleteGoal(g);
  assert.equal(r.extra, 2); // satu setoran dan satu pembulatan
  r.undo();
  assert.equal(JSON.stringify(st().goals), goals);
  assert.equal(JSON.stringify(st().tx), txs);
  assert.deepEqual([st().rules.incomeGoal, st().rules.roundGoal], [g, g]);
  // aturan yang sudah diisi lagi sesudah hapus tidak ditimpa
  const r2 = S.deleteGoal(g);
  S.setRules({ incomeGoal: g2 });
  r2.undo();
  assert.deepEqual([st().rules.incomeGoal, st().rules.roundGoal], [g2, g]);
});

t('urungkan hapus utang mengembalikan catatan dan pembayaran', () => {
  fresh();
  const w = S.saveWallet({ name: 'BCA', type: 'Bank', start: 500000 });
  const d = S.addDebt({ kind: 'piutang', person: 'Rina', amount: 150000, date: '2026-12-01', due: '', note: '' }, w);
  S.payDebt(d, { amount: 50000, wallet: w, date: '2026-12-05' });
  const debts = JSON.stringify(st().debts), txs = JSON.stringify(st().tx);
  const r = S.deleteDebt(d);
  assert.equal(r.extra, 1, 'hanya pembayaran yang dihitung, bukan catatan awalnya');
  assert.equal(bal().bal[w], 500000);
  r.undo();
  assert.equal(JSON.stringify(st().debts), debts);
  assert.equal(JSON.stringify(st().tx), txs);
  assert.equal(bal().bal[w], 400000);
});

t('urungkan hapus tagihan berulang', () => {
  fresh();
  const w = S.saveWallet({ name: 'BCA', type: 'Bank', start: 0 });
  const r1 = S.saveRec({ name: 'Wifi', type: 'out', amount: 330000, wallet: w, cat: 'Tagihan', freq: 'monthly', next: '2026-12-25' });
  S.saveRec({ name: 'Listrik', type: 'out', amount: 100000, wallet: w, cat: 'Tagihan', freq: 'monthly', next: '2026-12-28' });
  const before = JSON.stringify(st().recurring);
  const r = S.deleteRec(r1);
  assert.equal(st().recurring.length, 1); assert.equal(r.extra, 0);
  r.undo();
  assert.equal(JSON.stringify(st().recurring), before);
});

t('urungkan hapus aset', () => {
  fresh();
  const a1 = S.saveAsset({ name: 'Emas', type: 'Emas', cost: 1, value: 2, updated: '2026-12-01' });
  S.saveAsset({ name: 'Motor', type: 'Kendaraan', cost: 3, value: 4, updated: '2026-12-01' });
  const before = JSON.stringify(st().assets);
  const r = S.deleteAsset(a1);
  assert.equal(st().assets.length, 1);
  r.undo();
  assert.equal(JSON.stringify(st().assets), before, 'urutan dan isi sama seperti semula');
});

t('urungkan anggaran dikosongkan', () => {
  fresh();
  S.setBudgets({ Belanja: 100000, Hiburan: 50000 });
  const r = S.setBudgets({});
  assert.deepEqual(st().budgets, {});
  r.undo();
  assert.deepEqual(st().budgets, { Belanja: 100000, Hiburan: 50000 });
  // anggaran yang diisi lagi sesudahnya tidak ditimpa
  const r2 = S.setBudgets({});
  S.setBudgets({ Belanja: 70000 });
  r2.undo();
  assert.deepEqual(st().budgets, { Belanja: 70000, Hiburan: 50000 });
});

t('urungkan tidak menimpa perubahan lain', () => {
  fresh();
  const w = S.saveWallet({ name: 'BCA', type: 'Bank', start: 1000000 });
  const g = S.saveGoal({ name: 'Liburan', target: 500000, start: 0, deadline: '' });
  S.addTx({ type: 'save', dir: 1, amount: 200000, wallet: w, goal: g, date: '2026-12-01' });
  const r = S.deleteGoal(g);
  const [id] = S.addTx({ type: 'out', amount: 30000, wallet: w, cat: 'Lainnya', date: '2026-12-03' });
  r.undo();
  assert.ok(st().tx.some(x => x.id === id), 'transaksi baru tetap ada');
  assert.equal(bal().bal[w], 1000000 - 200000 - 30000);
  // sesudah beralih ke data contoh, urungkan tidak menyelipkan data lama ke sana
  const r2 = S.deleteGoal(g);
  S.enterDemo(D.makeDemo(new Date(2026, 11, 13)));
  const n = st().goals.length;
  assert.equal(r2.undo(), false);
  assert.equal(st().goals.length, n);
  S.exitDemo();
  assert.equal(st().goals.length, 0, 'data asli tidak ikut berubah');
  // sesudah semua data dihapus, urungkan tidak mengisi ulang sebagian
  const r3 = S.deleteTx(id);
  S.resetAll();
  assert.equal(r3.undo(), false);
  assert.equal(st().tx.length, 0);
});

t('urungkan dipanggil dua kali tidak menggandakan', () => {
  fresh();
  const w = S.saveWallet({ name: 'Tunai', type: 'Tunai', start: 0 });
  const [id] = S.addTx({ type: 'out', amount: 1000, wallet: w, cat: 'Lainnya', date: '2026-12-01' });
  const r = S.deleteTx(id);
  r.undo(); r.undo();
  assert.equal(st().tx.length, 1);
  // id yang tidak ada: tidak ada yang terhapus, urungkan tidak berbuat apa-apa
  const none = S.deleteTx('tidak-ada');
  assert.equal(none.extra, 0);
  none.undo();
  assert.equal(st().tx.length, 1);
});

t('urungkan dibatalkan kalau data diganti dari tab lain', () => {
  fresh();
  const w = S.saveWallet({ name: 'Tunai', type: 'Tunai', start: 0 });
  const [id] = S.addTx({ type: 'out', amount: 1000, wallet: w, cat: 'Lainnya', date: '2026-12-01' });
  const r = S.deleteTx(id);
  mem.delete(S.KEY); // tab lain menghapus semua data
  S.reloadFromStorage();
  assert.equal(r.undo(), false, 'urungkan tidak boleh berbuat apa-apa');
  assert.equal(st().tx.length, 0, 'catatan lama tidak diselipkan ke data baru');
});

const dompet = (name, type, start = 0) => S.saveWallet({ name, type, start });

t('cocokkan saldo: selisih lebih, kurang, dan sama', () => {
  fresh();
  const w = dompet('GoPay', 'E-wallet', 100000);
  S.addTx({ type: 'out', amount: 25000, wallet: w, cat: 'Makan & minum', date: '2026-12-01' });
  assert.deepEqual(R.reconcile(st(), w, 100000), { book: 75000, actual: 100000, diff: 25000 });
  assert.deepEqual(R.reconcile(st(), w, 60000), { book: 75000, actual: 60000, diff: -15000 });
  assert.equal(R.reconcile(st(), w, 75000).diff, 0);
});

t('penyesuaian saldo menyamakan saldo tanpa nabung otomatis', () => {
  fresh();
  const w = dompet('DANA', 'E-wallet', 50000);
  const g = S.saveGoal({ name: 'Darurat', target: 1000000, start: 0, deadline: '' });
  S.setRules({ incomePct: 10, incomeGoal: g, roundTo: 10000, roundGoal: g });
  const up = S.addAdjustment(w, 12345, '2026-12-05');
  const t1 = st().tx.find(x => x.id === up);
  assert.deepEqual([t1.type, t1.amount, t1.cat, t1.note, t1.adj, t1.date], ['in', 12345, 'Penyesuaian', 'Penyesuaian saldo', true, '2026-12-05']);
  assert.equal(st().tx.length, 1, 'tidak ada setoran otomatis');
  assert.equal(bal().bal[w], 62345);
  const down = S.addAdjustment(w, -2345);
  const t2 = st().tx.find(x => x.id === down);
  assert.deepEqual([t2.type, t2.amount, t2.date], ['out', 2345, U.today()]);
  assert.equal(st().tx.length, 2, 'pembulatan otomatis juga tidak jalan');
  assert.equal(bal().bal[w], 60000);
  assert.equal(bal().gs[g], 0);
  // selisih nol tidak mencatat apa pun
  assert.equal(S.addAdjustment(w, 0), '');
  assert.equal(st().tx.length, 2);
});

t('penyesuaian tetap bertanda sesudah diubah dan tidak dibaca sebagai kebiasaan', () => {
  fresh();
  const w = dompet('BCA', 'Bank', 1000000);
  const ids = [1, 2, 3].map(d => S.addAdjustment(w, -50000, '2026-12-0' + d));
  const m = C.monthStats(st(), '2026-12');
  assert.equal(m.out, 150000, 'uangnya tetap masuk total keluar');
  assert.equal(m.cats.Penyesuaian, 150000);
  assert.equal(Object.keys(m.notes).length, 0, 'bukan kebiasaan belanja');
  assert.equal(m.wd.reduce((a, b) => a + b, 0), 0, 'bukan pola hari');
  S.replaceTx(ids[0], { type: 'out', amount: 40000, wallet: w, cat: 'Penyesuaian', date: '2026-12-01', note: 'Penyesuaian saldo' });
  assert.equal(st().tx.find(x => x.id === ids[0]).adj, true);
});

t('penyesuaian bukan belanja hari itu: grafik harian, terbesar, rata-rata, dan perkiraan', () => {
  fresh();
  const w = dompet('BCA', 'Bank', 5000000);
  S.addTx({ type: 'out', amount: 100000, wallet: w, cat: 'Makan & minum', date: '2026-12-02', note: 'Makan' }, { pct: false, round: false });
  S.addAdjustment(w, -900000, '2026-12-10');
  const m = C.monthStats(st(), '2026-12');
  assert.equal(m.out, 1000000, 'uangnya tetap masuk total keluar');
  assert.equal(m.days['2026-12-10'], undefined, 'tidak muncul sebagai belanja hari itu');
  assert.equal(C.dailySeries(st(), '2026-12')[9], 0);
  assert.equal(m.biggest.amount, 100000, 'penyesuaian bukan pengeluaran terbesar');
  const teks = C.insights(st(), '2026-12', undefined, '2026-12-10').join(' | ').replace(/\u00a0/g, ' ');
  assert.ok(teks.includes('Rata-rata keluar <b>Rp 10.000</b>'), teks);
  assert.ok(teks.includes('sekitar <b>Rp 1.210.000</b>'), 'penyesuaian ditambah sekali, tidak diteruskan: ' + teks);
});

t('bulan yang isinya hanya penyesuaian tidak menyebut rata-rata', () => {
  fresh();
  const w = dompet('BCA', 'Bank', 500000);
  S.addAdjustment(w, -200000, '2026-12-05');
  const teks = C.insights(st(), '2026-12', undefined, '2026-12-05').join(' | ');
  assert.ok(!teks.includes('Rata-rata'), teks);
});

t('tandai cocok menyimpan tanggal di dompet', () => {
  fresh();
  const w = dompet('OVO', 'E-wallet');
  S.markChecked(w, '2026-12-20');
  S.saveWallet({ id: w, name: 'OVO baru', type: 'E-wallet', start: 0 });
  assert.equal(st().wallets[0].checked, '2026-12-20', 'bertahan saat dompet diubah');
  S.markChecked(w);
  assert.equal(st().wallets[0].checked, U.today());
  S.markChecked(w, '');
  assert.equal('checked' in st().wallets[0], false, 'kosong = hapus tanda');
  S.load();
  assert.equal('checked' in st().wallets[0], false);
});

t('aplikasi untuk tiap dompet', () => {
  const ids = (name, type) => A.appsFor({ name, type }).map(a => a.id);
  assert.deepEqual(ids('GoPay', 'E-wallet'), ['gopay']);
  assert.deepEqual(ids('BCA utama', 'Bank'), ['bca']);
  assert.deepEqual(ids('Shopee Pay', 'E-wallet'), ['shopeepay']);
  assert.deepEqual(ids('BRImo', 'Bank'), ['bri']);
  assert.deepEqual(ids('Mandiri gajian', 'Bank'), ['mandiri']);
  assert.deepEqual(ids('DANA', 'E-wallet'), ['dana']);
  // "Dana darurat" di bank bukan aplikasi DANA; tawarkan semua aplikasi bank
  assert.deepEqual(ids('Dana darurat', 'Bank'), ['jago', 'bca', 'mandiri', 'bri', 'bni']);
  assert.deepEqual(ids('Brio', 'Bank'), ['jago', 'bca', 'mandiri', 'bri', 'bni']);
  assert.deepEqual(ids('Dompet X', 'E-wallet'), ['gopay', 'dana', 'ovo', 'shopeepay', 'linkaja']);
  assert.deepEqual(ids('Dompet saku', 'Tunai'), []);
  assert.deepEqual(ids('GoPay', 'Tunai'), ['gopay'], 'nama cocok walau jenisnya belum dipilih');
});

t('daftar aplikasi punya nama paket Android yang sah dan tidak ganda', () => {
  assert.equal(A.APPS.length, 10);
  const all = A.APPS.flatMap(a => a.pkgs);
  assert.equal(new Set(all).size, all.length);
  for (const p of all) assert.match(p, /^[a-z][a-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/);
  for (const a of A.APPS) assert.ok(a.name && a.words.length && (a.kind === 'E-wallet' || a.kind === 'Bank'), a.id);
});

t('hasil cocokkan saldo bisa diurungkan sekaligus', () => {
  fresh();
  const w = dompet('GoPay', 'E-wallet', 100000);
  S.markChecked(w, '2026-12-01');
  const r = S.applyReconcile(w, -12000);
  assert.equal(bal().bal[w], 88000);
  assert.equal(st().wallets[0].checked, U.today());
  assert.equal(r.undo(), true);
  assert.equal(bal().bal[w], 100000);
  assert.equal(st().tx.length, 0);
  assert.equal(st().wallets[0].checked, '2026-12-01', 'tanda cocok lama dikembalikan');
  // selisih nol: hanya menandai
  assert.equal(S.applyReconcile(w, 0).tx, '');
  assert.equal(st().tx.length, 0);
  assert.equal(st().wallets[0].checked, U.today());
  // sesudah semua data dihapus, urungkan tidak berbuat apa-apa
  const r2 = S.applyReconcile(w, 500);
  S.resetAll();
  assert.equal(r2.undo(), false);
  assert.equal(S.applyReconcile('tidak-ada', 500), null);
  assert.equal(st().tx.length, 0);
});

t('saldo menipis: hanya yang di bawah batas, urut dari yang paling sedikit', () => {
  fresh();
  dompet('Tunai', 'Tunai', 100000); dompet('BCA', 'Bank', 49999); dompet('OVO', 'E-wallet', 50000); dompet('DANA', 'E-wallet', -5000);
  assert.deepEqual(C.lowBalances(st(), 50000).map(x => [x.w.name, x.bal]), [['DANA', -5000], ['BCA', 49999]], 'saldo tepat di batas belum menipis');
  for (const mati of [0, -1, undefined, 'abc']) assert.deepEqual(C.lowBalances(st(), mati), [], 'batas ' + mati + ' berarti mati');
  fresh();
  assert.deepEqual(C.lowBalances(st(), 50000), [], 'tanpa dompet');
});

t('pengingat cadangan: mulai 20 transaksi, belum pernah atau lewat 14 hari', () => {
  fresh();
  const w = dompet('Tunai', 'Tunai'), catat = () => S.addTx({ type: 'in', amount: 1000, wallet: w, cat: 'Gaji', date: '2026-12-01', note: '' });
  for (let i = 0; i < 19; i++) catat();
  assert.deepEqual(C.backupDue(st(), '2026-12-20'), { due: false, days: null });
  catat();
  assert.deepEqual(C.backupDue(st(), '2026-12-20'), { due: true, days: null });
  S.setSettings({ lastBackup: '2026-12-06' });
  assert.deepEqual(C.backupDue(st(), '2026-12-20'), { due: false, days: 14 });
  S.setSettings({ lastBackup: '2026-12-05' });
  assert.deepEqual(C.backupDue(st(), '2026-12-20'), { due: true, days: 15 });
});

t('batas saldo menipis: data lama mendapat 0, cadangan membawanya', () => {
  mem.clear();
  mem.set(S.KEY, JSON.stringify({ v: 2, wallets: [], tx: [], settings: { theme: 'dark', hide: false, lastBackup: '', onboarded: true } }));
  S.load();
  assert.equal(st().settings.lowAt, 0);
  assert.equal(st().settings.theme, 'dark');
  const r = S.parseBackup(JSON.stringify({ app: 'bukukas', wallets: [], tx: [], settings: { lowAt: 75000 } }));
  assert.equal(r.data.settings.lowAt, 75000);
});

// ---- notifikasi ----
const notif = (over = {}, set = {}) => Object.assign({ wallets: [], goals: [], tx: [], budgets: {}, recurring: [], debts: [], assets: [], created: '2026-12-01T00:00:00.000Z',
  settings: Object.assign({ hide: false, lowAt: 0, lastBackup: '', nOn: true, nBills: true, nDebts: true, nLow: true, nDaily: false, nBackup: false }, set) }, over);
const PAGI = new Date(2026, 11, 20, 8, 0);
const ringkas = p => p.map(x => [x.kind, x.title, x.at.getMonth() + 1, x.at.getDate(), x.at.getHours()]);
const tagihan = (id, name, next, over) => Object.assign({ id, name, type: 'out', amount: 186000, freq: 'monthly', next, auto: false, active: true }, over);

t('rencana notifikasi: tagihan H-1 dan hari-H', () => {
  const s = notif({ recurring: [tagihan('r1', 'Netflix', '2026-12-22'), tagihan('r2', 'Otomatis', '2026-12-22', { auto: true }), tagihan('r3', 'Mati', '2026-12-22', { active: false }), tagihan('r4', 'Jauh', '2027-01-20')] });
  assert.deepEqual(ringkas(N.planNotifications(s, PAGI)), [['bill', 'Tagihan besok: Netflix', 12, 21, 9], ['bill', 'Tagihan hari ini: Netflix', 12, 22, 9]]);
  assert.equal(N.planNotifications(s, PAGI)[0].body, 'Rp 186.000 jatuh tempo besok');
  assert.deepEqual(ringkas(N.planNotifications(s, new Date(2026, 11, 21, 10, 0))), [['bill', 'Tagihan hari ini: Netflix', 12, 22, 9]], 'jam 09:00 H-1 sudah lewat');
  const masuk = notif({ recurring: [tagihan('g', 'Gaji', '2026-12-22', { type: 'in', amount: 7500000 })] });
  assert.equal(N.planNotifications(masuk, PAGI)[0].title, 'Pemasukan besok: Gaji');
  assert.deepEqual(N.planNotifications(notif({ recurring: s.recurring }, { nBills: false }), PAGI), []);
});

t('utang lunas tidak diingatkan', () => {
  const debts = [{ id: 'd1', kind: 'utang', person: 'Budi', amount: 100000, date: '2026-12-01', due: '2026-12-25' }, { id: 'd2', kind: 'piutang', person: 'Sari', amount: 50000, date: '2026-12-01', due: '2026-12-25' }, { id: 'd3', kind: 'utang', person: 'Tanpa tempo', amount: 1, date: '2026-12-01' }];
  const tx = [{ id: 't1', type: 'debt', debt: 'd1', role: 'pay', amount: 100000, dir: -1, wallet: '', date: '2026-12-02' }];
  const p = N.planNotifications(notif({ debts, tx }), PAGI);
  assert.deepEqual(ringkas(p), [['debt', 'Piutang jatuh tempo besok', 12, 24, 9], ['debt', 'Piutang jatuh tempo hari ini', 12, 25, 9]]);
  assert.equal(p[0].body, 'Dari Sari, sisa Rp 50.000');
  assert.deepEqual(N.planNotifications(notif({ debts, tx }, { nDebts: false }), PAGI), []);
});

t('terlambat: pukul 09:00 berikutnya (hari ini bila belum lewat)', () => {
  const s = notif({ recurring: [tagihan('r1', 'Listrik', '2026-12-18')], debts: [{ id: 'd1', kind: 'utang', person: 'Budi', amount: 100000, date: '2026-12-01', due: '2026-12-10' }] });
  const p = N.planNotifications(s, PAGI);
  assert.deepEqual(ringkas(p).map(x => [x[0], x[1], x[3], x[4]]).sort(), [['bill', 'Tagihan terlambat: Listrik', 20, 9], ['debt', 'Utang terlambat', 20, 9]]);
  assert.equal(p.find(x => x.kind === 'debt').body, 'Ke Budi, sisa Rp 100.000, jatuh tempo 10 Des');
  assert.equal(p.find(x => x.kind === 'bill').body, 'Rp 186.000, jatuh tempo 18 Des');
  assert.deepEqual(N.planNotifications(s, new Date(2026, 11, 20, 9, 30)).map(x => x.at.getDate()), [21, 21], 'sudah lewat 09:00');
});

t('saldo menipis pukul 09:00 berikutnya', () => {
  const wallets = [{ id: 'a', name: 'Tunai', start: 10000 }, { id: 'b', name: 'BCA', start: 200000 }];
  const p = N.planNotifications(notif({ wallets }, { lowAt: 50000 }), PAGI);
  assert.deepEqual(ringkas(p), [['low', 'Saldo menipis', 12, 20, 9]]);
  assert.equal(p[0].body, 'Tunai di bawah Rp 50.000');
  assert.deepEqual(ringkas(N.planNotifications(notif({ wallets }, { lowAt: 50000 }), new Date(2026, 11, 20, 10, 0))), [['low', 'Saldo menipis', 12, 21, 9]]);
  const banyak = ['A', 'B', 'C', 'D', 'E'].map((n, i) => ({ id: n, name: n, start: i }));
  assert.equal(N.planNotifications(notif({ wallets: banyak }, { lowAt: 50000 }), PAGI)[0].body, 'A, B, C dan 2 lainnya di bawah Rp 50.000');
  assert.deepEqual(N.planNotifications(notif({ wallets }, { lowAt: 0 }), PAGI), []);
  assert.deepEqual(N.planNotifications(notif({ wallets }, { lowAt: 50000, nLow: false }), PAGI), []);
});

t('catat harian pukul 20:00 dan cadangan tiap 7 hari', () => {
  const tx = [{ id: 't', type: 'in', amount: 1, wallet: 'w', date: '2026-12-01' }];
  const p = N.planNotifications(notif({ tx }, { nDaily: true, nBackup: true, lastBackup: '2026-12-16' }), new Date(2026, 11, 20, 21, 0));
  assert.deepEqual(ringkas(p), [['daily', 'Catat keuangan hari ini', 12, 21, 20], ['backup', 'Cadangkan catatanmu', 12, 23, 19]]);
  assert.equal(p[0].every, 'day');
  const lama = N.planNotifications(notif({ tx }, { nBackup: true, lastBackup: '2026-11-01' }), new Date(2026, 11, 20, 21, 0));
  assert.deepEqual(ringkas(lama).map(x => [x[2], x[3]]), [[12, 27]], 'kelipatan 7 hari berikutnya');
  const belum = N.planNotifications(notif({ tx }, { nBackup: true }), PAGI);
  assert.deepEqual(ringkas(belum).map(x => [x[2], x[3]]), [[12, 22]], 'belum pernah: dihitung dari tanggal mulai (1 Des)');
  assert.deepEqual(N.planNotifications(notif({}, { nBackup: true }), PAGI), [], 'tanpa catatan tidak perlu cadangan');
});

t('nominal disembunyikan di notifikasi', () => {
  const s = notif({ wallets: [{ id: 'a', name: 'Tunai', start: 10 }], recurring: [tagihan('r1', 'Netflix', '2026-12-22'), tagihan('r2', 'Listrik', '2026-12-01')], debts: [{ id: 'd1', kind: 'utang', person: 'Budi', amount: 123456, date: '2026-12-01', due: '2026-12-25' }, { id: 'd2', kind: 'piutang', person: 'Sari', amount: 654321, date: '2026-12-01', due: '2026-12-05' }] }, { hide: true, lowAt: 50000 });
  const p = N.planNotifications(s, PAGI);
  assert.equal(p.length, 7);
  for (const x of p) assert.ok(!/Rp|186|123|654|50\.000/.test(x.title + ' ' + x.body), 'bocor: ' + x.title + ' | ' + x.body);
  assert.equal(p.find(x => x.kind === 'low').body, 'Tunai di bawah batas');
});

t('mati bila nOn salah', () => {
  const s = notif({ recurring: [tagihan('r1', 'Netflix', '2026-12-22')] }, { nOn: false, nDaily: true });
  assert.deepEqual(N.planNotifications(s, PAGI), []);
});

t('id notifikasi stabil, positif 31 bit, dan unik', () => {
  const s = notif({ wallets: [{ id: 'a', name: 'Tunai', start: 10 }], recurring: [tagihan('r1', 'Netflix', '2026-12-22'), tagihan('r2', 'Wifi', '2026-12-22')] }, { lowAt: 50000, nDaily: true });
  const a = N.planNotifications(s, PAGI).map(x => x.id), b = N.planNotifications(s, PAGI).map(x => x.id);
  assert.deepEqual(a, b);
  assert.equal(new Set(a).size, a.length);
  for (const id of [...a, N.SAMPLE_ID]) assert.ok(Number.isInteger(id) && id > 0 && id < 2147483648, String(id));
  assert.ok(!a.includes(N.SAMPLE_ID));
});

t('data lama mendapat notifikasi mati dan pilihan bawaan', () => {
  mem.clear();
  mem.set(S.KEY, JSON.stringify({ v: 2, wallets: [], tx: [], settings: { theme: 'auto', hide: false, lastBackup: '', onboarded: true } }));
  S.load();
  const { nOn, nBills, nDebts, nLow, nDaily, nBackup } = st().settings;
  assert.deepEqual([nOn, nBills, nDebts, nLow, nDaily, nBackup], [false, true, true, true, false, true]);
});

// plugin tiruan untuk sinkron jadwal
function tiruan(display = 'granted', minta = display) {
  const calls = [], tunggu = () => new Promise(r => setTimeout(r, 1));
  const ln = {
    getPending: async () => { await tunggu(); return { notifications: [{ id: 5 }, { id: N.SAMPLE_ID }] }; },
    cancel: async o => { calls.push(['cancel', o.notifications.map(n => n.id)]); },
    checkPermissions: async () => ({ display }),
    requestPermissions: async () => { calls.push(['request']); return { display: minta }; },
    createChannel: async c => { calls.push(['channel', c.id]); },
    schedule: async o => { await tunggu(); calls.push(['schedule', o.notifications]); }
  };
  globalThis.window = { Capacitor: { Plugins: { LocalNotifications: ln } } };
  return calls;
}
const DUA = () => notif({ recurring: [tagihan('r1', 'Netflix', '2026-12-22')] });

await ta('sinkron membatalkan yang lama lalu menjadwalkan ulang', async () => {
  const calls = tiruan();
  assert.deepEqual(await N.syncNotifications(DUA(), PAGI), { ok: true, scheduled: 2 });
  assert.deepEqual(calls.map(c => c[0]), ['cancel', 'channel', 'schedule']);
  assert.deepEqual(calls[0][1], [5], 'contoh yang menunggu tidak ikut dibatalkan');
  const n = calls[2][1][0];
  assert.equal(n.channelId, 'bukukas'); assert.equal(n.smallIcon, 'ic_stat_bukukas');
  assert.ok(n.schedule.at instanceof Date && n.schedule.allowWhileIdle);
  const c2 = tiruan();
  await N.syncNotifications(notif({}, { nDaily: true }), PAGI);
  assert.deepEqual(c2[2][1][0].schedule, { on: { hour: 20, minute: 0 }, allowWhileIdle: true });
  const c3 = tiruan();
  assert.deepEqual(await N.syncNotifications(notif({ recurring: [tagihan('r1', 'Netflix', '2026-12-22')] }, { nOn: false }), PAGI), { ok: true, scheduled: 0 });
  assert.deepEqual(c3.map(c => c[0]), ['cancel'], 'dimatikan: hanya membatalkan');
});

await ta('sinkron berurutan, tidak saling menyela', async () => {
  const calls = tiruan();
  await Promise.all([N.syncNotifications(DUA(), PAGI), N.syncNotifications(DUA(), PAGI)]);
  assert.deepEqual(calls.map(c => c[0]), ['cancel', 'channel', 'schedule', 'cancel', 'channel', 'schedule']);
});

await ta('izin ditolak: tidak menjadwalkan dan melaporkan alasan', async () => {
  const calls = tiruan('denied');
  assert.deepEqual(await N.syncNotifications(DUA(), PAGI), { ok: false, scheduled: 0, reason: 'denied' });
  assert.ok(!calls.some(c => c[0] === 'schedule'));
  assert.equal(await N.enableNotifications(), 'denied');
  tiruan('prompt', 'granted');
  assert.equal(await N.enableNotifications(), 'granted');
  assert.equal(await N.sendSample(PAGI), 'denied', 'contoh butuh izin yang sudah diberikan');
  const c2 = tiruan();
  assert.equal(await N.sendSample(PAGI), 'ok');
  assert.equal(c2.at(-1)[1][0].id, N.SAMPLE_ID);
});

await ta('kanal tidak didukung (Android di bawah 8): tetap dijadwalkan', async () => {
  const calls = tiruan();
  window.Capacitor.Plugins.LocalNotifications.createChannel = async () => { throw new Error('unavailable'); };
  assert.deepEqual(await N.syncNotifications(DUA(), PAGI), { ok: true, scheduled: 2 });
  assert.ok(calls.some(c => c[0] === 'schedule'));
  assert.equal(await N.sendSample(PAGI), 'ok');
});

await ta('izin hilang dilaporkan walau belum ada yang perlu dijadwalkan', async () => {
  tiruan('prompt');
  assert.deepEqual(await N.syncNotifications(notif(), PAGI), { ok: false, scheduled: 0, reason: 'denied' });
});

await ta('web: tidak melakukan apa pun', async () => {
  assert.deepEqual(await N.syncNotifications(DUA(), PAGI), { ok: false, scheduled: 0, reason: 'unsupported' });
  assert.equal(await N.enableNotifications(), 'unsupported');
  assert.equal(await N.sendSample(PAGI), 'unsupported');
});

// ---- widget Android ----
const widgetData = (set = {}) => notif({
  wallets: [{ id: 'w', name: 'Tunai', start: 500000 }, { id: 'b', name: 'BCA', start: 20000 }],
  tx: [{ id: 't1', type: 'out', amount: 18000, wallet: 'w', date: '2026-12-19', cat: 'Makan' }, { id: 't0', type: 'out', amount: 9999, wallet: 'w', date: '2026-11-30' }],
  recurring: [tagihan('r1', 'Netflix', '2026-12-28'), tagihan('r2', 'Listrik', '2026-12-18'), tagihan('r3', 'Gaji', '2026-12-25', { type: 'in', amount: 7500000 }), tagihan('r4', 'Otomatis', '2026-12-21', { auto: true })],
  debts: [{ id: 'd1', kind: 'utang', person: 'Budi', amount: 100000, date: '2026-12-01', due: '2026-12-22' }]
}, Object.assign({ lowAt: 50000, wBal: true }, set));

t('potret widget: saldo dompet, keluar bulan ini, dan 3 pengingat terdekat', () => {
  const p = Wg.widgetSnapshot(widgetData(), '2026-12-20', 1234);
  assert.equal(p.v, 1); assert.equal(p.ts, 1234); assert.equal(p.show, true);
  assert.equal(p.total, 'Rp 492.001');
  assert.equal(p.month, 'Keluar Des Rp 18.000');
  assert.deepEqual(p.lines, [{ label: 'Terlambat 18 Des · Listrik', amount: 'Rp 186.000' }, { label: '22 Des · Utang Budi', amount: 'Rp 100.000' }, { label: '25 Des · Gaji', amount: '+Rp 7.500.000' }]);
});

t('potret widget: saldo menipis mengisi baris yang kosong', () => {
  const s = widgetData();
  s.recurring = [tagihan('r1', 'Netflix', '2026-12-28')]; s.debts = [];
  assert.deepEqual(Wg.widgetSnapshot(s, '2026-12-20').lines, [{ label: '28 Des · Netflix', amount: 'Rp 186.000' }, { label: 'BCA menipis', amount: 'Rp 20.000' }]);
});

t('potret widget: angka disembunyikan atau saldo dimatikan tidak membocorkan nominal', () => {
  for (const [set, pesan] of [[{ hide: true }, 'Angka disembunyikan'], [{ wBal: false }, 'Saldo disembunyikan']]) {
    const s = widgetData(set);
    s.recurring = [tagihan('r1', 'Netflix', '2026-12-28')];
    const p = Wg.widgetSnapshot(s, '2026-12-20');
    assert.equal(p.show, false);
    assert.equal(p.total, '••••••');
    assert.equal(p.month, pesan);
    assert.deepEqual(p.lines, ['22 Des · Utang Budi', '28 Des · Netflix', 'BCA menipis'].map(label => ({ label, amount: '' })));
    assert.ok(!/Rp|\d{1,3}\.\d{3}|492001/.test(JSON.stringify(p)), 'bocor: ' + JSON.stringify(p));
  }
});

t('potret widget: tanpa dompet', () => {
  const p = Wg.widgetSnapshot(notif({}, { wBal: true }), '2026-12-20');
  assert.deepEqual([p.total, p.month, p.lines], ['—', 'Belum ada dompet', []]);
});

t('data lama: saldo widget tampil secara bawaan', () => {
  mem.clear();
  mem.set(S.KEY, JSON.stringify({ v: 2, wallets: [], tx: [], settings: { theme: 'auto', hide: false, lastBackup: '', onboarded: true } }));
  S.load();
  assert.equal(st().settings.wBal, true);
});

await ta('potret widget didorong ke plugin, galat ditelan, di web tidak apa-apa', async () => {
  const calls = [];
  globalThis.window = { Capacitor: { Plugins: { BukuKas: { setWidgetData: async o => { calls.push(JSON.parse(o.json)); } } } } };
  await Wg.pushWidget(widgetData(), '2026-12-20', 5);
  assert.deepEqual(calls, [Wg.widgetSnapshot(widgetData(), '2026-12-20', 5)]);
  window.Capacitor.Plugins.BukuKas.setWidgetData = async () => { throw new Error('not implemented'); };
  await Wg.pushWidget(widgetData(), '2026-12-20', 5);
  delete globalThis.window;
  await Wg.pushWidget(widgetData(), '2026-12-20', 5);
});

console.log(`\n${ok} kelompok uji lulus` + (process.exitCode ? ', ada yang gagal' : ''));
