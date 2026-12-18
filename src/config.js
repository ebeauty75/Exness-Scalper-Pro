/* Shared config + Telegram helpers */
export const SYMS = {
  XAUUSDc: { sym: 'XAUUSDc', emoji: '🥇', dec: 2, bin: 1.0, lotsVar: 'XAU_LOTS' },
  BTCUSDc: { sym: 'BTCUSDc', emoji: '🟠', dec: 2, bin: 25, lotsVar: 'BTC_LOTS' },
};
export const cfgFor = (sym, env) => ({
  ...SYMS[sym], lots: env[SYMS[sym].lotsVar] || (sym === 'XAUUSDc' ? '0.5' : '1'), minConf: Number(env.MIN_CONF || 50),
  slPct: Number(env.SL_PCT || 0.6), pivotK: Number(env.PIVOT_K || 2), tpR: String(env.TP_R || '1,2,3').split(',').map(Number),
});

/* KV write কখনও throw করে না: দিনের সীমা / 429 হলে শুধু log হয়, signal বা API 500 হয় না */
export async function safePut(kv, key, value, opt) {
  if (!kv) return false;
  try { await kv.put(key, value, opt); return true; } catch (e) { console.error(JSON.stringify({ evt: 'kv-put-failed', key, msg: e.message })); return false; }
}

export async function tgApi(env, method, body = {}) {
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ ok: false, description: 'bad response ' + r.status }));
  const wait = j.parameters && j.parameters.retry_after;          // Telegram 429: একবার অপেক্ষা করে আবার পাঠায়
  if (r.status === 429 && wait <= 10 && !body._retried) { await new Promise((ok) => setTimeout(ok, wait * 1000)); return tgApi(env, method, { ...body, _retried: true }); }
  return j;
}
export async function tg(env, text, chat = env.TELEGRAM_CHAT_ID, extra = {}) {
  const j = await tgApi(env, 'sendMessage', { chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });
  if (!j.ok) throw new Error('telegram: ' + (j.description || 'send failed')); return true;
}
/* webhook secret derived from the bot token (no extra secret to manage) */
export async function hookSecret(env) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(env.TELEGRAM_BOT_TOKEN) + ':exness-scalper-pro'));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 48);
}
export async function ensureBotName(env, force = false) {
  const name = (env.BOT_NAME || 'exness-scalper-pro').slice(0, 64);
  if (!env.TELEGRAM_BOT_TOKEN) return { ok: false, description: 'TELEGRAM_BOT_TOKEN not set' };
  if (!force && env.TV_KV && (await env.TV_KV.get('botname')) === name) return { ok: true, name, cached: true };
  const j = await tgApi(env, 'setMyName', { name });
  if (j.ok && env.TV_KV) await safePut(env.TV_KV, 'botname', name);
  return { ok: !!j.ok, name, description: j.description || '' };
}

/* runtime overrides set from Telegram (/minconf /lots /sl) are stored in KV key "cfg" */
export async function loadCfg(sym, env) {
  const c = cfgFor(sym, env);
  try { const o = env.TV_KV && await env.TV_KV.get('cfg', 'json'); if (o) { if (o.minConf) c.minConf = o.minConf; if (o.slPct) c.slPct = o.slPct; if (o.lots && o.lots[sym]) c.lots = String(o.lots[sym]); } } catch (e) {}
  return c;
}
export async function muteUntil(env) { try { return Number(env.TV_KV && await env.TV_KV.get('mute')) || 0; } catch (e) { return 0; } }
