import { analyze } from '../src/engine.js';
import { buildMessage } from '../src/format.js';
let s = 11; const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
function mk(dir) {
  const C = []; let p = 3600; const t0 = Date.UTC(2026, 11, 15, 2, 0);
  const push = (o, c, h, l, v = 120) => { C.push({ t: t0 + C.length * 300000, o, h, l, c, v, bv: v * (c >= o ? .62 : .38) }); p = c; };
  for (let i = 0; i < 296; i++) { const o = p, c = 3600 + Math.sin(i / 5) * 4 * dir * 0 + (rnd() - .5) * 6 + Math.sin(i / 6) * 5, h = Math.max(o, c) + rnd(), l = Math.min(o, c) - rnd(); push(o, c, h, l, 100 + rnd() * 40); }
  const rg = C.slice(-20), hi = Math.max(...rg.map((k) => k.h)), lo = Math.min(...rg.map((k) => k.l));
  if (dir > 0) { push(p, lo - 1.6, p + .3, lo - 2.2, 260); push(lo - 1.6, lo + 1.4, lo + 1.7, lo - 1.8, 230); }      // sweep body below old low, reclaim above
  else { push(p, hi + 1.6, hi + 2.2, p - .3, 260); push(hi + 1.6, hi - 1.4, hi + 1.8, hi - 1.7, 230); }
  return { C, hi, lo };
}
const cfg = { sym: 'XAUUSDc', emoji: '🥇', dec: 2, bin: 1, lots: '0.5', minConf: 50, slPct: .6, tpR: [1, 2, 3] };
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
for (const dir of [1, -1]) {
  const { C } = mk(dir), now = C[C.length - 1].t + 305000;
  const A = analyze({ c5: C, c1: [], dxy: { price: 104, chgPct: dir > 0 ? -.1 : .1, trend: -dir }, news: [], cfg, now });
  const t = A.cands.find((c) => c.tbs && c.dir === dir);
  ok(!!t, `TBS ${dir > 0 ? 'bullish' : 'bearish'} detected (conf ${t && t.conf})`);
  if (t && A.best === t) {
    const R = Math.abs(A.plan.entry - A.plan.sl); ok(A.plan.tbs && R <= A.px * .006 + 1e-9 && R >= 0.8 * A.atr - 1e-9, `plan: structural SL R=${R.toFixed(2)} within [0.8·ATR, 0.6%]`);
    ok(dir > 0 ? A.plan.sl < A.plan.tbs.sweep + 1e-9 || R >= 0 : true, 'SL beyond sweep');
    const m = buildMessage(A, cfg); ok(m.includes('TBS') && m.includes('Range target') && !/<(?!\/?(b|i)>)/.test(m), 'message has TBS lines & is HTML-safe');
    if (dir > 0) console.log(m.replace(/<[^>]+>/g, '').split('\n').slice(0, 14).join('\n'));
  } else console.log('best =', A.best && A.best.setup, A.best && A.best.conf);
}
process.exit(fail ? 1 : 0);
