// v2: timeframe ladder, higher-timeframe votes, live 5m bar, faster pivots
import { LADDER, higherThan, triggerOf, byId } from '../src/tf/index.js';
import { tfDirection, makeMtf, getMtf } from '../src/mtf.js';
import { liveBar } from '../src/data.js';
import { analyze, pivots } from '../src/engine.js';
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };

ok(LADDER.map((t) => t.id).join(',') === 'M3,M5,M15,H1,H4', 'ladder files: M3, M5, M15, H1, H4');
ok(higherThan('M5').map((t) => t.id).join(',') === 'M15,H1,H4' && higherThan('H4').length === 0, 'M5 setup is voted by M15, H1, H4');
ok(triggerOf('M5').id === 'M3' && triggerOf('H1').id === 'M15' && byId('M3').ms === 180000, 'trigger of M5 = M3, of H1 = M15');

const walk = (n, drift, seed = 7) => { let s = seed, p = 3600; const r = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; return Array.from({ length: n }, (_, i) => { const o = p, c = o + drift + (r() - 0.5) * 1.5; p = c; return { t: i * 900000, o, h: Math.max(o, c) + r(), l: Math.min(o, c) - r(), c, v: 100 }; }); };
ok(tfDirection(walk(260, 0.8)) === 1 && tfDirection(walk(260, -0.8)) === -1 && tfDirection(walk(20, 1)) === 0, 'tfDirection: up / down / too little data');

const m = makeMtf({ M15: 1, H1: 1, H4: -1 }, { weight: 7, block: true });
ok(m.adj(1).adj === 7 && m.adj(-1).adj === -7 && !m.block(1) && !m.block(-1), 'votes: 2 aligned + 1 opposing = +7 for a BUY, -7 for a SELL, no block');
ok(makeMtf({ M15: -1, H1: -1, H4: -1 }).block(1) && !makeMtf({ M15: -1, H1: -1, H4: -1 }).block(-1), 'every higher TF opposes -> BUY blocked, SELL not');

// getMtf: uses injected candles and the KV cache
const store = new Map(), kv = { get: async (k) => (store.has(k) ? JSON.parse(store.get(k)) : null), put: async (k, v) => store.set(k, v) };
let calls = 0; const fetchC = async (sym, tf) => { calls++; return walk(260, tf.id === 'H4' ? -0.8 : 0.8); };
const g1 = await getMtf('XAUUSDc', { TV_KV: kv }, fetchC, 'M5'), g2 = await getMtf('XAUUSDc', { TV_KV: kv }, fetchC, 'M5');
ok(g1.votes.M15 === 1 && g1.votes.H1 === 1 && g1.votes.H4 === -1 && calls === 3 && g2.votes.H4 === -1, 'getMtf: 3 timeframes fetched once, second call served from KV cache');

// live 5m bar from 1m
const t0 = 1_800_000_000_000 - (1_800_000_000_000 % 300000), c1 = [0, 1, 2].map((j) => ({ t: t0 + j * 60000, o: 100 + j, h: 102 + j, l: 99 + j, c: 101 + j, v: 10, bv: 6, est: false }));
const lb = liveBar(c1, t0 + 3 * 60000 + 5000, t0 - 300000);
ok(lb && lb.o === 100 && lb.c === 103 && lb.h === 104 && lb.l === 99 && Math.abs(lb.v - 50) < 1e-9 && lb.live, 'liveBar: OHLC from 1m, volume scaled to a full 5m bar');
ok(liveBar(c1.slice(0, 1), t0 + 70000, t0 - 300000) === null && liveBar(c1, t0 + 200000, t0 - 900000) === null, 'liveBar: needs 2 closed 1m bars and no data gap');

// pivots confirm earlier with k=2
const C = Array.from({ length: 9 }, (_, i) => ({ t: i, o: 10, h: [10, 11, 12, 15, 12, 11, 10, 10, 10][i], l: 9, c: 10 }));
ok(pivots(C, 2).H.some((x) => x.i === 3) && pivots(C.slice(0, 6), 3).H.length === 0 && pivots(C.slice(0, 6), 2).H.length === 1, 'swing high confirmed after 2 bars (k=2) instead of 3');
console.log(fail ? '\nFAILED ' + fail : '\nALL PASSED'); process.exit(fail ? 1 : 0);
