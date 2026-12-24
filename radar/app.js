import {cnDate,fresh,tradingWindow,evaluate,prepareExact,applyCostBaseline,applyHoldingCycles,migrateDailyMonitoring,applyAssetMonitoring,normalizeShortVersion,shortVersionLabel,eventShortVersion,eventLongVersion,NEW_LONG_RULE_DAY,usesIndependentLong,minuteReplayCutoff} from './engine.js?v=a94f9e964931';
import {directionValue,minuteSamples,reconcileSignals,mergeHistoricalTransitions,isCurrentSample,summarizeShortRules,summarizeClosingSignals,signalStateKey} from './transitions.js?v=a94f9e964931';
import {eventDay,triggeredToday,sortPoolRows,journalRecords,versionEvents,versionJournalDetails,closingJournalSummary,hasLongVersions,hasVersionedLongDetail} from './journal.js?v=a94f9e964931';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key='position-radar-pages-public-v1',startDate='2026-09-21',initialization='current-cost-20260921';let storageOK=true;function read(){try{return JSON.parse(localStorage.getItem(key)||'{}')}catch{storageOK=false;return {}}}
let saved=read(),positions=saved.positions||{},events=Array.isArray(saved.events)?saved.events:[],signalStates=saved.signalStates||{},historicalTransitions=[],sampleCache=new Map(),pool=[],costBaseline=null,exactData={},feedMeta={},quotes=new Map(),checks=new Map(),selected=null,view='all',ruleView='long',paused=false,loading=false,connected=false,lastRefresh=null,sound=false,audio=null,historyToken=0;
const versionPreferenceKey='position-radar-short-version';
let shortVersion='no-profit';try{const preference=localStorage.getItem(versionPreferenceKey);if(preference)shortVersion=normalizeShortVersion(preference)}catch{}
let sampleCaches={classic:new Map(),'no-profit':new Map()};
const displayedEvents=()=>versionEvents(events,shortVersion,pool);
const recordVersion=e=>e.type==='short'?eventShortVersion(e):hasLongVersions(e,pool.find(h=>h.code===e.code)?.assetType)?eventLongVersion(e):null;
const journalLongLabel=day=>day>=NEW_LONG_RULE_DAY?shortVersionLabel(shortVersion)+'多信号':'多信号';
function renderVersion(){for(const b of $$('[data-short-version]')){const active=b.dataset.shortVersion===shortVersion;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))}$('#shortVersionNote').textContent=shortVersion==='no-profit'?(publicMode?'新版 · 多信号不看行业排名':'新版 · 多信号不看行业排名，空信号无盈利门槛'):(publicMode?'旧版 · 股票多信号须行业前10':'旧版 · 股票多信号须行业前10，空信号保留盈利门槛');$('#shortColumnTitle').textContent=publicMode&&!pool.some(publicShortEnabled)?'监控方向':shortVersionLabel(shortVersion)+'空信号';$('.strategy-note').textContent=publicMode?'新版股票多信号取消昨日行业前10要求，旧版保留。'+(pool.some(publicShortEnabled)?'持仓空信号由本机核验。':''):'新版股票多信号取消昨日行业前10要求，旧版保留。两版分别核验并记档；ETF和指数的多信号规则不变。'}
let localMode=false,publicMode=false,cloudReady=false,revision=null,persistQueue=Promise.resolve();
let shortSummaries=new Map(),dailyJournal=null,journalDates=[],journalVersion=0,journalDate=cnDate(),journalFollowsToday=true,journalLoading=false,journalError='',journalRequest=0,eventLimit=80;const journalCache=new Map();
function cache(){try{localStorage.setItem(key,JSON.stringify({positions,events,signalStates}))}catch{storageOK=false}}
function save(){cache();const state=structuredClone({positions:publicMode?{}:positions,events,signalStates,...(dailyJournal?{dailyJournal}: {})});persistQueue=persistQueue.then(async()=>{if(!cloudReady)throw Error('记录尚未连接，当前更改仅保留在本机');const r=await fetch('/api/state',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({state,revision})}),d=await r.json();if(!r.ok){cloudReady=false;throw Error(d.error||'记录保存失败，请刷新重试')}revision=d.revision;journalDates=d.journalDates||journalDates;renderJournalDates()}).catch(e=>{cloudReady=false;toast(e.message)});return persistQueue}
async function loadState(){await persistQueue;const r=await fetch('/api/state',{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error||'记录暂不可用');revision=d.revision;cloudReady=true;if(d.exists){positions=publicMode?{}:d.state.positions||{};events=d.state.events||[];signalStates=d.state.signalStates||{};journalDates=d.state.journalDates||[];journalVersion=d.state.journalVersion||0;cache()}const migrated=migrateDailyMonitoring(positions);positions=migrated.positions;let changed=migrated.count>0||'pendingJournals' in (d.state||{});const merged=mergeHistoricalTransitions(events,journalVersion?[]:historicalTransitions);changed=changed||JSON.stringify(merged)!==JSON.stringify(events);events=merged;if(!publicMode){const cycles=applyHoldingCycles(positions,pool);positions=cycles.positions;changed=changed||cycles.count>0;for(const h of pool){if(h.poolType==='watch')continue;if(!positions[h.code]){positions[h.code]={id:crypto.randomUUID(),date:h.monitorStartDate||startDate,pendingCost:true,basis:h.monitorMode==='price-only'?'reference':'factor',monitorMode:h.monitorMode||'signals',origin:'current-cost',initialization};changed=true}}const imported=applyCostBaseline(positions,costBaseline,exactData);positions=imported.positions;changed=changed||imported.count>0;const assetMigration=applyAssetMonitoring(positions,pool);positions=assetMigration.positions;changed=changed||assetMigration.count>0;}if(changed||!d.exists&&(Object.keys(positions).length||events.length)){save();await persistQueue;if(!cloudReady)throw Error('监控起点保存失败，请刷新重试')}}

const quoteMoney=(h,x)=>Number.isFinite(x)?x.toFixed(h?.priceDecimals||2):'—';
const recordMoney=(code,x)=>quoteMoney(pool.find(h=>h.code===code),x);
const isWatchOnly=h=>h?.poolType==='watch'&&!h.accounts?.length;
const watchStatus=h=>h?.assetType==='index'?'指数观察':h.watchStatus||'已清仓';
const longCount=(h,version=shortVersion,day=cnDate())=>h?.assetType==='index'?4:h?.assetType==='etf'||version==='no-profit'&&usesIndependentLong(h?.assetType,day)?5:6;
const recordUnit=code=>pool.find(h=>h.code===code)?.assetType==='index'?'点':'元';
const watchDescription=h=>h.assetType==='index'?'指数观察':h.watchReason||((h.watchAccounts||[]).join('、')+watchStatus(h));
const heldPool=()=>pool.filter(h=>!isWatchOnly(h));
const watchPool=()=>pool.filter(isWatchOnly);
const publicShortEnabled=h=>publicMode&&h?.poolType==='held'&&h.publicShortSignals===true&&h.monitorMode!=='price-only';
function publicShortCheck(h,version=shortVersion,q=quotes.get(h?.code)){
 if(!publicShortEnabled(h)||!q?.time)return null;
 const check=feedMeta.shortSignals?.[h.code]?.[version],quoteTime=Date.parse(q.time),sampleTime=Date.parse(check?.sampleTime);
 if(!check||!Number.isFinite(quoteTime)||Date.parse(check.quoteTime)!==quoteTime||!Number.isFinite(sampleTime)||sampleTime>minuteReplayCutoff(q,feedMeta.intraday?.[h.code])||cnDate(new Date(sampleTime))!==cnDate(new Date(quoteTime)))return null;
 return check;
}
function publicShortCurrent(h,version=shortVersion,q=quotes.get(h?.code),now=new Date()){
 const check=publicShortCheck(h,version,q);
 return connected&&tradingWindow(now)&&check&&isCurrentSample({quote:{...q,time:check.sampleTime}},q,now)?check:null;
}
function publicShortSummary(h,now=new Date(),version=shortVersion){
 const check=publicShortCheck(h,version);
 return check&&cnDate(new Date(check.sampleTime))===cnDate(now)&&Array.isArray(check.summary)?check.summary.filter(r=>typeof r?.id==='string'&&/^S\d+$/.test(r.id)&&typeof r.title==='string'&&Number.isInteger(r.episodes)&&r.episodes>0&&['firstTriggeredAt','latestTriggeredAt','lastSatisfiedAt'].every(key=>typeof r[key]==='string'&&Number.isFinite(Date.parse(r[key])))): [];
}
const publicHoldingGroup=h=>typeof h?.holdingGroup==='string'&&h.holdingGroup.trim()||'持仓';
const publicHoldingTitle=(held=heldPool())=>{
 if(!held.length)return '大账户';
 const group=publicHoldingGroup(held[0]);
 return held.every(h=>publicHoldingGroup(h)===group)?group:'持仓';
};
function configurePoolView(){
 const held=heldPool(),watch=watchPool(),hasHoldings=held.length>0;
 $('main').classList.toggle('watch-only',!hasHoldings);
 if(!hasHoldings&&!publicMode)$('.private').textContent='私有观察池';
 $('#allCount').textContent=held.length;
 $('#watchCount').textContent=watch.length;
 $('.metrics article:first-child footer').textContent=hasHoldings?'持仓 '+held.length+' · 观察 '+watch.length:'观察 '+watch.length+' · 监控多信号';
 selectView(hasHoldings?'all':'watch');
}
function selectView(next){view=next;for(const button of $$('[data-view]')){const active=button.dataset.view===view;button.classList.toggle('active',active);button.setAttribute('aria-selected',String(active))}}
const monitorPosition=h=>publicMode||isWatchOnly(h)?{date:h.monitorStartDate,monitorMode:publicMode?'long-only':h.monitorMode,assetType:h.assetType,priceDecimals:h.priceDecimals}:positions[h.code]?{...positions[h.code],monitorMode:h.monitorMode||'signals',assetType:h.assetType||'stock',priceDecimals:h.priceDecimals||2}:null;
const strategyPool=()=>pool.filter(h=>h.monitorMode!=='price-only');
const costMoney=(p,x)=>Number.isFinite(x)?x.toFixed(p?.costDecimals||2):'—';
const money=x=>Number.isFinite(x)?x.toFixed(2):'—',pct=x=>Number.isFinite(x)?(x>=0?'+':'')+x.toFixed(2)+'%':'—',direction=x=>x>0?'up':x<0?'down':'',amount=x=>Number.isFinite(x)?(x/1e8).toFixed(2)+' 亿':'—',tm=x=>x?new Date(x).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'—';
function toast(text){const el=document.createElement('div');el.className='toast';el.textContent=text;$('#toasts').append(el);setTimeout(()=>el.remove(),6500)}
function beep(){if(!sound||!audio)return;const osc=audio.createOscillator(),g=audio.createGain();osc.connect(g);g.connect(audio.destination);osc.frequency.value=660;g.gain.setValueAtTime(.12,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.4);osc.start();osc.stop(audio.currentTime+.4)}
function notify(event){toast(event.message);beep();if('Notification'in window&&Notification.permission==='granted'){try{new Notification(event.type==='test'?'雷达测试提醒':'持仓雷达 · '+event.name,{body:event.message,tag:event.id})}catch{}}}
function addEvent(event){const current=read(),existing=Array.isArray(current.events)?current.events:events;if(existing.some(x=>x.id===event.id))return false;events=[event,...existing];save();notify(event);return true}
function shortSample(record){if(publicMode)return null;return record.shortSnapshot||sampleCaches[eventShortVersion(record)]?.get(record.code)?.find(s=>s.quote.time.slice(0,16)===record.time?.slice(0,16))}
function s8Detail(check){const s=check.s8;if(!s)return '';if(!s.enabled)return '第8条自 2026-09-22 14:01 起参与判断，此前记录按原规则保留。';const number=x=>Number.isFinite(x)?x.toLocaleString('zh-CN',{maximumFractionDigits:4}):'待数据';return 'T='+s.startDate+'；T−5='+s.baselineDate+'，基准收盘 '+number(s.baselineClose)+' 元；昨日同口径收盘 '+number(s.previousClose)+' 元，涨幅 '+number(Number.isFinite(s.growth)?s.growth*100:null)+'%。成交额比较 '+(s.amountDates?.join('、')||'等待前5交易日')+'；最大值 '+number(s.max5Amount)+' 元，2倍门槛 '+number(Number.isFinite(s.max5Amount)?s.max5Amount*2:null)+' 元；当前 '+number(s.currentAmount)+' 元。'}
function renderShortContext(h,c){
 const el=$('#shortContext');el.hidden=publicMode&&!publicShortEnabled(h)||isWatchOnly(h)||h.monitorMode==='price-only';if(el.hidden)return;
 const prior=displayedEvents().filter(e=>e.code===h.code&&e.type==='short'&&!e.supersededBy&&e.transition!=='invalidated'&&(e.tradeDate||e.time?.slice(0,10))===cnDate()).sort((a,b)=>Date.parse(a.time)-Date.parse(b.time));
 const q=publicMode?null:sampleCache.get(h.code)?.at(-1)?.quote,gate=publicMode?'由本机按完整分钟核验，公开页不显示账户和成本。':shortVersion==='no-profit'?'新版不设盈利门槛；其余条件保持一致。':Number.isFinite(c.cost)?'带“盈利 >5%”的条款要求价格 > '+(c.cost*1.05).toFixed(4)+' 元；当前分钟价 '+quoteMoney(h,q?.price)+' 元。':'';
 const summary=shortSummaries.get(h.code)||[],current=publicMode?!!publicShortCurrent(h):connected&&tradingWindow()&&isCurrentSample(sampleCache.get(h.code)?.at(-1),quotes.get(h.code));
 if(!prior.length&&!summary.length){el.hidden=true;el.innerHTML='';return;}
 const rows=summary.map(r=>{const live=c.short?.find(x=>x.id===r.id),value=current&&!live?.disabled?live?.value:null;return '<li><div class="short-rule-heading"><b>第'+r.id.slice(1)+'条 · '+escape(r.title)+'</b><span class="tag '+(value===true?'hit':'inactive')+'">'+(value===true?'当前满足':value===false?'当前未满足':tradingWindow()?'当前待核验':'非监控时段')+'</span></div><p>首次 '+tm(r.firstTriggeredAt).slice(0,5)+' · 最近触发 '+tm(r.latestTriggeredAt).slice(0,5)+' · 共 '+r.episodes+' 段<br>最近满足 '+tm(r.lastSatisfiedAt).slice(0,5)+'</p></li>'}).join('');
 el.innerHTML='<strong>今日触发过的'+shortVersionLabel(shortVersion)+'空信号'+(summary.length?' · '+summary.length+' 种':'')+'</strong>'+(rows?'<ul class="short-rule-list">'+rows+'</ul><p class="short-summary-note">按已保存分钟逐项核验；同段可包含多条，段数不等于提醒次数。</p>':prior.length?'<p>今日已有空信号记录，等待分钟数据汇总具体条款。</p>':'<p>'+(q?.time?.slice(0,10)===cnDate()?'截至 '+q.time.slice(11,16)+'，已核验分钟暂无空信号。':'等待今日分钟数据。')+'</p>')+'<p>历史触发持续保留；“当前未满足”不代表风险解除，也不是买入信号。</p>'+(ruleView==='short'&&gate?'<p>'+gate+'</p>':'');
}
function shortRuleLabels(h){
 if(publicMode&&!publicShortEnabled(h)||isWatchOnly(h)||h.monitorMode==='price-only')return '';
 const rows=shortSummaries.get(h.code)||[],now=new Date(),inSession=tradingWindow(now),c=checks.get(h.code),p=visiblePosition(h.code);
 const current=publicMode?!!publicShortCurrent(h,shortVersion,quotes.get(h.code),now):connected&&inSession&&p&&!p.pendingCost&&c?.eligible!==false&&isCurrentSample(sampleCache.get(h.code)?.at(-1),quotes.get(h.code),now);
 const groups=[{label:'当前满足',rows:[]},{label:'今日曾触发（当前未满足）',rows:[]},{label:inSession?'今日触发（当前待核验）':'今日触发（非监控时段）',rows:[]}];
 for(const r of rows){const live=c?.short?.find(x=>x.id===r.id),value=current&&!live?.disabled?live?.value:null;groups[value===true?0:value===false?1:2].rows.push(r);}
 return groups.filter(g=>g.rows.length).map(g=>'<span class="short-rule-labels">'+g.label+'：'+g.rows.map(r=>escape(r.title)).join('、')+'</span>').join('');
}
function shortRuleHistory(id){const row=(shortSummaries.get(selected)||[]).find(r=>r.id===id);return row?'<span class="condition-history">今日触发 '+row.episodes+' 段 · 首次 '+row.firstTriggeredAt.slice(11,16)+' · 最近触发 '+row.latestTriggeredAt.slice(11,16)+'</span>':'';}
function journalEventSource(){return journalDate===cnDate()?events:journalCache.get(journalDate)?.events||events.filter(e=>eventDay(e)===journalDate)}
function visibleDailyJournal(){
 const local=dailyJournal?.date===journalDate?dailyJournal:null;
 if(!publicMode)return local;
 // Public long closes are checked in the browser; the short side belongs only
 // to the authorised local-market calculation carried by the same feed.
 const details=version=>{
  const current=versionJournalDetails(local,version);
  const closing={...current?.closing},summaries={...current?.summaries};
  for(const h of pool){
   const existing=closing[h.code],check=publicShortCheck(h,version),close=check?.closing;
   if(publicShortEnabled(h)){
    const validClose=close?.complete===true&&close.time?.slice(0,16)===journalDate+'T15:00'&&Number.isFinite(close.price);
    if(existing||validClose)closing[h.code]={...existing,shortVersion:version,assetType:existing?.assetType||h.assetType||'stock',name:h.name,short:{applicable:true,value:null},shortClose:validClose?close:null};
    const summary=publicShortSummary(h,new Date(journalDate+'T15:00:00+08:00'),version);
    if(summary.length)summaries[h.code]=summary;
   }else if(existing)closing[h.code]={...existing,short:{applicable:false,value:null}};
  }
  return current||Object.keys(closing).length||Object.keys(summaries).length?{...current,closing,summaries}:null;
 };
 const original=details('classic'),modern=details('no-profit');
 return original||modern?{...original,date:journalDate,shortVersions:{...local?.shortVersions,...(modern?{'no-profit':modern}:{})}}:null;
}
function pendingVersionReplay(){
 const journal=journalDate===cnDate()?dailyJournal:journalCache.get(journalDate),data=versionJournalDetails(journal,shortVersion);
 if(shortVersion!=='no-profit')return false;
 if(!data)return true;
 if(journalDate<NEW_LONG_RULE_DAY)return false;
 const code=$('#eventStock').value,eligible=strategyPool().filter(h=>(!code||h.code===code)&&(!h.monitorStartDate||h.monitorStartDate<=journalDate)&&usesIndependentLong(h.assetType,journalDate));
 return eligible.some(h=>!hasVersionedLongDetail(data.coverage?.[h.code],h.assetType,journalDate,shortVersion));
}
function renderJournalDates(){
 $('#eventDate').value=journalDate;$('#eventDate').max=cnDate();
 const dates=[...new Set([cnDate(),...journalDates,...events.map(eventDay).filter(Boolean)])].sort().reverse();
 $('#journalDates').innerHTML=dates.slice(0,7).map(d=>'<button data-journal-date="'+escape(d)+'" class="'+(d===journalDate?'active':'')+'" aria-pressed="'+(d===journalDate)+'">'+(d===cnDate()?'今天 · ':'')+escape(d)+'</button>').join('');
}
function renderJournalSummary(visible,filter){
 const archive=journalDate===cnDate()?visibleDailyJournal():journalCache.get(journalDate),data=versionJournalDetails(archive,shortVersion),coverage=Object.entries(data?.coverage||{}).filter(([code,row])=>hasVersionedLongDetail(row,pool.find(h=>h.code===code)?.assetType,journalDate,shortVersion)).map(([,row])=>row),latest=coverage.map(x=>x.lastMinute).sort().at(-1);
 const count=type=>visible.filter(e=>e.type===type&&e.transition!=='invalidated'&&(!filter||e.code===filter)).length;
 $('#journalSummary').textContent=journalLoading?'正在读取 '+journalDate+' 的记录…':journalError?journalError:journalDate+' · '+journalLongLabel(journalDate)+' '+count('long')+' 段 · '+shortVersionLabel(shortVersion)+'空信号 '+(shortVersion==='no-profit'&&!data?'尚未回放':count('short')+' 段')+(coverage.length?' · 已核验 '+coverage.length+' 只，截至 '+latest.slice(11,16):' · 已保存的历史信号记录');
 $('#journalRetry').hidden=!journalError;$('#export').disabled=journalLoading||!!journalError;
 const summaries=Object.entries(data?.summaries||{}).filter(([code,rows])=>rows.length&&(!filter||code===filter));
 const closing=closingJournalSummary(archive,shortVersion,journalDate,pool,filter);
 const closingGroup=(type,title)=>{const group=closing[type];return '<article class="closing-group '+type+'"><h4>'+title+' <span>'+group.matches.length+' 只'+(group.pending?' · '+group.pending+' 只待核验':'')+(group.blocked?' · '+group.blocked+' 只T+1暂不判断':'')+'</span></h4>'+(group.matches.length?'<ul>'+group.matches.map(row=>'<li><div><strong>'+escape(row.name)+'</strong><span>'+recordMoney(row.code,row.price)+' '+recordUnit(row.code)+'</span></div>'+(type==='short'?'<p>'+row.shortTitles.map(escape).join('、')+'</p>':'')+'</li>').join('')+'</ul>':'<p class="closing-empty">'+(group.pending?'等待完整收盘数据，暂不能确认名单。':group.blocked?'暂无已确认满足的标的；T+1标的暂不判断。':'收盘时无满足条件的标的。')+'</p>')+'</article>'};
 const waiting=journalDate===cnDate()&&new Date().toLocaleTimeString('en-GB',{timeZone:'Asia/Shanghai',hour12:false})<'15:00:00';
 const closingBody=journalLoading||journalError?'<p class="closing-note">'+escape(journalError||'正在读取收盘记录…')+'</p>':closing.verified||closing.shortVerified?'<div class="closing-grid">'+closingGroup('long',journalLongLabel(journalDate))+closingGroup('short',shortVersionLabel(shortVersion)+'空信号')+'</div><p class="closing-note">多信号已核验 '+closing.verified+' / '+closing.rows.length+' 只。按 15:00 最后完整分钟判断；仅盘中触发、收盘已不满足的不计入。观察池仅统计多信号。</p>':'<p class="closing-note">'+(waiting?'等待收盘核验；盘中触发记录继续保存在下方。':'该日尚无完整的收盘核验记录，暂不能确认收盘名单。')+'</p>';
 $('#journalRules').innerHTML='<section class="closing-summary" aria-label="截至收盘仍满足的信号"><div class="closing-heading"><h3>截至收盘仍满足</h3><span>'+escape(journalDate)+' · 15:00</span></div>'+closingBody+'</section>'+(summaries.length?'<details><summary>当日触发过的'+shortVersionLabel(shortVersion)+'空信号条款 · '+summaries.length+' 只标的</summary><ul>'+summaries.map(([code,rows])=>'<li><strong>'+escape(data.coverage?.[code]?.name||pool.find(h=>h.code===code)?.name||code)+'</strong>：'+rows.map(r=>escape(r.title)+'（'+r.episodes+'段，首次 '+r.firstTriggeredAt.slice(11,16)+'）').join('；')+'</li>').join('')+'</ul></details>':'');
}
async function chooseJournalDate(date){if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return;journalDate=date;journalFollowsToday=date===cnDate();eventLimit=80;journalError='';await loadJournal(true)}
async function loadJournal(force=false){
 const day=journalDate,token=++journalRequest;
 if(day===cnDate()||journalCache.has(day)&&!force){journalLoading=false;journalError='';renderEvents();return;}
 journalLoading=true;journalError='';renderEvents();
 try{const response=await fetch('/api/journal?date='+encodeURIComponent(day),{cache:'no-store'}),data=await response.json();if(!response.ok)throw Error(data.error||'历史记录读取失败，请重试');journalCache.set(day,data)}catch(e){if(token===journalRequest)journalError=e.message}finally{if(token===journalRequest){journalLoading=false;renderEvents()}}
}
function renderEvents(){
 renderJournalDates();const filter=$('#eventStock').value,visible=journalRecords(versionEvents(journalEventSource(),shortVersion,pool),journalDate),shown=visible.filter(e=>!filter||e.code===filter);renderJournalSummary(visible,filter);
 $('#signalCount').innerHTML=journalRecords(displayedEvents(),cnDate()).filter(e=>e.type!=='test'&&e.transition!=='invalidated').length+' <small>段</small>';$('#eventCount').textContent=shown.length;
 $('#events').innerHTML=shown.length?shown.slice(0,eventLimit).map(e=>{
  const dateTime=x=>x?escape(new Date(x).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'})):'—',off=e.transition==='invalidated',v2=e.version===2;
  const version=recordVersion(e),versionPrefix=version?shortVersionLabel(version)+' · ':'';
  const label=versionPrefix+(e.type==='test'?'测试':off&&e.type==='short'?'空条件不再满足':(e.type==='short'?'空':'多')+'信号'+(off?'失效':e.transition==='reactivated'?'再次生效':v2?'生效':''));
  const timing=v2?'<b>第 '+e.episode+' 段 · '+dateTime(e.time).slice(0,16)+' · '+recordMoney(e.code,e.price)+' '+recordUnit(e.code)+'</b><span>'+escape(e.reason)+'</span>':e.replay?'<b>分钟回放最早满足 '+dateTime(e.replay.firstSatisfiedAt).slice(0,16)+' · '+recordMoney(e.code,e.replay.price)+' '+recordUnit(e.code)+'</b>':'<b>'+escape(e.reason||e.message)+'</b>';
  const audit=e.type==='short'&&shortSample(e)?'<button class="audit-link" data-short-audit="'+escape(e.id)+'">查看空条件 ↗</button>':e.snapshot||e.replay?'<button class="audit-link" data-audit="'+escape(e.id)+'">查看'+(e.snapshot?.conditionCount||e.replay?.conditionCount||longCount(pool.find(h=>h.code===e.code),version||'classic',eventDay(e)))+'项核验 ↗</button>':'';
  const interval=v2&&!off&&e.invalidatedAt?'<br>于 '+tm(e.invalidatedAt)+(e.type==='short'?' 条件不再满足':' 失效')+' · '+recordMoney(e.code,e.invalidatedPrice)+' '+recordUnit(e.code):'';
  const observed=off?(e.type==='short'?'原提醒保留 · 不代表风险解除':'分钟核验 · 失效记录'):e.replayOnly?'历史补查 · 未在当时发送提醒':e.type==='test'?dateTime(e.time):'网页观察 '+dateTime(e.observedQuoteTime||e.quoteTime||e.time)+' · '+recordMoney(e.code,e.observedPrice??e.price)+' '+recordUnit(e.code)+(e.detectedAt?'<br>检测于 '+dateTime(e.detectedAt):'');
  return '<div class="event"><span class="tag '+(off?'inactive':e.type==='short'?'hit':e.type==='long'?'long':'')+'">'+label+'</span><strong>'+escape((e.poolScope==='watch'?'[观察池] ':e.type==='long'&&e.poolScope==='held-and-watch'?'[持仓/观察] ':e.costLabel?'['+e.costLabel+'] ':e.account?'['+e.account+'] ':'')+(e.name||'提醒测试'))+'</strong><span class="event-reason">'+timing+audit+'</span><small>'+observed+interval+'</small></div>';
 }).join('')+(shown.length>eventLimit?'<button class="journal-more" id="moreEvents">再显示80条（尚有'+(shown.length-eventLimit)+'条）</button>':''):'<div class="empty">'+(journalLoading?'正在读取该日记录…':journalError?'历史记录读取失败':pendingVersionReplay()?'新版信号该日尚未完成回放':journalDate===cnDate()?'今日暂无信号记录':journalDates.includes(journalDate)?'该日暂无信号记录':'该日期暂无已保存的监控记录')+'<span>'+escape(journalError||'生效、失效、再次生效分别保留；历史查询不会重新发送提醒。')+'</span></div>';
}

function visiblePosition(code){if(publicMode||isWatchOnly(pool.find(h=>h.code===code)))return null;const p=positions[code],account=$('#account').value;return account&&p?.account&&p.costScope!=='pool'&&account!==p.account?null:p}
const pnlNumber=new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'exceptZero'});
function holdingPnl(h,q,p){
 if(isWatchOnly(h)||!Number.isFinite(q?.price)||q.price<=0)return null;
 let pnl;
 if(publicMode)pnl=feedMeta.pnl?.[h.code];
 else if(!p?.pendingCost&&Number.isFinite(p?.price)&&p.price>0&&Number.isFinite(p.shares)&&p.shares>0)pnl={amount:(q.price-p.price)*p.shares,rate:(q.price/p.price-1)*100};
 return Number.isFinite(pnl?.amount)&&Number.isFinite(pnl?.rate)?pnl:null;
}
function renderPnl(h,q,p){
 const pnl=holdingPnl(h,q,p);
 return '<td class="num pnl-cell holding-only">'+(pnl?'<span class="pnl-amount '+direction(pnl.amount)+'">'+pnlNumber.format(pnl.amount)+' 元</span><span class="pnl-rate '+direction(pnl.rate)+'">'+pnlNumber.format(pnl.rate)+'%</span>':'<span class="pnl-missing">—</span>')+'</td>';
}
function status(h,now=new Date()){
 const c=checks.get(h.code),q=quotes.get(h.code),p=visiblePosition(h.code),state=signalStates[h.code];
 if(!connected)return {long:'暂停判断 · 断线',short:'暂停判断 · 断线'};
 if(!q?.time)return {long:'等待行情',short:'等待行情'};
 if(h.monitorMode==='price-only')return {long:'仅价格监控',short:'仅价格监控'};
 const publicShort=publicMode&&publicShortEnabled(h),onlyLong=isWatchOnly(h)||publicMode&&!publicShort;
 if(!tradingWindow(now))return {long:'休市 · 查看记录',short:onlyLong?'仅监控多信号':!publicMode&&p?.pendingCost?'空信号待成本':'休市 · 查看记录'};
 const day=cnDate(now),sample=sampleCache.get(h.code)?.at(-1),current=isCurrentSample(sample,q,now);
 const stateFor=type=>state?.[signalStateKey(type,shortVersion,h.assetType,day)];
 const valueFor=type=>current?directionValue(c,type):null;
 const label=(type,v,st)=>{
  const prior=st?.tradeDate===day&&st.episode>0;
  return v===null?(type==='short'&&prior?'曾触发 · 当前待核验':'暂停判断 · 待数据'):v?'当前有效':prior?(type==='short'?'曾触发 · 当前未满足':'已失效'):'未满足';
 };
 const value=valueFor('long'),st=stateFor('long'),longActive=value===true;
 const longSince=longActive&&st?.tradeDate===day&&st.phase==='active'&&!st.paused&&st.activeSince?.slice(0,10)===day&&Date.parse(st.activeSince)<=Date.parse(sample.quote.time)?st.activeSince:null;
 const longStatus={long:label('long',value,st),longActive,longSince};
 if(publicShort){
  const result=publicShortCurrent(h,shortVersion,q,now),prior=(shortSummaries.get(h.code)||[]).length>0;
  return {...longStatus,short:result?.value===true?'当前有效':result?.value===false?(prior?'曾触发 · 当前未满足':'未满足'):prior?'曾触发 · 当前待核验':'暂停判断 · 待核验'};
 }
 return {...longStatus,short:onlyLong?'仅监控多信号':!p||p.pendingCost?'空信号待成本':c?.eligible===false?'T+1 后监控':label('short',valueFor('short'),stateFor('short'))};
}

