// Berkas keluar: CSV dan cadangan JSON. Semua dibuat di perangkat, tidak ada yang dikirim ke server.
import { NATIVE } from './env.js';
const q = v => { const t = String(v == null ? '' : v); return /[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
const TYPE = { in: 'Masuk', out: 'Keluar', transfer: 'Pindah dompet', save: 'Tabungan', debt: 'Utang piutang' };

// Pemisah titik koma supaya langsung terbaca rapi di Excel versi Indonesia dan Google Sheets.
export function toCSV(s, ym) {
  const w = id => (s.wallets.find(x => x.id === id) || {}).name || '';
  const g = id => (s.goals.find(x => x.id === id) || {}).name || '';
  const d = id => (s.debts.find(x => x.id === id) || {}).person || '';
  const rows = [['Tanggal', 'Jenis', 'Nominal', 'Dompet', 'Kategori', 'Catatan', 'Tujuan']];
  const list = s.tx.filter(t => !ym || t.date.slice(0, 7) === ym).slice().sort((a, b) => a.date.localeCompare(b.date) || (a.ts || 0) - (b.ts || 0));
  for (const t of list) {
    let jenis = TYPE[t.type] || t.type, tujuan = '';
    if (t.type === 'transfer') tujuan = w(t.toWallet);
    else if (t.type === 'save') { jenis = t.dir === -1 ? 'Tarik tabungan' : 'Setor tabungan'; tujuan = g(t.goal); }
    else if (t.type === 'debt') { const x = s.debts.find(z => z.id === t.debt); jenis = (x && x.kind === 'utang' ? 'Utang: ' : 'Piutang: ') + (t.role === 'open' ? 'awal' : 'cicilan'); tujuan = d(t.debt); }
    rows.push([t.date, jenis, Math.round(+t.amount || 0), w(t.wallet), t.cat || '', t.note || '', tujuan]);
  }
  return '﻿' + rows.map(r => r.map(q).join(';')).join('\r\n') + '\r\n';
}

// Di aplikasi Android, WebView tidak bisa mengunduh berkas dan tidak punya Web Share.
// Berkas ditulis ke folder cache aplikasi lalu dibagikan lewat lembar bagikan Android (Drive, WhatsApp, Email, dll).
async function saveNative(name, text) {
  const C = window.Capacitor;
  const plug = n => (C.Plugins && C.Plugins[n]) || (typeof C.registerPlugin === 'function' ? C.registerPlugin(n) : null);
  const fs = plug('Filesystem'), sh = plug('Share');
  if (!fs || !sh) throw new Error('Fitur simpan berkas tidak tersedia di aplikasi ini.');
  const w = await fs.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
  try {
    await sh.share({ title: name, dialogTitle: 'Simpan atau bagikan', files: [w.uri] });
    return 'shared';
  } catch (e) {
    if (/cancel|dismiss/i.test(String((e && (e.message || e.errorMessage)) || e))) return 'cancelled';
    throw e;
  }
}

// Menyimpan berkas. Di ponsel memakai lembar bagikan bila ada (bisa "Simpan ke Berkas"), selain itu diunduh.
// Harus dipanggil langsung dari ketukan pengguna supaya browser mengizinkannya.
export async function saveFile(name, text, mime) {
  if (NATIVE) {
    try { return await saveNative(name, text); }
    catch (e) { throw new Error('Berkas belum bisa disimpan. Coba lagi.'); }
  }
  const blob = new Blob([text], { type: mime + ';charset=utf-8' });
  let file = null;
  try { file = new File([blob], name, { type: mime }); } catch (e) { /* browser lama */ }
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
  if (file && touch && navigator.canShare && navigator.share) {
    try {
      if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return 'shared'; }
    } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}
