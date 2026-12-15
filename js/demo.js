// Data contoh untuk tombol "Lihat contoh dulu". Tidak pernah disimpan ke penyimpanan.
import { iso, ymOf, monthShift, addDays, parseISO, dim } from './util.js';

export function makeDemo(now = new Date()) {
  const td = iso(now), cm = ymOf(now);
  const W = { t: 'dw1', b: 'dw2', g: 'dw3' }, G = { a: 'dg1', b: 'dg2' };
  const nextDay = day => { // tanggal terdekat setelah hari ini dengan tanggal `day`
    for (let k = 0; k < 3; k++) {
      const t = new Date(now.getFullYear(), now.getMonth() + k, 1);
      t.setDate(Math.min(day, dim(t.getFullYear(), t.getMonth())));
      if (iso(t) > td) return iso(t);
    }
  };
  const s = {
    v: 2, created: now.toISOString(),
    wallets: [
      { id: W.t, name: 'Tunai', type: 'Tunai', start: 250000, order: 1 },
      { id: W.b, name: 'BCA', type: 'Bank', start: 2400000, order: 2 },
      { id: W.g, name: 'GoPay', type: 'E-wallet', start: 120000, order: 3 }],
    goals: [
      { id: G.a, name: 'Dana darurat', target: 15000000, start: 1500000, deadline: addDays(td, 420), order: 1 },
      { id: G.b, name: 'Liburan Bali', target: 6000000, start: 0, deadline: addDays(td, 210), order: 2 }],
    budgets: { 'Makan & minum': 1500000, 'Transportasi': 400000, 'Belanja': 700000, 'Hiburan': 200000, 'Tagihan': 2000000 },
    recurring: [
      { id: 'dr1', name: 'Wifi IndiHome', type: 'out', amount: 330000, wallet: W.b, cat: 'Tagihan', freq: 'monthly', next: addDays(td, 4), day: parseISO(addDays(td, 4)).getDate(), auto: false, active: true },
      { id: 'dr2', name: 'Netflix', type: 'out', amount: 54000, wallet: W.g, cat: 'Hiburan', freq: 'monthly', next: addDays(td, 2), day: parseISO(addDays(td, 2)).getDate(), auto: true, active: true },
      { id: 'dr3', name: 'Gaji bulanan', type: 'in', amount: 7500000, wallet: W.b, cat: 'Gaji', freq: 'monthly', next: nextDay(1), day: 1, auto: true, active: true }],
    debts: [
      { id: 'dd1', kind: 'piutang', person: 'Rina', amount: 150000, date: addDays(td, -10), due: addDays(td, 5), note: 'Talangin makan siang tim' },
      { id: 'dd2', kind: 'utang', person: 'Ayah', amount: 1000000, date: addDays(td, -20), due: addDays(td, 25), note: 'Pinjam untuk servis motor' }],
    assets: [
      { id: 'da1', name: 'Emas batangan 5 g', type: 'Emas', cost: 5600000, value: 6050000, updated: addDays(td, -3) },
      { id: 'da2', name: 'Reksa dana pasar uang', type: 'Reksa dana', cost: 3000000, value: 3120000, updated: addDays(td, -3) }],
    cats: { out: [], in: [] },
    rules: { incomePct: 0, incomeGoal: '', roundTo: 0, roundGoal: '' },
    settings: { theme: 'auto', hide: false, lastBackup: td, onboarded: true },
    tx: []
  };
  let k = 0;
  const add = (mo, day, type, amount, cat, wallet, note, extra) => {
    const m = monthShift(cm, mo), d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, day);
    if (iso(d) > td) return; k++;
    s.tx.push(Object.assign({ id: 'dt' + k, type, amount, cat, wallet, note, date: iso(d), ts: d.getTime() + k }, extra || {}));
  };
  const fa = [28000, 45000, 22000, 60000, 35000, 18000, 52000, 30000, 25000, 75000, 40000, 33000];
  const fn = ['Makan siang', 'Kopi susu', 'Nasi padang', 'Makan malam', 'Bakso', 'Kopi susu', 'Ayam geprek', 'Makan siang', 'Kopi susu', 'Makan bareng teman', 'Mie ayam', 'Makan siang'];
  const fd = [3, 5, 7, 9, 12, 14, 16, 19, 21, 23, 26, 28];
  [-2, -1, 0].forEach(mo => {
    add(mo, 1, 'in', 7500000, 'Gaji', W.b, 'Gaji bulanan');
    add(mo, 2, 'transfer', 700000, '', W.b, 'Tarik tunai', { toWallet: W.t });
    add(mo, 2, 'out', 1200000, 'Tagihan', W.b, 'Bayar kos');
    add(mo, 3, 'out', 330000, 'Tagihan', W.b, 'Wifi IndiHome');
    add(mo, 3, 'out', 200000, 'Tagihan', W.g, 'Token listrik');
    add(mo, 4, 'save', 1000000, '', W.b, '', { goal: G.a, dir: 1 });
    add(mo, 5, 'transfer', 500000, '', W.b, 'Top up GoPay', { toWallet: W.g });
    add(mo, 5, 'save', 500000, '', W.b, '', { goal: G.b, dir: 1 });
    fd.forEach((day, i) => add(mo, day, 'out', fa[(i + mo + 2) % 12], 'Makan & minum', i % 2 ? W.g : W.t, fn[i]));
    [[6, 35000, 'Bensin'], [13, 25000, 'Ojek online'], [20, 50000, 'Bensin'], [27, 20000, 'Parkir']].forEach(x => add(mo, x[0], 'out', x[1], 'Transportasi', W.t, x[2]));
    add(mo, 17, 'out', 320000 + mo * 20000, 'Belanja', W.b, 'Belanja bulanan');
    add(mo, 15, 'out', 85000, 'Hiburan', W.t, 'Nonton');
    add(mo, 8, 'out', 54000, 'Hiburan', W.g, 'Netflix');
  });
  add(-1, 22, 'out', 180000, 'Belanja', W.b, 'Baju');
  add(-1, 11, 'out', 120000, 'Kesehatan', W.b, 'Obat flu');
  add(0, 8, 'in', 1500000, 'Usaha', W.g, 'Proyek desain lepas');
  // utang dan piutang: transaksi terkait
  s.tx.push({ id: 'dtd1', type: 'debt', debt: 'dd1', role: 'open', dir: -1, amount: 150000, wallet: W.g, date: addDays(td, -10), note: 'Rina', ts: 1 });
  s.tx.push({ id: 'dtd2', type: 'debt', debt: 'dd1', role: 'pay', dir: 1, amount: 50000, wallet: W.g, date: addDays(td, -4), note: 'Rina', ts: 2 });
  s.tx.push({ id: 'dtd3', type: 'debt', debt: 'dd2', role: 'open', dir: 1, amount: 1000000, wallet: W.b, date: addDays(td, -20), note: 'Ayah', ts: 3 });
  return s;
}
