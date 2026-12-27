// Pengingat lokal di aplikasi Android. planNotifications menyusun jadwal dari data (murni, bisa diuji di Node);
// syncNotifications memasangnya ulang lewat plugin LocalNotifications. Di browser semua ini tidak berbuat apa-apa.
import { iso, parseISO, addDays, daysBetween, dshort, grp } from './util.js';
import { dueList, debtDueList, lowBalances } from './calc.js';
import { plugin } from './native.js';

// visibility 0: isi notifikasi disembunyikan di layar kunci bila pengguna memilih begitu di pengaturan Android.
const CHANNEL = { id: 'bukukas', name: 'Pengingat', description: 'Tagihan, utang, saldo menipis, catat harian, dan cadangan', importance: 3, visibility: 0 };

// Nomor notifikasi: bilangan positif 31 bit yang sama untuk hal dan tanggal yang sama.
function nid(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 1) || 1;
}
export const SAMPLE_ID = nid('sample');

export function planNotifications(s, now = new Date()) {
  const set = s.settings;
  if (!set.nOn) return [];
  const td = iso(now), out = [];
  const uang = n => set.hide ? '' : (n < 0 ? '−' : '') + 'Rp ' + grp(n); // kosong bila angka disembunyikan
  const jam = (tgl, h) => { const d = parseISO(tgl); d.setHours(h); return d; };
  // pukul 09:00 berikutnya: hari ini bila belum lewat, supaya membuka aplikasi pagi-pagi tidak menggeser pengingat terus
  const pagi = jam(td, 9) > now ? jam(td, 9) : jam(addDays(td, 1), 9);
  const tambah = (kind, key, at, title, body) => { if (at > now) out.push({ id: nid(kind + '|' + key + '|' + iso(at)), kind, title, body, at }); };
  const rangkai = (...bagian) => { const t = bagian.filter(Boolean).join(', '); return t.charAt(0).toUpperCase() + t.slice(1); };
  const h1 = tgl => [[addDays(tgl, -1), 'besok'], [tgl, 'hari ini']];

  if (set.nBills) for (const { r, days } of dueList(s, td, 21)) {
    if (r.auto) continue; // dicatat sendiri oleh aplikasi
    const masuk = r.type === 'in', jenis = masuk ? 'Pemasukan' : 'Tagihan', u = uang(r.amount), aksi = masuk ? 'dijadwalkan masuk' : 'jatuh tempo';
    if (days < 0) { tambah('bill', r.id, pagi, `${jenis} ${masuk ? 'belum dicatat' : 'terlambat'}: ${r.name}`, rangkai(u, 'jatuh tempo ' + dshort(r.next))); continue; }
    for (const [tgl, kapan] of h1(r.next)) tambah('bill', r.id, jam(tgl, 9), `${jenis} ${kapan}: ${r.name}`, rangkai([u, aksi, kapan].filter(Boolean).join(' ')));
  }
  if (set.nDebts) for (const { d, info, days } of debtDueList(s, td, 36500)) {
    const utang = d.kind === 'utang', jenis = utang ? 'Utang' : 'Piutang', siapa = (utang ? 'ke ' : 'dari ') + d.person, u = uang(info.left), sisa = u && 'sisa ' + u;
    if (days < 0) { tambah('debt', d.id, pagi, `${jenis} terlambat`, rangkai(siapa, sisa, 'jatuh tempo ' + dshort(d.due))); continue; }
    for (const [tgl, kapan] of h1(d.due)) tambah('debt', d.id, jam(tgl, 9), `${jenis} jatuh tempo ${kapan}`, rangkai(siapa, sisa));
  }
  if (set.nLow) {
    const low = lowBalances(s, set.lowAt).map(x => x.w.name);
    if (low.length) {
      const nama = low.slice(0, 3).join(', ') + (low.length > 3 ? ` dan ${low.length - 3} lainnya` : '');
      tambah('low', 'low', pagi, 'Saldo menipis', `${nama} di bawah ${set.hide ? 'batas' : uang(+set.lowAt)}`);
    }
  }
  if (set.nDaily) {
    const hariIni = jam(td, 20), at = hariIni > now ? hariIni : jam(addDays(td, 1), 20);
    out.push({ id: nid('daily'), kind: 'daily', title: 'Catat keuangan hari ini', body: 'Buka Buku Kas dan catat pengeluaran hari ini', at, every: 'day' });
  }
  // Cadangan: tiap 7 hari sejak cadangan terakhir (atau sejak mulai dipakai), bukan setiap hari sesudah lewat.
  if (set.nBackup && s.tx.length) {
    const mulai = set.lastBackup || String(s.created || '').slice(0, 10) || td;
    let k = Math.max(1, Math.floor(daysBetween(mulai, td) / 7));
    while (jam(addDays(mulai, k * 7), 19) <= now) k++;
    tambah('backup', 'backup', jam(addDays(mulai, k * 7), 19), 'Cadangkan catatanmu', 'Data hanya ada di ponsel ini. Simpan cadangan lewat Pengaturan');
  }
  return out.sort((a, b) => a.at - b.at);
}

