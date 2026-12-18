import { computeProb, planProb, setupKey } from './prob.js';
/* exness-scalper-pro engine: trend / condition / order-flow / zones / S&R / confidence.  Pure functions (testable offline). */
const sum = (a) => a.reduce((x, y) => x + y, 0);
const last = (a, n = 1) => a[a.length - n];

export function ema(a, n) { const k = 2 / (n + 1); const o = []; let e = a[0]; for (let i = 0; i < a.length; i++) { e = i ? a[i] * k + e * (1 - k) : a[0]; o.push(e); } return o; }
export function trArr(C) { return C.map((k, i) => (i ? Math.max(k.h - k.l, Math.abs(k.h - C[i - 1].c), Math.abs(k.l - C[i - 1].c)) : k.h - k.l)); }
export function atrLast(C, n = 14) { const tr = trArr(C); let a = sum(tr.slice(1, n + 1)) / n; for (let i = n + 1; i < tr.length; i++) a = (a * (n - 1) + tr[i]) / n; return a; }
export function adxLast(C, n = 14) {
  let sp = 0, sm = 0, st = 0, adx = 0, pdi = 0, mdi = 0; const dxs = [];
  for (let i = 1; i < C.length; i++) {
    const up = C[i].h - C[i - 1].h, dn = C[i - 1].l - C[i].l, p = up > dn && up > 0 ? up : 0, m = dn > up && dn > 0 ? dn : 0, tr = trArr([C[i - 1], C[i]])[1];
    if (i <= n) { sp += p; sm += m; st += tr; } else { sp = sp - sp / n + p; sm = sm - sm / n + m; st = st - st / n + tr; }
    if (i >= n) { pdi = 100 * sp / st; mdi = 100 * sm / st; const dx = (pdi + mdi) ? 100 * Math.abs(pdi - mdi) / (pdi + mdi) : 0; dxs.push(dx); if (dxs.length === n) adx = sum(dxs) / n; else if (dxs.length > n) adx = (adx * (n - 1) + dx) / n; }
  }
  return { adx, pdi, mdi };
}
export function chopIdx(C, n = 14) { const w = C.slice(-n), t = sum(trArr(C.slice(-n - 1)).slice(1)), r = Math.max(...w.map((k) => k.h)) - Math.min(...w.map((k) => k.l)); return r > 0 ? 100 * Math.log10(t / r) / Math.log10(n) : 50; }
export function pivots(C, k = 3) {
  const H = [], L = [];
  for (let i = k; i < C.length - k; i++) {
    let hi = true, lo = true;
    for (let j = 1; j <= k; j++) { if (!(C[i].h > C[i - j].h) || !(C[i].h >= C[i + j].h)) hi = false; if (!(C[i].l < C[i - j].l) || !(C[i].l <= C[i + j].l)) lo = false; }
    if (hi) H.push({ i, p: C[i].h }); if (lo) L.push({ i, p: C[i].l });
  }
  return { H, L };
}

