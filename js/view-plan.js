// Rencana: anggaran, target tabungan, tagihan berulang.
import { esc, today, rp, dshort, dueText, daysBetween } from './util.js';
import * as store from './store.js';
import { balances, budgetStatus, dueList, goalPlan } from './calc.js';
import { U, win, tbtn, seg, prog, empty, tag, monthNav, opts, rerender, leavePage } from './ui.js';
import { openTx } from './sheets-core.js';

const FREQ_TXT = { monthly: 'Tiap bulan', weekly: 'Tiap minggu', yearly: 'Tiap tahun' };
const PER_MONTH = { monthly: 1, weekly: 52 / 12, yearly: 1 / 12 };
const pc = p => p >= 1 ? 'over' : p >= 0.8 ? 'warn' : 'ok';

// Satu baris pengingat tagihan dengan tombol Bayar. Dipakai di Beranda dan di tab Tagihan.
export function remRow(r, td = today()) {
  const days = daysBetween(td, r.next), inc = r.type === 'in';
  const flag = days < 0 ? tag('Terlambat', 'bad') : days === 0 ? tag('Hari ini', 'warn') : '';
  return `<div class="rem"><span class="m"><b>${esc(r.name)}${flag}</b><small>${rp(r.amount)} · ${inc ? 'masuk ' : ''}${esc(dueText(r.next, td))}</small></span><button type="button" class="btn sm" data-act="r-pay" data-id="${esc(r.id)}">${inc ? 'Terima' : 'Bayar'}</button></div>`;
}

// ---------- anggaran ----------
function budgetHTML(s) {
  const ym = U.month, bs = budgetStatus(s, ym, store.version()), nav = monthNav(ym);
  if (!bs.rows.length) {
    return nav + win('Anggaran bulanan', empty('Belum ada anggaran.<br>Tentukan batas per kategori supaya kamu tahu kapan harus mengerem.') +
      '<div class="actions"><button type="button" class="btn def" data-act="b-set">Atur anggaran</button></div>');
  }
  const over = bs.totalLeft < 0, p = bs.totalLimit ? bs.totalSpent / bs.totalLimit : 0;
  const top = win('Ringkasan', `
    <div class="kv"><span>Terpakai</span><b class="num ${over ? 'out-c' : ''}">${rp(bs.totalSpent)}</b></div>
    <div class="kv"><span>Batas total</span><span class="num">${rp(bs.totalLimit)}</span></div>
    ${prog(Math.min(100, p * 100), pc(p))}
    <p style="font-size:13px">${over ? 'Lewat <b>' + rp(-bs.totalLeft) + '</b> dari batas.' : 'Sisa <b>' + rp(bs.totalLeft) + '</b>.'}${bs.cur && bs.dleft > 0 && !over ? ' Boleh dipakai sekitar <b>' + rp(Math.round(bs.perDay)) + '</b> per hari selama ' + bs.dleft + ' hari lagi.' : ''}</p>`,
    { tools: tbtn('Atur', 'b-set') });
  const rows = win('Per kategori', bs.rows.map(r => `<div class="bud">
      <div class="t2"><b>${esc(r.cat)}</b><span class="num ${r.pct >= 1 ? 'out-c' : ''}">${Math.round(r.pct * 100)}%</span></div>
      ${prog(Math.min(100, r.pct * 100), pc(r.pct))}
      <small>${rp(r.spent)} dari ${rp(r.limit)} · ${r.left >= 0 ? 'sisa ' + rp(r.left) : 'lewat ' + rp(-r.left)}${bs.cur && r.left > 0 && r.perDay > 0 ? ' · ' + rp(Math.round(r.perDay)) + ' per hari' : ''}</small>
    </div>`).join('') + (bs.unbudgeted > 0 ? `<p class="hint">Pengeluaran di luar kategori yang dianggarkan: ${rp(bs.unbudgeted)}</p>` : ''));
  return nav + top + rows;
}

