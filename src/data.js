/* Market data: candles (5m + 1m flow + the LIVE forming 5m bar), higher-timeframe candles, DXY, USD high-impact news.  All fetches are fail-soft. */
import { M5 as TF5 } from './tf/index.js';
const T = () => AbortSignal.timeout(8000);
const num = (x) => Number(x);
const jget = async (url, headers = {}) => {
  const r = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'exness-scalper-pro/1.0', ...headers }, signal: T() });
  if (!r.ok) throw new Error(`${new URL(url).host} HTTP ${r.status}`);
  return r.json();
};
const clv = (k) => (k.h > k.l ? ((k.c - k.l) - (k.h - k.c)) / (k.h - k.l) : 0);
const withEst = (k) => ({ ...k, bv: k.v * (1 + clv(k)) / 2, est: true });

/* ---- Binance (real taker-buy volume) ---- */
async function binance(symbol, interval, limit) {
  const rows = await jget(`https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`);
  return rows.map((r) => ({ t: r[0], o: num(r[1]), h: num(r[2]), l: num(r[3]), c: num(r[4]), v: num(r[5]), bv: num(r[9]), est: false }));
}
/* ---- OKX (volume only -> buy/sell estimated from candle close location) ---- */
async function okx(instId, bar, limit) {
  const j = await jget(`https://www.okx.com/api/v5/market/candles?instId=${instId}&bar=${bar}&limit=${limit}`);
  return j.data.reverse().map((r) => withEst({ t: num(r[0]), o: num(r[1]), h: num(r[2]), l: num(r[3]), c: num(r[4]), v: num(r[5]) }));
}
/* ---- Twelve Data (spot gold price candles, no volume) ---- */
async function twelve(symbol, key) {
  const j = await jget(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=${TF5.td}&outputsize=300&timezone=UTC&apikey=${key}`);
  if (!j.values) throw new Error('twelvedata: ' + (j.message || 'no values'));
  return j.values.reverse().map((r) => ({ t: Date.parse(r.datetime.replace(' ', 'T') + 'Z'), o: num(r.open), h: num(r.high), l: num(r.low), c: num(r.close), v: null, bv: null }));
}

const M5 = TF5.ms;
/** the FORMING 5m bar built from the closed 1m bars inside it (needs >= minN of them). Volume is scaled to a full bar. Lets the bot decide at minute 3 instead of waiting for minute 5. */
export function liveBar(c1, now, lastClosedT, minN = 2) {
  const b = Math.floor(now / M5) * M5;
  if (lastClosedT != null && b !== lastClosedT + M5) return null;           // gap in the data: no live bar
  const a = (c1 || []).filter((k) => k.t >= b && k.t < b + M5);
  if (a.length < minN) return null;
  const sc = 5 / a.length, sum = (f) => (a.every((k) => k[f] != null) ? a.reduce((x, k) => x + k[f], 0) * sc : null);
  return { t: b, o: a[0].o, h: Math.max(...a.map((k) => k.h)), l: Math.min(...a.map((k) => k.l)), c: a[a.length - 1].c, v: sum('v'), bv: sum('bv'), est: a.some((k) => k.est), live: true, n: a.length };
}
/** higher-timeframe closed candles for the bias vote (OKX public candles: no key, no daily cap) */
export async function biasCandles(sym, tf) {
  const inst = sym === 'XAUUSDc' ? 'XAUT-USDT' : 'BTC-USDT';
  const C = await okx(inst, tf.okx, 260);
  return C.filter((k) => k.t + tf.ms <= Date.now());
}
function agg5(c1) {
  const m = new Map();
  for (const k of c1) { const b = Math.floor(k.t / M5) * M5; const e = m.get(b) || { v: 0, bv: 0, n: 0 }; e.v += k.v; e.bv += k.bv; e.n++; m.set(b, e); }
  return m;
}

export async function getCandles(sym, env) {
  const now = Date.now();
  let c5 = null, c1 = null, src = [];
  if (sym === 'XAUUSDc') {
    try { c1 = await okx('XAUT-USDT', '1m', 300); src.push('OKX XAUT 1m (flow)'); } catch (e) { src.push('flow✗'); }
    if (env.TWELVEDATA_API_KEY) { try { c5 = await twelve('XAU/USD', env.TWELVEDATA_API_KEY); src.push('TwelveData XAU/USD 5m'); } catch (e) { src.push('TD✗'); } }
    if (!c5) { try { c5 = await okx('XAUT-USDT', TF5.okx, 300); src.push('OKX XAUT 5m'); } catch (e) { throw new Error('no XAU candles'); } }
    else if (c1 && c1.length) {
      // shift XAUT flow candles onto spot-gold price scale
      const last = c5[c5.length - 1], twin = c1.find((k) => k.t === last.t + 4 * 60000) || c1[c1.length - 1];
      const off = last.c - twin.c; if (Math.abs(off) < last.c * 0.02) c1 = c1.map((k) => ({ ...k, o: k.o + off, h: k.h + off, l: k.l + off, c: k.c + off }));
      const a = agg5(c1); c5 = c5.map((k) => { const e = a.get(k.t); return e && e.n >= 3 ? { ...k, v: e.v, bv: e.bv, est: true } : k; });
    }
  } else {
    try { c5 = await binance('BTCUSDT', TF5.binance, 300); c1 = await binance('BTCUSDT', '1m', 300); src.push('Binance BTCUSDT (real taker flow)'); }
    catch (e) {
      try { c5 = await okx('BTC-USDT', TF5.okx, 300); c1 = await okx('BTC-USDT', '1m', 300); src.push('OKX BTC-USDT (est. flow)'); }
      catch (e2) { throw new Error('no BTC candles'); }
    }
  }
  c5 = c5.filter((k) => k.t + M5 <= now);          // closed bars only
  c1 = (c1 || []).filter((k) => k.t + 60000 <= now);
  return { c5, c1, live: liveBar(c1, now, c5.length ? c5[c5.length - 1].t : null), src: src.join(' + ') };
}

export async function getDXY(env) {
  const kv = env.TV_KV; try { const hit = kv && await kv.get('dxy', 'json'); if (hit) return hit; } catch (e) {}
  try {
    const j = await jget('https://query1.finance.yahoo.com/v8/finance/chart/DX-Y.NYB?interval=5m&range=1d');
    const q = j.chart.result[0].indicators.quote[0].close.filter((x) => x != null);
    if (q.length < 25) throw new Error('short');
    const ema = (n) => { const k = 2 / (n + 1); let e = q[0]; for (const x of q) e = x * k + e * (1 - k); return e; };
    const p = q[q.length - 1], ref = q[Math.max(0, q.length - 13)], chg = (p / ref - 1) * 100, e9 = ema(9), e21 = ema(21);
    const trend = e9 > e21 && chg > 0.03 ? 1 : e9 < e21 && chg < -0.03 ? -1 : 0;
    const out = { price: p, chgPct: chg, trend };
    try { kv && await kv.put('dxy', JSON.stringify(out), { expirationTtl: 900 }); } catch (e) {}
    return out;
  } catch (e) { return null; }
}

/* USD high-impact events this week (Forex Factory public JSON feed), cached 1h in KV */
export async function getNews(env) {
  const kv = env.TV_KV; let list = null;
  try { list = kv && await kv.get('news:week', 'json'); } catch (e) {}
  if (!list) {
    try {
      const j = await jget('https://nfs.faireconomy.media/ff_calendar_thisweek.json');
      list = j.filter((x) => x.country === 'USD' && x.impact === 'High').map((x) => ({ title: x.title, ts: Date.parse(x.date), forecast: x.forecast || '', previous: x.previous || '' }));
      try { kv && await kv.put('news:week', JSON.stringify(list), { expirationTtl: 3600 }); } catch (e) {}
    } catch (e) { return null; }
  }
  return list;
}
