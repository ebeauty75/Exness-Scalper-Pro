# exness-scalper-pro — Cloudflare Worker (M5, XAUUSDc + BTCUSDc)

| Symbol | Cron | Lot | Data |
|---|---|---|---|
| XAUUSDc | `*/5 * * * *` (কোডে Mon–Fri only) | 0.5 | Twelve Data XAU/USD (price) + OKX XAUT (volume flow); fallback OKX XAUT |
| BTCUSDc | `*/5 * * * *` | 1 | Binance BTCUSDT (real taker buy/sell volume); fallback OKX |

KV: binding `TV_KV` (id `31ba1895dc7e42f4ba7bac359dce97eb`) — dedupe/cooldown, news + DXY cache.

## Deploy
```bash
npm i
npx wrangler secret put TELEGRAM_BOT_TOKEN   # exness-scalper-pro bot token
npx wrangler secret put TELEGRAM_CHAT_ID
npx wrangler secret put TWELVEDATA_API_KEY   # optional
npx wrangler secret put DASH_KEY             # for /preview, /run
npx wrangler deploy
```
Bot display name: deploy-এর পর `https://<worker>.workers.dev/setup?key=DASH_KEY` একবার খুলুন (বা প্রথম cron run-এ নিজে থেকেই সেট হবে) — Telegram `setMyName` দিয়ে `exness-scalper-pro` বসে যায়। বিকল্প: @BotFather → `/setname` → `exness-scalper-pro` (username-এ space হয় না, যেমন `ExnessScalperPro_bot`).

## v2 — Timeframe ladder **M3 · M5 · M15 · H1 · H4** (দ্রুত ও সঠিক সিদ্ধান্ত)
**আগে দেরি কেন হতো:** শুধু বন্ধ-হওয়া M5 candle-এ সিদ্ধান্ত (সর্বোচ্চ ৫ মিনিট দেরি), swing pivot নিশ্চিত হতে ৩ bar, একই দিকে ৩০ মিনিট cooldown, আর উচ্চ timeframe-এর কোনো ভোট ছিল না।

**এখন:** setup timeframe (ডিফল্ট M5) **স্কোর** করে; তার **উপরের সব timeframe ভোট** দেয় (M5 হলে M15, H1, H4); **নিচের timeframe ট্রিগার** (M5 হলে M3)।
- প্রতিটি aligned ভোট +7, opposing −7 confidence; **সবগুলো বিপক্ষে** থাকলে entry বন্ধ (`MTF_BLOCK` / `InpMtfBlock`)।
- **Fast trigger:** প্রতি M3 বন্ধে, চলমান (forming) M5 candle-এ সিদ্ধান্ত — M5 বন্ধের অপেক্ষা নেই। Worker-এ cron `*/3`, forming M5 candle 1m থেকে বানানো হয়।
- Pivot k=3 → 2, cooldown 30 → 10 মিনিট, opposite-flip 10 → 5 মিনিট।

**ফাইল (timeframe অনুযায়ী):**
```
src/tf/m3.js  m5.js  m15.js  h1.js  h4.js  index.js   ← প্রতি timeframe-এর আলাদা ফাইল (interval, ms, ভূমিকা, cache)
src/mtf.js                                           ← উচ্চ timeframe-এর ভোট (EA-র TfDirection-এর সমান নিয়ম)
mt5/presets/M3.set M5.set M15.set H1.set H4.set      ← EA-র জন্য প্রতি timeframe-এর preset (Inputs → Load)
```
সুর (tuning): `MTF_WEIGHT`, `MTF_BLOCK`, `FAST_TRIGGER`, `PIVOT_K`, `COOLDOWN_MIN`, `FLIP_MIN` (wrangler.toml)। ⚠️ forming candle মানে আংশিক তথ্য: তাই MTF ভোট ও probability gate চালু রাখুন; ব্যাকটেস্ট/ডেমোতে যাচাই করুন।

