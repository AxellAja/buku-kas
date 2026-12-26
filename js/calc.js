// Perhitungan murni dari data. Tidak menyentuh DOM atau penyimpanan, sehingga bisa diuji di Node.
import { esc, clamp, today, ymOf, monthShift, daysInYM, daysBetween, parseISO, mname, DAYF, pct, rp, pad } from './util.js';

export function balances(s) {
  const bal = {}, gs = {};
  s.wallets.forEach(w => { bal[w.id] = +w.start || 0; });
  s.goals.forEach(g => { gs[g.id] = +g.start || 0; });
  for (const t of s.tx) {
    const a = +t.amount || 0, k = t.dir === -1 ? -1 : 1;
    if (t.type === 'in') { if (t.wallet in bal) bal[t.wallet] += a; }
    else if (t.type === 'out') { if (t.wallet in bal) bal[t.wallet] -= a; }
    else if (t.type === 'transfer') { if (t.wallet in bal) bal[t.wallet] -= a; if (t.toWallet in bal) bal[t.toWallet] += a; }
    else if (t.type === 'save') { if (t.wallet in bal) bal[t.wallet] -= a * k; if (t.goal in gs) gs[t.goal] += a * k; }
    else if (t.type === 'debt') { if (t.wallet in bal) bal[t.wallet] += a * k; }
  }
  return { bal, gs };
}

export function debtInfo(s, d) {
  let paid = 0;
  for (const t of s.tx) if (t.type === 'debt' && t.debt === d.id && t.role === 'pay') paid += +t.amount || 0;
  const left = Math.max(0, (+d.amount || 0) - paid);
  return { paid, left, done: left <= 0, pct: d.amount > 0 ? clamp(paid / d.amount * 100, 0, 100) : 0 };
}

export function netWorth(s) {
  const { bal, gs } = balances(s);
  const wallets = s.wallets.reduce((x, w) => x + (bal[w.id] || 0), 0);
  const goals = s.goals.reduce((x, g) => x + (gs[g.id] || 0), 0);
  const assets = s.assets.reduce((x, a) => x + (+a.value || 0), 0);
  let utang = 0, piutang = 0;
  for (const d of s.debts) { const i = debtInfo(s, d); if (d.kind === 'utang') utang += i.left; else piutang += i.left; }
  return { wallets, goals, assets, piutang, utang, total: wallets + goals + assets + piutang - utang };
}

// ---- statistik bulanan ----
let cache = { s: null, ver: null, map: null };
export function monthIndex(s, ver) {
  if (ver != null && cache.s === s && cache.ver === ver && cache.map) return cache.map;
  const map = new Map();
  for (const t of s.tx) { const ym = t.date.slice(0, 7); let a = map.get(ym); if (!a) map.set(ym, a = []); a.push(t); }
  cache = { s, ver, map };
  return map;
}
export function monthStats(s, ym, ver) {
  const list = monthIndex(s, ver).get(ym) || [];
  const r = { in: 0, out: 0, adjOut: 0, save: 0, cats: {}, incats: {}, days: {}, notes: {}, wd: [0, 0, 0, 0, 0, 0, 0], n: list.length, biggest: null };
  for (const t of list) {
    const a = +t.amount || 0;
    if (t.type === 'in') { r.in += a; const c = t.cat || 'Lainnya'; r.incats[c] = (r.incats[c] || 0) + a; }
    else if (t.type === 'out') {
      r.out += a;
      const c = t.cat || 'Lainnya'; r.cats[c] = (r.cats[c] || 0) + a;
      // Penyesuaian saldo dicatat di hari mencocokkan, bukan hari belanjanya: ikut total dan kategori saja.
      if (t.adj) { r.adjOut += a; continue; }
      r.days[t.date] = (r.days[t.date] || 0) + a;
      r.wd[parseISO(t.date).getDay()] += a;
      const nk = String(t.note || '').trim().toLowerCase();
      if (nk) { const e = r.notes[nk] || (r.notes[nk] = { label: String(t.note).trim(), n: 0, sum: 0 }); e.n++; e.sum += a; }
      if (!r.biggest || a > r.biggest.amount) r.biggest = t;
    } else if (t.type === 'save') r.save += a * (t.dir === -1 ? -1 : 1);
  }
  return r;
}
export function dailySeries(s, ym, ver) {
  const st = monthStats(s, ym, ver), n = daysInYM(ym), arr = [];
  for (let d = 1; d <= n; d++) arr.push(st.days[ym + '-' + pad(d)] || 0);
  return arr;
}
export function yearSummary(s, y, ver) {
  const rows = [];
  for (let m = 1; m <= 12; m++) { const ym = y + '-' + pad(m), st = monthStats(s, ym, ver); rows.push({ ym, in: st.in, out: st.out, save: st.save, net: st.in - st.out, n: st.n }); }
  return rows;
}