// ---------- target tabungan ----------
function goalCard(g, saved, td) {
  const p = goalPlan(g, saved, td);
  let info = '';
  if (p.done) info = '<div class="sug">Target tercapai. Selamat!</div>';
  else if (p.overdue) info = `<div class="sug">Tenggat sudah lewat ${p.daysLate} hari. Ubah tenggatnya atau lanjutkan menabung.</div>`;
  else if (p.perMonth) info = `<div class="sug">Setor sekitar <b>${rp(p.perMonth)}</b> per bulan supaya sampai tepat waktu (${p.months} bulan lagi).</div>`;
  const dl = g.deadline ? 'Tenggat ' + dshort(g.deadline) + ' ' + g.deadline.slice(0, 4) : 'Tanpa tenggat';
  return win(g.name, `
    <div class="t2"><b class="num">${rp(saved)}</b><span class="num dim">dari ${rp(g.target)}</span></div>
    ${prog(p.pct, p.done ? 'ok' : '')}
    <p><b>${Math.round(p.pct)}%</b> tercapai${p.done ? '' : ' · sisa ' + rp(p.left)}</p>
    <p>${esc(dl)}</p>
    ${info}
    <div class="acts"><button type="button" class="btn" data-act="g-dep" data-id="${esc(g.id)}">Setor</button><button type="button" class="btn" data-act="g-wd" data-id="${esc(g.id)}"${saved > 0 ? '' : ' disabled'}>Tarik</button></div>`,
  { cls: 'goal', tools: tbtn('Ubah', 'g-edit', `data-id="${esc(g.id)}"`) });
}
function rulesWin(s) {
  const r = s.rules, gl = s.goals.map(g => [g.id, g.name]);
  return win('Nabung otomatis', `
    <p class="hint" style="margin-bottom:10px">Aturan ini jalan sendiri saat kamu mencatat transaksi. Setoran otomatis ikut terhapus kalau transaksi asalnya dihapus.</p>
    <div class="field rule"><span class="lab">Sisihkan dari setiap pemasukan</span><div class="grid2">
      <select id="ruPct" data-chg="ru-pct" aria-label="Persen dari pemasukan">${opts([[0, 'Mati'], ...[5, 10, 15, 20, 25, 30].map(x => [x, x + '%'])], +r.incomePct || 0)}</select>
      <select id="ruIg" data-chg="ru-ig" aria-label="Target tujuan pemasukan">${opts(gl, r.incomeGoal)}</select></div></div>
    <div class="field rule"><span class="lab">Bulatkan pengeluaran ke atas, selisihnya ditabung</span><div class="grid2">
      <select id="ruRound" data-chg="ru-round" aria-label="Pembulatan">${opts([[0, 'Mati'], [1000, 'Ke Rp 1.000'], [5000, 'Ke Rp 5.000'], [10000, 'Ke Rp 10.000']], +r.roundTo || 0)}</select>
      <select id="ruRg" data-chg="ru-rg" aria-label="Target tujuan pembulatan">${opts(gl, r.roundGoal)}</select></div></div>
    <p class="hint">Contoh: belanja Rp 18.300 dengan pembulatan ke Rp 1.000 menabung Rp 700.</p>`);
}
function goalsHTML(s) {
  const { gs } = balances(s), td = today();
  if (!s.goals.length) {
    return win('Target tabungan', empty('Belum ada target.<br>Mulai dari yang kecil, misalnya dana darurat satu bulan.') +
      `<div class="chips" style="justify-content:center;margin-bottom:12px">${['Dana darurat', 'Liburan', 'Gadget', 'Kendaraan', 'Pendidikan'].map(n => `<button type="button" class="btn sm" data-act="g-new" data-v="${n}">${n}</button>`).join('')}</div>` +
      '<div class="actions"><button type="button" class="btn def" data-act="g-new">Target baru</button></div>');
  }
  return s.goals.map(g => goalCard(g, gs[g.id] || 0, td)).join('') +
    '<button type="button" class="btn wide" data-act="g-new" style="margin-bottom:12px">+ Target baru</button>' + rulesWin(s);
}

