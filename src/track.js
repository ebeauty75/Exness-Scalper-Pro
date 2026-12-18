/* Paper outcome tracking -> Bayesian win-rate per setup (win = TP1 reached before SL). Stored in KV. */
export async function getStats(env, sym) { try { return (env.TV_KV && (await env.TV_KV.get(`stats:${sym}`, 'json'))) || {}; } catch (e) { return {}; } }
export async function addOpen(env, sym, e) {
  const kv = env.TV_KV; if (!kv) return;
  try { const l = (await kv.get(`open:${sym}`, 'json')) || []; l.push(e); await kv.put(`open:${sym}`, JSON.stringify(l.slice(-30)), { expirationTtl: 2 * 86400 }); } catch (x) {}
}
/* resolve open signals against candles that formed after the signal. Both barriers in one candle => counted as loss (conservative). */
export function resolveList(list, c5, now = Date.now()) {
  const keep = [], done = [];
  for (const s of list) {
    let res = null;
    for (const k of c5) {
      if (k.t < s.t) continue;
      const hitSL = s.dir > 0 ? k.l <= s.sl : k.h >= s.sl, hitTP = s.dir > 0 ? k.h >= s.tp1 : k.l <= s.tp1;
      if (hitSL) { res = 0; break; } if (hitTP) { res = 1; break; }
    }
    if (res !== null) done.push({ ...s, win: res }); else if (now - s.t < 12 * 3600000) keep.push(s);
  }
  return { keep, done };
}
export function applyStats(stats, done) {
  for (const d of done) { const st = (stats[d.key] = stats[d.key] || { w: 0, l: 0, brier: 0, n: 0 }); if (d.win) st.w++; else st.l++; st.n++; st.brier += ((d.p1 ?? 0.5) - d.win) ** 2; }
  return stats;
}
export async function resolveOpen(env, sym, c5) {
  const kv = env.TV_KV; if (!kv) return null;
  try {
    const list = (await kv.get(`open:${sym}`, 'json')) || []; if (!list.length) return null;
    const { keep, done } = resolveList(list, c5);
    if (done.length) { const st = applyStats((await kv.get(`stats:${sym}`, 'json')) || {}, done); await kv.put(`stats:${sym}`, JSON.stringify(st)); }
    if (done.length || keep.length !== list.length) await kv.put(`open:${sym}`, JSON.stringify(keep), { expirationTtl: 2 * 86400 });
    return done;
  } catch (e) { return null; }
}