// ---- anggaran ----
export function budgetStatus(s, ym, ver, td = today()) {
  const st = monthStats(s, ym, ver), cur = ym === ymOf(td);
  const dleft = cur ? daysInYM(ym) - Number(td.slice(8)) + 1 : 0;
  const rows = Object.entries(s.budgets).filter(([, v]) => v > 0).map(([cat, limit]) => {
    const spent = st.cats[cat] || 0;
    return { cat, limit, spent, left: limit - spent, pct: spent / limit, perDay: dleft > 0 ? Math.max(0, (limit - spent) / dleft) : 0 };
  }).sort((a, b) => b.pct - a.pct);
  const totalLimit = rows.reduce((x, r) => x + r.limit, 0), totalSpent = rows.reduce((x, r) => x + r.spent, 0);
  return { rows, totalLimit, totalSpent, totalLeft: totalLimit - totalSpent, unbudgeted: Math.max(0, st.out - totalSpent), dleft, cur, perDay: dleft > 0 ? Math.max(0, (totalLimit - totalSpent) / dleft) : 0 };
}
// Usulan batas: rata-rata beberapa bulan sebelumnya, dibulatkan ke atas per Rp 10.000.
export function avgByCat(s, ym, n = 3, ver) {
  const sums = {}; let k = 0;
  for (let i = 1; i <= n; i++) {
    const st = monthStats(s, monthShift(ym, -i), ver);
    if (st.out > 0) { k++; for (const [c, v] of Object.entries(st.cats)) sums[c] = (sums[c] || 0) + v; }
  }
  const out = {};
  if (k) for (const c in sums) out[c] = Math.ceil(sums[c] / k / 10000) * 10000;
  return out;
}

// ---- jatuh tempo ----
export function dueList(s, td = today(), horizon = 7) {
  return s.recurring.filter(r => r.active !== false).map(r => ({ r, days: daysBetween(td, r.next) })).filter(x => x.days <= horizon).sort((a, b) => a.days - b.days);
}
export function debtDueList(s, td = today(), horizon = 7) {
  return s.debts.map(d => ({ d, info: debtInfo(s, d) })).filter(x => !x.info.done && x.d.due)
    .map(x => Object.assign(x, { days: daysBetween(td, x.d.due) })).filter(x => x.days <= horizon).sort((a, b) => a.days - b.days);
}

// Dompet yang saldonya di bawah batas, dari yang paling sedikit. Batas 0 atau kosong berarti dimatikan.
export function lowBalances(s, threshold) {
  const min = +threshold || 0;
  if (min <= 0) return [];
  const { bal } = balances(s);
  return s.wallets.map(w => ({ w, bal: bal[w.id] || 0 })).filter(x => x.bal < min).sort((a, b) => a.bal - b.bal);
}

// Cadangan perlu diingatkan: mulai 20 transaksi, belum pernah dicadangkan atau sudah lewat 14 hari.
export function backupDue(s, td = today()) {
  const days = s.settings.lastBackup ? daysBetween(s.settings.lastBackup, td) : null;
  return { due: s.tx.length >= 20 && (days === null || days > 14), days };
}

