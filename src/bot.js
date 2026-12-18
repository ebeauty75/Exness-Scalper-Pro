/* Telegram bot commands (webhook). */
import { analyze } from './engine.js';
import { getCandles, getDXY, getNews } from './data.js';
import { buildMessage, buildSummary, buildTrend, buildLevels, buildNews, buildPrice, buildBuyers, buildFlow, buildZones, buildHHLL, buildSR, buildDXY, buildCondition, buildTBS, buildPlan, buildProb, buildStats, bdt } from './format.js';
import { detectPrepare } from './prob.js';
import { getStats } from './track.js';
import { cfgFor, loadCfg, tg, tgApi, hookSecret, ensureBotName, SYMS } from './config.js';

export const COMMANDS = [
  ['start', 'বট চালু / পরিচিতি'], ['help', 'সব কমান্ডের তালিকা'],
  ['summary', 'XAU + BTC সংক্ষিপ্ত সারাংশ'], ['trend', 'Trend ও Market Condition'], ['condition', 'Range/Breakout/Pullback/Reversal/TBS/Choppy অবস্থা'],
  ['signal', 'এখনকার পূর্ণ analysis (দুটো symbol)'], ['prob', 'Direction ও TP-আগে-SL probability (গণিত মডেল)'], ['stats', 'Setup-ভিত্তিক Bayesian win-rate'], ['plan', 'Entry, SL, TP1-3 প্ল্যান'], ['xau', 'XAUUSDc পূর্ণ analysis'], ['btc', 'BTCUSDc পূর্ণ analysis'], ['price', 'দাম + trend + zone'],
  ['buyers', 'Buyers % / Sellers % ও pressure'], ['flow', 'Volume Delta, CVD, POC, Footprint'], ['zones', 'Premium / Equilibrium / Discount'], ['levels', 'S/R, Zones, HH/LL একসাথে'],
  ['hhll', 'HH / LL ও swing structure'], ['sr', 'Strong Support / Resistance'], ['tbs', 'Turtle Body Soup (TBS) অবস্থা'], ['dxy', 'DXY ও High-impact news'], ['news', 'USD High-impact news তালিকা'],
  ['history', 'শেষ পাঠানো signal-গুলো'], ['session', 'Asia/London/New York session (BDT)'], ['time', 'এখনকার সময় (12-hour BDT) ও বাজার অবস্থা'],
  ['dashboard', 'Live Analytics লিংক'], ['deshboard', 'Live Analytics লিংক (/dashboard এর মতো)'], ['panel', 'বাটন কন্ট্রোল প্যানেল'], ['status', 'বটের অবস্থা'], ['health', 'ডেটা সোর্স/KV/webhook পরীক্ষা'], ['settings', 'বর্তমান সেটিংস'],
  ['minconf', 'Min confidence দেখুন/বদলান (/minconf 60)'], ['lots', 'লট সাইজ (/lots xau 0.5)'], ['sl', 'SL % (/sl 0.6)'], ['mute', 'অটো signal সাময়িক বন্ধ (/mute 60)'], ['unmute', 'অটো signal আবার চালু'], ['ping', 'বট জীবিত কিনা'],
];
const ALIAS = { deshboard: 'dashboard', dash: 'dashboard', analytics: 'dashboard', gold: 'xau', xauusd: 'xau', xauusdc: 'xau', bitcoin: 'btc', btcusd: 'btc', btcusdc: 'btc', analysis: 'signal', probability: 'prob', probs: 'prob', prepare: 'prob', math: 'prob', winrate: 'stats', bayes: 'stats', sum: 'summary', level: 'levels',
  pressure: 'buyers', buyer: 'buyers', seller: 'buyers', delta: 'flow', volume: 'flow', poc: 'flow', footprint: 'flow', premium: 'zones', discount: 'zones', pd: 'zones', zone: 'zones', hh: 'hhll', ll: 'hhll', structure: 'hhll',
  support: 'sr', resistance: 'sr', market: 'condition', conditions: 'condition', entry: 'plan', tp: 'plan', turtle: 'tbs', log: 'history', signals: 'history', sessions: 'session', clock: 'time', setting: 'settings', config: 'settings', confidence: 'minconf', lot: 'lots', stoploss: 'sl', pause: 'mute', resume: 'unmute', alerts: 'status', check: 'health', test: 'ping' };
