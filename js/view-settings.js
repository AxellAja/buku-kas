// Pengaturan dan data: tampilan, mode offline, cadangan, kategori, hapus data.
import { $, esc, today, dshort, daysBetween } from './util.js';
import * as store from './store.js';
import { U, win, seg, tbtn, openSheet, closeSheet, toast, arm, rerender, amtField, moneyVal } from './ui.js';
import { toCSV, saveFile } from './io.js';
import { ENV, APP_VERSION } from './env.js';
import { enableNotifications, sendSample } from './notify.js';

const head = title => `<div class="page-h"><button type="button" class="btn" data-act="page-back" aria-label="Kembali">←</button><h2>${esc(title)}</h2></div>`;
const PREV = store.KEY + '.prev';
const hasPrev = () => { try { return !!localStorage.getItem(PREV); } catch (e) { return false; } };
let pending = null;

function offlineBlock() {
  if (ENV.native) {
    return `<div class="kv"><span>Status</span><span class="tag ok">Siap offline</span></div>
    <p class="hint" style="margin:6px 0">Ini aplikasi Android. Semua berkas ada di dalam aplikasi, jadi selalu bisa dipakai tanpa internet.</p>
    <div class="kv"><span>Versi</span><span class="num">${esc(APP_VERSION)}</span></div>
    <p class="hint" style="margin-top:8px">Untuk memperbarui, unduh APK terbaru dari halaman Releases repo Buku Kas di GitHub lalu pasang di atas aplikasi ini. Kalau Android menolak karena kunci tanda tangannya berbeda, simpan cadangan dulu, hapus aplikasi lama, pasang yang baru, lalu pulihkan cadangan. Jangan hapus aplikasi sebelum mencadangkan, karena catatan ikut terhapus.</p>`;
  }
  const st = {
    ready: 'Siap dipakai tanpa internet. Semua berkas aplikasi sudah tersimpan di perangkat ini.',
    installing: 'Sedang menyiapkan mode offline. Biarkan halaman terbuka beberapa detik dengan internet menyala.',
    error: 'Mode offline gagal disiapkan. Muat ulang halaman saat internet menyala.',
    none: 'Mode offline tidak tersedia. Buka lewat alamat https dari browser yang mendukung (Chrome, Edge, Safari, Firefox).'
  }[ENV.sw] || '';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let inst = '';
  if (ENV.standalone) inst = '<p class="hint" style="margin-top:8px">Aplikasi sudah terpasang di layar utama.</p>';
  else if (ENV.canInstall) inst = '<div class="actions"><button type="button" class="btn def" data-act="install">Pasang aplikasi</button></div>';
  else inst = `<p class="hint" style="margin-top:8px">${ios ? 'Di iPhone atau iPad: ketuk tombol Bagikan di Safari, lalu pilih Tambah ke Layar Utama. Ini juga membuat data lebih awet.' : 'Untuk memasang: buka menu browser lalu pilih Pasang aplikasi atau Tambahkan ke layar utama.'}</p>`;
  return `<div class="kv"><span>Status</span><span class="tag ${ENV.sw === 'ready' ? 'ok' : ENV.sw === 'error' ? 'bad' : 'warn'}">${ENV.sw === 'ready' ? 'Siap offline' : ENV.sw === 'installing' ? 'Menyiapkan' : ENV.sw === 'error' ? 'Gagal' : 'Tidak aktif'}</span></div>
    <p class="hint" style="margin:6px 0">${st}</p>
    ${ENV.update ? '<div class="note">Versi baru sudah diunduh. <button type="button" class="btn sm" data-act="reload" style="margin-left:6px">Muat ulang</button></div>' : ''}
    <div class="kv"><span>Versi</span><span class="num">${esc(APP_VERSION)}</span></div>
    ${inst}
    <div class="actions" style="margin-top:8px"><button type="button" class="btn" data-act="check-update">Cek pembaruan</button></div>`;
}

