// Titik masuk: memuat data, menggambar layar, mengurus peristiwa, mode offline, dan pemasangan.
import { $, $$, esc, today, monthShift } from './util.js';
import * as store from './store.js';
import { U, setRender, initNav, closeSheet, isSheetOpen, openPage, leavePage, keepFocus, toast, runUndo, acts as uiActs, moneyFmt, maxMonth, minMonth } from './ui.js';
import * as core from './sheets-core.js';
import * as planS from './sheets-plan.js';
import * as home from './view-home.js';
import * as hist from './view-hist.js';
import * as planV from './view-plan.js';
import * as report from './view-report.js';
import * as pages from './view-pages.js';
import * as settings from './view-settings.js';
import { ENV } from './env.js';
import { syncNotifications } from './notify.js';
import { pushWidget } from './widget.js';

let reg = null, deferred = null, updateRequested = false, errDismissed = false;

// ---------- tema ----------
function applyTheme() {
  const t = store.themePref(), root = document.documentElement;
  if (t === 'dark' || t === 'light') root.setAttribute('data-theme', t); else root.removeAttribute('data-theme');
  const dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', dark ? '#150B33' : '#008080');
}

// ---------- menu Mulai ----------
const menuOpen = () => !$('#menu').hidden;
function setMenu(open) {
  $('#menu').hidden = !open; $('#menuOv').hidden = !open;
  $('#startBtn').setAttribute('aria-expanded', String(open));
  if (open) { const f = $('#menu .it:not([hidden])'); if (f) f.focus(); }
}

