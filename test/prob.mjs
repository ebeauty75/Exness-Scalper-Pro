import { Phi, invPhi, erf, barrierHitFirst, varianceRatio, hurstFromVR, vrZ, markovUp, bayesWin, blendProb, retDrift, shrunkDrift, ewmaSigma, computeProb, planProb, logReturns } from '../src/prob.js';
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
let s = 123456789; const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
ok(Math.abs(Phi(0) - 0.5) < 1e-7 && Math.abs(Phi(1.96) - 0.975) < 1e-3 && Math.abs(Phi(-1) - 0.158655) < 1e-4, 'Phi accurate');
ok(Math.abs(invPhi(0.975) - 1.95996) < 1e-3 && Math.abs(Phi(invPhi(0.3)) - 0.3) < 1e-6, 'invPhi inverts Phi');
ok(Math.abs(barrierHitFirst(0, 1, 3, 1) - 0.25) < 1e-9 && Math.abs(barrierHitFirst(1e-12, 1, 2, 2) - 0.5) < 1e-6, 'barrier mu=0 -> a/(a+b)');
// Monte-Carlo check of the barrier formula
for (const [mu, sg, b, a] of [[0.05, 1, 3, 2], [-0.03, 1, 2, 2], [0.1, 0.8, 1.5, 1]]) {
  let hit = 0, N = 6000; const dt = 0.01;
  for (let n = 0; n < N; n++) { let x = 0; while (x < b && x > -a) x += mu * dt + sg * Math.sqrt(dt) * gauss(); if (x >= b) hit++; }
  const mc = hit / N, th = barrierHitFirst(mu, sg, b, a); ok(Math.abs(mc - th) < 0.03, `barrier formula vs Monte-Carlo mu=${mu}: theory ${th.toFixed(3)} mc ${mc.toFixed(3)}`);
}
ok(barrierHitFirst(0.2, 1, 2, 1) > barrierHitFirst(0, 1, 2, 1) && barrierHitFirst(-0.2, 1, 2, 1) < barrierHitFirst(0, 1, 2, 1), 'barrier monotonic in drift');
// variance ratio / Hurst
const rw = Array.from({ length: 4000 }, gauss), mom = []; let e = 0; for (let i = 0; i < 4000; i++) { e = 0.4 * e + gauss(); mom.push(e); }
const mr = []; let pe = 0; for (let i = 0; i < 4000; i++) { const g = gauss(); mr.push(g - 0.5 * pe); pe = g; }
ok(Math.abs(varianceRatio(rw, 4) - 1) < 0.12, 'VR(random walk) ~ 1: ' + varianceRatio(rw, 4).toFixed(2)); ok(varianceRatio(mom, 4) > 1.4, 'VR(momentum) > 1: ' + varianceRatio(mom, 4).toFixed(2)); ok(varianceRatio(mr, 4) < 0.7, 'VR(mean-revert) < 1: ' + varianceRatio(mr, 4).toFixed(2));
ok(Math.abs(vrZ(1.6, 4, 96)) > 1.64 && Math.abs(vrZ(1.1, 4, 96)) < 1.64, 'VR significance z-test'); ok(hurstFromVR(1, 4) === 0.5 && hurstFromVR(2, 4) > 0.5 && hurstFromVR(0.5, 4) < 0.5, 'Hurst from VR');
{ const st = [1]; for (let i = 0; i < 300; i++) st.push(rnd() < 0.85 ? st[st.length - 1] : -st[st.length - 1]); st[st.length - 1] = 1; const mk = markovUp(st); ok(mk.pUp > 0.65 && mk.pUp + mk.pDown <= 1, 'Markov persistence: P(up|up)=' + mk.pUp.toFixed(2)); ok(markovUp([1, 1, 1, 1, -1, 1, 1, 1, 1]).pUp < 0.6, 'Markov: tiny sample stays near prior'); }
const b0 = bayesWin(null); ok(b0.p === 0.5 && b0.n === 0, 'Bayes prior 50%'); const b1 = bayesWin({ w: 30, l: 10 }); ok(Math.abs(b1.p - 32 / 44) < 1e-9, 'Bayes posterior (w+2)/(n+4)');
ok(Math.abs(blendProb(0.6, null).p - 0.6) < 1e-9 && blendProb(0.6, { w: 200, l: 800 }).p < 0.4, 'blend: no data -> model; lots of data -> realised');
const up = Array.from({ length: 24 }, (_, i) => 0.002 + 0.0003 * Math.sin(i * 3)), dr = retDrift(up, 24, 0.001); ok(dr.slope > 0.0019 && dr.z > 9 && shrunkDrift(dr.slope, dr.z) < dr.slope && shrunkDrift(dr.slope, 0.5) < 0.1 * dr.slope, 'return-drift z-stat + shrinkage');
// full model: uptrend vs downtrend vs flat
const mk2 = (drift) => { const C = []; let p = 100; for (let i = 0; i < 300; i++) { const o = p, c = o * Math.exp(drift + 0.001 * gauss()); C.push({ o, h: Math.max(o, c) * 1.0003, l: Math.min(o, c) * 0.9997, c }); p = c; } return C; };
const pu = computeProb(mk2(0.0006), { zoneCode: 0, flowOK: false }), pdn = computeProb(mk2(-0.0006), { zoneCode: 0, flowOK: false }), pf = computeProb(mk2(0), { zoneCode: 0, flowOK: false });
ok(pu.pUp > 0.6 && pdn.pUp < 0.4 && pf.pUp > 0.3 && pf.pUp < 0.7, `P(up): up ${pu.pUp.toFixed(2)} down ${pdn.pUp.toFixed(2)} flat ${pf.pUp.toFixed(2)}`);
const pp = planProb(pu, 1, pu.px * 0.006, [1, 2, 3], 0, null), ps = planProb(pu, -1, pu.px * 0.006, [1, 2, 3]);
ok(pp.tps[0].p > ps.tps[0].p && pp.tps[0].p > pp.tps[1].p && pp.tps[1].p > pp.tps[2].p, 'TP1 > TP2 > TP3 hit-first probability, BUY > SELL in uptrend'); ok(pp.tps.every((t) => t.p >= 0 && t.p <= 1 && isFinite(t.ev) && t.kelly >= 0), 'probabilities/EV/Kelly sane');
// calibration: a pure random walk must NOT look predictable
{ const ps = []; for (let q = 0; q < 300; q++) { const C = []; let p = 100; for (let i = 0; i < 300; i++) { const o = p, c = o * Math.exp(0.001 * gauss()); C.push({ o, h: Math.max(o, c) * 1.0003, l: Math.min(o, c) * 0.9997, c }); p = c; } ps.push(computeProb(C, { zoneCode: 0, flowOK: false }).pUp); }
  const md = ps.reduce((a, x) => a + Math.abs(x - 0.5), 0) / ps.length, wide = ps.filter((x) => x > 0.6 || x < 0.4).length / ps.length;
  ok(md < 0.06 && wide < 0.16, `calibration on pure noise: mean|p-0.5|=${md.toFixed(3)} (<0.06), share outside 40-60% = ${wide.toFixed(2)} (<0.16), outside 30-70% ~1%`); }
process.exit(fail ? 1 : 0);