function dataBlock(s) {
  const lb = s.settings.lastBackup, demo = store.isDemo();
  const hint = ENV.native
    ? 'Data tersimpan di dalam aplikasi ini dan tidak dikirim ke mana pun. Kalau aplikasi dihapus, datanya dibersihkan lewat pengaturan Android, atau kamu ganti HP, catatan ikut hilang. Simpan cadangan secara berkala.'
    : 'Data tersimpan di browser perangkat ini dan tidak dikirim ke mana pun. Kalau ganti HP, membersihkan data browser, atau lama tidak membuka aplikasi di iPhone, data bisa hilang. Simpan cadangan secara berkala.';
  return `<p class="hint" style="margin-bottom:8px">${hint}</p>
    <div class="kv"><span>Cadangan terakhir</span><span>${lb ? esc(dshort(lb)) + ' ' + lb.slice(0, 4) + ' (' + (daysBetween(lb, today()) === 0 ? 'hari ini' : daysBetween(lb, today()) + ' hari lalu') + ')' : 'Belum pernah'}</span></div>
    <div class="kv"><span>Isi data</span><span>${s.tx.length} transaksi, ${s.wallets.length} dompet</span></div>
    ${ENV.native ? '' : `<div class="kv"><span>Penyimpanan permanen</span><span>${ENV.persisted === true ? 'Aktif' : ENV.persisted === false ? 'Belum' : 'Tidak diketahui'}</span></div>`}
    ${store.isMemOnly() ? '<p class="err" style="margin-top:8px">Browser tidak mengizinkan penyimpanan. Data hanya bertahan selama halaman terbuka.</p>' : ''}
    <div class="actions" style="flex-wrap:wrap;margin-top:10px"><button type="button" class="btn def" data-act="backup-now"${demo ? ' disabled' : ''}>Simpan cadangan</button><button type="button" class="btn" data-act="restore-pick"${demo ? ' disabled' : ''}>Pulihkan</button></div>
    <div class="actions"><button type="button" class="btn" data-act="csv" data-v=""${s.tx.length ? '' : ' disabled'}>Ekspor CSV</button></div>
    ${ENV.persisted === false ? '<div class="actions"><button type="button" class="btn" data-act="persist">Minta penyimpanan permanen</button></div>' : ''}
    <input type="file" id="restoreFile" accept=".json,application/json" data-chg="restore-file" hidden>
    ${hasPrev() && !demo ? '<div class="actions"><button type="button" class="btn sm" data-act="undo-restore">Batalkan pemulihan atau reset terakhir</button></div>' : ''}
    <p class="hint" style="margin-top:6px">CSV memakai pemisah titik koma dan terbaca rapi di Excel versi Indonesia atau Google Sheets.</p>`;
}

// Saklar dan petunjuk widget; hanya ada di aplikasi Android.
function widgetBlock(s) {
  return `<label class="check"><input type="checkbox" id="setWBal" data-chg="set-wbal"${s.settings.wBal ? ' checked' : ''}><span>Tampilkan saldo di widget</span></label>
    <p class="hint" style="margin-top:6px">Pasang widget: tekan lama layar utama ponsel, pilih Widget, lalu Buku Kas.</p>`;
}

function remindBlock(s) {
  return `${amtField('setLow', 'Ingatkan bila saldo dompet di bawah', s.settings.lowAt)}
    <div class="actions"><button type="button" class="btn" data-act="low-save">Simpan batas</button></div>
    <p class="hint" style="margin-top:6px">Dompet dengan saldo di bawah angka ini muncul di Pengingat Beranda. Kosongkan untuk mematikan.</p>
    ${notifBlock(s)}`;
}

function notifBlock(s) {
  if (!ENV.native) return '<p class="hint" style="margin-top:10px">Notifikasi ponsel tersedia di aplikasi Android (APK).</p>';
  const st = s.settings;
  const cek = (key, label) => `<label class="check"><input type="checkbox"${key === 'nOn' ? ' id="nOn"' : ''} data-chg="n-toggle" data-key="${key}"${st[key] ? ' checked' : ''}><span>${label}</span></label>`;
  const pilihan = st.nOn ? cek('nBills', 'Tagihan dan pemasukan berulang') + cek('nDebts', 'Utang dan piutang') +
    cek('nLow', +st.lowAt > 0 ? 'Saldo menipis' : 'Saldo menipis (isi batas di atas)') + cek('nDaily', 'Catat harian pukul 20.00') + cek('nBackup', 'Cadangan tiap 7 hari') +
    '<div class="actions"><button type="button" class="btn" data-act="n-sample">Kirim contoh pengingat</button></div>' : '';
  return `<div style="margin-top:10px">${cek('nOn', 'Nyalakan notifikasi')}${pilihan}
    <p class="hint" style="margin-top:6px">Notifikasi dibuat oleh ponsel ini sendiri, tanpa internet. Penghemat baterai bisa membuatnya terlambat.</p></div>`;
}