// ---------- gambar layar ----------
const EYE = '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"/><circle cx="8" cy="8" r="2"/>';
function render() {
  const s = store.state();
  if (U.month > maxMonth()) U.month = maxMonth();
  if (U.month < minMonth()) U.month = minMonth();
  let html;
  if (U.page === 'settings') html = settings.renderSettings(s);
  else if (U.page) html = pages.renderPage(U.page, s);
  else if (U.tab === 'hist') html = hist.renderHist(s);
  else if (U.tab === 'plan') html = planV.renderPlan(s);
  else if (U.tab === 'report') html = report.renderReport(s);
  else html = home.renderHome(s);
  keepFocus(() => { $('#view').innerHTML = html; });
  chrome();
}
function chrome() {
  const s = store.state();
  $$('.taskbar .tab').forEach(b => { if (!U.page && b.dataset.v === U.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('#fab').hidden = !s.wallets.length || !!U.page;
  const hidden = !!s.settings.hide, hb = $('#hideBtn');
  hb.setAttribute('aria-pressed', String(hidden));
  hb.innerHTML = EYE + (hidden ? '<path d="M2 14 14 2"/>' : '') + '</svg>';
  const online = navigator.onLine !== false, ready = ENV.sw === 'ready';
  $('#led').className = 'led ' + (ready ? 'ok' : 'warn');
  $('#statTxt').textContent = !online ? 'OFFLINE' : ready ? 'SIAP OFFLINE' : 'ONLINE';
  $('#stat').title = ready ? 'Aplikasi tersimpan di perangkat dan bisa dipakai tanpa internet' : 'Mode offline belum siap';
  const bars = [], err = store.getLoadError();
  if (err && !errDismissed) bars.push(`<div class="err note" role="alert"><span>${esc(err)}</span><button type="button" class="btn sm" data-act="err-dismiss">Mengerti</button></div>`);
  if (store.isMemOnly()) bars.push('<div class="err" role="alert">Browser tidak mengizinkan penyimpanan (mode privat?). Data hanya bertahan selama halaman ini terbuka.</div>');
  if (store.isDemo()) bars.push('<div class="note"><span>Ini data contoh dan tidak disimpan.</span><button type="button" class="btn sm" data-act="demo-exit">Keluar dari contoh</button></div>');
  if (ENV.update) bars.push('<div class="note"><span>Versi baru tersedia.</span><button type="button" class="btn sm" data-act="reload">Muat ulang</button></div>');
  $('#bars').innerHTML = bars.join('');
  $('#installIt').hidden = !ENV.canInstall;
}

// ---------- aksi navigasi ----------
function applyUpdate() {
  if (reg && reg.waiting) { updateRequested = true; reg.waiting.postMessage({ type: 'SKIP_WAITING' }); setTimeout(() => { if (updateRequested) location.reload(); }, 4000); }
  else location.reload();
}
const nav = {
  'tab': el => { setMenu(false); if (U.page) leavePage(); U.tab = el.dataset.v; hist.resetHistLimit(); window.scrollTo(0, 0); render(); },
  'go': el => { setMenu(false); openPage(el.dataset.v); },
  'month': el => {
    const n = monthShift(U.month, +el.dataset.v);
    if (n <= maxMonth() && n >= minMonth()) { U.month = n; hist.resetHistLimit(); render(); }
  },
  'toggle-hide': () => { store.setSettings({ hide: !store.state().settings.hide }); },
  'menu-toggle': () => setMenu(menuOpen() ? false : true),
  'menu-close': () => setMenu(false),
  'set-theme': el => { store.setSettings({ theme: el.dataset.v }); applyTheme(); },
  'err-dismiss': () => { errDismissed = true; chrome(); },
  'install': async () => {
    setMenu(false);
    if (!deferred) return;
    deferred.prompt();
    try { await deferred.userChoice; } catch (e) { /* diabaikan */ }
    deferred = null; ENV.canInstall = false; render();
  },
  'reload': () => applyUpdate(),
  'check-update': async () => {
    if (!reg) { toast('Mode offline belum aktif.'); return; }
    try {
      await reg.update();
      if (reg.waiting) { ENV.update = true; render(); }
      else if (reg.installing) toast('Mengunduh versi baru...');
      else toast('Sudah versi terbaru');
    } catch (e) { toast('Tidak bisa memeriksa. Cek koneksi internet.'); }
  },
  'persist': async () => {
    try {
      const ok = await navigator.storage.persist();
      ENV.persisted = ok;
      toast(ok ? 'Penyimpanan permanen aktif' : 'Browser belum mengizinkan. Memasang aplikasi ke layar utama biasanya membantu.');
    } catch (e) { toast('Tidak didukung di browser ini.'); }
    render();
  }
};
const ACTS = Object.assign({}, core.acts, planS.acts, home.acts, hist.acts, planV.acts, report.acts, pages.acts, settings.acts, uiActs, nav);
const CHG = Object.assign({}, core.chg, planS.chg, home.chg, hist.chg, planV.chg, pages.chg, settings.chg);
const INP = Object.assign({}, core.inp, home.inp, hist.inp, pages.inp);
const ENTER = Object.assign({}, home.enter, settings.enter);

// ---------- peristiwa ----------
function wire() {
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = ACTS[el.dataset.act];
    if (fn) fn(el, e);
  });
  document.addEventListener('change', e => {
    const el = e.target.closest && e.target.closest('[data-chg]');
    const fn = el && CHG[el.dataset.chg];
    if (fn) fn(el, e);
  });
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.matches && el.matches('[data-money]')) moneyFmt(el);
    const fn = INP[el.id] || (el.dataset && INP[el.dataset.inp]);
    if (fn) fn(el, e);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      const f = ENTER[e.target.id];
      if (f) { e.preventDefault(); f(); return; }
      if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox' && e.target.closest('#sheet')) {
        const b = $('#sheet .actions .btn.def'); if (b && !b.disabled) { e.preventDefault(); b.click(); }
      }
    } else if (e.key === 'Escape') {
      if (menuOpen()) setMenu(false); else if (isSheetOpen()) closeSheet(); else if (U.page) leavePage();
    } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
      // di kolom isian, Ctrl/Cmd+Z tetap membatalkan ketikan
      if (!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && runUndo()) e.preventDefault();
    }
  });
  window.addEventListener('storage', e => { if (e.key === store.KEY && !store.isDemo()) store.reloadFromStorage(); });
  window.addEventListener('online', chrome);
  window.addEventListener('offline', chrome);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); planReminders(0); planWidget(0); });
  const mq = matchMedia('(prefers-color-scheme: dark)');
  if (mq.addEventListener) mq.addEventListener('change', applyTheme);
}

