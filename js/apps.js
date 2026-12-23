// Aplikasi e-wallet dan bank yang dikenal. Dipakai tombol "Buka ..." dan (nanti) daftar <queries> Android.
// pkgs: nama paket Android, dicoba dari depan (beberapa merek punya dua aplikasi).
// strict: katanya juga kata umum bahasa Indonesia, jadi hanya dianggap cocok bila jenis dompetnya sama.
export const APPS = [
  { id: 'gopay', name: 'GoPay', kind: 'E-wallet', pkgs: ['com.gojek.gopay', 'com.gojek.app'], words: ['gopay', 'gojek'] },
  { id: 'dana', name: 'DANA', kind: 'E-wallet', pkgs: ['id.dana'], words: ['dana'], strict: true },
  { id: 'ovo', name: 'OVO', kind: 'E-wallet', pkgs: ['ovo.id'], words: ['ovo'] },
  { id: 'shopeepay', name: 'ShopeePay', kind: 'E-wallet', pkgs: ['com.shopeepay.id', 'com.shopee.id'], words: ['shopeepay', 'shopee'] },
  { id: 'linkaja', name: 'LinkAja', kind: 'E-wallet', pkgs: ['com.telkom.mwallet'], words: ['linkaja', 'link aja'] },
  { id: 'jago', name: 'Jago', kind: 'Bank', pkgs: ['com.jago.digitalBanking'], words: ['jago'], strict: true },
  { id: 'bca', name: 'BCA', kind: 'Bank', pkgs: ['com.bca.mybca.omni.android', 'com.bca'], words: ['bca', 'mybca'] },
  { id: 'mandiri', name: 'Livin\' by Mandiri', kind: 'Bank', pkgs: ['id.bmri.livin'], words: ['mandiri', 'livin'], strict: true },
  { id: 'bri', name: 'BRImo', kind: 'Bank', pkgs: ['id.co.bri.brimo'], words: ['bri', 'brimo'] },
  { id: 'bni', name: 'BNI', kind: 'Bank', pkgs: ['id.bni.wondr', 'src.com.bni'], words: ['bni', 'wondr'] }
];

// Aplikasi yang masuk akal untuk satu dompet: yang namanya disebut; kalau tidak ada, semua yang sejenis.
export function appsFor(wallet) {
  const name = ' ' + String(wallet.name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const named = APPS.filter(a => (!a.strict || a.kind === wallet.type) && a.words.some(w => name.includes(' ' + w + ' ')));
  return named.length ? named : APPS.filter(a => a.kind === wallet.type);
}
