import { resolveList, applyStats } from '../src/track.js';
import { detectPrepare, planProb, computeProb, setupKey } from '../src/prob.js';
import { buildPrepare, buildProb, buildStats } from '../src/format.js';
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const t0 = 1_000_000_000_000, k = (i, o, h, l, c) => ({ t: t0 + i * 300000, o, h, l, c });
const sig = (extra) => ({ t: t0 + 300000, dir: 1, entry: 100, sl: 99, tp1: 101, key: 'TBS', p1: 0.6, ...extra });
let r = resolveList([sig()], [k(0, 100, 100.2, 99.9, 100), k(1, 100, 100.5, 99.6, 100.3), k(2, 100.3, 101.2, 100.1, 101)], t0 + 3600000);
ok(r.done.length === 1 && r.done[0].win === 1, 'TP1 first -> win (candle before signal ignored)');
r = resolveList([sig()], [k(1, 100, 101.5, 98.5, 100)], t0 + 3600000); ok(r.done[0].win === 0, 'both barriers in one candle -> loss (conservative)');
r = resolveList([sig({ dir: -1, sl: 101, tp1: 99 })], [k(1, 100, 100.4, 98.9, 99.2)], t0 + 3600000); ok(r.done[0].win === 1, 'SELL signal win');
r = resolveList([sig()], [k(1, 100, 100.3, 99.8, 100)], t0 + 3600000); ok(r.done.length === 0 && r.keep.length === 1, 'unresolved signal kept');
r = resolveList([sig()], [k(1, 100, 100.3, 99.8, 100)], t0 + 13 * 3600000); ok(r.done.length === 0 && r.keep.length === 0, 'unresolved signal expires after 12h');
const st = applyStats({}, [{ key: 'TBS', win: 1, p1: 0.6 }, { key: 'TBS', win: 0, p1: 0.6 }, { key: 'BREAKOUT', win: 1, p1: 0.5 }]);
ok(st.TBS.w === 1 && st.TBS.l === 1 && Math.abs(st.TBS.brier / st.TBS.n - ((0.4 ** 2 + 0.6 ** 2) / 2)) < 1e-9, 'stats counts + Brier score');
ok(['TBS', 'BREAKOUT', 'PULLBACK', 'SWEEP', 'CHOCH'].join() === [{ tbs: true }, { kind: 'BREAKOUT-UP' }, { kind: 'PULLBACK' }, { kind: 'REVERSAL', setup: 'Liquidity sweep reversal' }, { kind: 'REVERSAL', setup: 'CHoCH reversal' }].map(setupKey).join(), 'setupKey mapping');
// prepare detector
const C = []; let p = 100; for (let i = 0; i < 300; i++) { const o = p, c = o * Math.exp(0.0005 * Math.sin(i)); C.push({ o, h: Math.max(o, c) * 1.0002, l: Math.min(o, c) * 0.9998, c }); p = c; }
const prob = { ...computeProb(C, {}), pUp: 0.66, pDown: 0.34, squeeze: true };
const A = { px: 100, atr: 0.2, box: { hi: 100.4, lo: 99.7, compact: true }, flags: { choppy: false, rangeBound: true }, prob, t: t0, sym: 'XAUUSDc' }, cfg = { slPct: 0.6, tpR: [1, 2, 3], dec: 2, emoji: '🥇', sym: 'XAUUSDc' };
const pr = detectPrepare(A, cfg, 58); ok(pr && pr.dir === 1 && pr.trigger > 100.4 && pr.sl < pr.trigger && pr.tps[2] > pr.tps[0] && pr.pp.tps.length === 3, 'PREPARE detected: BUY trigger above box high with prepared SL/TPs');
ok(detectPrepare({ ...A, prob: { ...prob, pUp: 0.52, pDown: 0.48 } }, cfg, 58) === null, 'no PREPARE without probability edge'); ok(detectPrepare({ ...A, px: 101 }, cfg, 58) === null, 'no PREPARE when price already outside the box'); ok(detectPrepare({ ...A, flags: { choppy: true } }, cfg, 58) === null, 'no PREPARE in choppy market');
const msg = buildPrepare(A, cfg, pr); ok(msg.includes('PREPARE') && !/<(?!\/?(b|i)>)/.test(msg), 'PREPARE message HTML-safe');
const sm = buildStats('XAUUSDc', st); ok(sm.includes('TBS') && sm.includes('Brier'), 'stats view');
process.exit(fail ? 1 : 0);
