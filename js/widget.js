// Potret ringkas untuk widget layar utama Android. widgetSnapshot murni (bisa diuji di Node);
// pushWidget mengirimkannya ke plugin BukuKas, yang menyimpan lalu menggambar ulang widget. Di browser tidak berbuat apa-apa.
import { today, ymOf, dshort, mshort, grp } from './util.js';
import { balances, monthStats, dueList, debtDueList, lowBalances } from './calc.js';
import { plugin } from './native.js';

// Baris memakai tanggal (bukan "besok") dan menjangkau 30 hari, supaya tidak basi walau aplikasinya lama tidak dibuka.
export function widgetSnapshot(s, td = today(), now = Date.now()) {
  const show = !!s.settings.wBal && !s.settings.hide;
  const uang = n => (n < 0 ? '−' : '') + 'Rp ' + grp(n);
  const baris = (...bagian) => bagian.filter(Boolean).join(' · ');
  const kapan = (days, tgl) => (days < 0 ? 'Terlambat ' : '') + dshort(tgl);
  const snap = (total, month, lines) => ({ v: 1, ts: now, show, total, month, lines });
  if (!s.wallets.length) return snap('Belum ada dompet', '', []);

  const due = [
    ...dueList(s, td, 30).filter(x => !x.r.auto).map(({ r, days }) => ({ days, text: baris(kapan(days, r.next), r.name, show && (r.type === 'in' ? '+' : '') + uang(r.amount)) })),
    ...debtDueList(s, td, 30).map(({ d, info, days }) => ({ days, text: baris(kapan(days, d.due), (d.kind === 'utang' ? 'Utang ' : 'Piutang ') + d.person, show && uang(info.left)) }))
  ].sort((a, b) => a.days - b.days).map(x => x.text);
  const low = lowBalances(s, s.settings.lowAt).map(({ w, bal }) => baris(w.name + ' menipis', show && uang(bal)));

  const { bal } = balances(s), ym = ymOf(td);
  const total = s.wallets.reduce((x, w) => x + (bal[w.id] || 0), 0);
  const month = show ? `Keluar ${mshort(ym)} ${uang(monthStats(s, ym).out)}` : s.settings.hide ? 'Angka disembunyikan' : 'Saldo disembunyikan. Atur di Pengaturan';
  return snap(show ? uang(total) : '••••••', month, [...due, ...low].slice(0, 3));
}

export function pushWidget(s, td, now) {
  const bk = plugin('BukuKas');
  if (!bk) return Promise.resolve();
  return Promise.resolve()
    .then(() => bk.setWidgetData({ json: JSON.stringify(widgetSnapshot(s, td, now)) }))
    .catch(() => {}); // APK lama belum punya fungsi ini
}
