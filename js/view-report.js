// Laporan: ringkasan bulanan, grafik, kategori, catatan otomatis, tabel setahun.
import { $, esc, rp, short, pct, mname, mshort, dshort, monthShift, daysInYM, today, ymOf } from './util.js';
import * as store from './store.js';
import { monthStats, dailySeries, yearSummary, insights } from './calc.js';
import { isHidden } from './util.js';
import { U, win, prog, empty, monthNav, rerender } from './ui.js';

const niceMax = v => {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
};
const axis = v => isHidden() ? '' : v === 0 ? '0' : short(v);

// Masuk dan keluar enam bulan, berakhir di bulan yang dipilih. Ketuk batang untuk pindah bulan.
function monthsChart(s, ym, ver) {
  const months = [];
  for (let i = 5; i >= 0; i--) months.push(monthShift(ym, -i));
  const data = months.map(m => { const st = monthStats(s, m, ver); return { ym: m, i: st.in, o: st.out }; });
  const max = niceMax(Math.max(1, ...data.map(d => Math.max(d.i, d.o))));
  const W = 320, H = 150, L = 36, R = 6, T = 8, B = 22, pw = W - L - R, ph = H - T - B, gw = pw / 6, bw = Math.min(16, (gw - 10) / 2);
  const y = v => T + ph - (v / max) * ph, hh = v => v > 0 ? Math.max(2, v / max * ph) : 0;
  let g = '', bars = '', labels = '', hits = '';
  [0, 0.5, 1].forEach(f => { const yy = y(max * f); g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/><text x="${L - 4}" y="${yy + 4}" text-anchor="end">${axis(max * f)}</text>`; });
  data.forEach((d, k) => {
    const x0 = L + k * gw, cx = x0 + gw / 2, sel = d.ym === ym;
    if (sel) bars += `<rect x="${x0 + 2}" y="${T}" width="${gw - 4}" height="${ph}" style="fill:var(--stripe)"/>`;
    if (d.i > 0) bars += `<rect class="bi" x="${cx - bw - 1}" y="${T + ph - hh(d.i)}" width="${bw}" height="${hh(d.i)}"/>`;
    if (d.o > 0) bars += `<rect x="${cx + 1}" y="${T + ph - hh(d.o)}" width="${bw}" height="${hh(d.o)}" style="fill:url(#hatch)"/>`;
    labels += `<text class="${sel ? 'sel' : ''}" x="${cx}" y="${H - 7}" text-anchor="middle">${esc(mshort(d.ym))}</text>`;
    hits += `<rect class="hit" x="${x0}" y="${T}" width="${gw}" height="${ph + B}" data-act="month-set" data-v="${d.ym}"><title>${esc(mname(d.ym))}: masuk ${esc(rp(d.i))}, keluar ${esc(rp(d.o))}</title></rect>`;
  });
  const alt = 'Masuk dan keluar enam bulan terakhir. ' + data.map(d => mshort(d.ym) + ': masuk ' + rp(d.i) + ', keluar ' + rp(d.o)).join('; ');
  return `<div class="legend"><span><i class="lin"></i>Masuk</span><span><i class="lout"></i>Keluar</span></div>
    <div class="sunk" style="padding:6px 4px 2px"><svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(alt)}">
      <defs><pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" style="fill:var(--c-out)"/><rect width="1.6" height="4" style="fill:var(--paper)"/></pattern></defs>
      ${g}${bars}${labels}${hits}</svg></div>
    <p class="hint" style="margin-top:6px">Ketuk satu bulan untuk melihat rinciannya.</p>`;
}

// Pengeluaran per hari di bulan yang dipilih, dengan garis rata-rata.
function dailyChart(s, ym, ver) {
  const arr = dailySeries(s, ym, ver), n = arr.length, tot = arr.reduce((a, b) => a + b, 0);
  if (!tot) return '';
  const td = today(), cur = ym === ymOf(td), days = cur ? Math.max(1, +td.slice(8)) : n, avg = tot / days;
  const max = niceMax(Math.max(...arr, avg));
  const W = 320, H = 118, L = 36, R = 6, T = 8, B = 20, pw = W - L - R, ph = H - T - B, step = pw / n, bw = Math.max(2, step - 2);
  const y = v => T + ph - (v / max) * ph;
  let g = '', bars = '', xs = '';
  [0, 0.5, 1].forEach(f => { const yy = y(max * f); g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/><text x="${L - 4}" y="${yy + 4}" text-anchor="end">${axis(max * f)}</text>`; });
  arr.forEach((v, i) => { if (v > 0) bars += `<rect class="bo" x="${L + i * step + 1}" y="${y(v)}" width="${bw}" height="${Math.max(2, T + ph - y(v))}"><title>${i + 1} ${esc(mname(ym).split(' ')[0])}: ${esc(rp(v))}</title></rect>`; });
  for (let d = 1; d <= n; d++) if (d === 1 || d % 5 === 0) xs += `<text x="${L + (d - 1) * step + step / 2}" y="${H - 6}" text-anchor="middle">${d}</text>`;
  const ya = y(avg);
  const line = `<line x1="${L}" x2="${W - R}" y1="${ya}" y2="${ya}" style="stroke:var(--ink);stroke-width:1;stroke-dasharray:4 3"/><text class="halo" x="${W - R - 2}" y="${ya - 4}" text-anchor="end">${isHidden() ? 'rata-rata' : 'rata-rata ' + esc(short(avg))}</text>`;
  return `<div class="sunk" style="padding:6px 4px 2px"><svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="Pengeluaran per hari di ${esc(mname(ym))}, rata-rata ${esc(rp(Math.round(avg)))} per hari">${g}${bars}${line}${xs}</svg></div>`;
}

