// Ratchet audit pola UI/UX: menghitung pola yang bermasalah per berkas dan gagal bila hitungannya naik di atas batas.
// Konfigurasi pola: ui-ux-audit.json. Batas hitungan (baseline): ui-ux-baseline.json (cek, berkas, jumlah baris).
// Hitungan turun itu bagus: turunkan baseline supaya tidak bisa naik lagi. Jalankan: node tests/audit.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cfgPath = join(root, 'ui-ux-audit.json');
const basePath = process.env.AUDIT_BASELINE || join(root, 'ui-ux-baseline.json');
let ok = 0;
const t = (name, fn) => { try { fn(); ok++; console.log('ok   ' + name); } catch (e) { console.error('GAGAL ' + name + '\n     ' + e.message); process.exitCode = 1; } };

// Contoh teks yang HARUS dikenali tiap pola. Pola yang tidak melihat contohnya berarti rusak, dan hitungan nolnya tidak berarti apa-apa.
const SAMPLES = {
  deleteNoUndo: "toast('Target dihapus')",
  areYouSure: 'Apakah kamu yakin?',
  disabledSubmit: '<button type="button" class="btn def" id="spSave" disabled>',
  nativeDialog: "if (confirm('hapus?')) go()",
  fullAreaSpinner: '<div class="spinner"></div>'
};

const readJSON = (p, what) => {
  assert.ok(existsSync(p), what + ' tidak ada: ' + p);
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { throw new Error(what + ' bukan JSON yang sah: ' + e.message); }
};
// Pola ditulis untuk ripgrep (PCRE). Satu-satunya fitur PCRE yang dipakai di luar JS adalah awalan (?i).
const toRegExp = pattern => pattern.startsWith('(?i)') ? new RegExp(pattern.slice(4), 'i') : new RegExp(pattern);
// Diganti dalam satu lintasan: mengganti bertahap akan menimpa tanda bintang di hasil ganti sebelumnya.
const globRe = g => new RegExp('^' + g.replace(/\*\*\/|\*\*|\*|[.+?^${}()|[\]\\]/g,
  m => m === '**/' ? '(?:.*/)?' : m === '**' ? '.*' : m === '*' ? '[^/]*' : '\\' + m) + '$');
const SKIP_DIRS = new Set(['.git', 'node_modules', 'www', 'android']);
const walk = (dir, out = []) => {
  for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
    const rel = dir ? dir + '/' + e.name : e.name;
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(rel, out); } else out.push(rel);
  }
  return out;
};

t('setiap pola audit melihat contohnya', () => {
  const cfg = readJSON(cfgPath, 'ui-ux-audit.json');
  for (const [name, c] of Object.entries(cfg.checks)) {
    assert.ok(SAMPLES[name], 'cek ' + name + ' belum punya contoh di tests/audit.mjs');
    assert.ok(toRegExp(c.pattern).test(SAMPLES[name]), 'pola ' + name + ' tidak mengenali contohnya: ' + SAMPLES[name]);
  }
});

t('pola berkas melihat folder bertingkat', () => {
  assert.ok(globRe('js/**/*.js').test('js/a.js'), 'js/**/*.js harus melihat berkas langsung di js/');
  assert.ok(globRe('js/**/*.js').test('js/a/b/c.js'), 'js/**/*.js harus melihat berkas di folder bertingkat');
  assert.ok(globRe('tests/**').test('tests/a/b.mjs'), 'tests/** harus mencakup seluruh isi folder tes');
  assert.ok(!globRe('js/**/*.js').test('css/a.js'), 'js/**/*.js tidak boleh melihat folder lain');
  assert.ok(!globRe('js/*.js').test('js/a/b.js'), 'satu bintang tidak boleh melintasi folder');
});

t('pola deleteNoUndo melihat toast gabungan dan templat, bukan toast yang punya undo', () => {
  const re = toRegExp(readJSON(cfgPath, 'ui-ux-audit.json').checks.deleteNoUndo.pattern);
  assert.ok(re.test("toast('Transaksi dihapus' + tambahan);"), 'toast gabungan harus terhitung');
  assert.ok(re.test('toast(`Aset ${name} dihapus`);'), 'toast templat harus terhitung');
  assert.ok(!re.test("toast('Transaksi dihapus' + tambahan, { undo: r.undo });"), 'toast dengan undo bukan pelanggaran');
  assert.ok(!re.test("toast('x'); // catatan dihapus"), 'komentar di luar toast bukan pelanggaran');
  assert.ok(!re.test("toast('Masih dipakai, jadi belum bisa dihapus.')"), 'pesan penolakan hapus bukan pelanggaran');
});

t('hitungan pola bermasalah tidak melebihi baseline', () => {
  const cfg = readJSON(cfgPath, 'ui-ux-audit.json'), base = readJSON(basePath, 'ui-ux-baseline.json');
  const inc = cfg.include.map(globRe), exc = cfg.exclude.map(globRe);
  const files = walk('').filter(f => inc.some(r => r.test(f)) && !exc.some(r => r.test(f)));
  assert.ok(files.length > 10, 'berkas yang diperiksa terlalu sedikit (' + files.length + '): include salah?');
  const over = [], lower = [];
  for (const [name, c] of Object.entries(cfg.checks)) {
    const re = toRegExp(c.pattern), skip = (c.skip || []).map(globRe), limit = base[name] || {};
    const counts = {};
    for (const f of files) {
      if (skip.some(r => r.test(f))) continue;
      const n = readFileSync(join(root, f), 'utf8').split('\n').filter(l => re.test(l)).length;
      if (n) counts[f] = n;
    }
    for (const [f, n] of Object.entries(counts)) if (n > (limit[f] || 0)) over.push(`${name}: ${f} ${n} baris, batas ${limit[f] || 0}. ${c.fix}`);
    for (const [f, n] of Object.entries(limit)) if ((counts[f] || 0) < n) lower.push(`${name}: ${f} ${counts[f] || 0} baris, batas ${n}`);
  }
  if (lower.length) console.log('     catatan: hitungan turun, turunkan ui-ux-baseline.json:\n       ' + lower.join('\n       '));
  assert.ok(!over.length, 'pola bermasalah bertambah:\n       ' + over.join('\n       '));
});

console.log(`\n${ok} kelompok uji lulus` + (process.exitCode ? ', ada yang gagal' : ''));