// ---- target tabungan ----
export function goalPlan(g, saved, td = today()) {
  const target = +g.target || 0, left = Math.max(0, target - saved);
  if (target > 0 && saved >= target) return { done: true, left: 0, pct: 100 };
  const p = target ? clamp(saved / target * 100, 0, 100) : 0;
  if (!g.deadline) return { done: false, left, pct: p, noDeadline: true };
  const days = daysBetween(td, g.deadline);
  if (days < 0) return { done: false, left, pct: p, overdue: true, daysLate: -days };
  const months = Math.max(1, Math.ceil(days / 30.44));
  return { done: false, left, pct: p, months, days, perMonth: Math.ceil(left / months / 1000) * 1000 };
}

// ---- catatan otomatis untuk laporan ----
export function insights(s, ym, ver, td = today()) {
  const out = [], st = monthStats(s, ym, ver), pm = monthShift(ym, -1), pv = monthStats(s, pm, ver), cur = ym === ymOf(td);
  const cats = Object.entries(st.cats).sort((a, b) => b[1] - a[1]);
  if (cats.length) out.push('Pengeluaran terbesar: <b>' + esc(cats[0][0]) + '</b> (' + pct(cats[0][1], st.out) + '% dari total).');
  if (pv.out > 0 && st.out > 0) {
    const ch = Math.round((st.out - pv.out) / pv.out * 100);
    out.push(ch === 0 ? 'Pengeluaran sama seperti ' + mname(pm) + '.' : 'Pengeluaran <b>' + Math.abs(ch) + '% ' + (ch > 0 ? 'lebih tinggi' : 'lebih rendah') + '</b> dari ' + mname(pm) + '.');
  }
  let jump = null;
  for (const [c, v] of cats) { const p = pv.cats[c] || 0; if (p >= 50000 && v >= 100000 && v >= p * 1.3 && (!jump || v - p > jump.d)) jump = { c, v, p, d: v - p }; }
  if (jump) out.push('<b>' + esc(jump.c) + '</b> naik ' + Math.round((jump.v - jump.p) / jump.p * 100) + '% (' + rp(jump.p) + ' jadi ' + rp(jump.v) + ').');
  const habit = Object.values(st.notes).filter(x => x.n >= 3).sort((a, b) => b.sum - a.sum)[0];
  if (habit) out.push('Kebiasaan: <b>' + esc(habit.label) + '</b> muncul ' + habit.n + ' kali, total ' + rp(habit.sum) + '.');
  if (st.in > 0 && st.out > 0) {
    const rate = Math.round((st.in - st.out) / st.in * 100);
    out.push(rate >= 0 ? 'Kamu menyisakan <b>' + rate + '%</b> dari pemasukan bulan ini.' : 'Pengeluaran <b>melebihi pemasukan</b> sebesar ' + rp(st.out - st.in) + '.');
  }
  if (st.out > st.adjOut) {
    // penyesuaian terjadi sekali, jadi tidak ikut dirata-rata dan diteruskan ke sisa bulan
    const day = cur ? Number(td.slice(8)) : daysInYM(ym), harian = (st.out - st.adjOut) / day;
    out.push('Rata-rata keluar <b>' + rp(Math.round(harian)) + '</b> per hari.');
    if (cur && day >= 5 && day < daysInYM(ym)) out.push('Kalau pola ini berlanjut, total bulan ini sekitar <b>' + rp(Math.round((st.adjOut + harian * daysInYM(ym)) / 1000) * 1000) + '</b>.');
  }
  const spendDays = Object.keys(st.days).length;
  if (spendDays >= 8) { const mx = st.wd.indexOf(Math.max(...st.wd)); if (st.wd[mx] > 0) out.push('Hari paling boros: <b>' + DAYF[mx] + '</b> (' + rp(st.wd[mx]) + ' dalam sebulan).'); }
  return out;
}
