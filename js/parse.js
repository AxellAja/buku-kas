// Pembaca ketikan cepat: "makan siang 25rb", "gaji +7,5jt", "bensin 30.000 kemarin", "kopi 18rb gopay".
// Murni logika, tanpa DOM, supaya mudah diuji.
const KW_OUT = [
  ['Makan & minum', ['makan', 'minum', 'kopi', 'nasi', 'ayam', 'bakso', 'mie', 'mi', 'sate', 'warteg', 'resto', 'restoran', 'cafe', 'kafe', 'jajan', 'snack', 'bubur', 'roti', 'sarapan', 'gofood', 'grabfood', 'shopeefood', 'boba', 'teh', 'es', 'gorengan', 'martabak']],
  ['Transportasi', ['bensin', 'pertalite', 'pertamax', 'parkir', 'tol', 'grab', 'gojek', 'gocar', 'goride', 'ojek', 'ojol', 'busway', 'transjakarta', 'krl', 'mrt', 'lrt', 'kereta', 'bus', 'taksi', 'angkot', 'servis', 'bengkel']],
  ['Tagihan', ['listrik', 'pln', 'token', 'pdam', 'wifi', 'internet', 'indihome', 'pulsa', 'kuota', 'cicilan', 'kos', 'kontrakan', 'sewa', 'bpjs', 'pajak', 'asuransi', 'langganan']],
  ['Hiburan', ['nonton', 'bioskop', 'netflix', 'spotify', 'game', 'youtube', 'konser', 'liburan', 'wisata', 'karaoke']],
  ['Kesehatan', ['dokter', 'obat', 'apotek', 'klinik', 'vitamin', 'gigi', 'rs', 'periksa']],
  ['Pendidikan', ['buku', 'kursus', 'kuliah', 'spp', 'les', 'ukt', 'sekolah', 'kelas']],
  ['Sosial', ['sedekah', 'zakat', 'donasi', 'infaq', 'amal', 'kado', 'hadiah', 'arisan', 'sumbangan']],
  ['Belanja', ['belanja', 'shopee', 'tokopedia', 'lazada', 'baju', 'sepatu', 'indomaret', 'alfamart', 'supermarket', 'tiktok', 'beli', 'skincare', 'pakaian']]
];
const KW_IN = [
  ['Gaji', ['gaji', 'thr', 'upah', 'honor']],
  ['Bonus', ['bonus', 'cashback', 'refund', 'hadiah', 'angpao']],
  ['Usaha', ['untung', 'omzet', 'jualan', 'usaha', 'freelance', 'proyek', 'dividen', 'bunga']]
];
const mkRE = l => new RegExp('(?:^|[^a-z])(?:' + l.join('|') + ')(?:$|[^a-z])');
const RE_OUT = KW_OUT.map(([c, l]) => [c, mkRE(l)]);
const RE_IN = KW_IN.map(([c, l]) => [c, mkRE(l)]);
const RE_INCOME = /(^|[^a-z])(gaji|thr|bonus|cashback|refund|dapat|terima|diterima|masuk|pemasukan|untung|omzet|dividen|bunga|upah|honor|freelance|jualan)($|[^a-z])/;
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function toValue(raw, suf) {
  suf = (suf || '').toLowerCase();
  const mult = { rb: 1e3, ribu: 1e3, k: 1e3, jt: 1e6, juta: 1e6 }[suf] || 1;
  if (mult > 1) {
    const v = /^\d+[.,]\d{1,2}$/.test(raw) ? parseFloat(raw.replace(',', '.')) : parseInt(raw.replace(/[.,]/g, ''), 10);
    return { v: Math.round(v * mult), scaled: false };
  }
  let v;
  if (/^\d{1,3}([.,]\d{3})+$/.test(raw)) v = parseInt(raw.replace(/[.,]/g, ''), 10);
  else if (/^\d+[.,]\d{1,2}$/.test(raw)) v = parseFloat(raw.replace(',', '.'));
  else v = parseInt(raw, 10);
  if (!isFinite(v)) return null;
  if (v > 0 && v < 1000) return { v: Math.round(v * 1000), scaled: true }; // "kopi 18" dianggap 18 ribu
  return { v: Math.round(v), scaled: false };
}

export function parseQuick(text, wallets = [], forceType) {
  const s0 = String(text || '').trim();
  if (!s0) return null;
  const s = s0.toLowerCase();
  const re = /(?:rp\.?\s*)?(\d+(?:[.,]\d+)*)\s*(ribu|rb|juta|jt|k)?(?![a-z])/gi;
  const cands = []; let m;
  while ((m = re.exec(s))) {
    const tv = toValue(m[1], m[2]);
    if (!tv || tv.v <= 0) continue;
    cands.push({ start: m.index, end: m.index + m[0].length, suf: !!m[2], v: tv.v, scaled: tv.scaled });
  }
  if (!cands.length) return null;
  const withSuf = cands.filter(c => c.suf);
  const pick = withSuf.length ? withSuf[withSuf.length - 1] : cands.reduce((a, b) => b.v > a.v ? b : a);
  let note = s0.slice(0, pick.start) + ' ' + s0.slice(pick.end);
  const plus = /^\s*\+/.test(s0) || /\s\+\s*$/.test(s0) || /\+\s*(?:rp)?\s*\d/i.test(s0);
  const type = forceType === 'in' || forceType === 'out' ? forceType : ((plus || RE_INCOME.test(' ' + s)) ? 'in' : 'out');
  // nama dompet yang disebut ("pakai gopay", "via bca")
  let wallet = null;
  for (const w of wallets) {
    const n = String(w.name || '').toLowerCase().trim();
    if (n.length < 2) continue;
    if (new RegExp('(?:^|[^a-z0-9])' + escRe(n) + '(?:$|[^a-z0-9])').test(' ' + s + ' ')) {
      wallet = w.id;
      note = note.replace(new RegExp('(?:\\b(?:pakai|pake|via|dari|lewat)\\s+)?(?:^|\\b)' + escRe(n) + '(?:\\b|$)', 'ig'), ' ');
      break;
    }
  }
  note = note.replace(/\bkemarin\b/ig, ' ').replace(/[+]/g, ' ').replace(/\s+/g, ' ').trim();
  let cat = 'Lainnya';
  for (const [c, r] of (type === 'in' ? RE_IN : RE_OUT)) { if (r.test(s)) { cat = c; break; } }
  if (note) note = note[0].toUpperCase() + note.slice(1);
  return { amount: pick.v, scaled: pick.scaled, type, cat, note, wallet, yesterday: /\bkemarin\b/.test(s) };
}
