// Keadaan lingkungan (offline, pemasangan, penyimpanan). Diisi oleh app.js, dibaca oleh layar pengaturan.
// Naikkan APP_VERSION bersamaan dengan VERSION di sw.js setiap kali merilis perubahan.
export const APP_VERSION = '1.0.0';
export const ENV = {
  sw: 'none',          // none | installing | ready | error
  update: false,       // ada versi baru yang menunggu
  canInstall: false,   // browser menawarkan pemasangan
  standalone: false,   // sedang berjalan sebagai aplikasi terpasang
  persisted: null      // true | false | null (tidak diketahui)
};