## Probability গণিত-টুল (Worker + EA)
`src/prob.js` (Worker) ও EA-র `<PROB_BEGIN>…<PROB_END>` অংশ একই সূত্র (দুটোর আউটপুট 1e-12 পর্যন্ত মেলানো হয়েছে):
- **σ:** EWMA volatility; **drift:** শেষ 24 returns-এর গড় + z-stat, `z²/(z²+9)` shrinkage; **Regime:** Variance-Ratio (z-test) → TRENDING / MEAN-REVERTING / RANDOM + Hurst; **Markov:** candle-state chain।
- **P(↑/↓ পরের 30 মিনিট):** drift z-score → logit, তার সাথে zone, CVD/delta, buyers %, DXY, OKX, Markov-এর (heuristic, ফিট-না-করা) ওজন।
- **SL-এর আগে TP1/2/3 ছোঁয়ার সম্ভাবনা:** drifted Brownian-motion barrier সূত্র (Monte-Carlo দিয়ে যাচাই), তার থেকে **EV (R)** ও **Kelly**।
- **Bayesian win-rate:** Worker প্রতিটি পাঠানো signal পরে candle দিয়ে "paper" মিলিয়ে দেখে (win = SL-এর আগে TP1) ও setup-ভিত্তিক Beta(2,2) posterior রাখে; sample বাড়লে model-এর সাথে blend হয়। EA প্রকৃত trade (profit>0) গুনে; 20+ trade-এর পর posterior < 40% হলে ওই setup নিজে থেকে বন্ধ।
- **Gate:** Worker `PROB_MIN` (ডিফল্ট 52%); EA `InpMinDirProb` + `InpMinEV`।
- **Pre-trend PREPARE:** squeeze/range-এর ভেতরে probability edge ≥ `PREP_MIN_PROB` (58%) হলে Telegram-এ "⏳ PREPARE" (trigger, SL, TP, TP-সম্ভাবনা) — কিছু trigger হওয়ার আগেই। EA একই শর্তে box-এর কিনারায় **BUY/SELL STOP pending order** আগেই বসিয়ে রাখে (SL/TP প্রস্তুত), এক দিক fill হলে অন্যটি বাতিল।
- কমান্ড: `/prob` (দিক, regime, BUY/SELL TP-সম্ভাবনা, PREPARE), `/stats` (setup-ভিত্তিক win-rate)।
- ⚠️ সবই **মডেল-অনুমান**; ওজনগুলো ফিট/ব্যাকটেস্ট করা নয়। শুধু noise-এর ডেটায়ও ~12% সময় P ৪০–৬০%-এর বাইরে যায় — তাই `/stats`-এর বাস্তব win-rate-ই আসল মাপকাঠি।

## MT5 EA
`mt5/exness-scalper-pro.mq5` — MT5 Automated EA (Trailing SL, Reversal flip, accident guard, API Key/Secret/Passphrase manual)। বিস্তারিত: `mt5/README.md`।

## Telegram কমান্ড (webhook)
Deploy-এর পর **একবার** `https://exness-scalper-pro.<subdomain>.workers.dev/setup?key=<DASH_KEY>` খুলুন — এটি webhook, কমান্ড মেনু, বটের নাম ও description সেট করে। `webhook.ok:true` দেখালে কমান্ড কাজ করবে।
**মোট 34টি কমান্ড (`/panel` = বাটন প্যানেল, `/deshboard` = `/dashboard`):**
- 📊 বিশ্লেষণ: `/summary /trend /condition /signal /plan /xau /btc /price`
- 🌊 Order Flow ও Levels: `/buyers /flow /zones /levels /hhll /sr /tbs`
- 📰 নিউজ ও সময়: `/dxy /news /session /time /history`
- ⚙️ নিয়ন্ত্রণ: `/panel /dashboard /deshboard /status /health /settings /minconf /lots /sl /mute /unmute /ping`
- উদাহরণ: `/summary xau`, `/levels btc`, `/minconf 60`, `/lots xau 0.3`, `/sl 0.5`, `/mute 2h`, `/mute off`, `/settings reset`
- `/minconf /lots /sl` KV-তে সেভ হয় (deploy ছাড়াই কার্যকর, পরের cron run থেকে); `/mute` অটো signal সাময়িক বন্ধ রাখে, কমান্ড কাজ করে।
- বাংলা/বিকল্প নামও চলে: `/delta /poc /pd /hh /support /pause /resume /deshboard` ইত্যাদি।
শুধু `TELEGRAM_CHAT_ID`-এর chat উত্তর পায়; অন্য chat/ইউজার যোগ করতে `ALLOWED_CHAT_IDS` (কমা দিয়ে) সেট করুন — অননুমোদিত chat নিজের chat id দেখতে পায়।
সমস্যা হলে `/setup` এর `webhookInfo.last_error` দেখুন, আর Observability → Logs।

