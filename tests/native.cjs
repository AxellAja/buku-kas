// Menguji mode aplikasi Android di browser dengan window.Capacitor tiruan:
// aplikasi disajikan dari folder hasil native/prepare.mjs di akar situs (seperti https://localhost di Capacitor),
// service worker tidak dipakai, dan cadangan lewat Filesystem + Share.
const { chromium } = require('playwright');
const path = require('path'), os = require('os'), fs = require('fs');
const { serve } = require('./serve.cjs');
const root = path.resolve(__dirname, '..');
let fails = 0;
const ok = (c, m) => { if (c) console.log('ok   ' + m); else { fails++; console.log('GAGAL ' + m); } };

(async () => {
  const { prepare } = await import('../native/prepare.mjs');
  const www = fs.mkdtempSync(path.join(os.tmpdir(), 'bukukas-www-'));
  prepare(root, www);
  const s = await serve(www, '/');
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    window.__calls = []; window.__mode = 'ok';
    const Filesystem = { writeFile: async o => { window.__calls.push(['writeFile', o]); return { uri: 'file:///data/user/0/com.axellaja.bukukas/cache/' + o.path }; } };
    const Share = { share: async o => { window.__calls.push(['share', o]); if (window.__mode === 'cancel') throw new Error('Share canceled'); if (window.__mode === 'fail') throw new Error('boom'); return {}; } };
    window.__widget = [];
    const BukuKas = { openApp: async o => { window.__calls.push(['openApp', o]); if (window.__mode === 'fail') throw new Error('boom'); return { opened: window.__mode !== 'none' }; }, setWidgetData: async o => { window.__widget.push(JSON.parse(o.json)); } };
    window.__ln = []; window.__pending = []; window.__perm = 'prompt'; window.__grant = 'denied';
    const LocalNotifications = {
      getPending: async () => ({ notifications: window.__pending.map(id => ({ id })) }),
      cancel: async o => { window.__ln.push(['cancel', o.notifications]); window.__pending = window.__pending.filter(id => !o.notifications.some(n => n.id === id)); },
      checkPermissions: async () => ({ display: window.__perm }),
      requestPermissions: async () => { window.__ln.push(['request']); window.__perm = window.__grant; return { display: window.__perm }; },
      createChannel: async () => {},
      schedule: async o => { window.__ln.push(['schedule', o]); window.__pending.push(...o.notifications.map(n => n.id)); }
    };
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { Filesystem, Share, BukuKas, LocalNotifications } };
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('requestfailed', r => errs.push('requestfailed: ' + r.url()));
  const nb = x => x.replace(/ /g, ' ');
  const toast = async () => (await page.locator('#toast').innerText()).trim();

  await page.goto(`http://127.0.0.1:${s.port}/`);
  await page.waitForSelector('#view .win');
  await page.waitForTimeout(500);
  ok((await page.locator('#statTxt').innerText()) === 'SIAP OFFLINE', 'langsung "SIAP OFFLINE" tanpa menunggu service worker');
  ok((await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)) === 0, 'service worker tidak didaftarkan di aplikasi Android');
  ok(await page.locator('#installIt').isHidden(), 'tawaran "Pasang aplikasi" disembunyikan');

  // data: satu dompet dan satu transaksi
  await page.click('button[data-act="w-new"][data-v="Tunai"]');
  await page.fill('#wStart', '500000');
  await page.click('[data-act="w-save"]');
  await page.waitForSelector('.lcd svg');
  await page.fill('#qText', 'kopi 18rb');
  await page.click('[data-act="q-save"]');
  await page.waitForTimeout(150);

  // widget: potret dikirim sesudah mencatat, dan saklar di Pengaturan menyembunyikan saldo
  const potret = () => page.evaluate(() => window.__widget.at(-1) || {});
  try {
    await page.waitForFunction(() => (window.__widget.at(-1) || {}).total === 'Rp 482.000', null, { timeout: 4000 });
    ok(true, 'potret widget memuat saldo sesudah mencatat');
  } catch (e) { ok(false, 'potret widget sesudah mencatat: ' + JSON.stringify(await potret())); }

  // pengaturan
  await page.click('#startBtn'); await page.click('[data-act="go"][data-v="settings"]');
  await page.waitForSelector('.page-h h2');
  const txt = nb(await page.locator('#view').innerText());
  ok(txt.includes('Ini aplikasi Android'), 'pengaturan menjelaskan ini aplikasi Android');
  ok(!txt.includes('Cek pembaruan') && !txt.includes('Penyimpanan permanen') && !txt.includes('Pasang aplikasi'), 'tombol khusus browser tidak muncul');
  try {
    ok(await page.isChecked('#setWBal'), 'saldo di widget menyala secara bawaan');
    await page.uncheck('#setWBal', { timeout: 2000 });
    await page.waitForFunction(() => (window.__widget.at(-1) || {}).show === false, null, { timeout: 4000 });
    ok((await potret()).total === '••••••', 'saldo widget disembunyikan lewat saklar');
    await page.check('#setWBal');
    await page.waitForFunction(() => (window.__widget.at(-1) || {}).show === true, null, { timeout: 4000 });
    ok(txt.includes('tekan lama layar utama'), 'petunjuk memasang widget ada');
  } catch (e) { ok(false, 'saklar widget: ' + e.message.split('\n')[0]); }

  // cadangan JSON
  await page.click('[data-act="backup-now"]');
  await page.waitForFunction(() => window.__calls.length >= 2);
  let calls = await page.evaluate(() => window.__calls);
  const [fsCall, shCall] = calls;
  ok(fsCall[0] === 'writeFile' && /^buku-kas-\d{4}-\d{2}-\d{2}\.json$/.test(fsCall[1].path), 'berkas cadangan ditulis dengan nama bertanggal: ' + fsCall[1].path);
  ok(fsCall[1].directory === 'CACHE' && fsCall[1].encoding === 'utf8', 'ditulis ke folder cache sebagai UTF-8');
  let data = null; try { data = JSON.parse(fsCall[1].data); } catch (e) { /* diperiksa di bawah */ }
  ok(!!data && JSON.stringify(data).includes('Tunai') && JSON.stringify(data).includes('Kopi'), 'isi cadangan JSON memuat dompet dan transaksi');
  ok(shCall[0] === 'share' && shCall[1].files && shCall[1].files[0] === 'file:///data/user/0/com.axellaja.bukukas/cache/' + fsCall[1].path, 'lembar bagikan dibuka dengan berkas yang barusan ditulis');
  await page.waitForTimeout(100);
  ok((await toast()) === 'Cadangan dibagikan', 'pemberitahuan: ' + await toast());
  ok(nb(await page.locator('#view').innerText()).includes('hari ini'), 'cadangan terakhir tercatat hari ini');

  // CSV: dibatalkan pengguna, lalu gagal
  await page.evaluate(() => { window.__mode = 'cancel'; });
  await page.click('[data-act="csv"]');
  await page.waitForFunction(() => window.__calls.length >= 4);
  calls = await page.evaluate(() => window.__calls);
  ok(calls[2][1].path === 'buku-kas-semua.csv' && calls[2][1].data.startsWith('﻿Tanggal;Jenis'), 'CSV memakai pemisah titik koma dan BOM');
  await page.waitForTimeout(100);
  ok(!(await toast()).includes('CSV'), 'dibatalkan di lembar bagikan: tidak ada pesan sukses');
  await page.evaluate(() => { window.__mode = 'fail'; });
  await page.click('[data-act="backup-now"]');
  await page.waitForFunction(() => window.__calls.length >= 6);
  await page.waitForTimeout(100);
  ok((await toast()) === 'Berkas belum bisa disimpan. Coba lagi.', 'gagal menyimpan: pengguna diberi tahu (' + await toast() + ')');

  // cocokkan saldo: tombol untuk membuka aplikasi bank atau e-wallet
  await page.evaluate(() => { window.__mode = 'ok'; window.__calls = []; });
  await page.click('.taskbar .tab[data-v="home"]');
  await page.click('button.row[data-act="w-new"]');
  await page.click('[data-act="w-pre"][data-v="GoPay"]');
  await page.fill('#wStart', '50000');
  await page.click('[data-act="w-save"]');
  await page.waitForSelector('#sheet', { state: 'hidden' });
  const appsOpened = async () => (await page.evaluate(() => window.__calls)).filter(c => c[0] === 'openApp').map(c => c[1].packageName);
  const tombolBuka = async () => (await page.locator('[data-act="rc-open"]').allInnerTexts()).map(x => nb(x).trim()).join(', ');
  const bukaCocok = async nama => { await page.click(`button.row[data-act="w-edit"]:has-text("${nama}")`); await page.click('[data-act="w-check"]'); await page.waitForTimeout(150); };
  await bukaCocok('GoPay');
  ok((await tombolBuka()) === 'Buka GoPay', 'dompet GoPay menawarkan "Buka GoPay": ' + await tombolBuka());
  ok(await page.evaluate(() => document.activeElement.id !== 'rcAmt'), 'papan ketik tidak langsung muncul, tombol aplikasi tetap terlihat');
  await page.click('[data-act="rc-open"]');
  await page.waitForTimeout(100);
  ok((await appsOpened()).join() === 'com.gojek.gopay', 'membuka paket GoPay: ' + (await appsOpened()).join());
  await page.evaluate(() => { window.__mode = 'none'; window.__calls = []; });
  await page.click('[data-act="rc-open"]');
  await page.waitForTimeout(100);
  ok((await appsOpened()).join() === 'com.gojek.gopay,com.gojek.app', 'paket cadangan dicoba: ' + (await appsOpened()).join());
  ok((await toast()) === 'GoPay belum terpasang di ponsel ini', 'belum terpasang diberi tahu: ' + await toast());
  await page.evaluate(() => { window.__mode = 'fail'; });
  await page.click('[data-act="rc-open"]');
  await page.waitForTimeout(100);
  ok((await toast()) === 'GoPay belum bisa dibuka dari sini', 'galat saat membuka diberi tahu: ' + await toast());
  await page.evaluate(() => { window.__mode = 'ok'; });
  await page.click('[data-act="sheet-close"].tbtn');
  await page.waitForSelector('#sheet', { state: 'hidden' });
  await bukaCocok('Tunai');
  ok((await tombolBuka()) === '', 'dompet tunai tidak menawarkan aplikasi');
  await page.click('[data-act="sheet-close"].tbtn');

  // pengingat lewat notifikasi HP: izin ditolak lalu diberikan, jadwal dipasang ulang, contoh, dimatikan
  try {
    page.setDefaultTimeout(4000);
    const ln = () => page.evaluate(() => window.__ln);
    const dijadwalkan = () => page.evaluate(() => window.__ln.filter(c => c[0] === 'schedule').flatMap(c => c[1].notifications.map(n => n.title)));
    await page.click('#startBtn'); await page.click('[data-act="go"][data-v="settings"]');
    await page.waitForSelector('.page-h h2');
    ok(!(await page.isChecked('#nOn')), 'notifikasi awalnya mati');
    ok((await page.locator('[data-act="n-sample"]').count()) === 0, 'pilihan dan contoh baru muncul sesudah dinyalakan');
    await page.click('#nOn');
    await page.waitForTimeout(200);
    ok((await ln()).some(c => c[0] === 'request'), 'menyalakan notifikasi meminta izin');
    ok(!(await page.isChecked('#nOn')), 'izin ditolak: saklar kembali mati');
    ok((await toast()).startsWith('Izin notifikasi ditolak'), 'izin ditolak diberi tahu: ' + await toast());
    await page.evaluate(() => { window.__grant = 'granted'; window.__perm = 'prompt'; });
    await page.click('#nOn');
    await page.waitForTimeout(200);
    ok(await page.isChecked('#nOn'), 'izin diberikan: notifikasi menyala');
    ok((await toast()) === 'Notifikasi dinyalakan', 'toast: ' + await toast());
    await page.check('input[data-key="nDaily"]');
    await page.waitForFunction(() => window.__ln.some(c => c[0] === 'schedule' && c[1].notifications.some(n => n.title === 'Catat keuangan hari ini')), null, { timeout: 6000 });
    ok(true, 'pilihan berubah: jadwal dipasang ulang');
    await page.click('[data-act="n-sample"]');
    await page.waitForTimeout(200);
    ok((await dijadwalkan()).includes('Contoh pengingat'), 'contoh dijadwalkan');
    ok((await toast()) === 'Contoh dikirim, muncul beberapa detik lagi', 'toast contoh: ' + await toast());
    await page.uncheck('#nOn');
    await page.waitForFunction(() => window.__pending.length <= 1, null, { timeout: 6000 }); // tersisa paling banyak contoh
    ok((await toast()) === 'Notifikasi dimatikan', 'toast: ' + await toast());
    ok((await page.locator('input[data-key="nDaily"]').count()) === 0, 'pilihan disembunyikan saat mati');
    await page.click('[data-act="page-back"]');
  } catch (e) { ok(false, 'alur notifikasi: ' + e.message.split('\n')[0]); }

  // saklar menyala tanpa izin (mis. sesudah cadangan dipulihkan di ponsel baru): tidak boleh diam-diam tetap menyala
  try {
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('bukukas.v2')); d.settings.nOn = true; localStorage.setItem('bukukas.v2', JSON.stringify(d)); });
    await page.reload();
    await page.waitForSelector('#view .win');
    await page.waitForFunction(() => document.getElementById('toast').textContent.startsWith('Izin notifikasi belum ada'), null, { timeout: 4000 });
    await page.click('#startBtn'); await page.click('[data-act="go"][data-v="settings"]');
    await page.waitForSelector('#nOn');
    ok(!(await page.isChecked('#nOn')), 'izin tidak ada: saklar dimatikan dan pengguna diberi tahu');
  } catch (e) { ok(false, 'izin hilang: ' + e.message.split('\n')[0]); }

  ok(errs.length === 0, 'tidak ada galat konsol' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); await s.close();
  console.log(fails ? `\n${fails} pemeriksaan gagal` : '\nsemua pemeriksaan lulus');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('GAGAL', e); process.exit(1); });
