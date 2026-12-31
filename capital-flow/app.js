'use strict';
(() => {
const $=q=>document.querySelector(q),root=$('#body'),local=!!window.FLOW?.detail;
let D=window.FLOW;
if(!D||!window.echarts){root.textContent='资金数据或图表组件未加载，请重新打开完整页面。';return}
// Route, visible name, Lucide icon, distinguishing detail and older names/search terms.
const navSections=[
 ['市场复盘','layout-dashboard',0,[
   ['overview','资金总览','layout-dashboard','收盘判断 · 资金与温度','总览与复盘 七项资金观察 资金概览 历史情景 简报'],
   ['week','周报资金观察','calendar-days','周累计 · 新发基金','周度视角 资金周报 募集'],
   ['marketReview','行情与事件复盘','chart-candlestick','行情修复 · 救市事件','行情复盘 半山腰 反弹 修复率 行情回看 沪深300 二级债基 股债']
 ]],
 ['行业与个股','scan-search',0,[
   ['terminal','行业个股联查','scan-search','代码 · 持仓 · 公告','行业与个股 行业联查 个股联查 查股票 公司 证券代码 个股查询'],
   ['mainFlow','主力资金流向','chart-column-increasing','行业与个股排名','行业与个股主力流向 行业主力 个股主力 主力净流入 订单流'],
   ['concentration','交易集中度','chart-pie','成交占比 · 拥挤度','交易集中在哪里 交易拥挤度 成交集中度 成交前十']
 ]],
 ['ETF 资金','layers',1,[
   ['minute','ETF盘中分时','activity','分钟成交 · 三日连看','ETF成交分时 当日分时 盘中实时 成交排名 宽基 主动ETF分时 主题ETF成交'],
   ['boards','ETF 综合看板','grid-2x2','全景 · 主题 · 融资','ETF看板 ETF盘后分析 日度资金全景 主题ETF 历史分时对照 大额申赎与放量 ETF融资'],
   ['etf','宽基申赎','arrow-left-right','十类净申赎','宽基ETF申赎 热图 份额 资金流向 宽基ETF资金流 申购 赎回'],
   ['etfCost','宽基成本','coins','固定起点 · 自选区间','指数成本测算 宽基ETF成本 资金成本 留存成本 净值建仓'],
   ['indexReview','指数调样','calendar-days','调入调出 · 预筛','指数调整 成分股 成份股 纳入 剔除 换样 被动资金'],
   ['activeETF','主动 ETF','layers','持仓 · 申赎 · 规模','主动基金 主动ETF持仓 前十大 PCF 管理规模']
 ]],
 ['两融与利率','banknote',1,[
   ['margin','两融看板','landmark','市场 · 行业 · 个股 · 历史','融资看盘 融资余额 融券 杠杆资金 沪深京 账户'],
   ['rates','回购利率','percent','隔夜 · 7 天利差','短期资金价格 交易所回购 国债逆回购 GC001 GC007']
 ]],
 ['衍生品与风险','gauge',2,[
   ['seats','期指持仓与基差','chart-column-increasing','持仓席位 · 贴水收益','期指持仓 期货持仓 股指期货 多空 移仓 前20 IF IH IM IC'],
   ['options','指数与 ETF 期权','layers','隐波 · 偏度 · PCR','指数期权 股指期权 ETF期权 隐含波动率 期权定价 认购 认沽 skew IV'],
   ['vix','波动率指数','activity','VIX · 风格差','波动率指数VIX 波指 恐慌指数 风险定价 剪刀差 IVX'],
   ['band','指数波动带','chart-candlestick','指数区间','重点指数波动带 波动区间 K线'],
   ['risk','雪球','gauge','敲入 · 敲出 · DCN','雪球与DCN 情景测算 雪球监控']
 ]],
 ['机构与基金','users',2,[
   ['ownership','国家队持仓','landmark','持股 · 收益','汇金 证金 养老 社保 梧桐树 国家队收益'],
   ['institutionCost','机构成本','coins','持有人 · 成本偏离','机构持仓与基金 机构持股 FOF 险资 保险 大额申购'],
   ['publicFunds','公募基金','layers','重仓 · 抱团','公募基金持仓分析 季报 主动权益 抱团趋势 基金目录'],
   ['privateFunds','私募基金','book-open','备案 · 策略环境','证券私募 私募备案 私募业绩']
 ]],
 ['股东与供给','chart-pie',0,[
   ['unlocks','限售股解禁','calendar-days','时间表 · 同比','限售解禁 解禁日历 月度解禁 解禁规模'],
   ['capitalActions','减持与回购','arrow-left-right','股东减持 · 公司回购','股东减持与公司回购 注销 激励 减持公告'],
   ['pledge','股权质押','scale','规模 · 风险情景','质押率 质押风险 质押登记 预警线 平仓线']
 ]]
];
const navItems=navSections.flatMap(([,,,items])=>items);
// Keep older hashes as direct destinations, but give each family a single directory entry.
const topicPages={
 overview:[['overview','收盘判断'],['cross','资金与温度','资金与盘面 赚钱效应 市场宽度 收盘温度 同日资金组合']],
 marketReview:[['marketReview','行情修复'],['rescue','救市复盘','稳市事件复盘 国家队 救市资金 政策事件']],
 etfCost:[['etfCost','固定起点 · 逐只净值'],['costReplay','自选区间 · 指数折份','自选区间 宽基成本复盘 成本回放 历史成本 留存 新增份额 盈亏 指数折算','宽基成本复盘']],
 margin:[['margin','市场与账户'],['margin/index','指数与行业','行业两融 行业融资净买入 指数融资','指数与行业融资'],
   ['stockMargin','个股净买入','个股两融 个股融资榜 融资净买入 净偿还 排名','个股融资净买入'],
   ['marginHistory','融资历史','融资长历史 历史两融 2010 市场行业长序列']],
 seats:[['seats','持仓与席位'],['basis','基差与贴水','期货基差 贴水 吃贴水 贴水收益率 交割 年化 IF IH IM IC','期指基差']]
};
const secondaryPages=Object.values(topicPages).flatMap(pages=>pages.slice(1));
const parentByPage=new Map(Object.entries(topicPages).flatMap(([parent,pages])=>pages.map(([id])=>[id,parent])));
const parentPage=id=>parentByPage.get(id)||id.split('/')[0];
const tabs=Object.fromEntries([...navItems.map(([id,name])=>[id,name]),
 ...secondaryPages.filter(([id])=>!id.includes('/')).map(([id,label,,title])=>[id,title||label])]);
const icons=Object.fromEntries(navItems.map(([id,,symbol])=>[id,symbol]));
const icon=k=>'<span class="nav-symbol" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#i-'+(icons[k]||k)+'"></use></svg></span>';
const colors=['#227d72','#657fc3','#d77e4b','#996dad','#439cae','#b79949'],red='#c4524f',green='#28866e';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ok=x=>typeof x==='number'&&Number.isFinite(x),fmt=(v,k=2)=>ok(v)?v.toLocaleString('zh-CN',{minimumFractionDigits:k===0?0:2,maximumFractionDigits:k===0?0:2}):'暂无',sg=(v,k=2)=>ok(v)?(v>=(k===0?.5:.005)?'+':'')+fmt(Math.abs(v)<(k===0?.5:.005)?0:v,k):'暂无';
const sum=a=>a.reduce((s,x)=>s+x,0),last=a=>a[a.length-1],keys=Object.keys,sorted=o=>keys(o).sort(),ls=a=>a.map(v=>typeof v==='string'?[v,v]:v);
const state={},charts=[],refs={};let serial=0,tab='';
const dayKeys=new Set(['od','ed','derDay','etfoDay','fd','sd','bd','td','cd','rd','studyDay','md','vixDay']);
const observationKeys={od:'overviewDay',cd:'overviewDay',vixDay:'volDay',sd:'sectorDay',stockDay:'stockDay',bd:'basisDay'};
function clearObservations(u){
 u.searchParams.delete('basketDay');
 u.searchParams.delete('marketDay');
 u.searchParams.delete('activeDay');
 u.searchParams.delete('stockSector');delete state.stockSector;
 for(const [key,param] of Object.entries(observationKeys)){
   u.searchParams.delete(param);
   delete state[key];
 }
}
function observationDay(key,days){
 // Choices are ascending and have already passed the host's receipt cutoff.
 const requested=new URLSearchParams(location.search).get(observationKeys[key]);
 if(requested===null)return days.at(-1);
 return /^\d{4}-\d\d-\d\d$/.test(requested)&&days.findLast(d=>d<=requested);
}
function selectedDate(){
 const v=new URLSearchParams(location.search).get('date');
 return /^\d{4}-\d\d-\d\d$/.test(v)?v:null;
}
const cutoffTabs=new Set(['overview','etf','activeETF','week','margin','cross','terminal','stockMargin','marginHistory','mainFlow','concentration','seats','options']);
const received=window.ETF_BOARDS_DATA?.receiptDays||{};
function boardTimeline(){
 return ['etfCost','institutionCost','marketReview','rescue'].includes(tab)||tab==='boards'&&['daily','signals','minute','fundMargin'].includes(boardId());
}
function knownBy(){
 // The embedded boards change subviews without remounting the page.
 return (cutoffTabs.has(tab)||tab==='boards'||boardTimeline())&&new URLSearchParams(location.search).get('basis')!=='revised'?selectedDate():null;
}
function observed(kind,d,cut=knownBy()){
 return !cut||(d<=cut&&received[kind]?.[d]<=cut);
}
function originalNet(source,cut){
 // Revisions are whole-basket receipts. The replay and front-page column orders differ.
 const replay=window.ETF_BOARDS_DATA?.flowReplay,editions=replay?.timing?.net;
 const columns=source.categories.map(k=>replay?.series.findIndex(r=>r.name===k));
 return source.net.flatMap(row=>{
   const day=row[0];
   if(day>cut)return [];
   const versions=editions?.[day];
   if(!versions?.length)return observed('fixed',day,cut)?[row]:[];
   const receipt=versions.findLast(v=>v[0]<=cut);
   if(!receipt)return [];
   const numbers=columns.map(j=>receipt[1][j]);
   return numbers.every(ok)?[[day,...numbers]]:[];
 });
}
function stockSessions(day=selectedDate()){
 const f=window.FLOW.stockFinance,h=f?.history,cut=knownBy();
 return (h?sorted(h.sessions):f?[f.end]:[]).filter(d=>(!day||d<=day)&&observed('stock',d,cut)&&
   (!cut||!h||(d<=h.sessions[d].available&&h.sessions[d].available<=cut)));
}
function stockAsOf(day){
 const session=stockSessions(day).at(-1),f=window.FLOW.stockFinance;
 if(!session)return null;
 if(session===f.end)return f;
 const history=f.history,r=history.sessions[session];
 return {end:session,source:f.source,counts:r.counts,start:r.start,total:r.net.length,
  rows:r.net.map(([k,...vals])=>[...history.names[k],...vals.map(v=>ok(v)?Math.round(v*1e5)/1e10:null)])};
}
function observedData(){
 const source=window.FLOW,day=selectedDate(),cut=knownBy();
 if(!day||!cutoffTabs.has(tab))return source;
 const filter=(obj,test)=>Object.fromEntries(Object.entries(obj).filter(([d,r])=>test(d,r)));
 const mainFlow=filter(source.mainFlow,(d,r)=>d<=day&&(!cut||r.classification<=cut));
 const keep=(kind,d)=>d<=day&&observed(kind,d,cut);
 const margin=Object.fromEntries(Object.entries(source.margin).map(([label,rows])=>
   [label,rows.filter(([d])=>keep(label==='沪深京'?'market':'index',d))]));
 const derivatives={};
 for(const [d,r] of Object.entries(source.derivatives)){
   const seats=keep('seats',d),futures=keep('futures',d),options=keep('options',d);
   if(tab==='seats'?!futures:tab==='options'?!options:!seats&&!options)continue;
   const f=seats?r.f:tab==='seats'&&futures?
     Object.fromEntries(Object.entries(r.f).map(([k,v])=>[k,[...v.slice(0,3),null]])):{};
   derivatives[d]={...r,f,...(!options?{research:{},o:{}}:{})};
 }
 const etfHistory={...source.etfHistory,rows:source.etfHistory.rows.filter(([d])=>
   d<=day&&(!cut||received.etfHistory<=cut))};
 const etfOptions=filter(source.etfOptions||{},d=>keep('etfOptionChain',d));
 for(const [d,chain] of Object.entries(etfOptions)){
   const historyReady=keep('etfOptionHistory',d),priorReady=keep('etfOptionChain',chain.previous);
   const research=Object.fromEntries(Object.entries(chain.research).map(([k,v])=>{
     const row={...v};
     if(cut&&(!v.cleared?.seen||v.cleared.seen>cut))delete row.cleared;
     if(!row.cleared||cut&&(!v.directory?.seen||v.directory.seen>cut))delete row.directory;
     if(!priorReady)delete row.positions;
     if(!historyReady)Object.assign(row,{priorN:0,rank:null,volOiCorr:null,audit:null,historyPending:true});
     return [k,row];
   }));
   etfOptions[d]={...chain,research};
 }
 return {...source,mainFlow,margin,derivatives,etfHistory,
   etfOptions,
   etfOptionDaily:filter(source.etfOptionDaily||{},d=>keep('etfOptionDaily',d)),
   futuresPositions:filter(source.futuresPositions||{},d=>keep('futuresPositions',d)),
   industry:filter(source.industry,d=>keep('industry',d)),
   net:cut?originalNet(source,cut):source.net.filter(([d])=>d<=day),
   ...(local?{etfOptionDirectory:filter(source.etfOptionDirectory||{},d=>!!etfOptions[d]?.research['159915']?.directory),
       mainFlowStocks:filter(source.mainFlowStocks,(d)=>Object.hasOwn(mainFlow,d))}:{})};
}
function pinDate(day,{revised=false}={}){
 const u=new URL(location.href);
 clearObservations(u);
 if(day)u.searchParams.set('date',day);else {u.searchParams.delete('date');u.searchParams.delete('basis')}
 if(day&&revised)u.searchParams.set('basis','revised');
 history.replaceState(null,'',u);
 for(const k of dayKeys)delete state[k];
}
function dateStatus(){
 const day=selectedDate(),control=[...root.querySelectorAll('select[data-key]')].find(s=>dayKeys.has(s.dataset.key));
 const actual=control?.value||root.querySelector('select[data-field="mpDay"]')?.value;
 const back=local?(window.LOCAL_REVIEW_URL||'https://telltellfish.github.io/'):location.protocol==='file:'&&/\/public\//.test(location.pathname)?'https://telltellfish.github.io/':'../index.html';
 $('#close-link').href=$('#home').href=back+(day?'?date='+day:'');
 const intraday=root.querySelector('.fa-state,.topic-status')?.dataset.asof;
 const supply=root.querySelector('.fsup-versions')?.dataset.asof;
 const active=tab==='activeETF'&&activeAsOf().p.daily.findLast(r=>ok(r[2]))?.[0];
 const stock=tab==='stockMargin'&&root.querySelector('[data-key="stockDay"]')?.value;
 const marginEnd=tab==='marginHistory'?root.querySelector('[data-margin-end]')?.dataset.marginEnd:tab==='margin'&&location.hash==='#margin/index'&&state.marginPlotEnd;
 const stamps=supply?'日历 '+supply:active?'申赎 '+active:stock?'融资 '+stock:marginEnd?'余额 '+marginEnd+(actual?' · 行业 '+actual:''):'';
 $('#stamp').textContent=day?'回看 '+day+(stamps?' · '+stamps:''):intraday||stamps||(actual?'观察日 '+actual:'收盘基准 '+D.asof);
 const param=tab==='basis'?'basisDay':tab==='stockMargin'?'stockDay':(tab==='overview'||tab==='cross')?'overviewDay':tab==='vix'?'volDay':location.hash==='#margin/index'?'sectorDay':tab==='marketReview'?'marketDay':null;
 if(!day&&(!param||!new URLSearchParams(location.search).has(param)))return;
 const timeline=boardTimeline()||cutoffTabs.has(tab);
 if(!timeline&&tab!=='minute'&&tab!=='basis'&&(actual===day||(!actual&&day===D.asof)))return;
 const warn=document.createElement('div');
 warn.className='date-note';
 warn.textContent=tab==='minute'&&day===actual?day+' · 收盘回放，已固定交易日。':timeline?day+(knownBy()?' · 当时可知：按截至当晚的已核记录。':' · 事后复盘：含后来补齐的数据。')+
   (stamps?stamps+'。':actual&&actual!==day?'当前可用 '+actual+'。':''):actual?day+' 无同日记录，当前显示 '+actual+'。':day+' 为复盘基准日，'+(stamps?stamps+'。':'本专题独立更新，以各项标注日期为准。');
 if(tab==='basis')warn.textContent=(day?'回看截止 '+day+' · ':'')+(actual?'基差观察日 '+actual:'无可用观察日');
 else if(!day)warn.textContent='最新核验版本 · '+(stamps||(actual?'观察日 '+actual:'无可用观察日'));
 else if(timeline){
   const toggle=document.createElement('button');toggle.textContent=knownBy()?'看事后复盘':'看当时可知';
   toggle.onclick=()=>{const u=new URL(location.href);if(knownBy())u.searchParams.set('basis','revised');else u.searchParams.delete('basis');delete state.ed;history.replaceState(null,'',u);render()};
   warn.append(' ',toggle);
 }
 const reset=document.createElement('button');reset.textContent='返回最新';reset.onclick=()=>{pinDate(null);render()};
 warn.append(' ',reset);root.prepend(warn);
}
const ico='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/></svg>';
function choose(k,def,options){
 if(Object.hasOwn(observationKeys,k))return state[k]=def;
 const dates=dayKeys.has(k)&&selectedDate();
 const list=ls(options).map(o=>String(o[0]));
 let v=k==='ed'&&knownBy()&&state.ed&&list.includes(state.ed)?state.ed:dates||state[k]||def;
 if(k==='ed'&&location.hash==='#etf/compare'){
   const requested=new URLSearchParams(location.search).get('basketDay');
   if(list.includes(requested))v=requested;
 }
 if(!list.includes(String(v)))v=dates?list.filter(d=>d<=dates).sort().at(-1)??def:def;
 return state[k]=String(v);
}
function select(k,title,opts,def){const v=choose(k,def,opts);return '<label>'+esc(title)+'<select data-key="'+esc(k)+'" aria-label="'+esc(title)+'">'+ls(opts).map(([a,b])=>'<option value="'+esc(a)+'" '+(String(a)===v?'selected':'')+'>'+esc(b)+'</option>').join('')+'</select></label>'}
function head(title,sub,ctrl=''){root.insertAdjacentHTML('beforeend','<div class="sectionhead"><div><h2>'+esc(title)+'</h2><p class="sub">'+esc(sub)+'</p></div><div class="ctrl">'+ctrl+'</div></div>')}
function chapter(n,title,meta='',ctrl=''){
 const el=document.createElement('header');el.className='reading-chapter';
 el.innerHTML='<span class="chapter-number">'+String(n).padStart(2,'0')+'</span><h3>'+esc(title)+'</h3>'+(meta?'<small>'+esc(meta)+'</small>':'')+(ctrl?'<div class="ctrl">'+ctrl+'</div>':'');root.append(el);
}
function signal(txt){
 const text=String(txt),i=text.indexOf('｜');
 const copy=i>0&&i<=10?'<strong>'+esc(text.slice(0,i))+'</strong>'+esc(text.slice(i+1)):esc(text);
 root.insertAdjacentHTML('beforeend','<p class="signal">'+copy+'</p>');
}
function section(title,tag=''){const el=document.createElement('section');el.className='plot';el.innerHTML='<div class="plothead"><h3>'+esc(title)+'</h3><span class="pill">'+esc(tag)+'</span></div>';root.append(el);return el}
function plot(title,tag,opt,note='',height=0){const el=section(title,tag),ch=document.createElement('div');ch.className='chart';if(height)ch.style.height=height+'px';ch.setAttribute('role','img');ch.setAttribute('aria-label',title+'。'+tag);el.append(ch);
const chart=echarts.init(ch,null,{renderer:'canvas'});if(note){const p=document.createElement('p');p.className='note';p.textContent=note;el.append(p)}
const base={animation:false,color:colors,textStyle:{fontFamily:'"Microsoft YaHei",sans-serif',color:'#32484e',fontSize:11},tooltip:{trigger:'axis',confine:true,renderMode:'richText',valueFormatter:v=>ok(v)?fmt(v):'暂无',axisPointer:{type:'cross'}},legend:{type:'scroll',top:0,left:0,itemWidth:14,textStyle:{fontSize:11}},grid:{left:12,right:18,top:60,bottom:26,containLabel:true},aria:{enabled:true}};
chart.setOption(Object.assign(base,opt));charts.push(chart);return chart}
const dateAxis=(x)=>({type:'category',data:x,axisLabel:x[0]==='09:30'?ETFBoards.minuteLabels:{hideOverlap:true,formatter:v=>/^\d{4}-/.test(v)?v.slice(5):v},axisLine:{lineStyle:{color:'#becbc9'}},axisTick:x[0]==='09:30'?{show:false,interval:0}:{show:false}});
const axis=(name,scale=false)=>({type:'value',scale,name,nameTextStyle:{fontSize:10},axisLabel:{color:'#577071',hideOverlap:true},splitLine:{lineStyle:{color:'#e5eceb'}}});
const line=(name,data,color=colors[0],extra={})=>({name,type:'line',data,lineStyle:{width:2,color},itemStyle:{color},symbolSize:4,showSymbol:false,connectNulls:false,...extra});
const bar=(name,data,color)=>({name,type:'bar',data,barMaxWidth:20,itemStyle:{color:color||((p)=>p.value<0?green:red)}});
function chart1(title,tag,ds,ss,unit,note,scale=false){return plot(title,tag,{xAxis:dateAxis(ds),yAxis:axis(unit,scale),series:ss},note)}
function downloadTable(title,headers,view){const safe=x=>typeof x==='string'&&/^\s*[=+@\-]/.test(x)?"'"+x:String(x??'');const csv=[headers,...view].map(r=>r.map(x=>'"'+safe(x).replaceAll('"','""')+'"').join(',')).join('\r\n');let a=document.createElement('a'),u=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.href=u;a.download='复盘啦-'+title+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function table(title,headers,rows,formats=[],cellLink=null,pageSize=0){
 const el=section(title,rows.length+' 行');el.className='listing';const key='r'+serial++;const ctrl=el.querySelector('.plothead');ctrl.insertAdjacentHTML('beforeend','<button class="icon" title="导出本表 CSV" aria-label="导出'+esc(title)+' CSV">'+ico+'</button>');let view=rows.slice(),sort=-1,direction=-1;
 const box=document.createElement('div');box.className='scroll';el.append(box);
 const linked=(label,r,j)=>{const href=cellLink?.(r,j);if(!href)return esc(label);const external=href.startsWith('https://')||href.startsWith('../batches/public_fund_quarters/');return (external||href.startsWith('#')||href.startsWith('?'))?'<a href="'+esc(href)+'"'+(external?' target="_blank" rel="noreferrer"':'')+'>'+esc(label)+'</a>':esc(label)};
 let page=0,pager;
 if(pageSize&&rows.length>pageSize){
   pager=document.createElement('div');pager.className='pf-pager';el.append(pager);
   pager.innerHTML='<button type="button" aria-label="上一页" title="上一页">'+icon('arrow-right')+'</button><select aria-label="'+esc(title)+'页码">'+Array.from({length:Math.ceil(rows.length/pageSize)},(_,i)=>'<option value="'+i+'">第 '+(i+1)+' 页</option>').join('')+'</select><span></span><button type="button" aria-label="下一页" title="下一页">'+icon('arrow-right')+'</button>';
   pager.onclick=e=>{const b=e.target.closest('button');if(!b)return;page+=b===pager.firstElementChild?-1:1;draw()};
   pager.querySelector('select').onchange=e=>{page=Number(e.target.value);draw()};
 }
 const draw=()=>{
   if(pager){
     pager.firstElementChild.disabled=page===0;pager.lastElementChild.disabled=(page+1)*pageSize>=view.length;
     pager.querySelector('select').value=String(page);
     pager.querySelector(':scope > span').textContent=(page*pageSize+1)+' 至 '+Math.min((page+1)*pageSize,view.length)+' / '+fmt(view.length,0);
     box.scrollTop=0;
   }
   const visible=pager?view.slice(page*pageSize,(page+1)*pageSize):view;
   box.innerHTML='<table><thead><tr>'+headers.map((h,j)=>'<th aria-sort="'+(j===sort?(direction>0?'ascending':'descending'):'none')+'"><button data-col="'+j+'">'+esc(h)+(j===sort?(direction>0?' ↑':' ↓'):' ↕')+'</button></th>').join('')+'</tr></thead><tbody>'+visible.map(r=>'<tr>'+r.map((v,j)=>{
     const style=formats[j],stock=style==='stockNet'||style==='stockCash',signed=style==='sign'||style==='stockNet';
     const label=v==null?'暂无':!ok(v)?v:stock?stockAmount(v,signed):signed?sg(v):fmt(v,style==='int'?0:style==='fine'?5:2);
     return '<td class="'+(style==='percentile'&&ok(v)?(v>=90?'pct-hot':v>=75?'pct-warm':v<25?'pct-cool':''):signed&&ok(v)?(v<0?'down':'up'):'')+'">'+linked(label,r,j)+'</td>'
   }).join('')+'</tr>').join('')+'</tbody></table>'};
 draw();box.addEventListener('click',e=>{const b=e.target.closest('button[data-col]');if(!b)return;const i=+b.dataset.col;direction=i===sort?-direction:-1;sort=i;page=0;view.sort((a,b)=>a[i]==null?1:b[i]==null?-1:direction*(ok(a[i])&&ok(b[i])?a[i]-b[i]:String(a[i]).localeCompare(String(b[i]),'zh')));draw()});
 ctrl.querySelector('button').onclick=()=>downloadTable(title,headers,view);
 return el
}
const rangeOptions=[['5','近一周 · 5交易日'],['20','近一月 · 20交易日'],['250','近一年 · 250交易日'],['all','全部已收录']];
function trail(a,k){
 if(state[k]==='all'||!a.length)return a;
 const n=Number(state[k]);if(k==='ir')return a.slice(-n);
 const date=r=>Array.isArray(r)?r[0]:r,end=date(last(a));
 const calendar=[...new Set([...closingCalendar(),...a.map(date)])].filter(x=>x<=end).sort();
 const start=calendar.slice(-n)[0];
 return a.filter(r=>date(r)>=start);
}
function spark(a,key,dates){
 const low=Math.min(...a),high=Math.max(...a),spread=high-low;
 const y=v=>spread?5+36*(high-v)/spread:22;
 const path=a.map((v,i)=>(i?'L':'M')+(i*176/(a.length-1)+2).toFixed(1)+' '+y(v).toFixed(1)).join('');
 const id='chart-fill-'+key;
 const zero=low<0&&high>0?`<path d="M0 ${y(0)}H180" stroke="#8497b0" stroke-opacity=".65" stroke-dasharray="3 3"/>`:'';
 return `<svg viewBox="0 0 180 48" preserveAspectRatio="none" role="img" aria-label="${dates[0]} 至 ${last(dates)}，最低 ${fmt(low)}，最高 ${fmt(high)}">
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".28"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
  <path d="${path}V48H2Z" fill="url(#${id})"/>${zero}
  <path d="${path}" stroke="currentColor" stroke-width="2.1" vector-effect="non-scaling-stroke" stroke-linejoin="round" fill="none"/>
  <circle cx="178" cy="${y(last(a))}" r="2.5" fill="currentColor"/></svg>`;
}
// A slower margin archive cannot truncate the latest close in the other series.
function closingCalendar(){
 return [...new Set([...R.calendar,...(D.etfHistory?.calendar||[]),...Object.keys(D.derivatives||{}),...(D.marketCompass?.path||[]).map(r=>r[0])])].sort();
}
function kpis(day){
 const ds=closingCalendar().filter(d=>d<=day).slice(-20),fin=new Map(D.margin['沪深京'].map(r=>[r[0],r[2]])),etfs=new Map(D.net.map(r=>[r[0],r.slice(1).every(ok)?sum(r.slice(1)):null]));
 const seats=d=>{const rr=Object.values(D.derivatives[d]?.f||{}).map(r=>r[3]).filter(Boolean);return rr.length?sum(rr.map(r=>r[2]-r[3])):null};
 const fields={margin:['沪深京融资净买入','亿元',d=>fin.get(d)],etf:['宽基 ETF 净申赎','亿元',d=>etfs.get(d)],mainFlow:['逐股主力净流向','亿元',d=>D.mainFlow[d]?.net],seats:['上榜多空增减差','手',seats],options:['中证1000 · 30天隐波','%',d=>D.derivatives[d]?.research?.MO?.iv30]};
 $('#kpis').innerHTML=overviewOrder.map(([key])=>{const [title,unit,get]=fields[key],v=get(day),a=ds.map(get),signed=key!=='options';
   const tone=signed&&ok(v)&&v!==0?(v<0?'down':'up'):'neutral';
   const tail=a.findLastIndex(ok),seen=a.slice(0,tail+1),segment=seen.slice(seen.findLastIndex(n=>!ok(n))+1);
   const chart=segment.length>=2?spark(segment,key,ds.slice(tail+1-segment.length,tail+1)):'<span class="spark-empty">历史不足</span>';
   const tag=!ok(v)?(tail>=0?'走势至 '+ds[tail].slice(5):'未取得同日记录'):key==='options'?'年化':key==='seats'?window.Research.coverage(D,day):'收盘口径';
   return `<a class="kpi ${tone}" ${ok(v)?'href="#'+key+'"':'aria-disabled="true"'} data-topic="${key}">
     <header>${esc(title)}</header>
     <div class="value"><strong>${ok(v)?(signed?sg(v,key==='seats'?0:2):fmt(v)):'暂无'}</strong><em>${ok(v)?unit:''}</em></div>
     ${chart}<small><span class="kpi-day">${day} · </span>${tag}${segment.length>1?' · '+segment.length+'日':''}</small></a>`;
 }).join('');$('#kpis').querySelectorAll('a').forEach(a=>a.onclick=()=>{Object.assign(state,{ed:day,derDay:day,fd:day,sd:day,fw:'1',fg:'全部行业'})})
}
const overviewOrder=[['margin','融资'],['etf','宽基 ETF'],['mainFlow','主力资金'],['seats','股指期货'],['options','指数期权']];
function radar(){
 const {absorption,eventClock,radarEvidence}=window.ETF_BOARDS_DATA;
 return window.etfReceiptStudy.visible(absorption,eventClock,radarEvidence,knownBy(),received.fixed);
}
function radarBreadth(d){
 const cut=knownBy(),seen=window.ETF_BOARDS_DATA.radarEvidence?.breadth?.[d];
 return cut&&(!seen||seen.slice(0,10)>cut)?null:D.market[d]?.[2];
}
function initialReceipt(day){
 return window.etfReceiptStudy?.edition(window.ETF_BOARDS_DATA.eventClock,day,knownBy());
}
function receiptLabel(day){
 const clock=window.ETF_BOARDS_DATA.eventClock,record=clock?.days[day];
 if(!record)return '';
 const printed=s=>s.slice(0,16).replace('T',' ');
 const cut=knownBy(),latest=clock.revisions[day]?.findLast(r=>!cut||r.until.slice(0,10)<=cut);
 return '首份完整回执 '+printed(record.first)+(latest?'，修订 '+printed(latest.until):'')+'（北京时间）。';
}
function absorptionLead(day){
 const book=radar(),r=book?.days[day],box=document.createElement('section');box.className='absorb-lead';root.append(box);
 box.innerHTML='<div class="absorb-head"><h3>宽基 ETF 承接雷达</h3><small>'+esc(day)+' · 收盘申赎</small></div>';
 if(!r){box.insertAdjacentHTML('beforeend','<p>所选日的固定篮子尚未核齐，不沿用上一日结论。</p>');return}
 const cols=[['核心 '+book.coreN+' 只',r.core],['其余 '+(book.n-book.coreN)+' 只',r.rest],['十类合计 · '+book.n+' 只',r.total]];
 box.insertAdjacentHTML('beforeend','<dl class="absorb-values">'+cols.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd class="'+(v<0?'down':v>0?'up':'')+'">'+sg(v)+' <small>亿元</small></dd></div>').join('')+'</dl>');
 const where=r.total>0?(r.core<0?'核心组净赎回，新增净额来自其余产品':r.rest<0?'核心组净申购，其他产品合计净赎回':r.rest>r.core?'其余产品贡献的净额高于核心组':r.core>r.rest?'核心组贡献的净额高于其余产品':'两组净额相同'):r.total<0?(r.core>0?'核心组仍净申购，其余产品赎回更多':r.rest>0?'其余产品仍净申购，核心组赎回更多':'两组均未录得净申购'):'全篮子净额持平';
 const text=document.createElement('p');text.innerHTML='<strong>'+esc(r.spread)+'：'+esc(where)+'</strong>。净申购 '+r.up+' 只，净赎回 '+r.down+' 只，持平 '+r.flat+' 只。'+(ok(r.top3)?'前三只占全部正向净申购的 '+fmt(r.top3)+'%。':'正向产品不足三只，不列前三占比。');box.append(text);
 const footer=document.createElement('div');footer.className='absorb-foot';box.append(footer);
 const verdict=document.createElement('small');verdict.textContent='核心组：'+(r.event==='未触发'?'未触发逆势申购或上涨赎回':r.event||'行情或成交基准未齐')+'。样本不识别买方。';footer.append(verdict);
 const link=document.createElement('a');link.href='#etf/absorption';link.textContent='查看触发依据与历史对照 →';link.onclick=()=>{state.ed=day;state.eg='十类合计';state.absKind=['逆势净申购','上涨净赎回'].includes(r.event)?r.event:['集中承接','扩散承接'].includes(r.spread)?r.spread:'逆势净申购'};footer.append(link);
}
function absorptionStudy(day){
 const b=radar(),r=b?.days[day];if(!r){signal('所选日缺少完整宽基分组，不显示承接判断。');return}
 const g=section('承接结构与触发依据',day+' · 固定十类');g.id='etf-absorption';
 const p=document.createElement('p');
 const verified=(v,unit,format=sg)=>ok(v)?format(v)+unit:'待核';
 p.textContent='核心净申赎 '+sg(r.core)+' 亿元，其余 '+(b.n-b.coreN)+' 只 '+sg(r.rest)+' 亿元；核心成交 '+verified(r.turn,' 亿元',fmt)+'，净申赎/成交额 '+verified(r.ratio,'%')+'，沪深300 '+verified(r.change,'%')+'。';
 if(knownBy()&&(!ok(r.turn)||!ok(r.change)))p.textContent+='截至回看日，申赎已知，'+[!ok(r.turn)&&'核心成交',!ok(r.change)&&'指数涨跌'].filter(Boolean).join('、')+'未核齐，暂不判断核心事件。';
 g.append(p);
 const verdict=document.createElement('p');verdict.textContent=r.spread+' · '+r.up+' 只净申购、'+r.down+' 只净赎回、'+r.flat+' 只持平；前三只占正向净申购 '+fmt(r.top3)+'%。核心事件：'+(r.event??'待核验')+'。';g.append(verdict);
 const rules=document.createElement('details');rules.innerHTML='<summary>核心样本、分母与判断条件</summary><p>核心组固定为四只沪深300头部产品及上证50、中证500、中证1000各一只代表产品；属于历史重仓观察样本，并非当日投资者身份。核心与其余合计才是十类总额。</p><p>逆势净申购：核心净申购至少80亿元、占核心二级成交额至少30%，且沪深300涨幅不超过0.15%（含微涨）。上涨净赎回：核心净赎回至少80亿元且沪深300上涨至少0.30%。比例不是主动买单占比。</p><p>仅当总额为正时判断承接：前三只占全部正向净申购至少60%（或正向不超过三只）为集中；非集中、过半产品净申购且核心以外净额为正为扩散；其余为分化。以上为观察阈值，不是预测模型。</p>';g.append(rules);
 const ds=Object.keys(b.days).filter(d=>d<=day).sort(),cal=R.calendar.filter(d=>d<=day).slice(-20);
 chart1('核心承接是否扩散','近20个交易日',cal,[bar('核心 7 只',cal.map(d=>b.days[d]?.core??null),'#39579b'),bar('其余样本',cal.map(d=>b.days[d]?.rest??null),'#bf7643'),line('十类合计',cal.map(d=>b.days[d]?.total??null),'#252f41')],'亿元','两组互不重叠；折线是两组净额之和。');
 const choices=['逆势净申购','上涨净赎回','集中承接','扩散承接'];
 const heading=section('触发日与未触发日','数据截至 '+day);heading.insertAdjacentHTML('beforeend',select('absKind','观察条件',choices,choices[0]));
 const kind=state.absKind,isCore=choices.indexOf(kind)<2;
 const eligible=ds.filter(d=>isCore?b.days[d].event!=null:b.days[d].total>0);
 const hit=d=>(isCore?b.days[d].event:b.days[d].spread)===kind;
 const med=arr=>{if(!arr.length)return null;const a=arr.slice().sort((x,y)=>x-y),m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2};
 const rows=[];
 for(const h of [1,5,20])for(const on of [true,false]){
   const candidates=eligible.filter(d=>hit(d)===on);
   const sample=candidates.flatMap(d=>{const f=b.days[d].future[h],base=radarBreadth(d),end=f&&radarBreadth(f[0]);return f&&f[0]<=day&&ok(f[1])&&ok(base)&&ok(end)?[[f[1],end-base]]:[]});
   rows.push([h+' 个交易日',on?'触发':'未触发',candidates.length,sample.length,med(sample.map(v=>v[0])),med(sample.map(v=>v[1]))]);
 }
 table('后续表现 · 同一批有效样本',['观察期','分组','观察日数','有效样本数','沪深300涨跌中位数（%）','全市场上涨占比变化中位数（百分点）'],rows,['','','int','int','sign','sign']);
 signal(eligible[0]?'观察自 '+eligible[0]+' 至 '+day+'；'+(isCore?'对照为同期间未触发所选核心条件的可判定日。':'扩散度仅对净申购日作比较。')+' 尚未走完窗口或缺任一指标的样本不计。窗口可能重叠，结果不代表胜率或因果。':'截至所选日没有可判定样本。');
 const dates=eligible.filter(hit).reverse();
 if(!dates.length){signal('截至所选日未出现该条件的触发记录。');return}
 const clock=window.ETF_BOARDS_DATA.eventClock;
 const analysis=clock&&window.etfReceiptStudy.draw({clock,dates,series:b.days,calendar:R.calendar,end:day,
   proof:window.ETF_BOARDS_DATA.radarEvidence,field:isCore?'event':'spread',kind,median:med,section});
 const records=table('触发记录',['交易日','核心净申赎（亿）','其余净申赎（亿）','净申购只数','前三贡献（%）','核心净额/成交（%）','沪深300当日（%）'],dates.map(d=>{const v=b.days[d];return [d,v.core,v.rest,v.up,v.top3,v.ratio,v.change]}),['','sign','sign','int','','sign','sign'],(_,j)=>j===0?'#etf':null);
 const detail=section('单次触发回看','截至 '+day);detail.tabIndex=-1;detail.insertAdjacentHTML('beforeend',select('absEvent','触发日期',dates,dates[0]));
 records.addEventListener('click',e=>{const a=e.target.closest('td a');if(!a)return;e.preventDefault();state.absEvent=a.textContent;render();const focus=root.querySelector('[data-key="absEvent"]');focus?.focus({preventScroll:true});focus?.scrollIntoView({block:'center'})});
 const t=state.absEvent,v=b.days[t];const follow=[1,5,20].map(h=>{
   const f=v.future[h],m=radarBreadth(t),z=f&&radarBreadth(f[0]);
   if(!f||f[0]>day)return [h+' 日','窗口未满',null,null];
   const missing=[!ok(f[1])&&'指数',(!ok(z)||!ok(m))&&'广度'].filter(Boolean);
   return [h+' 日',f[0]+(missing.length?' · '+missing.join('、')+'待核':''),f[1],ok(z)&&ok(m)?z-m:null];
 });
 table('从 '+t+' 收盘起算',['交易日后','观察终点','沪深300涨跌（%）','全市场上涨占比变化（百分点）'],follow,['','','sign','sign']);
 const entry=analysis?.after[t];
 if(entry){
   const info=document.createElement('p');info.className='note';
   info.textContent=receiptLabel(t)+(isCore?'三项齐备 '+entry.first.slice(0,16).replace('T',' ')+'。':'')+(entry.changed?'前后分类不同，该日不参与配对。':entry.delayed?'次日收盘前尚未收齐，仅保留事件回看。':entry.duplicate?'同一回执起点仅计入最近一次事件。':entry.start?'资料齐备后首个收盘：'+entry.start+'。':'截至观察日尚无回执后的收盘点。');
   detail.append(info);
 }
 const perFund=local&&(initialReceipt(t)?.perFund||D.perFund[t]);
 if(perFund){
   const sample=Object.entries(perFund).sort((a,b)=>kind==='上涨净赎回'?a[1]-b[1]:b[1]-a[1]).filter(e=>kind==='上涨净赎回'?e[1]<0:e[1]>0).slice(0,3);
   table(t+' · '+(kind==='上涨净赎回'?'净赎回':'净申购')+'贡献前三',['代码','基金','样本组','净申赎（亿）'],sample.map(([k,x])=>[k,D.holdings[k][0],b.coreCodes.includes(k)?'核心':'其余',x]),['','','','sign']);
 }
}
function overviewDays(){
 const cutoff=selectedDate();
 const first=window.FLOW.net[0]?.[0];
 return [...new Set([...window.FLOW.net.map(r=>r[0]),...keys(D.derivatives),...keys(window.FLOW.mainFlow),
   ...D.margin['沪深京'].map(r=>r[0]).filter(d=>d>=first)])].filter(d=>!cutoff||d<=cutoff).sort();
}
function overview(){
 const cutoff=selectedDate();
 const fin=new Map(D.margin['沪深京'].map(r=>[r[0],r[2]])),etfs=new Map(D.net.filter(r=>r.slice(1).every(ok)).map(r=>[r[0],r]));
 const days=overviewDays();
 const selected=observationDay('od',days);
 if(!selected){
   delete state.od;
   $('#kpis').replaceChildren();
   head('资金总览','截至所选日期暂无可核验的观察日。');return;
 }
 head('资金总览','收盘判断按所选交易日统计，盘中成交另列时点。',select('od','收盘日期',days.slice().reverse(),selected));
 const d=state.od,ds=closingCalendar().filter(s=>s<=d).slice(-20),prev=ds.at(-2),mg=fin.get(d),pm=fin.get(prev),row=etfs.get(d),total=r=>r?sum(r.slice(1)):null,net=total(row),mf=D.mainFlow[d];
 const dirs=row?D.categories.map((g,i)=>[g,row[i+1]]).sort((a,b)=>b[1]-a[1]):[],pos=dirs.filter(r=>r[1]>0).length;
 const partial=[ok(mg)?'融资'+(mg>0?'净买入':mg<0?'净偿还':'净额持平'):null,row?'宽基 ETF '+(net>0?'净申购':net<0?'净赎回':'申赎持平'):null,ok(mf?.net)?'主力订单'+(mf.net>0?'净流入':mf.net<0?'净流出':'净额持平'):null].filter(Boolean);
 const title=ok(mg)&&row?desk.title(net,mg,pm,total(etfs.get(prev)),pos,dirs.length):partial.join('，')||'当日三项资金数据均待核验';
 const coverage=(label,has,valid)=>{const prior=valid.filter(t=>t<=d).sort().at(-1);return label+'：'+(has?d+' 已核验':prior?'当日待核验（最近 '+prior+'）':'截至所选日无已核验值')};
 if(!cutoff&&!new URLSearchParams(location.search).has('overviewDay')&&d===D.asof)
   disposeMinuteRelay=window.flowTapeStrip?.(root,D,window.ETF_BOARDS_DATA);
 const intro=document.createElement('div');intro.className='briefing overview-lead';
 intro.innerHTML='<div class="brief-main"><div class="brief-label">'+esc(d)+' · 收盘判断</div><h3>'+esc(title)+'</h3></div>';
 const main=intro.firstChild,p=document.createElement('p');p.textContent=mf&&ok(mg)&&mf.net*mg<0?'融资净额与主力订单流方向相反，不能据此判断资金全面回流。':'申赎、融资和主力订单流各有口径，不合计为市场净流入。';main.append(p);
 const cov=document.createElement('p');cov.className='note';cov.textContent=[coverage('融资',ok(mg),[...fin].filter(x=>ok(x[1])).map(x=>x[0])),coverage('ETF 申赎',!!row,[...etfs.keys()]),coverage('主力订单流',ok(mf?.net),keys(D.mainFlow).filter(t=>ok(D.mainFlow[t].net)))].join('　|　');main.append(cov);
 const cross=document.createElement('a');cross.href='#cross';cross.textContent='同日盘面与温度 →';cross.onclick=()=>{state.cd=d};main.append(cross);root.append(intro);
 const lead=window.Research.headline(D,d);
 if(lead)main.append(lead);
 root.append($('#kpis'));
 const meta=document.createElement('div');meta.className='brief-context';meta.append(cov,p);root.append(meta);
 window.MarketCompass?.overview({root,D,B:window.ETF_BOARDS_DATA,day:d,title,cut:knownBy(),contractTerm});
 const study=window.Research.analysis(D,closingCalendar(),d);
 if(study){
   root.append(window.Research.matrix(study));
   const vintage=window.FLOW_VINTAGE?.[d];
   if(vintage?.ready&&(!knownBy()||vintage.ready.slice(0,10)<=knownBy())){
     const receipt=document.createElement('div');receipt.className='time-note';
     receipt.textContent='三项均有上线记录：'+vintage.ready+(vintage.ready>d+' 15:00'?' · 披露后回看':'');
     meta.append(receipt);
   }
   const watch=document.createElement('p');
   watch.className='next-check';
   watch.textContent=ok(net)&&ok(mg)&&net*mg<0?'下一日验证：宽基申赎与融资能否同向，主力净额是否同步转强。':'下一日验证：关注融资和宽基申赎能否延续，以及净流入个股是否过半。';
   main.append(watch);
 }
 const waiting=(label,rows,get)=>{
   const r=rows.findLast(r=>r[0]<d&&ok(get(r)));
   return label+'当日待核。'+(r?'最近可用 '+r[0]+'：'+sg(get(r))+' 亿元，不计入当日判断。':'此前无同口径记录。');
 };
 const conclusions={...desk.overview(d),margin:ok(mg)?'沪深京融资净买入 '+sg(mg)+' 亿元'+(ok(pm)?'，上日 '+sg(pm)+' 亿元。':'。'):waiting('融资',D.margin['沪深京'],r=>r[2]),
   etf:row?'十类宽基合计净申赎 '+sg(net)+' 亿元，'+pos+' / '+dirs.length+' 类净申购。':waiting('固定篮子申赎',D.net,total),
   mainFlow:mf?'逐股净额 '+sg(mf.net)+' 亿元，'+mf.positive+' / '+mf.n+' 只净流入。最高行业：'+Object.entries(mf.groups).sort((a,b)=>b[1][0]-a[1][0])[0][0]+'。':'尚无同日逐股核验结果。'};
 const evidence={
   margin:()=>{if(!ds.some(t=>ok(fin.get(t))))return;chart1('融资 · 净买入趋势',ok(mg)?d:'截至 '+ds.findLast(t=>ok(fin.get(t))),ds,[bar('融资净买入',ds.map(x=>fin.get(x)??null))],'亿元','买入额减偿还额。正值是净融资买入，不等于所有投资者都在加仓。')},
   etf:()=>{if(!ds.some(t=>etfs.has(t)))return;
   chart1('宽基 ETF · 十类合计净申赎',row?d:'截至 '+ds.findLast(t=>etfs.has(t)),ds,[bar('估算净申赎',ds.map(x=>total(etfs.get(x))))],'亿元','可比份额变化乘当日单位净值。同日方向分布见下图。');
   if(!row)return;
   const ranks=dirs.slice().reverse();
 plot('资金流向了哪些宽基','固定十类 · 亿元',{grid:{left:8,right:44,top:25,bottom:15,containLabel:true},xAxis:{...axis('亿元'),min:v=>Math.min(0,v.min)-Math.max(v.max-v.min,1)*.19,max:v=>Math.max(0,v.max)+Math.max(v.max-v.min,1)*.18},yAxis:{type:'category',data:ranks.map(r=>r[0]),axisLabel:{interval:0,color:'#364950'}},series:[{name:'净申赎',type:'bar',barMaxWidth:14,data:ranks.map(r=>({value:r[1],itemStyle:{color:r[1]<0?green:red},label:{show:true,position:r[1]<0?'left':'right',color:'#394b51',formatter:()=>sg(r[1],1)}}))}]},'净申赎按可比份额变化乘当日单位净值估算。',330);
   },mainFlow:()=>flowBrief(d),seats:()=>desk.overviewCharts(d,'seats'),options:()=>desk.overviewCharts(d,'options')};
 for(const [i,[key,name]] of overviewOrder.entries()){
   const summary=document.createElement('dl');summary.className='judgment';root.append(summary);
   const no=String(i+1).padStart(2,'0'),container=document.createElement('div');container.dataset.topic=key;
   const title=document.createElement('dt');title.className='evidence-heading';title.tabIndex=-1;title.id='evidence-'+key;
   const jump=document.createElement('button');jump.type='button';jump.dataset.number=no;jump.textContent=name;jump.title='定位到'+name+'图表';jump.onclick=()=>{title.focus({preventScroll:true});title.scrollIntoView({block:'start'})};
   const dd=document.createElement('dd');title.append(jump);dd.textContent=conclusions[key];container.append(title,dd);summary.append(container);
   evidence[key]();
   if(key==='etf'&&row)absorptionLead(d);
   if(key==='mainFlow'&&study)root.append(window.Research.migration(study));
   if(key==='options'&&(!knownBy()||(row&&ok(mg)&&mf)))root.append(window.Research.historyPanel(d));
   const available={margin:ok(mg),etf:!!row,mainFlow:!!mf,seats:Object.keys(D.derivatives[d]?.f||{}).length>0,options:!!D.derivatives[d]?.research?.MO};
   if(available[key]){const a=document.createElement('a');a.className='evidence-more';a.href='#'+key;a.textContent=name+'明细 →';a.onclick=()=>{Object.assign(state,{ed:d,derDay:d,fd:d,sd:d,fw:'1',fg:'全部行业'})};title.append(a)}
 }
}
function flowBrief(day){
 const v=D.mainFlow[day];if(!v){signal('主力资金：'+day+' 尚无同日逐股核验结果。');return}
 const ds=R.calendar.filter(d=>d<=day).slice(-20),g=Object.entries(v.groups).sort((a,b)=>b[1][0]-a[1][0]),lead=v.leaders.find(x=>x[3]>0),lag=v.leaders.find(x=>x[3]<0);
 chart1('主力资金 · 近一月净流向',day,ds,[bar('逐股净额合计',ds.map(d=>D.mainFlow[d]?.net??null))],'亿元','iFinD 逐股成交分类，与 DDE 大单净额不同。另有 '+(v.active-v.n)+' 只有成交但无当日主力字段。');
 signal('行业净额最高：'+g[0][0]+' '+sg(g[0][1][0])+' 亿；最低：'+g.at(-1)[0]+' '+sg(g.at(-1)[1][0])+' 亿。'+[lead&&('个股流入首位：'+lead[1]+' '+sg(lead[3])+' 亿'),lag&&('流出首位：'+lag[1]+' '+sg(lag[3])+' 亿')].filter(Boolean).join('；')+'。')
}
function mainFlow(){
 const book=D.mainFlow,days=sorted(book);
 if(!days.length){head(tabs.mainFlow,'暂无已核验的 iFinD 截面。');return}
 let ctrl=select('fd','截止交易日',days.slice().reverse(),last(days));
 const d=state.fd,v=book[d],wins=[['1','单日'],...Object.keys(v.windows).map(x=>[x,x==='5'?'近一周 · 5交易日':'近一月 · 20交易日'])];
 ctrl+=select('fw','累计区间',wins,'1');const a=v.windows[state.fw]||v,gs=Object.entries(a.groups).sort((x,y)=>y[1][0]-x[1][0]);
 ctrl+=select('fg','个股范围',['全部行业',...gs.map(r=>r[0])],'全部行业');
 const g=state.fg,group=g==='全部行业'?null:g;
 head(tabs.mainFlow,'行业与个股 · iFinD 逐股加总 · 亿元',ctrl);
 statline([['样本净流向',sg(a.net)+' 亿',a.start?a.start+' 至 '+d:d],['净流入股票',a.positive+' / '+a.n,'按代码去重，净额大于零'],['截止日披露覆盖',v.n+' / '+v.active,'分母为当日有成交 A 股，不含存托凭证']]);
 signal('截止日沪 / 深 / 京分别取得 '+['SH','SZ','BJ'].map(m=>v.markets[m]||0).join(' / ')+' 只有效值。行业采用采集时的申万一级标签（截止日标签快照 '+v.classification+'），不视为历史当时的分类。');
 const ends=[...gs.slice(0,4),...gs.slice(-4)].reverse();
 plot('行业净额 · 排名前后四位',a.start?a.start+' 至 '+d:d,{xAxis:axis('亿元'),yAxis:{type:'category',data:ends.map(r=>r[0]),axisLabel:{interval:0}},series:[bar('净流向',ends.map(r=>r[1][0]))]},'最高和最低均按有符号净额排名，并不预设流入或流出。',300);
 const hdr=['证券代码','公司','行业','净流向(亿)','有值交易日'];
 if(local){
   const map=new Map();
   for(const dt of (a.days||[d]))for(const [code,name,s,x] of D.mainFlowStocks[dt]){
     if(group&&s!==group)continue;
     const r=map.get(code)||[code,name,s,0,0];r[1]=name;r[2]=s;if(ok(x)){r[3]+=x;r[4]++}map.set(code,r)
   }
   const rows=[...map.values()].sort((u,v)=>Number(!!v[4])-Number(!!u[4])||v[3]-u[3]||u[0].localeCompare(v[0])).map(([k,n,s,x,c])=>[k,n,s,c?x/1e10:null,c]);
   browse('个股净流向 · 含未披露股票',hdr,rows,['','','','sign','int'])
 }else{
   table('个股贡献 · 流入与流出各前三',hdr,(group?a.ranks[group]:a.leaders).map(r=>[...r.slice(0,4),r[4]??1]),['','','','sign','int'])
 }
 table('全行业对账',['申万一级','净流向(亿)','有效股票','净流入股票'],gs.map(([k,r])=>[k,...r]),['','sign','int','int']);
 signal('净额为 iFinD 订单流分类，不识别实际买方。累计只开放连续覆盖的窗口，个股仅累加有值交易日。公开版只列贡献排名；本机可检索全部有效个股。');
}
function etfHeat(rows){
 const wide=window.ETF_BOARDS_DATA?.broadDaily,labels=wide?.labels??[];
 const cutoff=knownBy(),history=window.ETF_BOARDS_DATA?.equityEtfHistory;
 const byDay=new Map();
 if(history?.series){
   for(const r of history.series){
     if(r.broad&&(!cutoff||r.available<=cutoff))byDay.set(r.day,labels.map(k=>r.broad[k]));
   }
 }else if(!cutoff)for(const [d,...vs] of wide?.rows||[])byDay.set(d,vs);
 const aligned=rows.map(([d])=>byDay.get(d)),common=D.categories.map(g=>labels.indexOf(g));
 const extras=labels.map((g,i)=>[g,i]).filter(([,i])=>!common.includes(i));
 const hasWide=common.every(i=>i>=0)&&aligned.some(Boolean);
 const full=a=>a?.length&&a.every(ok)?sum(a):null;
 const fixed=rows.map(r=>full(r.slice(1))),expanded=aligned.map(full);
 const delta=aligned.map((vs,i)=>{
   const same=full(common.map(j=>vs?.[j]));
   return ok(same)&&ok(fixed[i])?same-fixed[i]:null;
 });
 const el=section('近20日净申赎','亿元 · 固定 '+D.n+' 只'),wrap=document.createElement('div'),grid=document.createElement('table');
 const exportBtn=document.createElement('button');exportBtn.type='button';exportBtn.className='icon';exportBtn.innerHTML=ico;
 exportBtn.title='导出固定和扩展样本原值 CSV';exportBtn.setAttribute('aria-label',exportBtn.title);
 exportBtn.onclick=()=>downloadTable('宽基申赎口径对照-'+last(rows)[0],['日期',...D.categories.map(g=>'固定·'+g),'固定合计',...labels.map(g=>'扩展·'+g),'扩展合计','同名十类差额'],rows.map((r,i)=>[r[0],...[...r.slice(1),fixed[i],...labels.map((_,j)=>aligned[i]?.[j]),expanded[i],delta[i]].map(v=>ok(v)?Number(v.toFixed(2)):null)]));
 el.querySelector('.plothead').append(exportBtn);
 wrap.className='etf-heat-scroll';wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','按交易日对齐的宽基净申赎额');
 grid.className='etf-heat';grid.style.setProperty('--dates',rows.length);
 const header=grid.createTHead().insertRow(),body=grid.createTBody();
 const heading=(row,txt,scope)=>{const th=document.createElement('th');th.scope=scope;th.textContent=txt;row.append(th)};
 heading(header,'固定十类','col');rows.forEach(r=>heading(header,r[0].slice(5),'col'));
 const lin=x=>(x/=255)<=.04045?x/12.92:((x+.055)/1.055)**2.4;
 const lum=([r,g,b])=>.2126*lin(r)+.7152*lin(g)+.0722*lin(b),ink=lum([16,25,35]);
 function addRow(group,values,kind,j){
   const tr=body.insertRow();tr.className=kind;heading(tr,group,'row');
   const peak=Math.max(.000001,...values.filter(ok).map(Math.abs));
   rows.forEach(([day],k)=>{
     const cell=tr.insertCell(),v=values[k];
     if(!ok(v)){cell.textContent='暂无';return}
     if(kind==='fixed'||kind==='extra'){
       const s=Math.abs(v)/peak,to=v<0?[27,112,87]:[173,53,57];
       const rgb=[245,245,242].map((x,h)=>Math.round(x+(to[h]-x)*s)),l=lum(rgb);
       cell.style.backgroundColor='rgb('+rgb.join(',')+')';cell.style.color=(l+.05)/(ink+.05)>1.05/(l+.05)?'#101923':'#fff';
     }
     const active=kind==='fixed'&&day>=D.net[0][0],b=document.createElement(active?'button':'span');
     b.textContent=sg(v);b.title=day+' · '+group+' · '+sg(v)+' 亿元';
     const ext=aligned[k]?.[common[j]];
     if(kind==='fixed'&&ok(ext))b.title+=' · 扩展口径 '+sg(ext)+' 亿元，差额 '+sg(ext-v)+' 亿元';
     b.setAttribute('aria-label',b.title);
     if(active){b.type='button';b.onclick=()=>{
       if(!knownBy())pinDate(day,{revised:true});
       state.ed=day;state.eg=group;render();root.scrollIntoView({block:'start'});
     }}
     cell.append(b);
   });
 }
 for(const [j,group] of [...D.categories.entries()].reverse())addRow(group,rows.map(r=>r[j+1]),'fixed',j);
 addRow('固定合计',fixed,'total');
 if(hasWide){
   addRow('同名十类差额',delta,'difference');
   for(const [group,j] of extras)addRow(group,aligned.map(v=>v?.[j]),'extra');
   addRow('扩展合计',expanded,'total expanded');
 }
 wrap.append(grid);el.append(wrap);wrap.scrollLeft=wrap.scrollWidth;
 const note=document.createElement('p');note.className='note';
 note.textContent='正数为净申购，负数为净赎回。色深只在同行内比较。'+(hasWide?'扩展合计＝固定合计＋同名十类差额＋'+extras.map(([name])=>name).join('、')+'的净额。同名差额来自基金样本不同，两种合计不能相加。':'当前窗口无可对齐的扩展数据。');
 el.append(note);
}
function etf(){
 if(!D.net.length){head('宽基 ETF 申赎','所选日还未取得固定十类的完整回执。');return}
 const days=D.net.map(r=>r[0]),gr=['十类合计','十类分项',...D.categories];
 const ctrl=select('ed','观察日',days.slice().reverse(),last(days))+select('eg','指数篮子',gr,gr[0])+select('er','区间',rangeOptions,'20');
 head('宽基 ETF 申赎','固定十类样本 · '+D.n+' 只 · 以可比份额差乘当日单位净值估算',ctrl);
 const series=D.net.filter(r=>r[0]<=state.ed),i=D.categories.indexOf(state.eg),val=r=>i<0?(r.slice(1).every(ok)?sum(r.slice(1)):null):r[i+1];
 const cal=D.etfHistory.calendar.filter(d=>d<=state.ed),hist=[...D.etfHistory.rows,...series],idx=new Map(hist.map(r=>[r[0],r]));
 const plotDays=state.er==='all'?cal.filter(d=>d>=hist[0][0]):cal.slice(-Number(state.er)),vs=plotDays.map(d=>idx.has(d)?val(idx.get(d)):null);let total=0;
 const cur=last(series),periodTotal=(n,j)=>{const dates=cal.slice(-n),values=dates.map(d=>idx.get(d)?.[j+1]);return dates.length===n&&dates.at(-1)===state.ed&&values.every(ok)?sum(values):null};
 const fromFirst=cal.filter(d=>d>=D.net[0][0]).length;
 const tr=D.turnover[state.ed];
 const ix=D.categories.map((g,j)=>{
   const amount=tr?.[j],v=cur[j+1];
   return [g,v,periodTotal(5,j),periodTotal(20,j),periodTotal(250,j),periodTotal(fromFirst,j),amount??null,
     ok(v)&&amount>0?100*v/amount:null];
 }).sort((a,b)=>b[1]-a[1]);
 const base=cal.slice(-61,-1).map(d=>idx.has(d)?val(idx.get(d)):null),rank=base.length===60&&base.every(ok)?100*(base.filter(x=>x<val(cur)).length+0.5*base.filter(x=>x===val(cur)).length)/60:null;
 signal(state.ed+'，固定十类净申赎估算 '+sg(sum(cur.slice(1)))+' 亿元；'+ix.filter(r=>r[1]>0).length+' 类净申购。最大净流入方向：'+(ix[0][1]>0?ix[0][0]+' '+sg(ix[0][1])+' 亿元':'无')+'。'+(ok(rank)?(i<0?'十类合计':state.eg)+'当日净额处在此前60日的 '+fmt(rank,1)+'% 分位。':'此前不足60日，不给历史分位。'));
 if(state.eg==='十类分项'){
   chart1('十类宽基 · 日净申赎构成','固定样本',plotDays,D.categories.map((g,j)=>({name:g,type:'bar',stack:'flow',itemStyle:{color:['#18639a','#d76e32','#138879','#9658a1','#b39337','#5276c7','#bc5067','#62903d','#846553','#457f91'][j]},data:plotDays.map(d=>idx.get(d)?.[j+1]??null)})),'亿元','净申购与净赎回分列零轴两侧。');
 }else plot(state.eg+' · 资金轨迹','亿元',{xAxis:dateAxis(plotDays),yAxis:[axis('单日'),{...axis('累计'),splitLine:{show:false}}],series:[bar('单日净申赎',vs),line('区间累计',vs.map(v=>total=ok(v)&&ok(total)?total+v:null),colors[1],{yAxisIndex:1})]},'已核验 '+vs.filter(ok).length+' / '+plotDays.length+' 个交易日；缺少日值不补零。');
 const compare=table('十类宽基对照',['跟踪指数','当日（亿）','近一周（亿）','近一月（亿）','近一年（亿）',D.net[0][0]+' 起累计（亿）','当日成交额（亿）','净申赎 / 成交额（%）'],ix,['','sign','sign','sign','sign','sign','','sign']);
 compare.id='basket-compare';
 compare.querySelector('.pill').textContent=state.ed+' · 亿元';
 signal('前五项为净申赎，成交额是同日二级市场成交，二者不相加。没有同日成交时不算比值。');
 signal(receiptLabel(state.ed)+'周、月、年分别为最近 5、20、250 个交易日。按现有篮子回溯，仅计前一交易日已上市的基金，不含首发份额。');
 etfHeat(cal.slice(-20).map(d=>idx.get(d)??[d,...D.categories.map(()=>null)]));
 const original=local&&initialReceipt(state.ed);
 if(original?.perFund){
   const core=new Set(radar().coreCodes),entries=Object.entries(original.perFund).filter(([k])=>i<0||D.holdings[k][1]===state.eg).sort((a,b)=>b[1]-a[1]);
   table('基金申赎明细 · 当时版本',['代码','基金','跟踪方向','样本组','估算净申赎（亿）'],entries.map(([k,v])=>[k,...D.holdings[k],core.has(k)?'核心':'其余',v]),['','','','','sign']);
 }else if(local&&observed('fixed',state.ed)){
   const core=new Set(radar().coreCodes),entries=Object.entries(D.perFund[state.ed]).filter(([k])=>i<0||D.holdings[k][1]===state.eg).sort((a,b)=>b[1]-a[1]);
   table('基金申赎明细',['代码','基金','跟踪方向','样本组','估算净申赎（亿）','前一交易日','前日份额（亿份）','折算比例','当日份额（亿份）','当日单位净值'],entries.map(([k,v])=>[k,...D.holdings[k],core.has(k)?'核心':'其余',v,...D.inputs[state.ed][k]]),['','','','','sign','','fine','fine','fine','fine']);
 }
 absorptionStudy(state.ed);
}
function minuteRefresh(parent,stamp){
 if(local||!/^https?:$/.test(location.protocol))return;
 const row=document.createElement('div');row.className='minute-release';
 const label=document.createElement('span');label.textContent=stamp?'已发布至 '+stamp:'暂无已发布分钟汇总';
 const button=document.createElement('button');button.type='button';button.id='minute-refresh';button.textContent='↻ 立即刷新';button.title='读取官网最近发布的汇总，不调用行情接口';
 const status=document.createElement('small');status.setAttribute('role','status');
 row.append(label,button,status);parent.append(row);button.onclick=()=>refreshMinutes(button,status,stamp);
}
async function refreshMinutes(button,status,stamp){
 const url=new URL('index.html',location.href);url.searchParams.set('check',Date.now());button.disabled=true;status.textContent='正在检查官网版本…';
 try{
   const res=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!res.ok)throw Error();
   const doc=new DOMParser().parseFromString(await res.text(),'text/html');
   const versions=x=>Array.from(x.querySelectorAll('script[src],link[rel="stylesheet"]'),v=>v.getAttribute('src')||v.getAttribute('href'));
   const latest=versions(doc);if(!['data.js','app.js','etf-board-data.js'].every(n=>latest.some(s=>s.startsWith(n+'?v='))))throw Error();
   if(!button.isConnected)return;
   if(latest.join('|')!==versions(document).join('|')){if(new URLSearchParams(location.search).get('minuteView')==='close')url.searchParams.set('minuteView','close');url.hash=location.hash;location.replace(url);return}
   status.textContent=stamp?'已是最新发布：'+stamp+'。':'已核对，暂无已发布分钟汇总。';
 }catch{status.textContent='未能核对官网版本，仍显示原快照，可重试。'}finally{button.disabled=false}
}
let disposeMinuteRelay;
function minuteRanking(){
 const panel=section('单只 ETF 成交排名 · 盘中累计','等待同刻数据');panel.classList.add('minute-ranking');
 const pill=panel.querySelector('.pill'),note=document.createElement('p'),wrap=document.createElement('div');
 wrap.className='scroll';note.className='note';panel.append(wrap,note);
 function empty(message){pill.textContent='暂无同刻排名';wrap.replaceChildren();note.textContent=message}
 empty('正在读取与上方图表同一分钟的排名。');
 function show(data,s,selection=null){
   const n=s.times.length,total=sum(s.amount),rows=data?.rows;
   const good=v=>ok(v)&&v>=0;
   if(data?.v!==1||data.day!==s.day||data.time!==last(s.times)||!Array.isArray(rows)||rows.length!==20||
     rows.some(r=>!r||!/^\d{6}\.(SH|SZ)$/.test(r.code)||typeof r.name!=='string'||!r.name.length||r.name.length>80||!good(r.total)||!good(r.last)||(r.pct!==null&&!ok(r.pct))||
       !Array.isArray(r.history)||r.history.length!==3||!r.history.every(v=>v===null||good(v))||!Array.isArray(r.bins)||r.bins.length!==Math.ceil(n/5)||!r.bins.every(good)||Math.abs(sum(r.bins)-r.total)>.00004)||
     new Set(rows.map(r=>r.code)).size!==20||Math.abs(sum(rows.map(r=>r.total))-total)>.00015||Math.abs(sum(rows.map(r=>r.last))-last(s.amount))>.00002)throw Error('排名未对平');
   const tbl=document.createElement('table'),head=tbl.createTHead().insertRow(),tbody=tbl.createTBody();
   for(const col of ['基金 / 代码','累计成交（亿元）','样本占比','最近一分钟（亿元）','较昨收','日内成交分布','前一日（亿元）','前二日（亿元）','前20日均（亿元）']){
     const th=document.createElement('th');th.scope='col';th.textContent=col;head.append(th);
   }
   const picked=rows.filter(r=>!selection||selection.includes(r.code)),den=selection?sum(picked.map(r=>r.total)):total;
   for(const r of picked.sort((a,b)=>b.total-a.total||a.code.localeCompare(b.code))){
     const tr=tbody.insertRow(),id=tr.insertCell(),code=document.createElement('small');
     id.textContent=r.name;code.textContent=r.code;id.append(code);
     const cell=(label,cls)=>{const td=tr.insertCell();td.textContent=label;if(cls)td.className=cls};
     cell(fmt(r.total));cell(den>0?fmt(100*r.total/den)+'%':'—');cell(fmt(r.last));
     cell(ok(r.pct)?sg(r.pct)+'%':'—',r.pct>0?'up':r.pct<0?'down':'');
     const spark=tr.insertCell(),max=Math.max(...r.bins,0.000001);
     spark.innerHTML='<svg width="100" height="22" viewBox="0 0 100 22" role="img" aria-label="日内每五个交易分钟时点的成交额">'+r.bins.map((v,i)=>{
       const h=21*v/max;return '<rect x="'+(2*i)+'" y="'+(22-h)+'" width="1.6" height="'+h+'"><title>'+s.times[i*5]+' 至 '+s.times[Math.min(n-1,i*5+4)]+'：'+fmt(v)+' 亿元</title></rect>';
     }).join('')+'</svg>';
     for(const v of r.history)cell(ok(v)?fmt(v):'—');
   }
   wrap.replaceChildren(tbl);pill.textContent=s.day+' '+last(s.times)+' · '+picked.length+' 只';
   note.textContent='按累计成交额降序。占比以同刻所选 '+picked.length+' 只 ETF 的合计为分母；日内分布每五个交易分钟一柱，各行独立缩放。历史列为此前完整交易日的全天成交额，不是同刻成交额。';
 }
 return {empty,show};
}
function relayView(mode){
 const demo=mode==='demo',title=demo?'模拟测试 · 非行情':'盘中汇总',clock=ETFBoards.tradingMinutes;
 head('ETF盘中分时 · '+title,demo?'独立传输测试，数字全部为模拟值。':'20只 ETF 合计成交额与中证1000涨跌幅 · 北京时间',
   '<button type="button" id="relay-check">立即刷新</button><button type="button" id="relay-pause" aria-pressed="false">暂停自动刷新</button>');
 const links=document.createElement('div');links.className='tape-links';root.append(links);
 for(const [href,name] of [['index.html?minuteView=close#minute','查看已核验收盘回放'],['#boards/theme','13 组主题分时'],['#activeETF','18 只主动 ETF 分时']]){
   const a=document.createElement('a');a.className='evidence-more';a.href=href;a.textContent=name;links.append(a);
 }
 const stamp=document.createElement('p');stamp.className='reader-note';stamp.setAttribute('role','status');root.append(stamp);
 const first=plot('分钟成交与指数涨跌',title,{xAxis:dateAxis(clock),yAxis:[axis('亿元'),axis('%')],series:[]});
 const minuteNote=document.createElement('p');minuteNote.className='note';first.getDom().parentElement.append(minuteNote);
 const second=plot('20只 ETF 当日分钟累计成交额',title,{xAxis:dateAxis(clock),yAxis:axis('亿元'),series:[]});
 const ranks=demo?null:minuteRanking();let rankStamp=null;
 let lastSeen=null,paused=false,closed=false,controller=null,fallback=false;
 const check=$('#relay-check'),pause=$('#relay-pause');
 function draw(x,label){
   let sum=0;
   for(const c of [first,second])c.getDom().parentElement.querySelector('.pill').textContent=label;
   const ws=ETFBoards.minuteLens(clock.slice(0,x.amount.length),x.amount,x.pct);
   first.setOption({series:[{...bar('分钟成交额',x.amount,colors[1]),markArea:ETFBoards.windowMarks(ws)},line(demo&&!fallback?'模拟指数':'中证1000较昨收',x.pct,colors[2],{yAxisIndex:1})]},{replaceMerge:['series']});
   minuteNote.textContent=minuteEvidence(clock,x.amount,x.pct,ws);
   const curves=[line('累计成交额',x.amount.map(v=>sum+=v),'#dc7125')];if(x.mean)curves.push(line('近20日同刻均值',x.mean,'#273e5a'));
   second.setOption({series:curves},{replaceMerge:['series']});
 }
 function validate(x){
   const n=x?.times?.length;
   if(Object.keys(x??{}).sort().join()!=='amount,day,mean,mode,pct,times,v'||x.v!==1||x.mode!==mode||!/^\d{4}-\d{2}-\d{2}$/.test(x.day)||!Array.isArray(x.times)||!n||n>241||!x.times.every((t,i)=>t===clock[i]))return false;
   const nums=(a,pos)=>Array.isArray(a)&&a.length===n&&a.every(v=>ok(v)&&(!pos||v>=0));
   return nums(x.amount,true)&&nums(x.pct,false)&&(x.mean===null||nums(x.mean,true))&&(demo?x.day==='2000-01-03':Date.parse(x.day+'T'+x.times.at(-1)+':00+08:00')<=Date.now());
 }
 function showFallback(){
   const d=last(sorted(D.intraday));if(!d)return;
   const m=D.intraday[d],{ticks,align}=ETFBoards.minuteProjection(m.times),amount=align(m.amount),pct=align(m.returns['000852.SH']);
   if(ticks.length!==clock.length||!amount.every(ok))return;
   fallback=true;draw({amount,pct,mean:m.baseline20?.mean},'收盘回放 '+d);return d;
 }
 async function poll(){
   if(closed||controller||document.hidden)return;
   controller=new AbortController();const timeout=setTimeout(()=>controller?.abort(),10000);check.disabled=true;
   try{
     const base='https://raw.githubusercontent.com/telltellfish/telltellfish.github.io/refs/heads/codex/etf-minute/';
     const ready=new Date(Date.now()-85000).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'}),day=ready.slice(0,10);
     const urls=demo?['demo.json']:clock.filter(t=>t<=ready.slice(11,16)).slice(-3).reverse().map(t=>'slots/'+day.replaceAll('-','')+'/'+t.replace(':','')+'.json').concat('minute.json');
     let x;
     for(const path of urls){
       const r=await fetch(base+path+'?t='+Date.now(),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
       if(r.status===404)continue;if(!r.ok)throw Error();x=await r.json();if(!validate(x))throw Error();
       if(path.startsWith('slots/')&&path!=='slots/'+x.day.replaceAll('-','')+'/'+x.times.at(-1).replace(':','')+'.json')throw Error();break;
     }
     if(closed)return;if(!x)throw Error();
     const t=x.day+' '+x.times.at(-1);if(lastSeen&&t<lastSeen)throw Error();
     if(t!==lastSeen){fallback=false;draw(x,demo?'模拟测试':t);lastSeen=t;rankStamp=null;ranks?.empty(t+' · 正在核对同刻排名。')}
     const now=new Date().toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'}),hm=now.slice(11,16),end=x.times.at(-1);
     const state=demo?'模拟数据':x.day<now.slice(0,10)?'历史快照':end==='15:00'?'收盘':hm>='11:30'&&hm<'13:01'&&end==='11:30'?'午休':Date.now()-Date.parse(x.day+'T'+end+':00+08:00')>240000?'数据滞后':'盘中';
     stamp.textContent=state+' · '+(demo?end:t)+' · '+x.times.length+' 个时点 · 核对于 '+now.slice(11,19);
     if(ranks&&rankStamp!==t){
       try{
         const url='ranks/'+x.day.replaceAll('-','')+'/'+end.replace(':','')+'.json';
         const response=await fetch(base+url+'?t='+Date.now(),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
         if(!response.ok)throw Error();const rr=await response.json();if(closed)return;
         ranks.show(rr,x);rankStamp=t;
       }catch{if(!closed)ranks.empty(t+' · 同刻逐只排名尚不可用，未用旧数据替代。')}
     }
   }catch{
     if(closed)return;const d=!lastSeen&&showFallback();
     if(!lastSeen)ranks?.empty('未取得已核验的同刻排名。');
     stamp.textContent='未取得新汇总。'+(lastSeen?'保留上次'+(demo?'模拟数据':'数据')+'：'+lastSeen:d?'暂显 '+d+' 收盘回放。':'暂无可用数据。');
   }finally{clearTimeout(timeout);controller=null;check.disabled=false}
 }
 check.onclick=poll;pause.onclick=()=>{paused=!paused;pause.textContent=paused?'恢复自动刷新':'暂停自动刷新';pause.setAttribute('aria-pressed',String(paused));if(!paused)poll()};
 const refresh=()=>{if(!paused)poll()};const id=setInterval(refresh,60000);document.addEventListener('visibilitychange',refresh);
 disposeMinuteRelay=()=>{closed=true;clearInterval(id);controller?.abort();document.removeEventListener('visibilitychange',refresh)};
 stamp.textContent='正在读取'+title+'…';poll();
}
function minuteEvidence(clock,amount,prices,ws){const i=clock.indexOf('13:30');return [ok(amount[i])?'13:30 · 所选样本成交 '+fmt(amount[i])+' 亿元；指数较昨收 '+(ok(prices[i])?sg(prices[i])+'%':'暂无')+'。':'',ETFBoards.windowText(ws),'11:30 后接 13:01；成交不等于净流入。'].filter(Boolean).join(' ')}
function minute(){const q=new URLSearchParams(location.search),trial=q.get('minuteTrial');
 const requested=selectedDate();
 if(!requested&&!local&&trial==='demo')return relayView('demo');
 if(!requested&&!local&&q.get('minuteView')!=='close'){
   disposeMinuteRelay=window.mountMinuteDesk({root,head,plot,axis,dateAxis,bar,line,minuteEvidence,minuteRanking,fmt,sg});return
 }
 const days=sorted(D.intraday);
 if(!days.length||requested&&requested<days[0]){
   head('ETF 成交分时 · 收盘回放',days.length?'截至 '+requested+' 暂无已核验的收盘回放，最早记录为 '+days[0]+'。':'尚无通过核验的收盘分钟汇总。');
   if(!requested)minuteRefresh(root);return
 }
 const klist=keys(D.names).map(k=>[k,D.names[k]]);let ctrl=select('md','交易日',days.slice().reverse(),last(days))+select('mi','指数参照',klist,'000852.SH');const d=state.md,m=D.intraday[d];
 const book=window.ETF_BOARDS_DATA,cut=requested&&q.get('basis')!=='revised'?requested:null;
 const seen=ETFBoards.minuteReceipt(book,d),pending=cut&&(!seen||seen>cut);
 const timing=()=>{
   const basis=cut?'当时可知 · 截至 '+cut+' 日终':'事后复盘 · 含补录';
   signal(d+' 分时 · '+(seen?seen+' 可知':'回执日未核')+'。'+basis+'。'+(pending?'当时没有已核分时，不以其他交易日替代。':''));
   if(!requested){
     // The unpinned close is the revised view. Keep that basis on the first date selection.
     root.querySelector('[data-key="md"]').onchange=e=>{
       e.stopPropagation();pinDate(e.target.value,{revised:true});render();
     };
   }else{
     const u=new URL(location.href),link=document.createElement('a');
     if(cut)u.searchParams.set('basis','revised');else u.searchParams.delete('basis');
     link.href=u.href;link.className='evidence-more';link.textContent=cut?'看事后复盘':'看当时可知';root.append(link);
   }
 };
 if(pending){head('ETF 成交分时 · 收盘回放','观察日 '+d+'。',ctrl);timing();return}
 const ref=ETFBoards.fixedMinutes(book,D,d,cut);
 const groupOpts=Object.entries(m.groups).map(([g,[n]])=>['g:'+g,g+' · '+n+'只']);
 ctrl+=select('single','成交范围',[['all','20只合计'],...groupOpts,...(local?D.detail[d].map(r=>[r[0],r[1]]):[])],'all');
 ctrl+='<button type="button" id="minute-sequence" aria-pressed="'+!!state.minuteSequence+'">三日连看</button>';
 head('ETF 成交分时 · 收盘回放',local?'已核验收盘数据，当前回看 '+d+'。':'官网显示最近发布的收盘快照。当前回看 '+d+'。',ctrl);
 timing();
 if(!local&&/^https?:$/.test(location.protocol))root.insertAdjacentHTML('beforeend','<a class="evidence-more" href="index.html?minuteTrial=live#minute">查看盘中一分钟汇总 →</a>');
 if(local){const a=document.createElement('a');a.className='evidence-more';a.href='../盘中试用/ETF成交分时.html';a.textContent='查看ETF盘中分时 →';root.append(a)}
 if(!requested)minuteRefresh(root,last(days)+' '+last(D.intraday[last(days)].times));
 const extract=(t)=>{const s=D.intraday[t];if(state.single==='all')return s.amount;if(state.single.startsWith('g:'))return s.groups[state.single.slice(2)]?.[1];return D.traces?.[t]?.[state.single]};
 const vs=extract(d);
 const {ticks,align}=ETFBoards.minuteProjection(m.times),amount=align(vs),prices=align(m.returns[state.mi]),ws=ETFBoards.minuteLens(ticks,amount,prices);
 const replay=plot('分钟成交与指数涨跌',d,{xAxis:dateAxis(ticks),yAxis:[axis('亿元'),{...axis('%'),splitLine:{show:false}}],series:[{...bar('分钟成交额',amount,colors[1]),markArea:ETFBoards.windowMarks(ws)},line(D.names[state.mi]+'较昨收',prices,colors[2],{yAxisIndex:1})]},minuteEvidence(ticks,amount,prices,ws));
 const seq=root.querySelector('#minute-sequence');
 seq.onclick=()=>{state.minuteSequence=!state.minuteSequence;render()};
 if(state.minuteSequence){
   const past={},h=book.turnoverHistory;
   const roster=t=>(h?.days?.[t]?.[3]||[]).map(r=>h.funds[r[0]]).filter(f=>f&&(state.single==='all'||state.single===f[0]||state.single==='g:'+f[2])).map(f=>f[0]).sort().join(',');
   const codes=roster(d),previous=(D.etfHistory?.calendar||days).filter(t=>t<d).slice(-2);
   for(const t of previous){
     const receipt=ETFBoards.minuteReceipt(book,t),s=D.intraday[t];
     if(!s||cut&&(!receipt||receipt>cut)||!codes)continue;
     const cumulative=state.single==='all'&&ref?.previous[t];
     // Reuse the frozen basket, not the rolling Top 20 on each prior date.
     const fixed=!cut&&D.marketCompass?.priorGroups?.[d]?.[t]?.[state.single];
     const values=cumulative?cumulative.map((v,i)=>Math.max(0,v-(i?cumulative[i-1]:0))):
       fixed||(roster(t)===codes?extract(t):null);
     if(values)past[t]={values,prices:ETFSessionTrack.indexPath(t,state.mi)};
   }
   replay.getDom().parentElement.querySelector('.note').textContent=ETFSessionTrack.show(replay,{past,selection:state.single,codes:!cut&&codes?codes.split(','):null,now:{day:d,values:amount,prices},cumulative:false,indexName:D.names[state.mi]});
 }
 let checkpoints;
 if(state.single==='all'){
   let acc=0;
   const current=amount.map(v=>{if(!ok(v))acc=null;else if(acc!=null)acc+=v;return acc});
   const mean=cut?null:ref?.mean;
   const end=last(current),base=mean&&last(mean),series=[line(d===last(days)?'当日累计':'所选日累计',current,'#e07326')];if(mean)series.push(line('近20日同刻均值',mean,'#263f60',{lineStyle:{width:2,type:'dashed',color:'#263f60'}}));
   const cmp=!ok(end)?'所选日分钟不完整，完整累计留空。':'截至 '+last(m.times)+'，累计 '+fmt(end)+' 亿元。'+(mean?'较同刻均值 '+sg(end-base)+' 亿元'+(base>0?'（'+sg((end/base-1)*100)+'%）':'')+'。':cut?'前20日分钟均值无独立回执，仅用于事后复盘。':'同版20日基准未核齐。');
   const clock=ticks;
   checkpoints=['10:00','11:30','13:30','14:00','14:30','15:00'].filter(t=>clock.includes(t)).map(t=>{const j=clock.indexOf(t),v=current[j],b=mean?.[j],delta=ok(v)&&ok(b)?v-b:null;return [t,v,b??null,delta,ok(delta)&&b>0?delta/b*100:null]});
   const prior=Object.entries(ref?.previous||{});for(const [i,[day,values]] of prior.entries())series.push(line(day.slice(5)+' 同期',values,i?'#3d908c':'#987fb1'));
   plot('20只 ETF 当日分钟累计成交额',d,{legend:{type:'scroll',top:0,left:0,selected:Object.fromEntries(prior.map(([day])=>[day.slice(5)+' 同期',false]))},xAxis:dateAxis(clock),yAxis:axis('亿元'),series},cmp+' 同一组20只基金'+(mean?'，基准期 '+ref.start+' 至 '+ref.prev:'')+'；成交额不代表净流入。');
   const pulse=document.createElement('section');root.append(pulse);
   window.etfPulse?.render(pulse,ticks,amount,mean);
 }
 const fixed=m.fixedSlices?.[state.single]||D.fundSlices?.[d]?.[state.single];
 const spans=[['09:30','09:59'],['10:00','10:59'],['11:00','11:30'],['13:01','13:59'],['14:00','14:29'],['14:30','15:00']];
 const complete=a=>Array.isArray(a)&&a.length===6&&a.every(v=>ok(v)&&v>=0);
 const comparable=t=>{
   if(!cut||ref.previous[t])return true;
   const seen=ETFBoards.minuteReceipt(book,t);
   if(!seen||seen>cut||state.single==='all')return false;
   const h=book.turnoverHistory,ids=k=>h.days[k]?.[3]?.map(r=>h.funds[r[0]])||[];
   const held=new Set(ids(t).map(r=>r[0]));
   const picked=ids(d).filter(([code,,group])=>state.single===code||state.single==='g:'+group);
   return picked.length===fixed.n&&picked.every(([code])=>held.has(code));
 };
 const prior=ref?[ref.second,ref.prev].map(t=>[t,fixed?.previous?.[t]]).filter(([t,a])=>complete(a)&&comparable(t)):[];
 const p=ref?.prev,prev=prior.find(([t])=>t===p)?.[1];
 const means=!cut&&ref&&fixed?.days===20&&complete(fixed.mean)?fixed.mean:null;
 const total=buf=>buf?.length&&buf.every(ok)?sum(buf):null;
 const full=total(amount),change=(v,base)=>ok(v)&&base>0?(v/base-1)*100:null;
 const slices=spans.map(([a,b],idx)=>{
   const points=amount.filter((v,j)=>ticks[j]>=a&&ticks[j]<=b);
   const v=total(points),base=means?.[idx]??null;
   return [a+' 至 '+b,v,change(v,prev?.[idx]),base,change(v,base),...prior.map(([,vals])=>vals[idx]),ok(v)&&full>0?100*v/full:null];
 });
 const previous=total(prev),mean=total(means);
 slices.push(['全日',full,change(full,previous),mean,change(full,mean),...prior.map(([,seq])=>total(seq)),full>0?100:null]);
 table('分时成交分布 · 固定所选日 '+(fixed?.n||1)+' 只 · 亿元',['时段',d,'较前日（%）','前20日均','较均值（%）',...prior.map(([t])=>t),d+' 占比（%）'],slices,['','','sign','','sign']);
 const old=prev&&D.intraday[p],roll=old&&extract(p),rolling=roll&&total(ETFBoards.minuteProjection(old.times).align(roll));
 const note=ok(rolling)&&ok(previous)&&Math.abs(rolling-previous)>.005?'按 '+p+' 当天入选范围为 '+fmt(rolling)+' 亿元，按 '+d+' 固定样本回算为 '+fmt(previous)+' 亿元，相差 '+sg(previous-rolling)+' 亿元。':'';
 signal([note,'固定所选日成分。'+(prev?'前日为 '+p+'。':'前日同名单未核齐，差幅留空。')+
   (means?'均值不含当日。':cut?'分段均值仅用于事后复盘。':'同版20日基准未核齐，均值留空。')].join(' '));
 if(checkpoints)table('关键时点 · 20只 ETF 累计成交对照',['时点',d+'（亿）','近20日同刻均值（亿）','多／少成交（亿）','偏离均值（%）'],checkpoints,['','','','sign','sign']);
 if(local)table('活跃 ETF 明细',['代码','基金','跟踪指数','日成交（亿）','涨跌（%）','前1日（亿）','前2日（亿）','前20日均（亿）'],D.detail[d],['','','','','sign']);

}
function crossFor(day){
 const x=window.ETF_BOARDS_DATA?.marginCross?.[day],cut=knownBy();
 return x&&x.available>=day&&(!cut||x.available<=cut)&&(!selectedDate()||day<=selectedDate())?x:null;
}
function marginLink(day,sector){
 const params=new URLSearchParams(location.search);
 params.set('sectorDay',day);params.set('stockDay',day);
 if(sector)params.set('stockSector',sector);else params.delete('stockSector');
 return '?'+params+'#stockMargin';
}
function marginBridge(day,c){
 if(!c?.groups){
   signal(c?.gap?'个股和行业原始记录范围或金额有差异，当日不做跨表归因。':'三份同日回执尚未全部核对，行业和个股分别展示。');
   return;
 }
 const stats=[
  ['沪深京全市场',c.market,'全品种 · 净买入'],
  ['申万 31 行业',c.sector,'沪深普通股'+(c.cdrSector?' + 存托凭证':'')],
  ['个股榜',c.ordinary,fmt(c.hsN+c.bjN,0)+' 只普通股',marginLink(day)],
  ['其他未拆分',c.residual,'扣除普通股'+(c.cdrSector?'及存托凭证':'')+'后']
 ];
 const el=document.createElement('section');el.className='margin-cross';
 el.innerHTML='<header><h3>同日融资净买入</h3><span>'+esc(day)+' · 亿元 · 核齐于 '+esc(c.available)+'</span></header>'+
   '<dl>'+stats.map(([name,val,tag,href])=>'<div><dt>'+(href?'<a href="'+esc(href)+'">'+esc(name)+' →</a>':esc(name))+'</dt><dd class="'+(val>0?'up':val<0?'down':'')+'">'+sg(val)+'</dd><small>'+esc(tag)+'</small></div>').join('')+'</dl>'+
   '<p>沪深普通股 '+sg(c.hs)+' 亿。行业表'+(c.cdrSector?'另含<a href="https://star.sse.com.cn/disclosure/listedinfo/announcement/c/new/2026-08-11/689009_20260811_TUTR.pdf#page=4" target="_blank" rel="noreferrer">九号公司存托凭证</a> '+sg(c.cdr)+' 亿（'+esc(c.cdrSector)+'）':'不含北交所')+
   '；个股榜另计<a href="'+esc(marginLink(day,'BJ'))+'">北交所 '+c.bjN+' 只</a> '+sg(c.bj)+' 亿。三张表有重叠，不能相加；剩余差额不等同于 ETF 融资。</p>';
 root.append(el);
}
function sectorDiffusion(dates,s,ix){
 const calendar=R.calendar.filter(d=>d>=dates[0]&&d<=s);
 const days=trail(calendar.includes(s)?calendar:dates.filter(d=>d<=s),'mr');
 const stats=days.map(d=>{
   const v=Object.values(D.industry[d]||{}).map(r=>r[0]);
   if(v.length!==31||!v.every(ok))return null;
   return [v.filter(x=>x>0).length,v.filter(x=>x<0).length,v.filter(x=>x===0).length];
 });
 const latest=stats.at(-1),prev=stats.at(-2);
 if(!latest)return;
 const side=latest[1]>latest[0]?-1:1,rank=ix.filter(r=>r[1]*side>0);
 if(side<0)rank.reverse();
 const leaders=rank.slice(0,3),total=sum(rank.map(r=>r[1]));
 const share=total&&leaders.length===3?fmt(sum(leaders.map(r=>r[1]))/total*100)+'%':null;
 const desc=(side<0?'净偿还':'净买入')+'最多的是 '+leaders.map(r=>r[0]+' '+sg(r[1])+' 亿').join('、');
 const series=['净买入','净偿还','持平'].map((name,i)=>({
   ...bar(name,stats.map(r=>r?.[i]??null),[red,green,'#b6c2d4'][i]),stack:'sector',
   tooltip:{valueFormatter:v=>ok(v)?v+' 个行业':'暂无'}
 }));
 const headline=latest[0]+' / 31 行业净买入'+(prev?' · 上日 '+prev[0]+' 个':'');
 plot('行业融资扩散',headline,{xAxis:dateAxis(days),yAxis:{...axis('行业数'),max:31,minInterval:1},series,
  aria:{enabled:true,label:{description:'行业融资扩散。'+s+'，'+headline+'，净偿还 '+latest[1]+' 个，持平 '+latest[2]+' 个。'}}},
  s+' · '+latest[1]+' 个行业净偿还，'+latest[2]+' 个持平。'+(rank.length?desc+(share?'，占所有'+(side<0?'净偿还':'净买入')+'行业合计的 '+share:'')+'。':'')+
  (stats.includes(null)?'缺报日留空。':''),250);
}
function margin(){
 delete state.marginPlotEnd;
 const scopes=keys(D.margin).filter(label=>D.margin[label].length);
 if(!scopes.length){head('融资余额与净买入','所选日期前没有同版回执。');return}
 let ctrl=select('ms','融资范围',scopes,scopes.includes('沪深京')?'沪深京':scopes[0])+select('mr','区间',rangeOptions,'20');
 const dd=sorted(D.industry),choices=dd.slice(1),sector=observationDay('sd',choices);
 const pinned=new URLSearchParams(location.search).has('sectorDay');
 if(pinned&&!sector){head('融资余额与净买入','截至所选行业日尚无两期可比较的行业融资回执。');return}
 if(sector)ctrl+=select('sd','行业对照日',choices.slice().reverse(),sector);
 head('融资余额与净买入','存量与流量分轴显示；各指数使用供应商对应指数的日度汇总。',ctrl);
 const scope=D.margin[state.ms],rows=trail(pinned?scope.filter(([d])=>d<=sector):scope,'mr');
 state.marginPlotEnd=rows.at(-1)?.[0];
 if(rows.length)plot(state.ms+' · 杠杆资金',state.marginPlotEnd,{xAxis:dateAxis(rows.map(r=>r[0])),yAxis:[axis('净买入 / 亿'),{...axis('余额 / 亿',true),splitLine:{show:false}}],series:[bar('融资净买入',rows.map(r=>r[2])),line('融资余额',rows.map(r=>r[1]),colors[1],{yAxisIndex:1})]},'净买入＝融资买入－融资偿还；余额为期末存量。沪深京汇总与下方沪深行业表范围不同。');
 else signal('所选行业日及之前没有该范围的融资回执。');
 if(dd.length<2){signal('尚无两期可比较的行业融资回执。');return}
 const s=state.sd,p=dd[dd.indexOf(s)-1],ix=Object.entries(D.industry[s]).map(([k,r])=>[k,r[0],D.industry[p]?.[k]?.[0]??null,r[1],r[2]]).sort((a,b)=>b[1]-a[1]);
 const c=crossFor(s),groups=c?.groups;
 marginBridge(s,c);
 sectorDiffusion(dd,s,ix);
 const extra=groups?['净买入股','净偿还股','持平股']:[];
 const linked=groups?(r,j)=>j===0&&groups[r[0]]?marginLink(s,r[0]):null:null;
 table('沪深行业融资 · 亿元',['申万一级',s+' 净额',p+' 净额','融资余额','样本数',...extra],
   groups?ix.map(r=>[...r,...groups[r[0]].slice(0,3)]):ix,['','sign','sign','','int','int','int','int'],linked);
 if(groups)signal('行业归属按当日申万一级快照；正、负、持平家数仅含沪深普通股。'+(c.cdrSector?c.cdrSector+'样本另含一只存托凭证。':''));
}
function contractTerm(sym,d,pct){
 const y=2000+Number(sym.slice(2,4)),m=Number(sym.slice(4,6)),dt=new Date(Date.UTC(y,m-1,1));dt.setUTCDate(15+(5-dt.getUTCDay()+7)%7);
 const nominal=dt.toISOString().slice(0,10),past=nominal<=R.asof,expiry=past?R.calendar.find(x=>x>=nominal):nominal;
 const days=expiry?Math.round((Date.parse(expiry)-Date.parse(d))/86400000):null,carry=-pct/(1+pct/100);
 return [expiry?(expiry+(past?'':'（预计）')):null,days,carry,days>0?carry*365/days:null]
}
function basis(){
 const opts=keys(D.basis).map(k=>[k,D.names[k]]);
 let ctrl=select('bk','品种',opts,'000852.SH');
 // The page cutoff bounds the menu. Only the plot ends at the chosen observation.
 const curve=D.curve[state.bk],cut=selectedDate(),ds=sorted(curve).filter(d=>!cut||d<=cut);
 const d=observationDay('bd',ds);
 if(!d){head('股指期货 · 基差与贴水收益','所选日及之前没有该品种的可核验报价。',ctrl);return}
 ctrl+=select('bd','观察日',ds.slice().reverse(),d);const cs=curve[d],contracts=cs.map(r=>r[0]);
 ctrl+=select('bc','跟踪合约',contracts,contracts[0])+select('br','窗口',rangeOptions,'20');
 head('股指期货 · 基差与贴水收益','中金所挂牌合约 · 同日收盘 · 基差＝期货价−现货价',ctrl);
 const out=cs.map(([n,v,p])=>[n,v,p,...contractTerm(n,d,p)]);const row=out.find(r=>r[0]===state.bc);
 statline([['所选合约',row[0],d],['基差',sg(row[1])+' 点',row[1]<0?'贴水：期货低于现货':row[1]>0?'升水：期货高于现货':'期现平价'],['持有至交割 · 理论价差',sg(row[5])+'%',row[4]+' 个自然日'],['折算简单年化',ok(row[6])?sg(row[6])+'%':'不适用','未扣成本，不按保证金放大']]);
 const heads=['合约','基差（点）','相对现货（%）','交割日','剩余天数','价差收益率（%）','简单年化（%）'];
 const spot=local?D.candles[state.bk].find(x=>x[0]===d)?.[4]:null;
 if(ok(spot)){heads.push('现货收盘','期货收盘');for(const x of out)x.push(spot,spot+x[1])}
 table('同日各挂牌合约',heads,out,['','sign','sign','','int','sign','sign']);
 const days=trail(ds.filter(t=>t<=d),'br');
 const near=new Map(D.basis[state.bk].map(r=>[r[0],r]));
 const fixed=days.map(t=>curve[t].find(r=>r[0]===row[0])?.[1]??null);
 const same=days.every((t,i)=>near.get(t)?.[1]===row[0]&&near.get(t)[2]===fixed[i]);
 const series=[bar(row[0]+' 基差',fixed)];
 if(!same)series.push(line('当日近月基差',days.map(t=>near.get(t)?.[2]??null),colors[1],{
   showSymbol:days.length<=20,
   tooltip:{valueFormatter:(v,i)=>ok(v)?(near.get(days[i])?.[1]||'近月')+' · '+sg(v)+' 点':'暂无'}
 }));
 chart1(row[0]+(same?' · 区间内即为近月':' 与近月基差'),fixed.filter(ok).length+' / '+days.length+' 日有报价',days,series,'点',
   same?'全段近月都是所选合约，基差仅显示一次。':'柱为所选真实合约，上市前留空；线为逐日近月，交割后更换合约。2024 年 1 月和近期分段收录。');
 signal('价差收益率＝（现货−期货）÷期货；简单年化＝价差收益率×365÷剩余自然日。假设买入期货并持有至交割、现货指数不动、基差归零。实际交割按交割结算价，现货下跌仍可能亏损；对冲组合还涉及分红、融券、资金、手续费与滑点。交割当日不报年化。日期按合约月第三个周五、休市顺延；超出已核对日历的仅为预估。');
}
function band(){const idxMenu=select('ik','指数',keys(D.names).map(k=>[k,D.names[k]]),'000852.SH');head('重点指数波动带','自有口径 · 同周期20根收盘与两倍总体标准差',idxMenu+select('period','周期',['日',...keys(D.periodBands[state.ik])],'日')+select('ir','区间',[['20','近20根'],['60','近60根'],['120','近120根'],['all','全部K线']],'60'));
 const k=state.ik,a=trail(state.period==='日'?D.bands[k]:D.periodBands[k][state.period],'ir'),r=last(a);
 signal(r[0]+' · '+D.names[k]+' · '+state.period+'线较20根均线 '+sg(r[1])+'%，上、下轨距中线各 '+fmt(r[2])+'%。'+(Math.abs(r[1])>r[2]?'收盘已越过统计带。':'收盘仍在统计带内。'));
 chart1('收盘相对同周期20根均线','%',a.map(r=>r[0]),[line('收盘偏离',a.map(r=>r[1]),colors[1]),line('上轨',a.map(r=>r[2]),colors[2],{lineStyle:{type:'dashed',width:1}}),line('下轨',a.map(r=>-r[2]),colors[0],{lineStyle:{type:'dashed',width:1}})],'%','各周期分别计算；分钟按早、午交易时段右端收盘分桶，不跨午休。周、月只使用已过去的完整周期，不含当前周期。');
 if(local&&state.period==='日'){const full=D.candles[k].filter(r=>r[0]>=a[0][0]);plot('指数日K','点',{xAxis:dateAxis(full.map(r=>r[0])),yAxis:axis('点',true),series:[{name:'日K',type:'candlestick',data:full.map(r=>[r[1],r[4],r[3],r[2]]),itemStyle:{color:red,color0:green,borderColor:red,borderColor0:green}}]})}
 table('波动带观测',['日期','收盘偏离（%）','单侧带宽（%）','本周期涨跌（%）'],a.slice().reverse(),['','sign','','sign'])
}
function snow(){
 const historyView=location.hash==='#risk/history';
 const nav=document.createElement('nav');nav.className='snow-nav';nav.setAttribute('aria-label','雪球专题');
 for(const [href,label,on] of [['#risk','敲入与敲出测算',!historyView],['#risk/history','历史触线回放',historyView]]){
   const link=document.createElement('a');link.href=href;link.textContent=label;if(on)link.setAttribute('aria-current','page');nav.append(link);
 }
 root.append(nav);
 if(historyView)risk();else{const panel=document.createElement('div');root.append(panel);window.renderDCN(panel,local?D.dcnPrivate:D.dcn)}
}
function risk(){
 const opt=[['000852.SH','中证1000'],['000905.SH','中证500']],shocks=Array.from({length:31},(_,i)=>[String(i),i?'再跌 '+i+'%':'不再下跌']);
 head('历史触线回放','假设每个月末各建一批，观察指数收盘是否碰过各自的敲入线。',select('sk','挂钩指数',opt,'000852.SH')+select('sv','观察时点',[['latest','本期'],['jan24','2024年1月底']],'latest')+select('st','敲入线占期初点位',['85','80','75','70','65','60'].map(x=>[x,x+'%']),'80')+select('shock','假设收盘情景',shocks,'10'));
 const model=D.risk[state.sk][state.sv],b=+state.st,drop=+state.shock,ticks=v=>Math.round(v*10000),base=ticks(model.close),target=base*(100-drop)/1e6;
 const rows=model.cohorts.map(({start,initial,first})=>{
   const threshold=ticks(initial)*b,hit=first[b],status=hit?'past':base*(100-drop)<=threshold?'new':'clear';
   return {start,initial,hit,level:threshold/1e6,status,fall:100-threshold/base};
 });
 const statuses={past:'历史已触线',new:'情景新增',clear:'仍未触线'},n=k=>rows.filter(r=>r.status===k).length;
 const pending=rows.filter(r=>!r.hit).sort((a,b)=>b.level-a.level),next=pending[0],box=document.createElement('section');box.className='snow-replay';
 const h=document.createElement('h3');h.textContent=D.names[state.sk]+(drop?'再跌 '+fmt(drop)+'%':'维持观察日收盘')+'，新增 '+n('new')+' 批触线';box.append(h);
 const context=document.createElement('p');context.textContent=model.day+' 收盘 '+fmt(model.close)+' 点 → 假设收盘 '+fmt(target)+' 点。'+rows.length+' 批中，历史已触线 '+n('past')+' 批，本次新增 '+n('new')+' 批，仍未触线 '+n('clear')+' 批。';box.append(context);
 const strip=document.createElement('ol');strip.className='snow-cohorts';strip.setAttribute('aria-label','按假设建仓月份查看触线状态');box.append(strip);
 for(const r of rows){const cell=document.createElement('li');cell.className=r.status;const label=document.createElement('span'),value=document.createElement('b');label.textContent=r.start.slice(0,7);value.textContent=statuses[r.status];cell.append(label,value);strip.append(cell)}
 const note=document.createElement('p');note.className='snow-threshold';
 note.textContent=next?'从观察日往下，最先会新增的是 '+pending.filter(r=>r.level===next.level).map(r=>r.start).join('、')+' 建仓批次：收盘到约 '+fmt(next.level)+' 点或更低才触线，相当于再跌约 '+fmt(next.fall)+'%。':'截至观察日，所有假设批次都已经触过线，再跌也不会增加批次。';box.append(note);root.append(box);
 table('逐批核对敲入线',['假设建仓日','期初收盘（点）','敲入线（点）','历史首次触线日','所选情景结果'],rows.map(r=>[r.start,r.initial,r.level,r.hit??'截至观察日未触线',statuses[r.status]]));
 signal('一批代表一个月末的假设建仓，不是一只真实产品。敲入线按各批自己的期初点位计算，按未取整的点位判断，碰线当天只记一次。回放只看收盘，不模拟敲出或到期，不知道发行金额，不能折算为敲入资金或市场卖盘。');
 if(local){
   const samples=Object.entries(D.verifiedSample).filter(([d,scopes])=>scopes[state.sk]).map(([d,scopes])=>[d,scopes[state.sk]]);
   if(!samples.length){signal('本机暂无该指数已核验的存续条款台账。上方是假设批次数，不代表真实敲入规模。');return}
   table('本机已核验样本 · 非全市场',['台账观察日','存续样本数','存续本金（亿）','已敲入本金（亿）','现价再跌'+state.shock+'%新增越线（亿）'],samples.reverse().map(([day,x])=>[day,x.count,x.total,x.hit,x.added[+state.shock]]),['','int']);
 }
}
function weekDetail(title,headers,rows,formats){
 const box=document.createElement('details');box.className='week-detail';const label=document.createElement('summary');
 label.textContent=title+'明细（'+rows.length+'项）';box.append(label);root.append(box);box.append(table(title,headers,rows,formats));
}
function weekRanks(title,tag,rows,note,color,unit='亿元',paired=false,amountLabel=fmt){
 if(!rows.length)return;
 const compact=innerWidth<600||paired;
 const cat={type:'category',inverse:true,data:rows.map(r=>r[0]),axisLine:{show:false},axisTick:{show:false}};
 plot(title,tag+' · '+unit,{grid:{left:4,right:6,top:16,bottom:16,containLabel:true},legend:{show:false},
 xAxis:{...axis(''),splitNumber:compact?3:6},yAxis:[{...cat,axisLabel:{interval:0,width:compact?72:205,overflow:'truncate'}},
 {...cat,position:'right',axisLabel:{interval:0,color:'#334750',formatter:(_,i)=>amountLabel(rows[i][1])}}],
 series:[{...bar(unit==='亿元'?'金额（亿元）':'成交占比（%）',rows.map(r=>r[1]),color),
   ...(amountLabel===fmt?{}:{tooltip:{valueFormatter:v=>amountLabel(v)}})}]},note,Math.max(172,rows.length*30+65));
}
function weekCrowding(summaryOnly=false){
 const source=D.weeklyCrowding,book=window.ETF_BOARDS_DATA?.crowdingStatus,cut=knownBy(),day=selectedDate();
 if(!source?.days.length)return;
 const visible=d=>(!day||d<=day)&&(!cut||book?.coverage.daily[d]<=cut);
 const size=source.days.findLastIndex(visible)+1;
 if(!size){head('行业拥挤度','截至 '+day+' 尚无可核验的行业分位。');return}
 const c={days:source.days.slice(0,size),series:Object.fromEntries(Object.entries(source.series).map(([n,a])=>
    [n,a.slice(0,size).map((v,i)=>visible(source.days[i])?v:[null,null,null])]))};
 const {days,series}=c,end=last(days),rows=Object.entries(series).map(([name,path])=>{
 const [share,turn,vol]=last(path),prev=path.at(-6)?.[0];return [name,share,turn,vol,ok(prev)&&ok(share)?share-prev:null];
 }).sort((a,b)=>(b[1]??-1)-(a[1]??-1));
 const names=rows.map(r=>r[0]),hot=rows.filter(r=>ok(r[1])&&r[1]>=90),cool=rows.filter(r=>{
 const prev=series[r[0]].at(-6)?.[0];return ok(prev)&&prev>=90&&ok(r[1])&&r[1]<90});

 const changeBase=days.at(-6),covered=rows.filter(r=>ok(r[4])).length;
 if(summaryOnly){
   const rising=rows.filter(r=>ok(r[4])&&r[4]>0).sort((a,b)=>b[4]-a[4]).slice(0,3);
   const warm=hot.filter(r=>ok(series[r[0]].at(-6)?.[0])&&series[r[0]].at(-6)[0]<90);
   const el=section('行业拥挤度变化',end+' · 近5个交易日');
   const p=document.createElement('p');p.textContent=changeBase&&covered?
     '与 '+changeBase+' 相比，成交占比新进入自身历史前 10% 的行业：'+(warm.map(r=>r[0]).join('、')||'无')+'；退出：'+(cool.map(r=>r[0]).join('、')||'无')+'。'+
     (rising.length?'分位上升靠前：'+rising.map(r=>r[0]+' '+sg(r[4])).join('、')+'（分位点）。':''):'缺少5个交易日前的可比数据。';
   const link=document.createElement('a');link.href='#concentration/crowding';link.className='evidence-more';link.textContent='交易集中度 · 行业分位走势与全表 →';el.append(p,link);
   return;
 }
 head('行业拥挤度','申万一级 · '+end+' · 相对行业自身历史，不是行业之间的排名',select('wc','走势行业',names,names[0]));
 root.lastElementChild.id='industry-crowding';
 if(!day&&book?.targetDay>end&&book.state!=='complete'){
  const enough=book.valid,stamp=book.retrievedAt?.slice(11,16);
  const note=enough&&enough.turn===0&&['amt','close','pct_chg'].every(f=>enough[f]===book.expected)?
   book.targetDay+' '+stamp+'，'+book.expected+' 个行业收盘价、成交额和涨跌幅已齐，换手率尚未返回。':book.explanation+'。';
  signal(note+' 这里仍按 '+end+' 的完整样本统计，缺项不按零计算。');
 }else if(cut&&end<day)signal('截至 '+cut+'，可核齐的行业分位到 '+end+'。');
 signal('成交占比达到自身历史90分位：'+(hot.map(r=>r[0]).join('、')||'无')+'。'+(changeBase?'与 '+changeBase+' 相比，从 ≥90 降至 <90：'+(cool.map(r=>r[0]).join('、')||'无')+'（可比 '+covered+' 个行业）。':'尚无足够交易日比较变化。'));
 const path=series[state.wc],labels=['成交占比','换手率','已实现波动'];
 const chosen=rows.find(r=>r[0]===state.wc);
 statline([['成交占比分位',fmt(chosen[1]),state.wc+' · '+end],['换手分位',fmt(chosen[2]),'行业指数日换手率'],['波动分位',fmt(chosen[3]),'近20日已实现波动'],['占比分位变化',sg(chosen[4]),changeBase?'对比 '+changeBase:'不足5个交易日']]);
 const lines=labels.map((n,i)=>line(n,path.map(v=>v[i]),colors[[0,1,2][i]],{showSymbol:days.length===1}));
 lines[0].markLine={silent:true,symbol:'none',label:{show:false},lineStyle:{color:'#99724d',type:'dashed'},data:[{yAxis:90}]};
 plot(state.wc+' · 三项历史分位',days[0]+' 至 '+end,{xAxis:dateAxis(days),yAxis:{...axis('分位'),min:0,max:100},series:lines},
 '成交占比＝行业近5日成交额／31行业同期总额；换手取当日；波动取近20日收益的年化标准差。各自对照此前126个交易日，至少60个有效值，同值取中秩。虚线为90分位观察线，不是卖点。');
 const matrix=table('行业拥挤度对照',['行业','成交占比分位','换手分位','波动分位','占比分位较5日前变化'],rows,['','percentile','percentile','percentile','sign']);
 matrix.classList.add('week-matrix');
 matrix.insertAdjacentHTML('beforeend','<p class="note">橙色 ≥90，浅黄 75 至不足90，浅蓝低于25。最后一列为分位点变化。分位高表示相对自身历史偏高，不代表净流入，也不等于即将下跌。</p>');
}
function concentration(){
 const full=D.tradeConcentration,day=selectedDate(),cut=knownBy();
 const available=(start,end)=>(!day||end<=day)&&(!cut||window.ETF_BOARDS_DATA?.crowdingStatus?.coverage.weekly[start+'/'+end]<=cut);
 const c=full&&available(full.start,full.end)?full:null;
 const days=sorted(D.mainFlow);
 head(tabs.concentration,'单日逐股成交与周报行业集中度分开计算。',days.length?select('td','个股观察日',days.slice().reverse(),last(days)):'');
 if(days.length){const day=state.td,b=D.mainFlow[day],t=b.trade,top=sum(t.top.map(r=>r[3])),g=Object.entries(t.share).sort((a,b)=>b[1]-a[1])[0];
   statline([['个股前十成交占比',fmt(top)+'%',day],['行业成交占比最高',g[0],fmt(g[1])+'%'],['成交覆盖',b.active+' 只','含有成交但未披露主力净额的股票']]);
   const h=['证券代码','公司','申万一级','占样本成交（%）'];
   if(local){const tape=D.mainFlowStocks[day],den=sum(tape.map(r=>r[4]));browse('逐股成交占比',h,tape.map(([k,n,g,,amt])=>[k,n,g,100*amt/den]),['','','',''])}
   else table('个股成交占比前十',h,t.top);
 }
 if(c){const r=c.rows,chief=r.slice(0,3),top=sum(chief.map(v=>v[1])),p=c.prior;
 statline([['成交占比前三',fmt(top)+'%',chief.map(x=>x[0]).join('、')],['第一大行业',r[0][0],fmt(r[0][1])+'%'],['统计区间',c.end,c.start+' 起']]);
 weekRanks('成交占比最高的行业',c.start+' 至 '+c.end,r.slice(0,10),
 '每100元行业样本成交额中，有多少落在这些行业。成交有买有卖，这里不是净买入排行。',colors[1],'%');
 weekDetail('全行业成交占比',['行业','本期占比（%）','前周可比窗（%）','变化（百分点）'],
 r.map(([n,v,b])=>[n,v,b,ok(b)?v-b:null]),['','','','sign']);
 if(p)signal('比较区间：'+p[0]+' 至 '+p[1]+'。');
 }else signal(day?'该观察日未保留同版周报行业占比，不使用之后的周报代替。':'尚无加总通过核验的行业成交占比。');
 weekCrowding();
}
function week(){
 const end=selectedDate()||D.asof,monday=new Date(end+'T00:00:00Z');monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
 const start=monday.toISOString().slice(0,10),days=selectedDate()?R.calendar.filter(d=>d>=start&&d<=end):D.weekDays;
 head('周报资金观察',start+' 至 '+end+(selectedDate()?' · 按复盘日':' · 本周截至最近收盘'));
 const net=new Map(D.net.map(([d,...v])=>[d,v.length===D.categories.length&&v.every(ok)?sum(v):null])),margin=new Map(D.margin['沪深京'].map(r=>[r[0],r[2]]));
 const baskets=days.map(d=>net.get(d)??null),lever=days.map(d=>margin.get(d)??null),total=a=>a.length&&a.every(ok)?sum(a):null;
 const netTotal=total(baskets),leverTotal=total(lever),word=(v,plus,minus)=>ok(v)?(v<0?minus:v>0?plus:'净额为零')+(v===0?'':' '+fmt(Math.abs(v))+' 亿元'):'数据未齐';
 signal('本周宽基 ETF '+word(netTotal,'净申购','净赎回')+'；沪深京融资'+word(leverTotal,'净买入','净偿还')+'。');
 chart1('ETF 与融资 · 每日净额','亿元',days,[bar('宽基 ETF 净申赎',baskets,colors[1]),bar('沪深京融资净买入',lever,colors[0])],'亿元','ETF 为固定 '+D.n+' 只宽基样本。融资为买入减偿还；两组不相加，缺少交易日观察不计算该组周累计。');
 unlockWeek();
 if(selectedDate()){signal('历史周报按复盘日所在周重算。行业订单、ETF 配置和基金募集没有同版周报时，不代入最新周资料。');return}
 weekCrowding(true);
 const ex=D.extra,o=ex.sector_order_flow,a=ex.etf_disclosed_industry_allocation,f=ex.new_fund_established_amount;
 const ranked=e=>e[2].filter(r=>ok(r[1])).sort((x,y)=>y[1]-x[1]),tag=e=>e[0]+' 至 '+e[1];
 if(o){const all=ranked(o);weekRanks('行业订单 · 净额两端',tag(o),[...all.filter(x=>x[1]>0).slice(0,5),...all.filter(x=>x[1]<0).slice(-5)],'申万一级，最多各列5个净额最高的正值和最低的负值。订单大小按供应商分类，不代表机构账户。');
 weekDetail('行业订单分类净额',['行业','净额（亿元）'],all,['','sign'])}
 if(a){const all=ranked(a),largest=[...all].sort((x,y)=>Math.abs(y[1])-Math.abs(x[1])).slice(0,6);
 weekRanks('ETF 净申赎 · 行业配置估算',tag(a),largest,'按估算金额绝对值列前6。使用披露行业权重分配申赎，不是实际买股；现金及未映射部分不分摊，行业分类不与申万强行对齐。',colors[1]);
 weekDetail('ETF 披露配置穿透',['披露行业','估算额（亿元）'],all,['','sign'])}
 if(f){const all=ranked(f),parts=all.filter(r=>['主动权益','纯被动指数权益','增强指数权益'].includes(r[0])),agg=all.find(r=>r[0]==='权益合计');
 const history=(f[3]||[]).slice(innerWidth<600?-6:-12);
 if(history.length>1){
  const groups=['主动权益','纯被动指数权益','增强指数权益'];
  const layers=groups.map((label,i)=>({...bar(label,history.map(r=>r[i+1]),[colors[1],colors[4],colors[2]][i]),stack:'发行',barMaxWidth:42}));
  layers[2].label={show:true,position:'top',fontSize:11,formatter:p=>fmt(history[p.dataIndex][4])};
  plot('新成立权益基金 · 每周募集额',history.length+' 周 · 亿元',{
   grid:{top:66,left:10,right:14,bottom:16,containLabel:true},legend:{type:'scroll',selectedMode:false,top:0,left:0,itemWidth:14,textStyle:{fontSize:11}},
   xAxis:{...dateAxis(history.map(r=>r[0])),axisLabel:{interval:0,rotate:innerWidth<600?35:0,formatter:v=>v.slice(5)}},
   yAxis:{...axis('亿元'),max:x=>Math.max(10,Math.ceil(x.max*1.18/10)*10),axisLabel:{showMaxLabel:false,hideOverlap:true,color:'#577071'}},series:layers
  },'截至 '+f[1]+' 当周共募集 '+fmt(agg[1])+' 亿元。按合同成立周统计净认购金额，剔除老基金新增份额，不代表即时入市。');
 }else weekRanks('新成立权益基金 · 募集结构',tag(f),parts,'本统计窗权益合计 '+(agg?fmt(agg[1])+' 亿元':'未披露')+'。成立募集不等于即时入市。',colors[5]);
 weekDetail('权益基金新成立募集',['类型','募集（亿元）'],all,['',''])}
}
function cross(){
 const shared=overviewDays();
 const days=Array.from(new Set([...shared,...sorted(D.turnover),...sorted(D.market)])).sort()
   .filter(d=>d>=window.FLOW.net[0][0]&&(!selectedDate()||d<=selectedDate()));
 const date=new URLSearchParams(location.search).has('overviewDay')?observationDay('cd',days):
   days.findLast(d=>d<=shared.at(-1))||days.at(-1);
 if(!date){head(tabs.cross,'该日早于资金与盘面共同观察期。首日 '+window.FLOW.net[0][0]+'。');return}
 head(tabs.cross,'同一交易日对照 · 温度沿用复盘啦当日存档版本',select('cd','观察日',days.slice().reverse(),date)+select('cr','区间',rangeOptions,'20'));
 const d=state.cd,net=new Map(D.net.filter(r=>r.slice(1).every(ok)).map(r=>[r[0],r])),mg=new Map(D.margin['沪深京'].map(r=>[r[0],r[2]])),total=t=>net.has(t)?sum(net.get(t).slice(1)):null,ready=days.filter(t=>t<=d),sel=trail(ready,'cr'),m=D.market[d],v=total(d),f=mg.get(d);
 const words=!ok(v)||!ok(f)?'两类资金尚未齐备，暂不判定方向。':v*f<0?'ETF 申赎与融资净买入方向相反。':v*f>0?'ETF 申赎与融资净买入方向一致。':'至少一项为零，方向不作比较。';
 signal(d+' · '+words+' 收盘温度：'+(m&&ok(m[0])?fmt(m[0],0)+' 分':'当日未入库')+'；上涨家数占比：'+(m&&ok(m[2])?fmt(m[2],1)+'%':'当日未入库')+'。');
 const lower={xAxisIndex:1,yAxisIndex:1,showSymbol:sel.length<2};
 const funds=(name,values,color)=>({...bar(name,values,color),tooltip:{valueFormatter:x=>ok(x)?sg(x)+' 亿元':'暂无'}});
 const panel={left:62,right:16,containLabel:false};
 plot('两类资金与赚钱效应','同日对照 · '+sel.length+' 个交易日',{
   axisPointer:{link:[{xAxisIndex:'all'}],label:{show:false}},
   grid:[{...panel,top:64,height:158},{...panel,top:269,bottom:34}],
   xAxis:[{...dateAxis(sel),axisLabel:{show:false}},{...dateAxis(sel),gridIndex:1,axisLine:{onZero:false}}],
   yAxis:[{...axis('亿元'),splitNumber:4},{...axis('分 / %'),gridIndex:1,splitNumber:4}],
   series:[funds('融资净买入',sel.map(t=>mg.get(t)??null),colors[2]),funds('ETF 净申赎',sel.map(total),colors[1]),
     line('收盘温度（分）',sel.map(t=>D.market[t]?.[0]??null),'#d54057',lower),
     line('上涨家数占比（%）',sel.map(t=>D.market[t]?.[2]??null),colors[0],lower)]
 },'上图为融资买入减偿还和固定十类 ETF 净申赎估算，金额不相加。下图为收盘温度和上涨家数占比，温度不是上涨概率。缺数留空。',456);
 const regimes=[['ETF净申购 · 融资净买入',1,1],['ETF净申购 · 融资净偿还',1,-1],['ETF净赎回 · 融资净买入',-1,1],['ETF净赎回 · 融资净偿还',-1,-1]];
 const med=a=>{const n=a.length;if(!n)return null;const v=a.slice().sort((x,y)=>x-y);return n%2?v[n>>1]:(v[n/2-1]+v[n/2])/2};
 table('区间内的四种资金组合',['同日组合','交易日数','有宽度记录天数','上涨占比中位数（%）','个股涨跌中位数的区间中位值（%）'],regimes.map(([label,a,b])=>{const obs=sel.filter(t=>ok(total(t))&&ok(mg.get(t))&&Math.sign(total(t))===a&&Math.sign(mg.get(t))===b),width=obs.map(t=>D.market[t]?.[2]).filter(ok);return [label,obs.length,width.length,med(width),med(obs.map(t=>D.market[t]?.[3]).filter(ok))]}),['','int','int','','sign']);
 signal('组合统计只描述选定区间的同日现象，不是次日胜率；字段缺失或任一净额为零的日期不进入四组。');
 if(net.has(d)){
   const link=document.createElement('a'),params=new URLSearchParams(location.search);
   params.set('basketDay',d);link.href='?'+params+'#etf/compare';link.className='compare-link';
   link.textContent=d+' · 查看十类宽基申赎与成交';root.append(link);
 }else if(D.turnover[d]){
   table('申赎未齐 · 仅列当日成交',['跟踪指数','二级成交额（亿）'],
     D.categories.map((g,j)=>[g,D.turnover[d][j]]).sort((a,b)=>b[1]-a[1]));
 }
 table('逐日核对',['交易日','ETF 净申赎（亿）','融资净买入（亿）','温度（分）','上涨占比（%）','个股中位涨跌（%）'],sel.slice().reverse().map(t=>[t,total(t),mg.get(t)??null,D.market[t]?.[0]??null,D.market[t]?.[2]??null,D.market[t]?.[3]??null]),['','sign','sign','int','','sign']);
}
function rates(){
 const days=D.rates.map(r=>r[0]);head(tabs.rates,'上交所通用质押式回购 · 1天 / 7天资金价格',select('rd','观察日',days.slice().reverse(),last(days))+select('rr','区间',rangeOptions,'20'));
 const rows=trail(D.rates.filter(r=>r[0]<=state.rd),'rr'),r=last(rows);
 signal(r[0]+' · 7天减1天利差 '+sg(r[1])+' 基点。'+(ok(r[4])?'隔夜收盘利率处在此前60个观测日的 '+fmt(r[4],1)+'% 分位。':'此前不足60个观测日，不给分位。'));
 chart1('7天减1天 · 期限利差','基点',rows.map(x=>x[0]),[bar('7天减1天',rows.map(x=>x[1]),colors[1])],'BP','1个基点＝0.01个百分点。正值代表7天价格高于1天；不能据此推断股票净流入。');
 chart1('各自过去60日的资金价格分位','%',rows.map(x=>x[0]),[line('1天回购',rows.map(x=>x[4]),colors[1]),line('7天回购',rows.map(x=>x[5]),colors[2])],'%','仅与当天之前60个有效配对观测比较，同值按半数计。这里用交易所收盘利率，不是银行间DR007。');
 if(local)chart1('回购收盘年利率','%',rows.map(x=>x[0]),[line('GC001',rows.map(x=>D.repoLevels[x[0]][0]),colors[1]),line('GC007',rows.map(x=>D.repoLevels[x[0]][1]),colors[0])],'%','本机原始两期限行情，非全天成交加权利率。',true);
 table('逐日资金价格',['交易日','7天减1天（BP）','1天日变（BP）','7天日变（BP）','1天分位（%）','7天分位（%）'],rows.slice().reverse(),['','sign','sign','sign']);
}
const R=window.ETF_BOARDS_DATA.research;
const periods=[['5','近一周 · 5交易日'],['20','近一月 · 20交易日'],['250','近一年 · 250交易日']];
const periodName=k=>periods.find(x=>x[0]===String(k))[1].split(' · ')[0];
function statline(fields){const el=document.createElement('dl');el.className='fund-readouts';for(const [k,v,n] of fields){const cell=document.createElement('div');cell.innerHTML='<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd><small>'+esc(n)+'</small>';el.append(cell)}root.append(el)}
function browse(title,headers,rows,formats,search=true){
 const controls=document.createElement('div');controls.className='fund-search';root.append(controls);
 const input=document.createElement('input');input.type='search';input.placeholder='公司名称、代码或关键词';input.setAttribute('aria-label',title+'筛选');if(search)controls.append(input);
 const prev=document.createElement('button'),next=document.createElement('button'),pos=document.createElement('span');prev.textContent='上一页';next.textContent='下一页';controls.append(prev,pos,next);
 let page=0,el;const draw=()=>{const q=input.value.trim().toLowerCase(),matches=q?rows.filter(r=>r.some(v=>String(v??'').toLowerCase().includes(q))):rows,n=Math.max(1,Math.ceil(matches.length/40));page=Math.max(0,Math.min(page,n-1));pos.textContent=(page+1)+' / '+n+' 页 · '+matches.length+' 行';prev.disabled=page===0;next.disabled=page>=n-1;if(el)el.remove();el=table(title,headers,matches.slice(page*40,(page+1)*40),formats);controls.after(el);el.querySelector('.icon').title='导出当前页 CSV';};
 prev.onclick=()=>{page--;draw()};next.onclick=()=>{page++;draw()};input.oninput=()=>{page=0;draw()};draw()
}
const histCache={},pendingHistory=new Set();window.financeSeries=([stamp,k,rows,changes={}])=>{if(stamp===R.asof)histCache[k]={rows,changes};pendingHistory.delete(k);if(tab==='marginHistory'&&state.hs===k)render()};
function marginHistory(){
 const version=window.marginClock(R,selectedDate(),knownBy());
 if(!version){head(tabs.marginHistory,'截至 '+selectedDate()+' 没有符合本次回看口径的独立版本。最早可核对的接收日为 '+(R.marginClock?.editions.at(-1)?.seen?.slice(0,10)||R.marginClock?.seen?.slice(0,10)||'暂无')+'。');return}
 const opts=Object.entries(version.scopes).map(([k,v])=>[k,v.name]).sort((a,b)=>a[1].localeCompare(b[1],'zh'));const key='all';
 const ctl=select('hs','融资范围',[[key,'市场合计'],...opts.filter(r=>r[0]!==key)],key)+select('hw','观察窗口',rangeOptions,'20')+select('hf','展示频率',['自动','日度','月度'],'自动');
 const s=version.scopes[state.hs],w=state.hw;head(tabs.marginHistory,s.name+' · '+s.start+' 至 '+s.end+' · 东财披露回溯 · 买入额减偿还额'+(version.seen?' · 收到 '+version.seen.slice(0,16).replace('T',' '):''),ctl);
 root.querySelector('.sectionhead').dataset.marginEnd=version.asof;
 statline(periods.map(([k])=>[periodName(k)+'净买入',sg(s.period[k][0])+' 亿',s.period[k][1]+' / '+k+' 个有效交易日']));
 let daily=state.hf==='日度'||(state.hf==='自动'&&w!=='all');
 const fullLocal=local&&daily&&w==='all';if(fullLocal&&!histCache[state.hs]&&!pendingHistory.has(state.hs)){let id=state.hs,script=document.createElement('script');pendingHistory.add(id);script.src='finance-history/'+encodeURIComponent(id)+'.js';script.onload=()=>script.remove();script.onerror=()=>{script.remove();pendingHistory.delete(id);if(tab==='marginHistory'&&state.hs===id)signal('未能打开本机逐日文件。')};document.head.append(script)}
 const data=fullLocal?version.daily(state.hs,histCache[state.hs]):s.recent,days=version.scopes.all.recent;
 const first=w==='all'?s.start:days.at(-Math.min(+w,days.length))[0];
 if(daily){
 const a=data.filter(r=>r[0]>=first);if(a.length)plot(s.name+' · 日度融资','亿元',{xAxis:dateAxis(a.map(r=>r[0])),yAxis:[axis('净买入'),{...axis('余额',true),splitLine:{show:false}}],series:[bar('净买入',a.map(r=>r[1])),line('期末余额',a.map(r=>r[2]),colors[1],{yAxisIndex:1})]},'每日净买入是流量；余额是每个交易日结束时的存量。');
 if(w==='all'&&!local)signal('官网逐日提供最近250个交易日。全部历史按月汇总；本机可查全部逐日明细。');
 if(a.length)browse('日度记录',['交易日','融资净买入（亿）','期末融资余额（亿）'],a.slice().reverse(),['','sign'],false);
 }else{
 const a=s.monthly.filter(r=>r[0]>=first.slice(0,7));plot(s.name+' · 月度融资','亿元',{xAxis:{...dateAxis(a.map(r=>r[0])),axisLabel:{hideOverlap:true}},yAxis:[axis('月净买入'),{...axis('月末余额',true),splitLine:{show:false}}],series:[bar('自然月净买入',a.map(r=>r[1])),line('最后交易日余额',a.map(r=>r[3]),colors[1],{yAxisIndex:1})]},'按自然月归集；本月截至 '+version.asof+'。边界月份展示整月已收录值，和上方滚动窗口不同。缺日或缺偿还额时月净额留空。');
 browse('月度记录',['月份','净买入（亿）','有效天数','期末余额（亿）'],a.slice().reverse(),['','sign','int'],false);
 }
 signal(s.name+'：'+s.start+' 至 '+s.end+'，收录 '+s.count+' 个交易日。行业按 '+version.asof+' 东财目录回溯，不等于当年申万成分。各行业起点不同，不用今天的成分补造历史，也不强行拼接申万数据。');
 const rows=Object.entries(version.scopes).filter(([k])=>k!=='all').map(([,v])=>[v.name,v.start,v.end,v.period[5][0],v.period[20][0],v.period[250][0],v.period[5][2]]).sort((a,b)=>(b[4]??-Infinity)-(a[4]??-Infinity));
 browse('行业横向对照',['行业','首个记录','末个记录','近周净买入（亿）','近月净买入（亿）','近年净买入（亿）','期末余额（亿）'],rows,['','','','sign','sign','sign']);
}
const unlockNote='参考市值＝日历解禁股数 × 来源参考价；仅加总有价记录。解禁是获得流通资格，不代表股东已经减持。';
const uTime=u=>u.stamp.slice(0,16).replace('T',' ');
function unlockWeek(){
 const u=window.supplyAsOf(D.unlockCalendar,selectedDate());if(!u){signal('本期之前没有可核的解禁日历。');return}
 const w=u.week,ds=w.days.map(r=>r[0]),[n,b,,value,priced]=w.stats;
 chart1('供给日历 · 七日限售股解禁',ds[0]+' 至 '+last(ds),ds,[bar('解禁参考市值',w.days.map(r=>r[4]),'#bd8047')],'亿元',
 '日历快照 '+uTime(u)+'（北京）。含快照当日共7个自然日，已列 '+n+' 家、'+b+' 批，有价 '+priced+' 批，参考市值 '+fmt(value)+' 亿元。未列计划不等于不会新增；与上方资金净流量不相加。');
 const jump=document.createElement('a');jump.href='#unlocks';jump.className='unlock-link';jump.textContent='查看月度解禁日历与行业分布 →';root.append(jump);
}
function unlocks(){
 const context=window.flowSupply({D,root,state,local,head,chapter,statline,chart1,plot,bar,line,axis,
   dateAxis,table,fmt,ok,sg,select,esc,render,selectedDate,onDay:day=>{pinDate(day);render()}});
 if(context)unlockSameMonth(context.calendar,context.month);
}
function unlockSameMonth(u,m){
 const [year,month]=m.split('-'),current=u.months[m].stats;
 const values=Array.from({length:6},(_,i)=>{const k=(Number(year)-i)+'-'+month;return [k,u.months[k]?.stats??u.historyMonths?.[k]?.[0]??null]});
 const dif=(x,y)=>ok(x)&&ok(y)?x-y:null,pct=(x,y)=>ok(x)&&ok(y)&&y>0?(x/y-1)*100:null;
 const rows=values.slice(1).map(([k,v])=>{
   if(!v)return [k,null,null,null,null,null,null,'未收录'];
   const complete=current[1]>0&&current[1]===current[4]&&v[1]>0&&v[1]===v[4];
   return [k,v[3],complete?dif(current[3],v[3]):null,complete?pct(current[3],v[3]):null,v[2],pct(current[2],v[2]),v[0],v[4]+' / '+v[1]];
 });
 const series=[...values].reverse();
 chart1('与前五年同月相比',m+' · 参考市值',series.map(r=>r[0].slice(0,4)),[bar('日历解禁参考市值',series.map(r=>r[1]?.[3]??null),p=>p.dataIndex===5?'#a86426':'#637fad')],'亿元','各年 '+Number(month)+' 月；橙色为所选年份，蓝色为往年。按整月已列计划比较，不代表实际减持。');
 table('逐年同月对照 · '+m,['对照月份','当年同月（亿元）','本期减当年（亿元）','本期较当年（%）','当年股数（亿股）','股数变化（%）','公司数','有价 / 总批次'],rows,['','','sign','sign','','sign','int']);
 signal('去年同月是通常意义的同比；其余各行分别以该年同月为基数，不是年化增速。两月估值完整才计算金额差及变化率；基数为零不算百分比。历史日历为事后回查，估值随来源参考价而变；股数对照不受价格变动影响。未来月份为截至快照的计划。');
}
function stockAmount(v,signed=false){
 const n=Math.abs(v),plus=signed&&v>0?'+':'';
 if(!n||n>=.005)return plus+fmt(v);
 return plus+(n>=.0001?fmt(v*1e4)+'万元':fmt(v*1e8)+'元');
}
function stockMargin(){
 const days=stockSessions(),day=observationDay('stockDay',days);
 const ctrl=day?select('stockDay','融资交易日',days.slice().reverse(),day):'';
 const f=day?stockAsOf(day):null,wins=[['1','单日'],['5','近一周 · 5交易日'],['20','近一月 · 20交易日'],['250','近一年 · 250交易日']];
 if(!f){head('个股融资净买入',knownBy()?'当时尚无可还原的逐股融资窗，不用后来数据代替。':'尚无已核验的个股统计窗');return}
 const c=crossFor(f.end),names=f.history?.names||window.FLOW.stockFinance.history?.names;
 const entries=window.FLOW.stockFinance.history?.sessions?.[f.end]?.net;
 const matched=c?.groups&&c.ids.length===f.rows.length&&entries?.length===f.rows.length&&
   entries.every(([id],k)=>names[id][0]===f.rows[k][0]);
 const opts=[['all','全部普通股'],...(matched?c.labels.slice().sort((a,b)=>a.localeCompare(b,'zh')).map(k=>[k,k]):[])];
 if(matched&&c.bjN)opts.push(['BJ','北交所 · 单列']);
 const chosen=new URLSearchParams(location.search).get('stockSector')||'all';
 const missing=!opts.some(([key])=>chosen===key);
 if(missing)opts.push(['missing','所选范围暂无同版数据']);
 delete state.stockSector;
 const filter=select('stockSector','行业 / 市场',opts,missing?'missing':chosen);
 head('个股融资净买入','沪深京普通 A 股 · '+f.source+' · 交易日 '+f.end+' · 核对于 '+(received.stock?.[f.end]||'未存档')+
   (selectedDate()&&f.end!==selectedDate()?' · 与回看基准日不同':''),
 ctrl+filter+select('sw','统计窗口',wins,'1'));
 if(missing){signal('该日未核齐对应范围的行业与个股明细，不能以全市场结果代替。');return}
 const sort=select('sside','全表排序',['净买入优先','净偿还优先'],'净买入优先');
 const i=wins.findIndex(v=>v[0]===state.sw),col=i+2,dir=state.sside==='净买入优先'?-1:1;
 const group=k=>c.ids[k]===-1?'BJ':c.labels[c.ids[k]];
 const rs=f.rows.filter((r,k)=>chosen==='all'||group(k)===chosen)
   .sort((a,b)=>!ok(a[col])?(!ok(b[col])?a[0].localeCompare(b[0]):1):!ok(b[col])?-1:dir*(a[col]-b[col])||a[0].localeCompare(b[0]));
 const valid=rs.filter(r=>ok(r[col])),positive=valid.filter(r=>r[col]>0).length,negative=valid.filter(r=>r[col]<0).length;
 const scope=opts.find(([key])=>key===chosen)[1],total=valid.length?sum(valid.map(r=>Math.round(r[col]*1e10)))/1e10:null;
 const caption=scope+' · '+wins[i][1]+(ok(total)?'净额 '+stockAmount(total,true)+(Math.abs(total)>=.005||!total?' 亿元':''):'暂无完整样本');
 const desc=chosen==='all'?'':chosen==='BJ'?'北交所单列，不在沪深申万行业表内。':
   '按 '+f.end+' 申万一级快照分组。'+(chosen===c.cdrSector?'此处不含九号公司存托凭证，行业表另含该证券当日 '+sg(c.cdr)+' 亿元。':'');
 signal(caption+'。'+(valid.length<rs.length?'仅计窗口完整的普通股，缺 '+(rs.length-valid.length)+' 只。':'')+desc);
 statline([['统计起点',f.start[i],f.end+' 止'],['窗口完整',valid.length+' 只','当日有记录 '+rs.length+' 只'],['净买入',positive+' 只','净额为零 '+(valid.length-positive-negative)+' 只'],['净偿还',negative+' 只','窗口净额为负']]);
 chapter(1,'净买入与净偿还',wins[i][1]);
 const pair=document.createElement('div');pair.className='rank-pair';root.append(pair);
 for(const [sign,title,color] of [[1,'融资净买入前十','#b65353'],[-1,'融资净偿还前十','#49778f']]){
   const picks=valid.filter(r=>r[col]*sign>0).sort((a,b)=>sign*(b[col]-a[col])||a[0].localeCompare(b[0])).slice(0,10);
   if(!picks.length){signal(title+'：该窗口没有符合条件的个股。');pair.append(root.lastElementChild);continue}
   weekRanks(title,wins[i][1],picks.map(r=>[r[1],r[col]]),'按所选窗口净额排序；负值为净偿还。',color,'亿元',true,stockAmount);
   pair.append(root.lastElementChild);charts.at(-1).resize();
 }
 signal('单日净买入＝融资买入额－融资偿还额；周、月、年逐交易日求和。任一天缺报或原字段异常，该窗口显示“暂无”，不补零。股票池取截止日有披露的普通 A 股，不含 ETF。');
 chapter(2,'逐股查询',wins[i][1],sort);
 const industries=matched?new Map(f.rows.map((r,k)=>[r[0],group(k)==='BJ'?'北交所':group(k)])):null;
 browse('个股融资查询',['代码','公司','单日净额（亿）','近5日（亿）','近20日（亿）','近250日（亿）',...(matched?['行业 / 市场']:[])],
   matched?rs.map(r=>[...r,industries.get(r[0])]):rs,['','','stockNet','stockNet','stockNet','stockNet']);
 if(local){const inputs=D.stockRawHistory?.[f.end];
 const raw=inputs?.length===f.rows.length?new Map(f.rows.map((r,i)=>[r[0],inputs[i]])):
   new Map(f.end===D.stockFinance.end?(D.stockFinanceInputs||[]).map(([k,b,r])=>[k,[b,r]]):[]);
 if(!f.rows.every(([code])=>raw.get(code)?.length===2&&raw.get(code).every(ok))){
   signal('所选交易日的买入与偿还原始明细不全。');return;
 }
 browse('本机单日买入与偿还',['代码','公司','融资买入（亿）','融资偿还（亿）'],rs.map(r=>[r[0],r[1],...raw.get(r[0]).map(v=>v/1e8)]),['','','stockCash','stockCash']);}
}
function capitalActions(){
 const c=select('aw','统计窗口',periods,'20');
 const a=R.events[state.aw];head(tabs.capitalActions,'A 股股东减持与公司回购 · '+a.after+'（不含）至 '+R.asof+'（含） · 含非交易日公告',c);
 const summary=periods.map(([w])=>{const a=R.events[w],cnt=sum(a.buy.map(r=>r[6]));return [periodName(w),a.start,a.sell.length,sum(a.sell.map(r=>r[2])),sum(a.buy.map(r=>r[3])),sum(a.buy.map(r=>r[4])),cnt?sum(a.buy.map(r=>r[5]??0)):null]});
 table('周、月、年窗口对照',['窗口','首个交易日','减持公司数','减持（万股）','新回购方案数','完成数','有金额完成方案实付（亿）'],summary,['','','int','','int','int']);
 chapter(1,'股东减持','按公告披露');
 {
 const rs=a.sell,rec=sum(rs.map(r=>r[3])),n=sum(rs.map(r=>r[5]));
 statline([['披露公司',rs.length+' 家','按证券代码去重'],['减持股数',fmt(sum(rs.map(r=>r[2])))+' 万股','按公告日，不是当日卖盘'],['有均价部分估算',n?fmt(sum(rs.map(r=>r[4]??0)))+' 亿':'未知',n+' / '+rec+' 条披露有成交均价']]);
 signal('只统计披露了减持股数的变动，不含尚未实施的减持计划。最新收录公告 '+R.sellThrough+'；未收录不能解释成没有减持。公告可能汇总多日交易。');
 browse('哪些公司被减持',['代码','公司','减持万股','披露条数','有价部分估算（亿）','有均价条数','最近公告'],rs,['','','','int','','int']);
 if(local)browse('本机减持披露明细',['代码','公司','公告日','股东','变动开始','变动结束','减持万股','披露均价（元）'],R.records[state.aw][0],[]);
 }
 chapter(2,'公司回购','区分方案、实施与完成');
 {
 const rs=a.buy,n=sum(rs.map(r=>r[4])),cnt=sum(rs.map(r=>r[6])),paid=sum(rs.map(r=>r[5]??0)),kinds=['全部用途',...new Set([...rs,...a.ongoing].map(r=>r[2]))];
 statline([['新披露方案',sum(rs.map(r=>r[3]))+' 项','按首次董事会公告日'],['完成回购',n+' 项','按方案完成日'],['完成方案实付合计',cnt?fmt(paid)+' 亿':'未知',cnt+' / '+n+' 项有金额']]);
 signal('完成额是这些方案整个执行期的累计实付，不是本窗口的逐日成交；不合计计划上限。同一方案只计一次。用途按披露意图归类，不等于已办理注销或已授予激励。');
 const groups=kinds.slice(1).map(k=>{const g=rs.filter(r=>r[2]===k);return [k,sum(g.map(r=>r[3])),sum(g.map(r=>r[4])),g.some(r=>r[5]!=null)?sum(g.map(r=>r[5]??0)):null]});
 table('用途拆分',['用途','新方案数','完成数','已披露实付（亿）'],groups,['','int','int']);
 const area=document.createElement('div');area.className='ctrl';area.innerHTML=select('ap','披露用途',kinds,kinds.includes(state.ap)?state.ap:'全部用途');root.append(area);
 const selected=rs.filter(r=>state.ap==='全部用途'||r[2]===state.ap);
 browse('公司与方案用途',['代码','公司','用途','新方案数','完成数','有金额方案实付（亿）','有金额完成数'],selected,['','','','int','int','','int']);
 browse('窗口内更新且仍实施中 · 最新进展',['代码','公司','用途','方案数','方案启动以来累计实付（亿）'],a.ongoing.filter(r=>state.ap==='全部用途'||r[2]===state.ap),['','','','int']);
 signal('实施中只取每个方案的最新一条进展；金额是自启动至公告日的累计，不与上方完成额相加。');
 if(local)browse('本机回购公告用途原文',['代码','公司','方案编号','首次公告','完成日','归类','进度代码','累计实付（亿）','披露用途'],R.records[state.aw][1].filter(r=>state.ap==='全部用途'||r[5]===state.ap),[]);
 }
}
function holdingPerformance(leg,groups){
 const companies=new Map();let base=0,known=0,pnl=0,accountCount=0,priced=0;
 for(const [g,k,n,count,withValue,w,r] of leg.assets){
   if(!groups.includes(g))continue;
   if(!companies.has(k))companies.set(k,{k,n,w:null,r,profit:null,count:0,valued:0});
   const a=companies.get(k);a.count+=count;a.valued+=withValue;accountCount+=count;priced+=withValue;
   if(!ok(w)||w<=0)continue;
   a.w=(a.w??0)+w;known+=w;
   if(ok(r)){const gain=w*r/100;a.profit=(a.profit??0)+gain;base+=w;pnl+=gain;}
 }
 const rows=[...companies.values()].sort((a,b)=>ok(a.profit)===ok(b.profit)?Math.abs(b.profit??0)-Math.abs(a.profit??0):ok(a.profit)?-1:1);
 const sufficient=known>0&&base/known>=.8;
 return {base,known,pnl,rows,accountCount,priced,sufficient,ret:sufficient?100*pnl/base:null,covered:rows.filter(r=>ok(r.profit)).length};
}
function holdingReturnOverview(b,q,active){
 const selected=state.oq,post=state.nret==='post',anchor=post?selected:q.prior,leg=b.returns?.[anchor];
 if(!leg){signal('所选持仓期尚无完整的后续收盘区间。');return null}
 const x=holdingPerformance(leg,active);
 head('持仓收益估算',anchor+' 披露组合 · '+leg.start+' 收盘至 '+leg.end+' 收盘 · '+leg.sessions+' 个交易日');
 statline([['区间估算收益率',ok(x.ret)?sg(x.ret)+'%':'暂无',x.covered+' / '+x.rows.length+' 家公司可计算'],
 ['区间估算盈亏',x.sufficient?sg(x.pnl)+' 亿元':'暂无','期初可算市值 '+fmt(x.base)+' 亿元'],
 ['已知市值覆盖',x.known?fmt(100*x.base/x.known)+'%':'暂无',x.priced+' / '+x.accountCount+' 条持仓有可用市值'],
 ['同期沪深300',ok(leg.indexReturn)?sg(leg.indexReturn)+'%':'暂无','价格指数对照，不同于组合持仓']]);
 signal('假设期初披露持仓不变，以可拆分 A 股参考市值加权，逐股连乘每日涨跌幅。可计算市值不足已知市值的 80% 时，不报组合收益。季报事后才披露；估算不含未披露仓位、ETF、期间调仓及税费，不另计现金分红，不是机构实际盈亏。');
 const legs=sorted(b.returns).filter(k=>k<=anchor).map(k=>b.returns[k]);
 chart1('各期披露组合收益','不跨期累加',legs.map(l=>l.end),[bar('披露组合',legs.map(l=>holdingPerformance(l,active).ret),'#395ba3'),bar('沪深300',legs.map(l=>l.indexReturn),'#aab4c0')],'%','横轴为各段估算终点；最新一段可能不足一季。未入十大、A/H 不可拆或缺行情的部分不作零收益处理。');
 return x;
}
function ownership(){
 const b=D.nationalBook;if(!b){head('国家队持仓','尚无已核验的定期报告样本');return}
 const ds=sorted(b.periods),modes=[['core','狭义 · 维稳主体'],['broad','广义 · 含社保与养老'],['long','仅看社保与养老'],['transfer','对照 · 社保转持及划转户'],['cicc','对照 · 中金公司']];
 let ctl=select('oq','报告期末',[...ds].reverse(),last(ds))+select('ns','统计口径',modes,'core');
 const base=b.scopes[state.ns],groups=[['all','全部主体'],...base.map(g=>[g,b.labels[g]])];
 ctl+=select('ng','主体',groups,'all');
 ctl+=select('nret','收益区间',[['post','本期持仓 · 季末往后'],['pre','上期持仓 · 至本季末']],'post');
 const active=state.ng==='all'?base:[state.ng],key=state.ng==='all'?state.ns:'g:'+state.ng;
 const q=b.periods[state.oq],rs=q.books[key],valued=rs.filter(r=>ok(r[4])),total=valued.length?sum(valued.map(r=>r[4])):null;
 head('国家队持仓','上市公司前十大股东 · '+state.oq+' 期末 · 公告截止 '+b.asof,ctl);
 statline([['披露公司',rs.length+' 家','同一证券只计一次'],['已知A股参考市值',fmt(total)+' 亿元',valued.length+' 家有可拆分市值'],['具名持仓记录',sum(rs.map(r=>r[2]))+' 条','一个账户持一家计一条'],['环比基准',q.prior,'按可比账户核对股数']]);
 const perf=holdingReturnOverview(b,q,active);
 signal('狭义：汇金、证金及其专门计划和历史定制基金、梧桐树系。广义另含社保理事会本部、全国社保组合、基本养老组合；本部按具名股东归类，不推断每笔资金用途。转持划转户、中金公司单列，不计入两种合计。');
 if(valued.length)weekRanks('披露持仓市值前十',state.oq,valued.slice(0,10).map(r=>[r[1],r[4]]),'仅按可拆分的 A 股参考市值排序；不是本季度买入金额。',colors[1]);
 if(rs.length)browse('个股持仓查询',['代码','公司','披露主体','账户数','已知A股（万股）','已知市值（亿元）','占总股本（%）','可比股数变化（万股）','较上季披露','有市值 / 总记录'],rs.map(r=>[r[0],r[1],r[10].map(g=>b.labels[g]).join('、'),r[2],r[3],r[4],r[5],r[6],r[7],r[8]+' / '+r[2]]),['','','','int','','','','sign']);
 else signal('该报告期在已核验的前十大股东样本中未见所选主体，不等于实际持仓为零。');
 if(perf?.rows.length)browse('个股收益贡献',['代码','期初公司','期初已知市值（亿）','区间涨跌（%）','估算盈亏（亿）','组合贡献（百分点）','估算状态'],perf.rows.map(r=>[r.k,r.n,r.w,r.r,r.profit,ok(r.profit)?100*r.profit/perf.base:null,!ok(r.w)?'无可拆市值':!ok(r.r)?'行情不全':r.valued<r.count?'部分账户可算':'可计算']),['','','','sign','sign','sign']);
 if(local){
   const raw=D.nationalPositions,cur=raw[state.oq].filter(r=>active.includes(r[0])),pr=raw[q.prior].filter(r=>active.includes(r[0]));
   const id=r=>r[1]+'|'+r[3].normalize('NFKC').replace(/\s/g,'').replace(/[—－]/g,'-'),old=new Map(pr.map(r=>[id(r),r])),seen=new Set(cur.map(id));
   const details=cur.sort((a,b)=>(b[6]??-1)-(a[6]??-1)).map(r=>{const prev=old.get(id(r));return [r[1],r[2],r[3],b.labels[r[0]],r[8],ok(r[4])?r[4]/1e4:null,r[5],ok(r[6])?r[6]/1e8:null,prev&&ok(prev[4])&&ok(r[4])?(r[4]-prev[4])/1e4:null,prev?'两期可见':'上期未见',r[7],r[9]]});
   if(details.length)browse('本机逐账户持股',['代码','公司','披露股东全称','主体','股东名次','A股（万股）','占总股本（%）','参考市值（亿元）','同户股数变化（万股）','披露状态','公告日','股份类别','披露原股数（万股，含不可拆部分）','原披露比例（%）'],details.map((row,i)=>[...row,ok(cur[i][10])?cur[i][10]/1e4:null,cur[i][11]]),['','','','','int','','','','sign']);
   const missing=pr.filter(r=>!seen.has(id(r)));
   if(missing.length)weekDetail('上期可见、本期未见（不等于卖出）',['代码','公司','上期披露股东','上期A股（万股）'],missing.map(r=>[r[1],r[2],r[3],ok(r[4])?r[4]/1e4:null]),[]);
 }
 table('各类主体披露覆盖',['主体','公司数','持仓记录','已知市值（亿元）','有市值记录数'],q.groups.map(([g,n,k,v,j])=>[b.labels[g],n,k,v,j]),['','int','int','','int']);
 const as=ds.filter(d=>d<=state.oq);
 chart1('季度披露公司数','家',as,[bar('公司数',as.map(d=>b.periods[d].books[key].length),colors[1])],'家','前十大股东的可见范围随季度变化，数量下降不代表清仓。');
 signal('东财十大股东定期披露。A/H 合报或股种不明只计覆盖，不估算股数和市值；已知市值为有数部分，比例只在该股所选账户均可拆分时列示。两期账户名单一致才算公司股数变化；股数变化不等于买卖流水。ETF 申赎不计为国家队已买入。');
 signal('历史定制基金：华夏新经济、嘉实新机遇、南方消费活力、易方达瑞惠、招商丰庆。梧桐树系：梧桐树投资平台、北京凤山、北京坤藤。其他保险、年金、央企产业资本和平准工具不纳入。');
 root.insertAdjacentHTML('beforeend','<p class="signal">口径参考：<a rel="noreferrer" target="_blank" href="https://docs.static.szse.cn/www/aboutus/research/secuities/daily/W020260209561876001582.pdf">《证券市场导报》研究样本</a> · <a rel="noreferrer" target="_blank" href="https://www.ssf.gov.cn/portal/yljjgl/webinfo/2025/09/1761903919442598.htm">基本养老保险基金受托运营报告</a> · <a rel="noreferrer" target="_blank" href="https://static.cninfo.com.cn/finalpage/2026-10-31/1225649460.PDF">个股核对示例：农业银行 2026 年三季报</a></p>');
}
let desk;
function pinOptionDate(day){
 // “查看最新定价” on an exchange-only day needs the latest priced chain.
 // “查看最新记录” on an unavailable day still opens the most recent observation.
 if(!day&&tab==='options'&&D.etfOptionDaily?.[state.etfoDay]?.[state.opProd]){
   const latest=last(sorted(window.FLOW.etfOptions||{}));
   if(latest&&latest<last(sorted(window.FLOW.etfOptionDaily)))return pinDate(latest,{revised:true});
 }
 pinDate(day);
}
function deskForView(){return window.makeDerivativeDesk({D,state,root,selectedDate,pinDate:pinOptionDate,knownBy,observed,ok,fmt,sg,sum,esc,select,head,chapter,statline,chart1,bar,line,table,signal,calendar:closingCalendar(),observationDay,overviewDays,register:c=>charts.push(c)})}
const views={seats:()=>desk.seats(),options:()=>desk.options(),vix:()=>desk.vix(),concentration,stockMargin,marginHistory,unlocks,capitalActions,ownership,overview,etf,cross,minute,margin,rates,basis,band,risk:snow,week};
function observationParam(key,value){
 const u=new URL(location.href);
 if(value)u.searchParams.set(key,value);else u.searchParams.delete(key);
 if(u.href!==location.href)history.replaceState(history.state,'',u);
}
const marketPreferences={};
function mountBoard(ids,id){
 const onDay=(day,basis)=>{pinDate(day);if(day&&basis==='original'){
   const u=new URL(location.href);u.searchParams.delete('basis');history.replaceState(null,'',u);
 }render()};
 return window.ETFBoards.mount(root,window.ETF_BOARDS_DATA,{view:id,ids,minuteRefresh,asOf:selectedDate(),onDay,
    ...(id==='cost'?{costPreferences}:{}),
    ...(id==='marketReview'?{marketPreferences,marketDay:new URLSearchParams(location.search).get('marketDay'),
     onMarketDay:d=>observationParam('marketDay',d)}:{}),
   ...((tab==='boards'||boardTimeline()||id==='margin')?{knownBy:knownBy()}:{}),
   latest:()=>onDay(null),replayDay:location.hash.split('/')[2],onViewChange:k=>{
     history.replaceState(null,'','#boards/'+k);
     if(selectedDate()){root.querySelector(':scope > .date-note')?.remove();dateStatus()}
   }});
}
function activeSeen(kind,d){
 const stamp=received[kind]?.[d],cut=knownBy();
 return !cut||(d<=stamp&&stamp<=cut);
}
function activeAsOf(){
 const p=D.activeETF,det=D.activeETFDetail,tape=window.ETF_BOARDS_DATA.flowActive;
 const bound=selectedDate(),requested=new URLSearchParams(location.search).get('activeDay');
 const valid=!requested||(/^\d{4}-\d\d-\d\d$/.test(requested)&&Number.isFinite(Date.parse(requested))&&
   new Date(requested).toISOString().slice(0,10)===requested);
 const day=!valid?'':requested&&(!bound||requested<=bound)?requested:bound;
 if(day==null)return {p,det,day:null};
 const visible=Object.fromEntries(Object.entries(p.reports).filter(([d,v])=>d<=day&&v.published<=(knownBy()||day)));
 const candidate=Object.keys(tape?.baskets||{}).concat(p.basket?.day||[]).sort()
   .findLast(d=>d<=day&&activeSeen('activePcf',d));
 const basket=tape?.baskets?.[candidate]||(candidate===p.basket?.day?p.basket:null);
 const lines=tape?.basketDetail?.[candidate]||(candidate===p.basket?.day?det?.basket:null);
 const days=p.daily.filter(r=>r[0]<=day);
 // Keep gaps as gaps: a five-session window must never borrow a sixth session.
 const daily=days.map(r=>activeSeen('active',r[0])?r:[r[0],0,null,null,null]);
 const series=det&&Object.fromEntries(daily.filter(r=>r[1]).map(r=>[r[0],det.series[r[0]]]));
 return {day,requested,p:{...p,daily,reports:visible,basket,
   products:p.products.filter(v=>v.published<=day&&v.listed<=day)},
   det:det?{...det,basket:lines||{},series}:null};
}
function beforeListing(daily,fund){
 const opening=window.ETF_BOARDS_DATA.activeOpening;
 if(!opening||opening.listed!==daily[0]?.[0]||!activeSeen('active',opening.day))return null;
 const amount=fund?opening.products?.[fund]:opening.aum;
 return ok(amount)?[opening.day,fund?1:opening.n,amount,null,null]:null;
}
function activeProducts(){
 const {p,det}=activeAsOf(),products=p.products,byCode=new Map(products.map(x=>[x.code,x]));
 const notice=x=>x.code.endsWith('.SH')?'https://www.sse.com.cn/disclosure/fund/announcement/c/new/'+x.published+'/'+x.code.slice(0,6)+'_'+x.published.replaceAll('-','')+'_'+x.noticeId+'.pdf':'https://static.cninfo.com.cn/finalpage/'+x.published+'/'+x.noticeId+'.PDF';
 const market=choose('activeMarket','全部',['全部','沪市','深市']);
 const controls=select('activeMarket','上市市场',['全部','沪市','深市'],'全部');
 head('主动 ETF 产品一览',products.length+' 只已核验产品 · 沪市 '+products.filter(x=>x.code.endsWith('.SH')).length+' 只，深市 '+products.filter(x=>x.code.endsWith('.SZ')).length+' 只。',controls);
 const tools=document.createElement('div');tools.className='ae-product-tools';tools.innerHTML='<input type="search" aria-label="搜索主动 ETF" placeholder="代码、简称、管理人或策略"><a href="#activeETF">返回主动 ETF 总览</a>';root.append(tools);
 const input=tools.querySelector('input');input.value=state.productQuery||'';
 const i=p.daily.findLastIndex(r=>ok(r[2])&&ok(r[3])),day=p.daily[i]?.[0],prev=p.daily[i-1]?.[0],week=p.daily.slice(Math.max(i-4,0),i+1).map(r=>r[0]);
 const reports=sorted(p.reports).reverse(),localFacts=k=>{
   const q=reports.find(d=>det.reports[d]?.[k]),positions=det.reports[q]?.[k]?.rows;
   const row=det.series[day]?.[k],base=i===0?beforeListing(p.daily,k)?.[2]:det.series[prev]?.[k]?.[1],weekly=week.map(d=>det.series[d]?.[k]?.[2]);
   return [row?.[1]??null,ok(row?.[1])&&ok(base)?row[1]-base:null,row?.[2]??null,
     weekly.length===5&&weekly.every(ok)?sum(weekly):null,positions?.[0]?.[2]??null,positions?.[0]?.[5]??null,
     positions?sum(positions.map(r=>r[5])):null,q??null];
 };
 if(det)signal('资金截至 '+(day||'暂无完整交易日')+'，规模与估算净申赎单位均为亿元；重仓股按各基金表内所列报告日披露。');
 let results=[],empty=null;
 const draw=()=>{
   results.forEach(el=>el.remove());results=[];empty?.remove();const key=input.value.trim().toLowerCase();state.productQuery=input.value;
   const selected=products.filter(x=>(market==='全部'||x.code.endsWith(market==='沪市'?'.SH':'.SZ'))&&[x.code,x.label,x.manager,x.strategy].some(v=>v.toLowerCase().includes(key)));
   if(!selected.length){empty=document.createElement('p');empty.className='signal';empty.textContent='没有匹配的主动 ETF。';root.append(empty);return}
   if(det){
     const rows=selected.map(x=>[x.code,x.label,...localFacts(x.code)]).sort((a,b)=>(b[2]??-Infinity)-(a[2]??-Infinity)||a[0].localeCompare(b[0]));
     results.push(table('逐只资金与持仓',['交易代码','场内简称','管理规模','规模日变','单日净申赎','近5日净申赎','第一大重仓','占净值（%）','十大合计（%）','持仓报告日'],rows,['','','','sign','sign','sign'],(row,j)=>j===0?'#activeETF/fund/'+row[0]:null));
   }
   results.push(table('产品档案',['交易代码','场内简称（沪市为扩位简称）','上市时管理人','策略名称','合同生效日','上市日','原始披露'],selected.map(x=>[x.code,x.label,x.manager,x.strategy,x.founded,x.listed,'上市公告书']),[],(row,j)=>j===6?notice(byCode.get(row[0])):(det&&j===0?'#activeETF/fund/'+row[0]:null)));
   results.forEach(el=>el.querySelector('.pill').textContent=selected.length+' / '+products.length+' 只');
 };
 input.addEventListener('input',draw);draw();
}
function activeETF(){
 if(location.hash==='#activeETF/products'){activeProducts();return}
 const {p,det,day,requested}=activeAsOf(),all='全部基金';
 function observe(d){
   observationParam('activeDay',d);
   delete state.activePeriod;
   render();
   root.querySelector('.fa-tools select')?.focus({preventScroll:true});
 }
 if(!p.products.length){
   head('主动 ETF',day===''?'观察日无效。':'所选日期尚未覆盖已上市样本。');
   if(requested){
     const reset=document.createElement('button');
     reset.type='button';reset.textContent='恢复默认观察日';reset.onclick=()=>observe(null);root.append(reset);
   }
   return
 }
 const opts=det?[[all,all],...Object.entries(det.names).filter(([k])=>p.products.some(x=>x.code===k))
   .map(([k,[n]])=>[k,n+' · '+k])]:[[all,all]];
 const fund=det?choose('activeFund',all,opts):all,one=fund!==all;
 const reportDays=sorted(p.reports),period=reportDays.length?choose('activePeriod',last(reportDays),reportDays):null;
 const daily=p.daily.map(r=>{if(!one)return r;const x=det.series[r[0]]?.[fund];return [r[0],x?1:0,x?.[1]??null,x?.[2]??null,x?.[0]??null]});
 const i=daily.findLastIndex(r=>ok(r[2])),v=daily[i],opening=beforeListing(daily,one?fund:null),prior=i===0?opening:daily[i-1];
 head('主动 ETF','境内上市主动股票 ETF · 不含被动指数、指数增强及联接基金。',
   '<a class="ae-catalogue-link" href="#activeETF/products">产品一览 · '+p.products.length+' 只 →</a>'+(det?select('activeFund','基金',opts,all):''));
 const diff=v&&ok(prior?.[2])?v[2]-prior[2]:null,basket=p.basket;
 const holding=one?det.reports[period]?.[fund]?.rows[0]?.[2]:p.reports[period]?.top[0]?.[1];
 const items=one?det.basket?.[fund]?.length:basket?.counts?sum(Object.values(basket.counts)):null;
 const dated=(kind,d)=>{
   const seen=received[kind]?.[d];
   return d+(seen>d&&activeSeen(kind,d)?'\n'+seen+' 可知':'');
 };
 statline([['管理规模',ok(v?.[2])?fmt(v[2])+' 亿':'暂无',v?v[0]+(ok(diff)?' · 较前日 '+sg(diff)+' 亿':''):'无完整日度样本'],['估算净申赎',ok(v?.[3])?sg(v[3])+' 亿':'暂无',v?dated('active',v[0]):'无完整日度样本'],[one?'第一大持仓':'共同重仓首位',holding||'暂无',period||'无已核验报告'],['清单变动',ok(items)?items+' 项':'暂无',basket?.day?dated('activePcf',basket.day):'无可比清单']]);
 root.lastElementChild.classList.add('fa-ledger');
 if(requested&&requested!==day)signal('观察日超出回看范围，已限制到 '+day+'。');
 if(v&&v[0]!== (day||D.asof))signal('观察期内最近完整申赎为 '+v[0]+'，未用后续记录补齐。');
 if(!one)disposeMinuteRelay=window.flowActive({data:window.ETF_BOARDS_DATA.flowActive,root,esc,selectedDate,knownBy:knownBy(),
   observationDay:requested?day:null,onDay:observe});
 chapter(1,'前十大持仓',period?'持仓截至 '+period+' · 该期最晚公告 '+p.reports[period].published:'',reportDays.length>1?select('activePeriod','持仓报告日',reportDays,last(reportDays)):'');
 function holdings(){
   const r=p.reports[period],doc=one?det.reports[period]?.[fund]:null;
   if(!r){signal('尚无已核验的持仓报告。');return}
   if(one&&!doc){signal('这只基金在所选报告日尚无已核验持仓。');return}
   if(doc){
     const weight=sum(doc.rows.map(x=>x[5]));signal(det.names[fund][0]+' 的前十大占基金净值 '+fmt(weight)+'%，第一大持仓为'+doc.rows[0][2]+'（'+fmt(doc.rows[0][5])+'%）。');
     table('公告前十大股票',['名次','证券代码','股票','股数（万股）','市值（亿元）','占净值（%）','原文页'],doc.rows.map(([rank,k,n,q,value,w,page])=>[rank,k,n,q/1e4,value/1e8,w,page]),['int','','','','','','int']);
     const a=document.createElement('a');a.href=doc.url+'#page='+doc.rows[0][6];a.target='_blank';a.rel='noreferrer';a.className='evidence-more';a.textContent='管理人公告原文 · '+doc.published;root.append(a);
     if(doc.changes.length)table('与上期披露相比',['股票代码','股票','名单变化','股数差（万股）','权重差（百分点）'],doc.changes.map(([k,n,s,q,w])=>[k,n,s,ok(q)?q/1e4:null,w]),['','','','sign','sign']);
     else signal('这是该基金首份已核验持仓；目前不能认定新进、退出或增减持。');
   }else{
     const top=r.top;if(top.length)signal(period+' 的 '+r.count+' 份基金披露共涉及 '+r.unique+' 只不同股票。可见市值最高的是'+top[0][1]+'，进入 '+top[0][2]+' 只基金的前十大，合计 '+fmt(top[0][3])+' 亿元。');
     const rs=top.slice().reverse();
     plot('共同重仓股票 · 可见市值','亿元',{grid:{left:12,right:54,top:25,bottom:10,containLabel:true},xAxis:axis(''),yAxis:{type:'category',data:rs.map(x=>x[1]),axisLabel:{interval:0}},series:[{type:'bar',name:'披露市值',data:rs.map(x=>x[3]),barMaxWidth:17,itemStyle:{color:'#526aa8'},label:{show:true,position:'right',formatter:a=>fmt(a.value)}}]},'仅合计各基金前十大中披露的市值，不是全组合持仓；展示至少 3 只基金共同披露的前十名。',332);
     table('共同重仓明细',['股票代码','股票','进入前十的基金（只）','可见市值（亿元）'],top,['','','int','']);
     signal(r.compared?'与各基金上期可比的 '+r.compared+' 份报告中，新进十大 '+r.changes['新进十大']+' 项、退出十大 '+r.changes['退出十大']+' 项。退出十大不等于清仓。':'目前只有一份可比基线，尚不能计算两次正式披露之间的调仓。每日变化见「申赎清单变动」。');
   }
 }
 holdings();
 chapter(2,'申赎清单变动',basket?.day?basket.previous+' 至 '+basket.day:'');
 function basketChanges(){
   const b=p.basket;if(!b?.day){signal((day||'当前')+' 尚无两个相邻交易日的完整申赎清单。');return}
   if(day&&b.day!==day)signal('观察期内最近可比清单截至 '+b.day+'。');
   const labels=['新增正数量','数量上调','数量下调','不再列正数量'],rows=one?det.basket[fund]:null;
   if(one&&!rows){signal('该基金暂无这两个日期的可比清单。');return}
   const n=one?labels.map(x=>rows.filter(r=>r[2]===x).length):labels.map(x=>b.counts[x]||0);
   signal(b.previous+' → '+b.day+'：'+(one?det.names[fund][0]:b.n+' 只基金')+'的申赎清单，按每百万份 ETF 对应的股票数量比较。清单用于申赎交割，不是基金经理的买卖记录。');
   chart1('两日清单变动','基金 × 股票 · 项',labels,[bar('变动项数',n,'#8261a2')],'项','仅统计正数量股票，剔除现金项；替代方式和篮子取整也可能造成变化。');
   if(one)table('逐股清单变化',['股票代码','股票','变化','前日股数 / 百万份','当日股数 / 百万份','股数差 / 百万份'],rows,['','','','','','sign']);
   else table('多只基金同时调整的股票',['股票代码','股票','数量上调或新增（只）','数量下调或移出（只）'],b.common,['','','int','int']);
 }
 basketChanges();
 chapter(3,'申赎与规模',v?.[0]||'');
 if(!v){signal('尚无完整日度样本。');return}
 {
   const ds=daily.map(r=>r[0]);
   plot('规模与每日净申赎','亿元',{xAxis:dateAxis(ds),yAxis:[axis('规模（亿元）',true),axis('净申赎（亿元）')],series:[line('管理规模',daily.map(r=>r[2]),'#455fa6'),{...bar('估算净申赎',daily.map(r=>r[3])),yAxisIndex:1}]},'管理规模＝份额 × 单位净值；净申赎＝折算调整后份额增减 × 当日净值。仅凭净额不能反推申购和赎回各自的总额。');
   if(ok(v[3])&&ok(prior?.[3]))signal('当日估算净申赎 '+sg(v[3])+' 亿元，上日 '+sg(prior[3])+' 亿元，净额较上日变化 '+sg(v[3]-prior[3])+' 亿元。最新基金份额合计 '+fmt(v[4])+' 亿份。');
   const windows=[['单日',1],['近一周',5],['近一月',20],['近一年',250],['上市以来',i+1]];
   table('区间资金变化',['窗口','有效日 / 目标日','累计净申赎（亿元）','规模变化（亿元）'],windows.map(([name,n])=>{
      const chunk=daily.slice(Math.max(0,i-n+1),i+1),valid=chunk.filter(r=>ok(r[3])).length,base=i-n===-1?opening:daily[i-n];
      return [name,valid+' / '+n,valid===n?sum(chunk.map(r=>r[3])):null,chunk.length===n&&ok(base?.[2])&&base[1]===v[1]?v[2]-base[2]:null]}),['','','sign','sign']);
   signal((opening?'上市以来按上市前一交易日 '+opening[0]+' 的规模 '+fmt(opening[2])+' 亿元起算，含上市首日。':'')+'不满足完整窗口不报累计。净值涨跌也会改变规模，规模减少不等于等额赎回。');
 }
}
views.activeETF=activeETF;
views.terminal=()=>{
 const days=sorted(D.mainFlow).reverse();
  if(!days.length){head(tabs.terminal,'尚无逐股数据');return}
  head(tabs.terminal,'逐股交易按所选日，持仓与公告按各自的披露截止日。',select('studyDay','观察日',days,days[0]));
 window.Research.terminal({root,D:{...D,stockFinance:stockAsOf(state.studyDay)},R,day:state.studyDay,knownBy:knownBy(),local,loadFunds:()=>pfScript(pfIndexURL)});
};
const pfQuarter=d=>d.slice(0,4)+'Q'+Math.ceil(+d.slice(5,7)/3);
const pfAxis=dates=>{
 const x=dateAxis(dates.map(pfQuarter));
 x.axisLabel={...x.axisLabel,showMinLabel:true,showMaxLabel:true};
 return x;
};
function pfTimeline(start,end){
 const periods=[],suffix=['03-31','06-30','09-30','12-31'];
 for(let year=+start.slice(0,4);year<=+end.slice(0,4);year++)for(const md of suffix){
   const d=year+'-'+md;if(d>=start&&d<=end)periods.push(d);
 }
 return periods;
}
function pfBreadth(book,dates,names){
 const panel=section('重仓参与率','当季重仓该主题的基金占比 · 各季统一色阶');
 const box=document.createElement('div');box.className='pf-heat';
 const map=document.createElement('table');map.setAttribute('aria-label','各主题逐季重仓参与率');
 const rows=map.createTBody(),head=map.createTHead().insertRow(),info=document.createElement('p');
 info.className='pf-inspect';
 const heading=(row,text,scope)=>{
   const th=document.createElement('th');th.textContent=text;th.scope=scope;row.append(th);return th;
 };
 heading(head,'主题','col');
 for(const d of dates)heading(head,pfQuarter(d),'col');
 const tones=['#f1f4f8','#e0eafb','#c4d9f5','#a2c1ef','#79a3e1','#436fb8','#305a9d','#254783','#183964','#11294c'];
 let active;
 function inspect(cell){
   if(!cell)return;
   active?.classList.remove('current');cell.classList.add('current');active=cell;
   info.textContent=cell.getAttribute('aria-label');
 }
 for(const name of names){
   const row=rows.insertRow();heading(row,name,'row');
   for(const d of dates){
     const t=book[d]?.themes[name],cell=row.insertCell();
     const level=t?Math.min(9,Math.floor(t.rate/7)):0;
     cell.textContent=t?fmt(t.rate)+'%':'无';cell.style.backgroundColor=t?tones[level]:'#fff';
     cell.style.color=level>=5?'white':'#203e62';
     const desc=t?fmt(t.count,0)+' / '+fmt(book[d].n,0)+' 只基金 · 平均权重 '+fmt(t.weight)+'%'+(t.leaders.length?' · '+t.leaders.map(r=>r[1]).join('、'):' · 未进前十'):'该季缺少可用数据';
     cell.setAttribute('aria-label',pfQuarter(d)+' · '+name+' · '+desc);
   }
 }
 box.append(map);panel.append(box,info);
 for(const ev of ['pointerover','click'])box.addEventListener(ev,e=>inspect(e.target.closest('td')));
 box.addEventListener('pointerleave',()=>inspect(rows.rows[0].cells[dates.length]));
 box.tabIndex=0;box.setAttribute('role','region');box.setAttribute('aria-label','抱团广度热图');
 box.addEventListener('keydown',e=>{
   const dir={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[e.key];
   if(!dir)return;
   e.preventDefault();
   const cell=rows.rows[active.parentNode.sectionRowIndex+dir[0]]?.cells[active.cellIndex+dir[1]];
   if(cell?.tagName==='TD'){inspect(cell);cell.scrollIntoView({block:'nearest',inline:'nearest'})}
 });
 inspect(rows.rows[0].cells[dates.length]);
 const align=()=>{
   const available=box.clientWidth-74;
   const cols=Math.max(1,Math.min(dates.length,Math.floor(available/62)));
   map.style.setProperty('--quarter-width',(available/cols-1)+'px');
   box.scrollLeft=box.scrollWidth;
 };
 align();
 const resize=new ResizeObserver(()=>box.isConnected?align():resize.disconnect());
 resize.observe(box);
 panel.insertAdjacentHTML('beforeend','<p class="note">同一只基金持有多只主题股只算一次。0 表示没有代表股进入前十，不等于没有持仓。新能源包括光伏、锂电链及部分整车和风电股；AI 算力包括芯片、服务器和光通信代表股，与半导体有交集。各行不能相加。</p>');
}
function pfReadout(items){
 const strip=document.createElement('dl');strip.className='pf-readout';root.append(strip);
 for(const [label,value,note] of items){
   const box=document.createElement('div');
   box.innerHTML='<dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd><small>'+esc(note)+'</small>';
   strip.append(box);
 }
}
function pfCrowding(book,dates){
 const d=last(dates),cur=book[d],prior=book[dates.at(-2)],year=book[dates.at(-5)];
 const names=keys(cur.themes),shown=['白酒','光伏','新能源','AI 算力','半导体','医药医疗'];
 const history=dates.filter(q=>book[q]),num=v=>fmt(v,0);
 const ranked=names.slice().sort((a,b)=>cur.themes[b].rate-cur.themes[a].rate||cur.themes[b].weight-cur.themes[a].weight);
 const top=ranked[0],wide=cur.themes[top],sharedPeak=history.reduce((a,b)=>book[a].shared>=book[b].shared?a:b);
 const delta=(k,old,field='weight')=>old?cur.themes[k][field]-old.themes[k][field]:null;
 chapter(2,'主动权益基金抱团趋势',pfQuarter(d)+' · iFinD 全市场筛选 · 同一组合只计一次');
 pfReadout([
   ['纳入计算',num(cur.n)+' 只',num(cur.raw)+' 个份额代码合并去重'],
   ['参与最广 · '+top,fmt(wide.rate)+'%',num(wide.count)+' 只基金重仓'],
   ['两只基金平均重合',fmt(cur.shared)+' 只',prior?'上季 '+fmt(prior.shared)+' 只':'按重仓证券代码匹配'],
   ['前十大平均占净值',fmt(cur.concentration)+'%',prior?'上季 '+fmt(prior.concentration)+'%':num(cur.assets)+' 只不同证券']
 ]);
 const take=document.createElement('dl');take.className='pf-take';root.append(take);
 const explain=(name,text)=>take.insertAdjacentHTML('beforeend','<dt>'+esc(name)+'</dt><dd>'+esc(text)+'</dd>');
 if(prior){
   const shift=cur.shared-prior.shared;
   const direction=Math.abs(shift)<.005?'基本不变':shift>0?'增加':'减少';
   const both=sign=>ranked.filter(k=>sign*delta(k,prior,'rate')>=.005&&sign*delta(k,prior)>=.005);
   explain('环比','基金之间的共同重仓股'+direction+'。'+[[-1,'下降'],[1,'上升']].map(([sign,text])=>{
     const groups=both(sign);return groups.length?groups.join('、')+'的参与率和权重同步'+text+'。':'';
   }).join(''));
   const ai=cur.themes['AI 算力'];
   if(ai.count||prior.themes['AI 算力'].count)explain('AI 算力','重仓参与率从 '+fmt(prior.themes['AI 算力'].rate)+'% 变为 '+fmt(ai.rate)+'%。两季都披露的 '+num(cur.common)+' 只基金中，'+num(ai.enter)+' 只新进、'+num(ai.leave)+' 只退出，平均权重变动 '+sg(ai.sameDelta)+' 个百分点。');
 }
 if(year){
   const order=shown.slice().sort((a,b)=>delta(b,year)-delta(a,year));
   explain('同比','与 '+pfQuarter(dates.at(-5))+' 相比，'+[order[0],last(order)].map(k=>k+'平均权重从 '+fmt(year.themes[k].weight)+'% 变为 '+fmt(cur.themes[k].weight)+'%').join('，')+'。');
 }
 explain('范围','普通股票、偏股混合、灵活配置、股债平衡四类，按当季可用重仓明细统计。按现有分类回溯，历史清盘及转型产品可能缺失，存在幸存者偏差。');
 const colors=['#a34448','#d48218','#137d85','#365cc4','#8655a4','#347647'];
 plot('哪些板块占了更多仓位','重仓市值占基金净值 · 等权平均',{
   xAxis:pfAxis(dates),yAxis:axis('%'),
   legend:{type:'plain',top:0,left:0,itemWidth:14,textStyle:{fontSize:11}},
   grid:{left:8,right:30,top:68,bottom:12,containLabel:true},
   series:shown.map((name,i)=>line(name,dates.map(q=>book[q]?.themes[name].weight??null),colors[i],{
     showSymbol:true,symbol:'circle',symbolSize:dates.length>14?4:7,
     emphasis:{focus:'series'},tooltip:{valueFormatter:x=>ok(x)?fmt(x)+'%':'缺报'}
   }))
 },'先加总每只基金重仓股中该主题占净值的比例，再对当季纳入的基金等权平均。主题未进重仓名单按零计，整只基金缺报则不参与。按当前申万行业和代表股回看，AI 算力为 16 只代表股，并非完整产业链。',298);
 pfBreadth(book,dates,names);
 const rows=ranked.map(k=>{
   const t=cur.themes[k],peak=history.reduce((a,b)=>book[a].themes[k].weight>=book[b].themes[k].weight?a:b);
   const high=book[peak].themes[k].weight;
   return [k,t.count,t.rate,delta(k,prior,'rate'),t.weight,delta(k,prior),delta(k,year),high?fmt(high)+'% · '+pfQuarter(peak):'未进入'];
 });
 table('参与广度与配置权重',['主题','重仓基金数','参与率（%）','参与率环比','平均权重（%）','权重环比','权重同比','最高权重 · 首次出现'],rows,
   ['','int','','sign','','sign','sign']).classList.add('pf-themes');
 const evidence=table('同一批基金的重仓变化',['主题','新进 / 退出','持续升 / 降','权重环比','本季重仓基金数居前的股票（只数）'],ranked.map(k=>{
   const t=cur.themes[k];
   return [k,prior?num(t.enter)+' / '+num(t.leave):null,prior?num(t.up)+' / '+num(t.down):null,prior?t.sameDelta:null,t.leaders.map(r=>r[1]+' '+num(r[2])).join('、')||'未进前十'];
 }),['','','','sign']);
 evidence.classList.add('pf-themes','pf-members');
 evidence.insertAdjacentHTML('beforeend','<p class="note">'+(prior?'相邻两季共同披露 '+num(cur.common)+' 只。':'首季无环比。')+'参与率和权重的变化单位均为百分点。进出指是否进入重仓名单，升降统计连续重仓中权重上升和下降的基金数，不代表实际净买卖。股票后的数字是本季全部纳入基金中重仓该股的只数。</p>');
 plot('基金之间持有多少相同股票','每对基金平均重合数 · 不限主题',{
   legend:{show:false},grid:{left:8,right:30,top:38,bottom:10,containLabel:true},
   xAxis:pfAxis(dates),yAxis:axis('只'),
   series:[line('平均共同重仓',dates.map(q=>book[q]?.shared??null),'#42639f',{showSymbol:true,areaStyle:{opacity:.09},symbolSize:5})]
 },'本季平均 '+fmt(cur.shared)+' 只'+(prior?'，上季 '+fmt(prior.shared)+' 只':'')+(year?'，去年同期 '+fmt(year.shared)+' 只':'')+'。截至本季，区间最高为 '+pfQuarter(sharedPeak)+' 的 '+fmt(book[sharedPeak].shared)+' 只。按不同基金两两比较，只统计相同证券代码，A 股与港股分开计。',202);
 const coverage=table('四类基金的逐季覆盖',['季度','纳入','候选','覆盖率（%）','普通股票','偏股混合','灵活配置','股债平衡','仅名录','缺重仓','冲突剔除','成立日存疑','净值未对齐'],
   history.slice().reverse().map(q=>{
     const p=book[q];return [pfQuarter(q),p.n,p.total,100*p.n/p.total,...p.types,p.catalogOnly,p.missing,p.conflicts,p.identity,p.navRisk];
   }),['','int','int','',...Array(9).fill('int')]);
 coverage.classList.add('pf-market','pf-list');
 coverage.insertAdjacentHTML('beforeend','<p class="note">候选为当季有记录或名录显示已成立的基金组合，并非历史存续总数。仅名录、缺重仓和无法解决的份额冲突不参与计算。成立日存疑和净值未对齐保留接口的当季原始权重。并列及两地上市可能使披露条数不同于十条。</p>');
 if(cur.identity){
   const sensitivity=table('成立日期核对前后',['主题','全部纳入（%）','排除存疑后（%）','差异（百分点）'],ranked.map(k=>{
     const t=cur.themes[k];return [k,t.weight,t.filtered,t.filtered-t.weight];
   }),['','','','sign']);
   sensitivity.insertAdjacentHTML('beforeend','<p class="note">排除 '+num(cur.identity)+' 只份额成立日期缺失或均晚于当季的基金后，剩余 '+num(cur.n-cur.identity)+' 只。这里只比较重仓权重。</p>');
 }
}
const pfIndexURL=document.currentScript.dataset.fundsSrc;
const pfTypes=['普通股票','偏股混合','灵活配置','股债平衡'];
const pfLoads=new Map();
function pfScript(url){
 if(!pfLoads.has(url))pfLoads.set(url,new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src=url;script.onload=resolve;script.onerror=()=>{pfLoads.delete(url);reject(new Error('季报目录加载失败'))};
   document.head.append(script);
 }));
 return pfLoads.get(url);
}
function pfFilters(label,placeholder,facets=[]){
 const filters=document.createElement('div');filters.className='pf-filters';
 const input=document.createElement('input');input.type='search';input.placeholder=placeholder;
 input.setAttribute('aria-label',label);filters.append(input);
 for(const [title,options] of facets){
   const s=document.createElement('select');s.setAttribute('aria-label',title);
   for(const [i,x] of options.entries())s.add(new Option(x,String(i)));
   filters.append(s);
 }
 root.append(filters);
 return filters;
}
function pfResults(filters,build,match){
 const anchor=document.createElement('div');filters.after(anchor);
 const update=()=>{
   const query=filters.firstElementChild.value.trim().toLowerCase();
   const list=build(query,...Array.from(filters.querySelectorAll('select'),s=>Number(s.value)));
   if(!list){anchor.textContent='没有匹配的记录。';return}
   anchor.replaceChildren(list);
   if(match)match(list);
 };
 filters.oninput=update;update();return update;
}
function pfDirectory(d,index,positions){
 const book=D.publicFundMarket,p=index.days[d],metrics=book[d];
 const ds=sorted(book).reverse(),prev=index.days[ds[ds.indexOf(d)+1]];
 const meta=index.meta,stockByCode=new Map(p.stocks.map(r=>[r[0],r]));
 const stockName=s=>stockByCode.get(s)?.[1]||s;
 const notices=new Map(p.funds.map(r=>[r[0],r]));
 const link=code=>{
   if(!code)return '';
   const ref=notices.get(code)?.[4];
   return ref?'https://notice.10jqka.com.cn/api/pdf/'+ref+'.pdf':'https://fundf10.eastmoney.com/jjgg_'+code+'_3.html';
 };
 const number=x=>fmt(x,0);
 const originalCount=p.funds.filter(r=>r[4]).length;
 const fundRow=r=>{
   const [code,alt,status,pub,uid]=r,[name,manager,kind]=meta[code];
   return [name,code,uid?'季报原文':'公告目录',pub||null,manager,pfTypes[kind],['已纳入','仅名录','缺重仓','待核对'][status],alt.replaceAll(',',' / ')||''];
 };
 const jump=(parent,kind,open)=>{
   parent.addEventListener('click',e=>{
     const a=e.target.closest('a[href^="#publicFunds/'+kind+'/"]');
     if(!a)return;
     e.preventDefault();open(a.hash.split('/').at(-1));
   });
 };
 chapter(3,'基金目录',pfQuarter(d)+' · '+number(originalCount)+' 份可查原文',select('pfQuarter','目录报告期',ds,d));
 const intro=document.createElement('p');intro.className='note pf-directory-note';
 intro.textContent='全部 '+number(metrics.total)+' 只候选基金，'+number(metrics.n)+' 只纳入抱团统计。原文链接来自同花顺公开公告，未匹配的保留定期报告目录。'+(local?'本机持仓取自 iFinD。':'官网只展示公开目录与跨基金汇总。');
 root.append(intro);
 const filters=pfFilters('搜索基金','基金代码、份额代码、简称或管理人',[
  ['基金类别',['全部类型',...pfTypes]],['披露状态',['全部基金','已纳入统计','未纳入统计','有季报原文','仅公告目录']]
 ]);
 const showFund=code=>{
   const v=positions?.[code];
   if(!v)return;
   state.pfSelected=code;
   detail.hidden=false;
   const [contract,held,old,nav]=v,byCode=new Map(held.map(r=>[r[0],r]));
   const exit=old?keys(old).filter(s=>!byCode.has(s)):[];
   const rows=held.map(([s,bp,cents])=>[stockName(s),s,cents/1e10,bp/100,old?.[s]!=null?old[s]/100:null,
     old?.[s]!=null?(bp-old[s])/100:null,!old?'无上季对照':old[s]!=null?'持续重仓':'新进重仓']);
   for(const s of exit)rows.push([stockName(s),s,null,null,old[s]/100,null,'退出重仓']);
   const grid=table('当季重仓与上季变化',['股票','代码','市值（亿元）','占净值（%）','上季（%）','变化（百分点）','状态'],rows,
     ['','','','','','sign'],(r,j)=>j===0&&stockByCode.has(r[1])?'#publicFunds/stock/'+r[1]:null);
   grid.classList.add('pf-market');
   jump(grid,'stock',s=>showStock(s,true));
   const audit=D.publicFundDetail?.[d]?.[code],info=document.createElement('div');
   info.className='pf-detail';
   info.innerHTML='<strong>'+esc(contract)+' · '+code+'</strong><a rel="noopener" target="_blank" href="'+link(code)+'">'+(notices.get(code)[4]?'季报原文':'公告目录')+'</a>'+
     (audit?'<a target="_blank" rel="noopener" href="../batches/public_fund_quarters/'+d+'/'+code+'.pdf#page='+audit.rows[0].page+'">本机原文 · 第 '+audit.rows[0].page+' 页</a>':'')+
     '<p>重仓合计 '+fmt(sum(held.map(r=>r[2]))/1e10)+' 亿元，占净值 '+fmt(sum(held.map(r=>r[1]))/100)+'%'+(nav?'，组合净值 '+fmt(nav/1e10)+' 亿元':'')+'。新进和退出仅指重仓名单变化。</p>';
   detail.replaceChildren(info,grid);
 };
 const detail=document.createElement('div');
 pfResults(filters,(q,type,scope)=>{
   const selected=p.funds.filter(([code,alt,status,pub,uid])=>{
     const [name,manager,kind]=meta[code];
     return (!q||[code,alt,name,manager,positions?.[code]?.[0]].some(v=>v?.toLowerCase().includes(q)))&&
       (!type||type===kind+1)&&[true,!status,!!status,!!uid,!uid][scope];
   });
   if(positions){
     const active=selected.find(r=>r[0]===state.pfSelected&&!r[2])||selected.find(r=>!r[2]);
     detail.hidden=!active;
     if(active&&(!detail.firstChild||active[0]!==state.pfSelected))showFund(active[0]);
   }
   if(!selected.length)return null;
   const rows=selected.map(fundRow);
   const el=table('全市场基金目录',['基金','代表代码','公开报告','公告日','管理人','类别','重仓数据','其他份额代码'],rows,[],
      (r,j)=>j===2?link(r[1]):j===0&&positions?.[r[1]]?'#publicFunds/fund/'+r[1]:null,30);
   el.classList.add('pf-list','pf-market','pf-directory');return el;
 },el=>jump(el,'fund',code=>{showFund(code);detail.scrollIntoView({block:'start'})}));
 if(positions)root.append(detail);
 chapter(4,'全市场重仓变化',number(metrics.assets)+' 只证券 · 名单进出仅比较连续披露的基金');
 const comparable=!!metrics.common;
 const entries=sum(p.stocks.map(r=>r[4]||0)),exits=sum(p.stocks.map(r=>r[5]||0)),stays=sum(p.stocks.map(r=>r[6]||0));
 pfReadout([
   ['重仓市值合计',fmt(p.amount)+' 亿',number(metrics.n)+' 只独立基金'],
   ['两季可比基金',comparable?number(metrics.common)+' 只':'无对照',prev?'相邻两季均有重仓表':'区间首季'],
   ['新进 / 退出',comparable?number(entries)+' / '+number(exits):'无对照','基金与股票组合计数'],
   ['席位延续率',comparable&&stays+exits?fmt(100*stays/(stays+exits))+'%':'无对照',comparable?number(stays)+' 个重仓席位延续':'区间首季']
 ]);
 const topStocks=p.stocks.slice().sort((a,b)=>b[3]-a[3]).slice(0,8).reverse();
 const quarters=sorted(book).filter(day=>day<=d);
 const sizes=plot('重仓市值前八','亿元',{
   legend:{show:false},grid:{left:4,right:76,top:12,bottom:18,containLabel:true},
   xAxis:axis(''),yAxis:{type:'category',data:topStocks.map(s=>s[1])},
   series:[{...bar('重仓市值',topStocks.map(s=>s[3]),'#4666ac'),label:{show:true,position:'right',formatter:o=>fmt(o.value)}}]
 },'仅加总进入当季基金重仓名单的持仓市值。',248);
 const trend=plot('单只基金的重仓占比','占基金净值 · 等权平均',{
   legend:{show:false},grid:{left:8,right:26,top:34,bottom:18,containLabel:true},
   xAxis:pfAxis(quarters),yAxis:axis('%'),
   series:[line('重仓占净值',quarters.map(q=>book[q].concentration),'#42639f',{showSymbol:true,symbolSize:5})]
 },'每季按有重仓明细的独立基金计算，不限固定名单。',248);
 const duo=document.createElement('div');duo.className='pf-plots';
 const panel=sizes.getDom().parentElement;panel.before(duo);duo.append(panel,trend.getDom().parentElement);sizes.resize();trend.resize();
 const holders=document.createElement('div');
 const stockFilters=pfFilters('搜索重仓股','股票代码或简称',[['重仓变化',['本季重仓股','新进多于退出','退出多于新进','本季已无重仓','含上季退出']]]);
 pfResults(stockFilters,(q,scope)=>{
   const rows=p.stocks.filter(([code,name,n,v,j,l])=>(code+name).toLowerCase().includes(q)&&[n>0,j>l,l>j,!n,true][scope])
    .map(([code,name,n,v,j,l,s])=>[name,code,n,100*n/metrics.n,v,j==null?null:j-l,j,l,s]);
   if(positions){
     const first=rows.find(r=>r[2]);
     holders.hidden=!first;
     if(first)showStock(first[1],false);
   }
   if(!rows.length)return null;
   const el=table('全部重仓股与名单进出',['股票','代码','基金数','参与率（%）','市值（亿元）','净变化','新进','退出','持续'],rows,
      ['','','int','','','sign','int','int','int'],(r,j)=>j===0&&positions&&r[2]?'#publicFunds/stock/'+r[1]:null,30);
   el.classList.add('pf-market','pf-list');return el;
 },el=>jump(el,'stock',s=>showStock(s,true)));
 function showStock(s,scroll){
   holders.hidden=false;
   const selected=[];
   for(const [code,[,held]] of Object.entries(positions)){
     const i=held.findIndex(r=>r[0]===s);
     if(i>=0)selected.push([meta[code][0],code,i+1,held[i][2]/1e10,held[i][1]/100,notices.get(code)[4]?'季报原文':'公告目录']);
   }
   const grid=table(stockName(s)+' · 重仓基金',['基金','代码','按市值排序','重仓市值（亿元）','占净值（%）','公开报告'],
     selected.sort((a,b)=>b[3]-a[3]),['','','int'],(r,j)=>j===0?'#publicFunds/fund/'+r[1]:j===5?link(r[1]):null,30);
   grid.classList.add('pf-market','pf-list','pf-directory');
   jump(grid,'fund',code=>{showFund(code);detail.scrollIntoView({block:'start'})});
   holders.replaceChildren(grid);
   if(scroll)holders.scrollIntoView({block:'start'});
 }
 if(positions)root.append(holders);
 signal('基金数和市值按当季全部纳入组合统计。新进、退出和持续只比较两季都有数据的基金，不能直接当作交易量。');
 chapter(5,'重仓行业分布','按重仓证券市值 · 非全部持股');
 const prior=new Map(prev?.industries.map(r=>[r[0],r[3]])||[]);
 table('全部样本 · 行业重仓市值与占比变化',['行业','覆盖基金数','市值（亿元）','占重仓市值（%）','上季占比（%）','变化（百分点）'],
    p.industries.map(([name,n,v,rate])=>[name,n,v,rate,prior.get(name)??null,prior.has(name)?rate-prior.get(name):null]),
    ['','int','','','','sign']).classList.add('pf-market','pf-list');
 signal('境内股票按 2026-12-10 申万一级分类回看，港股及未匹配的证券单列。各行业的基金数有交集，不可相加。');
}
function studyPair(a,b){
 const band=document.createElement('div');band.className='study-pair';
 const panel=a.getDom().parentElement;panel.before(band);band.append(panel,b.getDom().parentElement);
 a.resize();b.resize();
}
function studyNotes(rows){
 const box=document.createElement('dl');box.className='pf-take study-notes';root.append(box);
 for(const [k,v] of rows)box.insertAdjacentHTML('beforeend','<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>');
}
function fundStudy(day,dates){
 const data=D.institutionStudy,x=data?.[day],p=data?.[dates.at(-2)];
 chapter(1,'抱团是在加深，还是松动？',pfQuarter(day)+' · 持仓、业绩与申赎交叉验证');
 if(!x){signal('当季的持仓分析尚未完成，以下仅显示已有的重仓统计。');return}
 const change=k=>p?'环比 '+sg(x[k]-p[k])+' 个百分点':'首次观察';
 const series=(k,name,c)=>line(name,dates.map(t=>data[t]?.[k]??null),c,{showSymbol:dates.length<5});
 const sectors=x.sectors.slice().sort((a,b)=>b[1]-a[1]),best=x.buckets.at(-1),worst=x.buckets[0];
 const signs=p?['cr50','cr100','gini'].map(k=>Math.sign(x[k]-p[k])):[];
 const verdict=p?(signs.every(v=>v<0)?'重仓股集中度回落':signs.every(v=>v>0)?'重仓股集中度上升':'集中度指标出现分歧'):'重仓分布基线';
 const rank=100*dates.filter(q=>data[q]?.cr50<=x.cr50).length/dates.filter(q=>data[q]).length;
 signal(verdict+'。前 50 大重仓股占比'+(p?'从 '+fmt(p.cr50)+'% 变为 ':'为 ')+fmt(x.cr50)+'%，处于可见历史的 '+fmt(rank)+'% 分位。'+(p&&ok(best[5])?'上季收益前 10% 的基金，本季平均收益 '+sg(best[5])+'%；上季后 10% 为 '+sg(worst[5])+'%。':''));
 pfReadout([
  ['股票仓位',fmt(x.equity)+'%',change('equity')+' · '+fmt(x.equityN,0)+' 只'],
  ['连续四季重仓同一行业',ok(x.steady)?fmt(x.steady)+'%':'未满四季',ok(x.steady)?fmt(x.persisting,0)+' / '+fmt(x.steadyN,0)+' 只 · 按规模加权':'以连续披露为准'],
  ['季度收益中位数',sg(x.median)+'%',fmt(x.positive)+'% 取得正收益'],
  ['净申购估算',ok(x.flow)?sg(x.flow)+' 亿':'覆盖不足',fmt(x.available,0)+' / '+fmt(x.n,0)+' 只 · 不含发行募集']
 ]);
 studyPair(
  plot('全市场重仓股集中度','占全部重仓市值 · %',{xAxis:pfAxis(dates),yAxis:axis('%',true),series:[series('cr50','前 50 大','#34549b'),series('cr100','前 100 大','#dc802c'),series('gini','基尼 × 100','#86548e')]},
   '先合并相同股票，再按市值排序。基尼越高，分布越不均；仅比较当季出现的股票。',250),
  plot('仓位与持续重仓','占样本净值 · %',{xAxis:pfAxis(dates),yAxis:axis('%'),series:[series('equity','股票仓位','#34549b'),series('steady','连续四季重仓','#b84d53')]},
   '同一行业进入前十的市值达到整只基金股票市值的 20% 才算重仓。连续四季达标，按本季净值计一次。',250)
 );
 if(p&&x.repriced){
  const order=sectors.filter(v=>ok(v[14])).sort((a,b)=>b[14]-a[14]);
  const low=last(order),high=order[0];
  studyNotes([['行业迁移',high[0]+'高于不调仓参照 '+fmt(high[14])+' 个百分点，'+low[0]+'低于参照 '+fmt(-low[14])+' 个百分点。上季重仓'+low[0]+'、本季不再达标的有 '+low[4]+' 只。'],
   ['价格影响',low[0]+'上季占 '+fmt(low[11])+'%，按个股涨跌重估后为 '+fmt(low[12])+'%，实际为 '+fmt(low[13])+'%。差额还受申赎、前十名次和样本规模影响，不能直接当作买卖额。']]);
  const pick=order.slice(0,5).concat(order.slice(-5)).reverse();
  plot('哪些行业超出股价变动的解释','实际权重减去不调仓权重 · 百分点',{
   yAxis:{type:'category',data:pick.map(a=>a[0]),axisTick:{show:false}},xAxis:axis('百分点'),
   grid:{left:6,right:51,top:22,bottom:12,containLabel:true},legend:{show:false},
   series:[{...bar('权重差',pick.map(r=>({value:r[14],label:{show:true,position:r[14]>=0?'right':'left',formatter:sg(r[14])}}))),barMaxWidth:13}]
  },'两季可比 '+fmt(x.common,0)+' 只。仅计有申万分类和区间收益的境内重仓股，覆盖上季已分类重仓市值 '+fmt(x.repriced)+'%。三列分母分别为上期、重估、当期对应股票池的市值。',332);
  table('可比基金 · 剔除股价变动后的行业配置',['申万一级','上季（%）','不调仓（%）','本季（%）','超出涨跌影响（百分点）'],order.map(r=>[r[0],...r.slice(11)]),['','','','','sign'],null,8);
 }
 table('重仓门槛与去向',['行业','达标基金','占比（%）','新达标','不再达标','退出后新达标行业 · 只','同时重仓 · 只','上季重仓者本季收益（%）','收益样本','本季重仓者净申购（亿）','申赎样本'],
   sectors.map(a=>[...a.slice(0,5),a[5]||'无记录',a[6]||'无记录',...a.slice(7,11)]),['','int','','int','int','','','sign','int','sign','int'],null,8);
 signal('前十大重仓只能识别部分达到门槛的基金。进出仅比较连续披露者；去向、共同重仓各取前两项，可重叠。申赎是持有该行业的基金所获资金，不等于行业净买入。');
 const bins=x.buckets.map(a=>'P'+a[0]);
 studyPair(
  plot('上季赢家本季还领先吗','本季平均收益 · %',{xAxis:dateAxis(bins),yAxis:axis('%'),
   series:[bar('按本季排名',x.buckets.map(a=>a[2]),'#94aadc'),...(p?[line('按上季排名',x.buckets.map(a=>a[5]),'#c3522c',{showSymbol:true,symbolSize:6})]:[])]},
   'P1 是最弱一成，P10 是最强一成。橙线按上季分组，跟踪同组基金本季表现；柱形按本季重新分组。',245),
  plot('资金追逐哪些业绩组','本季净申购估算 · 亿元',{xAxis:dateAxis(bins),yAxis:axis('亿元'),
    series:[bar('本季分组',x.buckets.map(a=>a[3]))],graphic:ok(x.flow)?[]:[{type:'text',left:'center',top:'middle',style:{text:'申赎覆盖不足 80%，不作估算'}}]},
   '各份额单季申购减赎回，乘季末单位净值后合并。按当季业绩分组，不含收益缺失者。不是实际成交现金。',245)
 );
 table('业绩分组与反转',['分组','本季只数','本季均值（%）','净申购（亿）','申赎样本','上季该组本季均值（%）','跨季样本','进本季前 20%（只）'],
   x.buckets.slice().reverse().map(a=>['P'+a[0],...a.slice(1,7),a[6]?a[7]:null]),['','int','sign','sign','int','sign','int','int']);
 table('主动权益四类基金',['类型','组合数','规模（亿）','股票仓位（%）','平均收益（%）','净申购（亿）','申赎样本'],x.types,['','int','','','sign','sign','int']);
 if(p){
  plot('规模缩水等于赎回吗？','规模变化与渠道申赎 · 亿元',{
   xAxis:pfAxis(dates),yAxis:axis('亿元'),series:[
    bar('样本净值总额变化',dates.map((t,i)=>i&&data[t]&&data[dates[i-1]]?data[t].assets-data[dates[i-1]].assets:null),'#9aafd6'),
    series('flow','净申购估算','#ba4e32')
   ]},'规模变化按各季仓位可核组合计算，包含涨跌、新发和样本进出。净申购只用申赎字段齐全的组合，覆盖不足 80% 留空。二者不能直接相减推算投资收益。',255);
 }
 table('从主板到成长板块',['板块','上季重仓占比（%）','本季重仓占比（%）','变化（百分点）'],
   ['主板','创业板','科创板','境外及其他'].map(k=>[k,p?.boards[k],x.boards[k],p?x.boards[k]-p.boards[k]:null]),['','','','sign']);
 const trail=dates.map(t=>[pfQuarter(t),...['cr50','cr100','gini','equity','steady','median','flow','available'].map(k=>data[t]?.[k])]);
 table('季度回溯',['季度','前 50（%）','前 100（%）','基尼 × 100','股票仓位（%）','连续重仓（%）','收益中位（%）','净申购（亿）','申赎覆盖（只）'],trail.reverse(),['','','','','','','sign','sign','int'],null,5);
 signal('覆盖 '+fmt(x.n,0)+' 只组合，收益按同一代表份额两季末复权净值计算，覆盖 '+fmt(x.perfN,0)+' 只。四类统计限仓位可核样本；净值缺失或偏离超过 1% 时用股票市值与仓位反推。行业按现有申万分类回溯，可能遗漏退市、清盘或转型产品。');
}

function privateEnvironment(){
 const cutoff=selectedDate()||D.asof;
 const dates=sorted(D.market).filter(t=>t<=cutoff&&t<=D.asof&&ok(D.market[t][2])&&D.curve['000905.SH']?.[t]?.length&&D.curve['000852.SH']?.[t]?.length);
 if(!dates.length)return;
 const months=[...new Set(dates.map(t=>t.slice(0,7)))];
 const monthly=months.map(m=>{
   const days=dates.filter(t=>t.startsWith(m)),mean=arr=>sum(arr)/arr.length;
   const b=code=>mean(days.map(t=>D.curve[code][t][0][2]));
   return [m,days.length,mean(days.map(t=>D.market[t][2])),b('000905.SH'),b('000852.SH')];
 });
 const r=last(monthly);
 chapter(1,'证券私募策略环境','截至 '+last(dates)+' · 仅统计三项同时可用的交易日');
 signal(r[0]+' 日均上涨家数占比 '+fmt(r[2])+'%，IC 和 IM 近月平均基差率分别为 '+sg(r[3])+'%、'+sg(r[4])+'%。贴水越深，卖出期指对冲时的收敛成本通常越高。');
 plot('选股环境与对冲压力','月均 · 非策略净值',{xAxis:dateAxis(months),yAxis:[axis('宽度 %'),axis('基差率 %')],
  grid:{left:8,right:15,top:70,bottom:18,containLabel:true},
  series:[bar('上涨占比',monthly.map(x=>x[2]),'#acc1df'),...['IC','IM'].map((k,i)=>line(k+' 近月',monthly.map(x=>x[3+i]),i?'#bf6425':'#34549b',{yAxisIndex:1,showSymbol:true}))]},
  '近月基差率＝期货收盘价相对现货指数的溢折价，非年化。换月可能产生跳点。市场宽度不能代替私募胜率，月内数据不外推。',274);
 table('策略环境月度对照',['月份','共同交易日','上涨占比（%）','IC 近月（%）','IM 近月（%）'],monthly.reverse(),['','int','','sign','sign']);
}
views.indexReview=()=>{
 const b=D.indexReview;
 if(!b){head('指数调样','暂无已核对的调样公告。');return}
 const names=keys(b.indices),events=b.events,groups=new Map(),date=b.asof,reviewDay=selectedDate();
 if(reviewDay&&reviewDay<b.notice){
  head('指数调样','截至 '+reviewDay+'，这一轮调样名单尚未公告。');
  return
 }
 if(reviewDay&&reviewDay<date){
  const scope=select('noticeIndex','公告指数',['全部指数',...names],'全部指数');
  const rows=events.filter(r=>state.noticeIndex==='全部指数'||r[0]===state.noticeIndex).map(r=>r.slice(0,4));
  head('指数调样','名单公告 '+b.notice+' · 收盘切换 '+b.close+' · 新样本交易 '+b.effective,scope);
  signal('公告调入 '+rows.filter(x=>x[3]==='调入').length+' 条、调出 '+rows.filter(x=>x[3]==='调出').length+' 条。回看时点尚无配套的 ETF 规模和价格估算。');
  table('已公告调整名单',['指数','证券代码','名称','方向'],rows,[],null,40);
  return
 }
 const urls={'上交所':'https://www.sse.com.cn/market/sseindex/diclosure/c/c_20261127_10839235.shtml','深交所':'https://www.szse.cn/disclosure/notice/t20261127_624123.html','中证':'https://oss-ch.csindex.com.cn/notice/20261127153013-附件：部分指数样本调整名单.pdf'};
 for(const r of events){
  if(!groups.has(r[1]))groups.set(r[1],[]);
  groups.get(r[1]).push(r);
 }
 const net=Array.from(groups,([code,a])=>{
   const buy=a.filter(r=>r[3]==='调入'),sell=a.filter(r=>r[3]==='调出');
   const flow=arr=>sum(arr.map(r=>r[5])),total=flow(a),v=a.find(r=>ok(r[6]));
   return [a[0][2],code,total,v?total*v[6]/Math.abs(v[5]):null,flow(buy),flow(sell),buy.map(r=>r[0]).join('、')||'无',sell.map(r=>r[0]).join('、')||'无'];
 }).sort((a,b)=>Math.abs(b[2])-Math.abs(a[2]));
 const rank=net.slice().sort((a,b)=>b[2]-a[2]),inc=rank[0],out=last(rank);
 const clean=x=>String(x).toLowerCase();
 const today=reviewDay||new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
 head('指数调样','ETF 资金 · '+names.length+' 个指数 · '+fmt(sum(names.map(n=>b.indices[n][2])),0)+' 只被动股票 ETF · 估算基准 '+date);
 const when=document.createElement('ol');when.className='review-dates';root.append(when);
 for(const [d,label,sub] of [[b.notice,'名单公告','中证、上交所、深交所'],[b.close,'收盘切换','上证及中证系列收市后生效'],[b.effective,'新样本交易','深市实施 · 按新名单交易']]){
  const current=d<=today&&(d===b.effective||today<(d===b.close?b.effective:b.close));
  when.insertAdjacentHTML('beforeend','<li'+(current?' class="current"':'')+'><strong>'+d+'</strong><b>'+label+'</b><small>'+sub+'</small></li>');
 }
 signal('公告调入 '+events.filter(x=>x[3]==='调入').length+' 条、调出 '+events.filter(x=>x[3]==='调出').length+' 条，涉及 '+groups.size+' 只股票。合并指数后，估算净调入最大为'+inc[0]+'（'+sg(inc[2])+' 亿元），净调出最大为'+out[0]+'（'+sg(out[2])+' 亿元）。');
 chapter(1,'已公告 · 资金影响','正值为调入需求，负值为调出供给 · 估算，不是实际资金流');
 const extremes=rank.slice(0,6).concat(rank.slice(-6)).reverse();
 const summary=names.map(n=>{
  const v=events.filter(r=>r[0]===n),[code,source,num,initial,size]=b.indices[n];
  return [n,code,v.length/2,num,initial,size,sum(v.filter(r=>r[5]>0).map(r=>r[5])),sum(v.filter(r=>r[5]<0).map(r=>r[5])),source];
 }).sort((a,b)=>b[5]-a[5]);
 const horizontal=(title,subtitle,rows,series,note)=>plot(title,subtitle,{
    xAxis:axis('亿元'),yAxis:{type:'category',data:rows.map(r=>r[0]),axisTick:{show:false},axisLabel:{interval:0}},
    grid:{left:5,right:44,top:52,bottom:12,containLabel:true},series
 },note,372);
 const inv=summary.slice().reverse();
 studyPair(horizontal('调样需求分布','按跟踪规模排序',inv,[bar('调入',inv.map(r=>r[6]),red),bar('调出',inv.map(r=>r[7]),green)],
   '只统计进出名单，未计留存股再配，调入和调出不必相等。'),
  horizontal('跨指数净影响','个股两端各 6 只',extremes,[bar('合并需求',extremes.map(r=>({value:r[2],label:{show:true,position:'right',formatter:sg(r[2]),fontSize:10,color:'#243852'}})))],
   '先将同一股票在各指数中的需求相加。调出一个指数、调入另一个指数时，影响可能部分抵消。'));
 studyNotes([['估算口径','境内被动股票 ETF 份额 × 当日单位净值 × 新旧权重差。各按公告日和 '+date+' 的自由流通市值，在调整前后样本内分别归一化。'],
   ['偏差来源','不是官方权重。未复刻分档、限权、行业约束及现金仓位，未计增强、联接、场外和提前调仓；不能视为尾盘成交或价格预测。']]);
 table('指数规模与公告',['指数','指数代码','换入 / 换出各（只）','ETF 数','公告日规模（亿）','测算日规模（亿）','调入（亿）','调出（亿）','原公告'],summary,
  ['','','int','int','','','sign','sign'],(r,j)=>j===8?urls[r[8]]:null);
 chapter(2,'查个股 · 看跨指数抵消','每只股票只计一次 · 成交占比按近 20 个交易日日均成交额');
 const search=pfFilters('查调样股票','名称或六位代码',[['调样指数',['全部指数',...names]],['变动方向',['全部方向','调入','调出']]]);
 const anchor=document.createElement('div');search.after(anchor);
 function draw(){
  const q=clean(search.firstChild.value.trim()),[k,h]=[...search.querySelectorAll('select')].map(s=>+s.value);
  const match=events.filter(r=>(!k||r[0]===names[k-1])&&(!h||r[3]===['','调入','调出'][h])&&clean(r[1]+r[2]).includes(q)).sort((a,b)=>Math.abs(b[5])-Math.abs(a[5]));
  const codes=new Set(match.map(r=>r[1]));
  anchor.replaceChildren();
  if(!match.length){anchor.textContent='没有匹配的调样记录。';return}
  anchor.append(table('匹配股票 · 全部指数合并',['名称','代码','净需求（亿）','占日均成交（%）','调入（亿）','调出（亿）','调入指数','调出指数'],net.filter(r=>codes.has(r[1])),['','','sign','sign','sign','sign'],null,10));
  anchor.append(table('公告明细 · 逐指数估算',['指数','代码','名称','方向',b.notice.slice(5)+'（亿）',date.slice(5)+'（亿）','占日均成交（%）','估算权重（%）'],match,['','','','','sign','sign'],null,12));
 }
 search.oninput=draw;draw();
 chapter(3,'下次调样 · 规则预筛','科创50 看 2027 年 3 月，其他预筛指数看 6 月 · 不属于官方名单');
 signal('以本轮公告调整后的样本为基准，用截至 '+date+' 的滚动数据预筛。只列可复算的 '+keys(b.watch).length+' 个指数，最终审核期尚未结束。优先区是排名条件，不代表入选概率。');
 const batches=keys(b.watch).map(n=>{
   const v=b.watch[n],list=why=>v.rows.filter(r=>why.includes(r[4])).slice(0,4).map(r=>r[1]).join('、')||'暂无';
   return [n,n==='科创50'?'2027-03':'2027-06',v.inner,v.outer,list(['进入优先区']),list(['超保留线','流动性未过','样本池外'])];
 });
 table('优先关注名单',['指数','预计窗口','调入优先线','原样本保留线','调入前列 · 至多 4 只','可能调出 · 至多 4 只'],batches,['','','int','int']);
 const watch=keys(b.watch),filters=pfFilters('搜索候选股票','名称或六位代码',[['预筛指数',['全部指数',...watch]],['候选方向',['全部方向','候选调入','调出观察']]]);
 pfResults(filters,(q,k,h)=>{
  const rows=watch.flatMap(n=>b.watch[n].rows.map(r=>[n,...r.slice(0,4),b.watch[n][r[2]==='候选调入'?'inner':'outer'],r[4],r[5]]))
    .filter(r=>(!k||r[0]===watch[k-1])&&(!h||r[3]===['','候选调入','调出观察'][h])&&clean(r[1]+r[2]).includes(q));
  return rows.length?table('边界观察 · 每侧截取样本数的 10%',['指数','代码','名称','观察方向','池内排名','对应界线','筛选结果','排序值（亿或名次）'],rows,['','','','','int','int'],null,12):null;
 });
 studyNotes([['沪深300','过去一年日均成交额前 50%，老样本前 60%；再按日均总市值排序。科创板、创业板上市满一年，其余约一季。'],
  ['500 / 1000','排除上级指数样本及其调入优先候选、全市场日均市值前 300。成交额前 80%，老样本前 90%，再按年日均市值排序。三者优先线 / 保留线为样本数的 80% / 120%。'],
  ['上证系列','科创50 以满一年或市值前五且超过三个月为近似样本，保留原成份参评，剔除成交额后 10%，按年日均市值排序。上证50 在上证180 新样本内，以年日均市值、成交额平均名次近似综合排名。'],
  ['深市指数','深证成指、深证100、创业板指按半年成交额剔除后 10%，按半年日均总市值排序；创业板50 从创业板指中按半年日均成交额排序。界线为 70% / 130%。'],
  ['观察边界','筛除 ST，上市期限推至 2027 年 4 月底（科创50 至 1 月底）。市值、成交额仍用当前滚动值；未完整纳入 ESG、合规、盈利、行业代表性、临时调整及停牌审核。保留区内不视为预计调出。']]);
};

views.publicFunds=()=>{
 const market=D.publicFundMarket||{},ds=sorted(market).reverse();
 if(!ds.length){head('公募基金','暂无可用的主动权益基金季度数据。');return}
 const d=choose('pfQuarter',ds[0],ds);
 head('公募基金','iFinD 商业接口 · '+pfQuarter(ds.at(-1))+' 至 '+pfQuarter(ds[0])+' · '+ds.length+' 期',
   (window.ETF_BOARDS_DATA?.flowFof?.periods?.length?'<a class="pf-fof" href="#institutionCost/fof">公募投基金 '+icon('arrow-right')+'</a>':'')+
   '<button type="button" class="pf-jump">基金目录 '+icon('arrow-right')+'</button>'+select('pfQuarter','报告期',ds,d));
 fundStudy(d,pfTimeline(ds.at(-1),d));
 pfCrowding(market,pfTimeline(ds.at(-1),d));
 const anchor=document.createElement('div');anchor.className='pf-library';anchor.setAttribute('role','status');
 anchor.textContent='正在加载基金与季报目录…';root.append(anchor);
 const jump=()=>anchor.scrollIntoView({block:'start'});
 root.querySelector('.pf-jump').onclick=jump;
 const jumpOnLoad=state.pfJump||location.hash==='#publicFunds/reports';
 state.pfJump=false;
 window.FUND_POSITIONS??={};
 const tasks=[pfScript(pfIndexURL)];
 if(local&&!window.FUND_POSITIONS[d])tasks.push(pfScript('funds/'+d+'.js'+new URL(pfIndexURL,location.href).search));
 Promise.all(tasks).then(()=>{
   if(!anchor.isConnected)return;
   const book=window.FUND_INDEX,positions=local?window.FUND_POSITIONS[d]:null;
   if(book.days[d]?.funds.length!==market[d].total||(local&&keys(positions).length!==market[d].n))throw new Error('目录报告期不一致');
   anchor.textContent='';
   pfDirectory(d,book,positions);
   if(jumpOnLoad)jump();
   if(local)for(const k of keys(window.FUND_POSITIONS))if(k!==d){delete window.FUND_POSITIONS[k];pfLoads.delete('funds/'+k+'.js'+new URL(pfIndexURL,location.href).search)}
 }).catch(err=>{
   if(!anchor.isConnected)return;
   anchor.textContent='未能加载当季基金目录。';
   const btn=document.createElement('button');btn.textContent='重新加载';btn.onclick=()=>{state.pfJump=true;render()};anchor.append(btn);
   console.error(err);
 });
};
views.mainFlow=mainFlow;views.pledge=()=>mountBoard(['pledge'],'pledge');
views.privateFunds=()=>{mountBoard(['private'],'private');privateEnvironment()};
views.etfCost=()=>mountBoard(['cost'],'cost');views.rescue=()=>mountBoard(['rescue'],'rescue');
const costPreferences={};
for(const id of ['marketReview','institutionCost'])views[id]=()=>mountBoard([id],id);
views.costReplay=()=>{
  const asOf=selectedDate(),data=window.ETF_BOARDS_DATA;
  const revised=new URLSearchParams(location.search).get('basis')==='revised';
  return window.ETFBoards.mount(root,data,{view:'costReplay',ids:['costReplay'],asOf,costPreferences,
    knownBy:revised?null:asOf,
    onCostClock(end,strict){
      const u=new URL(location.href);
      u.searchParams.set('date',!strict&&asOf>end&&end===data.flowReplay.asof?asOf:end);
      if(strict)u.searchParams.delete('basis');else u.searchParams.set('basis','revised');
      if(u.href===location.href)return;
      history.replaceState(null,'',u);
      root.querySelector(':scope > .date-note')?.remove();
      dateStatus();
    }
  });
};
tabs.marginStructure=tabs.margin;
function topicNav(){
 const key=tab==='marginStructure'?'margin':parentPage(tab),pages=topicPages[key];
 if(!pages)return;
 const active=pages.find(([id])=>location.hash==='#'+id)?.[0]||pages[0][0];
 const nav=document.createElement('nav');
 nav.className='topic-nav'+(key==='margin'?' margin-nav':'');
 nav.setAttribute('aria-label',key==='margin'?'融资分析':tabs[key]+'专题');
 for(const [id,label] of pages){
   const a=document.createElement('a');a.href='#'+id;a.textContent=label;
   if(active===id)a.setAttribute('aria-current','page');
   nav.append(a);
 }
 root.prepend(nav);
}
views.stockMargin=stockMargin;
views.marginHistory=marginHistory;
views.marginStructure=views.margin=()=>location.hash==='#margin/index'?margin():mountBoard(['margin'],'margin');
const etfParts=['daily','signals','minute','theme','fundMargin'];
views.boards=()=>mountBoard(etfParts,boardId());
function boardId(){const id=location.hash.split('/')[1];return etfParts.includes(id)?id:etfParts[0]}
function render(){
 disposeMinuteRelay?.();disposeMinuteRelay=null;root.__boards?.destroy();charts.splice(0).forEach(c=>c.dispose());
 const redirect={'#riskHistory':'#risk/history','#boards/pledge':'#pledge','#boards/private':'#privateFunds','#boards/margin':'#marginStructure'};
 if(redirect[location.hash])history.replaceState(null,'',redirect[location.hash]);
 const hash=location.hash.slice(1).split('/')[0];
 tab=Object.hasOwn(tabs,hash)?hash:'overview';
 $('.workspace').before($('#kpis'));root.replaceChildren();
 $('#kpis').hidden=tab!=='overview';D=observedData();desk=deskForView();
 views[tab]();if(tab==='overview'&&state.od)kpis(state.od);topicNav();dateStatus();
}
if(local)$('#close-link').href=$('#home').href='https://telltellfish.github.io/';
const etfActivityDays=sorted({...D.etfOptionDaily,...D.etfOptions});
const coverage=[
 ['公募基金',sorted(D.publicFundMarket||{})[0]||'未覆盖',last(sorted(D.publicFundMarket||{}))||'未覆盖','iFinD 主动权益四类基金全市场筛选。按管理人和基金合同名称合并份额，回溯可查询的季度重仓，不保证覆盖历史清盘和转型产品。原文来自同花顺公开公告目录，按基金代码及报告期匹配，未逐份审阅。'],
 ['波动率指数',D.vixBreadth?.[0]?.[0],D.vixBreadth?.at(-1)?.[0],'iFinD 收盘；境内 ETF 按六类宽基去重，股指期权单列。四标的风格组合与升降广度分列；海外只取早于观察日的收盘，不计入综合值。'],
 ['统计颗粒度','证券代码','指标原生单位','主力、融资、成交可查股票。减持、回购、解禁及持仓对应披露公司；质押本机可查每家公司的公告记录数，不等于存续合同数。ETF 申赎与两融对应基金，期指和期权对应合约，回购利率对应期限；不折算成未经观测的成分股买卖。'],
 ['主力资金流向',sorted(D.mainFlow)[0],last(sorted(D.mainFlow)),'iFinD 逐股按成交归类；申万一级和全样本均从同一份股票记录加总。行业标签为采集时点快照，北交所未披露部分不补零。'],
 ['指数期权',sorted(D.derivatives)[0],last(sorted(D.derivatives)),'中金所交易日表；公开为指数与到期月汇总，本机数据库保留逐合约结算与持仓'],
 ['ETF 期权 · 成交与持仓',etfActivityDays[0],last(etfActivityDays),'交易所日末持仓、盘末快照、次日前值分列；换月拆出新增和到期。'],
 ['ETF 期权 · 定价',sorted(D.etfOptions)[0],last(sorted(D.etfOptions)),'同日合约与标的匹配；历史结算用核验过的次日前结算，成交取 iFinD，逐合约仅本机。'],
 ['股指期货席位',sorted(D.derivatives).find(d=>Object.values(D.derivatives[d].f).some(x=>x[3])),sorted(D.derivatives).filter(d=>Object.values(D.derivatives[d].f).some(x=>x[3])).at(-1),'按合约取完整20名；未公布完整榜单的合约不计入席位增减'],
 ['融资长历史',R.scopes.all.start,R.asof,'东财市场合计与行业分别回溯；按周、月、年累计净买入，不累加余额'],
 ['公司资本行为',R.events[250].start,R.asof,'股东披露减持及回购方案，按不同事项日期归集'],
 ['交易所回购',D.rates[0][0],last(D.rates)[0],'GC001与GC007有效成交日配对；公开展示期限利差、变动和历史分位'],
 ['固定宽基申赎',D.net[0][0],last(D.net)[0],D.n+'只 / '+D.categories.length+'类，折算前后份额可比；不指认买方身份'],
 ['篮子成交',sorted(D.turnover)[0],last(sorted(D.turnover)),'仅在全部样本当日有成交额记录时汇总；成交不等于净流入'],
 ['收盘分时',sorted(D.intraday)[0],last(sorted(D.intraday)),'每天按前20日均成交额选20只；分钟缺数留空'],
 ['沪深京融资',D.margin['沪深京'][0][0],last(D.margin['沪深京'])[0],'买入额减偿还额；指数范围及行业范围分别统计'],
 ['沪深行业融资',sorted(D.industry)[0],last(sorted(D.industry)),'31个申万一级行业，按交易日行业快照。行业包含存托凭证；逐股榜只列普通股，北交所另列。净买入、净偿还、持平按个股净额的正、负、零统计。'],
 ['股指期货',D.basis['000852.SH'][0][0],last(D.basis['000852.SH'])[0],'2024年1月专题与近一年分段覆盖；期货减现货，同日收盘'],
 ['指数与情景',D.bands['000852.SH'][0][0],last(D.bands['000852.SH'])[0],'雪球的月份回放数假设批次；条款测算按所选本金口径。两者都不是市场存续规模。'],
 ['复盘啦温度',sorted(D.market).find(d=>ok(D.market[d][0])),sorted(D.market).filter(d=>ok(D.market[d][0])).at(-1),'沿用当时模型版本；不会用资金指标回改已有分数']
];
$('#coverage-text').innerHTML=coverage.map(([name,a,b,info])=>'<div><b>'+esc(name)+'</b><span>'+esc(a)+' 至 '+esc(b)+'</span><span>'+esc(info)+'</span></div>').join('');
$('#mode').textContent=local?'本机完整版':'公开汇总版';$('#stamp').textContent='收盘基准 '+D.asof;
root.onchange=e=>{
 const key=e.target.dataset.key;if(!key)return;
 if(key==='ed'&&location.hash==='#etf/compare'){
   const u=new URL(location.href);u.searchParams.delete('basketDay');history.replaceState(null,'',u);
 }
 if(key==='pfQuarter'&&e.target.closest('.reading-chapter'))state.pfJump=true;
 const restore=e.target.closest('.reading-chapter'),top=e.target.getBoundingClientRect().top;
 if(Object.hasOwn(observationKeys,key)){
   const u=new URL(location.href);
   if(key==='bd'&&e.target.selectedIndex===0)u.searchParams.delete(observationKeys[key]);
   else u.searchParams.set(observationKeys[key],e.target.value);
   history.replaceState(null,'',u);
 }else if(key==='stockSector'){
   const u=new URL(location.href);
   if(e.target.value==='all')u.searchParams.delete('stockSector');else u.searchParams.set('stockSector',e.target.value);
   history.replaceState(null,'',u);
 }else if(dayKeys.has(key)){
   if(key!=='ed'||!knownBy())pinDate(e.target.value,{revised:key==='ed'});
 }
 if(['seatProd','seatMonth','bk','bc'].includes(key)){
   const products={IM:'000852.SH',IC:'000905.SH',IF:'000300.SH',IH:'000016.SH'};
   const v=e.target.value;
   if(key==='seatProd'){state.bk=products[v];delete state.bc}
   if(key==='seatMonth')state.bc=v==='all'?null:v;
   if(key==='bk'){state.seatProd=keys(products).find(k=>products[k]===v);state.seatMonth='all'}
   if(key==='bc')state.seatMonth=v;
 }
 if(key==='opProd'){
   const u=new URL(location.href);u.searchParams.set('option',e.target.value);history.replaceState(null,'',u);
 }
 state[key]=e.target.value;render();
 if(restore){const next=root.querySelector('[data-key="'+CSS.escape(key)+'"]');if(next){next.focus({preventScroll:true});window.scrollBy(0,next.getBoundingClientRect().top-top)}}
};
// A search hit and an old bookmark must point to the same view and scroll target.
const subviews=[
 ['overview/conditions','历史条件验证','历史相似情景 历史胜率 触发条件 回测','#mc-conditions'],
 ['boards/signals','大额申赎与放量','巨额申赎 异常放量'],
 ['boards/minute','历史分时对照','分时回看 分时复盘 历史成交分时'],
 ['boards/theme','主题 ETF 分时','主题分时 行业ETF'],
 ['boards/fundMargin','ETF 融资','ETF两融'],
 ['boards/daily/outer','篮外 ETF','样本外ETF','#etf-outer'],
 ['etf/absorption','宽基申赎承接','承接力 承接雷达','#etf-absorption'],
 ['etf/compare','十类宽基对照','篮子申赎与成交 二级成交额 净申赎成交比','#basket-compare'],
 ['etfCost/check','十类成本与偏差明细','两模型逐类核对 同起点对照 浮盈亏 净值市值','#cost-check'],
 ...secondaryPages.map(([id,label,aliases,title])=>[id,title||label,label+' '+aliases]),
 ['concentration/crowding','行业拥挤度','交易拥挤 行业分位','#industry-crowding'],
 ['risk/history','历史触线回放','雪球历史 历史触线回访'],
 ['institutionCost/fof','公募 FOF 持仓','公募投基金 FOF 基金中基金','#fof-investments'],
 ['institutionCost/passive','被动配置','被动基金 固定宽基覆盖','#passive-coverage'],
 ['institutionCost/insurance','保险资金','险资','#insurance-scenarios'],
 ['institutionCost/named','具名持有人','机构名单 具名持有','#named-holders'],
 ['institutionCost/subscriber','机构大额申赎','大额申购','#large-subscriber'],
 ['pledge/calendar','质押日历','到期日历','#pledge-calendar'],
 ['pledge/lines','质押预警线与平仓线','质押线','#pledge-lines'],
 ['pledge/check','质押公告与登记核对','质权方','#pledge-check'],
 ['pledge/history','质押登记历史','质押历史','#pledge-history'],
 ['pledge/terms','质押公告与期限','质押期限','#pledge-terms']
];
function createDirectory(){
 const rail=$('.workspace .side'),list=$('#tabs');
 const defaults=['overview','minute','terminal','seats'],storageKey='fupanla.capital.shortcuts.v1';
 const valid=new Set(navItems.map(([id])=>id));
 const savedTargets=new Map();
 let pinned=defaults;
 try{
   const saved=JSON.parse(localStorage.getItem(storageKey));
   if(Array.isArray(saved)){
     for(const id of saved){
       if(typeof id!=='string'||(!valid.has(id)&&!parentByPage.has(id)))continue;
       const owner=parentPage(id);
       if(!savedTargets.has(owner))savedTargets.set(owner,id);
     }
     pinned=[...savedTargets.keys()];
   }
 }catch{}
 const shortcut=id=>pinned.includes(id)&&savedTargets.get(id)||id;
 const tools=document.createElement('div');tools.className='dir-tools';
 tools.innerHTML='<button class="dir-open" type="button" aria-haspopup="dialog" aria-controls="dir-all" title="全部栏目与搜索">'+
   icon('grid-2x2')+'全部栏目'+icon('search')+'</button><select aria-label="切换资金面栏目"></select>';
 list.before(tools);
 const menu=tools.querySelector('select'),trigger=tools.querySelector('button');
 const current=()=>tab==='marginStructure'?'margin':parentPage(tab);
 const panel=document.createElement('dialog');panel.id='dir-all';panel.setAttribute('aria-labelledby','dir-title');
 panel.innerHTML='<div class="dir-head"><h2 id="dir-title">全部栏目</h2><span class="dir-total"></span>'+
   '<label class="dir-search">'+icon('search')+'<input type="search" placeholder="搜索栏目或指标" aria-label="搜索栏目或指标" autocomplete="off"></label>'+
   '<button type="button" class="dir-close" aria-label="关闭目录" title="关闭目录">'+icon('x')+'</button></div>'+
   '<div class="dir-map"></div><div class="dir-foot"><span class="dir-notice" role="status"></span>'+
   '<button type="button" class="dir-default" title="恢复默认常用栏目">'+icon('rotate-ccw')+'恢复默认</button></div>';
 document.body.append(panel);
 const input=panel.querySelector('input'),map=panel.querySelector('.dir-map'),reset=panel.querySelector('.dir-default');
 const notice=panel.querySelector('.dir-notice'),total=panel.querySelector('.dir-total');
 const groups=navSections.map(([name,symbol,column,items])=>({name,symbol,column,items}));
 const topicFor=id=>groups.findIndex(g=>g.items.some(([k])=>k===id));
 function reveal(el){
   if(!el?.offsetWidth)return;
   const bounds=rail.getBoundingClientRect(),item=el.getBoundingClientRect();
   const top=bounds.top+tools.offsetHeight+4;
   if(item.top<top)rail.scrollTop+=item.top-top;
   else if(item.bottom>bounds.bottom)rail.scrollTop+=item.bottom-bounds.bottom+6;
 }
 function sync(){
   const id=current();
   menu.value=id;
   list.querySelector('[aria-current]')?.removeAttribute('aria-current');
   const active=list.querySelector('[data-tab="'+id+'"]');
   active.setAttribute('aria-current','page');
   const parent=active.closest('details');
   const related=parent||list.querySelector('[data-group="'+topicFor(id)+'"]');
   for(const group of list.querySelectorAll('details')){
     group.classList.toggle('dir-current',group===parent);
     group.open=group===related;
   }
   document.title=(tab!==id&&tab!=='marginStructure'?tabs[tab]+' · ':'')+tabs[id]+' · 资金面跟踪 · 复盘啦';
   reveal(active);
 }
 function drawRail(){
   const button=id=>'<button type="button" data-tab="'+id+'"'+(id!==shortcut(id)?' title="常用直达：'+esc(tabs[shortcut(id)]||'指数与行业')+'"':'')+'>'+icon(id)+esc(tabs[id])+'</button>';
   const option=id=>'<option value="'+id+'">'+esc(tabs[id])+'</option>';
   let html='',options='';
   if(pinned.length){
     html='<section class="dir-pinned"><div class="dir-label">常用</div>'+pinned.map(button).join('')+'</section>';
     options='<optgroup label="常用">'+pinned.map(option).join('')+'</optgroup>';
   }
   groups.forEach(({name,symbol,items},index)=>{
     const remaining=items.map(([id])=>id).filter(k=>!pinned.includes(k));
     if(!remaining.length)return;
     html+='<details name="capital-topic" class="nav-group" data-group="'+index+'"><summary>'+icon(symbol)+
       name+'<small>'+remaining.length+'</small>'+icon('chevron-right')+'</summary>'+remaining.map(button).join('')+'</details>';
     options+='<optgroup label="'+name+'">'+remaining.map(option).join('')+'</optgroup>';
   });
   list.innerHTML=html;menu.innerHTML=options;
 }
 list.onclick=e=>{
   const b=e.target.closest('button[data-tab]');
   if(b)openTab(shortcut(b.dataset.tab));
   const head=e.target.closest('summary');
   if(head)requestAnimationFrame(()=>{
     if(!head.parentElement.open)return;
     const group=head.parentElement,room=rail.clientHeight-tools.offsetHeight-12;
     reveal(group.offsetHeight<=room?group:head);
   });
 };
 menu.onchange=()=>openTab(shortcut(menu.value));
 drawRail();

 const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[\s·与、/]+/g,'');
 const entries=navItems.map(([id,label,,hint,aliases])=>({id,label,hint,aliases,group:groups[topicFor(id)].name}));
 const extra=subviews.map(([id,label,aliases])=>({id,label,aliases,hint:tabs[parentPage(id)],group:''}));
 function item({id,label,hint}){
   const child=id.includes('/')||parentPage(id)!==id,on=pinned.includes(id),action=(on?'移出常用':'加入常用')+'：'+label;
   const active=input.value.trim()?location.hash==='#'+id:current()===id;
   return '<div class="dir-item"><button type="button" class="dir-link" data-go="'+id+'"'+(active?' aria-current="page"':'')+'>'+
     '<b>'+esc(label)+'</b><small>'+esc(hint)+'</small></button>'+
     (child?'<span class="dir-jump">'+icon('arrow-right')+'</span>':'<button type="button" class="dir-star" data-pin="'+id+'" aria-pressed="'+on+
       '" title="'+action+'" aria-label="'+action+'">'+icon('star')+'</button>')+'</div>';
 }
 const narrow=matchMedia('(max-width:740px)');
 narrow.onchange=()=>{if(panel.open)results()};
 function results(){
   const words=input.value.trim().split(/\s+/).map(norm).filter(Boolean);
   map.classList.toggle('dir-filtered',!!words.length);
   if(!words.length){
     const section=g=>'<section><h3>'+icon(g.symbol)+g.name+'</h3>'+entries.filter(x=>x.group===g.name).map(item).join('')+'</section>';
     map.innerHTML=narrow.matches?groups.map(section).join(''):[0,1,2].map(col=>
       '<div class="dir-column">'+groups.filter(g=>g.column===col).map(section).join('')+'</div>').join('');
     total.textContent=entries.length+' 项';
   }else{
      const score=x=>words.reduce((s,w)=>s+(norm(x.label)===w?5:!x.group&&x.aliases.split(' ').some(v=>norm(v)===w)?4:norm(x.label).includes(w)?3:norm(x.hint).includes(w)?2:1),0);
     const matches=entries.concat(extra).filter(x=>words.every(w=>[x.label,x.hint,x.group,x.id,...x.aliases.split(' ')].some(v=>norm(v).includes(w))));
     matches.sort((a,b)=>score(b)-score(a));
     total.textContent=matches.length+' 项';
     map.innerHTML=matches.map(item).join('')||'<p class="dir-empty">没有匹配的栏目或指标。<button type="button" data-clear>显示全部</button></p>';
   }
   map.scrollTop=0;
 }
 function status(message=''){
   notice.textContent=message||('已设常用 '+pinned.length+' 项');
    reset.disabled=JSON.stringify(pinned.map(shortcut))===JSON.stringify(defaults);
 }
 function save(next,message){
   pinned=next;
   try{localStorage.setItem(storageKey,JSON.stringify(pinned.map(shortcut)))}catch{message+=' · 仅本次有效'}
   const pos=map.scrollTop,key=document.activeElement?.dataset.pin;
   drawRail();sync();results();status(message);
   map.scrollTop=pos;
   if(key)map.querySelector('[data-pin="'+key+'"]')?.focus({preventScroll:true});
 }
 trigger.onclick=()=>{
   input.value='';results();status();
   input.autofocus=matchMedia('(pointer:fine)').matches;
   panel.querySelector('.dir-close').autofocus=!input.autofocus;
   panel.showModal();
 };
 reset.onclick=()=>{savedTargets.clear();save(defaults,'已恢复默认常用栏目')};
 panel.querySelector('.dir-close').onclick=()=>panel.close();
 panel.onclick=e=>{
   if(e.target===panel){panel.close();return}
   const b=e.target.closest('button');
   if(!b)return;
   if(b.hasAttribute('data-clear')){input.value='';results();input.focus();return}
   const {go,pin}=b.dataset;
   if(go){panel.close();openTab(go)}
   if(pin){
      const on=pinned.includes(pin);savedTargets.delete(pin);
     save(on?pinned.filter(id=>id!==pin):[...pinned,pin],tabs[pin]+(on?'已移出常用':'已加入常用'));
   }
 };
 input.oninput=()=>{results();status()};
 panel.onkeydown=e=>{
   if(e.isComposing)return;
   if(e.target===input&&e.key==='Enter'){e.preventDefault();if(input.value.trim())map.querySelector('[data-go]')?.click();return}
   if(!['ArrowDown','ArrowUp'].includes(e.key)||(e.target!==input&&!e.target.matches('[data-go]')))return;
   const options=[...map.querySelectorAll('[data-go]')],i=options.indexOf(e.target);
   e.preventDefault();
   if(e.key==='ArrowUp'&&i<=0)input.focus();
   else options[i+(e.key==='ArrowDown'?1:-1)]?.focus();
 };
 return ()=>{if(panel.open)panel.close();sync()};
}
const updateDirectory=createDirectory();
function openTab(id){
 if(id==='minute'&&!selectedDate()&&local&&location.protocol==='file:'){
   location.assign('../盘中试用/ETF成交分时.html');return;
 }
 if(id==='minute'&&!selectedDate()&&new URLSearchParams(location.search).has('minuteView')){
   const url=new URL(location.href);url.searchParams.delete('minuteView');url.hash='minute';location.assign(url);return;
 }
 if(location.hash==='#'+id){updateDirectory();scrollToSection();return}
 location.hash=id;
}
const route=()=>{
 const k=location.hash.match(/^#activeETF\/fund\/(\d{6}\.(?:SH|SZ))$/)?.[1];
 if(k&&D.activeETFDetail?.names[k]){
   state.activeFund=k;state.activePeriod=sorted(D.activeETFDetail.reports).reverse().find(d=>D.activeETFDetail.reports[d][k]);
   history.replaceState(null,'','#activeETF');
 }
 render();updateDirectory();scrollToSection();
};
function scrollToSection(){
 const selector=subviews.find(([id])=>location.hash==='#'+id)?.[3];
 const target=selector&&root.querySelector(selector);
 if(target)target.scrollIntoView({block:'start'});
 else if(location.hash.startsWith('#boards/minute/'))root.scrollIntoView({block:'start'});
 else window.scrollTo({left:0,top:0,behavior:'instant'});
}
window.addEventListener('hashchange',route);let timer;window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(()=>charts.forEach(c=>c.resize()),80)});route();
})();