## কমান্ডে জবাব না এলে (webhook সমস্যা)
1. **সবচেয়ে সহজ (DASH_KEY ছাড়াই):** `TELEGRAM_BOT_TOKEN=<token> node scripts/setup-webhook.mjs https://exness-scalper-pro.<subdomain>.workers.dev` — এটি webhook + কমান্ড মেনু সেট করে এবং `Webhook URL / Last error` দেখায়। URL ছাড়া চালালে শুধু ডায়াগনসিস।
2. **স্বয়ংক্রিয়:** Worker URL একবার ব্রাউজারে খুললে origin KV-তে জমা হয়; পরের 5-মিনিটের cron run নিজে webhook সেট করে (ঘণ্টায় একবার যাচাই)।
3. Dashboard → Worker → Observability → Logs-এ কমান্ড এলে `{"evt":"webhook","text":"/start"}` দেখা যায়; না দেখালে Telegram আপনার Worker-এ পৌঁছাচ্ছে না (webhook সেট নেই)।

## Live Analytics (12-hour time, BDT)
- Page: `https://<worker>.workers.dev/analytics?key=<DASH_KEY>` (`&sym=BTCUSDc` দিয়ে BTC) — প্রতি 30 সেকেন্ডে auto-refresh, মোবাইল-ফ্রেন্ডলি, dark/light।
- JSON API: `/api/analytics?sym=XAUUSDc&key=<DASH_KEY>` (KV-তে 25 সেকেন্ড cache, অনেক ট্যাব খুললেও API কল বাড়ে না)।
- দেখায়: Price/Trend/Condition, Signal + Entry/SL/TP1-3, Buyers vs Sellers %, Volume Delta/CVD/POC/VAH/VAL/Footprint, Price Ladder (HH, Premium/EQ/Discount, LL, Strong S/R), HH/LL structure, Conditions chips, DXY + High-Impact News, শেষ 20 signal-এর history।
- সব সময় 12-ঘণ্টা ফরম্যাট (যেমন `03:35 PM BDT`) — Telegram মেসেজেও একই।

## Test
- `npm test` — offline synthetic tests.
- `https://<worker>.workers.dev/preview?sym=XAUUSDc&key=DASH_KEY` — message preview (no send). `&send=1` sends it.
- `/run?sym=BTCUSDc&key=DASH_KEY&force=1` — full run ignoring cooldown.

## TBS — Turtle Body Soup (Strategy)
- Reference range = আগের 20 bar-এর High/Low (পুরোনো extreme কমপক্ষে 3 bar আগের)।
- **Bullish TBS:** একটি candle-এর *body close* পুরোনো Low-এর নিচে → পরের candle-এর body পুরোনো Low-এর উপরে ফিরে close (bullish) → **BUY**. **Bearish TBS** উল্টো → **SELL**.
- SL = sweep candle-এর Low/High ± 0.1·ATR (ন্যূনতম 0.8·ATR, সর্বোচ্চ `SL_PCT`), TP1/2/3 = 1R/2R/3R, মেসেজে *Range target* (উল্টো দিকের range প্রান্ত) আলাদা দেখায়।
- Confidence-এ বোনাস: body-close reclaim, sweep volume, range-edge, R:R ≥ 2; মাত্র R:R < 1 হলে পেনাল্টি। TBS পেলে একই দিকের সাধারণ "liquidity sweep" signal বাদ যায়।
- অন্য setup (Breakout, Pullback, Reversal) আগের মতোই চলে; সবগুলো থেকে সর্বোচ্চ confidence-এর signal (≥ 50%) যায়।