const VIEWS = { price: ['💲 PRICE', buildPrice], buyers: ['⚖️ BUYERS vs SELLERS', buildBuyers], flow: ['🌊 ORDER FLOW', buildFlow], zones: ['🎯 ZONES', buildZones], hhll: ['📐 HH / LL', buildHHLL], sr: ['🧱 SUPPORT / RESISTANCE', buildSR], dxy: ['💵 DXY & NEWS', buildDXY], condition: ['🧭 CONDITION', buildCondition], tbs: ['🐢 TBS', buildTBS], prob: ['📐 PROBABILITY', buildProb], plan: ['📝 PLAN', buildPlan] };
const h12 = (utcH, utcM = 0) => { const bd = (utcH + 6) % 24; return `${String((bd + 11) % 12 + 1).padStart(2, '0')}:${String(utcM).padStart(2, '0')} ${bd >= 12 ? 'PM' : 'AM'}`; };
const SESS = [['🇯🇵 Asia (Tokyo)', 0, 9], ['🇬🇧 London', 8, 17], ['🇺🇸 New York', 13, 22]];
const xauOpen = (d) => { const w = d.getUTCDay(), h = d.getUTCHours(); return (w >= 1 && w <= 4) || (w === 5 && h < 22) || (w === 0 && h >= 22); };

const allowedIds = (env) => [env.TELEGRAM_CHAT_ID, ...String(env.ALLOWED_CHAT_IDS || '').split(',')].map((x) => String(x || '').trim()).filter(Boolean);

async function liveA(sym, env) {
  const cfg = await loadCfg(sym, env), { c5, c1, src } = await getCandles(sym, env), [dxy, news] = await Promise.all([getDXY(env), getNews(env)]);
  const A = analyze({ c5, c1, dxy, news, cfg, stats: await getStats(env, sym) });
  A.prepare = detectPrepare(A, cfg, Number(env.PREP_MIN_PROB ?? 58));
  return { A, cfg, src };
}
const GROUPS = [['📊 বিশ্লেষণ', ['summary', 'trend', 'condition', 'signal', 'prob', 'stats', 'plan', 'xau', 'btc', 'price']], ['🌊 Order Flow ও Levels', ['buyers', 'flow', 'zones', 'levels', 'hhll', 'sr', 'tbs']], ['📰 নিউজ ও সময়', ['dxy', 'news', 'session', 'time', 'history']], ['⚙️ নিয়ন্ত্রণ', ['panel', 'dashboard', 'deshboard', 'status', 'health', 'settings', 'minconf', 'lots', 'sl', 'mute', 'unmute', 'ping']]];
const HELP = `🤖 <b>exness-scalper-pro</b>\nXAUUSDc ও BTCUSDc • M5 • Confidence ≥ 50% signal\n\n` + GROUPS.map(([g, cs]) => `<b>${g}</b>\n` + cs.map((c) => `/${c} — ${COMMANDS.find((x) => x[0] === c)[1]}`).join('\n')).join('\n\n') + `\n\n<i>উদাহরণ: /summary xau · /levels btc · /mute 60</i>`;

