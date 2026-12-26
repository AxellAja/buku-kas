// Mengambil tangkapan layar semua layar utama (terang dan gelap) memakai data contoh. Hanya untuk pemeriksaan visual.
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { serve } = require('./serve.cjs');
const out = process.env.SHOTS || path.join(os.tmpdir(), 'bukukas-shots');
const W = +process.env.W || 390;
fs.mkdirSync(out, { recursive: true });
(async () => {
  const s = await serve(path.resolve(__dirname, '..'), '/buku-kas/');
  const b = await chromium.launch();
  const errs = [];
  for (const scheme of ['light', 'dark']) {
    const ctx = await b.newContext({ viewport: { width: W, height: 844 }, deviceScaleFactor: 1, colorScheme: scheme });
    const page = await ctx.newPage(), main = page;
    const watch = p => { p.on('pageerror', e => errs.push(scheme + ' pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(scheme + ' console: ' + m.text()); }); };
    watch(page);
    await page.goto(`http://127.0.0.1:${s.port}/buku-kas/`);
    await page.waitForSelector('#view .win');
    const shot = async (name, page = main) => {
      await page.waitForTimeout(150);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (wide > 0) errs.push(`${name} ${scheme} ${W}: gulir mendatar ${wide}px`);
      // toast menempel (position:fixed) tidak menambah lebar gulir, jadi tepinya diperiksa sendiri
      const out2 = await page.evaluate(() => { const t = document.querySelector('#toast.show'); if (!t) return 0; const r = t.getBoundingClientRect(); return Math.max(-r.left, r.right - window.innerWidth, 0); });
      if (out2 > 0) errs.push(`${name} ${scheme} ${W}: toast keluar layar ${out2}px`);
      // keterangan di baris dompet tidak boleh terpotong jadi "…"
      const cut = await page.evaluate(() => [...document.querySelectorAll('button.row[data-act="w-edit"] small')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth).map(e => e.textContent));
      if (cut.length) errs.push(`${name} ${scheme} ${W}: keterangan dompet terpotong: ${cut.join(' | ')}`);
      // tag pada judul baris Pengingat tidak boleh ikut terpotong
      const lost = await page.evaluate(() => [...document.querySelectorAll('.rem .m b .tag')].filter(t => t.offsetParent && t.getBoundingClientRect().right > t.parentElement.getBoundingClientRect().right + 0.5).map(t => t.parentElement.textContent));
      if (lost.length) errs.push(`${name} ${scheme} ${W}: tag Pengingat terpotong: ${lost.join(' | ')}`);
      await page.screenshot({ path: `${out}/${name}-${scheme}-${W}.png`, fullPage: name.startsWith('full-') });
    };
    await shot('00-welcome');
    await page.click('[data-act="demo"]');
    await page.waitForSelector('.lcd svg');
    await shot('01-home');
    await page.click('button.row[data-act="w-edit"]:has-text("GoPay")'); await page.waitForSelector('#sheet:not([hidden])'); await shot('01b-sheet-dompet');
    await page.click('[data-act="w-check"]'); await shot('01c-cocokkan');
    await page.fill('#rcAmt', '12345'); await shot('01d-cocokkan-selisih');
    await page.click('[data-act="rc-save"]'); await page.waitForSelector('#sheet', { state: 'hidden' }); await shot('01e-toast-cocokkan');
    await page.click('[data-act="toast-undo"]'); await page.waitForTimeout(3000);
    await page.fill('#qText', 'kopi susu 18rb pakai gopay');
    await shot('02-home-quick');
    await page.fill('#qText', '');
    await page.click('#startBtn'); await shot('03-menu'); await page.click('#menuOv', { position: { x: 5, y: 5 } });
    await page.click('#fab'); await page.waitForSelector('#sheet:not([hidden])'); await shot('04-sheet'); await page.click('[data-act="sheet-close"].tbtn');
    await page.click('.taskbar .tab[data-v="hist"]'); await shot('05-hist');
    await page.click('.taskbar .tab[data-v="plan"]'); await shot('06-plan-budget');
    await page.click('button[data-act="plan-tab"][data-v="goals"]'); await shot('full-07-plan-goals');
    await page.click('button[data-act="g-edit"]'); await page.waitForSelector('#sheet:not([hidden])');
    await page.click('[data-act="g-del"]'); await page.waitForTimeout(600); await page.click('[data-act="g-del"]');
    await page.waitForSelector('#sheet', { state: 'hidden' }); await shot('07b-toast-urungkan');
    await page.click('[data-act="toast-undo"]');
    await page.click('button[data-act="plan-tab"][data-v="bills"]'); await shot('08-plan-bills');
    await page.click('.taskbar .tab[data-v="report"]'); await shot('full-09-report');
    await page.click('#startBtn'); await page.click('[data-act="go"][data-v="debts"]'); await shot('10-debts');
    await page.click('[data-act="page-back"]'); await page.click('#startBtn'); await page.click('[data-act="go"][data-v="assets"]'); await shot('11-assets');
    await page.click('[data-act="page-back"]'); await page.click('#startBtn'); await page.click('[data-act="go"][data-v="split"]');
    await page.fill('#spSub', '240000'); await page.click('[data-act="sp-n"][data-v="1"]'); await shot('12-split');
    await page.click('[data-act="page-back"]'); await page.click('#startBtn'); await page.click('[data-act="go"][data-v="settings"]'); await shot('full-13-settings');
    // peringatan saldo menipis: batas besar supaya beberapa dompet contoh muncul
    await page.fill('#setLow', '5000000'); await page.click('[data-act="low-save"]'); await shot('13b-batas-saldo');
    await page.click('.taskbar .tab[data-v="home"]'); await page.waitForSelector('.lcd svg'); await shot('full-14-home-menipis');
    await ctx.close();
    // versi aplikasi Android (window.Capacitor tiruan): tombol buka aplikasi di Cocokkan saldo, termasuk yang banyak
    const apk = await b.newContext({ viewport: { width: W, height: 844 }, deviceScaleFactor: 1, colorScheme: scheme });
    await apk.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { BukuKas: { openApp: async () => ({ opened: false }) }, LocalNotifications: { getPending: async () => ({ notifications: [] }), cancel: async () => {}, checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }), createChannel: async () => {}, schedule: async () => {} } } }; });
    const hp = await apk.newPage();
    watch(hp);
    await hp.goto(`http://127.0.0.1:${s.port}/buku-kas/`);
    await hp.waitForSelector('#view .win');
    await hp.click('[data-act="demo"]');
    await hp.waitForSelector('.lcd svg');
    await hp.click('button.row[data-act="w-new"]'); await hp.fill('#wName', 'Tabungan'); await hp.click('[data-act="w-kind"][data-v="Bank"]');
    await hp.click('[data-act="w-save"]'); await hp.waitForSelector('#sheet', { state: 'hidden' });
    await hp.click('button.row[data-act="w-edit"]:has-text("Tabungan")'); await hp.click('[data-act="w-check"]'); await shot('01f-cocokkan-apk', hp);
    await hp.click('[data-act="rc-open"]'); await shot('01g-toast-apk', hp);
    await hp.click('[data-act="sheet-close"].tbtn'); await hp.click('#startBtn'); await hp.click('[data-act="go"][data-v="settings"]');
    await hp.click('#nOn'); await hp.waitForSelector('[data-act="n-sample"]'); await shot('full-15-settings-apk', hp);
    await apk.close();
  }
  console.log(errs.length ? errs.join('\n') : 'tanpa galat');
  await b.close(); await s.close();
})().catch(e => { console.error('GAGAL', e); process.exit(1); });