// Mencatat tagihan otomatis yang jatuh tempo dan memperbarui layar saat tanggal berganti.
let lastDay = today();
function tick() {
  const n = store.runAuto();
  if (n) toast(n + ' transaksi berulang dicatat otomatis');
  const t = today();
  if (t !== lastDay) { lastDay = t; render(); }
}

// Notifikasi Android dipasang ulang sesaat sesudah data berubah, juga saat aplikasi dibuka atau ditinggalkan.
// Saklar yang menyala tanpa izin (ponsel baru sesudah cadangan dipulihkan, atau izinnya dicabut) dimatikan dan diberi tahu.
let remindT = 0;
function planReminders(delay = 1500) {
  if (!ENV.native) return;
  clearTimeout(remindT);
  remindT = setTimeout(async () => {
    if (store.isDemo()) return;
    const r = await syncNotifications(store.state());
    if (r.reason !== 'denied' || store.isDemo() || !store.state().settings.nOn) return;
    store.setSettings({ nOn: false });
    toast('Izin notifikasi belum ada, jadi notifikasi dimatikan. Nyalakan lagi di Pengaturan.', { ms: 7000 });
  }, delay);
}

// Widget Android: potret ringkas dikirim sesaat sesudah data berubah, saat aplikasi dibuka, dan saat ditinggalkan.
let widgetT = 0;
function planWidget(delay = 1000) {
  if (!ENV.native) return;
  clearTimeout(widgetT);
  widgetT = setTimeout(() => { if (!store.isDemo()) pushWidget(store.state()); }, delay);
}

// ---------- offline dan pemasangan ----------
function initSW() {
  if (ENV.native) return; // aplikasi Android membawa semua berkasnya sendiri
  ENV.standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; ENV.canInstall = !ENV.standalone; render(); });
  window.addEventListener('appinstalled', () => { deferred = null; ENV.canInstall = false; ENV.standalone = true; render(); toast('Aplikasi terpasang'); });
  if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(v => { ENV.persisted = v; if (U.page === 'settings') render(); }).catch(() => {});
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) { ENV.sw = 'none'; return; }
  ENV.sw = navigator.serviceWorker.controller ? 'ready' : 'installing';
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updateRequested) { location.reload(); return; }
    ENV.sw = 'ready'; render();
  });
  navigator.serviceWorker.register('sw.js', { scope: './' }).then(r => {
    reg = r;
    const watch = w => {
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) { ENV.update = true; render(); }
        else if (w.state === 'redundant' && ENV.sw === 'installing') { ENV.sw = 'error'; render(); }
      });
    };
    if (r.waiting && navigator.serviceWorker.controller) ENV.update = true;
    watch(r.installing);
    r.addEventListener('updatefound', () => watch(r.installing));
    setInterval(() => { r.update().catch(() => {}); }, 6 * 3600 * 1000);
    return navigator.serviceWorker.ready;
  }).then(() => { ENV.sw = 'ready'; render(); }).catch(() => { ENV.sw = 'error'; render(); });
}

// ---------- mulai ----------
function boot() {
  store.load();
  applyTheme();
  setRender(render);
  initNav();
  store.subscribe(render);
  store.subscribe(() => planReminders());
  store.subscribe(() => planWidget());
  wire();
  const n = store.runAuto();
  render();
  if (n) toast(n + ' transaksi berulang dicatat otomatis');
  setInterval(tick, 60000);
  planReminders(0);
  planWidget(0);
  initSW();
  // Pintasan "Catat" dari ikon aplikasi: alamat berakhiran ?add=1
  if (new URLSearchParams(location.search).get('add') === '1') {
    try { history.replaceState({ o: 0 }, '', location.pathname + location.hash); } catch (e) { /* diabaikan */ }
    if (store.state().wallets.length) core.openTx();
  }
}
boot();
