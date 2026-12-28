// Potret ringkas untuk widget layar utama Android. widgetSnapshot murni (bisa diuji di Node);
// pushWidget mengirimkannya ke plugin BukuKas, yang menyimpan lalu menggambar ulang widget. Di browser tidak berbuat apa-apa.
import { today, ymOf, dshort, mshort, grp } from './util.js';
import { balances, monthStats, dueList, debtDueList, lowBalances } from './calc.js';
import { plugin } from './native.js';

// Baris memakai tanggal (bukan "besok") dan menjangkau 30 hari, supaya tidak basi walau aplikasinya lama tidak dibuka.
// Tiap baris { label, amount }: widget memberi nominal kolom sendiri supaya hanya nama yang bisa terpotong.
export function widgetSnapshot(s, td = today(), now = Date.now()) {
  const show = !!s.settings.wBal && !s.settings.hide;
  const uang = n => (n < 0 ? '−' : '') + 'Rp ' + grp(n);
  const baris = (label, n, tanda = '') => ({ label, amount: show ? tanda + uang(n) : '' });
  // Yang terlambat cukup "Telat" lalu namanya; awalan panjang akan menghabiskan kolom nama.
  const jadwal = (days, tgl, nama) => (days < 0 ? 'Telat' : dshort(tgl)) + ' · ' + nama;
  const snap = (total, month, lines) => ({ v: 1, ts: now, show, total, month, lines });
  if (!s.wallets.length) return snap('—', 'Belum ada dompet', []);

  const due = [
    ...dueList(s, td, 30).filter(x => !x.r.auto).map(({ r, days }) => ({ days, row: baris(jadwal(days, r.next, r.name), r.amount, r.type === 'in' ? '+' : '') })),
    ...debtDueList(s, td, 30).map(({ d, info, days }) => ({ days, row: baris(jadwal(days, d.due, (d.kind === 'utang' ? 'Utang ' : 'Piutang ') + d.person), info.left) }))
  ].sort((a, b) => a.days - b.days).map(x => x.row);
  const low = lowBalances(s, s.settings.lowAt).map(({ w, bal }) => baris(w.name + ' menipis', bal));

  const { bal } = balances(s), ym = ymOf(td);
  const total = s.wallets.reduce((x, w) => x + (bal[w.id] || 0), 0);
  const month = show ? `Keluar ${mshort(ym)} ${uang(monthStats(s, ym).out)}` : s.settings.hide ? 'Angka disembunyikan' : 'Saldo disembunyikan';
  return snap(show ? uang(total) : '••••••', month, [...due, ...low].slice(0, 3));
}

export function pushWidget(s, td, now) {
  const bk = plugin('BukuKas');
  if (!bk) return Promise.resolve();
  return Promise.resolve()
    .then(() => bk.setWidgetData({ json: JSON.stringify(widgetSnapshot(s, td, now)) }))
    .catch(() => {}); // APK lama belum punya fungsi ini
}