// ---------- tagihan berulang ----------
function billsHTML(s) {
  const td = today(), list = s.recurring;
  if (!list.length) {
    return win('Tagihan berulang', empty('Belum ada tagihan atau pemasukan berulang.<br>Catat sekali, lalu aplikasi mengingatkan atau mencatatnya otomatis.') +
      `<div class="chips" style="justify-content:center;margin-bottom:12px">${['Wifi', 'Listrik', 'Kos', 'Cicilan', 'Netflix', 'Spotify', 'Gaji'].map(n => `<button type="button" class="btn sm" data-act="r-new" data-v="${n}">${n}</button>`).join('')}</div>` +
      '<div class="actions"><button type="button" class="btn def" data-act="r-new">Tambah jadwal</button></div>');
  }
  let h = '';
  const soon = dueList(s, td, 7);
  if (soon.length) h += win('Segera jatuh tempo', soon.map(x => remRow(x.r, td)).join(''));
  const m = { out: 0, in: 0 };
  list.filter(r => r.active !== false).forEach(r => { m[r.type === 'in' ? 'in' : 'out'] += (+r.amount || 0) * (PER_MONTH[r.freq] || 1); });
  h += win('Semua jadwal', `<div class="lv sunk">${list.map(r => {
    const inc = r.type === 'in';
    return `<button type="button" class="row" data-act="r-edit" data-id="${esc(r.id)}"><span class="gl ${inc ? 'in' : 'out'}">${inc ? '+' : '−'}</span><span class="m"><b>${esc(r.name)}</b><small class="wrap">${esc(FREQ_TXT[r.freq] || '')} · ${r.active === false ? 'nonaktif' : 'berikutnya ' + esc(dshort(r.next))}${r.auto ? ' · otomatis' : ''}</small></span><span class="num ${inc ? 'in-c' : 'out-c'}">${rp(r.amount)}</span></button>`;
  }).join('')}<button type="button" class="row add" data-act="r-new">+ Tambah jadwal</button></div>
    <div class="kv" style="margin-top:8px"><span>Tagihan per bulan (perkiraan)</span><span class="num out-c">${rp(Math.round(m.out))}</span></div>
    <div class="kv"><span>Pemasukan berulang per bulan</span><span class="num in-c">${rp(Math.round(m.in))}</span></div>`);
  return h;
}

export function renderPlan(s) {
  const tabs = seg([['budget', 'Anggaran'], ['goals', 'Tabungan'], ['bills', 'Tagihan']], U.plan, 'plan-tab');
  return tabs + (U.plan === 'goals' ? goalsHTML(s) : U.plan === 'bills' ? billsHTML(s) : budgetHTML(s));
}

export const acts = {
  'plan-tab': el => { U.plan = el.dataset.v; rerender(); },
  'plan-go': el => { U.plan = el.dataset.v; U.tab = 'plan'; window.scrollTo(0, 0); if (U.page) leavePage(); else rerender(); },
  'g-dep': el => openTx({ type: 'save', goal: el.dataset.id, dir: 1 }),
  'g-wd': el => openTx({ type: 'save', goal: el.dataset.id, dir: -1 })
};
const firstGoal = () => (store.state().goals[0] || {}).id || '';
export const chg = {
  'ru-pct': el => { const v = +el.value, p = { incomePct: v }; if (v > 0 && !store.state().rules.incomeGoal) p.incomeGoal = firstGoal(); store.setRules(p); },
  'ru-ig': el => store.setRules({ incomeGoal: el.value }),
  'ru-round': el => { const v = +el.value, p = { roundTo: v }; if (v > 0 && !store.state().rules.roundGoal) p.roundGoal = firstGoal(); store.setRules(p); },
  'ru-rg': el => store.setRules({ roundGoal: el.value })
};
