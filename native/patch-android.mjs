// Menyesuaikan proyek Android hasil `npx cap add android` supaya cocok untuk Buku Kas:
// nomor versi, warna, ikon peluncur, layar pembuka, dan tema bilah status.
// Setiap perubahan bersifat opsional. Kalau berkas bawaan Capacitor ternyata berbeda dari dugaan,
// perubahan itu dilewati dan pembangunan APK tetap berjalan (hanya tampilannya yang kembali ke bawaan).
// Jalankan dari folder native/: node patch-android.mjs   (nomor versi dari env VERSION_CODE)
import { readFileSync, writeFileSync, existsSync, readdirSync, copyFileSync, rmSync, statSync, mkdirSync } from 'node:fs';
import { join, dirname, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEAL = '#008080', TEAL_DARK = '#005F5F', NAVY = '#000080';

function edit(file, fn) {
  if (!existsSync(file)) return false;
  const a = readFileSync(file, 'utf8'), b = fn(a);
  if (b === a) return false;
  writeFileSync(file, b);
  return true;
}
const put = (file, text) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };
const colorTag = (name, hex) => [new RegExp('(<color\\s+name="' + name + '">)#[0-9A-Fa-f]{6,8}(</color>)'), '$1' + hex + '$2'];

export function patchAndroid(androidDir, { versionCode = 1, versionName = '1.0.0', iconsDir } = {}) {
  const done = [];
  const res = join(androidDir, 'app', 'src', 'main', 'res');

  // 1. Nomor versi. versionCode harus naik setiap pembangunan supaya APK baru bisa dipasang di atas yang lama.
  const gradle = join(androidDir, 'app', 'build.gradle');
  if (edit(gradle, s => s
    .replace(/versionCode\s+\d+/, 'versionCode ' + versionCode)
    .replace(/versionName\s+"[^"]*"/, 'versionName "' + versionName + '"'))) done.push('versi');
  // Pemeriksaan lint tidak ikut menggagalkan pembangunan rilis (hanya APK yang kita butuhkan).
  if (edit(gradle, s => /checkReleaseBuilds/.test(s) ? s : s.replace(/^android\s*\{/m, 'android {\n    lint {\n        checkReleaseBuilds false\n        abortOnError false\n    }'))) done.push('lint');

  // 2. Tema: bilah status teal. Di Android 15 ke atas isi aplikasi menembus bilah sistem secara bawaan,
  //    jadi pilih tampilan lama (isi di bawah bilah status) kalau SDK pembangunnya sudah mengenal atribut itu.
  let compileSdk = 0;
  const vars = join(androidDir, 'variables.gradle');
  if (existsSync(vars)) { const m = /compileSdkVersion\s*=\s*(\d+)/.exec(readFileSync(vars, 'utf8')); if (m) compileSdk = +m[1]; }
  if (edit(join(res, 'values', 'styles.xml'), s => {
    let o = s;
    const extra = ['        <item name="android:statusBarColor">' + TEAL_DARK + '</item>'];
    if (compileSdk >= 35) extra.push('        <item name="android:windowOptOutEdgeToEdgeEnforcement">true</item>');
    if (!/android:statusBarColor/.test(o)) o = o.replace(/(<style\s+name="AppTheme\.NoActionBar"[^>]*[^/]>)/, '$1\n' + extra.join('\n'));
    o = o.replace(/(<item\s+name="android:background">)@drawable\/splash(<\/item>)/g, '$1' + TEAL + '$2');
    return o;
  })) done.push('tema');

  // 3. Warna bawaan Capacitor diganti warna Buku Kas.
  if (edit(join(res, 'values', 'colors.xml'), s => s
    .replace(...colorTag('colorPrimary', TEAL))
    .replace(...colorTag('colorPrimaryDark', TEAL_DARK))
    .replace(...colorTag('colorAccent', NAVY)))) done.push('warna');

  // 4. Ikon peluncur: PNG per kerapatan layar, ditambah ikon adaptif yang rujukannya kita tulis sendiri
  //    (memakai warna dan berkas milik kita, jadi tidak bergantung pada nama di templat bawaan).
  if (iconsDir && existsSync(iconsDir)) {
    for (const d of readdirSync(iconsDir)) {
      const src = join(iconsDir, d);
      if (!statSync(src).isDirectory()) continue;
      const dst = join(res, d);
      mkdirSync(dst, { recursive: true });
      for (const f of readdirSync(src)) {
        const base = basename(f, extname(f));
        for (const ext of ['.webp', '.jpg', '.jpeg', '.png']) rmSync(join(dst, base + ext), { force: true }); // cegah sumber daya ganda
        copyFileSync(join(src, f), join(dst, f));
      }
    }
    put(join(res, 'values', 'bukukas_colors.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="bukukas_teal">${TEAL}</color>\n</resources>\n`);
    const adaptive = `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/bukukas_teal"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n`;
    put(join(res, 'mipmap-anydpi-v26', 'ic_launcher.xml'), adaptive);
    put(join(res, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'), adaptive);
    done.push('ikon');
  }
  return done;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const here = dirname(fileURLToPath(import.meta.url));
  const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));
  const code = parseInt(process.env.VERSION_CODE || '1', 10) || 1;
  const androidDir = join(here, 'android');
  if (!existsSync(androidDir)) { console.error('Folder native/android belum ada. Jalankan `npx cap add android` dulu.'); process.exit(1); }
  const done = patchAndroid(androidDir, { versionCode: code, versionName: pkg.version, iconsDir: join(here, 'icons') });
  console.log('Penyesuaian Android (versi ' + pkg.version + ', kode ' + code + '): ' + (done.join(', ') || 'tidak ada'));
}
