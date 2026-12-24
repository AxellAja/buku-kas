// Jembatan ke fitur Android (plugin Capacitor). Di browser, fitur ini tidak ada.
import { NATIVE } from './env.js';

export function plugin(name) {
  const C = typeof window !== 'undefined' ? window.Capacitor : null;
  if (!C) return null;
  return (C.Plugins && C.Plugins[name]) || (typeof C.registerPlugin === 'function' ? C.registerPlugin(name) : null);
}

// Membuka aplikasi lain seperti mengetuk ikonnya. Nama paketnya dicoba berurutan sampai ada yang terpasang.
export async function openApp(pkgs) {
  if (!NATIVE) return { ok: false, reason: 'web' };
  const bk = plugin('BukuKas');
  if (!bk) return { ok: false, reason: 'unavailable' };
  try {
    for (const packageName of [].concat(pkgs)) if (((await bk.openApp({ packageName })) || {}).opened) return { ok: true };
    return { ok: false, reason: 'notfound' };
  } catch (e) { return { ok: false, reason: 'error' }; }
}
