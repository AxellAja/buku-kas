// Uji menyeluruh di Chromium: pemasangan offline, catat transaksi, reload tanpa internet, data tetap ada.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { serve } = require('./serve.cjs');
const root = path.resolve(__dirname, '..');
const SHOTS = process.env.SHOTS || '';
let fails = 0;
const ok = (c, m) => { if (c) console.log('ok   ' + m); else { fails++; console.log('GAGAL ' + m); } };
const eq = (a, b, m) => ok(a === b, m + (a === b ? '' : `  (dapat: ${JSON.stringify(a)}, harap: ${JSON.stringify(b)})`));

(async () => {
  const s = await serve(root, '/buku-kas/');
  const url = `http://127.0.0.1:${s.port}/buku-kas/`;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  const lcd = async () => (await page.locator('.lcd svg').first().getAttribute('aria-label')) || '';
  const tab = async v => { await page.click(`.taskbar .tab[data-v="${v}"]`); await page.waitForTimeout(120); };
  const toastText = async () => (await page.locator('#toast').innerText()).trim();

  await page.goto(url);
  await page.waitForSelector('#view .win');
  eq(await page.locator('#view .win .t').first().innerText(), 'Selamat datang', 'layar sambutan muncul saat data kosong');

  // service worker dan cache
  const shell = [...fs.readFileSync(path.join(root, 'sw.js'), 'utf8').match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  const info = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const keys = await caches.keys(), c = await caches.open(keys[0]);
    return { keys, n: (await c.keys()).length };
  });
  eq(info.keys.join(), 'bukukas-' + /APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(root, 'js/env.js'), 'utf8'))[1], 'cache versi tunggal terbentuk');
  eq(info.n, shell.length, 'semua ' + shell.length + ' berkas aplikasi tersimpan di cache');

  // dompet pertama
  await page.click('button[data-act="w-new"][data-v="Tunai"]');
  await page.waitForSelector('#sheet:not([hidden])');
  eq(await page.inputValue('#wName'), 'Tunai', 'pilihan cepat mengisi nama dompet');
  await page.fill('#wStart', '500000');
  eq(await page.inputValue('#wStart'), '500.000', 'isian nominal diberi titik ribuan');
  await page.click('[data-act="w-save"]');
  await page.waitForSelector('#sheet', { state: 'hidden' });
  await page.waitForSelector('.lcd svg');
  ok((await lcd()).includes('500.000'), 'saldo awal tampil di layar LCD: ' + await lcd());

  // catat cepat: pengeluaran
  await page.fill('#qText', 'makan siang 25rb');
  eq((await page.locator('#qMeta .pill').innerText()).trim(), 'Keluar', 'ketikan dibaca sebagai pengeluaran');
  eq((await page.locator('#qAmt').innerText()).trim().replace(/\u00a0/g, ' '), 'Rp 25.000', 'nominal 25rb dibaca Rp 25.000');
  eq(await page.inputValue('#qCat'), 'Makan & minum', 'kategori ditebak Makan & minum');
  await page.click('#qBtn');
  await page.waitForTimeout(150);
  ok((await lcd()).includes('475.000'), 'saldo turun jadi 475.000: ' + await lcd());
  eq(await page.inputValue('#qText'), '', 'kolom catat cepat dikosongkan setelah simpan');
  ok((await page.locator('#view').innerText()).includes('Makan siang'), 'transaksi muncul di daftar Terbaru');

  // catat cepat: pemasukan dengan tanda plus
  await page.fill('#qText', '+gaji 3jt');
  eq((await page.locator('#qMeta .pill').innerText()).trim(), 'Masuk', 'tanda plus dibaca sebagai pemasukan');
  await page.press('#qText', 'Enter');
  await page.waitForTimeout(150);
  ok((await lcd()).includes('3.475.000'), 'gaji masuk, saldo 3.475.000: ' + await lcd());

  // ===== tanpa internet =====
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('.lcd svg');
  ok((await lcd()).includes('3.475.000'), 'OFFLINE: aplikasi terbuka dan data tetap ada');
  eq((await page.locator('#statTxt').innerText()).trim(), 'OFFLINE', 'OFFLINE: indikator status menunjukkan offline');
  eq(await page.title(), 'Buku Kas', 'OFFLINE: halaman dimuat dari cache');
  const fonts = await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family).sort().join('|'); });
  ok(fonts.includes('Unifont') && fonts.includes('DejaVu Cond'), 'OFFLINE: huruf piksel dan huruf teks termuat: ' + fonts);

  // catat lewat tombol + Catat saat offline
  await page.click('#fab');
  await page.waitForSelector('#sheet:not([hidden])');
  await page.fill('#fAmt', '10000');
  await page.selectOption('#fCat', 'Transportasi');
  await page.fill('#fNote', 'Ojek');
  await page.click('[data-act="f-save"]');
  await page.waitForSelector('#sheet', { state: 'hidden' });
  ok((await lcd()).includes('3.465.000'), 'OFFLINE: transaksi lewat formulir tersimpan: ' + await lcd());

  // tab riwayat, ada pencarian
  await tab('hist');
  ok((await page.locator('#hList').innerText()).includes('Ojek'), 'riwayat menampilkan Ojek');
  await page.fill('#hSearch', 'gaji');
  await page.waitForTimeout(100);
  const hl = await page.locator('#hList').innerText();
  ok(hl.includes('Gaji') && !hl.includes('Ojek'), 'pencarian "gaji" menyaring daftar');
  await page.fill('#hSearch', '');
  await page.click('button[data-act="h-filter"][data-v="in"]');
  ok(!(await page.locator('#hList').innerText()).includes('Ojek'), 'penyaring Masuk menyembunyikan pengeluaran');

  // target tabungan
  await tab('plan');
  await page.click('button[data-act="plan-tab"][data-v="goals"]');
  await page.click('button[data-act="g-new"][data-v="Dana darurat"]');
  await page.waitForSelector('#sheet:not([hidden])');
  await page.fill('#gTarget', '1000000');
  await page.click('[data-act="g-save"]');
  await page.waitForSelector('#sheet', { state: 'hidden' });
  ok((await page.locator('#view').innerText()).includes('Dana darurat'), 'target Dana darurat dibuat');
  await page.click('button[data-act="g-dep"]');
  await page.waitForSelector('#sheet:not([hidden])');
  await page.fill('#fAmt', '100000');
  await page.click('[data-act="f-save"]');
  await page.waitForSelector('#sheet', { state: 'hidden' });
  ok((await page.locator('#view').innerText()).includes('10%'), 'setoran 100rb ke target 1jt menjadi 10%');

  // anggaran
  await page.click('button[data-act="plan-tab"][data-v="budget"]');
  await page.click('[data-act="b-set"]');
  await page.waitForSelector('#sheet:not([hidden])');
  await page.fill('.bi[data-cat="Makan & minum"]', '100000');
  await page.click('[data-act="b-save"]');
  await page.waitForSelector('#sheet', { state: 'hidden' });
  const bt = await page.locator('#view').innerText();
  ok(bt.includes('Makan & minum') && bt.includes('25%'), 'anggaran Makan & minum 100rb terpakai 25%');

  // laporan
  await tab('report');
  const rt = await page.locator('#view').innerText();
  ok(rt.includes('Enam bulan terakhir') && rt.includes('Pengeluaran per kategori'), 'laporan menampilkan grafik dan kategori');
  ok((await page.locator('svg.ch').count()) >= 2, 'ada dua grafik SVG');

  // reload offline lagi, semua tetap
  await page.reload();
  await page.waitForSelector('.taskbar');
  await tab('plan');
  await page.click('button[data-act="plan-tab"][data-v="goals"]');
  ok((await page.locator('#view').innerText()).includes('10%'), 'OFFLINE: target dan setoran bertahan setelah reload');
  await tab('home');
  ok((await lcd()).includes('3.365.000'), 'OFFLINE: saldo akhir 3.365.000 (setoran 100rb keluar dari dompet): ' + await lcd());

  // split bill: saya bayar semua, bagian teman jadi piutang
  const nb = s => s.replace(/\u00a0/g, ' ');
  await page.click('#startBtn'); await page.click('[data-act="go"][data-v="split"]');
  await page.fill('#spSub', '240000');
  await page.click('[data-act="sp-n"][data-v="1"]');
  const res = nb(await page.locator('#spRes').innerText());
  ok(res.includes('Rp 264.000') && res.includes('Rp 88.000'), 'split bill: 240rb + pajak 10% dibagi 3 = 88rb per orang');
  await page.fill('input[data-inp="spName"][data-i="0"]', 'Rina');
  await page.fill('input[data-inp="spName"][data-i="1"]', 'Budi');
  await page.click('#spSave');
  await page.waitForSelector('.page-h h2');
  eq(await page.locator('.page-h h2').innerText(), 'Utang dan piutang', 'setelah patungan tercatat, halaman piutang terbuka');
  const dt = nb(await page.locator('#view').innerText());
  ok(dt.includes('Rina') && dt.includes('Budi') && dt.includes('Rp 176.000'), 'dua piutang 88rb tercatat (total 176rb)');
  await page.click('[data-act="page-back"]');
  await page.waitForSelector('.lcd svg');
  ok((await lcd()).includes('3.101.000'), 'saldo turun 264rb karena membayar seluruh tagihan: ' + await lcd());
  await tab('report');
  ok(nb(await page.locator('.kpi').innerText()).includes('Rp 123.000'), 'laporan: pengeluaran hanya bagianku (88rb), bukan 264rb');
  await tab('home');

  // tombol Back menutup lapisan paling atas
  await page.click('#fab');
  await page.waitForSelector('#sheet:not([hidden])');
  await page.goBack();
  await page.waitForSelector('#sheet', { state: 'hidden' });
  ok(true, 'tombol Back menutup formulir');
  await page.click('#startBtn'); await page.click('[data-act="go"][data-v="settings"]');
  await page.waitForSelector('.page-h h2');
  await page.goBack();
  await page.waitForSelector('.lcd svg');
  ok(true, 'tombol Back keluar dari halaman Pengaturan ke Beranda');

  await ctx.setOffline(false);
  ok(errs.length === 0, 'tidak ada galat JavaScript' + (errs.length ? ':\n' + errs.join('\n') : ''));
  await b.close(); await s.close();
  console.log(fails ? `\n${fails} pemeriksaan gagal` : '\nsemua pemeriksaan lulus');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('GAGAL', e); process.exit(1); });