## Observability
`wrangler.toml`-এ **Logs** (invocation logs সহ) ও **Traces** চালু (sampling 100%), `workers_dev = true`, `preview_urls = true`। প্রতি cron run-এ structured JSON log যায় (`evt: run`/`error`)।
Dashboard → Workers & Pages → exness… Worker → **Observability** ট্যাবে Logs ও Traces দেখুন। Issues/alerts আলাদা dashboard ফিচার; Wrangler config-এ আলাদা সুইচ নেই, তাই ওখান থেকে চালু করতে হবে।

## Rules
- Signal যায় শুধু যদি **confidence ≥ 50%** (`MIN_CONF`).
- SL = entry ± 0.6% (`SL_PCT`), TP1/2/3 = 1R/2R/3R (`TP_R`) — screenshot-এর সংখ্যার সাথে মেলে।
- একই দিকের signal-এর মধ্যে 30 মিনিট cooldown; একই candle দ্বিতীয়বার process হয় না।
- Market বন্ধ/stale data (>20 min) হলে skip.
- Conditions: Range-bound, Breakout Up/Down, Pullback, Reversal (sweep/CHoCH), Sideways, Choppy.

## সীমাবদ্ধতা
- Spot gold/Exness-এ real tick volume নেই: XAU-এর Volume Delta/POC/Footprint আসে OKX XAUT থেকে (estimated buy/sell split). BTC-তে Binance real taker volume. Footprint = 1m ক্যান্ডেল থেকে আনুমানিক।
- Strategy backtest করা হয়নি; শুধু educational — financial advice নয়।

## Credential points (XAUUSDc ও BTCUSDc — ম্যানুয়াল সেটআপ)
দুটি আলাদা EA ফাইল: `XAUUSDc_exness-scalper-pro.mq5` (magic 240001, lot 0.5) ও `BTCUSDc_exness-scalper-pro.mq5` (magic 240002, lot 1.0)। ভুল symbol-এ বসালে EA নিজেই বন্ধ হয়ে যায়।
প্রতিটি ফাইলের **একদম উপরে** `CREDENTIALS` ব্লক আছে: `""`-এর ভেতরে শুধু মান বসান। খালি = ওই provider বন্ধ।

| # | Provider | কী কী লাগে | ফাইলের নাম (define) | অবস্থা |
|---|---|---|---|---|
| 1 | **Telegram** | Bot Token, Chat ID | `CODE_TG_TOKEN`, `CODE_TG_CHAT_ID` | **ব্যবহার হয়** |
| 2 | **OKX** | API Key, Secret, Passphrase (শুধু Read) | `CODE_API_KEY`, `CODE_API_SECRET`, `CODE_PASSPHRASE` | **ব্যবহার হয়** (buyers/sellers flow) |
| 3 | Kraken | Key, Secret | `CODE_KRAKEN_KEY`, `CODE_KRAKEN_SECRET` | slot |
| 4 | GitHub | Raw file URL; private repo হলে Token | `CODE_GITHUB_URL` (Input: `InpGithubUrl` / `InpGithubRawUrl`), `CODE_GITHUB_TOKEN` | **ব্যবহার হয়** (ফাইল পড়া ও log; setting বদলায় না) |
| 5 | Twelve Data | API Key | `CODE_TWELVEDATA_KEY` | slot (Worker ব্যবহার করে) |
| 6 | Massive | API Key | `CODE_MASSIVE_KEY` | slot |
| 7 | metalcharts.org | API Key | `CODE_METALCHARTS_KEY` | slot (শুধু ধাতু/XAU) |
| 8 | API Ninjas | API Key | `CODE_APININJAS_KEY` | slot |
| 9 | Marketstack | API Key | `CODE_MARKETSTACK_KEY` | slot |
| 10 | Finnhub | API Key | `CODE_FINNHUB_KEY` | slot |
| 11 | gold-api | API Key | `CODE_GOLDAPI_KEY` | slot (শুধু XAU) |
| 12 | Eulerpool | API Key | `CODE_EULERPOOL_KEY` | slot |
| 13 | **biquote.io** | কোনো key লাগে না, শুধু URL | `CODE_BIQUOTE_URL` | **চালুর সময় দাম পরীক্ষা** (signal-এ ব্যবহার হয় না) |
| 14 | **Cloudflare** | Worker URL, EA token | `CODE_CF_WORKER_URL` (Input: `InpIngestUrl`), `CODE_CF_SECRET` (Input: `InpIngestToken`) | **ব্যবহার হয়** (heartbeat) |
| 15 | **Exness API** | API Key, Secret (Private) Key, Trading account number, API URL | `CODE_EXNESS_API_KEY`, `CODE_EXNESS_SECRET_KEY` (অথবা ফাইল `CODE_EXNESS_SECRET_FILE`), `CODE_EXNESS_ACCOUNT_ID`, `CODE_EXNESS_API_URL` (Inputs: `InpExnessApiKey`, `InpExnessSecretKey`) | slot |