export async function handleUpdate(update, env, origin, deps = {}) {
  let m = update.message || update.edited_message;
  const cq = update.callback_query;
  if (cq && cq.data && cq.data.startsWith('c:') && cq.message) {            // panel button pressed
    m = { chat: cq.message.chat, from: cq.from, text: '/' + cq.data.slice(2) };
    if (!deps.send) tgApi(env, 'answerCallbackQuery', { callback_query_id: cq.id });
  }
  if (!m || !m.text) return;
  const chat = m.chat.id, uid = m.from && m.from.id, getA = deps.getA || ((s) => liveA(s, env)), send = deps.send || ((t, extra) => tg(env, t, chat, extra));
  const al = allowedIds(env);
  if (!al.includes(String(chat)) && !al.includes(String(uid))) return send(`⛔ এই chat অনুমোদিত নয়।\nআপনার chat id: <code>${chat}</code>\nএটি Worker-এর <code>TELEGRAM_CHAT_ID</code> বা <code>ALLOWED_CHAT_IDS</code>-এ যোগ করুন।`);
  const [raw, ...args] = m.text.trim().split(/\s+/);
  if (!raw.startsWith('/')) return send('কমান্ড লিখুন — যেমন /summary। সব কমান্ড: /help');
  let cmd = raw.slice(1).toLowerCase().replace(/@.*$/, ''); cmd = ALIAS[cmd] || cmd;
  const arg = (args[0] || '').toLowerCase(), pick = /^(xau|gold)/.test(arg) ? ['XAUUSDc'] : /^(btc|bitcoin)/.test(arg) ? ['BTCUSDc'] : Object.keys(SYMS);
  const many = async (fmt) => {
    const rs = await Promise.allSettled(pick.map((s) => getA(s)));
    const parts = rs.map((r, k) => (r.status === 'fulfilled' ? fmt(r.value.A, r.value.cfg) : `${SYMS[pick[k]].emoji} <b>${pick[k]}</b> — ⚠️ ডেটা আনা যায়নি (${String(r.reason && r.reason.message || r.reason).replace(/[<>&]/g, '')})`));
    return parts;
  };
  const hdr = `⏰ ${bdt(Date.now()).date}, ${bdt(Date.now()).h12} BDT`;
  try {
    if (!deps.send) tgApi(env, 'sendChatAction', { chat_id: chat, action: 'typing' });
    switch (cmd) {
      case 'start': case 'help': return send(HELP);
      case 'summary': return send(`📋 <b>SUMMARY</b> • ${hdr}\n──────────────────\n` + (await many(buildSummary)).join('\n──────────────────\n'));
      case 'trend': return send(`📈 <b>TREND</b> • ${hdr}\n──────────────────\n` + (await many(buildTrend)).join('\n──────────────────\n'));
      case 'levels': return send(`🎯 <b>LEVELS</b> • ${hdr}\n──────────────────\n` + (await many(buildLevels)).join('\n──────────────────\n'));
      case 'xau': case 'btc': case 'signal': {
        const ps = cmd === 'xau' ? ['XAUUSDc'] : cmd === 'btc' ? ['BTCUSDc'] : pick;
        for (const s of ps) { try { const { A, cfg } = await getA(s); await send(buildMessage(A, cfg, { botName: env.BOT_NAME || 'exness-scalper-pro', preview: true })); } catch (e) { await send(`${SYMS[s].emoji} <b>${s}</b> — ⚠️ ${String(e.message).replace(/[<>&]/g, '')}`); } }
        return;
      }
      case 'news': { const list = deps.news !== undefined ? deps.news : await getNews(env); return send(buildNews(list, null)); }
      case 'dashboard': {
        if (!env.DASH_KEY) return send('⚠️ DASH_KEY secret সেট নেই — <code>wrangler secret put DASH_KEY</code> দিন।');
        const url = `${origin}/analytics?key=${encodeURIComponent(env.DASH_KEY)}`;
        return send(`📊 <b>Live Analytics</b>\n${url}\n\n<i>লিংকটি গোপন রাখুন (key আছে)।</i>`, { reply_markup: { inline_keyboard: [[{ text: '🥇 XAUUSDc', url }, { text: '🟠 BTCUSDc', url: url + '&sym=BTCUSDc' }]] } });
      }
      case 'status': {
        const kv = env.TV_KV; let t = `🛠 <b>Status</b> • ${hdr}\nMin confidence: ${env.MIN_CONF || 50}% · SL ${env.SL_PCT || 0.6}% · TP 1R/2R/3R\nCron: প্রতি 5 মিনিট (XAU: Mon–Fri, BTC: 24/7)\n`;
        for (const s of Object.keys(SYMS)) {
          const last = kv ? await kv.get(`last:${s}`, 'json') : null, sig = kv ? await kv.get(`sig:${s}`, 'json') : null;
          t += `\n${SYMS[s].emoji} <b>${s}</b> (লট ${(await loadCfg(s, env)).lots})\n  শেষ analysis: ${last ? `${last.cond} · ${last.conf == null ? 'no setup' : last.conf + '%'}` : '—'}\n  শেষ signal: ${sig ? `${sig.dir > 0 ? 'BUY' : 'SELL'} ${sig.setup} @ ${sig.px.toFixed(2)} (${bdt(sig.t).date}, ${bdt(sig.t).h12})` : '—'}\n`;
        }
        return send(t);
      }
      case 'stats': { const kv = env.TV_KV; let t = '📚 <b>Bayesian win-rate</b> (win = SL-এর আগে TP1; paper tracking)\n'; for (const sy of pick) t += '\n' + buildStats(sy, kv ? await getStats(env, sy) : {}); return send(t + '\n\n<i>prior 50% (Beta 2,2); sample বাড়লে model-এর সাথে blend-এর ওজন বাড়ে</i>'); }
      case 'price': case 'buyers': case 'flow': case 'zones': case 'hhll': case 'sr': case 'dxy': case 'condition': case 'tbs': case 'plan': case 'prob': {
        const [title, fmt] = VIEWS[cmd]; return send(`${title} • ${hdr}\n──────────────────\n` + (await many(fmt)).join('\n──────────────────\n'));
      }
      case 'panel': {
        const b = (t, c) => ({ text: t, callback_data: 'c:' + c }), kb = [[b('📋 Summary', 'summary'), b('📈 Trend', 'trend')], [b('🥇 XAU', 'xau'), b('🟠 BTC', 'btc')], [b('⚖️ Buyers', 'buyers'), b('🌊 Flow', 'flow')], [b('🎯 Levels', 'levels'), b('🧭 Condition', 'condition')], [b('🐢 TBS', 'tbs'), b('📝 Plan', 'plan')], [b('💵 DXY', 'dxy'), b('📰 News', 'news')], [b('🌍 Session', 'session'), b('🧾 History', 'history')], [b('🩺 Health', 'health'), b('⚙️ Settings', 'settings')], [b('🔕 Mute 1h', 'mute'), b('🔔 Unmute', 'unmute')]];
        if (env.DASH_KEY) kb.unshift([{ text: '📊 Live Analytics', url: `${origin}/analytics?key=${encodeURIComponent(env.DASH_KEY)}` }]);
        return send(`🎛 <b>Control Panel</b> • ${hdr}\nনিচের বাটন চাপুন:`, { reply_markup: { inline_keyboard: kb } });
      }
      case 'ping': return send(`🏓 pong • ${hdr}`);
      case 'time': {
        const d = new Date(), b = bdt(d.getTime());
        return send(`🕒 <b>${b.h12}</b> BDT • ${b.date}\n🥇 XAUUSDc: ${xauOpen(d) ? '🟢 বাজার খোলা' : '🔴 বাজার বন্ধ (Fri 04:00 AM – Mon 04:00 AM BDT)'}\n🟠 BTCUSDc: 🟢 24/7 খোলা`);
      }
      case 'session': {
        const d = new Date(), hr = d.getUTCHours() + d.getUTCMinutes() / 60;
        const lines = SESS.map(([n, a, e]) => `${hr >= a && hr < e ? '🟢' : '⚪'} ${n}: ${h12(a)} – ${h12(e)}`);
        const ov = hr >= 13 && hr < 17 ? '\n🔥 London–New York overlap চলছে (সবচেয়ে বেশি volatility)' : '';
        return send(`🌍 <b>Trading Sessions</b> (BDT) • ${hdr}\n${lines.join('\n')}\nOverlap: ${h12(13)} – ${h12(17)}${ov}`);
      }
      case 'history': {
        const kv = env.TV_KV; if (!kv) return send('KV নেই'); let t = `🧾 <b>শেষ signal</b> (BDT)\n`, n = 0;
        for (const s of pick) { const l = (await kv.get(`log:${s}`, 'json')) || []; t += `\n${SYMS[s].emoji} <b>${s}</b>\n`; if (!l.length) t += '  — এখনো কোনো signal পাঠানো হয়নি\n'; l.slice(0, 5).forEach((x) => { n++; t += `  ${x.dir > 0 ? '🟢 BUY' : '🔴 SELL'} ${x.setup.replace(/[<>&]/g, '')} · ${x.conf}% @ ${Number(x.px).toFixed(2)} — ${bdt(x.t).date}, ${bdt(x.t).h12}\n`; }); }
        return send(t);
      }
      case 'settings': {
        const kv = env.TV_KV; if (kv && arg === 'reset') { await kv.delete('cfg'); await send('♻️ সেটিংস ডিফল্টে ফেরত গেছে।'); }
        const cx = await loadCfg('XAUUSDc', env), cb = await loadCfg('BTCUSDc', env), mu = kv ? Number(await kv.get('mute')) || 0 : 0;
        return send(`⚙️ <b>Settings</b>\nMin confidence: <b>${cx.minConf}%</b>\nSL: <b>${cx.slPct}%</b> · TP: 1R / 2R / 3R\nলট: 🥇 XAUUSDc <b>${cx.lots}</b> · 🟠 BTCUSDc <b>${cb.lots}</b>\nCooldown: ${env.COOLDOWN_MIN || 30} মিনিট · TF: M5\nঅটো signal: ${mu > Date.now() ? `🔕 বন্ধ (${bdt(mu).h12} BDT পর্যন্ত)` : '🔔 চালু'}\n\n<i>বদলাতে: /minconf 60 · /lots xau 0.3 · /sl 0.5 · /settings reset</i>`);
      }
      case 'minconf': case 'lots': case 'sl': {
        const kv = env.TV_KV; if (!kv) return send('KV নেই'); const o = (await kv.get('cfg', 'json')) || {}; o.lots = o.lots || {};
        if (cmd === 'minconf') { if (!args.length) return send(`🎯 Min confidence: <b>${(await loadCfg('XAUUSDc', env)).minConf}%</b>\nবদলাতে: /minconf 60 (30–95)`); const v = Number(args[0]); if (!(v >= 30 && v <= 95)) return send('⚠️ 30 থেকে 95 এর মধ্যে সংখ্যা দিন। যেমন /minconf 60'); o.minConf = v; await kv.put('cfg', JSON.stringify(o)); return send(`✅ Min confidence এখন <b>${v}%</b>`); }
        if (cmd === 'sl') { if (!args.length) return send(`🔴 SL: <b>${(await loadCfg('XAUUSDc', env)).slPct}%</b>\nবদলাতে: /sl 0.5 (0.1–2)`); const v = Number(args[0]); if (!(v >= 0.1 && v <= 2)) return send('⚠️ 0.1 থেকে 2 এর মধ্যে দিন। যেমন /sl 0.5'); o.slPct = v; await kv.put('cfg', JSON.stringify(o)); return send(`✅ SL এখন entry-র <b>${v}%</b>`); }
        const sy = /^(xau|gold)/.test(arg) ? 'XAUUSDc' : /^(btc|bitcoin)/.test(arg) ? 'BTCUSDc' : null, v = Number(args[1]);
        if (!sy || !(v >= 0.01 && v <= 100)) return send(`🎚 লট: 🥇 ${(await loadCfg('XAUUSDc', env)).lots} · 🟠 ${(await loadCfg('BTCUSDc', env)).lots}\nবদলাতে: /lots xau 0.3 বা /lots btc 1`);
        o.lots[sy] = v; await kv.put('cfg', JSON.stringify(o)); return send(`✅ ${SYMS[sy].emoji} ${sy} লট এখন <b>${v}</b>`);
      }
      case 'mute': {
        const kv = env.TV_KV; if (!kv) return send('KV নেই'); if (arg === 'off') { await kv.delete('mute'); return send('🔔 অটো signal চালু।'); }
        const mm = /^(\d+(?:\.\d+)?)(h|m)?$/.exec(arg || '60'); if (!mm) return send('⚠️ যেমন: /mute 60 (মিনিট) বা /mute 2h'); const mins = Math.min(Number(mm[1]) * (mm[2] === 'h' ? 60 : 1), 1440);
        if (!(mins >= 1)) return send('⚠️ সময় ১ মিনিট বা বেশি দিন।'); const until = Date.now() + mins * 60000; await kv.put('mute', String(until), { expirationTtl: Math.max(60, Math.ceil(mins * 60)) });
        return send(`🔕 অটো signal বন্ধ — <b>${bdt(until).h12} BDT</b> পর্যন্ত (${mins} মিনিট)। চালু করতে /unmute`);
      }
      case 'unmute': { const kv = env.TV_KV; if (kv) await kv.delete('mute'); return send('🔔 অটো signal চালু।'); }
      case 'health': {
        const lines = [], t0 = Date.now();
        for (const s of Object.keys(SYMS)) { try { const { c5, src } = await getCandles(s, env), age = Math.round((Date.now() - c5[c5.length - 1].t) / 60000); lines.push(`${age > 25 ? '🟡' : '✅'} ${s}: ${c5.length} bars · শেষ candle ${age} মিনিট আগে${age > 25 ? ' (বাজার বন্ধ?)' : ''}\n   ${src.replace(/[<>&]/g, '')}`); } catch (e) { lines.push(`❌ ${s}: ${String(e.message).replace(/[<>&]/g, '')}`); } }
        lines.push((await getDXY(env)) ? '✅ DXY data' : '🟡 DXY data নেই'); lines.push((await getNews(env)) ? '✅ News calendar' : '🟡 News calendar নেই');
        try { await env.TV_KV.put('health', String(Date.now()), { expirationTtl: 60 }); lines.push('✅ KV (TV_KV) read/write'); } catch (e) { lines.push('❌ KV: ' + String(e.message).replace(/[<>&]/g, '')); }
        const wi = await tgApi(env, 'getWebhookInfo'); lines.push(wi.result && wi.result.url ? `✅ Webhook সেট${wi.result.last_error_message ? ' · ⚠️ ' + String(wi.result.last_error_message).replace(/[<>&]/g, '') : ''} · pending ${wi.result.pending_update_count}` : '❌ Webhook সেট নেই (/setup খুলুন)');
        return send(`🩺 <b>Health</b> • ${hdr}\n${lines.join('\n')}\n⏱ ${Date.now() - t0} ms`);
      }
      default: return send(`❓ অজানা কমান্ড: ${raw.replace(/[<>&]/g, '')}\n\n${HELP}`);
    }
  } catch (e) { console.error(JSON.stringify({ evt: 'cmd-error', cmd, msg: e.message })); return send('⚠️ ত্রুটি: ' + String(e.message).replace(/[<>&]/g, '')).catch(() => {}); }
}

