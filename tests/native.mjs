// Menguji skrip pembungkus Android tanpa Android SDK: penyalin berkas web dan penyesuai proyek Capacitor.
// Proyek Android tiruan di bawah meniru templat Capacitor 7. Jalankan: node tests/native.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepare, shellFiles } from '../native/prepare.mjs';
import { patchAndroid } from '../native/patch-android.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0;
const t = (name, fn) => { try { fn(); ok++; console.log('ok   ' + name); } catch (e) { console.error('GAGAL ' + name + '\n     ' + e.message); process.exitCode = 1; } };
const tmp = () => mkdtempSync(join(tmpdir(), 'bukukas-test-'));
const w = (file, text) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };
const rd = f => readFileSync(f, 'utf8');
const count = (s, re) => (s.match(re) || []).length;

function fakeAndroid(compileSdk = 35) {
  const a = join(tmp(), 'android'), res = join(a, 'app/src/main/res');
  w(join(a, 'variables.gradle'), `ext {\n    minSdkVersion = 23\n    compileSdkVersion = ${compileSdk}\n    targetSdkVersion = ${compileSdk}\n}\n`);
  w(join(a, 'app/build.gradle'), `apply plugin: 'com.android.application'\n\nandroid {\n    namespace "com.axellaja.bukukas"\n    compileSdk rootProject.ext.compileSdkVersion\n    defaultConfig {\n        applicationId "com.axellaja.bukukas"\n        versionCode 1\n        versionName "1.0"\n    }\n    buildTypes {\n        release {\n            minifyEnabled false\n        }\n    }\n}\n`);
  w(join(res, 'values/styles.xml'), `<?xml version="1.0" encoding="utf-8" ?>\n<resources>\n\n    <style name="AppTheme" parent="Theme.AppCompat.Light.DarkActionBar">\n        <item name="colorPrimary">@color/colorPrimary</item>\n    </style>\n\n    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">\n        <item name="windowActionBar">false</item>\n        <item name="windowNoTitle">true</item>\n        <item name="android:background">@null</item>\n    </style>\n\n    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">\n        <item name="android:background">@drawable/splash</item>\n    </style>\n</resources>\n`);
  w(join(res, 'values/colors.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="colorPrimary">#3F51B5</color>\n    <color name="colorPrimaryDark">#303F9F</color>\n    <color name="colorAccent">#FF4081</color>\n</resources>\n`);
  w(join(res, 'mipmap-xxxhdpi/ic_launcher.webp'), 'lama');
  w(join(res, 'mipmap-xxxhdpi/ic_launcher_foreground.png'), 'lama');
  w(join(res, 'mipmap-anydpi-v26/ic_launcher.xml'), '<adaptive-icon/>');
  return { a, res };
}
const opts = { versionCode: 42, versionName: '1.2.3', iconsDir: join(root, 'native/icons') };

t('prepare menyalin persis berkas di SHELL sw.js dan tidak membawa tes atau alat', () => {
  const out = join(tmp(), 'www'), files = prepare(root, out);
  assert.deepEqual(files, shellFiles(root));
  for (const f of files) assert.ok(existsSync(join(out, f)), 'tidak tersalin: ' + f);
  assert.ok(existsSync(join(out, 'index.html')) && existsSync(join(out, 'js/app.js')) && existsSync(join(out, 'fonts/unifont.woff')));
  const top = readdirSync(out);
  for (const bad of ['tests', 'tools', 'native', '.github', 'package.json', 'README.md']) assert.ok(!top.includes(bad), bad + ' ikut tersalin');
});

t('patch: nomor versi, lint, tema, warna, dan ikon', () => {
  const { a, res } = fakeAndroid();
  const done = patchAndroid(a, opts);
  assert.deepEqual(done, ['versi', 'lint', 'tema', 'warna', 'ikon']);
  const g = rd(join(a, 'app/build.gradle'));
  assert.match(g, /versionCode 42\b/); assert.match(g, /versionName "1\.2\.3"/);
  assert.match(g, /lint \{\s+checkReleaseBuilds false\s+abortOnError false\s+\}/);
  const st = rd(join(res, 'values/styles.xml'));
  const theme = /<style name="AppTheme\.NoActionBar"[\s\S]*?<\/style>/.exec(st)[0];
  assert.match(theme, /android:statusBarColor">#005F5F</); assert.match(theme, /windowOptOutEdgeToEdgeEnforcement">true</);
  assert.ok(!/@drawable\/splash/.test(st) && /android:background">#008080</.test(st), 'layar pembuka belum diganti');
  assert.equal(count(st, /<style\b/g), count(st, /<\/style>/g));
  const c = rd(join(res, 'values/colors.xml'));
  assert.match(c, /colorPrimary">#008080</); assert.match(c, /colorPrimaryDark">#005F5F</); assert.match(c, /colorAccent">#000080</);
  assert.ok(existsSync(join(res, 'mipmap-xxxhdpi/ic_launcher.png')) && existsSync(join(res, 'mipmap-mdpi/ic_launcher_round.png')));
  assert.ok(!existsSync(join(res, 'mipmap-xxxhdpi/ic_launcher.webp')), 'webp lama harus dihapus supaya tidak ada sumber daya ganda');
  assert.match(rd(join(res, 'mipmap-anydpi-v26/ic_launcher.xml')), /@mipmap\/ic_launcher_foreground/);
  assert.match(rd(join(res, 'values/bukukas_colors.xml')), /bukukas_teal">#008080</);
});

t('patch: dijalankan dua kali tidak menggandakan apa pun', () => {
  const { a, res } = fakeAndroid();
  patchAndroid(a, opts); patchAndroid(a, { ...opts, versionCode: 43 });
  const st = rd(join(res, 'values/styles.xml')), g = rd(join(a, 'app/build.gradle'));
  assert.equal(count(st, /android:statusBarColor/g), 1);
  assert.equal(count(g, /checkReleaseBuilds/g), 1);
  assert.match(g, /versionCode 43\b/);
});

t('patch: SDK di bawah 35 tidak diberi atribut baru yang akan menggagalkan pembangunan', () => {
  const { a, res } = fakeAndroid(34);
  patchAndroid(a, opts);
  const st = rd(join(res, 'values/styles.xml'));
  assert.ok(!/windowOptOutEdgeToEdgeEnforcement/.test(st));
  assert.match(st, /android:statusBarColor/);
});

t('patch: berkas bawaan yang tidak dikenali dilewati tanpa galat', () => {
  const a = join(tmp(), 'android'); mkdirSync(a, { recursive: true });
  assert.deepEqual(patchAndroid(a, { versionCode: 1, versionName: '1.0.0' }), []);
  w(join(a, 'app/src/main/res/values/styles.xml'), '<resources><style name="Lain" parent="X"></style></resources>');
  assert.deepEqual(patchAndroid(a, { versionCode: 1, versionName: '1.0.0' }), []);
});

t('ikon peluncur lengkap untuk lima kerapatan layar', () => {
  for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) for (const f of ['ic_launcher', 'ic_launcher_round', 'ic_launcher_foreground']) {
    const p = join(root, 'native/icons/mipmap-' + d, f + '.png');
    assert.ok(existsSync(p), 'tidak ada: ' + p);
    assert.equal(readFileSync(p).subarray(1, 4).toString(), 'PNG');
  }
});

console.log(`\n${ok} kelompok uji lulus` + (process.exitCode ? ', ada yang gagal' : ''));
