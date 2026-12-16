// Keadaan lingkungan (offline, pemasangan, penyimpanan). Diisi oleh app.js, dibaca oleh layar pengaturan.
// Naikkan APP_VERSION bersamaan dengan VERSION di sw.js setiap kali merilis perubahan.
export const APP_VERSION = '1.0.1';

// Di aplikasi Android (dibungkus Capacitor) window.Capacitor sudah ada sebelum skrip ini berjalan.
// Semua berkas ada di dalam aplikasi, jadi service worker dan ajakan pasang tidak dipakai.
const cap = typeof window !== 'undefined' ? window.Capacitor : null;
export const NATIVE = !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());

export const ENV = {
  native: NATIVE,      // berjalan sebagai aplikasi Android
  sw: NATIVE ? 'ready' : 'none',   // none | installing | ready | error
  update: false,       // ada versi baru yang menunggu
  canInstall: false,   // browser menawarkan pemasangan
  standalone: NATIVE,  // sedang berjalan sebagai aplikasi terpasang
  persisted: null      // true | false | null (tidak diketahui)
};
