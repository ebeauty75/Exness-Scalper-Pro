import { analyze } from '../src/engine.js';
import { buildMessage, payload, bdt } from '../src/format.js';
import { PAGE } from '../src/analytics.js';
let s = 7; const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
const C = []; let p = 3600; const t0 = Date.UTC(2026, 11, 15, 8, 0);
for (let i = 0; i < 300; i++) { const o = p, c = o + (i < 150 ? .05 : i < 298 ? 0 : 2.2) + (rnd() - .5) * 1.4, h = Math.max(o, c) + rnd() * .8, l = Math.min(o, c) - rnd() * .8, v = 100 + rnd() * 50 + (i >= 298 ? 120 : 0); C.push({ t: t0 + i * 300000, o, h, l, c, v, bv: v * (c >= o ? .6 : .4) }); p = c; }
const cfg = { sym: 'XAUUSDc', emoji: '🥇', dec: 2, bin: 1, lots: '0.5', minConf: 50, slPct: .6, tpR: [1, 2, 3] };
const A = analyze({ c5: C, c1: [], dxy: { price: 104.2, chgPct: -.1, trend: -1 }, news: [{ title: 'NFP <b>', ts: C[299].t + 3600000 * 2 }], cfg, now: C[299].t + 305000 });
const log = [{ t: Date.now() - 3600000, dir: 1, setup: 'Range breakout', conf: 72, px: 3601.5 }];
const data = JSON.parse(JSON.stringify(payload(A, cfg, 'test', log)));
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
// 12-hour checks
ok(bdt(Date.UTC(2026, 11, 15, 12, 5)).time === '06:05 PM' && bdt(Date.UTC(2026, 11, 15, 18, 5)).time === '12:05 AM' && bdt(Date.UTC(2026, 11, 15, 6, 0)).time === '12:00 PM', 'bdt() 12-hour (PM/AM, 12 handling)');
const msg = buildMessage(A, cfg); ok(/⏰ \d+ \w+, \d\d:\d\d (AM|PM) BDT/.test(msg), 'telegram header 12-hour: ' + msg.split('\n')[1]);
const { JSDOM } = await import('jsdom');
const dom = new JSDOM(PAGE, { runScripts: 'dangerously', url: 'http://x/analytics?key=k', pretendToBeVisual: true, beforeParse(w) { w.fetch = async () => ({ ok: true, json: async () => data }); } });
await new Promise((r) => setTimeout(r, 300));
const html = dom.window.document.getElementById('app').innerHTML, upd = dom.window.document.getElementById('upd').textContent;
ok(html.length > 1500, 'page rendered ' + html.length + ' chars'); ok(!/NaN|undefined|null/.test(html), 'no NaN/undefined/null in output');
ok(/\d\d:\d\d (AM|PM)/.test(html) && !/\b(1[3-9]|2[0-3]):\d\d\b/.test(html), '12-hour times in page'); ok(/\d\d:\d\d:\d\d (AM|PM) BDT/.test(upd), 'updated label 12-hour: ' + upd);
ok(html.includes('NFP &lt;b&gt;') || !html.includes('NFP <b>'), 'news title escaped'); ok(html.includes('Signal History'), 'history card'); ok(html.includes('Probability (model est.') && html.includes('TP1'), 'probability card'); console.log(A.cond, A.best && A.best.conf);
process.exit(fail ? 1 : 0);
