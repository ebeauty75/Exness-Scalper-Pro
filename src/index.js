import { getCandles, getDXY, getNews, biasCandles } from './data.js';
import { getMtf } from './mtf.js';
import { analyze } from './engine.js';
import { buildMessage, buildPrepare, payload } from './format.js';
import { detectPrepare } from './prob.js';
import { getStats, addOpen, resolveOpen } from './track.js';
import { PAGE } from './analytics.js';
import { safePut, cfgFor, loadCfg, muteUntil, tg, tgApi, ensureBotName } from './config.js';
import { handleUpdate, setupBot } from './bot.js';
import { hookSecret } from './config.js';
export { ensureBotName };

async function pushLog(kv, sym, e) {
  try { const l = (await kv.get(`log:${sym}`, 'json')) || []; l.unshift(e); await safePut(kv, `log:${sym}`, JSON.stringify(l.slice(0, 20)), { expirationTtl: 7 * 86400 }); } catch (x) {}
}

/* webhook নিজে থেকে ঠিক রাখে: Worker URL একবার ব্রাউজারে খুললেই origin KV-তে জমা হয়, পরের cron run webhook সেট করে দেয় */
export async function healWebhook(env) {
  const kv = env.TV_KV; if (!kv || !env.TELEGRAM_BOT_TOKEN) return { skipped: 'no kv/token' };
  if (await kv.get('hookok')) return { skipped: 'recently ok' };
  const origin = await kv.get('origin'); if (!origin) { console.log(JSON.stringify({ evt: 'webhook', msg: 'origin unknown — Worker URL একবার ব্রাউজারে খুলুন' })); return { skipped: 'origin unknown' }; }
  const info = await tgApi(env, 'getWebhookInfo'), want = origin + '/telegram';
  if (info.result && info.result.url === want && !info.result.last_error_message) { await safePut(kv, 'hookok', '1', { expirationTtl: 3600 }); return { ok: true, already: true }; }
  const r = await setupBot(env, origin); console.log(JSON.stringify({ evt: 'webhook-setup', ok: r.ok, info: r.webhookInfo }));
  if (r.ok) await safePut(kv, 'hookok', '1', { expirationTtl: 3600 }); return r;
}
let seenOrigin = '';
const anCache = new Map();