async function toggleNotif(el) {
  const key = el.dataset.key, on = el.checked;
  if (key !== 'nOn') { store.setSettings({ [key]: on }); return; }
  if (!on) { store.setSettings({ nOn: false }); toast('Notifikasi dimatikan'); return; }
  const r = await enableNotifications();
  store.setSettings({ nOn: r === 'granted' });
  if (r === 'granted') toast('Notifikasi dinyalakan');
  else toast(r === 'denied' ? 'Izin notifikasi ditolak. Izinkan lewat Pengaturan Android, bagian Aplikasi, Buku Kas.' : 'Notifikasi belum bisa dipakai di ponsel ini. Pasang APK terbaru.', { ms: 7000 });
}

function catsBlock(s) {
  const chip = (type, c) => `<span style="display:inline-flex;align-items:center;gap:2px" class="tag">${esc(c)}<button type="button" class="tbtn" data-act="cat-del" data-type="${type}" data-v="${esc(c)}" aria-label="Hapus kategori ${esc(c)}" style="min-height:20px;padding:0 4px;margin-left:4px">×</button></span>`;
  const out = s.cats.out || [], inn = s.cats.in || [];
  return `<div class="field"><span class="lab">Pengeluaran</span><div class="chips">${out.length ? out.map(c => chip('out', c)).join('') : '<span class="hint">Belum ada kategori tambahan.</span>'}</div></div>
    <div class="field"><span class="lab">Pemasukan</span><div class="chips">${inn.length ? inn.map(c => chip('in', c)).join('') : '<span class="hint">Belum ada kategori tambahan.</span>'}</div></div>
    <div class="grid2"><label class="field"><span class="lab">Nama kategori baru</span><input id="newCat" type="text" maxlength="24" autocomplete="off"></label>
    <label class="field"><span class="lab">Untuk</span><select id="newCatType"><option value="out">Pengeluaran</option><option value="in">Pemasukan</option></select></label></div>
    <div class="actions"><button type="button" class="btn" data-act="cat-add">Tambah kategori</button></div>
    <p class="hint" style="margin-top:6px">Kategori yang masih dipakai transaksi tidak bisa dihapus.</p>`;
}

export function renderSettings(s) {
  const th = store.themePref();
  return head('Pengaturan dan data') +
    win('Tampilan', `${seg([['auto', 'Otomatis'], ['light', 'Klasik'], ['dark', 'Arcade']], th, 'set-theme')}
      <p class="hint" style="margin:-4px 0 10px">Klasik: teal dan abu-abu ala desktop 90-an. Arcade: ungu malam dengan warna neon. Otomatis mengikuti pengaturan perangkat.</p>
      <label class="check"><input type="checkbox" id="setHide" data-chg="set-hide"${s.settings.hide ? ' checked' : ''}><span>Sembunyikan semua angka</span></label>${ENV.native ? widgetBlock(s) : ''}`) +
    win('Pengingat', remindBlock(s)) +
    win('Mode offline', offlineBlock()) +
    win('Data dan cadangan', dataBlock(s)) +
    win('Kategori', catsBlock(s)) +
    win('Hapus semua data', `<p class="hint" style="margin-bottom:8px">Menghapus semua dompet, transaksi, target, dan tagihan di perangkat ini. Salinan terakhir disimpan sekali sebagai cadangan darurat.</p><div class="actions"><button type="button" class="btn danger" data-act="reset-all"${store.isDemo() ? ' disabled' : ''}>Hapus semua data</button></div>`) +
    win('Tentang', `<p>Buku Kas ${esc(APP_VERSION)}. Aplikasi pencatat keuangan pribadi yang berjalan di ${ENV.native ? 'perangkatmu' : 'browser'}, tanpa akun dan tanpa server.</p><p class="hint" style="margin-top:6px">Huruf piksel: GNU Unifont. Huruf teks: DejaVu Sans. Lihat <a href="fonts/LICENSE.txt" style="color:var(--sel)">lisensi huruf</a>.</p>`);
}