/* ---------- order flow: volume delta, POC / value area, footprint (approx, 1m-derived) ---------- */
const hasV = (k) => k.v > 0 && k.bv != null;
export function profile(list, bin) {
  const m = new Map();
  for (const k of list) {
    if (!hasV(k)) continue; const lo = Math.floor(k.l / bin), hi = Math.floor(k.h / bin), n = hi - lo + 1, bf = k.bv / k.v;
    for (let b = lo; b <= hi; b++) { const e = m.get(b) || { buy: 0, sell: 0 }; e.buy += (k.v / n) * bf; e.sell += (k.v / n) * (1 - bf); m.set(b, e); }
  }
  return m;
}
export function pocVA(m, bin) {
  const bins = [...m.keys()].sort((a, b) => a - b); if (!bins.length) return null;
  const tot = (b) => { const e = m.get(b); return e ? e.buy + e.sell : 0; };
  let poc = bins[0]; for (const b of bins) if (tot(b) > tot(poc)) poc = b;
  const all = sum(bins.map(tot)); let lo = poc, hi = poc, acc = tot(poc);
  while (acc < 0.7 * all && (lo > bins[0] || hi < last(bins))) {
    const dn = lo > bins[0] ? tot(lo - 1) : -1, up = hi < last(bins) ? tot(hi + 1) : -1;
    if (up >= dn) { hi++; acc += Math.max(up, 0); } else { lo--; acc += Math.max(dn, 0); }
  }
  return { poc: (poc + 0.5) * bin, vah: (hi + 1) * bin, val: lo * bin };
}
export function footprint(list, bin, ratio = 3) {
  const m = profile(list, bin); const bins = [...m.keys()].sort((a, b) => a - b); if (!bins.length) return null;
  const g = (b, s) => (m.get(b) ? m.get(b)[s] : 0), minV = sum(bins.map((b) => g(b, 'buy') + g(b, 'sell'))) / bins.length * 0.5;
  const bi = [], si = []; let maxD = { b: bins[0], d: 0 };
  for (const b of bins) {
    const d = g(b, 'buy') - g(b, 'sell'); if (Math.abs(d) > Math.abs(maxD.d)) maxD = { b, d };
    if (g(b, 'buy') > minV && g(b, 'buy') >= ratio * Math.max(g(b - 1, 'sell'), 1e-9)) bi.push(b);
    if (g(b, 'sell') > minV && g(b, 'sell') >= ratio * Math.max(g(b + 1, 'buy'), 1e-9)) si.push(b);
  }
  const stack = (arr) => { let best = 0, run = 0, p = null; for (const b of arr) { run = p !== null && b === p + 1 ? run + 1 : 1; best = Math.max(best, run); p = b; } return best; };
  const px = (b) => (b + 0.5) * bin;
  return { delta: sum(list.filter(hasV).map((k) => 2 * k.bv - k.v)), buyImb: bi.length, sellImb: si.length, stackBuy: stack(bi), stackSell: stack(si), buyImbPx: bi.length ? px(last(bi)) : null, sellImbPx: si.length ? px(si[0]) : null, maxDeltaPx: px(maxD.b), maxDelta: maxD.d };
}

/* ---------- news / time helpers ---------- */
export function newsState(list, now) {
  if (!list) return { ok: false };
  const imminent = list.find((e) => e.ts - now <= 30 * 60000 && e.ts - now >= -30 * 60000);
  const soon = list.filter((e) => e.ts - now > 30 * 60000 && e.ts - now <= 4 * 3600000).sort((a, b) => a.ts - b.ts)[0];
  const within60 = list.find((e) => Math.abs(e.ts - now) <= 60 * 60000);
  const next = list.filter((e) => e.ts > now).sort((a, b) => a.ts - b.ts)[0];
  return { ok: true, imminent, soon, within60, next };
}

