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

  // fokus otomatis formulir tidak boleh merebut kolom yang sudah dipilih pengguna
  const fokus = await page.evaluate(async () => {
    document.querySelector('#fab').click();
    document.querySelector('#fNote').focus();
    await new Promise(r => setTimeout(r, 200));
    return document.activeElement.id;
  });
  eq(fokus, 'fNote', 'fokus otomatis tidak merebut kolom yang sudah dipilih');
  await page.click('#sheet [data-act="sheet-close"]');
  await page.waitForSelector('#sheet', { state: 'hidden' });

  // tab riwayat, ada pencarian
  await tab('hist');
  const riwayat = await page.locator('#hList').innerText();
  ok(riwayat.includes('Ojek'), 'riwayat menampilkan Ojek' + (riwayat.includes('Ojek') ? '' : ' (dapat: ' + JSON.stringify(riwayat.slice(0, 300)) + ')'));
  await page.fill('#hSearch', 'gaji');
  await page.waitForTimeout(100);
  const hl = await page.locator('#hList').innerText();
  ok(hl.includes('Gaji') && !hl.includes('Ojek'), 'pencarian "gaji" menyaring daftar');
  await page.fill('#hSearch', '');
  await page.click('button[data-act="h-filter"][data-v="in"]');
  ok(!(await page.locator('#hList').innerText()).includes('Ojek'), 'penyaring Masuk menyembunyikan pengeluaran');
  await page.click('button[data-act="h-filter"][data-v="all"]');

  // hapus lalu urungkan: transaksi, dengan pintasan Ctrl+Z
  const hList = async () => page.locator('#hList').innerText();
  const armedDelete = async act => {
    const del = page.locator(`[data-act="${act}"]`);
    await del.click(); await page.waitForTimeout(600); await del.click();
    await page.waitForSelector('#sheet', { state: 'hidden' });
  };
  await page.click('#hList button.row:has-text("Ojek")');
  await page.waitForSelector('#sheet:not([hidden])');
  await armedDelete('f-del');
  ok((await toastText()).includes('Transaksi dihapus') && (await toastText()).includes('Urungkan'), 'hapus transaksi menawarkan Urungkan: ' + await toastText());
  ok(!(await hList()).includes('Ojek'), 'transaksi hilang dari riwayat');
  await page.focus('#hSearch');
  await page.keyboard.press('Control+z');
  ok(!(await hList()).includes('Ojek'), 'Ctrl+Z di kolom isian tidak mengurungkan hapusan');
  await page.locator('#hSearch').blur();
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  ok((await hList()).includes('Ojek'), 'Ctrl+Z di luar kolom isian mengembalikan transaksi');
  eq(await toastText(), 'Dikembalikan', 'hasil urungkan diumumkan');
  eq(await page.locator('#toast button').count(), 0, 'toast biasa tidak punya tombol');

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

  // hapus lalu urungkan: target, dengan ketukan ganda dan papan ketik
  const view = async () => page.locator('#view').innerText();
  await page.click('button[data-act="g-edit"]');
  await page.waitForSelector('#sheet:not([hidden])');
  const gdel = page.locator('[data-act="g-del"]');
  await gdel.click(); await page.waitForTimeout(100); await gdel.click();
  eq(await page.locator('#sheet').isHidden(), false, 'dua ketukan cepat pada Hapus belum menghapus');
  await page.waitForTimeout(600); await gdel.click();
  await page.waitForSelector('#sheet', { state: 'hidden' });
  const gt = (await toastText()).replace(/\s+/g, ' ');
  ok(gt.includes('Target Dana darurat dihapus, 1 catatan tabungan ikut terhapus') && gt.includes('Urungkan'), 'toast menyebut yang dihapus dan menawarkan Urungkan: ' + gt);
  eq(await page.locator('[data-act="g-edit"]').count(), 0, 'kartu target hilang dari daftar');
  let reached = false;
  for (let i = 0; i < 40 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await page.evaluate(() => !!document.activeElement && document.activeElement.dataset.act === 'toast-undo');
  }
  ok(reached, 'tombol Urungkan terjangkau lewat Tab');
  await page.waitForTimeout(8500);
  ok(await page.locator('#toast.show button').isVisible(), 'hitung mundur berhenti selama tombol Urungkan berfokus');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  ok((await page.locator('[data-act="g-edit"]').count()) === 1 && (await view()).includes('10%'), 'Urungkan mengembalikan target dan setorannya');
  eq(await toastText(), 'Dikembalikan', 'hasil urungkan diumumkan');

  // anggaran
  await page.click('button[data-act="plan-tab"][data-v="budget"]');
  await page.click('[data-act="b-set"]');
  await page.waitForSelector('#sheet:not([hidden])');
  await page.fill('.bi[data-cat="Makan & minum"]', '100000');
  await page.click('[data-act="b-save"]');
  await page.waitForSelector('#sheet', { state: 'hidden' });
  const bt = await page.locator('#view').innerText();
  ok(bt.includes('Makan & minum') && bt.includes('25%'), 'anggaran Makan & minum 100rb terpakai 25%');
  eq(await page.locator('#toast button').count(), 0, 'menyimpan anggaran tidak menawarkan Urungkan');

  // anggaran dikosongkan lalu diurungkan dengan tombol toast
  await page.click('[data-act="b-set"]');
  await page.waitForSelector('#sheet:not([hidden])');
  await page.fill('.bi[data-cat="Makan & minum"]', '');
  await page.click('[data-act="b-save"]');
  await page.waitForSelector('#sheet', { state: 'hidden' });
  ok((await toastText()).includes('Anggaran dikosongkan'), 'toast anggaran dikosongkan: ' + await toastText());
  ok(!(await view()).includes('25%'), 'anggaran hilang');
  await page.click('#toast button[data-act="toast-undo"]');
  await page.waitForTimeout(150);
  ok((await view()).includes('25%'), 'Urungkan mengembalikan anggaran');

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

  // ===== hapus lalu urungkan untuk tagihan, utang, dan aset (data contoh, konteks baru) =====
  {
    const c2 = await b.newContext({ viewport: { width: 390, height: 844 } });
    const p2 = await c2.newPage();
    p2.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    p2.on('pageerror', e => errs.push('pageerror: ' + e.message));
    await p2.goto(url);
    await p2.waitForSelector('#view .win');
    await p2.click('[data-act="demo"]');
    await p2.waitForSelector('.lcd svg');
    const hapusUrungkan = async (nama, baris, aksi) => {
      const n = await p2.locator(baris).count();
      await p2.locator(baris).first().click();
      await p2.waitForSelector('#sheet:not([hidden])');
      const del = p2.locator(`#sheet [data-act="${aksi}"]`);
      await del.click(); await p2.waitForTimeout(600); await del.click();
      await p2.waitForSelector('#sheet', { state: 'hidden' });
      const t = (await p2.locator('#toast').innerText()).replace(/\s+/g, ' ');
      ok(t.startsWith(nama + ' ') && t.includes('dihapus') && t.includes('Urungkan'), `hapus ${nama.toLowerCase()} menawarkan Urungkan: ${t}`);
      eq(await p2.locator(baris).count(), n - 1, `${nama.toLowerCase()} hilang dari daftar`);
      await p2.locator('#toast [data-act="toast-undo"]').click({ timeout: 2000 }).catch(() => ok(false, `tombol Urungkan ${nama.toLowerCase()} tidak bisa diketuk`));
      await p2.waitForTimeout(150);
      eq(await p2.locator(baris).count(), n, `${nama.toLowerCase()} kembali sesudah Urungkan`);
    };
    await p2.click('.taskbar .tab[data-v="plan"]');
    await p2.click('button[data-act="plan-tab"][data-v="bills"]');
    await hapusUrungkan('Tagihan', '#view button.row[data-act="r-edit"]', 'r-del');
    await p2.click('#startBtn'); await p2.click('[data-act="go"][data-v="debts"]');
    await hapusUrungkan('Catatan', '#view button.row[data-act="d-open"]', 'd-del');
    await p2.click('[data-act="page-back"]'); await p2.click('#startBtn'); await p2.click('[data-act="go"][data-v="assets"]');
    await hapusUrungkan('Aset', '#view button.row[data-act="a-edit"]', 'a-del');
    await c2.close();
  }

  // ===== cocokkan saldo (dompet e-wallet, konteks baru) =====
  {
    const c3 = await b.newContext({ viewport: { width: 390, height: 844 } });
    const p3 = await c3.newPage();
    p3.setDefaultTimeout(4000);
    p3.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    p3.on('pageerror', e => errs.push('pageerror: ' + e.message));
    const txt = async sel => (await p3.locator(sel).innerText()).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    const row = 'button.row[data-act="w-edit"]';
    const bukaCocok = async () => { await p3.click(row); await p3.click('[data-act="w-check"]'); };
    try {
      await p3.goto(url);
      await p3.click('button[data-act="w-new"][data-v="GoPay"]');
      eq(await p3.locator('[data-act="w-check"]').count(), 0, 'dompet baru belum menawarkan cocokkan saldo');
      await p3.fill('#wStart', '100000');
      await p3.click('[data-act="w-save"]');
      await p3.waitForSelector('#sheet', { state: 'hidden' });
      await bukaCocok();
      eq(await txt('#sheet .tb .t'), 'Cocokkan saldo', 'lembar cocokkan saldo terbuka');
      ok((await txt('#sheet')).includes('Saldo di Buku Kas Rp 100.000'), 'saldo menurut Buku Kas ditampilkan: ' + await txt('#sheet'));
      eq(await p3.locator('[data-act="rc-open"]').count(), 0, 'di web tidak ada tombol buka aplikasi');
      await p3.click('[data-act="rc-save"]');
      eq(await txt('#fErr'), 'Isi saldo di aplikasi.', 'kolom kosong ditolak');
      // saldo yang disalin dari aplikasi bank: desimal di belakang koma tidak boleh terbaca jadi ratusan kali lipat
      for (const tempel of ['Rp88.000,00', 'Rp 88.000,-', 'Rp 88,000.00', '88000']) {
        await p3.fill('#rcAmt', tempel);
        eq(await p3.inputValue('#rcAmt'), '88.000', 'tempelan "' + tempel + '" terbaca 88.000');
      }
      await p3.fill('#rcAmt', 'IDR 1,234,567.00');
      eq(await p3.inputValue('#rcAmt'), '1.234.567', 'tempelan format 1,234,567.00');
      await p3.fill('#rcAmt', '12.34');
      eq(await p3.inputValue('#rcAmt'), '1.234', 'menghapus satu angka dari 12.345 tidak memangkas jadi 12');
      await p3.fill('#rcAmt', '88000');
      eq(await txt('#rcOut'), 'Selisih Rp 12.000, saldo di aplikasi lebih sedikit', 'selisih langsung dihitung');
      await p3.fill('#rcAmt', '125000');
      eq(await txt('#rcOut'), 'Selisih Rp 25.000, saldo di aplikasi lebih banyak', 'selisih lebih banyak');
      await p3.fill('#rcAmt', '88000');
      eq(await txt('[data-act="rc-save"]'), 'Catat penyesuaian', 'tombol menyebut yang akan dilakukan');
      await p3.click('[data-act="rc-save"]');
      await p3.waitForSelector('#sheet', { state: 'hidden' });
      ok((await txt('#toast')).includes('Saldo GoPay disesuaikan: −Rp 12.000') && (await txt('#toast')).includes('Urungkan'), 'toast penyesuaian menawarkan Urungkan: ' + await txt('#toast'));
      ok((await txt(row)).includes('Rp 88.000') && (await txt(row)).includes('Cocok '), 'dompet memuat saldo baru dan tanda cocok: ' + await txt(row));
      await p3.click('#toast [data-act="toast-undo"]');
      await p3.waitForTimeout(150);
      ok((await txt(row)).includes('Rp 100.000') && !(await txt(row)).includes('Cocok '), 'Urungkan membatalkan penyesuaian: ' + await txt(row));
      // saldo sama: hanya ditandai cocok
      await bukaCocok();
      await p3.fill('#rcAmt', '100000');
      eq(await txt('#rcOut'), 'Cocok, tidak ada selisih', 'saldo sama');
      eq(await txt('[data-act="rc-save"]'), 'Tandai cocok', 'tombol berubah saat tidak ada selisih');
      await p3.click('[data-act="rc-save"]');
      await p3.waitForSelector('#sheet', { state: 'hidden' });
      eq(await txt('#toast'), 'Saldo GoPay sudah cocok', 'toast saldo cocok tanpa Urungkan');
      ok((await txt(row)).includes('Cocok '), 'tanggal cocok tampil di dompet');
      eq(await p3.locator('#view button.row[data-act="tx-edit"]').count(), 0, 'tidak ada transaksi penyesuaian bila cocok');
      // saldo kosong (0) sah; angka disembunyikan tidak bocor
      await p3.evaluate(() => { const k = 'bukukas.v2', d = JSON.parse(localStorage.getItem(k)); d.settings.hide = true; localStorage.setItem(k, JSON.stringify(d)); });
      await p3.reload();
      await bukaCocok();
      await p3.fill('#rcAmt', '0');
      eq(await txt('#rcOut'), 'Selisih Rp ••••••, saldo di aplikasi lebih sedikit', 'saldo 0 sah dan selisih disamarkan');
      await p3.click('[data-act="rc-save"]');
      await p3.waitForSelector('#sheet', { state: 'hidden' });
      ok(!/\d{3}/.test(await txt('#toast')), 'toast tidak membocorkan nominal saat angka disembunyikan: ' + await txt('#toast'));
    } catch (e) { ok(false, 'alur cocokkan saldo: ' + e.message.split('\n')[0]); }
    await c3.close();
  }

  // ===== saldo menipis: batasnya diatur di Pengaturan, muncul di Pengingat (konteks baru) =====
  {
    const c4 = await b.newContext({ viewport: { width: 390, height: 844 } });
    const p4 = await c4.newPage();
    p4.setDefaultTimeout(4000);
    p4.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    p4.on('pageerror', e => errs.push('pageerror: ' + e.message));
    const txt = async sel => (await p4.locator(sel).first().innerText()).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    const keAturan = async () => { await p4.click('#startBtn'); await p4.click('[data-act="go"][data-v="settings"]'); await p4.waitForSelector('.page-h h2'); };
    const keBeranda = async () => { await p4.click('[data-act="page-back"]'); await p4.waitForSelector('.lcd svg'); };
    try {
      await p4.goto(url);
      await p4.click('button[data-act="w-new"][data-v="Tunai"]');
      await p4.fill('#wStart', '40000');
      await p4.click('[data-act="w-save"]');
      await p4.waitForSelector('#sheet', { state: 'hidden' });
      eq(await p4.locator('#view .rem').count(), 0, 'tanpa batas tidak ada peringatan saldo');
      await keAturan();
      eq(await p4.inputValue('#setLow'), '', 'batas saldo awalnya kosong');
      await p4.fill('#setLow', '50000');
      await p4.click('[data-act="low-save"]');
      eq(await txt('#toast'), 'Batas saldo menipis disimpan', 'toast batas disimpan');
      await keBeranda();
      const baris = await txt('#view .rem');
      ok(baris.includes('Tunai') && baris.includes('Menipis') && baris.includes('Saldo Rp 40.000, di bawah batas Rp 50.000'), 'Pengingat memuat saldo menipis: ' + baris);
      await p4.click('#view .rem [data-act="w-edit"]');
      await p4.waitForSelector('#sheet:not([hidden])');
      eq(await p4.inputValue('#wName'), 'Tunai', 'tombol Lihat membuka dompet yang menipis');
      await p4.click('#sheet [data-act="sheet-close"]');
      await p4.waitForSelector('#sheet', { state: 'hidden' });
      await keAturan();
      eq(await p4.inputValue('#setLow'), '50.000', 'batas tersimpan tampil lagi');
      await p4.fill('#setLow', '');
      await p4.press('#setLow', 'Enter');
      eq(await txt('#toast'), 'Peringatan saldo menipis dimatikan', 'Enter menyimpan, batas kosong mematikan');
      await keBeranda();
      eq(await p4.locator('#view .rem').count(), 0, 'sesudah dimatikan peringatan hilang');
      // nama dompet panjang di layar 320 px: tag "Menipis" tidak boleh ikut terpotong
      await p4.setViewportSize({ width: 320, height: 700 });
      await p4.click('button.row[data-act="w-new"]');
      await p4.fill('#wName', 'BCA tabungan utama');
      await p4.click('[data-act="w-save"]');
      await p4.waitForSelector('#sheet', { state: 'hidden' });
      await keAturan();
      await p4.fill('#setLow', '50000');
      await p4.click('[data-act="low-save"]');
      await keBeranda();
      ok((await p4.locator('#view .rem', { hasText: 'BCA tabungan utama' }).count()) === 1, 'dompet bernama panjang ikut diingatkan');
      const hilang = await p4.evaluate(() => [...document.querySelectorAll('#view .rem .m b .tag')].filter(t => t.getBoundingClientRect().right > t.parentElement.getBoundingClientRect().right + 0.5).map(t => t.parentElement.textContent));
      eq(hilang.join(' | '), '', 'tag Pengingat utuh walau nama panjang');
    } catch (e) { ok(false, 'alur saldo menipis: ' + e.message.split('\n')[0]); }
    await c4.close();
  }

  await ctx.setOffline(false);
  ok(errs.length === 0, 'tidak ada galat JavaScript' + (errs.length ? ':\n' + errs.join('\n') : ''));
  await b.close(); await s.close();
  console.log(fails ? `\n${fails} pemeriksaan gagal` : '\nsemua pemeriksaan lulus');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('GAGAL', e); process.exit(1); });