async function backup() {
  if (store.isDemo()) { toast('Ini data contoh, tidak ada yang dicadangkan.'); return; }
  const name = 'buku-kas-' + today() + '.json';
  let r;
  try { r = await saveFile(name, store.exportJSON(), 'application/json'); }
  catch (e) { toast(e.message || 'Cadangan belum bisa disimpan.'); return; }
  if (r === 'cancelled') return;
  store.markBackup();
  toast(r === 'shared' ? 'Cadangan dibagikan' : 'Cadangan diunduh: ' + name);
}
async function csv(el) {
  const ym = el.dataset.v || '', s = store.state();
  let r;
  try { r = await saveFile('buku-kas-' + (ym || 'semua') + '.csv', toCSV(s, ym), 'text/csv'); }
  catch (e) { toast(e.message || 'CSV belum bisa disimpan.'); return; }
  if (r !== 'cancelled') toast(r === 'shared' ? 'CSV dibagikan' : 'CSV diunduh');
}
async function pickRestore(el) {
  const f = el.files && el.files[0]; el.value = '';
  if (!f) return;
  try {
    const text = await f.text(), r = store.parseBackup(text);
    pending = r.data;
    const sm = r.summary;
    openSheet('Pulihkan cadangan', `
      <p>Berkas <b>${esc(f.name)}</b> berisi ${sm.tx} transaksi, ${sm.wallets} dompet, ${sm.goals} target, dan ${sm.debts} catatan utang.</p>
      <p class="note" style="margin-top:10px">Data yang ada sekarang akan diganti. Salinannya disimpan sekali sebagai cadangan darurat dan bisa dibatalkan dari halaman ini.</p>
      <div class="actions"><button type="button" class="btn" data-act="sheet-close">Batal</button><button type="button" class="btn def" data-act="restore-go">Pulihkan</button></div>`);
  } catch (e) { toast(e.message || 'Berkas tidak bisa dibaca.'); }
}

export const acts = {
  'backup-now': () => { backup(); },
  'csv': el => { csv(el); },
  'restore-pick': () => { const f = $('#restoreFile'); if (f) f.click(); else toast('Buka Pengaturan untuk memulihkan cadangan.'); },
  'restore-go': () => { if (!pending) return; store.restore(pending); pending = null; closeSheet(); toast('Cadangan dipulihkan'); },
  'undo-restore': () => {
    try { const r = store.parseBackup(localStorage.getItem(PREV)); store.restore(r.data); toast('Data sebelumnya dikembalikan'); }
    catch (e) { toast('Tidak ada salinan yang bisa dikembalikan.'); }
  },
  'low-save': () => {
    const n = moneyVal($('#setLow'));
    store.setSettings({ lowAt: n });
    toast(n ? 'Batas saldo menipis disimpan' : 'Peringatan saldo menipis dimatikan');
  },
  'n-sample': async () => {
    const r = await sendSample();
    toast(r === 'ok' ? 'Contoh dikirim, muncul beberapa detik lagi' : r === 'denied' ? 'Izin notifikasi belum diberikan.' : 'Contoh belum bisa dikirim.');
  },
  'cat-add': () => {
    const name = $('#newCat').value.trim(), type = $('#newCatType').value;
    if (!name) { toast('Tulis nama kategorinya.'); return; }
    const had = store.catList(store.state(), type).some(c => c.toLowerCase() === name.toLowerCase());
    store.addCat(type, name); toast(had ? 'Kategori itu sudah ada' : 'Kategori ditambahkan');
  },
  'cat-del': el => {
    const n = store.catUsage(el.dataset.v);
    if (n) { toast('Masih dipakai di ' + n + ' catatan, jadi belum bisa dihapus.'); return; }
    store.removeCat(el.dataset.type, el.dataset.v); toast('Kategori dihapus');
  },
  'reset-all': el => arm(el, () => { store.resetAll(); toast('Semua data dihapus'); }, 'Tekan lagi untuk hapus semua')
};
export const chg = {
  'restore-file': el => { pickRestore(el); },
  'set-hide': el => { store.setSettings({ hide: el.checked }); },
  'set-wbal': el => { store.setSettings({ wBal: el.checked }); },
  'n-toggle': el => { toggleNotif(el); }
};
export const enter = { setLow: () => acts['low-save']() };
