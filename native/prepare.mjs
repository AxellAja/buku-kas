// Menyalin berkas web ke native/www untuk dibungkus Capacitor menjadi aplikasi Android.
// Daftar berkas diambil dari SHELL di sw.js, jadi isinya sama persis dengan yang disimpan versi web untuk offline.
// Jalankan: node native/prepare.mjs
import { readFileSync, mkdirSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export function shellFiles(root) {
  const m = /const SHELL = \[([\s\S]*?)\];/.exec(readFileSync(join(root, 'sw.js'), 'utf8'));
  if (!m) throw new Error('Daftar SHELL tidak ditemukan di sw.js');
  return [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]).filter(f => f !== './');
}

export function prepare(root, out) {
  const files = shellFiles(root);
  rmSync(out, { recursive: true, force: true });
  for (const f of files) {
    const from = join(root, f);
    if (!existsSync(from)) throw new Error('Berkas tidak ada: ' + f);
    mkdirSync(dirname(join(out, f)), { recursive: true });
    copyFileSync(from, join(out, f));
  }
  if (!existsSync(join(out, 'index.html'))) throw new Error('index.html tidak ikut tersalin');
  return files;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const here = dirname(fileURLToPath(import.meta.url));
  const files = prepare(join(here, '..'), join(here, 'www'));
  console.log(files.length + ' berkas disalin ke native/www');
}