const toNative = n => ({
  id: n.id, title: n.title, body: n.body, channelId: CHANNEL.id, smallIcon: 'ic_stat_bukukas',
  schedule: n.every === 'day' ? { on: { hour: n.at.getHours(), minute: n.at.getMinutes() }, allowWhileIdle: true } : { at: n.at, allowWhileIdle: true }
});
const granted = p => !!p && p.display === 'granted';
// Android di bawah 8 tidak punya kanal notifikasi dan menolak panggilan ini; jadwalnya tetap bisa dipasang.
const makeChannel = ln => Promise.resolve(ln.createChannel(CHANNEL)).catch(() => {});

// Batalkan jadwal lama (kecuali contoh yang sedang menunggu) lalu pasang yang baru. Dijalankan berurutan
// supaya dua perubahan yang berdekatan tidak saling menyela.
let chain = Promise.resolve();
export function syncNotifications(s, now = new Date()) {
  const run = async () => {
    const ln = plugin('LocalNotifications');
    if (!ln) return { ok: false, scheduled: 0, reason: 'unsupported' };
    try {
      const pending = ((await ln.getPending()) || {}).notifications || [];
      const lama = pending.map(n => ({ id: Number(n.id) })).filter(n => n.id !== SAMPLE_ID);
      if (lama.length) await ln.cancel({ notifications: lama });
      if (!s.settings.nOn) return { ok: true, scheduled: 0 };
      // izin diperiksa walau belum ada jadwal, supaya saklar yang menyala tanpa izin segera ketahuan
      if (!granted(await ln.checkPermissions())) return { ok: false, scheduled: 0, reason: 'denied' };
      const items = planNotifications(s, now);
      if (!items.length) return { ok: true, scheduled: 0 };
      await makeChannel(ln);
      await ln.schedule({ notifications: items.map(toNative) });
      return { ok: true, scheduled: items.length };
    } catch (e) { return { ok: false, scheduled: 0, reason: 'error' }; }
  };
  return (chain = chain.then(run, run));
}

// Meminta izin notifikasi: 'granted' | 'denied' | 'unsupported'.
export async function enableNotifications() {
  const ln = plugin('LocalNotifications');
  if (!ln) return 'unsupported';
  try {
    let p = await ln.checkPermissions();
    if (!granted(p)) p = await ln.requestPermissions();
    return granted(p) ? 'granted' : 'denied';
  } catch (e) { return 'unsupported'; }
}

// Notifikasi contoh beberapa detik lagi: 'ok' | 'denied' | 'unsupported' | 'error'.
export async function sendSample(now = new Date()) {
  const ln = plugin('LocalNotifications');
  if (!ln) return 'unsupported';
  try {
    if (!granted(await ln.checkPermissions())) return 'denied';
    await makeChannel(ln);
    await ln.schedule({ notifications: [toNative({ id: SAMPLE_ID, title: 'Contoh pengingat', body: 'Pengingat Buku Kas akan muncul seperti ini', at: new Date(now.getTime() + 3000) })] });
    return 'ok';
  } catch (e) { return 'error'; }
}