/* one-time setup: bot name, description, command menu, webhook */
export async function setupBot(env, origin) {
  const secret = await hookSecret(env), out = {};
  out.name = await ensureBotName(env, true);
  out.commands = await tgApi(env, 'setMyCommands', { commands: COMMANDS.map(([command, description]) => ({ command, description })) });
  out.description = await tgApi(env, 'setMyDescription', { description: 'exness-scalper-pro — XAUUSDc ও BTCUSDc এর M5 signal bot। Trend, Breakout/Pullback/Reversal/TBS, Buyers/Sellers %, S/R, Premium/Discount, HH/LL ও DXY news সহ। /help লিখুন।' });
  out.short = await tgApi(env, 'setMyShortDescription', { short_description: 'XAUUSDc & BTCUSDc M5 signals (confidence ≥ 50%)' });
  out.webhook = await tgApi(env, 'setWebhook', { url: `${origin}/telegram`, secret_token: secret, allowed_updates: ['message', 'callback_query'], max_connections: 5 });
  const info = await tgApi(env, 'getWebhookInfo');
  out.webhookInfo = info.result ? { url: info.result.url, pending: info.result.pending_update_count, last_error: info.result.last_error_message || null } : info;
  out.ok = !!(out.webhook.ok && out.commands.ok);
  return out;
}
