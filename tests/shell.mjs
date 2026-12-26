// Memeriksa daftar berkas offline di sw.js: semua ada, tidak ada yang terlewat, versi sama dengan env.js.
// Jalankan: node tests/shell.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rd = p => readFileSync(join(root, p), 'utf8');
let ok = 0;
const t = (name, fn) => { try { fn(); ok++; console.log('ok   ' + name); } catch (e) { console.error('GAGAL ' + name + '\n     ' + e.message); process.exitCode = 1; } };

const sw = rd('sw.js');
const shell = [...sw.match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
const set = new Set(shell);

t('semua berkas di daftar offline ada', () => {
  for (const f of shell) if (f !== './') assert.ok(existsSync(join(root, f)), 'tidak ada: ' + f);
  assert.equal(set.size, shell.length, 'ada berkas ganda di daftar');
});
t('semua modul js masuk daftar offline', () => {
  for (const f of readdirSync(join(root, 'js'))) assert.ok(set.has('js/' + f), 'js/' + f + ' belum ada di sw.js');
});
t('semua import antar modul tercakup', () => {
  for (const f of readdirSync(join(root, 'js'))) {
    for (const m of rd('js/' + f).matchAll(/from '(\.\/[^']+)'/g)) assert.ok(set.has('js/' + normalize(m[1])), f + ' mengimpor ' + m[1] + ' yang belum ada di sw.js');
  }
});
t('index.html hanya merujuk berkas yang tersimpan offline', () => {
  const html = rd('index.html');
  for (const m of html.matchAll(/(?:href|src)="([^"#:]+)"/g)) assert.ok(set.has(m[1]), 'index.html merujuk ' + m[1]);
  assert.ok(set.has('index.html') && set.has('./'));
});
t('css hanya merujuk huruf yang tersimpan offline', () => {
  for (const f of ['css/retro.css', 'css/app.css']) {
    for (const m of rd(f).matchAll(/url\("?([^")]+)"?\)/g)) assert.ok(set.has(normalize(join(dirname(f), m[1]))), f + ' merujuk ' + m[1]);
  }
});
t('manifest merujuk ikon yang tersimpan offline', () => {
  const mf = JSON.parse(rd('manifest.webmanifest'));
  for (const i of mf.icons) assert.ok(set.has(i.src), i.src);
  for (const sc of mf.shortcuts || []) for (const i of sc.icons || []) assert.ok(set.has(i.src), i.src);
  assert.equal(mf.start_url, './'); assert.equal(mf.scope, './'); assert.ok(!('id' in mf));
});
t('versi sw.js sama dengan APP_VERSION', () => {
  const v = /APP_VERSION = '([^']+)'/.exec(rd('js/env.js'))[1];
  assert.equal(/const VERSION = '([^']+)'/.exec(sw)[1], 'bukukas-' + v);
});
t('versi package.json sama dengan APP_VERSION', () => {
  const v = /APP_VERSION = '([^']+)'/.exec(rd('js/env.js'))[1];
  assert.equal(JSON.parse(rd('package.json')).version, v);
  assert.equal(JSON.parse(rd('native/package.json')).version, v);
});
t('pembungkus Android: konfigurasi, kunci tanda tangan, dan alur kerja konsisten', () => {
  const cfg = JSON.parse(rd('native/capacitor.config.json'));
  assert.equal(cfg.webDir, 'www'); assert.match(cfg.appId, /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/);
  assert.equal(cfg.server.androidScheme, 'https', 'jangan ubah skema: data tersimpan per asal (origin)');
  const wf = rd('.github/workflows/android.yml');
  for (const s of ['native/prepare.mjs', 'patch-android.mjs', 'assembleRelease', 'secrets.ANDROID_KEYSTORE_BASE64', 'secrets.ANDROID_KEYSTORE_PASSWORD', "tags: ['v*']"]) assert.ok(wf.includes(s), 'alur kerja tidak memuat ' + s);
  assert.ok(!/--ks-pass pass:|--key-pass pass:/.test(wf), 'kata sandi kunci tidak boleh tertulis di alur kerja');
  assert.ok(wf.includes('contents: write'), 'perlu izin menulis untuk membuat rilis');
  const deps = JSON.parse(rd('native/package.json')).dependencies;
  for (const d of ['@capacitor/core', '@capacitor/cli', '@capacitor/android', '@capacitor/filesystem', '@capacitor/share', '@capacitor/local-notifications']) assert.ok(deps[d], d);
});
t('tidak ada kunci tanda tangan atau rahasia di dalam repo', () => {
  const bad = [], walk = d => { for (const e of readdirSync(join(root, d), { withFileTypes: true })) {
    if (['node_modules', '.git', 'www', 'android'].includes(e.name) && d.startsWith('native') || e.name === 'node_modules' || e.name === '.git') continue;
    const rel = d ? d + '/' + e.name : e.name;
    if (e.isDirectory()) walk(rel); else if (/\.(p12|jks|keystore|pfx|pem|key)$/i.test(e.name)) bad.push(rel);
  } };
  walk('');
  assert.deepEqual(bad, [], 'berkas kunci tidak boleh ada di repo: ' + bad.join(', '));
  const ig = rd('.gitignore');
  for (const p of ['*.p12', '*.jks', '*.keystore']) assert.ok(ig.includes(p), '.gitignore belum memuat ' + p);
});
t('berkas Jekyll dimatikan untuk GitHub Pages', () => { assert.ok(existsSync(join(root, '.nojekyll'))); });

console.log(`\n${ok} kelompok uji lulus` + (process.exitCode ? ', ada yang gagal' : ''));