**"slot" মানে:** জায়গা তৈরি আছে, লগে `filled` / `-` দেখায়, কিন্তু EA এখনও ওই provider-কে কল করে না। আজকের EA শুধু Telegram ও OKX ব্যবহার করে। কোনটা দাম/ডেটা উৎস হিসেবে সত্যিই কাজে লাগাতে চাইলে বলুন (যেমন XAU-তে gold-api বা Finnhub)।

### কোথা থেকে কী নেবেন
- **Telegram:** @BotFather → `/newbot` → Token। Chat ID: বটকে একটা মেসেজ দিন, তারপর @userinfobot বা `https://api.telegram.org/bot<TOKEN>/getUpdates`।
- **OKX:** okx.com → Profile → API → Create (Read-only) → Key, Secret, Passphrase (Passphrase আপনি নিজে বানান)।
- **Kraken:** kraken.com → Settings → API → Create (শুধু Query permission)।
- **GitHub:** ফাইলের `github.com/<owner>/<repo>/blob/<branch>/<file>` link দিন। Private repo হলে ওই repo-র Contents: Read-only fine-grained token দিন।
- **biquote.io:** sign-up বা key লাগে না। ডক: https://biquote.io/docs/
- **Twelve Data / Massive / metalcharts.org / API Ninjas / Marketstack / Finnhub / gold-api / Eulerpool:** প্রতিটির ওয়েবসাইটে sign-up করে dashboard থেকে API key।
- **Cloudflare:** `npx wrangler deploy` করার পর যে `https://<worker>.<subdomain>.workers.dev` পাবেন সেটাই Worker URL। EA token আপনি নিজে বানান, তারপর `npx wrangler secret put EA_TOKEN`। EA-তে API Token, Account ID বা Passphrase লাগে না।

### MT5-এ একবার করুন
**Tools → Options → Expert Advisors → Allow WebRequest for listed URL**-এ যোগ করুন: `https://www.okx.com` এবং `https://api.telegram.org`। (পরে কোনো slot চালু করলে তার URL-ও লাগবে।)

