/* Probability tools: volatility, shrunk drift, variance-ratio/Hurst regime, Markov, direction probability,
 * barrier (TP-before-SL) probability, EV/Kelly, Bayesian win-rate blend.  Pure functions.
 * NOTE: weights below are heuristics (not fitted). Calibrate with the live Bayesian stats (/stats). */
const sum = (a) => a.reduce((x, y) => x + y, 0), mean = (a) => (a.length ? sum(a) / a.length : 0);
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export function erf(x) {                                   // Abramowitz–Stegun 7.1.26
  const s = x < 0 ? -1 : 1; x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
export const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
export function invPhi(p) { p = clamp(p, 1e-9, 1 - 1e-9); let lo = -8, hi = 8; for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (Phi(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; }
export const logit = (p) => Math.log(p / (1 - p));
export const invLogit = (x) => 1 / (1 + Math.exp(-x));
export const logReturns = (closes) => closes.slice(1).map((c, i) => Math.log(c / closes[i]));

export function ewmaSigma(r, lambda = 0.94) {              // RiskMetrics zero-mean EWMA volatility (per bar, log units)
  const k = Math.min(10, r.length); let v = mean(r.slice(0, k).map((x) => x * x));
  for (let i = 0; i < r.length; i++) v = lambda * v + (1 - lambda) * r[i] * r[i];
  return Math.sqrt(v);
}
export function retDrift(r, L = 24, sigma = 0) {           // mean of last L log-returns + z-stat (SE = sigma/sqrt(L)); avoids spurious level-regression t-stats
  const x = r.slice(-L), n = x.length, m = mean(x), sg = sigma > 0 ? sigma : Math.sqrt(mean(x.map((v) => v * v)));
  return { slope: m, z: sg > 0 ? m * Math.sqrt(n) / sg : 0 };
}
export const shrunkDrift = (slope, z, c = 9) => slope * (z * z) / (z * z + c);   // James–Stein-style shrink toward 0
export function varianceRatio(r, q) {                      // VR>1 trending, <1 mean-reverting
  const n = r.length, m = mean(r); let v1 = 0; for (const x of r) v1 += (x - m) ** 2; v1 /= Math.max(n - 1, 1);
  let vq = 0, cnt = 0; for (let j = 0; j + q <= n; j++) { let s = 0; for (let k = j; k < j + q; k++) s += r[k]; vq += (s - q * m) ** 2; cnt++; }
  vq /= Math.max(cnt, 1); return v1 > 0 ? vq / (q * v1) : 1;
}
export const vrZ = (vr, q, n) => (vr - 1) / Math.sqrt(2 * (2 * q - 1) * (q - 1) / (3 * q * n));   // asymptotic z-stat of the variance ratio (H0: random walk)
export const hurstFromVR = (vr, q) => clamp(0.5 + Math.log(Math.max(vr, 1e-6)) / (2 * Math.log(q)), 0, 1);
export function markovUp(states) {                         // first-order chain over candle states (1 up, -1 down, 0 doji), strongly smoothed (8 pseudo-counts/cell)
  const idx = (s) => (s > 0 ? 0 : s < 0 ? 1 : 2), c = [[8, 8, 8], [8, 8, 8], [8, 8, 8]];
  for (let i = 1; i < states.length; i++) c[idx(states[i - 1])][idx(states[i])]++;
  const row = c[idx(states[states.length - 1])]; return { pUp: row[0] / sum(row), pDown: row[1] / sum(row), n: states.length - 1 };
}
/* P(hit +b before -a) for drifted Brownian motion (mu per bar, sigma per bar, price units). mu>0 favours the +b barrier */
export function barrierHitFirst(mu, sigma, b, a) {
  if (!(a > 0) || !(b > 0)) return 0.5;
  if (!(sigma > 0)) return mu > 0 ? 1 : mu < 0 ? 0 : a / (a + b);
  const s = 2 * mu / (sigma * sigma), m = Math.max(a, b);
  if (Math.abs(s) * m < 1e-6) return a / (a + b);
  const ea = Math.exp(clamp(s * a, -600, 600)), eb = Math.exp(clamp(-s * b, -600, 600)), den = eb - ea;
  if (Math.abs(den) < 1e-300) return a / (a + b);
  return clamp((1 - ea) / den, 0, 1);
}
export const bayesWin = (st, a0 = 2, b0 = 2) => { const w = (st && st.w) || 0, l = (st && st.l) || 0; return { p: (w + a0) / (w + l + a0 + b0), n: w + l }; };
export function blendProb(pModel, st, n0 = 20) {           // log-odds blend model <-> realised win-rate (weight grows with sample size)
  const b = bayesWin(st), wb = b.n / (b.n + n0), p = invLogit((1 - wb) * logit(clamp(pModel, 0.001, 0.999)) + wb * logit(b.p));
  return { p, n: b.n, pBayes: b.p, wBayes: wb };
}

/* ---- direction probability for the next H bars ---- */
export function computeProb(C, ex = {}, H = 6) {
  const cl = C.map((k) => k.c), r = logReturns(cl.slice(-121)), r96 = r.slice(-96), px = cl[cl.length - 1];
  const sigma = ewmaSigma(r96), sigShort = ewmaSigma(r.slice(-24), 0.9), sigRatio = sigma > 0 ? sigShort / sigma : 1;
  const { slope, z } = retDrift(r96, 24, sigma), mu = shrunkDrift(slope, z);
  const vr4 = varianceRatio(r96, 4), vr8 = varianceRatio(r96, 8), vr = (vr4 + vr8) / 2, hurst = hurstFromVR(vr4, 4);
  const vz = vrZ(vr4, 4, r96.length), regime = vz > 1.64 ? 'TRENDING' : vz < -1.64 ? 'MEAN-REVERTING' : 'RANDOM';   // only significant departures count
  const states = C.slice(-201).map((k) => (Math.abs(k.c - k.o) <= 0.15 * (k.h - k.l) ? 0 : Math.sign(k.c - k.o))), mk = markovUp(states);
  let lo = logit(clamp(Phi(sigma > 0 ? mu * Math.sqrt(H) / sigma : 0), 0.001, 0.999)) * (regime === 'TRENDING' ? 1.25 : regime === 'MEAN-REVERTING' ? 0.6 : 1);
  if (regime === 'MEAN-REVERTING' && ex.ema21 && sigma > 0) lo += -0.15 * clamp((px - ex.ema21) / (px * sigma * Math.sqrt(8)), -2, 2);
  const ev = { zone: (ex.zoneCode || 0) * 0.15, markov: logit(mk.pUp) * 0.5 };
  if (ex.flowOK) { ev.cvd = (ex.cvdSlope || 0) * 0.2; ev.delta = Math.sign(ex.lastDelta || 0) * 0.1; ev.buyers = (((ex.buyPct ?? 50) - 50) / 50) * 0.3; }
  if (ex.dxyTrend) ev.dxy = -ex.dxyTrend * 0.15;
  if (ex.okxBuy != null) ev.okx = ((ex.okxBuy - 50) / 50) * 0.2;
  const pUp = clamp(invLogit(lo + sum(Object.values(ev))), 0.02, 0.98);
  return { H, px, sigma, sigRatio, squeeze: sigRatio <= 0.8, slope, z, mu, vr4, vr8, vr, hurst, vrZ: vz, regime, markov: mk, pUp, pDown: 1 - pUp, evidence: ev };
}
/* barrier probabilities + EV + Kelly for a plan (price units).  d=+1/-1, R=SL distance, spread in price units */
export function planProb(prob, d, R, tpR = [1, 2, 3], spread = 0, stats = null) {
  const pd = d > 0 ? prob.pUp : prob.pDown, sigP = prob.sigma * prob.px;
  const muFav = sigP * invPhi(clamp(pd, 0.001, 0.999)) / Math.sqrt(prob.H);
  const tps = tpR.map((k) => {
    const pm = barrierHitFirst(muFav, sigP, k * R, R), bl = k === 1 && stats ? blendProb(pm, stats) : null, p = bl ? bl.p : pm;
    const ev = p * k - (1 - p) - spread / R, f = k > 0 ? Math.max(0, (p * (k + 1) - 1) / k) : 0;
    return { k, p, pModel: pm, ev, kelly: f, bayes: bl };
  });
  return { dirProb: pd, tps, muFav };
}

export const setupKey = (b) => (!b ? null : b.tbs ? 'TBS' : /^BREAK/.test(b.kind) ? 'BREAKOUT' : b.kind === 'PULLBACK' ? 'PULLBACK' : /sweep/i.test(b.setup) ? 'SWEEP' : 'CHOCH');

/* pre-trend preparation: compression inside a box + a probability edge -> prepared (not yet triggered) entry */
export function detectPrepare(A, cfg, minProb = 58) {
  if (!A.box || !A.box.compact || A.flags.choppy || !A.prob) return null;
  if (!(A.px <= A.box.hi && A.px >= A.box.lo)) return null;
  if (!(A.prob.squeeze || A.flags.rangeBound)) return null;
  const d = A.prob.pUp >= A.prob.pDown ? 1 : -1, pd = d > 0 ? A.prob.pUp : A.prob.pDown;
  if (pd * 100 < minProb) return null;
  const R = A.px * cfg.slPct / 100, trigger = d > 0 ? A.box.hi + 0.1 * A.atr : A.box.lo - 0.1 * A.atr;
  const pp = planProb(A.prob, d, R, cfg.tpR, 0, null);
  return { dir: d, trigger, sl: trigger - d * R, tps: cfg.tpR.map((m) => trigger + d * R * m), R, pp, dirProb: pd };
}
