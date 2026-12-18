/* Live Analytics page (served at /analytics). Self-contained, 12-hour time (BDT = UTC+6). Data from /api/analytics. */
export const PAGE = String.raw`<!doctype html>
<html lang="bn"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Exness-Scalper Pro — Live Analytics</title>
<style>
:root{--bg:#f4f6f9;--card:#fff;--tx:#14181f;--mu:#5d6675;--bd:#e1e5ec;--up:#0f9d58;--dn:#d93025;--am:#d98e04;--bl:#1a73e8;--chip:#eef1f6}
@media (prefers-color-scheme:dark){:root{--bg:#0e1116;--card:#171b22;--tx:#e8ebf0;--mu:#97a1b1;--bd:#262c36;--up:#3ddc84;--dn:#ff6b60;--am:#f5b942;--bl:#6ea8ff;--chip:#222833}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:env(safe-area-inset-top) 12px 24px}
header{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:12px 0}
h1{font-size:17px;margin:0}.sub{color:var(--mu);font-size:12px}
.tabs{display:flex;gap:6px}.tab{border:1px solid var(--bd);background:var(--card);color:var(--tx);padding:7px 14px;border-radius:999px;font-weight:600;cursor:pointer}.tab.on{background:var(--bl);color:#fff;border-color:var(--bl)}
.grid{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(290px,1fr))}
.card{background:var(--card);border:1px solid var(--bd);border-radius:14px;padding:12px 14px}.card h3{margin:0 0 8px;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:var(--mu)}
.big{font-size:30px;font-weight:700;letter-spacing:-.5px}.up{color:var(--up)}.dn{color:var(--dn)}.am{color:var(--am)}.mu{color:var(--mu)}
.row{display:flex;justify-content:space-between;gap:8px;padding:3px 0}.chips{display:flex;flex-wrap:wrap;gap:6px}
.chip{background:var(--chip);border-radius:999px;padding:3px 10px;font-size:12px;font-weight:600}.chip.on{background:var(--bl);color:#fff}
.bar{height:12px;border-radius:99px;background:var(--dn);overflow:hidden;margin:6px 0}.bar>i{display:block;height:100%;background:var(--up)}
.lad{display:flex;flex-direction:column;gap:2px}.lv{display:flex;justify-content:space-between;padding:4px 8px;border-radius:8px;font-size:13px}
.lv.px{background:var(--bl);color:#fff;font-weight:700}.lv.r{background:color-mix(in srgb,var(--dn) 12%,transparent)}.lv.s{background:color-mix(in srgb,var(--up) 12%,transparent)}.lv.o{background:var(--chip)}
table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:5px 4px;border-bottom:1px solid var(--bd);text-align:left}th{color:var(--mu);font-weight:600;font-size:11px}
.err{padding:14px;border-radius:12px;background:color-mix(in srgb,var(--dn) 14%,transparent);color:var(--dn);margin:10px 0}
</style></head><body>
<header><div><h1>📊 Exness-Scalper Pro — Live Analytics</h1><div class="sub" id="upd">লোড হচ্ছে…</div></div>
<div class="tabs"><button class="tab" data-s="XAUUSDc">🥇 XAUUSDc</button><button class="tab" data-s="BTCUSDc">🟠 BTCUSDc</button></div></header>
<div id="err"></div><main id="app" class="grid"></main>
<script>
(function(){
var q=new URLSearchParams(location.search),KEY=q.get('key')||'',SYM=q.get('sym')==='BTCUSDc'?'BTCUSDc':'XAUUSDc',D=null,MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function pad(n){return String(n).padStart(2,'0')}
function t12(ms,sec){var d=new Date(ms+21600000),h=d.getUTCHours(),ap=h>=12?'PM':'AM';h=h%12||12;return pad(h)+':'+pad(d.getUTCMinutes())+(sec?':'+pad(d.getUTCSeconds()):'')+' '+ap}
function dt12(ms){var d=new Date(ms+21600000);return d.getUTCDate()+' '+MON[d.getUTCMonth()]+', '+t12(ms)+' BDT'}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function f(x,d){return x==null||isNaN(x)?'—':Number(x).toFixed(d==null?2:d)}
function k(x){var a=Math.abs(x);return(x<0?'-':'+')+(a>=1000?(a/1000).toFixed(1)+'K':a.toFixed(a<10?2:0))}
function cls(x){return x>0?'up':x<0?'dn':'mu'}
var CE={'BREAKOUT-UP':'🟢 BREAKOUT-UP ⬆️','BREAKOUT-DOWN':'🔴 BREAKOUT-DOWN ⬇️',PULLBACK:'🟡 PULLBACK ↩️',REVERSAL:'🔄 REVERSAL','RANGE-BOUND':'🟦 RANGE-BOUND ↔️',SIDEWAYS:'⚪ SIDEWAYS',CHOPPY:'🟠 CHOPPY 〰️','TRENDING-UP':'🟢 TRENDING-UP ↗️','TRENDING-DOWN':'🔴 TRENDING-DOWN ↘️',MIXED:'⚪ MIXED'};
function card(t,b){return '<section class="card"><h3>'+t+'</h3>'+b+'</section>'}
function row(a,b){return '<div class="row"><span class="mu">'+a+'</span><span>'+b+'</span></div>'}
function render(){
 var A=D,d=A.dec,b=A.best,p=A.plan,h='',tr=A.trend>0?['BULLISH','up']:A.trend<0?['BEARISH','dn']:['NEUTRAL','mu'];
 h+=card('Price · Trend','<div class="big">'+A.emoji+' '+f(A.px,d)+'</div>'+row('Market Trend','<b class="'+tr[1]+'">'+tr[0]+'</b>')+row('Condition','<b>'+(CE[A.cond]||A.cond)+'</b>')+row('ADX / Chop',f(A.adx,0)+' / '+f(A.chop,0))+row('Candle close',dt12(A.t)));
 if(p){var buy=p.dir>0;h+=card('Signal · Plan','<div class="big '+(buy?'up':'dn')+'">'+(buy?'BUY':'SELL')+' · '+b.conf+'%</div><div class="mu">'+esc(b.setup)+' · লট '+A.lots+'</div>'+row('Entry (market)',f(p.entry,d))+row('Entry (retest)',f(p.retLo,d)+' – '+f(p.retHi,d))+row('SL','<span class="dn">'+f(p.sl,d)+'</span>')+p.tps.map(function(x,i){return row('TP'+(i+1),'<span class="up">'+f(x,d)+'</span>')}).join('')+(p.tbs?row('🐢 TBS level',f(p.tbs.level,d))+row('🏁 Range target',f(p.tbs.target,d)):'')+'<div class="sub">'+esc((b.why||[]).join(', '))+'</div>'+(b.conf<A.minConf?'<div class="am">⚠️ confidence '+A.minConf+'% এর নিচে — Telegram-এ যাবে না</div>':''))}
 else h+=card('Signal · Plan','<div class="big mu">⏸ WAIT</div><div class="mu">এই মুহূর্তে পরিষ্কার setup নেই।</div>');
 if(A.prob){var P=A.prob;function pc(x){return Math.round(x*100)+'%'}function tpl(pp){return pp.tps.map(function(t){return 'TP'+t.k+' '+pc(t.p)}).join(' · ')}
  h+=card('Probability (model est., next '+(P.H*5)+' min)','<div class="row"><b class="up">↑ '+pc(P.pUp)+'</b><b class="dn">↓ '+pc(P.pDown)+'</b></div><div class="bar"><i style="width:'+(P.pUp*100)+'%"></i></div>'+row('Regime','<b>'+P.regime+'</b> · VR '+f(P.vr,2)+' · H '+f(P.hurst,2)+(P.squeeze?' · 🗜 squeeze':''))+row('Drift z / σ ratio',f(P.z,1)+' / '+f(P.sigRatio,2))+row('Markov ↑',pc(P.markov.pUp))+row('<span class="up">BUY</span> TP before SL',tpl(A.probBuy))+row('<span class="dn">SELL</span> TP before SL',tpl(A.probSell))+(A.planProb?row('Plan EV','TP1 '+f(A.planProb.tps[0].ev,2)+'R · Kelly '+pc(A.planProb.tps[0].kelly)):'')+'<div class="sub">শতাংশ = SL-এর আগে TP ছোঁয়ার সম্ভাবনা (মডেল অনুমান, যাচাই-না-করা)</div>')}
 h+=card('Buyers vs Sellers (20 bars'+(A.estFlow?', est.':'')+')',A.flowOK?'<div class="row"><b class="up">Buyers '+f(A.buyPct,0)+'%</b><b class="dn">Sellers '+f(A.sellPct,0)+'%</b></div><div class="bar"><i style="width:'+A.buyPct+'%"></i></div>'+row('Pressure','<b>'+A.press+'</b>')+row('Last 3 bars buyers',f(A.b3,0)+'%'):'<div class="am">⚠️ volume data নেই</div>');
 h+=card('Order Flow · Delta · POC · Footprint',(A.flowOK?row('Δ last bar','<b class="'+cls(A.lastDelta)+'">'+k(A.lastDelta)+'</b>')+row('CVD (10)','<b class="'+cls(A.cvd)+'">'+k(A.cvd)+' '+(A.cvdSlope>0?'↑':A.cvdSlope<0?'↓':'→')+'</b>')+row('Volume ratio','x'+f(A.volRatio,1)):'')+(A.prof?row('POC','<b>'+f(A.prof.poc,d)+'</b>')+row('VAH / VAL',f(A.prof.vah,d)+' / '+f(A.prof.val,d)):'')+(A.fp?row('Footprint Δ','<b class="'+cls(A.fp.delta)+'">'+k(A.fp.delta)+'</b>')+row('Imbalances','<span class="up">buy '+A.fp.buyImb+(A.fp.stackBuy>=3?' (stack '+A.fp.stackBuy+')':'')+'</span> · <span class="dn">sell '+A.fp.sellImb+(A.fp.stackSell>=3?' (stack '+A.fp.stackSell+')':'')+'</span>')+row('Max Δ @',f(A.fp.maxDeltaPx,d)):''));
 var L=[],Z=A.zones;
 L.push([Z.HH,'HH (100 bars)','o']);L.push([Z.eqHi,'Premium ↓','r']);L.push([Z.eq,'Equilibrium','o']);L.push([Z.eqLo,'Discount ↑','s']);L.push([Z.LL,'LL (100 bars)','o']);
 (A.SR.res||[]).forEach(function(x){L.push([x.p,'Resistance '+'★'.repeat(x.s>=5?3:x.s>=3?2:1),'r'])});(A.SR.sup||[]).forEach(function(x){L.push([x.p,'Support '+'★'.repeat(x.s>=5?3:x.s>=3?2:1),'s'])});
 if(A.prof){L.push([A.prof.poc,'POC','o']);L.push([A.prof.vah,'VAH','o']);L.push([A.prof.val,'VAL','o'])}
 L.push([A.px,'PRICE ('+A.zone+')','px']);L.sort(function(a,b){return b[0]-a[0]});
 h+=card('Price Ladder · Zones · S/R','<div class="lad">'+L.map(function(x){return '<div class="lv '+x[2]+'"><span>'+x[1]+'</span><b>'+f(x[0],d)+'</b></div>'}).join('')+'</div>');
 var S=A.struct;h+=card('HH / LL Structure',row('Major HH / LL',f(Z.HH,d)+' / '+f(Z.LL,d))+row('Swing High ('+S.shLbl+')',S.lastSH?f(S.lastSH.p,d):'—')+row('Swing Low ('+S.slLbl+')',S.lastSL?f(S.lastSL.p,d):'—'));
 var F=A.flags,nm={rangeBound:'Range-bound',brkUp:'Breakout-Up',brkDn:'Breakout-Down',pullback:'Pullback',reversal:'Reversal',tbs:'TBS (Turtle Body Soup)',sideways:'Sideways',choppy:'Choppy'};
 h+=card('Conditions','<div class="chips">'+Object.keys(nm).map(function(x){return '<span class="chip'+(F[x]?' on':'')+'">'+(F[x]?'✔ ':'')+nm[x]+'</span>'}).join('')+'</div>');
 var N=A.news,ns='';
 if(!N||!N.ok)ns='<div class="mu">News calendar data নেই</div>';else if(N.imminent)ns='<div class="dn"><b>⚠️ HIGH IMPACT:</b> '+esc(N.imminent.title)+' — '+t12(N.imminent.ts)+' BDT</div>';else if(N.soon)ns='<div class="am">🟠 Next USD High-impact: '+esc(N.soon.title)+' — '+t12(N.soon.ts)+' BDT</div>';else ns='<div class="up">✅ আগামী ৪ ঘণ্টায় USD High-impact news নেই</div>'+(N.next?'<div class="sub">পরেরটি: '+esc(N.next.title)+' · '+dt12(N.next.ts)+'</div>':'');
 h+=card('DXY &amp; High-Impact News',(A.dxy?row('DXY',f(A.dxy.price,2)+' <b class="'+(A.dxy.trend>0?'up':A.dxy.trend<0?'dn':'mu')+'">'+(A.dxy.trend>0?'🔺 UP':A.dxy.trend<0?'🔻 DOWN':'▫️ FLAT')+'</b> ('+(A.dxy.chgPct>0?'+':'')+f(A.dxy.chgPct,2)+'% 1h)'):'<div class="mu">DXY data নেই</div>')+ns);
 var lg=(D.log||[]);h+=card('Signal History (শেষ '+lg.length+'টি)',lg.length?'<table><tr><th>সময় (BDT)</th><th>Side</th><th>Setup</th><th>Conf</th><th>Entry</th></tr>'+lg.map(function(x){return '<tr><td>'+dt12(x.t)+'</td><td class="'+(x.dir>0?'up':'dn')+'"><b>'+(x.dir>0?'BUY':'SELL')+'</b></td><td>'+esc(x.setup)+'</td><td>'+x.conf+'%</td><td>'+f(x.px,d)+'</td></tr>'}).join('')+'</table>':'<div class="mu">এখনো কোনো signal পাঠানো হয়নি।</div>');
 document.getElementById('app').innerHTML=h;
 document.getElementById('upd').textContent='আপডেট: '+t12(D.serverTime,true)+' BDT · প্রতি ৩০ সেকেন্ডে রিফ্রেশ · data: '+D.src;
}
function tabs(){document.querySelectorAll('.tab').forEach(function(b){b.classList.toggle('on',b.dataset.s===SYM)})}
function load(){
 fetch('/api/analytics?sym='+SYM+'&key='+encodeURIComponent(KEY)).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||('HTTP '+r.status));return j})}).then(function(j){D=j;document.getElementById('err').innerHTML='';render()}).catch(function(e){document.getElementById('err').innerHTML='<div class="err">⚠️ '+esc(e.message)+(KEY?'':' — URL এ ?key=DASH_KEY দিন')+'</div>'})
}
document.querySelectorAll('.tab').forEach(function(b){b.onclick=function(){SYM=b.dataset.s;D=null;document.getElementById('app').innerHTML='';tabs();load()}});
tabs();load();setInterval(load,30000);
window.__render=render;window.__setData=function(x){D=x};
})();
</script></body></html>`;
