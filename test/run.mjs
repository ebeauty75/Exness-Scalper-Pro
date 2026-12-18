import { analyze } from '../src/engine.js';
import { buildMessage } from '../src/format.js';

// deterministic RNG
let s = 42; const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
function gen(kind) {
  const C = []; let p = 3600, t = Date.UTC(2026, 11, 14, 22, 0) ; // Dec 14 22:00 UTC
  for (let i = 0; i < 300; i++) {
    let drift = 0, vol = 1.2;
    if (kind === 'breakout') { if (i < 150) drift = 0.05; else if (i < 294) { drift = 0; vol = 0.7; } else if (i < 298) { drift = 0; vol = 0.7; } else drift = 2.2; }
    if (kind === 'range') { drift = (3640 - p) * 0.05; vol = 1.0; }
    const o = p, c = o + drift + (rnd() - 0.5) * vol * 2, h = Math.max(o, c) + rnd() * vol, l = Math.min(o, c) - rnd() * vol;
    const v = 100 + rnd() * 50 + (kind === 'breakout' && i >= 298 ? 120 : 0), bf = c >= o ? 0.45 + rnd() * 0.3 : 0.25 + rnd() * 0.3;
    C.push({ t: t + i * 300000, o, h, l, c, v, bv: v * bf, est: false }); p = c;
  }
  return C;
}
const c1From = (C) => C.slice(-60).flatMap((k) => Array.from({ length: 5 }, (_, j) => ({ t: k.t + j * 60000, o: k.o, h: k.h, l: k.l, c: k.c, v: k.v / 5, bv: k.bv / 5 })));
const cfg = { sym: 'XAUUSDc', emoji: '🥇', dec: 2, bin: 1, lots: '0.5', minConf: 50, slPct: 0.6, tpR: [1, 2, 3] };
const news = [{ title: 'Non-Farm Employment Change', ts: Date.UTC(2026, 11, 15, 13, 30) }];
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };

for (const kind of ['breakout', 'range', 'random']) {
  const C = gen(kind), now = C[C.length - 1].t + 300000 + 5000;
  const A = analyze({ c5: C, c1: c1From(C), dxy: { price: 104.2, chgPct: -0.12, trend: -1 }, news, cfg, now });
  const msg = buildMessage(A, cfg);
  console.log(`\n===== ${kind}: cond=${A.cond} conf=${A.best && A.best.conf} len=${msg.length} =====\n` + msg.replace(/<[^>]+>/g, ''));
  ok(msg.length < 4096, kind + ' message < 4096 chars');
  ok(!/<(?!\/?(b|i)>)/.test(msg), kind + ' no stray < (Telegram HTML safe)');
  if (kind === 'breakout') {
    ok(A.best && A.best.dir === 1 && A.cond === 'BREAKOUT-UP', 'breakout-up detected');
    ok(A.best.conf >= 50, 'confidence >= 50');
    const R = A.plan.entry - A.plan.sl; ok(Math.abs(R - A.px * 0.006) < 1e-6 && Math.abs(A.plan.tps[2] - (A.px + 3 * R)) < 1e-6, 'SL 0.6% and TP1/2/3 = 1R/2R/3R');
  }
  if (kind === 'range') ok(!A.best || A.best.conf < 50 || A.cond !== 'BREAKOUT-UP', 'range: no false breakout signal');
}
process.exit(fail ? 1 : 0);