let poolSort='none';
function renderRows(){const query=$('#search').value.trim().toLowerCase(),account=$('#account').value;const scope=view==='all'?heldPool():view==='watch'?watchPool():pool;let shown=scope.filter(h=>(!account||(view==='watch'?h.watchAccounts||[]:view==='all'?h.accounts:[...h.accounts,...h.watchAccounts||[]]).includes(account))&&(!query||h.name.toLowerCase().includes(query)||h.code.toLowerCase().includes(query)));const now=new Date(),todayHits=triggeredToday(displayedEvents(),cnDate(now));if(view==='triggered')shown=shown.filter(h=>todayHits.has(h.code));if(view==='missing')shown=shown.filter(h=>checks.get(h.code)?.missing||!quotes.get(h.code)?.price);
const statuses=new Map(shown.map(h=>[h.code,status(h,now)]));
shown=sortPoolRows(shown,todayHits,quotes,poolSort,statuses);
const next=shown.some(h=>h.code===selected)?selected:shown[0]?.code||null,selectionChanged=next!==selected;selected=next;
const emptyMessage=view==='all'&&!scope.length?'暂无持仓':'没有符合筛选条件的标的';
$('#rows').innerHTML=shown.length?shown.map(h=>{const q=quotes.get(h.code),s=statuses.get(h.code),p=visiblePosition(h.code);return '<tr data-code="'+h.code+'" class="'+(h.code===selected?'selected':'')+'"><td><button class="stock-link" data-code="'+h.code+'">'+escape(h.name)+'</button><span class="stock-sub">'+h.code+' · '+escape(isWatchOnly(h)?'观察池 · '+watchStatus(h):h.sector)+'</span>'+(todayHits.has(h.code)?'<span class="today-priority">今日触发 '+[...todayHits.get(h.code).directions].map(x=>x==='long'?'多':'空').join(' / ')+' · '+todayHits.get(h.code).latest.slice(11,16)+'</span>':'')+'</td><td class="num price">'+quoteMoney(h,q?.price)+(h.assetType==='index'?' 点':'')+'</td>'+renderPnl(h,q,p)+'<td class="num holding-only">'+(publicMode?(isWatchOnly(h)?'观察池':escape(publicHoldingGroup(h))):costMoney(p,p?checks.get(h.code)?.cost:null)+'<span class="stock-sub">'+escape(isWatchOnly(h)?watchStatus(h)+(h.assetType==='index'?' · 点位监控':' · 无需成本'):p?.pendingCost?'未提供成本':p?.costLabel||p?.account||'未录入')+'</span>')+'</td><td class="num '+direction(q?.change)+'">'+pct(q?.change)+'</td><td><span class="tag '+(s.longActive?'long':'unknown')+'">'+s.long+'</span>'+(s.longSince?'<time class="long-since" datetime="'+escape(s.longSince)+'">'+escape(s.longSince.slice(11,16))+' 生效</time>':'')+'</td><td class="holding-only"><span class="tag '+(s.short==='当前有效'?'hit':'unknown')+'">'+(publicMode&&!pool.some(publicShortEnabled)?'多信号':s.short)+'</span>'+shortRuleLabels(h)+'</td><td class="time">'+(q?.time?q.time.slice(5,10)+' '+tm(q.time):'等待行情')+'</td><td><button class="chevron" data-code="'+h.code+'" aria-label="查看'+escape(h.name)+'">›</button></td></tr>'}).join(''):'<tr><td colspan="'+(heldPool().length?9:6)+'" class="empty">'+emptyMessage+'</td></tr>';
$('#rowCount').textContent='显示 '+shown.length+' / '+scope.length+' 个'+(view==='watch'?'观察标的':'标的');const held=heldPool();$('.metrics article:last-child > span').textContent=publicMode?publicHoldingTitle(held):held.length?'已填写当前成本':'当前持仓';$('#positionCount').innerHTML=publicMode?held.length+' <small>只</small>':held.length?held.filter(h=>positions[h.code]&&!positions[h.code].pendingCost).length+' <small>/ '+held.length+' 已填写</small>':'0 <small>只</small>';$('.metrics article:last-child footer').textContent=publicMode?(held.some(publicShortEnabled)?'展示已授权持仓的多空信号':'仅展示持仓归属与多信号'):held.length?'观察池无需成本 · 持仓沿用原基准':'全部标的在观察池 · 无需填写成本';$('#bulkCost').hidden=publicMode;$('#bulkCost').disabled=publicMode||!held.length;$('#bulkCost').textContent=held.length?'填写持仓成本':'暂无持仓';if(selectionChanged){renderDetail();loadHistory()}
}
function renderDetail(){const h=pool.find(x=>x.code===selected);$('#detailSelect').value=h?.code||'';if(!h){$('#selectedName').textContent='没有符合筛选条件的标的';$('#selectedCode').textContent='';$('#selectedSector').textContent='调整搜索或账户筛选后查看';$('#selectedPrice').textContent='—';$('#selectedChange').textContent='';$('#quoteMeta').textContent='';$('#conditions').innerHTML='';$('#shortContext').hidden=true;$('#showShort').hidden=true;$('.position-box + .fine').hidden=true;$('#conditionTime').textContent='';$('#positionNote').textContent='';$('#setup').hidden=true;return;}const q=quotes.get(selected),p=visiblePosition(selected),c=publicMode||isWatchOnly(h)||p===positions[selected]?checks.get(selected)||evaluate({},null,{},new Date(),shortVersion):evaluate({...q,monitorMode:h.monitorMode,assetType:h.assetType||'stock'},monitorPosition(h),exactData[selected]||{},new Date(),shortVersion);$('#selectedName').textContent=h.name;$('#selectedCode').textContent=h.code;$('#selectedSector').textContent=isWatchOnly(h)?'观察池 · '+watchDescription(h):publicMode?publicHoldingGroup(h)+' · '+h.sector:h.sector+' · '+(h.accounts.length?h.accounts.length+' 个持仓账户':'持仓账户待确认');$('#showLong').textContent='多信号 · '+(c.long.length||longCount(h,shortVersion,q?.time?.slice(0,10)||cnDate()))+'项全部满足';const showShort=publicMode?publicShortEnabled(h):!isWatchOnly(h);$('#showShort').hidden=!showShort;$('#showShort').disabled=!showShort;$('.position-box + .fine').hidden=isWatchOnly(h);if(!showShort&&ruleView==='short'){ruleView='long';$('#showLong').classList.add('active');$('#showShort').classList.remove('active')}$('#showShort').textContent=isWatchOnly(h)?'观察池不监控空信号':shortVersionLabel(shortVersion)+'空信号 · 任一满足';$('#selectedPrice').textContent=quoteMoney(h,q?.price)+(h.assetType==='index'?' 点':'');$('#selectedChange').textContent=pct(q?.change);$('#selectedChange').className=direction(q?.change);$('#quoteMeta').innerHTML='<span>今开 '+quoteMoney(h,q?.open)+'</span><span>最高 '+quoteMoney(h,q?.high)+'</span><span>昨收 '+quoteMoney(h,q?.prevClose)+'</span><span>成交额 '+amount(q?.amount)+'</span>';
$('#conditionTime').textContent=h.monitorMode==='price-only'?'该标的已设置为仅价格监控。':'条件按完整分钟核验：'+((publicMode&&ruleView==='short'?publicShortCheck(h)?.sampleTime:sampleCache.get(selected)?.at(-1)?.quote.time)?.slice(11,16)||'等待分钟数据')+'；上方为最新报价。'+(h.assetType==='index'?' 指数按4项多条件判断，不适用涨停和行业排名，日线采用指数点位（不复权）。':h.assetType==='etf'?' ETF按5项多条件判断，不参与行业排名。':shortVersion==='no-profit'&&usesIndependentLong(h.assetType,q?.time?.slice(0,10)||cnDate())?' 新版股票多信号不要求昨日行业前10。':'');$('#conditions').innerHTML=publicMode&&ruleView==='short'&&!(c.short||[]).length?'<p class="fine">等待本机同步空信号核验。</p>':h.monitorMode==='price-only'?'<p class="fine">'+(isWatchOnly(h)?watchStatus(h)+'，保留价格观察，无需填写成本。':'仍有持仓，沿用已保存的参考成本。')+'当前模式不产生多空信号。</p>':(c[ruleView]||[]).map(r=>'<div class="condition '+(r.value===true?'pass':r.value===null?'unknown':'')+'"><span class="state">'+(r.disabled?'—':r.value===true?'✓':r.value===null?'?':'−')+'</span><div><strong>'+escape(r.title)+'</strong>'+(ruleView==='short'?shortRuleHistory(r.id):'')+'<p>'+escape(r.description)+(r.id==='S8'?'<br>'+escape(s8Detail(c)):'')+(r.value===null?' · '+(r.disabled?(publicMode?'该条款在此分钟不适用':'该历史分钟早于第8条启用时间'):r.id.startsWith('L')?({L0:'等待今日最高价或涨停价',L1:h.assetType==='index'?'等待完整指数日线（不复权）':'等待完整前复权日线',L2:h.assetType==='index'?'等待完整指数日线及点位':'等待完整前复权日线及现价',L3:'等待同一完整分钟的今昨累计成交额',L4:'等待今日开盘、最高价及现价',L5:'等待昨日行业排名'}[r.id]||'等待行情服务补齐'):publicMode?'等待本机核验':p?.pendingCost?'等待监控成本': '等待对应规则数据'):r.value===false?' · 条件未满足':'')+'</p></div></div>').join('');
renderShortContext(h,c);$('.position-box strong').textContent=h.assetType==='index'?'指数观察':isWatchOnly(h)?'观察池':publicMode?publicHoldingGroup(h):'空信号监控起点';$('#setup').hidden=publicMode||isWatchOnly(h);$('#positionNote').textContent=h.assetType==='index'?h.watchSince+' · 指数点位监控；4项多条件持续核验':publicMode?(publicShortEnabled(h)?'空信号由本机核验，公开页只显示结果':'公开版仅监控多信号'):isWatchOnly(h)?h.watchSince+' · '+watchStatus(h)+'；'+(h.monitorMode==='price-only'?'仅观察价格':'多信号持续监控')+'，无需成本':p?p.pendingCost?p.date+' · 未提供成本；多信号仍监控':c.cost?p.date+' · '+(p.basis==='factor'||p.basis==='etf-adjusted'?'自动复权成本 ':p.basis==='reference'?'截图参考成本 ':'成本 ')+costMoney(p,c.cost)+(p.costLabel?' · '+p.costLabel:p.account?' · '+p.account+'账户':''):'已保存起点，待今日成本口径':'尚未设置';$('#setup').textContent=p&&!p.pendingCost?'修改当前成本':'填写当前成本';}
const chartCache=new Map();
async function loadHistory(){const code=selected,token=++historyToken;if(!code){$('#chart').innerHTML='<span>请选择标的</span>';return;}$('#chart').innerHTML='<span>正在加载价格走势…</span>';try{const e=exactData[code],index=pool.find(h=>h.code===code)?.assetType==='index',cacheKey=code+':'+(feedMeta.basisDate||cnDate());let d;if(e?.dates?.length&&e.closes?.length===e.dates.length){d={basis:e.historyBasis||(index?'iFinD 指数点位（不复权）':'iFinD 分红再投前复权'),bars:e.dates.slice(-40).map((date,i)=>({date,close:e.closes.slice(-40)[i]}))}}else if(chartCache.has(cacheKey)){d=chartCache.get(cacheKey)}else{const r=await fetch('/api/history?code='+encodeURIComponent(code));d=await r.json();if(!r.ok)throw Error(d.error);chartCache.set(cacheKey,d)}if(token!==historyToken)return;$('.chart-caption').textContent=d.basis||(index?'指数点位走势（不复权）':'历史价格走势');const values=d.bars.map(x=>x.close);if(values.length<2)throw Error('暂无足够历史价格');const min=Math.min(...values),max=Math.max(...values),range=max-min||1,points=values.map((v,i)=>(i/(values.length-1)*296+2).toFixed(1)+','+(94-(v-min)/range*84).toFixed(1)).join(' ');$('#chart').innerHTML='<svg viewBox="0 0 300 100" role="img" aria-label="'+escape(pool.find(h=>h.code===code)?.name)+(index?'近40日指数点位走势':'近40日价格走势')+'"><path d="M2 25H298M2 65H298" stroke="#edf1f1"/><polyline points="'+points+'" fill="none" stroke="#248b7d" stroke-width="2"/></svg>';}catch(e){if(token===historyToken)$('#chart').innerHTML='<span>'+escape(e.message)+'</span>'}}
function recompute(){
 sampleCache=sampleCaches[shortVersion];const now=new Date();
 for(const h of pool){
  const samples=sampleCache.get(h.code),sample=samples?.at(-1),p=monitorPosition(h);
  shortSummaries.set(h.code,publicMode?publicShortSummary(h,now):isWatchOnly(h)||h.monitorMode==='price-only'?[]:summarizeShortRules(samples,cnDate(now),shortVersion));
  const check=h.monitorMode==='price-only'?evaluate({...quotes.get(h.code),monitorMode:'price-only',assetType:h.assetType||'stock'},p,exactData[h.code]||{},now,shortVersion):sample?evaluate({...sample.quote,monitorMode:h.monitorMode,assetType:h.assetType||'stock'},p,sample.exact,now,shortVersion):evaluate({monitorMode:h.monitorMode,assetType:h.assetType||'stock'},p,prepareExact(exactData[h.code],p),now,shortVersion);
  const server=publicShortEnabled(h)?publicShortCheck(h):null;
  if(publicShortEnabled(h))check.short=(Array.isArray(server?.rules)?server.rules:[]).filter(r=>typeof r?.id==='string'&&/^S\d+$/.test(r.id)&&typeof r.title==='string').map(r=>({id:r.id,title:r.title,value:typeof r.value==='boolean'?r.value:null,disabled:r.disabled===true,description:'本机按完整分钟核验'}));
  checks.set(h.code,check);
 }
 renderVersion();renderRows();renderDetail();
}
function combinedNotifications(notifications){
 const grouped=new Map(),out=[];
 for(const event of notifications){
  const h=pool.find(h=>h.code===event.code);
  if(event.type!=='short'&&!recordVersion(event)){out.push(h?.assetType==='index'?{...event,message:'指数观察 · '+event.name+' 多信号'+(event.transition==='reactivated'?'再次生效':'生效')+'，4项多条件全部满足；第'+event.episode+'段；分钟点位 '+recordMoney(event.code,event.price)+'，最新点位 '+recordMoney(event.code,event.observedPrice)}:event);continue}
  const key=event.type+':'+event.code+':'+event.observedQuoteTime;
  const group=grouped.get(key)||[];group.push(event);grouped.set(key,group);
 }
 for(const group of grouped.values()){
  const event=group[0],direction=event.type==='short'?'空':'多',label=e=>shortVersionLabel(recordVersion(e));
  if(group.length===1){out.push({...event,message:label(event)+direction+'信号 · '+event.message});continue}
  const versions=group.map(label).join(' / ');
  out.push({...event,id:group.map(e=>e.id).sort().join('|'),message:event.name+' '+direction+'信号生效（'+versions+'），最新价 '+recordMoney(event.code,event.observedPrice)+'。'+group.map(e=>label(e)+'：'+e.reason).join('；')});
 }
 return out;
}
function notifyPublicShorts(now){
 if(!connected||!tradingWindow(now))return;
 const day=cnDate(now),key=keyForPublicShortNotices(day);
 let saved;
 try{
  saved=JSON.parse(localStorage.getItem(key)||'[]');
  if(!Array.isArray(saved))return;
 }catch{return;}
 const sent=new Set(saved),messages=[];
 for(const h of heldPool()){
  const q=quotes.get(h.code),newlyActive=[];
  for(const version of ['classic','no-profit']){
   const signal=publicShortCurrent(h,version,q,now);
   if(signal?.value!==true||typeof signal.activationId!=='string'||!signal.activationId.trim()||signal.activationId.length>256)continue;
   const id=h.code+':'+version+':'+signal.activationId;
   if(sent.has(id))continue;
   sent.add(id);newlyActive.push({id,label:shortVersionLabel(version)});
  }
  if(newlyActive.length)messages.push({id:newlyActive.map(e=>e.id).join('|'),name:h.name,type:'short',message:h.name+' 空信号当前有效（'+newlyActive.map(e=>e.label).join(' / ')+'），最新价 '+quoteMoney(h,q.price)+' 元'});
 }
 if(!messages.length)return;
 try{
  // Record the device notification only, without changing the server's
  // historical observation or claiming it was delivered in the past.
  localStorage.setItem(key,JSON.stringify([...sent]));
  const yesterday=cnDate(new Date(now-86400000));
  for(let i=localStorage.length-1;i>=0;i--){const stored=localStorage.key(i);if(stored?.startsWith(publicShortNoticePrefix)&&stored.slice(publicShortNoticePrefix.length)<yesterday)localStorage.removeItem(stored);}
 }catch{return;}
 messages.forEach(notify);
}
const publicShortNoticePrefix='position-radar-public-short:';
const keyForPublicShortNotices=day=>publicShortNoticePrefix+day;
async function processSignals(){
 const task=async()=>{
  const s=read();positions=publicMode?{}:s.positions||positions;events=Array.isArray(s.events)?s.events:events;signalStates=s.signalStates||signalStates;
  const before=JSON.stringify({events,signalStates,dailyJournal}),pendingNotifications=[],now=new Date();
  sampleCaches={classic:new Map(),'no-profit':new Map()};const versionDetails={};
  for(const version of ['classic','no-profit']){
   const coverage={},summaries={},closing={};
   for(const h of pool){
    if(h.monitorMode==='price-only')continue;
    const rawQuote=quotes.get(h.code),q=rawQuote?{...rawQuote,monitorMode:h.monitorMode,assetType:h.assetType||'stock',priceDecimals:h.priceDecimals||2}:null,p=monitorPosition(h);
    const samples=minuteSamples(q,exactData[h.code],feedMeta.intraday?.[h.code],p,version);sampleCaches[version].set(h.code,samples);
    const result=reconcileSignals({events,signalStates},h,samples,now,q,p,version);events=result.events;signalStates=result.signalStates;pendingNotifications.push(...result.notifications);
    const last=samples.at(-1);if(!last)continue;
    const day=last.quote.time.slice(0,10),assetType=h.assetType||'stock',detail={name:h.name,assetType,...(version==='no-profit'&&usesIndependentLong(assetType,day)?{longVersion:'no-profit'}:{})};
    coverage[h.code]={...detail,firstMinute:samples[0].quote.time,lastMinute:last.quote.time,minutes:samples.length};
    if(!publicMode)summaries[h.code]=summarizeShortRules(samples,day,version);
    const snapshot=summarizeClosingSignals(samples,day,version);
    if(publicMode)delete snapshot.short; // No public client can override a local short verdict.
    closing[h.code]={...detail,...snapshot};
   }
   versionDetails[version]={coverage,summaries,closing};
  }
  const monitored=Object.values(versionDetails.classic.coverage);
  dailyJournal=monitored.length?{date:monitored[0].lastMinute.slice(0,10),...versionDetails.classic,shortVersions:{'no-profit':versionDetails['no-profit']}}:null;
  if(JSON.stringify({events,signalStates,dailyJournal})!==before){await save();if(cloudReady)combinedNotifications(pendingNotifications).forEach(notify)}
  if(publicMode&&cloudReady)notifyPublicShorts(new Date());
  recompute();
 };if(navigator.locks)await navigator.locks.request('position-radar-alert',task);else await task();
}

