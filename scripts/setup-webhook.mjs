#!/usr/bin/env node
/* Telegram webhook সেটআপ + ডায়াগনসিস — DASH_KEY লাগে না, শুধু বটের token।
 *   TELEGRAM_BOT_TOKEN=123:ABC node scripts/setup-webhook.mjs https://exness-scalper-pro.<subdomain>.workers.dev
 *   (URL না দিলে শুধু ডায়াগনসিস চলে)                                                                    */
import { setupBot } from '../src/bot.js';
const token = process.env.TELEGRAM_BOT_TOKEN, url = (process.argv[2] || '').replace(/\/+$/, '');
if (!token) { console.error('❌ TELEGRAM_BOT_TOKEN সেট করুন:  TELEGRAM_BOT_TOKEN=123:ABC node scripts/setup-webhook.mjs <worker-url>'); process.exit(1); }
const api = async (m) => (await fetch(`https://api.telegram.org/bot${token}/${m}`)).json();
const me = await api('getMe'); console.log(me.ok ? `✅ Bot: @${me.result.username} (${me.result.first_name})` : '❌ getMe ব্যর্থ — token ভুল? ' + me.description);
if (!me.ok) process.exit(1);
if (url) {
  const probe = await fetch(url + '/telegram', { method: 'POST', body: '{}' }).catch((e) => ({ status: 'ERR ' + e.message }));
  console.log(probe.status === 401 ? '✅ Worker /telegram রুট পাওয়া যাচ্ছে (secret ছাড়া 401 — ঠিক আছে)' : `⚠️ Worker /telegram রুট: HTTP ${probe.status} — URL ভুল বা নতুন কোড deploy হয়নি`);
  const r = await setupBot({ TELEGRAM_BOT_TOKEN: token, BOT_NAME: process.env.BOT_NAME || 'exness-scalper-pro' }, url);
  console.log(r.ok ? '✅ Webhook + কমান্ড মেনু সেট হয়েছে' : '❌ সেটআপ ব্যর্থ: ' + JSON.stringify(r));
}
const wi = (await api('getWebhookInfo')).result || {};
console.log('\nWebhook URL :', wi.url || '(কিছুই সেট নেই ← এটাই কারণ)');
console.log('Pending     :', wi.pending_update_count);
console.log('Last error  :', wi.last_error_message || 'নেই', wi.last_error_date ? '@ ' + new Date(wi.last_error_date * 1000).toISOString() : '');
if (!wi.url) console.log('\n👉 Webhook নেই। এভাবে সেট করুন:  node scripts/setup-webhook.mjs https://exness-scalper-pro.<subdomain>.workers.dev');
else if (/401/.test(wi.last_error_message || '')) console.log('\n👉 401: secret মেলেনি — স্ক্রিপ্ট আবার চালান (URL সহ), এটি নতুন secret বসাবে।');
else if (/40[34]|5\d\d|timeout/i.test(wi.last_error_message || '')) console.log('\n👉 Worker ঠিকমতো সাড়া দিচ্ছে না — Dashboard → Observability → Logs দেখুন।');