### Worker (Cloudflare) secrets — আলাদা জায়গা
`npx wrangler secret put <NAME>`: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TWELVEDATA_API_KEY` (ঐচ্ছিক), `DASH_KEY`। Worker আজ আর কোনো provider-এর key ব্যবহার করে না (OKX/Binance/Yahoo/Forex Factory পাবলিক)।

### Point 15 — Exness API: কোন ঘরে কী বসাবেন
| ঘর (define / Input) | কী বসাবেন | দেখতে কেমন |
|---|---|---|
| `CODE_EXNESS_API_KEY` / `InpExnessApiKey` | Exness-এর **API Key** (পাবলিক key id; request-এর `EXN-API-KEY` হেডারে যায়) | `exnsk_xxxxxxxx...` |
| `CODE_EXNESS_SECRET_KEY` / `InpExnessSecretKey` | **Secret / Private Key**, যা দিয়ে request **সাইন** হয়। এক লাইনে পেস্ট করুন। একাধিক লাইনের হলে ফাইলে রাখুন (নিচের ঘর)। এটি কাউকে দেখাবেন না | key-র লেখা |
| `CODE_EXNESS_SECRET_FILE` | Secret key ফাইলে রাখলে শুধু ফাইলের নাম। ফাইলটি `MQL5\Files\` ফোল্ডারে থাকবে | `exness_private.key` |
| `CODE_EXNESS_ACCOUNT_ID` | আপনার Exness **ট্রেডিং অ্যাকাউন্ট নম্বর** (MT5 login নম্বর, Personal Area-র My Accounts-এ আছে)। API পাথে এটি লাগে | `123456789` |
| `CODE_EXNESS_API_URL` | API host। না জানলে ফাঁকা রাখুন, তখন `https://api.exness.com` ধরা হবে। অ্যাকাউন্ট-ভিত্তিক host Exness-এর `access-point` এন্ডপয়েন্ট থেকে আসে | `https://api.exness.com` |
- **Passphrase নেই:** OKX-এর মতো Key + Secret + Passphrase নয়। Exness API-তে API Key ও Private Key দিয়ে সাইন করা হয়।
- **Permission:** key তৈরির সময় প্রথমে **Read only** নিন। Trading permission শুধু তখনই, যখন সত্যিই API দিয়ে অর্ডার পাঠাতে চান।
- **EA-তে এটা লাগে না:** MT5-এ ট্রেড হয় ব্রোকার লগইনে। এই point এখন slot: EA Exness API-কে কল করে না, লগে শুধু `filled` / `-` দেখায়।
- **WebRequest তালিকায়** `https://api.exness.com` যোগ করুন (পরে ব্যবহার করলে account host-ও)।
- ⚠️ নিয়ম/ফরম্যাট আমি Exness-এর পাবলিক API ডকুমেন্টেশন (exness-api.com) থেকে প্রাপ্ত দ্বিতীয়-হাতের সারাংশ দেখে লিখেছি; key তৈরির মেনু ও key-র ধরন Exness-এর নিজস্ব ডক থেকে মিলিয়ে নিন।

## URL points (Inputs ট্যাবেও দেওয়া যায়; Inputs জেতে)
- `InpIngestUrl` অথবা `CODE_CF_WORKER_URL` — Cloudflare Worker-এর ingest URL, যেমন `https://<worker>.<subdomain>.workers.dev/ingest`
- `InpGithubUrl` অথবা `CODE_GITHUB_URL` — GitHub URL, যেমন `https://github.com/<owner>/<repo>`
- `InpIngestToken` অথবা `CODE_CF_SECRET` — Worker-এর `EA_TOKEN` secret-এর হুবহু একই মান (না মিললে `401 Unauthorized`)
- `InpGithubRawUrl` — **ফাইলের** raw URL: `https://raw.githubusercontent.com/<owner>/<repo>/<branch>/<file>` (github.com/…/blob/… লিংক দিলেও EA নিজে raw বানায়; repo খুলে দেওয়া URL ফাইল নয়; repo **public** হতে হবে)

**Cloudflare ingest ঠিক করার ধাপ:** (১) `npx wrangler deploy` (নতুন `/ingest` route) (২) `npx wrangler secret put EA_TOKEN` (৩) ব্রাউজারে `https://<worker>.<sub>.workers.dev/ingest` খুলুন → `{"ok":true,"ea_token":"set"}` আসতে হবে (৪) MT5 → Tools → Options → Expert Advisors → Allow WebRequest-এ যোগ করুন: `https://<worker>.<sub>.workers.dev` ও `https://raw.githubusercontent.com` (৫) EA চালিয়ে Experts ট্যাবে `=== ENDPOINT TEST ===` দেখুন; Worker-এর শেষ heartbeat দেখতে: `/ea?key=DASH_KEY`
- দুটোই `https://` দিয়ে শুরু করুন। এই URL-এর host MT5 → Tools → Options → Expert Advisors → WebRequest তালিকায় যোগ না করলে WebRequest ব্লক হবে।
- এখনও slot: EA এই URL-এ কিছু পাঠায় না। চালুর সময় লগে `filled` / `-` ও `https://` সতর্কতা দেখায়।

### সতর্কতা
- key বসানোর পর `.mq5`/`.ex5` কাউকে দেবেন না; ফাইলে key সাদা লেখায় থাকে।
- যেখানে সম্ভব **read-only** key নিন। ট্রেড/withdraw permission কখনও নয়।
- আমি MetaEditor-এ compile করিনি; compile error এলে লাইনসহ পাঠান।
