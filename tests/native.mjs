// Menguji skrip pembungkus Android tanpa Android SDK: penyalin berkas web dan penyesuai proyek Capacitor.
// Proyek Android tiruan di bawah meniru templat Capacitor 7. Jalankan: node tests/native.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepare, shellFiles } from '../native/prepare.mjs';
import { patchAndroid, missing } from '../native/patch-android.mjs';
import { APPS } from '../js/apps.js';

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
  w(join(a, 'app/src/main/AndroidManifest.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n\n    <application\n        android:allowBackup="true"\n        android:icon="@mipmap/ic_launcher"\n        android:theme="@style/AppTheme">\n\n        <activity\n            android:name=".MainActivity"\n            android:exported="true">\n        </activity>\n    </application>\n\n    <!-- Permissions -->\n\n    <uses-permission android:name="android.permission.INTERNET" />\n</manifest>\n`);
  const java = join(a, 'app/src/main/java/com/axellaja/bukukas');
  w(join(java, 'MainActivity.java'), 'package com.axellaja.bukukas;\n\nimport com.getcapacitor.BridgeActivity;\n\npublic class MainActivity extends BridgeActivity {}\n');
  return { a, res, java, manifest: join(a, 'app/src/main/AndroidManifest.xml') };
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
  assert.deepEqual(done, ['versi', 'lint', 'tema', 'warna', 'ikon', 'plugin', 'queries', 'res', 'izin', 'widget']);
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

const seimbang = s => count(s, /\{/g) === count(s, /\}/g) && count(s, /\(/g) === count(s, /\)/g);

t('patch: plugin Buku Kas disalin dan didaftarkan sebelum aplikasi dimulai', () => {
  const { a, java } = fakeAndroid();
  patchAndroid(a, opts);
  const appId = JSON.parse(rd(join(root, 'native/capacitor.config.json'))).appId;
  const plugin = rd(join(java, 'BukuKasPlugin.java')), main = rd(join(java, 'MainActivity.java'));
  assert.ok(plugin.includes('package ' + appId + ';') && main.includes('package ' + appId + ';'), 'nama paket harus sama dengan appId');
  assert.match(plugin, /@CapacitorPlugin\(name = "BukuKas"\)/);
  assert.match(plugin, /@PluginMethod\s+public void openApp\(PluginCall call\)/);
  const daftar = main.indexOf('registerPlugin(BukuKasPlugin.class);'), mulai = main.indexOf('super.onCreate(');
  assert.ok(daftar > 0 && mulai > daftar, 'registerPlugin harus sebelum super.onCreate');
  assert.ok(seimbang(plugin) && seimbang(main), 'kurung Java tidak seimbang');
  assert.match(plugin, /catch \(RuntimeException \w+\) \{\s*call\.reject\(/, 'galat lain saat membuka aplikasi harus dikembalikan sebagai penolakan');
});

t('patch: ikon dan izin notifikasi terpasang tanpa penggandaan', () => {
  const { a, res, manifest } = fakeAndroid();
  patchAndroid(a, opts); patchAndroid(a, opts);
  const icon = rd(join(res, 'drawable/ic_stat_bukukas.xml'));
  assert.match(icon, /^<\?xml[^>]*\?>\s*<vector /, 'ikon notifikasi harus gambar vektor');
  assert.equal(count(icon, /<vector\b/g), 1); assert.equal(count(icon, /<\/vector>/g), 1);
  for (const c of icon.match(/#[0-9A-Fa-f]{6,8}/g)) assert.equal(c.toUpperCase(), '#FFFFFFFF', 'ikon notifikasi hanya boleh putih (Android memakai alfanya saja)');
  const m = rd(manifest);
  for (const p of ['INTERNET', 'POST_NOTIFICATIONS', 'RECEIVE_BOOT_COMPLETED']) assert.equal(count(m, new RegExp('android:name="android.permission.' + p + '"', 'g')), 1, p);
  assert.ok(m.indexOf('RECEIVE_BOOT_COMPLETED') < m.indexOf('</manifest>'));
});

t('patch: skrip mengetahui bagian wajib yang belum terpasang', () => {
  const { a } = fakeAndroid();
  assert.equal(missing(a).length, 4, 'sebelum ditambal: MainActivity, manifest, ikon, tata letak widget');
  patchAndroid(a, opts);
  assert.deepEqual(missing(a), []);
});

t('patch: semua aplikasi uang didaftarkan di <queries> supaya terlihat di Android 11 ke atas', () => {
  const { a, manifest } = fakeAndroid();
  patchAndroid(a, opts); patchAndroid(a, opts);
  const m = rd(manifest);
  assert.equal(count(m, /<queries>/g), 1); assert.equal(count(m, /<\/queries>/g), 1);
  const blok = /<queries>[\s\S]*<\/queries>/.exec(m)[0];
  for (const pkg of APPS.flatMap(x => x.pkgs)) assert.equal(count(blok, new RegExp('<package android:name="' + pkg.replace(/\./g, '\\.') + '" />', 'g')), 1, pkg);
  assert.ok(m.indexOf('</queries>') < m.indexOf('</manifest>') && m.trim().endsWith('</manifest>'));
});

// Pemeriksaan XML sederhana: tiap tag pembuka punya penutupnya dengan urutan yang benar.
const xmlOk = (s, name) => {
  const stack = [];
  for (const m of s.replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>/g, '').matchAll(/<(\/?)([\w.:-]+)((?:\s+[\w.:-]+\s*=\s*"[^"<]*")*)\s*(\/?)>|<|>/g)) {
    if (!m[2]) assert.fail(name + ': tag tidak terbentuk di sekitar ' + s.slice(m.index - 20, m.index + 20));
    if (m[1]) assert.equal(stack.pop(), m[2], name + ': penutup tidak cocok </' + m[2] + '>');
    else if (!m[4]) stack.push(m[2]);
  }
  assert.deepEqual(stack, [], name + ': tag belum ditutup');
};

t('patch: widget terpasang tanpa penggandaan, XML terbentuk baik, dan semua rujukan res ada', () => {
  const { a, res, java, manifest } = fakeAndroid();
  patchAndroid(a, opts); patchAndroid(a, opts);
  const m = rd(manifest);
  assert.equal(count(m, /android\.appwidget\.provider/g), 1);
  assert.equal(count(m, /android:name="\.BukuKasWidget"/g), 1);
  const app = /<application[\s\S]*<\/application>/.exec(m)[0];
  assert.match(app, /BukuKasWidget[\s\S]*android\.appwidget\.action\.APPWIDGET_UPDATE/, 'receiver harus di dalam <application>');
  xmlOk(m, 'manifest');
  const files = readdirSync(join(root, 'native/android-src/res'), { recursive: true }).filter(f => f.endsWith('.xml'));
  for (const f of files) xmlOk(rd(join(res, f)), f);
  const semua = files.map(f => rd(join(res, f))).join('\n') + m + readdirSync(join(root, 'native/android-src/java')).map(f => rd(join(java, f))).join('\n');
  const ada = (jenis, nama) => jenis === 'id' ? semua.includes('@+id/' + nama)
    : jenis === 'string' || jenis === 'color' ? files.some(f => rd(join(res, f)).includes('<' + jenis + ' name="' + nama + '"'))
      : files.some(f => f.replace(/\\/g, '/').match(new RegExp('^' + jenis + '(-\\w+)?/' + nama + '\\.xml$')));
  const rujukan = [...semua.matchAll(/R\.(id|layout|string|drawable|xml)\.(\w+)|@(layout|string|drawable|xml|color)\/(bukukas\w*|ic_stat\w*)/g)].map(x => [x[1] || x[3], x[2] || x[4]]);
  assert.ok(rujukan.length > 10, 'rujukan tidak terbaca');
  for (const [jenis, nama] of rujukan) assert.ok(ada(jenis, nama), 'res tidak ada: ' + jenis + '/' + nama);
  const night = rd(join(res, 'values-night/bukukas_widget_colors.xml')), day = rd(join(res, 'values/bukukas_widget_colors.xml'));
  assert.deepEqual([...night.matchAll(/<color name="(\w+)"/g)].map(x => x[1]), [...day.matchAll(/<color name="(\w+)"/g)].map(x => x[1]), 'warna gelap dan terang harus sepasang');
  const provider = rd(join(java, 'BukuKasWidget.java')), plugin = rd(join(java, 'BukuKasPlugin.java'));
  assert.ok(seimbang(provider) && seimbang(plugin), 'kurung Java tidak seimbang');
  assert.match(plugin, /@PluginMethod\s+public void setWidgetData\(PluginCall call\)/);
  // nominal tidak boleh terpotong: kolom nama yang menyusut, kolom nominal selalu utuh; total mengecil sendiri
  const tata = rd(join(res, 'layout/bukukas_widget.xml'));
  const elemen = id => new RegExp('<TextView[^>]*android:id="@\\+id/' + id + '"[^>]*/>').exec(tata)?.[0] || assert.fail('tidak ada ' + id);
  for (const i of [1, 2, 3]) {
    assert.match(elemen('w_name' + i), /layout_width="0dp"[\s\S]*ellipsize="end"|ellipsize="end"[\s\S]*layout_width="0dp"/);
    assert.match(elemen('w_amt' + i), /layout_width="wrap_content"/);
    assert.doesNotMatch(elemen('w_amt' + i), /ellipsize/);
  }
  assert.match(elemen('w_total'), /autoSizeTextType="uniform"/);
  assert.match(elemen('w_total'), /ellipsize="end"/, 'Android 6-7 tidak punya autosize');
});

t('ikon peluncur lengkap untuk lima kerapatan layar', () => {
  for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) for (const f of ['ic_launcher', 'ic_launcher_round', 'ic_launcher_foreground']) {
    const p = join(root, 'native/icons/mipmap-' + d, f + '.png');
    assert.ok(existsSync(p), 'tidak ada: ' + p);
    assert.equal(readFileSync(p).subarray(1, 4).toString(), 'PNG');
  }
});

console.log(`\n${ok} kelompok uji lulus` + (process.exitCode ? ', ada yang gagal' : ''));