/* secret তুলনা: দুই দিকের SHA-256 তুলনা করা হয় (দৈর্ঘ্য/টাইমিং leak কম) */
async function sameSecret(a, b) {
  const h = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))));
  const [x, y] = await Promise.all([h(a), h(b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
}

export async function run(sym, env, { send = true, force = false } = {}) {
  const cfg = await loadCfg(sym, env), now = Date.now(), kv = env.TV_KV;
  const { c5, c1, live, src } = await getCandles(sym, env);
  const lastBar = c5[c5.length - 1];
  const fast = !!live && String(env.FAST_TRIGGER ?? '1') !== '0';          // v2: decide on the FORMING 5m bar (built from 1m), not only on closed bars
  const C5 = fast ? [...c5, live] : c5;
  if (!lastBar || now - lastBar.t > 20 * 60000) return { sym, skipped: 'market closed / stale data', lastBar: lastBar && new Date(lastBar.t).toISOString() };
  const [dxy, news, mtf] = await Promise.all([getDXY(env), getNews(env), getMtf(sym, env, biasCandles, 'M5').catch(() => null)]);
  await resolveOpen(env, sym, c5);
  const stats = await getStats(env, sym);
  const A = analyze({ c5: C5, c1, dxy, news, cfg, now, stats, mtf });
  const res = { sym, live: fast, mtf: mtf ? mtf.votes : null, price: A.px, cond: A.cond, trend: A.trend, conf: A.best ? A.best.conf : null, setup: A.best ? A.best.setup : null, src };
  const dirProb = A.best ? Math.round((A.best.dir > 0 ? A.prob.pUp : A.prob.pDown) * 100) : null, probMin = Number(env.PROB_MIN ?? 52);
  res.dirProb = dirProb;
  const mtfBlock = !!(A.best && mtf && mtf.block(A.best.dir)), confOk = !!(A.best && A.best.conf >= cfg.minConf), ok = confOk && dirProb >= probMin && !mtfBlock;
  if (!ok) {
    const old = kv && await kv.get(`last:${sym}`, 'json');
    if (!old || !old.at || now - old.at >= 15 * 60000) await safePut(kv, `last:${sym}`, JSON.stringify({ ...res, at: now }), { expirationTtl: 86400 });
    /* pre-trend preparation alert (compression + probability edge, nothing triggered yet) */
    let prepared = false;
    if (send && env.PREP_ALERTS !== '0' && !(await muteUntil(env) > now)) {
      const pr = detectPrepare(A, cfg, Number(env.PREP_MIN_PROB ?? 58));
      if (pr && kv) {
        const last = await kv.get(`prep:${sym}`, 'json');
        if (!last || last.dir !== pr.dir || now - last.t > 60 * 60000) { await tg(env, buildPrepare(A, cfg, pr)); await safePut(kv, `prep:${sym}`, JSON.stringify({ dir: pr.dir, t: now }), { expirationTtl: 7200 }); prepared = true; }
      }
    }
    return { ...res, sent: false, prepared, reason: mtfBlock ? 'every higher timeframe (M15/H1/H4) opposes' : confOk ? `probability gate ${dirProb}% < ${probMin}%` : 'no signal ≥ ' + cfg.minConf + '%' };
  }
  /* de-duplicate: same direction within COOLDOWN_MIN, opposite flip within 10 min */
  if (kv && !force) {
    const prev = await kv.get(`sig:${sym}`, 'json'), cd = Number(env.COOLDOWN_MIN || 10) * 60000, flipMs = Number(env.FLIP_MIN || 5) * 60000;
    if (prev && ((prev.dir === A.best.dir && now - prev.t < cd) || (prev.dir !== A.best.dir && now - prev.t < flipMs))) return { ...res, sent: false, reason: 'cooldown' };
  }
  if (send && !force && (await muteUntil(env)) > now) return { ...res, sent: false, reason: 'muted' };
  const text = buildMessage(A, cfg, { botName: env.BOT_NAME || 'exness-scalper-pro' });
  if (send) { await tg(env, text); if (kv) { await safePut(kv, `sig:${sym}`, JSON.stringify({ dir: A.best.dir, t: now, setup: A.best.setup, px: A.px }), { expirationTtl: 86400 }); await pushLog(kv, sym, { t: now, dir: A.best.dir, setup: A.best.setup, conf: A.best.conf, px: A.px });
      await addOpen(env, sym, { t: A.t, dir: A.best.dir, entry: A.plan.entry, sl: A.plan.sl, tp1: A.plan.tps[0], key: A.setupKey, p1: A.planProb ? A.planProb.tps[0].p : 0.5 }); } }
  return { ...res, sent: send, text };
}

export default {
  async scheduled(event, env, ctx) {
    const dow = new Date(event.scheduledTime || Date.now()).getUTCDay();   // 0=Sun … 6=Sat
    ctx.waitUntil(healWebhook(env).catch((e) => console.error('healWebhook ERROR', e.message)));
    ctx.waitUntil(ensureBotName(env).catch((e) => console.error('setMyName ERROR', e.message)));
    const syms = ['BTCUSDc'];
    if (dow >= 1 && dow <= 5) syms.unshift('XAUUSDc');                    // XAUUSDc: Mon-Fri only
    for (const sym of syms) ctx.waitUntil(run(sym, env).then((r) => { const { text, ...o } = r; console.log(JSON.stringify({ evt: 'run', ...o })); }).catch((e) => console.error(JSON.stringify({ evt: 'error', sym, msg: e.message }))));
  },
  /* manual test:  /preview?sym=XAUUSDc&key=DASH_KEY[&send=1]   (needs DASH_KEY secret) */
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (env.TV_KV && u.origin !== seenOrigin && u.hostname !== 'localhost') { seenOrigin = u.origin; try { const w = safePut(env.TV_KV, 'origin', u.origin); ctx && ctx.waitUntil ? ctx.waitUntil(w) : await w; } catch (e) {} }
    /* Telegram webhook: POST /telegram  (header X-Telegram-Bot-Api-Secret-Token) */
    if (u.pathname === '/telegram') {
      if (req.method !== 'POST' || !env.TELEGRAM_BOT_TOKEN || req.headers.get('x-telegram-bot-api-secret-token') !== (await hookSecret(env))) return new Response('unauthorized', { status: 401 });
      const update = await req.json().catch(() => null); if (!update) return new Response('bad request', { status: 400 });
      console.log(JSON.stringify({ evt: 'webhook', text: (update.message && update.message.text) || (update.callback_query && update.callback_query.data) || null }));
      const job = handleUpdate(update, env, u.origin).catch((e) => console.error(JSON.stringify({ evt: 'webhook-error', msg: e.message })));
      ctx && ctx.waitUntil ? ctx.waitUntil(job) : await job;
      return new Response('ok');
    }
    /* EA → Worker ingest:  POST /ingest  (header X-EA-Token: <EA_TOKEN>  অথবা  Authorization: Bearer <EA_TOKEN>)
       GET /ingest = auth ছাড়া health-check (URL ঠিক আছে কিনা + EA_TOKEN সেট আছে কিনা দেখায়) */
    if (u.pathname === '/ingest') {
      if (req.method === 'GET') return Response.json({ ok: true, route: 'ingest', ea_token: env.EA_TOKEN ? 'set' : 'NOT SET — npx wrangler secret put EA_TOKEN', kv: !!env.TV_KV });
      if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
      if (!env.EA_TOKEN) return Response.json({ error: 'EA_TOKEN secret not set on the Worker (npx wrangler secret put EA_TOKEN)' }, { status: 503 });
      const given = (req.headers.get('x-ea-token') || (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')).trim();
      if (!(await sameSecret(given, env.EA_TOKEN))) return Response.json({ error: 'unauthorized: EA token mismatch (EA input InpIngestToken / CODE_CF_SECRET must equal the Worker EA_TOKEN)' }, { status: 401 });
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== 'object' || !/^[A-Za-z0-9._-]{1,24}$/.test(String(body.sym || ''))) return Response.json({ error: 'bad request: JSON with "sym" required' }, { status: 400 });
      if (env.TV_KV) {          // heartbeat প্রতি 60s আসে; KV-তে লেখা হয় 30 মিনিটে একবার বা position বদলালে
        const old = await env.TV_KV.get(`ea:${body.sym}`, 'json').catch(() => null);
        if (!old || Date.now() - old.rx >= 30 * 60000 || old.positions !== body.positions) await safePut(env.TV_KV, `ea:${body.sym}`, JSON.stringify({ ...body, rx: Date.now() }), { expirationTtl: 7 * 86400 });
      }
      return Response.json({ ok: true, sym: body.sym, rx: Date.now() });
    }
    if (u.pathname === '/') return new Response('exness-scalper-pro worker OK — /analytics?key=DASH_KEY  ·  /ingest (EA)');
    if (u.pathname === '/analytics') return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' } });
    if (u.pathname === '/api/analytics') {
    if (!env.DASH_KEY || (u.searchParams.get('key') || req.headers.get('x-dash-key')) !== env.DASH_KEY) return Response.json({ error: 'unauthorized (DASH_KEY)' }, { status: 401 });
      const sy = u.searchParams.get('sym') === 'BTCUSDc' ? 'BTCUSDc' : 'XAUUSDc', kv = env.TV_KV;
      try {
        const hit = anCache.get(sy); if (hit && Date.now() - hit.serverTime < 25000) return Response.json(hit);
        const cfg = await loadCfg(sy, env), { c5, c1, src } = await getCandles(sy, env), [dxy, news] = await Promise.all([getDXY(env), getNews(env)]);
        const body = payload(analyze({ c5, c1, dxy, news, cfg, stats: await getStats(env, sy) }), cfg, src, (kv && await kv.get(`log:${sy}`, 'json')) || []);
        anCache.set(sy, body);   // memory cache: dashboard খোলা থাকলেও KV write খরচ হয় না
        return Response.json(body, { headers: { 'cache-control': 'no-store' } });
      } catch (e) { return Response.json({ error: e.message }, { status: 500 }); }
    }
    if (!env.DASH_KEY) return new Response('DASH_KEY secret সেট করা নেই। চালান: npx wrangler secret put DASH_KEY  (অথবা DASH_KEY ছাড়া: TELEGRAM_BOT_TOKEN=... node scripts/setup-webhook.mjs <worker-url>)', { status: 401 });
    if (!env.DASH_KEY || (u.searchParams.get('key') || req.headers.get('x-dash-key')) !== env.DASH_KEY) return new Response('unauthorized', { status: 401 });
    const sym = u.searchParams.get('sym') === 'BTCUSDc' ? 'BTCUSDc' : 'XAUUSDc';
    if (u.pathname === '/ea') { const kv = env.TV_KV, o = {}; for (const s of ['XAUUSDc', 'BTCUSDc']) o[s] = (kv && await kv.get(`ea:${s}`, 'json')) || null; return Response.json(o); }   // last EA heartbeat per symbol
    if (u.pathname === '/setup') return Response.json(await setupBot(env, u.origin));
    if (u.pathname === '/preview') {
      try {
        const cfg = await loadCfg(sym, env), { c5, c1, src } = await getCandles(sym, env), [dxy, news] = await Promise.all([getDXY(env), getNews(env)]);
        const A = analyze({ c5, c1, dxy, news, cfg }), text = buildMessage(A, cfg, { botName: env.BOT_NAME, preview: true });
        if (u.searchParams.get('send') === '1') await tg(env, text);
        return new Response(text.replace(/<[^>]+>/g, '') + `\n\n[src: ${src}]`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
      } catch (e) { return new Response('error: ' + e.message, { status: 500 }); }
    }
    if (u.pathname === '/run') { const r = await run(sym, env, { force: u.searchParams.get('force') === '1' }).catch((e) => ({ error: e.message })); delete r.text; return Response.json(r); }
    return new Response('not found', { status: 404 });
  },
};
