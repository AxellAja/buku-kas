// Utilitas umum: format Rupiah, tanggal, id. Tidak menyentuh DOM saat di-import.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const pad = n => String(n).padStart(2, '0');
export const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Tanggal selalu berupa teks "YYYY-MM-DD" (waktu setempat) agar tidak bergeser zona waktu.
export const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const parseISO = s => { const a = String(s).split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); };
export const today = () => iso(new Date());
export const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);
export const dim = (y, m) => new Date(y, m + 1, 0).getDate(); // m = 0..11
export const ymOf = d => typeof d === 'string' ? d.slice(0, 7) : d.getFullYear() + '-' + pad(d.getMonth() + 1);
export const monthShift = (ym, k) => { const a = ym.split('-').map(Number); return ymOf(new Date(a[0], a[1] - 1 + k, 1)); };
export const daysInYM = ym => { const a = ym.split('-').map(Number); return dim(a[0], a[1] - 1); };
export const MON = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const MS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const DAY = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const DAYF = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const mname = ym => MON[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4);
export const mshort = ym => MS[+ym.slice(5, 7) - 1];
export const dshort = ds => { const d = parseISO(ds); return d.getDate() + ' ' + MS[d.getMonth()]; };
export function dlabel(ds, now = today()) {
  const diff = daysBetween(ds, now);
  if (diff === 0) return 'Hari ini';
  if (diff === 1) return 'Kemarin';
  if (diff === -1) return 'Besok';
  const d = parseISO(ds);
  return DAY[d.getDay()] + ', ' + d.getDate() + ' ' + MS[d.getMonth()];
}
// Jatuh tempo: "3 hari lagi", "hari ini", "terlambat 2 hari"
export function dueText(ds, now = today()) {
  const n = daysBetween(now, ds);
  if (n === 0) return 'hari ini';
  if (n === 1) return 'besok';
  if (n > 1) return n + ' hari lagi';
  return 'terlambat ' + (-n) + ' hari';
}
// Tambah k bulan dari tanggal ds, jatuh pada tanggal `day` (dipotong ke akhir bulan bila perlu).
export function addMonthsClamp(ds, k, day) {
  const d = parseISO(ds);
  const t = new Date(d.getFullYear(), d.getMonth() + k, 1);
  t.setDate(Math.min(day || d.getDate(), dim(t.getFullYear(), t.getMonth())));
  return iso(t);
}

// Angka. Saat "sembunyikan saldo" aktif, semua angka rupiah ditutup.
let hide = false;
export const setHide = v => { hide = !!v; };
export const isHidden = () => hide;
export const grp = n => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const rp = n => hide ? 'Rp\u00a0••••••' : (n < 0 ? '−' : '') + 'Rp ' + grp(n);
export const short = n => {
  if (hide) return '••••';
  const a = Math.abs(n), f = v => String(Math.round(v * 10) / 10).replace('.', ',');
  const s = a >= 1e9 ? f(a / 1e9) + ' M' : a >= 1e6 ? f(a / 1e6) + ' jt' : a >= 1e3 ? f(a / 1e3) + ' rb' : String(a);
  return (n < 0 ? '−' : '') + s;
};
export const pct = (a, b) => b > 0 ? Math.round(a / b * 100) : 0;
