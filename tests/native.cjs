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
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { Filesystem, Share } };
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

  // pengaturan
  await page.click('#startBtn'); await page.click('[data-act="go"][data-v="settings"]');
  await page.waitForSelector('.page-h h2');
  const txt = nb(await page.locator('#view').innerText());
  ok(txt.includes('Ini aplikasi Android'), 'pengaturan menjelaskan ini aplikasi Android');
  ok(!txt.includes('Cek pembaruan') && !txt.includes('Penyimpanan permanen') && !txt.includes('Pasang aplikasi'), 'tombol khusus browser tidak muncul');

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

  ok(errs.length === 0, 'tidak ada galat konsol' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); await s.close();
  console.log(fails ? `\n${fails} pemeriksaan gagal` : '\nsemua pemeriksaan lulus');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('GAGAL', e); process.exit(1); });