function catRows(map, total, cls) {
  return Object.entries(map).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="cat"><span class="t">${esc(c)}</span><span class="v">${rp(v)} <small>${pct(v, total)}%</small></span>${prog(pct(v, total), 'thin ' + cls)}</div>`).join('');
}

function yearTable(s, ym, ver) {
  const rows = yearSummary(s, ym.slice(0, 4), ver);
  let ti = 0, to = 0;
  const body = rows.map(r => {
    ti += r.in; to += r.out;
    const has = r.n > 0, net = r.in - r.out;
    return `<tr class="${r.ym === ym ? 'cur' : ''}"><th scope="row">${esc(mshort(r.ym))}</th><td class="num">${has ? short(r.in) : '–'}</td><td class="num">${has ? short(r.out) : '–'}</td><td class="num ${net < 0 ? 'out-c' : net > 0 ? 'in-c' : ''}">${has ? short(net) : '–'}</td></tr>`;
  }).join('');
  const tn = ti - to;
  return `<div class="tblw"><table class="tbl"><thead><tr><th scope="col">Bulan</th><th scope="col">Masuk</th><th scope="col">Keluar</th><th scope="col">Selisih</th></tr></thead><tbody>${body}<tr><th scope="row">Total</th><td class="num">${short(ti)}</td><td class="num">${short(to)}</td><td class="num ${tn < 0 ? 'out-c' : 'in-c'}">${short(tn)}</td></tr></tbody></table></div>`;
}

export function renderReport(s) {
  if (!s.tx.length) return win('Laporan', empty('Laporan muncul setelah ada transaksi.<br>Catat beberapa dulu, lalu kembali ke sini.'));
  const ym = U.month, ver = store.version(), st = monthStats(s, ym, ver), net = st.in - st.out;
  let h = monthNav(ym) + `
    <div class="kpi"><div class="sunk"><span>Masuk</span><b class="in-c">${rp(st.in)}</b></div><div class="sunk"><span>Keluar</span><b class="out-c">${rp(st.out)}</b></div><div class="sunk"><span>Selisih</span><b class="${net < 0 ? 'out-c' : 'in-c'}">${rp(net)}</b></div></div>
    <div class="sum"><span>Ditabung ${rp(st.save)}</span><span>${st.n} transaksi</span></div>`;
  h += win('Enam bulan terakhir', monthsChart(s, ym, ver));
  if (!st.n) return h + win(mname(ym), empty('Belum ada transaksi di bulan ini.')) + win('Ringkasan ' + ym.slice(0, 4), yearTable(s, ym, ver));
  const daily = dailyChart(s, ym, ver);
  if (daily) h += win('Pengeluaran per hari', daily);
  if (st.out > 0) h += win('Pengeluaran per kategori', catRows(st.cats, st.out, ''));
  if (st.in > 0) h += win('Sumber pemasukan', catRows(st.incats, st.in, 'ok'));
  const ins = insights(s, ym, ver);
  if (ins.length || st.biggest) {
    const b = st.biggest;
    h += win('Catatan', (ins.length ? `<ul class="ins">${ins.map(x => `<li>${x}</li>`).join('')}</ul>` : '') +
      (b ? `<div class="kv" style="margin-top:6px"><span>Pengeluaran terbesar<br><small class="dim">${esc(b.note || b.cat || 'Tanpa catatan')} · ${esc(dshort(b.date))}</small></span><span class="num out-c">${rp(b.amount)}</span></div>` : ''));
  }
  h += win('Ringkasan ' + ym.slice(0, 4), yearTable(s, ym, ver));
  h += `<button type="button" class="btn wide" data-act="csv" data-v="${esc(ym)}" style="margin-bottom:12px">Ekspor bulan ini (CSV)</button>`;
  return h;
}

export const acts = {
  'month-set': el => { U.month = el.dataset.v; rerender(); }
};
