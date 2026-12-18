import { analyze } from '../src/engine.js';
import { handleUpdate, setupBot, COMMANDS } from '../src/bot.js';
import worker from '../src/index.js';
import { hookSecret, cfgFor } from '../src/config.js';

let s = 5; const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
const mk = (base) => { const C = []; let p = base; const t0 = Date.now() - 300 * 300000 - 20000; t0; for (let i = 0; i < 300; i++) { const o = p, c = o + (i < 150 ? .05 : i < 298 ? 0 : 2.2) * base / 3600 + (rnd() - .5) * 1.4 * base / 3600, h = Math.max(o, c) + rnd() * .8, l = Math.min(o, c) - rnd() * .8, v = 100 + rnd() * 50; C.push({ t: Math.floor(t0 / 300000) * 300000 + i * 300000, o, h, l, c, v, bv: v * (c >= o ? .6 : .4) }); p = c; } return C; };
const kvm = new Map(); const TV_KV = { get: async (k, t) => (kvm.has(k) ? (t === 'json' ? JSON.parse(kvm.get(k)) : kvm.get(k)) : null), put: async (k, v) => void kvm.set(k, v), delete: async (k) => void kvm.delete(k) };
const env = { TV_KV, TELEGRAM_BOT_TOKEN: '123:ABC', TELEGRAM_CHAT_ID: '555', DASH_KEY: 'k3y', BOT_NAME: 'exness-scalper-pro' };
const news = [{ title: 'Non-Farm <Employment>', ts: Date.now() + 3 * 3600000, forecast: '150K', previous: '140K' }];
const getA = async (sym) => { const cfg = cfgFor(sym, env), C = mk(sym === 'XAUUSDc' ? 3600 : 95000); return { cfg, src: 't', A: analyze({ c5: C, c1: [], dxy: { price: 104, chgPct: -.1, trend: -1 }, news, cfg, now: C[299].t + 305000 }) }; };
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const upd = (text, chat = 555) => ({ update_id: 1, message: { chat: { id: chat }, from: { id: chat }, text } });
const run = async (text, chat) => { const out = []; await handleUpdate(upd(text, chat), env, 'https://exness-scalper-pro.x.workers.dev', { getA, news, send: async (t, e) => out.push({ t, e }) }); return out; };
const safe = (t) => !/<(?!\/?(b|i|code)>)/.test(t) && t.length < 4096 && !/undefined|NaN/.test(t);

for (const c of ['/start', '/help', '/summary', '/summary xau', '/trend', '/levels btc', '/signal', '/xau', '/btc', '/news', '/prob', '/stats', '/price', '/buyers', '/flow', '/zones', '/hhll', '/sr', '/dxy', '/condition', '/tbs', '/plan', '/history', '/session', '/time', '/settings', '/ping', '/minconf', '/lots', '/sl', '/mute', '/unmute', '/delta', '/pause', '/panel', '/dashboard', '/deshboard', '/summary@exness_scalper_pro_bot', '/nope', 'hello']) {
  const o = await run(c); ok(o.length >= 1 && o.every((x) => safe(x.t)), `${c} → ${o.length} msg(s), HTML-safe`);
}
let o = await run('/summary'); ok(o[0].t.includes('XAUUSDc') && o[0].t.includes('BTCUSDc'), '/summary has both symbols'); console.log(o[0].t.replace(/<[^>]+>/g, ''));
o = await run('/dashboard'); ok(o[0].t.includes('/analytics?key=k3y') && o[0].e.reply_markup.inline_keyboard[0].length === 2, '/dashboard link + buttons');
o = await run('/deshboard'); ok(o[0].t.includes('Live Analytics'), '/deshboard typo alias works (as in your screenshot)');
o = await run('/start', 999); ok(o[0].t.includes('999') && o[0].t.includes('TELEGRAM_CHAT_ID'), 'unauthorized chat gets its chat-id hint');
ok(COMMANDS.length >= 30 && new Set(COMMANDS.map((c) => c[0])).size === COMMANDS.length, `command menu has ${COMMANDS.length} unique entries`);
o = await run('/minconf 60'); ok(JSON.parse(kvm.get('cfg')).minConf === 60 && o[0].t.includes('60%'), '/minconf 60 saved');
o = await run('/minconf 5'); ok(o[0].t.includes('⚠️'), '/minconf rejects out-of-range');
o = await run('/lots xau 0.3'); ok(JSON.parse(kvm.get('cfg')).lots.XAUUSDc === 0.3, '/lots xau 0.3 saved');
o = await run('/sl 0.5'); ok(JSON.parse(kvm.get('cfg')).slPct === 0.5, '/sl 0.5 saved');
const { loadCfg, muteUntil } = await import('../src/config.js'); const lc = await loadCfg('XAUUSDc', env); ok(lc.minConf === 60 && lc.slPct === 0.5 && lc.lots === '0.3', 'loadCfg applies overrides');
o = await run('/mute 2h'); ok((await muteUntil(env)) > Date.now() + 119 * 60000, '/mute 2h sets KV mute'); o = await run('/settings'); ok(o[0].t.includes('বন্ধ'), '/settings shows muted');
o = await run('/unmute'); ok((await muteUntil(env)) === 0, '/unmute clears'); o = await run('/settings reset'); ok(!kvm.has('cfg'), '/settings reset clears overrides');
o = await run('/time'); ok(/\d\d:\d\d (AM|PM) BDT/.test(o[0].t.replace(/<[^>]+>/g, '')), '/time is 12-hour'); o = await run('/session'); ok(o[0].t.includes('London') && /(AM|PM)/.test(o[0].t) && !/\b(1[3-9]|2[0-3]):\d\d\b/.test(o[0].t), '/session 12-hour');
o = await run('/help'); ok(COMMANDS.filter((c) => !['start', 'help'].includes(c[0])).every((c) => o[0].t.includes('/' + c[0] + ' ')) && o[0].t.length < 4096, '/help lists every command');
o = await run('/plan'); console.log(o[0].t.replace(/<[^>]+>/g, '')); o = await run('/flow xau'); console.log(o[0].t.replace(/<[^>]+>/g, ''));

