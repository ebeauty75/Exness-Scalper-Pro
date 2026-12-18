/* Multi-timeframe direction votes.  Every timeframe ABOVE the setup timeframe votes +1 / -1 / 0; aligned votes add confidence, opposing votes remove it.
   Same rule as the MT5 EA (TfDirection): EMA21/50(/200) stack + price vs EMA50 + EMA50 slope.   TUNE: MTF_WEIGHT (points per vote), MTF_BLOCK. */
import { higherThan, byId } from './tf/index.js';
import { ema } from './engine.js';

/** direction of one timeframe from CLOSED candles C (oldest first) */
export function tfDirection(C) {
  if (!C || C.length < 60) return 0;
  const cl = C.map((k) => k.c), i = cl.length - 1, e21 = ema(cl, 21), e50 = ema(cl, 50), e200 = ema(cl, 200);
  let ts = 0;
  if (i >= 205) ts += e21[i] > e50[i] && e50[i] > e200[i] ? 2 : e21[i] < e50[i] && e50[i] < e200[i] ? -2 : e21[i] > e50[i] ? 1 : -1;
  else ts += e21[i] > e50[i] ? 2 : -2;
  ts += cl[i] > e50[i] ? 1 : -1;
  ts += e50[i] > e50[i - 5] ? 1 : -1;
  return ts >= 2 ? 1 : ts <= -2 ? -1 : 0;
}

/** build the vote object the engine uses.  votes = { M15: 1, H1: -1, H4: 0 } */
export function makeMtf(votes, { weight = 7, block = true } = {}) {
  const ids = Object.keys(votes);
  const adj = (d) => {
    let a = 0, opp = 0;
    for (const id of ids) { const v = votes[id]; if (v === d) a += weight; else if (v === -d) { a -= weight; opp++; } }
    const al = ids.filter((id) => votes[id] === d).length;
    return { adj: a, opp, tot: ids.length, txt: ids.length ? `${al}/${ids.length} higher TF aligned (${ids.map((id) => id + (votes[id] > 0 ? '\u25B2' : votes[id] < 0 ? '\u25BC' : '\u2022')).join(' ')})` : 'no higher TF' };
  };
  const blocks = (d) => block && ids.length > 0 && (block === 'majority' ? adj(d).opp * 2 > ids.length : adj(d).opp === ids.length);
  return { votes, adj, block: blocks, weight };
}

/** fetch the higher-timeframe votes (OKX candles, KV-cached per timeframe).  `fetchCandles(sym, tf)` is injected by index.js (testable). */
export async function getMtf(sym, env, fetchCandles, setupId = 'M5') {
  const votes = {}, kv = env.TV_KV;
  await Promise.all(higherThan(setupId).map(async (tf) => {
    const key = `mtf:${sym}:${tf.id}`;
    try { const hit = kv && tf.cacheSec ? await kv.get(key, 'json') : null; if (hit && typeof hit.d === 'number') { votes[tf.id] = hit.d; return; } } catch (e) {}
    try {
      const C = await fetchCandles(sym, tf), d = tfDirection(C); votes[tf.id] = d;
      if (kv && tf.cacheSec) { try { await kv.put(key, JSON.stringify({ d }), { expirationTtl: Math.max(60, tf.cacheSec) }); } catch (e) {} }
    } catch (e) { /* a missing timeframe simply does not vote */ }
  }));
  return makeMtf(votes, { weight: Number(env.MTF_WEIGHT ?? 7), block: env.MTF_BLOCK === 'majority' ? 'majority' : String(env.MTF_BLOCK ?? '1') !== '0' });
}