async function refresh(manual=false){if(loading||paused&&!manual)return;if(manual)journalCache.clear();loading=true;$('#refresh').disabled=true;$('#refresh').textContent='刷新中…';try{const r=await fetch('/api/quotes',{cache:'no-store'}),data=await r.json();if(!r.ok)throw Error(data.error||'行情获取失败');if(!Array.isArray(data.items))throw Error('行情格式异常');exactData=data.exact||{};feedMeta=data;renderUsage();quotes=new Map(data.items.map(q=>[q.code,q]));connected=true;lastRefresh=new Date();await loadState();await processSignals();$('#priceCount').innerHTML=data.items.filter(q=>Number.isFinite(q.price)&&q.price>0).length+' <small>/ '+pool.length+'</small>';$('#lastRefresh').textContent='最近刷新 '+tm(lastRefresh);const liveCount=data.items.filter(q=>fresh(q)).length;$('#notice strong').textContent=data.source==='iFinD 正式 API'?(liveCount?'iFinD 正式 API 已连接 · '+liveCount+'/'+pool.length+' 行情有效':tradingWindow()?'iFinD 正式 API · 行情已过期，暂停触发':'已收盘 · iFinD 最后行情，下一交易日继续监控'):'备用行情 · 等待本机 iFinD 数据';$('#notice p').textContent=data.source==='iFinD 正式 API'?publicMode?'股票多信号旧版6项、新版5项；ETF5项、指数4项。'+(pool.some(publicShortEnabled)?'持仓空信号由本机核验。':''):(heldPool().length?'持仓与观察池':'观察池')+'多信号数据 '+strategyPool().filter(h=>checks.get(h.code)?.long.every(r=>r.value!==null)).length+'/'+strategyPool().length+' 只齐全（无需填写成本）；缺少的行情由服务自动补齐。指数按4项多条件判断，ETF按5项判断。':'请保持本机 iFinD 数据服务运行；正式数据到达后会自动开始完整条件检查。';$('.page-foot span:last-child').textContent='行情来源：'+data.source+' · 数据时间 '+tm(data.receivedAt);recompute();renderEvents();if(journalDate!==cnDate()&&!journalCache.has(journalDate)&&!journalLoading)await loadJournal();}catch(e){connected=false;$('#notice strong').textContent='行情连接异常 · 已暂停信号判断';$('#lastRefresh').textContent=lastRefresh?'最近成功 '+tm(lastRefresh):'尚未成功刷新';$('#priceCount').innerHTML='— <small>连接中断</small>';toast(e.message);recompute();}finally{loading=false;$('#refresh').disabled=false;$('#refresh').textContent='立即刷新 ↻';updateClock()}}
const interfaceName={THS_RealtimeQuotes:'实时行情',THS_HighFrequenceSequence:'分钟行情',THS_HistoryQuotes:'历史日线',THS_DateSerial:'复权因子序列',THS_BasicData:'当日复权因子',THS_iwencai:'行业分类与指数',THS_DateQuery:'交易日历',THS_DataStatistics:'账号额度查询'};
const pointsText=x=>Number.isFinite(x)?x.toLocaleString('zh-CN')+' 条':'未返回计量';
function renderUsage(){const u=feedMeta.usage;if(!u){$('#usageWindow').textContent='等待本机采集器的用量统计；此前未记录的用量不追溯估算。';return}$('#usageDate').textContent=u.date;$('#usagePoints').textContent=pointsText(u.points);$('#usageCalls').textContent=u.calls.toLocaleString('zh-CN')+' 次';$('#usageCache').textContent=u.cacheHits.toLocaleString('zh-CN')+' 项';$('#usageErrors').textContent='失败 '+u.errors+' 次 · 未返回计量 '+u.unmeteredCalls+' 次';$('#usageWindow').textContent='从 '+u.startedAt.slice(0,16).replace('T',' ')+' 开始累计'+(u.partialDay?'；今天是部分时段，启用前的用量未计入。':'；数据按日保存，重启后继续累计。')+(u.date!==cnDate()?' 当前为上一记录日，等待今日采集。':'')+(u.unmeteredCalls?' 部分请求未返回计量，总条数可能不完整。':'');const estimate=u.intradayEstimate;$('#usageEstimate').textContent=estimate?'约 '+pointsText(estimate.points):'采样中';$('#usageEstimateNote').textContent=estimate?'依据最近 '+estimate.samples+' 轮；不含每日基准和启动补查':'待取得增量行情样本，不降低每分钟监控频率';const account=u.account||{};$('#usageQuota').innerHTML=account.buckets?.length?account.buckets.map(b=>'<article><span>'+escape(b.name)+'</span><strong>'+pointsText(b.used)+' <small>/ '+pointsText(b.limit)+'</small></strong><progress value="'+Math.min(b.used,b.limit)+'" max="'+Math.max(1,b.limit)+'" aria-label="'+escape(b.name)+'周使用量"></progress><small>剩余 '+pointsText(b.remaining)+' · 已用 '+(b.limit?b.used/b.limit*100:0).toFixed(2)+'%</small></article>').join(''):'<p>账号额度暂未返回，本监控计量继续记录。</p>';$('#usageQuotaTime').textContent=(account.checkedAt?'额度查询时间 '+account.checkedAt.slice(0,19).replace('T',' ')+'；账号共享周用量与本监控今日用量分别统计。':'')+(account.error?' 最新查询失败，暂显示上次结果。':'');$('#usageInterfaces').innerHTML=Object.entries(u.interfaces||{}).map(([name,v])=>'<tr><td>'+escape(interfaceName[name]||name)+'</td><td class="num">'+v.calls+'</td><td class="num">'+pointsText(v.points)+(v.unmeteredCalls?' + '+v.unmeteredCalls+' 次未计量':'')+'</td></tr>').join('');$('#usageDays').innerHTML=(u.days||[]).map(d=>'<tr><td>'+escape(d.date)+'</td><td class="num">'+pointsText(d.points)+'</td><td>'+escape((d.startedAt||'').slice(11,16))+'起'+(d.partialDay?' · 部分时段':'')+'</td></tr>').join('');$('#usageReuse').textContent='当前复用方式：'+(u.reuse||['所有网页共用行情','同日基准缓存','分钟数据断点续取']).join('；')+'。'}
$('#exportUsage').addEventListener('click',()=>{const u=feedMeta.usage;if(!u){toast('尚无用量记录');return}const rows=[['统计日期','统计开始时间','是否部分时段','实际数据量(条)','请求次数','失败次数','未返回计量次数','缓存复用项'],...(u.days||[]).map(d=>[d.date,d.startedAt,d.partialDay?'是':'否',d.points,d.calls,d.errors,d.unmeteredCalls,d.cacheHits]),[],['今日接口','请求次数','实际数据量(条)','失败次数','未返回计量次数'],...Object.entries(u.interfaces||{}).map(([name,v])=>[interfaceName[name]||name,v.calls,v.points,v.errors,v.unmeteredCalls]),[],['账号共享周额度','已用(条)','额度(条)','剩余(条)','查询时间'],...(u.account?.buckets||[]).map(b=>[b.name,b.used,b.limit,b.remaining,u.account.checkedAt])];const clean=x=>'"'+String(x??'').replace(/"/g,'""')+'"',blob=new Blob(['\uFEFF'+rows.map(r=>r.map(clean).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='API流量监控_'+u.date+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
function updateClock(){const now=new Date();$('#clock').textContent=cnDate(now)+' '+tm(now);$('#subtitle').textContent=pool.length+' 个标的 · '+(paused?'刷新已暂停':tradingWindow(now)?'每 60 秒检查行情':'非连续监控时段，定时检查暂停')+(!storageOK?' · 本机存储不可用':'')}
function modal(content){$('#modalContent').innerHTML=content;$('#modal').showModal()}
function setup(){if(publicMode)return;if(positions[selected]?.account&&positions[selected].costScope!=='pool'&&$('#account').value&&positions[selected].account!==$('#account').value){toast('当前成本属于其他持仓账户，请切换到全部账户查看。');return}costEditor([pool.find(h=>h.code===selected)])}
function costEditor(items){
 if(publicMode)return;
 items=items.filter(h=>!isWatchOnly(h));if(!items.length){toast('观察池无需填写持仓成本');return}
 modal('<h2 class="modal-title">填写持仓成本</h2><p>每只标的按自己的监控起点与成本日期核算，重新买入的标的需填写本次成本。空信号遵守起点后的T+1。</p><p>可按持仓表的参考成本价或成交回报的实际价格填写。ETF成本按复权价格换算监控基准。</p><form id="costForm"><div class="cost-grid">'+items.map(h=>{const p=positions[h.code],meta=costBaseline?.costMeta?.[h.code]||{},date=p?.date||h.monitorStartDate||startDate,costDate=p?.costDate||meta.costDate||date;return '<label for="cost-'+h.code+'">'+escape(h.name)+' <small>'+h.code+'<br>起点 '+date+' · 成本日期 '+costDate+'</small></label><input id="cost-'+h.code+'" name="'+h.code+'" aria-label="'+escape(h.name)+'成本" type="number" min="0.0001" step="any" value="'+(p?.pendingCost?'':p?.costDecimals?p.price.toFixed(p.costDecimals):p?.price||'')+'">'}).join('')+'</div><div id="formError" class="error-text"></div><button class="primary" type="submit">保存成本</button></form>');
 $('#costForm').addEventListener('submit',async e=>{e.preventDefault();const updates={};for(const input of e.target.querySelectorAll('input')){if(!input.value.trim())continue;const p=positions[input.name],h=pool.find(h=>h.code===input.name),meta=costBaseline?.costMeta?.[input.name]||{},date=p?.date||h.monitorStartDate||startDate,costDate=p?.costDate||meta.costDate||date,price=Number(input.value),reference=h.monitorMode==='price-only',etf=h.assetType==='etf',factor=exactData[input.name]?.factorHistory?.[costDate],ratio=exactData[input.name]?.costRatios?.[costDate];if(!(price>0&&Number.isFinite(price))||!reference&&!(etf?ratio>0&&exactData[input.name]?.basisDate===cnDate():factor>0)){$('#formError').textContent='成本须大于0，并取得对应成本日期的复权数据。';return}if(!p?.pendingCost&&p?.price===price)continue;updates[input.name]={id:crypto.randomUUID(),date,price,...(!reference&&!etf?{factor}:{}),basis:etf?'etf-adjusted':reference?'reference':'factor',assetType:h.assetType||'stock',priceDecimals:h.priceDecimals||2,monitorMode:h.monitorMode||'signals',origin:'current-cost',initialization,pendingCost:false,...(p?.positionCycle?{positionCycle:p.positionCycle}:{}),...(Number.isFinite(p?.shares)&&p.shares>0?{shares:p.shares}:{}),costDate,cost:price,account:p?.account||null,costScope:'pool',costLabel:p?.costLabel||'手动基准',costDecimals:p?.costDecimals||h.priceDecimals||2,costSource:'手动填写'}}if(!Object.keys(updates).length){$('#formError').textContent='没有新的成本或修改，现有记录已保留。';return}Object.assign(positions,updates);await save();if(!cloudReady){$('#formError').textContent='保存未成功，请稍后重试。';return}$('#modal').close();recompute();toast('已保存 '+Object.keys(updates).length+' 个标的成本，保留各自监控起点');refresh(true)});
}
$$('[data-short-version]').forEach(button=>button.addEventListener('click',()=>{const next=normalizeShortVersion(button.dataset.shortVersion);if(next===shortVersion)return;shortVersion=next;try{localStorage.setItem(versionPreferenceKey,shortVersion)}catch{}eventLimit=80;recompute();renderEvents();if(journalDate!==cnDate())loadJournal(true)}));
$('#bulkCost').addEventListener('click',()=>costEditor(pool));

$('#refresh').addEventListener('click',()=>refresh(true));$('#pause').addEventListener('click',()=>{paused=!paused;$('#pause').textContent=paused?'继续刷新':'暂停刷新';updateClock();if(!paused)refresh(true)});
$('#sound').addEventListener('click',async()=>{try{audio??=new(window.AudioContext||window.webkitAudioContext)();await audio.resume();sound=!sound;$('#sound').textContent=sound?'声音已开启':'开启声音';if(sound)beep()}catch{toast('当前浏览器不支持声音提醒')}});
$('#desktop').addEventListener('click',async()=>{if(!('Notification'in window)){toast('当前浏览器不支持桌面通知，请使用支持通知的浏览器打开。');return}const permission=await Notification.requestPermission();$('#desktop').textContent=permission==='granted'?'桌面通知已开启':'桌面通知';toast(permission==='granted'?'桌面通知已开启；仍须保持网页在线。':'通知未获允许，网页提示仍然可用。')});
$('#testAlert').addEventListener('click',()=>{addEvent({id:crypto.randomUUID(),type:'test',name:'提醒测试',message:'这是一条测试提醒，并非真实多空信号。',time:new Date().toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'}).replace(' ','T')+'+08:00'});renderEvents()});
const sortChange=$('#sortChange'),sortLong=$('#sortLong'),sortHint=$('#sortHint');
const defaultHint=sortHint.textContent,changeAction=sortChange.title,longAction=sortLong.title;
const restoreAction='点击恢复今日信号优先';
function updateSortButton(button,order,action){
 button.closest('th').setAttribute('aria-sort',order);
 button.title=action;
 button.setAttribute('aria-label',button.textContent+'，'+action);
}
function setPoolSort(order){
 poolSort=order;
 const byLong=order==='long',changeOrder=byLong?'none':order;
 updateSortButton(sortLong,byLong?'descending':'none',byLong?restoreAction:longAction);
 updateSortButton(sortChange,changeOrder,changeOrder==='descending'?'点击按跌幅从大到小排序':changeOrder==='ascending'?restoreAction:changeAction);
 sortHint.textContent=byLong?'多信号当前有效优先 · 生效时间从近到远':changeOrder==='descending'?'涨跌幅从高到低 · 点击查看条件':changeOrder==='ascending'?'涨跌幅从低到高 · 点击查看条件':defaultHint;
 renderRows();
 sortLong.closest('.table-scroll').scrollTop=0;
}
sortChange.addEventListener('click',()=>setPoolSort(poolSort==='descending'?'ascending':poolSort==='ascending'?'none':'descending'));
sortLong.addEventListener('click',()=>setPoolSort(poolSort==='long'?'none':'long'));
$('#search').addEventListener('input',renderRows);$('#account').addEventListener('change',()=>{renderRows();renderDetail()});$$('[data-view]').forEach(b=>b.addEventListener('click',()=>{selectView(b.dataset.view);renderRows()}));
function selectHolding(code){const h=pool.find(h=>h.code===code);if(!h)return;selected=code;$('.detail').classList.add('mobile-open');renderRows();renderDetail();loadHistory();if(innerWidth<951)$('.detail').scrollIntoView({behavior:'smooth',block:'start'})}
$('#rows').addEventListener('click',e=>{const row=e.target.closest('[data-code]');if(row)selectHolding(row.dataset.code)});
$('#detailSelect').addEventListener('change',e=>{const h=pool.find(h=>h.code===e.target.value);if(!h)return;$('#search').value='';$('#account').value='';selectView(isWatchOnly(h)?'watch':'all');selectHolding(h.code)});
$('#showLong').addEventListener('click',()=>{ruleView='long';$('#showLong').classList.add('active');$('#showShort').classList.remove('active');renderDetail()});$('#showShort').addEventListener('click',()=>{if(publicMode&&!publicShortEnabled(pool.find(h=>h.code===selected)))return;ruleView='short';$('#showShort').classList.add('active');$('#showLong').classList.remove('active');renderDetail()});
$('#setup').addEventListener('click',setup);$('#closeModal').addEventListener('click',()=>$('#modal').close());
$('#dataInfo').addEventListener('click',()=>modal('<h2>数据与记录</h2><p>本页面使用本机正式 iFinD 接口已采集的行情、分钟序列、复权日线和行业排名。网页刷新及信号回放不重复请求 iFinD。</p><p>网页由 GitHub Pages 托管；公开监控名单、行情、信号及日期记录直接同步，无需访问码。原账户和成本资料不进入公开数据。电脑联网运行时继续同步，电脑离线时显示最后数据及其时间。旧行情暂停新触发。</p><p>多信号要求旧版股票六项、新版股票五项同时满足；新版自11月13日起不要求昨日行业排名前十。ETF五项、指数四项不变。指数采用不复权的官方点位，不判断行业排名或个股涨停。持续有效只提醒一次，失效后再满足和次日可重新提醒。观察标的仅判断多信号，无需成本。新旧空信号历史仍可按日期查看。</p><p>历史补查只记录，不补发过时提醒。本设备新生成的记录保存在浏览器；需要保留时请导出。保持页面打开才能发出声音或桌面提醒。</p>'));


$('#eventStock').addEventListener('change',()=>{eventLimit=80;renderEvents()});
$('#eventDate').addEventListener('change',()=>chooseJournalDate($('#eventDate').value));
$('#journalToday').addEventListener('click',()=>chooseJournalDate(cnDate()));
$('#journalDates').addEventListener('click',e=>{const b=e.target.closest('[data-journal-date]');if(b)chooseJournalDate(b.dataset.journalDate)});
$('#journalRetry').addEventListener('click',()=>loadJournal(true));
$('#events').addEventListener('click',event=>{
 if(event.target.closest('#moreEvents')){eventLimit+=80;renderEvents();return;}
 const shortButton=event.target.closest('[data-short-audit]');if(shortButton){
  const record=journalEventSource().find(e=>e.id===shortButton.dataset.shortAudit),sample=record&&shortSample(record);if(!sample)return;const q=sample.quote,c=sample.check,format=x=>recordMoney(record.code,x);
  modal('<h2 class="modal-title">'+escape(record.name)+' · '+shortVersionLabel(eventShortVersion(record))+'空条件核验</h2><p><b>'+escape(q.time.slice(0,16).replace('T',' '))+' · '+format(q.price)+' 元</b></p><p>开盘 '+format(q.open)+'；累计最高 '+format(q.high)+'；昨收 '+format(q.prevClose)+'；当时复权成本 '+format(c.cost)+' 元。</p><p>'+ (eventShortVersion(record)==='no-profit'?'新版无盈利门槛。':'旧版盈利 >5% 的门槛：价格 > '+(Number.isFinite(c.cost)?(c.cost*1.05).toFixed(4):'待数据')+' 元。')+'影线阳线的涨幅差门槛：价格 ≥ '+(Number.isFinite(q.open)&&Number.isFinite(q.prevClose)?(q.open+q.prevClose*.02).toFixed(4):'待数据')+' 元。</p><p>展示已保存的当时分钟与规则依据。原提醒保留；条件不再满足不代表风险解除，也不是买入信号。</p>'+c.short.map(r=>'<div class="condition '+(r.value===true?'pass':r.value===null?'unknown':'')+'"><span class="state">'+(r.disabled?'—':r.value===true?'✓':r.value===null?'?':'−')+'</span><div><strong>'+escape(r.title)+(r.disabled?'':' · '+(r.value===true?'满足':r.value===null?'待核验':'未满足'))+'</strong><p>'+escape(r.description)+(r.id==='S8'?'<br>'+escape(s8Detail(c)):'')+'</p></div></div>').join(''));return;
 }
 const button=event.target.closest('[data-audit]');if(!button)return;const record=journalEventSource().find(e=>e.id===button.dataset.audit),r=record?.snapshot||record?.replay;if(!r)return;
 const h=pool.find(h=>h.code===record.code),assetType=r.assetType||h?.assetType||'stock',index=assetType==='index',etf=assetType==='etf',format=x=>recordMoney(record.code,x),unit=index?'点':'元';
 const rows=[
  ...(!index?[['L0','未触涨停','累计最高 '+format(r.high)+' < 涨停价 '+format(r.limitUp)]]:[]),
  ['L1','昨收低于 MA20',format(r.previousClose)+' < '+r.previousMA20.toFixed(4)],
  ['L2','现价突破动态 MA20',format(r.price)+' > '+r.dynamicMA20.toFixed(4)],
  ['L3','成交额超过昨日同期',amount(r.currentAmount)+' > '+amount(r.yesterdayAmount)],
  ['L4','回落小于实体一半','2 × ('+format(r.high)+' − '+format(r.price)+') = '+format((r.high-r.price)*2)+' < '+format(r.price)+' − '+format(r.open)+' = '+format(r.price-r.open)],
  ...(!etf&&!index&&r.conditionCount!==5&&recordVersion(record)!=='no-profit'?[['L5','昨日行业前十',r.industryName+' · 第 '+r.industryRank+' 名']]:[])
 ];
 modal('<h2 class="modal-title">'+escape(record.name)+' · '+(record.transition==='invalidated'?'多信号失效核验':'多信号生效核验')+'</h2><p><b>'+escape((r.time||r.firstSatisfiedAt).slice(0,16).replace('T',' '))+'，'+format(r.price)+' '+unit+'</b><br>'+(record.episode?'第 '+record.episode+' 段 · ':'')+escape(record.reason||(r.conditionCount||longCount({assetType},recordVersion(record)||'classic',eventDay(record)))+'项多信号条件全部满足')+'。按完整分钟核验，不是逐笔精确秒数；历史补查不代表当时已发提醒。</p>'+rows.map(([id,title,description])=>{const pass=r.conditions?.find(c=>c.id===id)?.value??true;return '<div class="condition '+(pass?'pass':'')+'"><span class="state">'+(pass?'✓':'−')+'</span><div><strong>'+escape(title)+(pass?' · 满足':' · 未满足')+'</strong><p>'+escape(description)+'</p></div></div>'}).join('')+'<p>数据来源：iFinD 正式 API；同期比较日 '+escape(r.previousTradeDate)+'。'+(index?'日线采用指数点位（不复权）；指数不适用涨停和行业排名。':'')+'最高价与成交额均累计至该分钟。</p>');
});

$('#export').addEventListener('click',()=>{const clean=x=>'"'+String(x??'').replace(/"/g,'""')+'"',rows=[['规则版本','方向','状态变化','股票','代码','第几段','原因','分钟判定时间','分钟价格','失效时间','失效价格','实际观察行情时间','实际观察行情价格','网页检测时间','是否历史补查'],...journalRecords(versionEvents(journalEventSource(),shortVersion,pool),journalDate,$('#eventStock').value).map(e=>[recordVersion(e)?shortVersionLabel(recordVersion(e)):'共用',e.type,e.transition,e.name,e.code,e.episode,e.reason||e.message,e.version===2?e.time:e.replay?.firstSatisfiedAt,e.version===2?e.price:e.replay?.price,e.invalidatedAt,e.invalidatedPrice,e.replayOnly?'':e.observedQuoteTime||e.quoteTime||e.time,e.replayOnly?'':e.observedPrice??e.price,e.detectedAt,e.replayOnly?'是':'否'])],blob=new Blob(['\uFEFF'+rows.map(r=>r.map(clean).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='持仓雷达信号变化_'+shortVersionLabel(shortVersion)+'_'+journalDate+($('#eventStock').value?'_'+$('#eventStock').value:'')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});

window.addEventListener('storage',e=>{if(e.key===versionPreferenceKey){shortVersion=normalizeShortVersion(e.newValue||'no-profit');eventLimit=80;recompute();renderEvents();if(journalDate!==cnDate())loadJournal(true)}else if(e.key===key){const s=read();positions=publicMode?{}:applyHoldingCycles(s.positions||{},pool).positions;events=s.events||[];signalStates=s.signalStates||{};recompute();renderEvents()}});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!paused)refresh()});
try{const r=await fetch('/api/pool'),d=await r.json();if(!r.ok||!Array.isArray(d.holdings))throw Error('持仓池加载失败');publicMode=d.storage==='pages-public';pool=d.holdings;positions=publicMode?{}:applyHoldingCycles(positions,pool).positions;if(publicMode){$('#basisColumnTitle').textContent='标的归属';$('[data-view=all]').firstChild.textContent=publicHoldingTitle()+' ';$('#account').hidden=true;$('.position-box + .fine').textContent='公开版同步已授权持仓的空信号结果；缺少数据时暂停判断。'}configurePoolView();historicalTransitions=d.historicalTransitions||[];$('#eventStock').innerHTML='<option value="">全部标的记录</option>'+pool.map(h=>'<option value="'+h.code+'">'+escape(h.name)+'</option>').join('');costBaseline=d.costBaseline||null;localMode=d.storage==='local';if(localMode)$('.journal-foot').textContent='本机直连 iFinD 行情。请保持网页与电脑唤醒；关闭网页后停止信号提示。成本和提醒保存在这台电脑，与在线入口分开保存。';selected=pool[0]?.code;$('#detailSelect').innerHTML='<option value="">选择标的</option>'+pool.map(h=>'<option value="'+h.code+'">'+escape(h.name)+' · '+h.code.slice(0,6)+'</option>').join('');const accounts=[...new Set(pool.flatMap(h=>[...h.accounts,...h.watchAccounts||[]]))];$('#poolCount').innerHTML=pool.length+' <small>个</small>';$('#account').innerHTML='<option value="">全部账户</option>'+accounts.map(a=>'<option value="'+escape(a)+'">'+escape(a)+'</option>').join('');recompute();renderEvents();loadHistory();await refresh();}catch(e){$('#rows').innerHTML='<tr><td colspan="9" class="empty">持仓池未加载，请刷新页面重试。</td></tr>';toast(e.message)}
setInterval(()=>{if(journalFollowsToday&&journalDate!==cnDate()){journalDate=cnDate();eventLimit=80;renderEvents()}updateClock();recompute();if(tradingWindow()&&!paused)refresh()},60000);setInterval(updateClock,1000);updateClock();
if(document.modelContext?.registerTool){const lifecycle=new AbortController();window.addEventListener('pagehide',()=>lifecycle.abort(),{once:true});try{await document.modelContext.registerTool({name:'read_position_radar',description:'读取当前页面持仓的行情、信号和数据缺口，不会交易或修改设置。',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:true},execute(input){if(!input||typeof input!=='object'||Object.keys(input).length)throw Error('不接受参数');return {connected,lastRefresh,shortVersion,items:pool.map(h=>({code:h.code,name:h.name,quote:quotes.get(h.code)||null,status:status(h)}))}}},{signal:lifecycle.signal})}catch{}}