// webhook route + setup, with mocked Telegram API
const calls = []; globalThis.fetch = async (url, init) => { calls.push({ url: String(url), body: init && init.body ? JSON.parse(init.body) : null }); return new Response(JSON.stringify({ ok: true, result: { url: 'https://x/telegram', pending_update_count: 0 } })); };
{ const o2 = await run('/health'); ok(o2[0].t.includes('Health') && safe(o2[0].t), '/health runs (mocked network)'); }
o = await run('/panel'); ok(o[0].e.reply_markup.inline_keyboard.flat().filter((x) => x.callback_data).every((x) => /^c:[a-z]+$/.test(x.callback_data)) && o[0].e.reply_markup.inline_keyboard[0][0].url.includes('/analytics?key=k3y'), '/panel buttons + dashboard url');
{ const out = []; await handleUpdate({ update_id: 2, callback_query: { id: 'q1', data: 'c:summary', from: { id: 555 }, message: { chat: { id: 555 } } } }, env, 'https://x', { getA, send: async (t) => out.push(t) }); ok(out.length === 1 && out[0].includes('SUMMARY'), 'panel button press (callback) runs /summary'); }
{ const out = []; await handleUpdate({ update_id: 3, callback_query: { id: 'q2', data: 'c:summary', from: { id: 999 }, message: { chat: { id: 999 } } } }, env, 'https://x', { getA, send: async (t) => out.push(t) }); ok(out[0].includes('অনুমোদিত নয়'), 'callback from unauthorized chat blocked'); }
o = await run('/deshboard'); ok(o[0].t.includes('Live Analytics'), '/deshboard works');
const sec = await hookSecret(env), jobs = [], ctx = { waitUntil: (p) => jobs.push(p) };
const post = (h, b) => new Request('https://exness-scalper-pro.x.workers.dev/telegram', { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) });
let r = await worker.fetch(post({}, upd('/help')), env, ctx); ok(r.status === 401, 'webhook rejects missing secret (401)');
r = await worker.fetch(post({ 'x-telegram-bot-api-secret-token': 'wrong' }, upd('/help')), env, ctx); ok(r.status === 401, 'webhook rejects wrong secret (401)');
r = await worker.fetch(post({ 'x-telegram-bot-api-secret-token': sec }, upd('/help')), env, ctx); await Promise.all(jobs);
ok(r.status === 200 && calls.some((c) => c.url.endsWith('/sendMessage') && c.body.chat_id === 555 && c.body.text.includes('/summary')), 'webhook → /help reply sent to chat');
ok(/^[A-Za-z0-9_-]{1,256}$/.test(sec), 'secret token charset valid');
const su = await worker.fetch(new Request('https://exness-scalper-pro.x.workers.dev/setup?key=k3y'), env, ctx).then((x) => x.json());
ok(su.ok && calls.some((c) => c.url.endsWith('/setWebhook') && c.body.url === 'https://exness-scalper-pro.x.workers.dev/telegram' && c.body.secret_token === sec) && calls.some((c) => c.url.endsWith('/setMyCommands') && c.body.commands.length === COMMANDS.length), '/setup registers webhook + commands');
{ // self-healing webhook
  const { healWebhook } = await import('../src/index.js'); calls.length = 0; kvm.delete('hookok'); kvm.delete('origin');
  let h = await healWebhook(env); ok(h.skipped === 'origin unknown', 'heal: waits until origin is known');
  await worker.fetch(new Request('https://exness-scalper-pro.q.workers.dev/'), env, ctx); await Promise.all(jobs); ok(kvm.get('origin') === 'https://exness-scalper-pro.q.workers.dev', 'origin saved after first visit');
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), body: init && init.body ? JSON.parse(init.body) : null }); return new Response(JSON.stringify({ ok: true, result: { url: '', pending_update_count: 0 } })); };
  h = await healWebhook(env); ok(h.ok && calls.some((c) => c.url.endsWith('/setWebhook') && c.body.url === 'https://exness-scalper-pro.q.workers.dev/telegram'), 'heal: sets missing webhook automatically'); ok(kvm.get('hookok') === '1', 'heal: marks ok (no repeat for 1h)');
  const n = calls.length; await healWebhook(env); ok(calls.length === n, 'heal: no extra calls while ok');
}
{ const r2 = await worker.fetch(new Request('https://x.workers.dev/setup'), { ...env, DASH_KEY: undefined }, ctx); ok(r2.status === 401 && (await r2.text()).includes('DASH_KEY'), '/setup explains missing DASH_KEY'); }
process.exit(fail ? 1 : 0);
