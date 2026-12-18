/* Telegram message (HTML) — layout follows the Trend23_Signals screenshot, extended with the exness-scalper-pro sections. */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function bdt(t) { const d = new Date(t + 6 * 3600000); return { date: `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`, time: `${String((d.getUTCHours() + 11) % 12 + 1).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} ${d.getUTCHours() >= 12 ? 'PM' : 'AM'}`, h12: String((d.getUTCHours() + 11) % 12 + 1).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0') + ' ' + (d.getUTCHours() >= 12 ? 'PM' : 'AM') }; }
const n = (x, d = 2) => Number(x).toFixed(d);
const sgn = (x) => (x > 0 ? '+' : '');
const kfmt = (x) => { const a = Math.abs(x); return (x < 0 ? '-' : '+') + (a >= 1000 ? (a / 1000).toFixed(1) + 'K' : a.toFixed(a < 10 ? 2 : 0)); };
const CE = { 'BREAKOUT-UP': '🟢 BREAKOUT-UP ⬆️', 'BREAKOUT-DOWN': '🔴 BREAKOUT-DOWN ⬇️', PULLBACK: '🟡 PULLBACK ↩️', REVERSAL: '🔄 REVERSAL', 'RANGE-BOUND': '🟦 RANGE-BOUND ↔️', SIDEWAYS: '⚪ SIDEWAYS', CHOPPY: '🟠 CHOPPY 〰️', MIXED: '⚪ MIXED (no clear setup)', 'TRENDING-UP': '🟢 TRENDING-UP ↗️', 'TRENDING-DOWN': '🔴 TRENDING-DOWN ↘️' };
const LINE = '──────────────────';

export function buildMessage(A, cfg, { botName = 'exness-scalper-pro', preview = false } = {}) {
  const d = cfg.dec, P = (x) => n(x, d), b = A.best, pl = A.plan, buy = pl && pl.dir > 0, T = bdt(A.t);
  const trendTxt = A.trend > 0 ? '🟢 BULLISH' : A.trend < 0 ? '🔴 BEARISH' : '⚪ NEUTRAL';
  const head = pl ? `${buy ? '🟢 BUY' : '🔴 SELL'} SIGNAL — ${b.setup}` : '⚪ NO SIGNAL (WAIT)';
  let t = `${cfg.emoji} <b>${cfg.sym}</b> • M5 • <b>${head}</b>\n⏰ ${T.date}, ${T.time} BDT | দাম <b>${P(A.px)}</b>\n${LINE}\n`;
  t += `1️⃣ <b>Market Trend:</b> ${trendTxt}\n2️⃣ <b>Market Condition:</b> ${CE[A.cond] || A.cond}\n`;
  if (pl) {
    t += `3️⃣ <b>Plan</b> ${buy ? '🟢 BUY' : '🔴 SELL'} (লট ${cfg.lots})\n`;
    t += `    📍 Entry (market): ${P(pl.entry)}\n    📍 Entry (retest): ${P(pl.retLo)} – ${P(pl.retHi)}\n    🔴 SL: ${P(pl.sl)}\n`;
    pl.tps.forEach((x, k) => { t += `    🟢 TP${k + 1}: ${P(x)}\n`; });
    if (pl.tbs) t += `    🐢 TBS: old ${buy ? 'Low' : 'High'} ${P(pl.tbs.level)} body-close sweep → reclaimed\n    🏁 Range target: ${P(pl.tbs.target)} · SL = sweep ${buy ? 'low' : 'high'} ${P(pl.tbs.sweep)}\n`;
    t += `    🎯 Confidence: <b>${b.conf}%</b> ${b.conf >= cfg.minConf ? '✅' : '⚠️ (&lt;' + cfg.minConf + '%)'}${b.why.length ? ' · ' + esc(b.why.join(', ')) : ''}\n`;
  } else t += `3️⃣ <b>Plan:</b> ⏸ ট্রেড নয় — পরিষ্কার setup নেই\n`;
  if (A.prob) t += probBlock(A, cfg, pl ? A.planProb : null);
  t += `${LINE}\n`;

  /* 4 Buyers / sellers */
  const bar = (p) => '█'.repeat(Math.round(p / 10)) + '░'.repeat(10 - Math.round(p / 10));
  t += `4️⃣ <b>Buyers vs Sellers</b> (20 bars${A.estFlow ? ', est.' : ''})\n`;
  if (A.flowOK) t += `    🟢 Buyers <b>${n(A.buyPct, 0)}%</b> | 🔴 Sellers <b>${n(A.sellPct, 0)}%</b>\n    ${bar(A.buyPct)}\n    Pressure: <b>${A.press}</b> · last 3 bars buyers ${n(A.b3, 0)}%\n`;
  else t += `    ⚠️ volume data পাওয়া যায়নি\n`;

  /* 5 Order flow */
  t += `5️⃣ <b>Order Flow</b> (Volume Delta · POC · Footprint)\n`;
  if (A.flowOK) t += `    Δ last bar: <b>${kfmt(A.lastDelta)}</b> · CVD(10): <b>${kfmt(A.cvd)}</b> ${A.cvdSlope > 0 ? '↑' : A.cvdSlope < 0 ? '↓' : '→'} · Vol x${n(A.volRatio, 1)}\n`;
  if (A.prof) t += `    POC: <b>${P(A.prof.poc)}</b> · VAH ${P(A.prof.vah)} · VAL ${P(A.prof.val)} (${A.px >= A.prof.poc ? 'price above POC' : 'price below POC'})\n`;
  if (A.fp) t += `    Footprint: Δ ${kfmt(A.fp.delta)} · 🟢 buy-imb ${A.fp.buyImb}${A.fp.stackBuy >= 3 ? ` (stack ${A.fp.stackBuy})` : ''} · 🔴 sell-imb ${A.fp.sellImb}${A.fp.stackSell >= 3 ? ` (stack ${A.fp.stackSell})` : ''} · max Δ @ ${P(A.fp.maxDeltaPx)}\n`;

  /* 6 zones */
  const Z = A.zones, zi = A.zone === 'PREMIUM' ? '🔴' : A.zone === 'DISCOUNT' ? '🟢' : '⚪';
  t += `6️⃣ <b>Premium / Equilibrium / Discount</b> → ${zi} <b>${A.zone}</b>\n    🔴 Premium: ${P(Z.eqHi)} – ${P(Z.HH)}\n    ⚪ Equilibrium: ${P(Z.eqLo)} – ${P(Z.eqHi)} (EQ ${P(Z.eq)})\n    🟢 Discount: ${P(Z.LL)} – ${P(Z.eqLo)}\n`;

  /* 7 structure */
  const S = A.struct;
  t += `7️⃣ <b>HH / LL Levels</b>\n    HH: <b>${P(Z.HH)}</b> · LL: <b>${P(Z.LL)}</b> (100 bars)\n    Swing High ${S.shLbl}: ${S.lastSH ? P(S.lastSH.p) : '—'} · Swing Low ${S.slLbl}: ${S.lastSL ? P(S.lastSL.p) : '—'}\n`;

  /* 8 S/R */
  const star = (s) => (s >= 5 ? '★★★' : s >= 3 ? '★★' : '★');
  const lvl = (arr) => (arr.length ? arr.map((x) => `${P(x.p)} ${star(x.s)}`).join(' · ') : '—');
  t += `8️⃣ <b>Strong Support / Resistance</b>\n    🔴 Resistance: ${lvl(A.SR.res)}\n    🟢 Support: ${lvl(A.SR.sup)}\n`;

  /* 9 DXY + news */
  t += `9️⃣ <b>DXY &amp; High-Impact News</b>\n`;
  t += A.dxy ? `    DXY ${n(A.dxy.price)} ${A.dxy.trend > 0 ? '🔺 UP' : A.dxy.trend < 0 ? '🔻 DOWN' : '▫️ FLAT'} (${sgn(A.dxy.chgPct)}${n(A.dxy.chgPct)}% 1h) → ${cfg.sym.startsWith('XAU') ? 'Gold' : 'BTC'} এর জন্য ${A.dxy.trend === 0 ? 'নিরপেক্ষ' : (A.dxy.trend < 0 ? '🟢 সহায়ক (bullish)' : '🔴 চাপ (bearish)')}\n` : `    DXY: data নেই\n`;
  const nw = A.news;
  if (!nw.ok) t += `    📰 News: calendar data নেই\n`;
  else if (nw.imminent) { const m = Math.round((nw.imminent.ts - A.t) / 60000); t += `    ⚠️ <b>HIGH IMPACT:</b> ${esc(nw.imminent.title)} ${m >= 0 ? `${m} মিনিট পরে` : `${-m} মিনিট আগে`} (${bdt(nw.imminent.ts).h12} BDT) — ঝুঁকি বেশি!\n`; }
  else if (nw.soon) t += `    🟠 Next USD High-impact: ${esc(nw.soon.title)} @ ${bdt(nw.soon.ts).h12} BDT\n`;
  else t += `    ✅ আগামী ৪ ঘণ্টায় USD High-impact news নেই${nw.next ? ` (পরেরটি: ${esc(nw.next.title)}, ${bdt(nw.next.ts).date} ${bdt(nw.next.ts).h12} BDT)` : ''}\n`;
  t += `${LINE}\n`;

  /* 🔟 Summary */
  const f = A.flags, tick = (x) => (x ? '✔' : '✖');
  t += `🔟 <b>Summary</b>\n`;
  t += `    ${tick(f.rangeBound)} Range-bound · ${tick(f.brkUp)} Breakout-Up · ${tick(f.brkDn)} Breakout-Down\n    ${tick(f.pullback)} Pullback · ${tick(f.reversal)} Reversal · ${tick(f.tbs)} TBS · ${tick(f.sideways)} Sideways · ${tick(f.choppy)} Choppy\n`;
  const parts = [`ট্রেন্ড ${A.trend > 0 ? 'BULLISH' : A.trend < 0 ? 'BEARISH' : 'NEUTRAL'}`, `condition ${A.cond}`];
  if (A.flowOK) parts.push(`Buyers ${n(A.buyPct, 0)}% / Sellers ${n(A.sellPct, 0)}%`);
  parts.push(`${A.zone} zone`, `ADX ${n(A.adx, 0)}`);
  t += `    📝 ${parts.join(' · ')}\n`;
  if (pl && A.news.ok && A.news.imminent) t += `    ⚠️ News কাছাকাছি — lot কমানো/অপেক্ষা করুন\n`;
  t += `\n🤖 ${esc(botName)} | Confidence ≥ ${cfg.minConf}% only${preview ? ' | PREVIEW' : ''}\n<i>Educational use only — not financial advice.</i>`;
  return t.length > 4000 ? t.slice(0, 3990) + '…' : t;
}

/* JSON for the live-analytics page */
export function payload(A, cfg, src, log = []) {
  return { ...A, cands: undefined, emoji: cfg.emoji, dec: cfg.dec, lots: cfg.lots, minConf: cfg.minConf, src, log, serverTime: Date.now() };
}

/* ---------- compact views for Telegram commands ---------- */
const nn = (x, d = 2) => Number(x).toFixed(d);
const CEs = { 'BREAKOUT-UP': '🟢 BREAKOUT-UP ⬆️', 'BREAKOUT-DOWN': '🔴 BREAKOUT-DOWN ⬇️', PULLBACK: '🟡 PULLBACK ↩️', REVERSAL: '🔄 REVERSAL', 'RANGE-BOUND': '🟦 RANGE-BOUND ↔️', SIDEWAYS: '⚪ SIDEWAYS', CHOPPY: '🟠 CHOPPY 〰️', 'TRENDING-UP': '🟢 TRENDING-UP ↗️', 'TRENDING-DOWN': '🔴 TRENDING-DOWN ↘️', MIXED: '⚪ MIXED' };
const trendOf = (A) => (A.trend > 0 ? '🟢 BULLISH' : A.trend < 0 ? '🔴 BEARISH' : '⚪ NEUTRAL');
const staleNote = (A, now = Date.now()) => (now - A.t > 25 * 60000 ? `\n⏸ বাজার বন্ধ/ডেটা পুরোনো (শেষ candle ${bdt(A.t).date}, ${bdt(A.t).time} BDT)` : '');
const lv = (arr, P) => (arr.length ? arr.map((x) => P(x.p)).join(' · ') : '—');
const sigLine = (A, cfg) => (A.best ? `${A.best.dir > 0 ? '🟢 BUY' : '🔴 SELL'} ${esc(A.best.setup)} · ${A.best.conf}% ${A.best.conf >= cfg.minConf ? '✅' : '⚠️ (&lt;' + cfg.minConf + '%)'}` : '⏸ WAIT — setup নেই');

export function buildSummary(A, cfg) {
  const P = (x) => nn(x, cfg.dec);
  let t = `${cfg.emoji} <b>${cfg.sym}</b> • <b>${P(A.px)}</b>${staleNote(A)}\n`;
  t += `Trend ${trendOf(A)} · ${CEs[A.cond] || A.cond}\n`;
  if (A.flowOK) t += `Buyers <b>${nn(A.buyPct, 0)}%</b> / Sellers <b>${nn(A.sellPct, 0)}%</b> (${A.press})\n`;
  t += `Zone: <b>${A.zone}</b>${A.prof ? ` · POC ${P(A.prof.poc)}` : ''}\n`;
  t += `🔴 Res: ${lv(A.SR.res, P)}\n🟢 Sup: ${lv(A.SR.sup, P)}\n`;
  t += `HH ${P(A.zones.HH)} · LL ${P(A.zones.LL)}\n`;
  t += `DXY: ${A.dxy ? (A.dxy.trend > 0 ? '🔺 UP' : A.dxy.trend < 0 ? '🔻 DOWN' : '▫️ FLAT') : 'n/a'} · News: ${A.news.ok ? (A.news.imminent ? '⚠️ ' + esc(A.news.imminent.title) : '✅ নেই') : 'n/a'}\n`;
  t += `Signal: ${sigLine(A, cfg)}`;
  return t;
}
export function buildTrend(A, cfg) {
  const f = A.flags, on = [['Range-bound', f.rangeBound], ['Breakout-Up', f.brkUp], ['Breakout-Down', f.brkDn], ['Pullback', f.pullback], ['Reversal', f.reversal], ['TBS', f.tbs], ['Sideways', f.sideways], ['Choppy', f.choppy]];
  return `${cfg.emoji} <b>${cfg.sym}</b> • ${nn(A.px, cfg.dec)}${staleNote(A)}\n<b>Trend:</b> ${trendOf(A)}  ·  <b>Condition:</b> ${CEs[A.cond] || A.cond}\nADX ${nn(A.adx, 0)} · Chop ${nn(A.chop, 0)} · ${A.struct.shLbl}/${A.struct.slLbl}\n${on.map(([n, v]) => (v ? '✔ ' : '✖ ') + n).join(' · ')}`;
}
export function buildLevels(A, cfg) {
  const P = (x) => nn(x, cfg.dec), Z = A.zones;
  return `${cfg.emoji} <b>${cfg.sym}</b> • ${P(A.px)} (${A.zone})${staleNote(A)}\n🔴 Premium: ${P(Z.eqHi)} – ${P(Z.HH)}\n⚪ Equilibrium: ${P(Z.eqLo)} – ${P(Z.eqHi)} (EQ ${P(Z.eq)})\n🟢 Discount: ${P(Z.LL)} – ${P(Z.eqLo)}\nHH <b>${P(Z.HH)}</b> · LL <b>${P(Z.LL)}</b>\nSwing High ${A.struct.shLbl}: ${A.struct.lastSH ? P(A.struct.lastSH.p) : '—'} · Swing Low ${A.struct.slLbl}: ${A.struct.lastSL ? P(A.struct.lastSL.p) : '—'}\n🔴 Strong Resistance: ${lv(A.SR.res, P)}\n🟢 Strong Support: ${lv(A.SR.sup, P)}${A.prof ? `\nPOC ${P(A.prof.poc)} · VAH ${P(A.prof.vah)} · VAL ${P(A.prof.val)}` : ''}`;
}
export function buildNews(list, A, now = Date.now()) {
  if (!list) return '📰 News calendar data পাওয়া যায়নি।';
  const up = list.filter((e) => e.ts >= now - 30 * 60000).sort((a, b) => a.ts - b.ts).slice(0, 6);
  if (!up.length) return '✅ এই সপ্তাহে আর কোনো USD High-impact news নেই।';
  return '📰 <b>USD High-Impact News</b> (BDT)\n' + up.map((e) => `${e.ts - now <= 30 * 60000 && e.ts - now >= -30 * 60000 ? '⚠️' : '🟠'} ${bdt(e.ts).date}, ${bdt(e.ts).h12} — ${esc(e.title)}${e.forecast ? ` (F: ${esc(e.forecast)}${e.previous ? ' / P: ' + esc(e.previous) : ''})` : ''}`).join('\n');
}
export { staleNote };

/* ---------- more per-topic views ---------- */
const hd = (A, cfg) => `${cfg.emoji} <b>${cfg.sym}</b> • ${nn(A.px, cfg.dec)}${staleNote(A)}`;
const kf = (x) => { const a = Math.abs(x); return (x < 0 ? '-' : '+') + (a >= 1000 ? (a / 1000).toFixed(1) + 'K' : a.toFixed(a < 10 ? 2 : 0)); };
const stars = (s) => (s >= 5 ? '★★★' : s >= 3 ? '★★' : '★');
export function buildPrice(A, cfg) { return `${cfg.emoji} <b>${cfg.sym}</b> <b>${nn(A.px, cfg.dec)}</b> · ${trendOf(A)} · ${A.zone}${staleNote(A)}`; }
export function buildBuyers(A, cfg) {
  if (!A.flowOK) return `${hd(A, cfg)}\n⚠️ volume data পাওয়া যায়নি`;
  const n10 = Math.round(A.buyPct / 10);
  return `${hd(A, cfg)}\n🟢 Buyers <b>${nn(A.buyPct, 0)}%</b> | 🔴 Sellers <b>${nn(A.sellPct, 0)}%</b> (20 bars${A.estFlow ? ', est.' : ''})\n${'█'.repeat(n10)}${'░'.repeat(10 - n10)}\nPressure: <b>${A.press}</b> · last 3 bars buyers ${nn(A.b3, 0)}%\nVolume x${nn(A.volRatio, 1)} · Δ last bar ${kf(A.lastDelta)}`;
}
export function buildFlow(A, cfg) {
  const P = (x) => nn(x, cfg.dec); let t = hd(A, cfg) + '\n';
  if (A.flowOK) t += `Δ last bar: <b>${kf(A.lastDelta)}</b> · CVD(10): <b>${kf(A.cvd)}</b> ${A.cvdSlope > 0 ? '↑' : A.cvdSlope < 0 ? '↓' : '→'} · Vol x${nn(A.volRatio, 1)}\n`;
  if (A.prof) t += `POC: <b>${P(A.prof.poc)}</b> · VAH ${P(A.prof.vah)} · VAL ${P(A.prof.val)} (${A.px >= A.prof.poc ? 'price above POC' : 'price below POC'})\n`;
  if (A.fp) t += `Footprint: Δ ${kf(A.fp.delta)} · 🟢 buy-imb ${A.fp.buyImb}${A.fp.stackBuy >= 3 ? ` (stack ${A.fp.stackBuy})` : ''} · 🔴 sell-imb ${A.fp.sellImb}${A.fp.stackSell >= 3 ? ` (stack ${A.fp.stackSell})` : ''} · max Δ @ ${P(A.fp.maxDeltaPx)}`;
  return t.trim();
}
export function buildZones(A, cfg) {
  const P = (x) => nn(x, cfg.dec), Z = A.zones, zi = A.zone === 'PREMIUM' ? '🔴' : A.zone === 'DISCOUNT' ? '🟢' : '⚪';
  return `${hd(A, cfg)}\nএখন: ${zi} <b>${A.zone}</b>\n🔴 Premium: ${P(Z.eqHi)} – ${P(Z.HH)}\n⚪ Equilibrium: ${P(Z.eqLo)} – ${P(Z.eqHi)} (EQ ${P(Z.eq)})\n🟢 Discount: ${P(Z.LL)} – ${P(Z.eqLo)}`;
}
export function buildHHLL(A, cfg) {
  const P = (x) => nn(x, cfg.dec), S = A.struct;
  return `${hd(A, cfg)}\nHH: <b>${P(A.zones.HH)}</b> · LL: <b>${P(A.zones.LL)}</b> (100 bars)\nSwing High ${S.shLbl}: ${S.lastSH ? P(S.lastSH.p) : '—'}\nSwing Low ${S.slLbl}: ${S.lastSL ? P(S.lastSL.p) : '—'}\nStructure: ${S.shLbl === 'HH' && S.slLbl === 'HL' ? '🟢 HH + HL (uptrend)' : S.shLbl === 'LH' && S.slLbl === 'LL' ? '🔴 LH + LL (downtrend)' : '⚪ mixed'}`;
}
export function buildSR(A, cfg) {
  const P = (x) => nn(x, cfg.dec), f = (arr) => (arr.length ? arr.map((x) => `${P(x.p)} ${stars(x.s)}`).join(' · ') : '—');
  return `${hd(A, cfg)}\n🔴 Strong Resistance: ${f(A.SR.res)}\n🟢 Strong Support: ${f(A.SR.sup)}${A.prof ? `\nPOC ${P(A.prof.poc)} · VAH ${P(A.prof.vah)} · VAL ${P(A.prof.val)}` : ''}`;
}
export function buildDXY(A, cfg) {
  const nw = A.news; let t = hd(A, cfg) + '\n';
  t += A.dxy ? `DXY ${nn(A.dxy.price)} ${A.dxy.trend > 0 ? '🔺 UP' : A.dxy.trend < 0 ? '🔻 DOWN' : '▫️ FLAT'} (${A.dxy.chgPct > 0 ? '+' : ''}${nn(A.dxy.chgPct)}% 1h) → ${cfg.sym.startsWith('XAU') ? 'Gold' : 'BTC'} এর জন্য ${A.dxy.trend === 0 ? 'নিরপেক্ষ' : A.dxy.trend < 0 ? '🟢 সহায়ক' : '🔴 চাপ'}\n` : 'DXY: data নেই\n';
  t += !nw.ok ? '📰 News data নেই' : nw.imminent ? `⚠️ HIGH IMPACT: ${esc(nw.imminent.title)} (${bdt(nw.imminent.ts).h12} BDT)` : nw.soon ? `🟠 Next: ${esc(nw.soon.title)} @ ${bdt(nw.soon.ts).h12} BDT` : '✅ আগামী ৪ ঘণ্টায় USD High-impact news নেই';
  return t;
}
export function buildCondition(A, cfg) {
  const f = A.flags, on = [['Range-bound', f.rangeBound], ['Breakout-Up', f.brkUp], ['Breakout-Down', f.brkDn], ['Pullback', f.pullback], ['Reversal', f.reversal], ['TBS', f.tbs], ['Sideways', f.sideways], ['Choppy', f.choppy]];
  let t = `${hd(A, cfg)}\nCondition: <b>${CEs[A.cond] || A.cond}</b> · Trend ${trendOf(A)}\n${on.map(([n, v]) => (v ? '✔ ' : '✖ ') + n).join(' · ')}\n`;
  t += A.cands.length ? 'Setups:\n' + A.cands.map((c) => `  ${c.dir > 0 ? '🟢 BUY' : '🔴 SELL'} ${esc(c.setup)} — ${c.conf}%${c.conf >= cfg.minConf ? ' ✅' : ' ⚠️'}`).join('\n') : 'কোনো setup পাওয়া যায়নি।';
  return t;
}
export function buildTBS(A, cfg) {
  const P = (x) => nn(x, cfg.dec), r = A.tbsRange, t0 = A.cands.find((c) => c.tbs);
  let t = `${hd(A, cfg)}\n🐢 <b>TBS (Turtle Body Soup)</b>\n`;
  if (r) t += `20-bar range: High ${P(r.hi)} (${r.ageH} bar আগে) · Low ${P(r.lo)} (${r.ageL} bar আগে)\n`;
  t += t0 ? `✅ ${t0.dir > 0 ? '🟢 BUY' : '🔴 SELL'} TBS সক্রিয় — confidence ${t0.conf}%${t0.conf >= cfg.minConf ? ' ✅' : ' ⚠️'}\nপুরোনো ${t0.dir > 0 ? 'Low' : 'High'} ${P(t0.level)} · Range target ${P(t0.target)}` : '⏳ এখন TBS নেই — range-এর বাইরে body close করে ফিরে এলে signal আসবে।';
  return t;
}
export function buildPlan(A, cfg) {
  const P = (x) => nn(x, cfg.dec), pl = A.plan, b = A.best;
  if (!pl) return `${hd(A, cfg)}\n⏸ কোনো ট্রেড প্ল্যান নেই (WAIT)`;
  return `${hd(A, cfg)}\n${pl.dir > 0 ? '🟢 BUY' : '🔴 SELL'} ${esc(b.setup)} · ${b.conf}%${b.conf >= cfg.minConf ? ' ✅' : ' ⚠️ (&lt;' + cfg.minConf + '%, পাঠানো হবে না)'} · লট ${cfg.lots}\n📍 Entry: ${P(pl.entry)} · Retest ${P(pl.retLo)} – ${P(pl.retHi)}\n🔴 SL: ${P(pl.sl)}\n🟢 TP1 ${P(pl.tps[0])} · TP2 ${P(pl.tps[1])} · TP3 ${P(pl.tps[2])}${pl.tbs ? `\n🏁 Range target: ${P(pl.tbs.target)}` : ''}`;
}


/* ---------- probability views ---------- */
const pc = (x) => Math.round(x * 100) + '%';
const sgR = (x) => (x >= 0 ? '+' : '') + x.toFixed(2) + 'R';
function probBlock(A, cfg, pp) {
  const P = A.prob; let t = `📐 <b>Probability</b> (model est., next ${P.H * 5} min)\n`;
  t += `    ↑ <b>${pc(P.pUp)}</b> / ↓ <b>${pc(P.pDown)}</b> · Regime ${P.regime} (VR ${n(P.vr, 2)}, H ${n(P.hurst, 2)})${P.squeeze ? ' · 🗜 squeeze' : ''}\n`;
  if (pp) {
    t += `    SL-এর আগে: ${pp.tps.map((x) => `TP${x.k} ${pc(x.p)}`).join(' · ')}\n    EV: ${pp.tps.map((x) => `TP${x.k} ${sgR(x.ev)}`).join(' · ')} · Kelly(TP1) ${pc(pp.tps[0].kelly)}\n`;
    const b = pp.tps[0].bayes; if (b && b.n > 0) t += `    Bayes ${A.setupKey}: ${pc(b.pBayes)} (n=${b.n}) → blended TP1 ${pc(b.p)}\n`;
  }
  return t;
}
export function buildProb(A, cfg) {
  const P = A.prob, d = (x) => nn(x, cfg.dec);
  let t = `${cfg.emoji} <b>${cfg.sym}</b> • ${d(A.px)}${staleNote(A)}\n📐 ↑ <b>${pc(P.pUp)}</b> / ↓ <b>${pc(P.pDown)}</b> (next ${P.H * 5} min)\n`;
  t += `Regime: <b>${P.regime}</b> · VR ${n(P.vr, 2)} (z ${n(P.vrZ, 1)}) · Hurst ${n(P.hurst, 2)}\nσ/bar ${n(P.sigma * 100, 3)}% · σ short/long ${n(P.sigRatio, 2)}${P.squeeze ? ' 🗜 squeeze' : ''} · drift z ${n(P.z, 1)}\nMarkov P(next ↑) ${pc(P.markov.pUp)}\n`;
  for (const [nm, pp] of [['🟢 BUY ', A.probBuy], ['🔴 SELL', A.probSell]]) t += `${nm}: ${pp.tps.map((x) => `TP${x.k} ${pc(x.p)}`).join(' · ')} · EV(TP1) ${sgR(pp.tps[0].ev)}\n`;
  t += '<i>SL=entry-র ' + cfg.slPct + '%; শতাংশ = SL-এর আগে TP ছোঁয়ার সম্ভাবনা (মডেল অনুমান)</i>';
  if (A.prepare) t += '\n' + buildPrepareLines(A, cfg, A.prepare);
  return t;
}
export function buildPrepareLines(A, cfg, pr) {
  const d = (x) => nn(x, cfg.dec);
  return `⏳ <b>PREPARE ${pr.dir > 0 ? '🟢 BUY' : '🔴 SELL'}</b> (এখনো trigger হয়নি)\n   Trigger: ${pr.dir > 0 ? 'উপরে' : 'নিচে'} <b>${d(pr.trigger)}</b> · SL ${d(pr.sl)}\n   ${pr.tps.map((x, k) => `TP${k + 1} ${d(x)} (${pc(pr.pp.tps[k].p)})`).join(' · ')}\n   দিক-সম্ভাবনা ${pc(pr.dirProb)} · squeeze/range থেকে breakout-এর প্রস্তুতি`;
}
export function buildPrepare(A, cfg, pr) {
  return `${cfg.emoji} <b>${cfg.sym}</b> • ${nn(A.px, cfg.dec)} • ${bdt(A.t).date}, ${bdt(A.t).time} BDT\n` + buildPrepareLines(A, cfg, pr) + `\n<i>Educational use only — not financial advice.</i>`;
}
export function buildStats(sym, st) {
  const keys = Object.keys(st || {}); if (!keys.length) return `<b>${sym}</b>: এখনো কোনো সম্পূর্ণ signal নেই (win = SL-এর আগে TP1)`;
  return `<b>${sym}</b>\n` + keys.map((k) => { const x = st[k], n_ = x.w + x.l, pb = (x.w + 2) / (n_ + 4); return `  ${k}: ${pc(pb)} (W${x.w}/L${x.l}${x.n ? ', Brier ' + (x.brier / x.n).toFixed(2) : ''})`; }).join('\n');
}