/* ---------- main analysis ---------- */
export function analyze({ c5, c1, dxy, news, cfg, now = Date.now(), stats = {}, mtf = null }) {
  const C = c5, i = C.length - 1; if (i < 120) throw new Error('not enough candles (' + C.length + ')');
  const cl = C.map((k) => k.c), px = last(C).c, a = atrLast(C), { adx } = adxLast(C), chop = chopIdx(C);
  const e9 = ema(cl, 9), e21 = ema(cl, 21), e50 = ema(cl, 50), e200 = ema(cl, 200);
  const { H: sh, L: sl } = pivots(C, cfg.pivotK || 3);   // v2: pivotK 2 = swings confirm 1 bar earlier
  const lastSH = last(sh), prevSH = last(sh, 2), lastSL = last(sl), prevSL = last(sl, 2);
  const shLbl = lastSH && prevSH ? (lastSH.p > prevSH.p ? 'HH' : 'LH') : '—', slLbl = lastSL && prevSL ? (lastSL.p > prevSL.p ? 'HL' : 'LL') : '—';

  /* trend */
  let ts = 0;
  ts += e21[i] > e50[i] && e50[i] > e200[i] ? 2 : e21[i] < e50[i] && e50[i] < e200[i] ? -2 : e21[i] > e50[i] ? 1 : -1;
  ts += px > e50[i] ? 1 : -1; ts += e50[i] > e50[i - 10] ? 1 : -1;
  ts += shLbl === 'HH' && slLbl === 'HL' ? 2 : shLbl === 'LH' && slLbl === 'LL' ? -2 : shLbl === 'HH' || slLbl === 'HL' ? 1 : shLbl === 'LH' || slLbl === 'LL' ? -1 : 0;
  const trend = ts >= 3 ? 1 : ts <= -3 ? -1 : 0;

  /* flow */
  const flowBars = C.slice(-20).filter(hasV), flowOK = flowBars.length >= 10;
  const buyV = sum(flowBars.map((k) => k.bv)), totV = sum(flowBars.map((k) => k.v));
  const buyPct = flowOK ? (100 * buyV / totV) : 50, sellPct = 100 - buyPct;
  const bars3 = C.slice(-3).filter(hasV), b3 = bars3.length ? 100 * sum(bars3.map((k) => k.bv)) / sum(bars3.map((k) => k.v)) : 50;
  const dl = (k) => (hasV(k) ? 2 * k.bv - k.v : 0), lastDelta = dl(last(C)), cvdBars = C.slice(-10), cvd = []; let acc = 0; for (const k of cvdBars) { acc += dl(k); cvd.push(acc); }
  const cvdSlope = flowOK ? Math.sign(last(cvd) - cvd[0]) : 0;
  const vAvg = flowBars.length ? sum(flowBars.slice(0, -1).map((k) => k.v)) / Math.max(flowBars.length - 1, 1) : 0, volRatio = hasV(last(C)) && vAvg ? last(C).v / vAvg : 1;
  const press = buyPct >= 58 ? 'STRONG BUYERS' : buyPct >= 52 ? 'BUYERS' : buyPct <= 42 ? 'STRONG SELLERS' : buyPct <= 48 ? 'SELLERS' : 'BALANCED';
  const flow1 = (c1 || []).filter((k) => k.t >= C[Math.max(0, i - 35)].t), prof = pocVA(profile(flow1.length ? flow1 : C.slice(-36), cfg.bin), cfg.bin);
  const fpList = (c1 || []).filter((k) => k.t >= last(C).t - 10 * 60000), fp = footprint(fpList.length ? fpList : C.slice(-3), cfg.bin / 2);

  /* zones (premium / equilibrium / discount) over last 100 bars */
  const w100 = C.slice(-100), HH = Math.max(...w100.map((k) => k.h)), LL = Math.min(...w100.map((k) => k.l)), rg = HH - LL;
  const eqLo = LL + 0.45 * rg, eqHi = LL + 0.55 * rg, eq = LL + 0.5 * rg;
  const zone = px > eqHi ? 'PREMIUM' : px < eqLo ? 'DISCOUNT' : 'EQUILIBRIUM';
  const zones = { HH, LL, eq, eqLo, eqHi };
  const prob = computeProb(C, { zoneCode: zone === 'DISCOUNT' ? 1 : zone === 'PREMIUM' ? -1 : 0, flowOK, cvdSlope, lastDelta, buyPct, dxyTrend: dxy ? dxy.trend : 0, ema21: e21[i] }, 6);

  /* strong support / resistance (clustered swing points + POC/VAH/VAL) */
  const pts = [...sh.slice(-12).map((x) => ({ p: x.p, w: 1 + (x.i > i - 60 ? 1 : 0) })), ...sl.slice(-12).map((x) => ({ p: x.p, w: 1 + (x.i > i - 60 ? 1 : 0) })), { p: HH, w: 2 }, { p: LL, w: 2 }];
  if (prof) pts.push({ p: prof.poc, w: 3 }, { p: prof.vah, w: 1 }, { p: prof.val, w: 1 });
  pts.sort((x, y) => x.p - y.p); const cls = [];
  for (const q of pts) { const c = last(cls); if (c && q.p - c.max <= 0.5 * a) { c.sum += q.p * q.w; c.w += q.w; c.max = q.p; c.n++; } else cls.push({ sum: q.p * q.w, w: q.w, max: q.p, n: 1 }); }
  const lv = cls.map((c) => ({ p: c.sum / c.w, s: c.w, n: c.n }));
  const res = lv.filter((x) => x.p > px + 0.15 * a).sort((x, y) => x.p - y.p), sup = lv.filter((x) => x.p < px - 0.15 * a).sort((x, y) => y.p - x.p);
  const pickSR = (arr) => { const strong = arr.filter((x) => x.s >= 3).slice(0, 2); return strong.length ? strong : arr.slice(0, 2); };
  const SR = { res: pickSR(res), sup: pickSR(sup) };

  /* box / range / breakout */
  const W = 24, G = 3, box = C.slice(i - G - W + 1, i - G + 1), bHi = Math.max(...box.map((k) => k.h)), bLo = Math.min(...box.map((k) => k.l));
  const compact = bHi - bLo <= 7 * a, tHi = box.filter((k) => k.h >= bHi - 0.25 * a).length, tLo = box.filter((k) => k.l <= bLo + 0.25 * a).length;
  const inside = px <= bHi && px >= bLo;
  let flips = 0; for (let j = i - 11; j <= i; j++) if (Math.sign(cl[j] - cl[j - 1]) !== Math.sign(cl[j - 1] - cl[j - 2])) flips++;
  const flags = {
    choppy: chop > 61.8 && flips >= 7 && adx < 25,
    rangeBound: compact && adx < 25 && tHi >= 2 && tLo >= 2 && inside,
    sideways: adx < 18 && Math.abs(e21[i] - e50[i]) < 0.35 * a,
    brkUp: false, brkDn: false, pullback: false, reversal: false, tbs: false,
  };

  const cands = []; let tbsRange = null;
  const body = (k) => Math.abs(k.c - k.o) / Math.max(k.h - k.l, 1e-9);
  /* breakout */
  if (compact && px > bHi + 0.1 * a && px <= bHi + 3 * a) cands.push({ dir: 1, kind: 'BREAKOUT-UP', setup: tHi >= 2 && tLo >= 2 ? 'Range breakout' : 'Breakout', level: bHi });
  if (compact && px < bLo - 0.1 * a && px >= bLo - 3 * a) cands.push({ dir: -1, kind: 'BREAKOUT-DOWN', setup: tHi >= 2 && tLo >= 2 ? 'Range breakdown' : 'Breakdown', level: bLo });
  /* reversal: liquidity sweep or CHoCH */
  const swL = [...sl].reverse().find((x) => x.i <= i - 4 && x.i >= i - 60), swH = [...sh].reverse().find((x) => x.i <= i - 4 && x.i >= i - 60);
  if (swL) { const s = C.slice(-3).find((k) => k.l < swL.p - 0.02 * a && k.c > swL.p); if (s && px > swL.p + 0.1 * a && px - swL.p <= 2.5 * a && px > last(C).o) cands.push({ dir: 1, kind: 'REVERSAL', setup: 'Liquidity sweep reversal', level: swL.p }); }
  if (swH) { const s = C.slice(-3).find((k) => k.h > swH.p + 0.02 * a && k.c < swH.p); if (s && px < swH.p - 0.1 * a && swH.p - px <= 2.5 * a && px < last(C).o) cands.push({ dir: -1, kind: 'REVERSAL', setup: 'Liquidity sweep reversal', level: swH.p }); }
  if (lastSH && shLbl === 'LH' && trend <= 0 && px > lastSH.p + 0.1 * a && px - lastSH.p <= 2.5 * a && cl[i - 2] <= lastSH.p) cands.push({ dir: 1, kind: 'REVERSAL', setup: 'CHoCH reversal', level: lastSH.p });
  if (lastSL && slLbl === 'HL' && trend >= 0 && px < lastSL.p - 0.1 * a && lastSL.p - px <= 2.5 * a && cl[i - 2] >= lastSL.p) cands.push({ dir: -1, kind: 'REVERSAL', setup: 'CHoCH reversal', level: lastSL.p });
  /* TBS — Turtle Body Soup: body closes beyond the old (>=3 bars old) 20-bar high/low, next candle body closes back inside the range */
  {
    const j = i - 1, N = 20, ref = C.slice(j - N, j), oH = Math.max(...ref.map((k) => k.h)), oL = Math.min(...ref.map((k) => k.l));
    const ageH = N - ref.findIndex((k) => k.h === oH), ageL = N - ref.findIndex((k) => k.l === oL), Sw = C[j], Rc = C[i];
    tbsRange = { hi: oH, lo: oL, ageH, ageL };
    if (oH - oL >= 1.5 * a) {
      if (ageL >= 3 && Sw.c < oL && Rc.c > oL && Rc.c > Rc.o) cands.push({ dir: 1, kind: 'REVERSAL', setup: 'TBS (Turtle Body Soup)', tbs: true, level: oL, sweep: Math.min(Sw.l, Rc.l), target: oH });
      if (ageH >= 3 && Sw.c > oH && Rc.c < oH && Rc.c < Rc.o) cands.push({ dir: -1, kind: 'REVERSAL', setup: 'TBS (Turtle Body Soup)', tbs: true, level: oH, sweep: Math.max(Sw.h, Rc.h), target: oL });
    }
    for (let q = cands.length - 1; q >= 0; q--) if (cands[q].setup === 'Liquidity sweep reversal' && cands.some((x) => x.tbs && x.dir === cands[q].dir)) cands.splice(q, 1);
  }
  /* pullback continuation */
  const r6 = C.slice(-6);
  if (trend === 1 && Math.min(...r6.map((k) => k.l)) <= e21[i] + 0.3 * a && px > e21[i] && px > last(C).o && px - e21[i] <= 1.8 * a && (!lastSL || Math.min(...r6.map((k) => k.l)) > lastSL.p)) cands.push({ dir: 1, kind: 'PULLBACK', setup: 'Pullback continuation', level: e21[i] });
  if (trend === -1 && Math.max(...r6.map((k) => k.h)) >= e21[i] - 0.3 * a && px < e21[i] && px < last(C).o && e21[i] - px <= 1.8 * a && (!lastSH || Math.max(...r6.map((k) => k.h)) < lastSH.p)) cands.push({ dir: -1, kind: 'PULLBACK', setup: 'Pullback continuation', level: e21[i] });
  for (const c of cands) { if (c.kind === 'BREAKOUT-UP') flags.brkUp = true; if (c.kind === 'BREAKOUT-DOWN') flags.brkDn = true; if (c.kind === 'PULLBACK') flags.pullback = true; if (c.kind === 'REVERSAL') flags.reversal = true; if (c.tbs) flags.tbs = true; }

  const nw = newsState(news, now);

  const planR = (c) => { const cap = px * cfg.slPct / 100; return c.tbs ? Math.min(Math.max(Math.abs(px - c.sweep) + 0.1 * a, 0.8 * a), cap) : cap; };
  /* confidence per candidate */
  const score = (c) => {
    const d = c.dir, why = []; let s = { 'BREAKOUT-UP': 45, 'BREAKOUT-DOWN': 45, PULLBACK: 45, REVERSAL: 42 }[c.kind];
    const add = (p, t) => { s += p; if (p) why.push([p, t]); };
    const cont = c.kind !== 'REVERSAL';
    if (cont) add(trend === d ? 12 : trend === 0 ? 3 : -12, trend === d ? 'trend aligned' : trend === 0 ? 'trend neutral' : 'against trend'); else add(trend === -d ? 4 : 0, 'counter-trend exhaustion');
    if (cont) add(adx >= 25 ? 8 : adx >= 20 ? 4 : adx < 15 ? -5 : 0, `ADX ${adx.toFixed(0)}`);
    if (flowOK) {
      add(volRatio >= 1.5 ? 8 : volRatio >= 1.2 ? 5 : volRatio < 0.8 ? -4 : 0, `volume x${volRatio.toFixed(1)}`);
      add(Math.sign(lastDelta) === d ? 4 : lastDelta ? -2 : 0, 'bar delta'); add(cvdSlope === d ? 4 : cvdSlope === -d ? -3 : 0, 'CVD');
      add(d > 0 ? (buyPct >= 55 ? 5 : buyPct <= 45 ? -5 : 0) : (sellPct >= 55 ? 5 : sellPct <= 45 ? -5 : 0), 'buyers/sellers %');
    }
    add(d > 0 ? (zone === 'DISCOUNT' ? 6 : zone === 'EQUILIBRIUM' ? 2 : c.kind.startsWith('BREAK') ? 0 : -8) : (zone === 'PREMIUM' ? 6 : zone === 'EQUILIBRIUM' ? 2 : c.kind.startsWith('BREAK') ? 0 : -8), `zone ${zone}`);
    if (dxy) add(dxy.trend === -d ? 5 : dxy.trend === d ? -5 : 0, 'DXY');
    if (nw.ok) add(nw.imminent ? -20 : nw.within60 ? -8 : 0, 'high-impact news');
    add(body(last(C)) >= 0.6 && Math.sign(last(C).c - last(C).o) === d ? 3 : 0, 'strong candle');
    if (c.tbs) {
      const Rt = planR(c), sv = C[i - 1];
      add(4, 'TBS body-close reclaim'); add(body(last(C)) >= 0.5 ? 3 : 0, 'reclaim body');
      add(hasV(sv) && vAvg && sv.v / vAvg >= 1.2 ? 4 : 0, 'sweep volume');
      add(flags.rangeBound || flags.sideways ? 3 : 0, 'range edge');
      const rr = Math.abs(c.target - px) / Rt; add(rr >= 2 ? 4 : rr < 1 ? -6 : 0, 'R:R to range target');
    }
    const R = planR(c), opp = (d > 0 ? SR.res : SR.sup)[0]; if (opp && Math.abs(opp.p - px) < R && opp.s >= 3) add(-8, 'strong S/R before TP1');
    if (mtf) { const m = mtf.adj(d); add(m.adj, m.txt); }   // higher timeframes vote (src/mtf.js)
    c.conf = Math.max(0, Math.min(99, Math.round(s))); c.why = why.filter((w) => w[0] > 0).sort((x, y) => y[0] - x[0]).slice(0, 4).map((w) => w[1]); return c;
  };
  const scored = cands.map(score).sort((x, y) => y.conf - x.conf);
  const best = scored[0] || null;

  const cond = best ? best.kind : flags.choppy ? 'CHOPPY' : flags.rangeBound ? 'RANGE-BOUND' : flags.sideways ? 'SIDEWAYS' : trend ? (trend > 0 ? 'TRENDING-UP' : 'TRENDING-DOWN') : 'MIXED';

  /* plan */
  let plan = null;
  if (best) {
    const d = best.dir, R = planR(best), retLo = d > 0 ? (best.kind.startsWith('BREAK') ? Math.max(best.level, px - 0.6 * a) : px - 0.3 * a) : px, retHi = d > 0 ? px : (best.kind.startsWith('BREAK') ? Math.min(best.level, px + 0.6 * a) : px + 0.3 * a);
    plan = { dir: d, entry: px, retLo: Math.min(retLo, px), retHi: Math.max(retHi, px), sl: px - d * R, tps: cfg.tpR.map((m) => px + d * R * m), R, tbs: best.tbs ? { level: best.level, target: best.target, sweep: best.sweep } : null };
  }
  const R0 = px * cfg.slPct / 100, probBuy = planProb(prob, 1, R0, cfg.tpR), probSell = planProb(prob, -1, R0, cfg.tpR);
  const pplan = plan ? planProb(prob, plan.dir, plan.R, cfg.tpR, 0, stats[setupKey(best)] || null) : null;
  return { prob, probBuy, probSell, planProb: pplan, setupKey: setupKey(best), tbsRange, sym: cfg.sym, t: last(C).t + 300000, px, atr: a, adx, chop, trend, trendScore: ts, cond, flags, best, cands: scored, plan, flowOK, buyPct, sellPct, b3, press, lastDelta, cvdSlope, cvd: last(cvd) || 0, volRatio, prof, fp, zone, zones, HH: { p: HH }, LL: { p: LL }, struct: { lastSH, lastSL, shLbl, slLbl }, SR, box: { hi: bHi, lo: bLo, compact }, dxy, news: nw, estFlow: C.slice(-20).some((k) => k.est) };
}
