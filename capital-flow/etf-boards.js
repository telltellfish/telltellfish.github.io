/* Standalone adapter. Host owns navigation and supplies ECharts; no network requests. */
(() => {
  'use strict';
  const sections = [
    ['daily','日度资金全景','ETF 盘后分析'],['signals','大额申赎与放量','ETF 盘后分析'],['minute','历史分时对照','ETF 盘后分析'],
    ['theme','主题 ETF 分时','ETF 盘后分析'],['fundMargin','ETF 融资','ETF 盘后分析'],['margin','总量与结构','两融'],
    ['pledge','登记规模、结构与风险情景','股权质押'],['private','证券私募市场与业绩','私募基金'],['cost','宽基成本','ETF 资金'],['rescue','救市复盘','总览与复盘'],
    ['marketReview','行情复盘','总览与复盘'],['costReplay','宽基成本复盘','ETF 资金'],['institutionCost','机构成本','机构持仓与基金']
  ];
  const format=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}):'未披露';
  const prefix=a=>{let t=0;return a.map(v=>Number.isFinite(v)&&t!==null?(t+=v):(t=null));};
  const ma=(a,n)=>a.map((_,i)=>i+1<n?null:a.slice(i+1-n,i+1).reduce((t,v)=>t+v,0)/n);
  function mount(root,data,opt={}) {
    if(typeof root==='string')root=document.querySelector(root);
    if(!root||data?.schema!=='etf-boards/1')throw Error('ETFBoards: 容器或数据版本错误');
    if(root.__boards)root.__boards.destroy();
    const lib=opt.echarts||window.echarts;
    let tab=opt.view||'daily', alive=true, charts=[], opts={}, obs;
    function el(tag,text,parent,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;if(parent)parent.append(e);return e}
    const wrap=el('div',null,root,'etfb');const nav=el('nav',null,wrap);nav.setAttribute('aria-label','资金研究看板');
    const body=el('section',null,wrap);let toolbar;
    const val=(key,values,def)=>values.includes(opts[key])?opts[key]:def;
    function select(key,label,values,def=values.at(-1)){
      const active=val(key,values,def),l=el('label',label,toolbar);const s=el('select',null,l);
      for(const v of values){const o=el('option',v,s);o.value=v;}
      s.value=active;s.onchange=()=>{opts[key]=s.value;render();if(tab==='minute'&&(key==='d'||key==='regime'))opt.onViewChange?.('minute/'+(body.querySelector('[data-field="d"]')?.value||''));body.querySelector('[data-field="'+key+'"]')?.focus()};s.dataset.field=key;return active;
    }
    function note(text){el('p',text,body,'etfb-note')}
    function securities(title,heads,rows){
      el('h3',title,body);const controls=el('div',null,body,'etfb-controls'),input=el('input',null,controls);
      input.type='search';input.placeholder='证券代码或简称';input.setAttribute('aria-label',title+'筛选');
      const prev=el('button','上一页',controls),next=el('button','下一页',controls),pos=el('small',null,controls),outer=el('div',null,body,'etfb-table'),t=el('table',null,outer),h=el('tr',null,el('thead',null,t)),tb=el('tbody',null,t);
      heads.forEach(v=>el('th',v,h).scope='col');let page=0;
      function draw(){const q=input.value.trim().toLowerCase(),a=rows.filter(r=>!q||(r[0]+' '+r[1]).toLowerCase().includes(q)),n=Math.max(1,Math.ceil(a.length/30));
        page=Math.min(page,n-1);prev.disabled=page<=0;next.disabled=page>=n-1;pos.textContent=(page+1)+' / '+n+' 页 · '+a.length+' 行';tb.replaceChildren();
        for(const r of a.slice(30*page,30*page+30)){const tr=el('tr',null,tb);for(const v of r)el('td',typeof v==='number'?format(v):v??'未披露',tr)}}
      input.oninput=()=>{page=0;draw()};prev.onclick=()=>{page--;draw()};next.onclick=()=>{page++;draw()};draw()
    }
    function table(title,heads,rows,parent=body){
      el('h3',title,parent);const outer=el('div',null,parent,'etfb-table'),t=el('table',null,outer),h=el('tr',null,el('thead',null,t)),tb=el('tbody',null,t);
      for(const v of heads)el('th',v,h).scope='col';
      for(const r of rows){const tr=el('tr',null,tb);for(const v of r){
        if(Array.isArray(v)){const td=el('td',null,tr),s=el('span',null,td,'etfb-spark'),max=Math.max(...v,1);
          s.setAttribute('role','img');s.setAttribute('aria-label','每段分钟成交额，按时间从早到晚');
          for(const x of v){const bar=el('i',null,s);bar.style.height=(100*x/max)+'%';bar.title=format(x)+' 亿'}continue}
        el('td',typeof v==='number'?format(v):v??'未披露',tr);}}
      if(!rows.length)note('当前选择无已核验记录。');
      return t;
    }
    function chart(title,x,spec,units){
      el('h3',title,body);
      if(!x.length){note('本口径暂无匹配观测。');return;}
      if(!lib){table('数值', ['时点',...spec.map(v=>v[0])], x.map((d,i)=>[d,...spec.map(v=>v[1][i])]));return;}
      const node=el('div',null,body,'etfb-chart');node.setAttribute('aria-label',title);node.setAttribute('role','img');
      const c=lib.init(node);charts.push(c);
      const palette=['#1666ae','#ba502a','#188475','#916196','#89782c'];
      c.setOption({animation:false,color:palette,grid:{left:12,right:14,top:78,bottom:27,containLabel:true},
        legend:{type:'scroll',top:4,textStyle:{fontSize:11}},tooltip:{trigger:'axis',renderMode:'richText',confine:true,valueFormatter:v=>format(v)},
        xAxis:{type:'category',data:x,axisLabel:{hideOverlap:true,fontSize:10,...(x[0]==='09:30'?minuteLabels:{})}},
        yAxis:units.map((u,i)=>({type:'value',name:u,scale:!spec.some(s=>s[2]==='bar'&&(s[3]||0)===i),splitLine:{show:i===0,lineStyle:{color:'#e1e8ef'}},axisLabel:{fontSize:10}})),
        series:spec.map(([name,data,type,yAxisIndex,extra])=>({name,data,type:type||'line',yAxisIndex:yAxisIndex||0,showSymbol:x.length<9,barMaxWidth:30,connectNulls:false,...extra}))});
      return c;
    }
    function gaps(entries){const d=el('details',null,body);el('summary','未接数据与可比边界',d);for(const t of entries)el('p',t,d);}
    const X=data.expanded;
    const privateView=data.audience==='local';
    const axisName=privateView?'收盘点位':'首日=100';
    function overlay(g,ds){const map=data.overlay?.[g]||{},base=map[ds[0]];return ds.map(d=>Number.isFinite(map[d])?(privateView?map[d]:base?100*map[d]/base:null):null)}
    const meanMinutes=ms=>ms.length?data.clock.map((_,i)=>ms.every(m=>Number.isFinite(m.amount[i]))?ms.reduce((a,m)=>a+m.amount[i],0)/ms.length:null):null;
    const regimes=['大额净申购','大额净赎回','未达大额'];
    const replays=[...(data.caseMinutes||[]),...data.minutes].sort((a,b)=>a.day.localeCompare(b.day));
    function intraday(){
      if(!replays.length){note('没有通过日成交核对的分钟数据。');return}
      const kind=select('regime','样本类型',['全部',...regimes],'全部');
      const ds=replays.filter(r=>kind==='全部'||r.regime===kind).map(r=>r.day);
      if(!ds.length){note('这类样本暂时没有可核验的分时。');return}
      const d=select('d','回看日',ds),m=replays.find(r=>r.day===d),prior=replays.filter(r=>r.day<d);
      const baseline=window.FLOW?.intraday?.[d]?.baseline20;
      const hasMean=baseline?.days===20&&baseline.mean?.length===m.amount.length&&baseline.mean.every(Number.isFinite);
      const means=regimes.map(g=>[g,prior.filter(r=>r.regime===g)]).filter(([,group])=>group.length);
      const choices=[...(hasMean?['近20日同刻均值']:[]),...means.map(([g])=>g+'日均值'),...prior.map(r=>r.day).reverse()];
      const comp=choices.length?select('base','对照基准',choices,choices[0]):null;
      const link=el('a','ETF盘中分时 →',toolbar);
      link.href=privateView?'../盘中试用/ETF成交分时.html':'index.html#minute';
      opt.minuteRefresh?.(body,replays.at(-1).day+' '+data.clock.at(-1));
      const avg=new Map(means.map(([g,group])=>[g,meanMinutes(group)]));
      const same=comp==='近20日同刻均值';
      const ref=same?baseline.mean.map((v,i)=>v-(baseline.mean[i-1]??0)):prior.find(r=>r.day===comp)?.amount??avg.get(comp?.replace(/日均值$/,''));
      const running=prefix(m.amount),last=running.at(-1),base=ref&&prefix(ref).at(-1);
      const event=data.events.find(r=>r[0]===d);
      note(d+' · '+m.regime+'。当日成交 '+format(last)+' 亿元'+(Number.isFinite(base)?'，较'+comp+(last>=base?'多':'少')+' '+format(Math.abs(last-base))+' 亿元':'')+'。'+(Number.isFinite(event?.[2])?'当日净申赎 '+format(event[2])+' 亿元。':''));
      const spec=ref?[['高于 / 低于基准',m.amount.map((v,i)=>Number.isFinite(v)&&Number.isFinite(ref[i])?{value:v-ref[i],itemStyle:{color:v>=ref[i]?'#3e66ad':'#d78241'}}:null),'bar']]:[['所选日成交',m.amount,'bar']];
      if(m.indexReturn)spec.push(['上证综指较昨收',m.indexReturn,'line',1]);
      chart(ref?'每分钟成交额与基准的差额':'首个样本日 · 每分钟成交额',data.clock,spec,m.indexReturn?['亿元','%']:['亿元']);
      note(same?'基准为同一篮子此前20个交易日的同一分钟成交均值，'+baseline.start+' 至 '+baseline.end+'。':ref?'历史对照按各交易日当时入选的20只 ETF，成分可能不同。':'此前没有可比交易日，不计算差额。');
      const cumulative=[['所选日累计',running]];
      if(same)cumulative.push([comp,baseline.mean]);
      else if(prior.some(r=>r.day===comp))cumulative.push([comp,prefix(ref)]);
      for(const [g,group] of means)cumulative.push([g+'均值（此前'+group.length+'日）',prefix(avg.get(g))]);
      if(cumulative.length>1)chart('累计成交与不同申赎状态的历史均值',data.clock,cumulative,['亿元']);
      if(m.ranking){
        const traces=window.FLOW?.traces?.[d],times=window.FLOW?.intraday?.[d]?.times||[];
        const bin=k=>{const v=traces?.[k];if(!v)return null;const a=v.filter((_,i)=>times[i]!=='13:00');return a.length===241&&a.every(Number.isFinite)?Array.from({length:25},(_,i)=>a.slice(i*10,(i+1)*10).reduce((t,x)=>t+x,0)):null};
        const relative=m.ranking.map(r=>[r[0],r[1],r[2],r[8]>0?r[3]/r[8]:null,bin(r[0]),r[3],r[8],r[4],r[5]]).sort((a,b)=>(b[3]??-1)-(a[3]??-1));
        table('单只 ETF · 按成交倍数排序',['代码','名称','分类','较前20日均值(倍)','日内分布','成交额(亿)','前20日均(亿)','涨跌(%)','占比(%)'],relative);
      }
    }
    function signals(){
      const mode=select('evt','观测日',['异动与最近三日','大额净申购','大额净赎回','成交放量','全部'],'异动与最近三日');
      const flow=r=>!Number.isFinite(r[2])?'未披露':r[2]>100?regimes[0]:r[2]<-100?regimes[1]:regimes[2];
      const volume=r=>data.turnRatios[r[0]]>=1.6;
      const all=data.events, rows=all.filter((r,i)=>mode==='全部'||mode===flow(r)||(mode==='成交放量'&&volume(r))||(mode==='异动与最近三日'&&(regimes.slice(0,2).includes(flow(r))||volume(r)||i>=all.length-3)));
      note('滚动 20 只：净申赎超过 +100 或低于 −100 亿元为大额申赎；二级成交额达到同一篮子此前 20 个交易日日均的 1.60 倍为成交放量。两种信号独立，可同时发生。');
      const thresholds=levels=>({markLine:{silent:true,symbol:'none',label:{show:false},lineStyle:{type:'dashed',color:'#a66a2e'},data:levels.map(yAxis=>({yAxis}))}});
      const dates=rows.map(r=>r[0]);
      const ratios=rows.map(r=>Number.isFinite(data.turnRatios[r[0]])?{value:data.turnRatios[r[0]],itemStyle:{color:volume(r)?'#315e99':'#a3b4cb'}}:null);
      chart('成交倍数 · 放量线 1.60 倍',dates,[['较前20日均值',ratios,'bar',0,thresholds([1.6])]],['倍']);
      const flows=rows.map(r=>Number.isFinite(r[2])?{value:r[2],itemStyle:{color:r[2]<0?'#28866e':'#b44c49'}}:null);
      chart('净申赎 · 大额分界 ±100 亿元',dates,[['日净申赎',flows,'bar',0,thresholds([-100,100])]],['亿元']);
      const events=table('事件核对',['交易日','成交（亿）','净申赎（亿）','上证涨跌（%）','申赎状态','成交倍数','成交状态'],rows.slice().reverse().map(r=>[...r,flow(r),data.turnRatios[r[0]]??null,Number.isFinite(data.turnRatios[r[0]])?(volume(r)?'成交放量':'未放量'):'基准未齐']));
      const available=new Set(replays.map(r=>r.day));
      for(const tr of events.tBodies[0].rows){
        const cell=tr.cells[0],day=cell.textContent;
        if(!available.has(day))continue;
        const link=el('a',day+' · 分时',null);link.href='#boards/minute/'+day;
        cell.replaceChildren(link);
      }
    }
    function daily(){
      const periods={'近一周 · 5日':5,'近一月 · 20日':20,'近一年 · 250日':250,'全部已收录':Infinity};
      const win=select('dailyWindow','活跃样本区间',Object.keys(periods),'近一月 · 20日'),n=periods[win],ev=data.events.slice(-n),days=ev.map(r=>r[0]),ix=overlay('上证综指',days);
      const fixedLink=el('a','固定十类与扩展宽基申赎 →',toolbar);fixedLink.href='#etf';
      note('按此前20日成交额滚动选取20只 ETF。'+(days.length?days[0]+' 至 '+days.at(-1)+'，共 '+days.length+' 个交易日。':'')+'二级市场成交额不等于净申购。');
      chart('活跃 20 只 · 日成交额与上证综指',days,[['成交额',ev.map(r=>r[1]),'bar'],['上证综指',ix,'line',1]],['亿元',axisName]);
      chart('活跃 20 只 · 日净申赎与上证综指',days,[['净申赎',ev.map(r=>r[2]),'bar'],['上证综指',ix,'line',1]],['亿元',axisName]);
      const cc=Object.keys(X.classified);
      chart('股票 ETF · 分类净申赎',X.dates,cc.map(k=>[k,X.series.map(d=>d.styles[k]),'bar']),['亿元']);
      note(X.dates[0]+' 至 '+X.dates.at(-1)+' · 仅含全期可算的 '+X.eligible+' 只。规模指数分类与固定十类不是同一篮子，不能相加。');
      table('扩展样本与固定十类对照',['交易日','股票 ETF 净申赎(亿)','固定十类净申赎(亿)','发生折算(只)'],X.series.map((r,i)=>[r.day,r.total,r.fixedControl,X.adjusted[i]]));
      const audit=el('details',null,body);el('summary','样本筛选与剔除明细',audit);
      table('样本核对',['项目','只数'],[['映射表',X.mapping],['股票型名录',X.master],['代码交集',X.intersection],['全期可算的固定交集',X.eligible],...Object.entries(X.excluded)],audit);
    }
    function fundMargin(){
      const gs=[...new Set(data.etfMargin.map(r=>r[1]))];
      if(!gs.length){note('尚无 ETF 本身的融资明细。');return}
      const g=select('fund','固定篮子类别',gs,gs.includes('科创50')?'科创50':gs[0]),all=data.etfMargin.filter(r=>r[1]===g),i=data.categories.indexOf(g),flows=new Map([...(window.FLOW?.etfHistory?.rows||[]),...data.fixed].map(r=>[r[0],r[i+1]]));
      const n={'近一周':5,'近一月':20,'近一年':250,'全部':Infinity},period=select('fmWindow','观察区间',Object.keys(n),'近一月');
      const ds=(window.FLOW?.etfHistory?.calendar||all.map(r=>r[0])).filter(d=>d>=all[0][0]&&d<=all.at(-1)[0]).slice(-n[period]),record=new Map(all.map(r=>[r[0],r])),rs=all.filter(r=>r[0]>=ds[0]);
      const scope=select('fmSample','融资样本',['当日有效披露','完整篮子'],'当日有效披露');
      const sample=(d,j)=>scope==='完整篮子'?(record.get(d)?.[j+4]??null):(data.etfReported?.[d]?.[g]?.[j]??null);
      chart(g+' · ETF 融资余额与标的指数',ds,[['融资余额 · '+scope,ds.map(d=>sample(d,1))],[g,overlay(g,ds),'line',1]],['亿元',axisName]);
      chart(g+' · ETF 融资与申赎',ds,[['融资净买入 · '+scope,ds.map(d=>sample(d,2)),'bar'],['同类固定篮子申赎',ds.map(d=>flows.get(d)??null)]],['亿元']);
      const end=ds.at(-1);note('截至 '+end+'，有效披露 '+(data.etfReported?.[end]?.[g]?.[0]??0)+' / '+(record.get(end)?.[2]??0)+' 只。披露样本逐日可变，余额变化不等于融资净买入。');
      table('融资披露覆盖',['交易日','篮子标的数','余额有效','净额有效','两项均披露','融资余额(亿)','融资净买入(亿)'],rs.slice().reverse().map(r=>[r[0],...r.slice(2,5),data.etfReported?.[r[0]]?.[g]?.[0]??0,sample(r[0],1),sample(r[0],2)]));
      if(data.fundMarginRows&&rs.length){const d=select('fmDay','基金明细日',rs.map(r=>r[0]));securities('本机 · ETF 融资明细',['代码','名称','篮子','融资余额(亿)','融资净买入(亿)'],(data.fundMarginRows[d]||[]).filter(r=>r[2]===g))}
      note('融资取固定篮子中的标的ETF，不是成分股融资。早期按首份已核验融资名录回溯，上市前不计，不代表历史资格；有成员缺数时整组不补零。申赎线取完整固定篮子。');
    }
    function theme(){
      const names=Object.keys(X.benchmarks);if(!names.length){opt.minuteRefresh?.(body);note('主题基准映射未就绪。');return}
      const n=select('theme','精确跟踪基准',names,names.includes('国证芯片')?'国证芯片':names[0]),m=data.themes[n],q=X.benchmarks[n];
      opt.minuteRefresh?.(body,m&&m.day+' '+data.clock.at(-1));
      if(m&&m.day!==X.dates.at(-1))note('当前申赎观察日 '+X.dates.at(-1)+' 的主题分钟尚未齐备；图表回看 '+m.day+' 当时映射的 '+m.n+' 只基金。');
      if(m){
        const sp=[['分钟成交额',m.amount,'bar']];
        if(m.indexReturn)sp.push([n+'较昨收',m.indexReturn,'line',1]);
        chart(n+' · '+m.day+' 分钟成交与指数',data.clock,sp,m.indexReturn?['亿元','%']:['亿元']);
        if(!m.indexReturn)note(n+'：未取得该指数同日分钟点位，不用其他指数代替。');
        const cp=[['当日累计成交',prefix(m.amount)]];
        if(m.mean20)cp.push(['此前20日同篮子均值',prefix(m.mean20)]);
        chart(n+' · '+m.n+'只 ETF 分钟累计成交',data.clock,cp,['亿元']);
        note(m.mean20?'均值使用 '+m.period[0]+' 至 '+m.period[1]+' 的20个完整交易日，与观察日为同一组 '+m.n+' 只ETF。':'同篮子20日分钟样本不完整，未绘制均值。');
      }
      else note('该基准没有通过逐分钟完整性检查的聚合行情。');
      table('同一跟踪基准 · 份额法估算',['交易日','共同样本(只)','净申购(亿)'],X.dates.map((d,i)=>[d,q.count,q.net[i]]));
      const roster=['国证芯片','半导体材料设备','光模块/CPO','中证传媒','机器人','卫星产业','CS创新药','中证军工','白酒','中证农业','中证红利','国证油气','中证煤炭'];
      table('主题覆盖 · 同名不等于同一基准',['主题或精确基准','成交分钟','指数分时','同篮子20日均值'],roster.map(g=>{
        const b=data.themes[g];return [g,b?b.day:(['光模块/CPO','白酒'].includes(g)?'未取得可核验的独立篮子':(privateView?'无完整样本':'未达公开覆盖条件')),b?.indexReturn?'已核对':'未展示',b?.mean20?'20 个交易日':'未展示'];
      }));
      gaps(['使用可核验的精确跟踪指数，不等于全主题市场，不含未经核实的同名LOF。白酒不以中证酒代替；CPO不以通信行业代替。公开口径不输出少于三只的基准明细。']);
    }
    const context=()=>({data,X,privateView,body,toolbar,select,val,chart,el,table,note,gaps,securities,
      format,opts,render,charts,lib,axisName,overlay,asOf:opt.asOf,latest:opt.latest,onDay:opt.onDay});
    const margin=()=>window.flowLeverage(context());
    const pledge=()=>window.flowPledge(context());
    const privateFunds=()=>window.flowPrivate(context());
    const marketReview=()=>window.flowMarket(context());
    const costReplay=()=>window.flowReplay(context());
    const institutionCost=()=>window.flowInstitutions(context());
    function cost(){
      const c=data.subscriptionCost;if(!c?.history.length){note('尚无已核验成本样本。');return}
      const ixs=c.categories,rows=c.history,days=rows.map(r=>r[0]),g=select('costIndex','指数篮子',['十类合计',...ixs],'十类合计'),idx=ixs.indexOf(g);
      const sum=a=>a.reduce((s,x)=>s+x,0),net=ixs.map((_,j)=>sum(rows.map(r=>r[j+1][2]))),initial=sum(c.h1),later=sum(net);
      if(!window.flowCostSummary(context())){
        note(c.start+' 至 '+c.end+' · 十类净申赎 '+format(later)+' 亿元；2026上半年 '+format(initial)+' 亿元。');
        chart('十类宽基 · 分阶段净申赎',ixs,[['2026上半年',c.h1,'bar'],['7月起',net,'bar']],['亿元']);
      }
      const traces=rows.map(r=>idx<0?[0,1,2].map(j=>sum(r.slice(1).map(x=>x[j]))):r[idx+1]);
      chart(g+' · 观察期新增份额的留存成本与净值市值',days,[['留存成本',traces.map(r=>r[0])],['净值市值',traces.map(r=>r[1])]],['亿元']);
      if(idx<0){
        const ranked=ixs.map((name,i)=>({name,path:rows.map(row=>row[i+1][1]-row[i+1][0])}))
          .sort((a,b)=>b.path.at(-1)-a.path.at(-1));
        const hi=ranked[0],lo=ranked.at(-1);
        const rest=traces.map(([cost,value],i)=>value-cost-hi.path[i]-lo.path[i]);
        const style={stack:'pnl',barMaxWidth:12};
        chart('十类留存浮盈亏贡献 · 按期末贡献固定分组',days,[
          [hi.name,hi.path,'bar',0,{...style,color:'#cf6849'}],
          [lo.name,lo.path,'bar',0,{...style,color:'#278376'}],
          ['其余合计',rest,'bar',0,{...style,color:'#9aafcf'}],
          ['十类合计',traces.map(([b,v])=>v-b),'line',0,{color:'#25447d'}]
        ],['亿元']);
        note('期末贡献最高为'+hi.name+'（'+format(hi.path.at(-1))+' 亿），最低为'+lo.name+
          '（'+format(lo.path.at(-1))+' 亿）。三组按整段同一口径计算，正负贡献相抵后为十类合计。');
      }
      if(idx>=0){const obs=days.filter(d=>Number.isFinite(data.overlay?.[g]?.[d])),xs=overlay(g,obs),model=new Map(days.map((d,i)=>[d,traces[i]]));if(obs.length){chart(g+' · 指数与申赎等效成本',obs,[[g,xs],['等效成本',obs.map((d,i)=>{const [b,v]=model.get(d);return v>0&&b>0?xs[i]*b/v:null})]],[axisName]);note('等效成本＝当日指数 × 留存成本 ÷ 净值市值。它是指数尺度上的折算，不是可成交买价；官网采用同起点归一化。');}}
      chart(g+' · 估算浮盈亏与成本偏离',days,[['浮盈亏',traces.map(r=>r[1]-r[0]),'bar'],['成本偏离',traces.map(r=>r[0]?100*(r[1]/r[0]-1):null),'line',1]],['亿元','%']);
      table('期末对照 · '+c.end,['篮子','上半年净额(亿)','7月起净额(亿)','留存成本(亿)','净值市值(亿)','浮盈亏(亿)','偏离(%)'],ixs.map((g,j)=>{const [b,v]=rows.at(-1)[j+1];return [g,c.h1[j],net[j],b,v,v-b,b?100*(v/b-1):null]}));
      note('这是申赎批次模型，不是国家队或任何投资者的持仓成本。7月起逐只按单位净值计入净增份额；净赎回先冲减观察期仓位，按平均成本结转，折算调整份额。未计分红、费税及二级市场交易；不同基金不直接平均单位净值。');
    }
    function rescue(){
      const ev=data.stability||[];if(!ev.length){note('暂无已核验事件。');return}
      const selected=select('rescueDate','事件日',ev.map(r=>r.day)),e=ev.find(r=>r.day===selected),label=el('p',e.kind+' · '+e.title+'　',body,'etfb-note'),a=el('a','核对公开来源',label);
      a.href=e.url;a.target='_blank';a.rel='noreferrer';if(e.fact)note(e.fact);
      const offset=n=>n===0?'T日':'T'+(n>0?'+':'')+n;
      const index=select('rescueIndex','对照指数',['沪深300','上证综指'],'沪深300'),ends=[0,5,20,60];
      const series=e.paths[index],last=e.dates.length-21;
      note(e.through+' 收盘（'+offset(last)+'）：'+index+'较事件前收盘 '+format(series.at(-1))+'%。');
      chart('公告或措施前后 · 相对T−1收盘',e.dates.map((d,i)=>offset(i-20)+' · '+d),Object.entries(e.paths).map(([k,v])=>[k,v]),['%']);
      const future=(r,k)=>r.through===data.asof&&20+k>=r.dates.length;
      const pending=ev.reduce((s,r)=>s+ends.filter(k=>future(r,k)).length,0);
      note('截至 '+data.asof+' 收盘 · '+ev.length+' 个事件 · '+(ev.length*ends.length-pending)+' 个已到观察日，'+pending+' 个观察日尚未到达。');
      table('跨事件对照 · '+index+'相对T−1收盘',['事件日','事件','观察至','截至该日(%)',...ends.map(k=>offset(k)+'(%)')],
        ev.slice().reverse().map(r=>[r.day,r.title,r.through+'（'+offset(r.dates.length-21)+'）',r.paths[index].at(-1),
          ...ends.map(k=>Number.isFinite(r.paths[index][20+k])?r.paths[index][20+k]:future(r,k)?'未到期 · 还差'+(20+k-r.dates.length+1)+'个交易日':'行情待核验')]));
      note('T为所列事件交易日，0%基准为前一交易日收盘。事件可能盘后公布，T日涨跌不视为公告反应。这是同期行情回看，不估计政策的因果效果，也不从ETF成交推断买方。');
      window.flowPolicy(context());
    }
    const views={minute:intraday,signals,daily,fundMargin,theme,margin,pledge,private:privateFunds,cost,rescue,marketReview,costReplay,institutionCost};
    function render(){if(!alive)return;if(!Object.hasOwn(views,tab))throw Error('未知看板: '+tab);
      for(const c of charts)c.dispose();charts=[];body.replaceChildren();nav.replaceChildren();
      const five=opt.ids?.length===5&&opt.ids.every(id=>sections.slice(0,5).some(r=>r[0]===id));
      nav.classList.toggle('five-boards',!!five);
      for(const [id,title,group] of sections.filter(([id])=>!opt.ids||opt.ids.includes(id))){if(opt.ids?.length===1)break;const btn=el('button',null,nav);if(five)el('b',String(sections.findIndex(s=>s[0]===id)+1).padStart(2,'0'),btn);el('span',title,btn);btn.type='button';btn.title=group+' · '+title;btn.setAttribute('aria-pressed',String(id===tab));btn.onclick=()=>api.show(id);}
      const item=sections.find(s=>s[0]===tab);el('small',five?'ETF 盘后分析 · '+(sections.indexOf(item)+1)+' / 5':item[2],body);el('h2',item[1],body);toolbar=el('div',null,body,'etfb-controls');views[tab]();
    }
    const api={show(id){if(!Object.hasOwn(views,id))throw Error('未知看板');tab=id;render();opt.onViewChange?.(id);return api;},destroy(){alive=false;obs?.disconnect();for(const c of charts)c.dispose();charts=[];wrap.remove();delete root.__boards;}};
    if(tab==='minute')opts.d=opt.replayDay;
    root.__boards=api;render();if(window.ResizeObserver){obs=new ResizeObserver(()=>charts.forEach(c=>c.resize()));obs.observe(root);}
    return api;
  }
  // Analyze observed, consecutive minutes only; a lunch break or missing value splits a window.
  function minuteLens(times,amount,returns){
    const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3)),windows=[];
    for(let i=14;i<times.length;i++){
      const j=i-14,a=amount.slice(j,i+1);
      if(a.length!==15||!a.every(v=>Number.isFinite(v)&&v>=0)||times.slice(j,i+1).some((t,k)=>t==='13:00'||(k&&minutes(t)!==minutes(times[j+k-1])+1)))continue;
      const delta=Number.isFinite(returns?.[i])&&Number.isFinite(returns?.[j])?returns[i]-returns[j]:null;
      windows.push({start:times[j],end:times[i],value:a.reduce((s,x)=>s+x,0),delta});
    }
    if(!windows.length)return [];
    const high=windows.reduce((a,b)=>a.value>=b.value?a:b),low=windows.reduce((a,b)=>a.value<=b.value?a:b);
    if(high.value===low.value)return [];
    return [{...high,label:'成交最集中',color:'rgba(214,128,49,.17)'},{...low,label:'成交最清淡',color:'rgba(73,112,181,.13)'}];
  }
  // Completed exchange minutes: afternoon trading begins with the bar ending at 13:01.
  const tradingMinutes=Object.freeze(Array.from({length:241},(_,i)=>{
    const n=570+i+(i>120?90:0);return [Math.floor(n/60),n%60].map(v=>String(v).padStart(2,'0')).join(':');
  }));
  function minuteProjection(times){
    const pos=new Map(times.map((t,i)=>[t,i])),ticks=tradingMinutes.filter(t=>t<=times.at(-1));
    return {ticks,align:values=>ticks.map(t=>values?.[pos.get(t)]??null)};
  }
  const clockTick=(n,t)=>innerWidth<650?['09:30','11:30','13:30','15:00'].includes(t):/:(00|30)$/.test(t);
  const minuteLabels={interval:clockTick,hideOverlap:true,fontSize:10,
    formatter:t=>t==='11:30'?(innerWidth<650?'11:30\n13:01':'11:30 / 13:01'):t};
  function windowMarks(ws){return {silent:true,label:{show:false},data:ws.map(w=>[{name:w.label,xAxis:w.start,itemStyle:{color:w.color}},{xAxis:w.end}])};}
  function windowText(ws){return ws.map(w=>w.label+' '+w.start+'–'+w.end+'：'+w.value.toFixed(2)+' 亿元'+(w.delta==null?'':'，指数区间首末涨幅差 '+(w.delta>0?'+':'')+w.delta.toFixed(2)+' 个百分点')).join('；')+(ws.length?'。按已观测的连续15分钟比较，不跨午休。':'');}
  window.ETFBoards=Object.freeze({mount,views:sections.map(([id])=>id),schema:'etf-boards/1',minuteLens,clockTick,minuteLabels,tradingMinutes,minuteProjection,windowMarks,windowText});
})();

;
/* Offline market lens. The host owns the toolbar, option state and chart lifecycle. */
(() => {
  'use strict';
  const SH = '上证综指', CSI = '沪深300', EQUITY = '沪深300全收益', BOND = '二级债基';
  const blue = '#215cc1', teal = '#087c71', copper = '#bc5a25', ink = '#243956';
  const finite = Number.isFinite, missing = '未披露';
  const cutoff = (day, asOf) => asOf && asOf < day ? asOf : day;
  const valid = xs => xs.filter(finite);
  const day = n => n === 0 ? 'D' : 'D+' + n;
  const offset = n => n === 0 ? 'T' : 'T' + (n > 0 ? '+' : '') + n;
  const median = xs => {
    const a = valid(xs).sort((a, b) => a - b), n = a.length;
    return n ? (a[(n - 1) >> 1] + a[n >> 1]) / 2 : null;
  };
  const elapsed = p => p.path.length - p.zero - 1;
  const usable = (p, until) => p?.path?.length && p.path[p.zero]?.[0] === p.bottom &&
    p.path.at(-1)[0] <= until && finite(p.drop) && p.drop < 0 && p.drop > -100 && finite(p.recovered);
  const at = (p, n) => p.path[p.zero + n]?.[1] ?? null;
  const bounce = (drop, repair) => finite(repair) ? -drop * repair / (100 + drop) : null;
  const tone = n => !finite(n) || Math.abs(n) < .005 ? '' : n > 0 ? 'fm-up' : 'fm-down';
  function levels(p) {
    const low = 100 + p.drop, mid = 100 + p.drop / 2;
    const last = low - p.drop * p.recovered / 100;
    return {normalized:[100,low,mid,last], gap:finite(p.gapPct) ? p.gapPct : (mid / last - 1) * 100};
  }

  function view(ctx, cls) {
    const {el, body, format, opts, charts, lib} = ctx;
    const root = el('div', null, body, 'fm ' + cls);
    const num = v => finite(v) ? format(Math.abs(v) < .005 ? 0 : v) : missing;
    const pct = (v, sign = false) => finite(v) ? (sign && v >= .005 ? '+' : '') + num(v) + '%' : missing;
    const text = (s, parent = root) => el('p', s, parent, 'fm-note');
    function title(s, meta) {
      const h = el('header', null, root, 'fm-head');
      el('h3', s, h, 'fm-title');
      if (meta) el('span', meta, h);
      return h;
    }
    function lead(label, value, detail, parent = root) {
      const block = el('div', null, parent, 'fm-lead');
      el('span', label, block);
      el('strong', value, block);
      el('p', detail, block);
    }
    function strip(items, parent = root) {
      const dl = el('dl', null, parent, 'fm-strip');
      for (const [label, value, sub, cls] of items) {
        const item = el('div', null, dl);
        el('dt', label, item);
        el('dd', value, item, cls);
        el('small', sub, item);
      }
    }
    function picker(parent, key, caption, values, def) {
      const label = el('label', caption, parent, 'fm-choice');
      const node = el('select', null, label);
      for (const v of values) el('option', v, node).value = v;
      node.value = values.includes(opts[key]) ? opts[key] : def;
      node.dataset.field = key;
      node.addEventListener('change', () => { opts[key] = node.value; });
      return node;
    }
    function grid(label, headers, parent = root) {
      const frame = el('div', null, parent, 'fm-scroll');
      frame.tabIndex = 0;
      frame.setAttribute('role', 'region');
      frame.setAttribute('aria-label', label);
      const table = el('table', null, frame, 'fm-grid');
      table.setAttribute('aria-label', label);
      const head = el('tr', null, el('thead', null, table));
      for (const h of headers) el('th', h, head).scope = 'col';
      const tbody = el('tbody', null, table);
      return (cells, highlight = false) => {
        const tr = el('tr', null, tbody, highlight ? 'fm-selected' : '');
        return cells.map((raw, i) => {
          const [v, detail, cls] = Array.isArray(raw) ? raw : [raw];
          const cell = el(i ? 'td' : 'th', v ?? missing, tr, cls);
          if (!i) cell.scope = 'row';
          if (detail) el('small', detail, cell);
          return cell;
        });
      };
    }
    function plot(label) {
      if (!lib) { text(label + '图表组件不可用，保留数值对照。'); return () => {}; }
      const node = el('div', null, root, 'fm-plot');
      node.setAttribute('role', 'img');
      node.setAttribute('aria-label', label);
      const chart = lib.init(node);
      charts.push(chart);
      return (labels, lines, unit, opt = {}) => {
        const zoom = labels.length > 600;
        chart.setOption({
          animation:false, textStyle:{fontFamily:'"Microsoft YaHei",sans-serif', fontSize:11},
          grid:{left:6, right:12, top:45, bottom:zoom ? 45 : 12, containLabel:true},
          legend:{type:'scroll', top:3, left:0, right:0, itemWidth:15, textStyle:{fontSize:11}},
          tooltip:{trigger:'axis', confine:true, renderMode:'richText', order:'valueDesc',
            valueFormatter:v => finite(v) ? num(v) + unit : '无观测'},
          xAxis:{type:'category', data:labels, boundaryGap:false, axisTick:{show:false},
            axisLine:{onZero:false, lineStyle:{color:'#c4cfdc'}},
            axisLabel:{hideOverlap:true, fontSize:10, color:'#506580', ...opt.x}},
          yAxis:{type:'value', scale:true, splitNumber:5, axisLabel:{formatter:'{value}' + unit, fontSize:10},
            splitLine:{lineStyle:{color:'#e5ecf2'}}, ...opt.y},
          dataZoom:zoom ? [{type:'slider', bottom:5, height:19, showDetail:false}] : [],
          series:lines.map(([name, data, color, more]) => ({
            name, type:'line', data, showSymbol:labels.length < 3, connectNulls:false, symbolSize:5,
            itemStyle:{color}, lineStyle:{color, width:2}, sampling:zoom ? 'lttb' : 'none',
            emphasis:{focus:'series'}, ...more
          }))
        }, {notMerge:true});
      };
    }
    return {root, el, num, pct, text, title, lead, strip, picker, grid, plot};
  }

  function recovery(v, current, peers, horizon, mode) {
    const {lead, text, num, pct, title, strip, picker, grid, plot} = v;
    const n = elapsed(current), level = current.recovered;
    const prior = p => p.path[p.zero + n]?.[0] < current.peak;
    const same = valid(peers.filter(prior).map(p => at(p, n))), mid = median(same);
    const {gap} = levels(current);
    const status = level >= 100 ? '已收复阶段高点' : level < 0 ? '跌破阶段低点' :
      finite(current.hits?.[2]) ? '收复高点后回落' : level >= 50 ? '已达半山腰' :
      finite(current.hits?.[1]) ? '跌回半山腰下方' :
      level < 25 && finite(current.hits?.[0]) ? '回补四分之一后回落' : '尚未回到半山腰';
    const relative = !finite(mid) ? '暂无同进度样本。' :
      same.length + ' 次历史同期修复中位数 ' + pct(mid) + '，本轮' +
      (Math.abs(level - mid) < .005 ? '与之持平。' :
        (level >= mid ? '高出 ' : '低于中位数 ') + num(Math.abs(level - mid)) + ' 个百分点。');
    lead('上证综指 · ' + (n ? '低点后第 ' + n + ' 个交易日' : '低点当日收盘'),
      '修复 ' + pct(level) + '，' + status, relative);
    const hit = current.hits?.[1];
    strip([
      ['阶段跌幅', pct(current.drop), current.peak + ' 至 ' + current.bottom, 'fm-down'],
      ['低点以来反弹', pct(current.rebound, true), '以低点为基数 · 收盘', tone(current.rebound)],
      ['跌幅修复比例', pct(level), '已收回的峰谷点差比例', 'fm-blue'],
      [gap > 0 ? '距半山腰还需涨' : '回到中点的变动', pct(gap, true),
        finite(hit) ? '首次回补一半：' + day(hit) : '峰谷中点尚未触及']
    ]);
    text('截至 ' + current.path.at(-1)[0] + ' · ' + horizon + ' · ' + mode +
      '。阶段跌幅＝低点 / 峰值 − 1；反弹＝收盘 / 低点 − 1；修复＝（收盘 − 低点）/（峰值 − 低点）。');

    const head = title('上证主跌浪后，收回了多少跌幅？', 'D 为低点交易日 · 修复 50% 即半山腰');
    const end = picker(head, 'fmPath', '对照至', [...new Set([n, 60, 120, 250, 500])].sort((a,b) => a-b).map(day),
      day(n > 60 ? n : 60));
    const draw = plot('上证综指与历史主跌浪的收盘修复路径');
    const colors = ['#61778e','#a56839','#7559a3','#098372','#b34462','#2089af'];
    const all = [current, ...peers];
    function redraw() {
      const last = end.value === 'D' ? 0 : Number(end.value.slice(2));
      const shifts = Array.from({length:last + 1}, (_, i) => i);
      const lines = all.map((p, i) => {
        const color = i ? colors[(i-1) % colors.length] : ink;
        const style = {lineStyle:{color, width:i ? 1.6 : 3, opacity:i ? .82 : 1}, z:i ? 2 : 6};
        if (!i) {
          style.markLine = {silent:true, symbol:'none', label:{show:false}, lineStyle:{color:'#8193a8'},
            data:[{yAxis:0}, {yAxis:50, lineStyle:{color:copper}}, ...(n <= last ? [{xAxis:day(n)}] : [])]};
          const k = Math.min(n, last);
          style.markPoint = {silent:true, symbol:'circle', symbolSize:8, label:{show:false},
            data:[{coord:[day(k), at(p, k)]}]};
        }
        return [i ? p.label : '本轮', shifts.map(j => at(p, j)), color, style];
      });
      draw(shifts.map(day), lines, '%', {y:{min:r => Math.min(0, Math.floor(r.min)), max:r => Math.max(50, Math.ceil(r.max))}});
    }
    end.onchange = redraw;
    redraw();
    const row = grid('同进度反弹与首次回补', ['阶段 / 峰至底','峰值日 / 低点日','阶段跌幅',
      day(n) + ' 反弹', day(n) + ' 修复','回补25%','回补50%','回补100%','最高修复 / 观察至']);
    for (const p of all) {
      const repair = at(p, n), ret = p === current ? p.rebound : bounce(p.drop, repair);
      const hits = [0, 1, 2].map(j => finite(p.hits?.[j]) ? day(p.hits[j]) : elapsed(p) >= 500 ? '窗内未达' : '尚未达');
      const excluded = p !== current && finite(repair) && !prior(p);
      row([[p === current ? '本轮' : p.label, p.days + ' 交易日' + (excluded ? ' · 不计中位数' : '')], [p.peak, p.bottom], pct(p.drop),
        [pct(ret, true), null, tone(ret)], [pct(repair), null, 'fm-blue'], ...hits,
        [pct(p.bestRate), day(elapsed(p)) + ' · ' + p.path.at(-1)[0]]], p === current);
    }
    text('反弹与修复均对齐本轮 ' + day(n) + '。剔除与本轮同低点的阶段，中位数只取同进度观察日早于本轮峰值的样本。' +
      '首次回补和最高修复另看各自已有收盘，最多到 D+500；D 表示低点当天。' +
      '阶段峰谷为指定区间内跨日最大跌幅，事后识别，不是当日可知的买卖信号。低于 0% 表示再创新低，超过 100% 表示越过原高点。');
  }

  function indices(v, rows, local, horizon, mode, through) {
    const {el, title, grid, text, pct, num} = v;
    const records = Object.values(rows).filter(p => usable(p, through)).sort((a,b) => b.recovered - a.recovered);
    const points = local && records.every(p => [p.high,p.low,p.mid,p.last].every(finite));
    const reached = records.filter(p => p.recovered >= 50).length;
    title('多指数半山腰', horizon + ' · ' + mode + ' · ' + through);
    if (!records.length) { text('当前窗口内没有可核对的跨日峰谷。'); return; }
    text(reached + ' / ' + records.length + ' 个指数收盘已回到或超过峰谷中点。' +
      (points ? '本机单位为指数点。' : '各指数独立归一化，阶段峰值＝100.00。') +
      '按修复比例排序，各自峰谷日不同。');
    const row = grid('指数峰谷和半山腰', ['指数','修复比例','阶段峰值','低点','半山腰','最新收盘','至中点变动','阶段跌幅','低点反弹']);
    for (const p of records) {
      const {normalized,gap} = levels(p);
      const values = points ? [p.high,p.low,p.mid,p.last] : normalized;
      const cells = row([[p.label, day(elapsed(p))], pct(p.recovered), [num(values[0]),p.peak],
        [num(values[1]),p.bottom],num(values[2]),num(values[3]),[pct(gap,true),gap > 0 ? '仍需上涨' : '已达中点'],
        pct(p.drop),pct(p.rebound,true)], p.label === SH);
      const track = el('div', null, cells[1], 'fm-track');
      const bar = el('i', null, track, p.recovered >= 50 ? 'fm-over' : '');
      bar.style.width = Math.min(100, Math.max(0,p.recovered)) + '%';
    }
    text('条形以 0% 至 100% 表示峰谷区间，竖线为 50%。至中点变动＝中点 / 最新收盘 − 1，负数表示已站上中点。');
  }

  // Windows use a common session on or before each calendar anniversary.
  function anniversary(date, years) {
    const d = new Date(date + 'T00:00:00Z'), m = d.getUTCMonth();
    d.setUTCFullYear(d.getUTCFullYear() - years);
    if (d.getUTCMonth() !== m) d.setUTCDate(0);
    return d.toISOString().slice(0,10);
  }
  const lastBefore = (ds, d) => ds.findLastIndex(s => s <= d);
  function performance(ds, path, a, b) {
    let peak = path[a], drawdown = 0, mean = 0, ss = 0;
    for (let j = a + 1; j <= b; ++j) {
      peak = Math.max(peak, path[j]);
      drawdown = Math.min(drawdown, 100 * (path[j] / peak - 1));
      const ret = path[j] / path[j-1] - 1, diff = ret - mean;
      mean += diff / (j - a);
      ss += diff * (ret - mean);
    }
    const days = (Date.parse(ds[b]) - Date.parse(ds[a])) / 86400000;
    const ratio = path[b] / path[a];
    return [100 * (ratio - 1), days >= 365 ? 100 * (ratio ** (365.2425 / days) - 1) : null,
      drawdown, b - a > 1 ? 100 * Math.sqrt(250 * ss / (b - a - 1)) : null];
  }

  function comparison(v, sample, until) {
    const {root, el, title, picker, grid, text, lead, plot, num, pct} = v;
    const head = title('沪深300全收益与二级债基', '同日对齐 · 期初净值 1,000.00');
    const b = sample?.dates ? lastBefore(sample.dates, until) : -1;
    const ds = sample?.dates?.slice(0, b + 1), paths = sample?.series?.map(p => p.slice(0, b + 1));
    if (b < 1 || paths?.length !== 2 ||
        paths.some(p => p.length !== ds.length || p.some(x => !finite(x) || x <= 0))) {
      text('截至 ' + until + ' 未取得完整共同净值区间，不拼接其他债基序列。');
      return;
    }
    const names = [EQUITY, BOND], first = ds[0].slice(0,4);
    const windows = new Map([['全部共同期', [0]]]);
    const alt = first === '2008' ? ds.findIndex(d => d.startsWith('2009-')) : -1;
    if (alt > 0 && alt < b) windows.set('2009 年起', [alt]);
    // Roll each calendar anchor independently, never shift a holiday-adjusted session.
    const yearsAgo = y => lastBefore(ds,anniversary(ds[b],y));
    for (const y of [10,5,3,1]) {
      const a = yearsAgo(y);
      if (a >= 0 && a < b) windows.set('近' + y + '年', [a,yearsAgo(y + 1)]);
    }
    const dec = y => lastBefore(ds,(Number(ds[b].slice(0,4)) - y) + '-12-31');
    if (dec(1) >= 0 && dec(1) < b) windows.set('今年以来', [dec(1),dec(2)]);
    const moves = (a, z) => paths.map(p => 100 * (p[z] / p[a] - 1));
    const spread = pair => pair[0] - pair[1];
    const choice = picker(head,'fmWealth','净值窗口',[...windows.keys()],'全部共同期');
    const headline = el('div', null, root);
    const draw = plot('股债同起点归一化净值');
    const metrics = el('div', null, root);
    function change() {
      const [a] = windows.get(choice.value), dates = ds.slice(a);
      const data = paths.map(p => p.slice(a).map(x => 1000 * x / p[a]));
      const rows = paths.map((p, i) => {
        const values = performance(ds, p, a, b);
        if (!a && ds.length === sample.dates.length && sample.metrics?.[i]?.every(finite)) {
          const original = sample.metrics[i];
          values[0] = original[0];
          if (values[1] !== null) values[1] = original[1];
          values[2] = original[2];
        }
        return values;
      });
      const delta = rows[0][0] - rows[1][0];
      headline.replaceChildren();
      lead(ds[a] + ' 至 ' + ds[b] + ' · ' + dates.length + ' 个共同交易日',
        Math.abs(delta) < .005 ? '股债累计收益持平' :
          (delta > 0 ? EQUITY : BOND) + '累计领先 ' + num(Math.abs(delta)) + ' 个百分点',
        '期间最大回撤：' + EQUITY + ' ' + pct(rows[0][2]) + '，' + BOND + ' ' + pct(rows[1][2]) + '。', headline);
      draw(dates, names.map((name,i) => [name,data[i],i ? teal : blue]), '',
        {x:{formatter:d => dates.length > 90 ? d.slice(0,7) : d}});
      metrics.replaceChildren();
      const row = grid('同窗口风险与回报', ['样本','期末净值','累计收益','年化收益','最大回撤','年化波动率'], metrics);
      rows.forEach(([ret,cagr,dd,vol],i) => row([names[i],num(data[i].at(-1)),[pct(ret,true),null,tone(ret)],
        finite(cagr) ? pct(cagr,true) : '不足一年',pct(dd),pct(vol)]));
    }
    choice.onchange = change;
    change();
    if (windows.has('2009 年起')) {
      const x = moves(0,b), y = moves(alt,b);
      const explain = el('p', null, root, 'fm-callout');
      el('strong','起点效应',explain);
      el('span', ds[0] + ' 起算包含 2008 年的下跌，股、债累计收益分别为 ' + pct(x[0],true) + '、' + pct(x[1],true) +
        '；改从 ' + ds[alt] + ' 到同一终点，分别为 ' + pct(y[0],true) + '、' + pct(y[1],true) + '。' +
        (spread(x) * spread(y) < 0 ? '领先方随起点反转。' : '') + '单一起点不能代表所有持有期。', explain);
    }
    text('二级债基为混合债券型二级基金指数。仅用共同收盘，不以非纯债基金补史。年化收益按实际天数复合折算；波动率为日收益样本标准差 × √250；最大回撤按窗口内收盘峰值计算。');
    title('可比窗口同比', '累计收益 · 股债差＝股减债，单位为百分点');
    const row = grid('股债持有期同比', ['窗口','本期 / 上年同期','股本期','债本期','股债差','股上年同期','债上年同期','股债差同比变化']);
    const priorB = yearsAgo(1);
    for (const [label,[a,priorA]] of windows) {
      if (priorA == null) continue;
      const cur = moves(a,b), prev = priorA >= 0 && priorB > priorA ? moves(priorA,priorB) : null;
      const diff = prev ? spread(cur) - spread(prev) : null;
      row([label,[ds[a] + ' 至 ' + ds[b],prev ? ds[priorA] + ' 至 ' + ds[priorB] : '同期样本不足'],
        pct(cur[0],true),pct(cur[1],true),num(spread(cur)),pct(prev?.[0],true),pct(prev?.[1],true),[num(diff),null,tone(diff)]]);
    }
    text('本期和上年同期均从截止日按自然年独立回推，休市取此前最近共同收盘。今年以来及其同期分别从各自上年末收盘起算。多年窗口彼此重叠，差值同比不是年化增速。');
  }

  window.flowMarket = function(ctx) {
    const {data, select, privateView} = ctx, model = data.flowMarket;
    const v = view(ctx, 'fm-market');
    if (!model?.through || (data.asof && model.through > data.asof)) {
      v.text('本期尚无可核对的共同交易日，不引用较晚快照。');
      return;
    }
    const until = cutoff(data.asof || model.through,ctx.asOf);
    if (model.through > until) {
      v.text('回看至 ' + until + '，暂无当期峰谷快照，不引用此后识别的主跌段。');
      comparison(v, model.comparison, until);
      return;
    }
    const mode = select('fmMode','峰谷口径',['日内高低','收盘'],'日内高低');
    const horizon = select('fmWindow','主跌窗口',['120 交易日','250 交易日','500 交易日'],'250 交易日');
    const key = mode === '收盘' ? 'close' : 'range';
    const rows = model.windows?.[key]?.[horizon.split(' ')[0]] || {};
    const history = (model.history?.[key] || []).filter(p =>
      usable(p,model.through) && p.bottom !== rows[SH]?.bottom);
    if (usable(rows[SH],model.through)) recovery(v,rows[SH],history,horizon,mode);
    else v.text('截至 ' + model.through + '，当前窗口没有可核对的上证跨日主跌段。');
    indices(v, rows, privateView && !model.normalized && data.audience !== 'public', horizon, mode, model.through);
    comparison(v, model.comparison, until);
  };

  // Policy small multiples are independent of the host's original event chart.
  const radius = 105;
  function eventSource(e) {
    if (!/^https:\/\//i.test(e.url || '')) return null;
    let path;
    try { path = new URL(e.url).pathname; } catch { return null; }
    // A date in a government archive URL identifies the page, not the disclosure time.
    const stamp = path.match(/\/t(\d{4})(\d{2})(\d{2})_\d+\.s?html?$/i);
    const day = stamp ? stamp.slice(1).join('-') : null;
    return {day, label:day && day > e.day ? '回顾来源' : '公开来源'};
  }

  function eventPath(p, eventDay, through) {
    if (!p?.dates || !Number.isInteger(p.zero) || p.zero < 1 || p.dates[p.zero] !== eventDay ||
        p.line?.length !== p.dates.length || p.line[p.zero - 1] !== 0) return null;
    const values = [], dates = [];
    for (let j = -radius; j <= radius; j++) {
      const k = p.zero + j, d = p.dates[k];
      const known = d && d <= through && finite(p.line[k]);
      values.push(known ? p.line[k] : null);
      dates.push(known ? d : null);
    }
    const first = values.findIndex(finite), end = values.findLastIndex(finite);
    return first < 0 ? null : {values, dates, first, end, clipped:p.dates.at(-1) > through};
  }
  function bounds(paths) {
    const values = paths.flatMap(p => p ? valid(p.values) : []);
    const hi = Math.max(0, ...values), lo = Math.min(0, ...values);
    const step = hi-lo > 40 ? 10 : hi-lo > 15 ? 5 : 2;
    return [Math.floor(lo / step - .05) * step, Math.ceil(hi / step + .05) * step];
  }
  function mini(v, parent, paths, names, range, event) {
    const {el,pct} = v;
    const svg = (tag, attrs, label) => {
      const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [k,a] of Object.entries(attrs)) node.setAttribute(k, a);
      if (label != null) node.textContent = label;
      return node;
    };
    const panel = svg('svg',{viewBox:'0 0 350 146',class:'fm-mini',tabindex:0,role:'img',
      'aria-label':event.day + ' ' + event.title + '，两指数相对 T 前收盘变化，单位百分比'});
    parent.append(panel);
    const [lo,hi] = range;
    const x = i => 36 + 308 * i / (2 * radius), y = n => 9 + 112 * (hi-n) / (hi-lo);
    for (const value of [hi, 0, lo]) {
      panel.append(svg('line',{x1:36,x2:344,y1:y(value),y2:y(value),stroke:value ? '#e3eaf1' : '#a2b0c1'}));
      if (value || Math.min(hi,-lo)/(hi-lo) > .105) {
        panel.append(svg('text',{x:31,y:y(value)+3,'text-anchor':'end'},value + '%'));
      }
    }
    panel.append(svg('line',{x1:x(radius),x2:x(radius),y1:5,y2:123,stroke:copper,'stroke-dasharray':'4 2'}));
    for (const [i,anchor] of [[0,'start'],[radius,'middle'],[2*radius,'end']]) {
      panel.append(svg('text',{x:x(i),y:139,'text-anchor':anchor,fill:i === radius ? copper : '#526983'},offset(i-radius)));
    }
    for (const j of [1,0]) {
      const p = paths[j];
      if (!p) continue;
      const color = j ? teal : blue;
      let d = '';
      p.values.forEach((a,i) => {
        if (finite(a)) d += (finite(p.values[i-1]) ? 'L' : 'M') + x(i).toFixed(2) + ',' + y(a).toFixed(2);
      });
      panel.append(svg('path',{d,fill:'none',stroke:color,'stroke-width':j ? 1.35 : 1.9,'stroke-linejoin':'round'}));
      if (finite(p.values[radius])) panel.append(svg('circle',{cx:x(radius),cy:y(p.values[radius]),r:3,fill:color,stroke:'#fff'}));
    }
    const marker = svg('line',{y1:6,y2:122,stroke:ink,visibility:'hidden'});
    panel.append(marker);
    const status = el('div',null,parent,'fm-read');
    let position;
    function show(i) {
      i = Math.max(0,Math.min(2 * radius,i));
      if (position === i) return;
      position = i;
      marker.setAttribute('x1',x(i));
      marker.setAttribute('x2',x(i));
      marker.setAttribute('visibility',i === radius ? 'hidden' : 'visible');
      const stamp = paths[0]?.dates[i] || paths[1]?.dates[i];
      status.textContent = offset(i-radius) + ' · ' + (stamp || '无观测') + '  ' +
        names.map((name,j) => name + ' ' + pct(paths[j]?.values[i],true)).join('  ');
    }
    show(radius);
    panel.onpointermove = e => {
      const box = panel.getBoundingClientRect();
      show(Math.round(((e.clientX - box.left) * 350 / box.width - 36) * 2 * radius / 308));
    };
    panel.onpointerleave = panel.onblur = () => show(radius);
    panel.onkeydown = e => {
      if (!['ArrowLeft','ArrowRight','Home'].includes(e.key)) return;
      e.preventDefault();
      show(e.key === 'Home' ? radius : position + (e.key === 'ArrowLeft' ? -1 : 1));
    };
  }

  window.flowPolicy = function(ctx) {
    const {data, val} = ctx, model = data.flowMarket;
    const v = view(ctx, 'fm-policy'), {el,root,title,lead,text,pct,picker} = v;
    const until = cutoff(data.asof || model?.through,ctx.asOf);
    const events = (data.stability || []).filter(e => e.day <= until);
    const focus = val('rescueIndex',[CSI,SH],CSI), names = [focus, focus === CSI ? SH : CSI];
    const active = val('rescueDate',events.map(e => e.day),events.at(-1)?.day);
    const head = title('稳市事件前后 105 个交易日', events.length + ' 个重点事件 · ' + focus + ' 为主线');
    if (!events.length) { text('当前没有可核验的重点事件。'); return; }
    const axis = picker(head, 'fmPolicyAxis', '纵轴', ['统一刻度','逐图刻度'], '统一刻度');
    const through = model?.through && (!data.asof || model.through <= data.asof)
      ? cutoff(model.through, until) : null;
    const map = new Map((model?.policy || []).map(item => [item.day,item]));
    const samples = events.map(e => ({
      e, paths:names.map(name => through ? eventPath(map.get(e.day)?.[name], e.day, through) : null)
    }));
    const main = samples.map(r => r.paths[0]).filter(Boolean);
    const finished = main.filter(p => p.values.every(finite)).length;
    let overlaps = 0;
    for (const [i,a] of main.entries()) {
      for (const b of main.slice(i+1)) {
        if (a.dates[a.first] <= b.dates[b.end] && b.dates[b.first] <= a.dates[a.end]) overlaps++;
      }
    }
    const checkpoints = [0,5,20,60,105].map(k => {
      const values = valid(main.map(p => p.values[radius+k]));
      return {k, n:values.length, positive:values.filter(x => x > 0).length, mid:median(values)};
    });
    const end = checkpoints.at(-1);
    lead((through ? (through < model.through ? '回看至 ' : '行情截至 ') + through : '长窗口行情待核验') + ' · ' + finished + ' 个完整双边窗口',
      end.n ? focus + '在 T+105 的中位涨跌为 ' + pct(end.mid,true) : '尚无可核对的 T+105 收盘',
      '各时点仅统计有值样本。已观测区间有 ' + overlaps + ' 对事件重叠，不能当作独立试验或政策因果证据。');
    const metrics = el('dl',null,root,'fm-strip fm-checkpoints');
    for (const {k,n,positive,mid} of checkpoints) {
      const d = el('div',null,metrics);
      el('dt',offset(k) + ' 中位数',d);
      el('dd',pct(mid,true),d,tone(mid));
      el('small',n ? positive + ' 涨 / ' + n + ' 有值' : '无有效样本',d);
    }
    const legend = el('div',null,root,'fm-legend');
    names.forEach((name,j) => el('span',name,legend,j ? 'fm-second' : 'fm-first'));
    el('span','T 事件日',legend,'fm-event');
    el('span','0% 为 T 前一交易日收盘',legend);
    text('T 是事件交易日。链接日期仅据来源页网址标识，晚于 T 的材料标为回顾来源。首次披露时点未核实，T 日涨跌不视为公告反应。未到期和缺行情均不延长曲线。');
    const gallery = el('div',null,root,'fm-gallery');
    const common = bounds(samples.flatMap(r => r.paths));
    function draw() {
      gallery.replaceChildren();
      for (const {e,paths} of samples) {
        const item = el('article',null,gallery,'fm-case' + (active === e.day ? ' fm-active' : ''));
        const top = el('header',null,item);
        el('time',e.day,top).dateTime = e.day;
        el('span',e.kind,top);
        const ref = eventSource(e), later = ref?.day && ref.day > until;
        if (ref && !later) {
          const source = el('a',ref.label,top);
          source.href = e.url;
          source.target = '_blank';
          source.rel = 'noopener noreferrer';
          source.setAttribute('aria-label',e.day + ' 事件' + ref.label);
        }
        el('h4',e.title,item);
        el('p',later ? '截至回看日无同期来源可核' : ref?.day ? '链接日期 ' + ref.day +
          (ref.day > e.day ? ' · 事后资料' : '') : '链接未标明日期',item,'fm-source');
        if (paths.some(Boolean)) {
          mini(v,item,paths,names,axis.value === '统一刻度' ? common : bounds(paths),e);
        } else {
          text('缺少可核验的事件窗口，保留原事件信息。',item);
        }
        const p = paths[0], strip = el('div',null,item,'fm-outcomes');
        for (const k of [5,20,60,105]) {
          const value = p?.values[radius+k];
          const pending = p && p.end < radius+k && (p.dates[p.end] === through || p.clipped);
          const col = el('div',null,strip);
          el('span',offset(k),col);
          el('b',finite(value) ? pct(value,true) : pending ? '未到期' : '缺观测',col,tone(value));
        }
        text(focus + (p ? ' · ' + offset(p.first-radius) + ' 至 ' + offset(p.end-radius) +
          ' · 截至 ' + p.dates[p.end] : ' · 暂无可核验路径'), item);
        if (e.fact && !later && active !== e.day) el('p',e.fact,item,'fm-fact');
      }
    }
    axis.onchange = draw;
    draw();
  };
})();

;
/* Active and passive ETF baskets are distinct. Only synchronized projections reach this view. */
(() => {
'use strict';
const base='https://raw.githubusercontent.com/telltellfish/telltellfish.github.io/refs/heads/codex/active-etf-minute/';
const sum=vs=>vs.reduce((a,b)=>a+b,0), valid=Number.isFinite;
const running=vs=>{let t=0;return vs.map(x=>(t+=x)/1e8)};
const shanghai=(ts=Date.now())=>new Date(ts).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'});
const list=(v,n,f)=>Array.isArray(v)&&v.length===n&&v.every(f);
const money=v=>Number.isSafeInteger(v)&&v>=0&&v<18e12;
const sign=p=>!valid(p)||Math.abs(p)<.005?'':p>0?'fa-up':'fa-down';
const num2=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2,minimumFractionDigits:2});
const fmt=v=>valid(v)?num2.format(Math.abs(v)<.005?0:v):'—';
const sg=v=>valid(v)?(v>=.005?'+':'')+fmt(v):'—';
const rate=(v,b)=>b>0&&valid(v)?100*(v/b-1):null;
const ratio=v=>valid(v)?sg(v)+'%':'—';
const avg=vs=>vs.length&&vs.every(valid)?sum(vs)/vs.length:null;
function checked(j,clock,codes) {
  const n=j?.amount?.length;
  const percent=v=>valid(v)&&Math.abs(v)<100;
  if(!n||n>clock.length||clock[n-1]!==j.time||!/^\d{4}-\d{2}-\d{2}$/.test(j.day)||
     !list(j.amount,n,money)||!list(j.pct,n,percent)||
     !list(j.rows,codes.length,(r,i)=>Array.isArray(r)&&r.length===5&&r[0]===codes[i]&&
     money(r[1])&&money(r[2])&&r[2]<=r[1]&&percent(r[3])&&list(r[4],Math.ceil(n/5),money)&&
     r[2]<=r[4].at(-1)&&Math.abs(sum(r[4])-r[1])<=(r[4].length+1)/2)||
     Math.abs(sum(j.rows.map(r=>r[1]))-sum(j.amount))>(n+codes.length)/2||
     Math.abs(sum(j.rows.map(r=>r[2]))-j.amount.at(-1))>10)throw Error('未通过分时校验');
  for(let i=0;i<n;i+=5)if(Math.abs(sum(j.rows.map(r=>r[4][i/5]))-sum(j.amount.slice(i,i+5)))>12)throw Error('分布不一致');
  return j;
}
function options(sel,values,key) {
  sel.replaceChildren(...values.map(([v,text])=>new Option(text,v)));
  if(values.some(x=>x[0]===key))sel.value=key;
}
function bars(bins,n){
  const high=Math.max(...bins,1);
  return '<span class="fa-mini" title="每 5 个交易分钟成交额，右侧为最新，灰色为未交易">'+
    Array.from({length:49},(_,i)=>i<bins.length?'<i style="height:'+Math.max(bins[i]?4:0,bins[i]*100/high)+'%" title="'+
    fmt(bins[i]/10000)+' 万元"></i>':'<i class="fa-future"></i>').join('')+'</span>';
}
function header(title,suffix) {
  return '<div class="fa-head"><h3>'+title+'</h3><span>'+suffix+'</span></div>';
}

window.flowActive=({data,root,esc,selectedDate,onDay})=>{
  if(!data?.tapes?.length)return;
  const out=document.createElement('section');
  out.className='fa-tape';root.append(out);
  const {products,calendar,clock}=data,codes=Object.keys(products).sort();
  const staticDays=new Map(data.tapes.map(j=>[j.day,checked(j,clock,codes)]));
  const pin=selectedDate(),lastStatic=data.tapes.at(-1);
  let day=pin?data.tapes.findLast(t=>t.day<=pin)?.day:lastStatic.day;
  if(!day){out.textContent='该复盘日尚无完整主动 ETF 分时。最早收录 '+data.tapes[0].day+'。';return}
  out.innerHTML='<div class="fa-head"><h3>主动 ETF 成交分时</h3><div class="fa-tools">'+
    '<label>交易日<select aria-label="主动ETF交易日"></select></label>'+
    '<label>对照<select aria-label="主动ETF累计对照"></select></label>'+
    '<button type="button" class="fa-refresh"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-activity"></use></svg>立即刷新</button>'+
    '<button type="button" class="fa-auto">暂停自动</button></div></div>'+
    '<div class="fa-state" role="status"></div><div class="fa-numbers"></div>'+
    '<div class="fa-plot" role="img" aria-label="主动ETF分钟成交与上证综指涨跌、累计成交对比"></div>'+
    '<p class="fa-note"></p><div class="fa-pace"></div><div class="fa-rank"></div><div class="fa-styles"></div>';
  const $=s=>out.querySelector(s);
  const [pick,ref]=out.querySelectorAll('select');
  const box=$('.fa-plot'),graph=echarts.init(box,null,{renderer:'canvas'});
  const status=$('.fa-state'),auto=$('.fa-auto'),button=$('.fa-refresh');
  let stopped=false,busy=false,manual=!!pin,pause=false,ctrl=null,live=null,mode='mean';
  let order=1,desc=true;
  const active=()=>live?.day===day&&day>lastStatic.day?live:staticDays.get(day);
  const dates=()=>[...new Set(live?.day>lastStatic.day?[...calendar,live.day]:calendar)].sort();
  const sessions=()=>dates().filter(d=>d<=day);
  const prev=()=>{
    const rows=[];
    const prior=sessions().filter(d=>d<day);
    if(active()===live&&live.previous!==prior.at(-1))return [];
    for(const d of prior.reverse()){
      if(!staticDays.has(d))break;
      rows.unshift(staticDays.get(d));
    }
    return rows;
  };
  function state(text='') {
    const x=active(),now=shanghai(),recent=now.slice(0,10)===x.day;
    const lag=Date.now()-Date.parse(day+'T'+x.time+':00+08:00');
    const midday=recent&&x.time==='11:30'&&now.slice(11,16)<'13:03';
    const closed=x.time==='15:00'&&x.amount.length===clock.length;
    const flag=closed?(recent?'收盘':'历史收盘'):!recent||now.slice(11,16)>='15:01'?'尾盘未齐':
          midday?'午间休市':lag>=200000?'等待下一完整分钟':'盘中';
    status.dataset.asof='分时 '+day+' '+x.time;
    const stamp=document.getElementById('stamp');
    if(stamp&&!pin&&out.isConnected)stamp.textContent=status.dataset.asof;
    if(!text&&!manual&&!recent&&now.slice(11,16)>='09:31'&&new Date(now.slice(0,10)+'T00:00Z').getUTCDay()%6)
      text='今日暂未收到完整快照';
    status.innerHTML='<strong>'+day+' '+x.time+' · '+flag+'</strong>　18 只 · 与宽基样本分开统计'+
       (text?'　'+esc(text):'')+(busy?'　正在核对':'');
    auto.disabled=manual;auto.textContent=manual?'回看中':pause?'恢复自动':'暂停自动';
    button.disabled=busy;button.title='检查最新完整分钟，历史回看保持当前日期';
  }
  function chart(){
    const x=active(),past=prev().slice(-20),mean=past.length===20;
    const chosen=mode==='mean'?null:staticDays.get(mode);
    const refValues=chosen?chosen.amount:mean?clock.map((_,i)=>avg(past.map(t=>t.amount[i]))):null;
    const label=chosen?chosen.day:'前20日均值',m=x.amount.length;
    const total=sum(x.amount)/1e8,baseValue=refValues?sum(refValues.slice(0,m))/1e8:null;
    const diff=rate(total,baseValue),top=x.rows.reduce((a,b)=>a[1]>=b[1]?a:b);
    const name=products[top[0]][0].replace('主动ETF',' · ');
    $('.fa-numbers').innerHTML=[
      ['累计成交（亿元）',fmt(total),'单分钟 '+fmt(x.amount.at(-1)/1e4)+' 万元'],
      ['较'+label+'同时刻',ratio(diff),baseValue===null?'前序完整日 '+past.length+' / 20':fmt(baseValue)+' 亿元',sign(diff)],
      ['成交居首',esc(name),fmt(top[1]/1e8)+' 亿元 · 占 '+(total?fmt(top[1]/1e6/total)+'%':'—'),'fa-short'],
      ['上证综指',ratio(x.pct.at(-1)),'相对前收',sign(x.pct.at(-1))]
    ].map(([k,v,n,cl])=>'<div><span>'+k+'</span><b class="'+(cl||'')+'">'+v+'</b><small>'+n+'</small></div>').join('');
    const thin=box.clientWidth<585;
    const points=thin?['09:30','10:30','11:30','14:00','15:00']:
       ['09:30','10:00','10:30','11:00','11:30','13:30','14:00','14:30','15:00'];
    const ticks=(i,t)=>points.includes(t);
    const axes=[0,1].map(i=>({type:'category',gridIndex:i,data:clock,axisLine:{lineStyle:{color:'#cfd9e6'}},
      axisTick:{show:false},axisLabel:{show:i===1,interval:ticks,hideOverlap:true,color:'#55657d',fontSize:11}}));
    const value=(gridIndex,name,position='left')=>({gridIndex,type:'value',name,position,splitNumber:3,
      nameTextStyle:{color:'#566986',fontSize:11,align:position==='right'?'right':'left'},
      axisLabel:{color:'#526682',fontSize:10,formatter:v=>fmt(v)},splitLine:{show:position==='left',lineStyle:{color:'#e9eef4'}}});
    const line=(name,color,yAxisIndex,arr,xAxisIndex)=>({name,type:'line',color,yAxisIndex,xAxisIndex,
        showSymbol:false,symbolSize:4,lineStyle:{width:1.9},data:arr,z:4});
    const lineName='累计成交',barName='分钟成交',idxName='上证涨跌';
    const series=[
      {type:'bar',name:barName,color:'#5d77cf',barWidth:'76%',data:x.amount.map(v=>v/1e4)},
      line(idxName,'#db5b39',1,x.pct,0),
      line(lineName,'#205dba',2,running(x.amount),1)
    ];
    if(refValues)series.push({...line(label,'#82551f',2,running(refValues),1),lineStyle:{width:1.8,type:'dashed'}});
    graph.setOption({
      animation:false,grid:[{left:thin?60:76,right:thin?40:58,top:thin?77:55,height:thin?126:141},
        {left:thin?60:76,right:thin?40:58,top:thin?247:241,bottom:30}],
      legend:{top:0,left:0,itemWidth:15,itemHeight:9,textStyle:{fontSize:11,color:'#405570'},itemGap:thin?9:17},
      axisPointer:{link:[{xAxisIndex:'all'}]},xAxis:axes,
      yAxis:[value(0,'万元'),value(0,'较昨收 %','right'),value(1,'累计 · 亿元')],
      tooltip:{trigger:'axis',confine:true,formatter:p=>{
        const i=p[0]?.dataIndex;
        if(!Number.isInteger(i))return '';
        return '<strong>'+clock[i]+'</strong>'+p.filter(v=>valid(v.value)).map(v=>'<br>'+v.marker+
          v.seriesName+' '+(v.seriesName===idxName?ratio(v.value):fmt(v.value)+(v.seriesName===barName?' 万元':' 亿元'))).join('');
      }},series
    },true);
    $('.fa-note').textContent='成交额衡量交易活跃度，不代表资金净流入。'+
       (refValues?'对照日显示完整路径，差幅只取截至 '+x.time+' 的累计值。':'尚无连续 20 个已核交易日，均线留空。')+
       (day>lastStatic.day?' 盘中排名未经收盘日线复核。':' 已逐只对账日线。');
  }
  function pace(){
    if(!data.styleTurn)return;
    const x=active(),m=x.amount.length-1,sumAll=sum(x.amount),history=prev().slice(-20);
    const refDays=mode==='mean'?(history.length===20?history.map(d=>d.day):[]):[mode];
    const label=mode==='mean'?'前20日均值':mode;
    const groups=[...new Set(codes.map(k=>products[k][1]))];
    const values=groups.map(name=>{
      const rows=x.rows.filter(r=>products[r[0]][1]===name);
      const total=sum(rows.map(r=>r[1])),last=sum(rows.map(r=>r[2]));
      const ref=avg(refDays.map(d=>data.styleTurn[d]?.[name]?.[m]));
      const move=avg(rows.map(r=>r[3]));
      return {name,total,last,ref,diff:rate(total,ref),share:sumAll?100*total/sumAll:null,
         n:rows.length,up:rows.filter(r=>r[3]>0).length,move};
    }).sort((a,b)=>b.total-a.total);
    const prior=$('.fa-pace .fa-scroll')?.scrollLeft||0;
    $('.fa-pace').innerHTML=header('风格成交对照',day+' '+x.time+' · 对比'+label+'同刻')+
      '<div class="fa-scroll"><table><thead><tr><th>风格</th><th>累计（万）</th><th>成交占比</th>'+
      '<th>同刻对照（万）</th><th>相对变化</th><th>最新分钟（万）</th><th>上涨 / 样本</th>'+
      '<th>等权涨跌</th></tr></thead><tbody>'+values.map(g=>
        '<tr><th>'+esc(g.name)+'</th><td><b>'+fmt(g.total/1e4)+'</b></td>'+
        '<td><span class="fa-pct"><i style="width:'+Math.min(g.share||0,100)+'%"></i>'+
        '<span>'+(valid(g.share)?fmt(g.share)+'%':'—')+'</span></span></td>'+
        '<td>'+(valid(g.ref)?fmt(g.ref/1e4):'—')+'</td><td class="'+sign(g.diff)+'">'+ratio(g.diff)+'</td>'+
        '<td>'+fmt(g.last/1e4)+'</td><td>'+g.up+' / '+g.n+'</td>'+
        '<td class="'+sign(g.move)+'">'+ratio(g.move)+'</td></tr>').join('')+'</tbody></table></div>'+
      '<p class="fa-note">五类按产品策略互斥划分。相对变化比较同一组、同一交易分钟的累计成交。样本只有 1 只时只代表该产品。'+
        (!refDays.length?'连续历史未满 20 日，暂无同刻均值。':'')+'</p>';
    $('.fa-pace .fa-scroll').scrollLeft=prior;
  }
  function heat(){
    const target=$('.fa-styles');
    const offset=target.querySelector('.fa-scroll')?.scrollLeft;
    const through=Object.keys(data.styles).filter(d=>d<=day).sort().at(-1);
    const ds=sessions().filter(d=>d<=through).slice(-20);
    if(!ds.length){target.replaceChildren();return}
    const group=['均衡','价值','红利','质量','成长','合计'];
    const view=group.map(style=>{
      const idx=codes.map((k,i)=>style==='合计'||products[k][1]===style?i:-1).filter(i=>i>=0);
      const a=ds.map(d=>data.styles[d]?.[style]||[null,null]);
      return {style,n:idx.length,a};
    });
    const max=Math.max(...view.slice(0,-1).flatMap(v=>v.a.map(([f])=>Math.abs(f||0))),.0001);
    const d=ds.at(-1);
    target.innerHTML=header('风格净申赎 · 近 20 个交易日',d+' · 亿元')+
      '<div class="fa-scroll fa-tiles"><table><thead><tr><th>风格</th>'+ds.map(t=>'<th>'+t.slice(5)+'</th>').join('')+
      '<th>近5日</th><th>近20日</th><th>管理规模</th></tr></thead><tbody>'+view.map(({style,n,a})=>{
        const window=v=>{const vs=a.slice(-v).map(r=>r[0]);const x=vs.length===v&&vs.every(valid)?sum(vs):null;
          return '<td class="'+sign(x)+'">'+sg(x)+'</td>'};
        return '<tr><th>'+style+' <small>'+n+'只</small></th>'+a.map(([x],i)=>{
          const t=valid(x)?Math.min(1,Math.sqrt(Math.abs(x)/max)):0;
          const color=valid(x)&&Math.abs(x)>=.005?(x>0?'196,43,60':'9,120,108'):'234,239,246';
          return '<td title="'+ds[i]+' '+style+' '+sg(x)+' 亿元" style="background:rgba('+color+','+
           (valid(x)?(.055+t*.87):0)+');color:'+(t>.72?'white':'#152c47')+'">'+sg(x)+'</td>';
        }).join('')+window(5)+window(20)+'<td>'+fmt(a.at(-1)[1])+'</td></tr>';
      }).join('')+'</tbody></table></div><p class="fa-note">按基金策略名称互斥归类。红为净申购，绿为净赎回；同一颜色深度代表相同绝对金额。规模对应 '+d+'，缺少份额或净值不记作零。</p>';
    const box=target.querySelector('.fa-scroll');box.scrollLeft=offset??box.scrollWidth;
  }
  function ranking(){
    const x=active(),past=prev(),total=sum(x.amount);
    const rows=x.rows.map(([code,amt,last,move,spark],i)=>{
      const history=past.map(t=>t.rows[i][1]/1e8);
      return [code,amt/1e8,total?amt*100/total:null,last/1e4,move,spark,history.at(-1),history.at(-2),
         history.length>=20?avg(history.slice(-20)):null];
    });
    const titles=['基金 / 代码','累计（亿）','占比','最新分钟（万）','较昨收','日内成交分布','前1日（亿）','前2日（亿）','前20日均（亿）'];
    rows.sort((a,b)=>{
      const u=a[order],v=b[order];
      if(u==null||v==null)return (u==null)-(v==null);
      return (desc?-1:1)*(order===0?u.localeCompare(v):u-v)||a[0].localeCompare(b[0]);
    });
    const board=$('.fa-rank'),offset=board.querySelector('.fa-scroll')?.scrollLeft||0;
    board.innerHTML=header('单只成交排名',day+' '+x.time+' · 18 只')+
       '<div class="fa-scroll"><table><thead><tr>'+titles.map((s,i)=>i===5?'<th>'+s+'</th>':
        '<th aria-sort="'+(order===i?(desc?'descending':'ascending'):'none')+'"><button type="button" data-i="'+i+'">'+s+
          (order===i?(desc?' ↓':' ↑'):'')+'</button></th>').join('')+'</tr></thead><tbody>'+
       rows.map(([k,a,p,l,r,b,u,v,m])=>'<tr><th>'+esc(products[k][0])+'<small>'+k+' · '+products[k][1]+'</small></th>'+
        '<td><b>'+fmt(a)+'</b></td><td>'+(valid(p)?fmt(p)+'%':'—')+'</td><td>'+fmt(l)+'</td><td class="'+sign(r)+'">'+ratio(r)+
        '</td><td>'+bars(b,x.amount.length)+'</td><td>'+fmt(u)+'</td><td>'+fmt(v)+'</td><td>'+fmt(m)+'</td></tr>').join('')+
        '</tbody></table></div><p class="fa-note">日内分布为各基金每 5 个交易分钟的成交额，按各自峰值缩放。历史列是前几个交易日的全天成交，近 20 日均值不含观察日。</p>';
    board.querySelector('.fa-scroll').scrollLeft=offset;
  }
  $('.fa-rank').onclick=e=>{
    const button=e.target.closest('button[data-i]');if(!button)return;
    const next=Number(button.dataset.i);desc=next===order?!desc:next!==0;order=next;ranking();
    $('.fa-rank button[data-i="'+order+'"]').focus({preventScroll:true});
  };
  function paint(){
    const ds=[...staticDays.keys()].reverse();
    if(live?.day>lastStatic.day)ds.unshift(live.day);
    options(pick,[['latest','最新'],...ds.map(d=>[d,d])],manual?day:'latest');
    const history=prev().slice().reverse();
    const full=history.length>=20;
    if(!history.some(h=>h.day===mode))mode=full?'mean':history[0]?.day||'mean';
    const choices=full?[['mean','前20日均值']]:history.length?[]:[['mean','暂无前期']];
    options(ref,[...choices,...history.map((h,i)=>[h.day,(i?'':'前一日 · ')+h.day])],mode);
    ref.disabled=!history.length;
    state();chart();pace();heat();ranking();
  }
  async function refresh(force=false){
    if(stopped||busy||document.hidden||(!force&&(manual||pause)))return;
    const now=shanghai(),today=now.slice(0,10),at=now.slice(11,16);
    const end=clock.findLast(t=>t<=shanghai(Date.now()-75000).slice(11,16));
    const inSession=(at>='09:31'&&at<='11:40')||(at>='13:01'&&at<='15:16');
    const weekday=new Date(today+'T00:00Z').getUTCDay()%6!==0;
    // On weekends and before the open the latest completed tape can be newer than the site build.
    if(!force&&(!weekday||!inSession)&&(!firstRead||today<=lastStatic.day))return;
    if(!force&&live?.day===today&&(!end||live.time>=end))return;
    firstRead=false;
    busy=true;ctrl=new AbortController();state();
    const timeout=setTimeout(()=>ctrl?.abort(),10000);
    const read=async path=>{
      const version=path==='active.json'?'?at='+today.replaceAll('-','')+(end||'open').replace(':',''):'';
      const r=await fetch(base+path+version,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});
      if(!r.ok)throw Error('暂无完整分钟');
      const t=checked(await r.json(),clock,codes);
      const previousClose=path==='active.json'&&t.day<today&&t.time==='15:00';
      if(!/^\d{4}-\d{2}-\d{2}$/.test(t.previous)||t.previous>=t.day||
         (t.day!==today&&!previousClose)||(path!=='active.json'&&t.time!==end))throw Error('日期与分钟校验不通过');
      return t;
    };
    let text='';
    try{
      let t;
      if(weekday&&end&&inSession)try{t=await read('actives/'+today.replaceAll('-','')+'/'+end.replace(':','')+'.json')}catch{}
      if(!t)t=await read('active.json');
      if(!stopped&&t.day+' '+t.time<=shanghai(Date.now()-60000).slice(0,16)&&t.day>lastStatic.day&&
         (!live||t.day>live.day||t.time>live.time)){
        if(live?.day===t.day&&(t.previous!==live.previous||!live.amount.every((v,i)=>v===t.amount[i]&&live.pct[i]===t.pct[i])))
            throw Error('时序不连续');
        live=t;
        if(!manual)day=t.day;
        paint();
        if(manual)text='已检查最新，当前保留回看日';
      }else if(force)text='无更新的完整时点';
    }catch{text='未取得新时点，保留已核数据'}
    finally{clearTimeout(timeout);busy=false;if(!stopped)state(text)}
  }
  pick.onchange=()=>{
    if(onDay&&pick.value!==live?.day){
      onDay(pick.value==='latest'?null:pick.value);return;
    }
    manual=pick.value!=='latest';day=manual?pick.value:live?.day||lastStatic.day;
    paint();if(!manual)refresh(true);
  };
  ref.onchange=()=>{mode=ref.value;chart();pace()};
  button.onclick=()=>refresh(true);
  auto.onclick=()=>{pause=!pause;state();if(!pause)refresh(true)};
  let firstRead=true;
  const watch=()=>refresh();
  const observer=new ResizeObserver(()=>{if(!stopped){graph.resize();chart()}});
  observer.observe(box);
  paint();watch();
  const timer=setInterval(watch,60000);
  document.addEventListener('visibilitychange',watch);
  return ()=>{stopped=true;clearInterval(timer);observer.disconnect();ctrl?.abort();graph.dispose();
    document.removeEventListener('visibilitychange',watch)};
};
})();

;
/* Offline ETFBoards extensions. Only the two mount callbacks are global. */
(() => {
  'use strict';
  const finite = Number.isFinite;
  const sum = xs => xs.length && xs.every(finite) ? xs.reduce((a, b) => a + b, 0) : null;
  const clean = v => Math.abs(v) < 1e-8 ? 0 : v;
  const flowColor = '#205d99', deltaColor = '#b55c19';
  const minNetShare = .01;

  function replay(s, days, start, end) {
    let cash = 0, units = 0, inflows = 0, negativeFrom, missingFlow, missingIndex;
    const points = [], base = s.index100[start];
    const tooEarly = s.eligibleFrom === null || days[start] < s.eligibleFrom;
    for (let i = start; i <= end; i++) {
      const flow = s.net[i], price = s.index100[i];
      if (!finite(flow)) missingFlow ||= days[i];
      if (!finite(price) || price <= 0) missingIndex ||= days[i];
      if (!missingFlow) {
        cash += flow;
        inflows += Math.max(flow, 0);
      }
      // A missing day invalidates this prefix, never just skip it or carry a close.
      const point = {cash:missingFlow ? null : clean(cash), delta:null, pnl:null, rate:null};
      if (missingFlow || missingIndex) {
        point.reason = tooEarly ? '起日不足三只' : missingFlow ? '申赎缺失' : '指数缺失';
        point.gap = missingFlow || missingIndex;
      } else {
        units += flow / price;
        const value = units * price;
        point.index = 100 * price / base;
        point.delta = clean(value - cash);
        // Subsequent inflows cannot undo the contribution of a negative balance.
        if (clean(value) < 0) negativeFrom ||= days[i];
        point.negativeFrom = negativeFrom;
        if (point.cash > 0 && cash < minNetShare * inflows) point.rateReason = '净额过小';
        if (clean(value) <= 0) point.reason = '净份额非正';
        else if (point.cash <= 0) point.reason = '净额非正';
        else if (negativeFrom) point.reason = '曾有负份额';
        else {
          point.pnl = point.delta;
          if (!point.rateReason) point.rate = 100 * point.pnl / cash;
        }
      }
      points.push(point);
    }
    const eligible = s.eligibleFrom && s.eligibleFrom <= days[end] ? s.eligibleFrom : null;
    return {name:s.name, points, tooEarly, eligible, ...points.at(-1)};
  }

  function widgets(el, format) {
    const fmt = (n, unit='') => finite(n) ? format(Math.abs(n) < .005 ? 0 : n) + unit : '未披露';
    const signed = (n, unit='') => (finite(n) && n >= .005 ? '+' : '') + fmt(n, unit);
    const tone = n => !finite(n) || Math.abs(n) < .005 ? '' : n > 0 ? 'fr-up' : 'fr-down';
    function metrics(root, items) {
      const dl = el('dl', null, root, 'fr-stats');
      for (const [label, text, color] of items) {
        const group = el('div', null, dl);
        el('dt', label, group);
        el('dd', text, group, color);
      }
    }
    function track(parent, n, max, style) {
      const rail = el('div', null, parent, 'fr-track');
      rail.setAttribute('aria-hidden', 'true');
      if (!finite(n) || !max) return;
      const bar = el('i', null, rail, style || tone(n));
      bar.style.width = Math.abs(n) * 50 / max + '%';
      bar.style[n < 0 ? 'right' : 'left'] = '50%';
    }
    function ranking(parent, title, rows, key, pct=false) {
      const block = el('div', null, parent, 'fr-ladder');
      el('h3', title + (pct ? '（%）' : '（亿元）'), block);
      const list = el('ol', null, block);
      const valid = rows.filter(r => finite(r[key])).sort((a, b) => b[key] - a[key]);
      const max = Math.max(0, ...valid.map(r => Math.abs(r[key])));
      const ordered = [...valid, ...rows.filter(r => !finite(r[key]))];
      let rank = 0;
      ordered.forEach((r, i) => {
        const n = r[key], row = el('li', null, list);
        if (i === 0 || n !== ordered[i-1][key]) rank = i + 1;
        el('small', finite(n) ? String(rank) : '', row);
        el('span', r.name, row);
        track(row, n, max);
        const reason = (key === 'rate' && r.rateReason) || r.reason || '未披露';
        const amount = el('b', finite(n) ? signed(n) : reason, row, finite(n) ? tone(n) : 'fr-na');
        if (r.gap && !finite(n)) amount.title = r.gap + ' ' + r.reason;
        if (r.negativeFrom && !finite(n)) amount.title = r.negativeFrom + ' 首次出现负份额';
      });
    }
    function halves(parent, h, names) {
      const block = el('div', null, parent, 'fr-ladder fr-halves');
      const title = el('h3', '净申购（亿元）', block);
      el('span', '上半年', title, 'fr-flow');
      el('span', '下半年', title, 'fr-delta');
      const max = Math.max(0, ...names.flatMap(g => [h.h1[g], h.h2[g]]).filter(finite).map(Math.abs));
      const list = el('ol', null, block);
      for (const g of [...names].sort((a, b) => (h.h1[a] ?? Infinity) - (h.h1[b] ?? Infinity))) {
        const row = el('li', null, list);
        el('span', g, row);
        el('b', signed(h.h1[g]), row, 'fr-flow');
        const pair = el('div', null, row, 'fr-pair');
        track(pair, h.h1[g], max, 'fr-flow');
        track(pair, h.h2[g], max, 'fr-delta');
        el('b', signed(h.h2[g]), row, 'fr-delta');
        row.title = g + ' · 上半年 ' + signed(h.h1[g], ' 亿元') + ' / 下半年 ' + signed(h.h2[g], ' 亿元');
      }
    }
    return {fmt, signed, tone, metrics, ranking, halves};
  }

  function panel(parent, r, dates, ui, {el, lib, charts}) {
    const {fmt, signed} = ui;
    const box = el('div', null, parent, 'fr-panel');
    const head = el('div', null, box, 'fr-heading');
    el('h3', r.name, head);
    el('span', signed(r.cash), head, 'fr-flow');
    el('span', signed(r.delta), head, 'fr-delta');
    const label = r.reason ? (r.gap ? r.gap + ' · ' : '仅差额 · ') + r.reason :
      r.rateReason ? '净额过小 · 不列偏离' : '偏离 ' + signed(r.rate, '%');
    el('small', label, box, r.reason || r.rateReason ? 'fr-na' : ui.tone(r.rate));
    if (!finite(r.points[0].cash)) {
      el('div', r.tooEarly ? (r.eligible ? '可比申赎始于 ' + r.eligible : '截至当日尚无可比篮子') :
        '起算日申赎不完整，累计值未披露', box, 'fr-empty');
      return;
    }
    if (!lib) return;
    const node = el('div', null, box, 'fr-plot');
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', r.name + ' · 累计净申购 ' + signed(r.cash, ' 亿元') + ' · 折算差额 ' + signed(r.delta, ' 亿元'));
    const c = lib.init(node);
    charts.push(c);
    const ticks = new Set([0, Math.floor((dates.length - 1) / 2), dates.length - 1]);
    const multiYear = dates[0].slice(0,4) !== dates.at(-1).slice(0,4);
    const tip = entries => {
      const i = entries[0]?.dataIndex;
      if (i == null) return '';
      const p = r.points[i];
      return [r.name + '  ' + dates[i], '累计净申购  ' + signed(p.cash, ' 亿元'),
        (p.reason ? '折算差额  ' : '模型浮盈亏  ') + signed(p.delta, ' 亿元'),
        p.reason, p.negativeFrom && '首次负份额  ' + p.negativeFrom,
        p.rateReason || (finite(p.rate) && '偏离  ' + signed(p.rate, '%')),
        '指数（起日=100）  ' + fmt(p.index)].filter(Boolean).join('\n');
    };
    c.setOption({
      animation:false, color:[flowColor, deltaColor],
      grid:{left:3, top:12, right:10, bottom:4, containLabel:true},
      tooltip:{trigger:'axis', confine:true, renderMode:'richText', formatter:tip, textStyle:{fontSize:11}},
      xAxis:{type:'category', data:dates, boundaryGap:dates.length === 1, axisTick:{show:false},
        axisLine:{onZero:false, lineStyle:{color:'#cbd7df'}},
        axisLabel:{interval:i => ticks.has(i), hideOverlap:true, color:'#556872', fontSize:10,
          alignMinLabel:'left', alignMaxLabel:'right', formatter:d => multiYear ? d.slice(0,7) : d.slice(5)}},
      yAxis:{type:'value', splitNumber:3, axisLabel:{fontSize:10, color:'#556872', formatter:v => fmt(v)},
        splitLine:{lineStyle:{color:'#e6edef'}}},
      series:[['累计净申购', 'cash'], ['折算差额', 'delta']].map(([name, key]) => ({
        type:'line', name, data:r.points.map(p => p[key]), showSymbol:dates.length < 6, symbolSize:5,
        connectNulls:false, lineStyle:{width:1.8}, emphasis:{focus:'series'}
      }))
    });
  }
  function controls(days, series, {el, select, val, opts, toolbar, render}) {
    const core = '核心六类', all = '全部十类', extra = '扩展四类';
    // Only mount one year's sessions per picker. Values remain complete ISO trading days.
    function session(key, label, values, active) {
      if (days[0].slice(0,4) === days.at(-1).slice(0,4)) return select(key, label, values, active);
      const row = el('label', label, toolbar, 'fr-date');
      function menu(field, part, items, current, title, commit) {
        const s = el('select', null, row);
        s.dataset.field = field;
        s.setAttribute('aria-label', label + part);
        for (const item of items) el('option', title(item), s).value = item;
        s.value = current;
        s.onchange = () => {
          const parent = toolbar.parentElement;
          if (key === 'frStart') delete opts.frPeriod;
          opts[key] = commit(s.value);
          render();
          parent?.querySelector('[data-field="' + field + '"]')?.focus();
        };
      }
      const years = [...new Set(values.map(d => d.slice(0,4)))], y = active.slice(0,4);
      menu(key + 'Year', '年份', years, y, v => v + '年', next => {
        const ds = values.filter(d => d.startsWith(next));
        return key === 'frStart' ? ds[0] : ds.at(-1);
      });
      menu(key, '月日', values.filter(d => d.startsWith(y)), active, d => d.slice(5), d => d);
      return active;
    }
    const end = val('frEnd', days, days.at(-1)), hi = days.indexOf(end);
    const choices = days.slice(0, hi + 1);
    const jan = end.slice(0, 4) + '-01-01', jul = end.slice(0, 4) + '-07-01';
    const year = choices.find(d => d >= jan), half = choices.find(d => d >= jul);
    const period = opts.frPeriod === '当年' ? year : opts.frPeriod === '下半年' ? half || year : null;
    const start = session('frStart', '起算日', choices, period || val('frStart', choices, year));
    session('frEnd', '截至', days, end);
    const group = select('frGroup', '图组', [core, extra, all], core);
    const bar = el('div', null, toolbar, 'fr-presets');
    function preset(label, from, to=end, view=group) {
      const button = el('button', label, bar);
      button.type = 'button';
      button.disabled = from === start && to === end && view === group;
      button.onclick = () => {
        opts.frPeriod = days[0].slice(0,4) !== days.at(-1).slice(0,4) ? label : null;
        Object.assign(opts, {frStart:from, frEnd:to, frGroup:view});
        render();
      };
    }
    preset('当年', year);
    if (half && half !== year) preset('下半年', half);
    preset('全历史', days[0]);
    const complete = i => series.every(s => finite(s.net[i]) && finite(s.index100[i]) && s.index100[i] > 0);
    let last = hi;
    while (last >= 0 && !complete(last)) last--;
    if (last >= 0 && series.length === 10) {
      let first = last;
      while (first > 0 && complete(first-1)) first--;
      const i = days.indexOf(start);
      const from = days[i <= last ? Math.max(i, first) : first];
      preset('十类对齐 ' + from + ' 至 ' + days[last], from, days[last], all);
    }
    return {lo:days.indexOf(start), hi, group, range:group === core ? [0,6] : group === extra ? [6,10] : [0,10]};
  }

  function conclusion(rows, ui) {
    const {signed} = ui, valid = rows.filter(r => finite(r.pnl));
    const cash = sum(rows.map(r => r.cash)), delta = sum(rows.map(r => r.delta));
    const text = ['累计净申购 ' + signed(cash, ' 亿元')];
    if (finite(delta) && valid.length < rows.length) text.push('折算差额合计 ' + signed(delta, ' 亿元'));
    if (valid.length) text.push(valid.length + ' 类模型浮盈亏 ' + signed(sum(valid.map(r => r.pnl)), ' 亿元'));
    const ordered = valid.filter(r => finite(r.rate)).sort((a,b) => b.rate - a.rate);
    if (ordered.length) {
      const high = ordered[0], low = ordered.at(-1);
      if (high.rate !== low.rate) {
        text.push('偏离最高 ' + high.name + ' ' + signed(high.rate, '%') +
          '，最低 ' + low.name + ' ' + signed(low.rate, '%'));
      } else text.push('偏离 ' + signed(high.rate, '%'));
    }
    const negative = rows.filter(r => r.negativeFrom);
    if (negative.length) text.push(negative.length + ' 类曾有负份额，仅列差额');
    const excluded = rows.filter(r => r.reason && !r.gap && !r.negativeFrom);
    if (excluded.length) text.push(excluded.length + ' 类净份额或净额非正，仅列差额');
    const unstable = rows.filter(r => r.rateReason);
    if (unstable.length) text.push(unstable.length + ' 类净额过小，不列偏离');
    const early = rows.filter(r => r.tooEarly);
    if (early.length) text.push(early.map(r => r.name).join('、') + '在起日不足三只');
    const gaps = rows.filter(r => r.gap && !r.tooEarly);
    if (gaps.length) text.push(gaps.length + ' 类数据不全，不计入盈亏');
    return text.join('；') + '。';
  }
  window.flowReplay = function({data,X,privateView,body,toolbar,select,val,chart,el,table,note,gaps,securities,format,opts,render,charts,lib,axisName,overlay,asOf}) {
    const source = data.flowReplay;
    if (!source?.days?.length || !source.series?.length) {
      note('尚无已核验的宽基申赎样本。');
      return;
    }
    const {series, asof} = source;
    const days = source.days.filter(d => d <= asof && (!data.asof || d <= data.asof) && (!asOf || d <= asOf));
    if (!days.length) { note('截至观察日尚无可比样本。'); return; }
    const ui = widgets(el, format);
    const {lo, hi, group, range} = controls(days, series, {el, select, val, opts, toolbar, render});
    const dates = days.slice(lo, hi+1), rows = series.map(s => replay(s, days, lo, hi));
    const shown = rows.slice(...range);
    const root = el('div', null, body, 'fr-root');
    const header = el('div', null, root, 'fr-key');
    el('b', group + ' · ' + dates[0] + ' 至 ' + dates.at(-1) + ' · ' + dates.length + ' 个交易日', header);
    el('span', '累计净申购', header, 'fr-flow');
    el('span', '折算差额', header, 'fr-delta');
    el('span', '单位：亿元', header);
    el('p', conclusion(shown, ui), root, 'fr-call');
    const panels = el('div', null, root, 'fr-panels' + (shown.length === 4 ? ' fr-four' : ''));
    for (const r of shown) panel(panels, r, dates, ui, {el, lib, charts});
    if (!lib) note('图形组件不可用，当前列示期末数值。');
    const count = rows.filter(r => finite(r.pnl)).length;
    const comparable = rows.filter(r => finite(r.rate)).length;
    el('h3', dates.at(-1) + ' · 十类横向对照 · ' + count + ' 类可比盈亏，' + comparable + ' 类可比偏离', root, 'fr-title');
    el('p', '折算差额 = 累计净份额 × 当日收盘指数 − 累计净申购。区间净份额从未为负，且期末净份额、净额均为正，才列模型浮盈亏。偏离 = 浮盈亏 ÷ 净额，不是投资收益。', root, 'fr-fine');
    el('p', '偏离展示门槛：净额低于区间内各正净申购日之和的 ' + ui.fmt(100 * minNetShare, '%') + ' 时仅保留金额，不排百分比。', root, 'fr-fine');
    const ranks = el('div', null, root, 'fr-ranks');
    ui.ranking(ranks, '累计净申购', rows, 'cash');
    ui.ranking(ranks, '折算浮盈亏', rows, 'pnl');
    ui.ranking(ranks, '折算偏离', rows, 'rate', true);
    const coverage = new Map();
    for (const s of series) {
      const span = test => {
        let first, last, count = 0;
        for (let i=0; i<=hi; i++) if (test(i)) {
          first ||= days[i];
          last = days[i];
          count++;
        }
        return count ? first + ' 至 ' + last + '（' + count + ' 日）' : '未披露';
      };
      const key = '申赎 ' + span(i => finite(s.net[i])) + ' · 指数 ' +
        span(i => finite(s.index100[i]) && s.index100[i] > 0);
      if (!coverage.has(key)) coverage.set(key, []);
      coverage.get(key).push(s.name);
    }
    for (const [period, names] of coverage) el('p', names.join('、') + ' · ' + period, root, 'fr-fine');
    gaps([
      '固定十类按前一交易日已上市的可比 ETF 汇总。日净额 =（当日份额 − 前日份额 × 折算比例）× 当日净值；净赎回记负。申赎样本始于 ' + days[0] + '。',
      '起算日也计入。逐日用该类净额除以当日收盘指数折份，按有符号净份额累计；指数等比例归一不改变差额。非正净份额不代表真实做空，差额含赎回影响，不是留存份额模型。',
      '逐日只用当日及此前的观察值，不用期末价回填。区间缺申赎则累计中断，缺指数仍可列净额。固定样本按现已核验的历史数据回看，非当时可知名单或信号，未计分红、跟踪误差、费税。'
    ]);
  };
  window.flowCostSummary = function({data,X,privateView,body,toolbar,select,val,chart,el,table,note,gaps,securities,format,opts,render,charts,lib,axisName,overlay,asOf}) {
    const source = data.flowReplay, h = source?.half, c = data.subscriptionCost;
    if (!h || !c?.history?.length || source.days.at(-1) !== c.end || h.end > c.end ||
        c.end > source.asof || (data.asof && c.end > data.asof) || (asOf && c.end > asOf) ||
        c.history.at(-1)[0] !== c.end) return false;
    const ui = widgets(el, format), {fmt, signed, tone} = ui;
    const root = el('div', null, body, 'fr-root');
    const dates = h.start && h.mid ? h.start + ' 至 ' + h.mid : '未披露';
    const later = h.restart ? h.restart + ' 至 ' + h.end : '未披露';
    el('p', '固定十类 · 上半年 ' + dates + ' ｜ 下半年 ' + later, root, 'fr-fine');
    const useExcess = h.excess > 0;
    ui.metrics(root, [
      ['上半年净申购', signed(h.netH1, ' 亿元'), tone(h.netH1)],
      ['下半年净申购', signed(h.netH2, ' 亿元'), tone(h.netH2)],
      ['净回流比例', finite(h.recovery) ? fmt(h.recovery, '%') :
        !finite(h.netH1) || !finite(h.netH2) ? '未披露' : h.netH1 >= 0 ? '无流出基数' : '仍净流出'],
      [useExcess ? '超出流出额' : '尚余缺口', fmt(useExcess ? h.excess : h.gap, ' 亿元')]
    ]);
    const names = source.series.map(s => s.name);
    const offset = source.days.findIndex(d => d >= c.start);
    const contiguous = offset >= 0 && c.history.length === source.days.length - offset &&
      c.history.every((r, i) => r[0] === source.days[offset+i]);
    const rows = source.series.map(({name, net}) => {
      const j = c.categories.indexOf(name);
      if (!contiguous || j < 0 || !c.history.every((r, i) => {
        const flow = r[j+1]?.[2];
        return finite(flow) && finite(net[offset+i]) && Math.abs(flow - net[offset+i]) < .000002;
      })) return {name, reason:'申赎待核'};
      const [basis, value] = c.history.at(-1)[j+1];
      if (!finite(basis) || !finite(value) || basis <= 0 || value <= 0)
        return {name, reason:basis === 0 && value === 0 ? '无留存份额' : '未披露'};
      return {name, pnl:value - basis, rate:100 * (value - basis) / basis};
    });
    const full = names.filter(g => h.h1[g] < 0 && finite(h.h2[g]) && h.h2[g] >= -h.h1[g]);
    const outstanding = names.filter(g => h.h1[g] < 0 && finite(h.h2[g]) && h.h2[g] < -h.h1[g])
      .sort((a, b) => (h.h1[a]+h.h2[a]) - (h.h1[b]+h.h2[b]));
    const lead = outstanding[0], details = [];
    if (full.length) details.push(full.join('、') + '已覆盖上半年净流出');
    if (lead) details.push(lead + '在可比类别中缺口最大，为 ' + fmt(-h.h1[lead]-h.h2[lead], ' 亿元'));
    if (details.length) el('p', details.join('；') + '。', root, 'fr-call');
    const ranks = el('div', null, root, 'fr-ranks fr-cost');
    ui.halves(ranks, h, names);
    ui.ranking(ranks, '留存浮盈亏', rows, 'pnl');
    ui.ranking(ranks, '留存收益率', rows, 'rate', true);
    el('p', '净回流比例 = 下半年净流入 ÷ 上半年净流出绝对值，按十类合计轧差，不追踪资金身份。' +
      c.start + ' 至 ' + c.end + ' 的留存浮盈亏 = 期末净值市值 − 留存成本，收益率以留存成本为分母，未计已赎回部分。', root, 'fr-fine');
    return true;
  };
})();

;
/* Uses the existing ETFBoards lifecycle; no additional navigation or data requests. */
(() => {
  'use strict';
  const ok = Number.isFinite;
  const windows = {'近1月':1,'近3月':3,'近6月':6, '近1年':12, '近3年':36, '近5年':60, '全部':0};
  const blue = '#225f9c', teal = '#168272', gold = '#ac702a', red = '#bc4d49';
  const value = x => ok(x) ? x : null;
  const sum = a => a.length && a.every(ok) ? a.reduce((t, x) => t + x, 0) : null;

  function startDate(day, months) {
    if (!months) return '';
    const t = new Date(day + 'T00:00:00Z'), n = t.getUTCDate();
    t.setUTCMonth(t.getUTCMonth() - months + 1, 0);
    t.setUTCDate(Math.min(n, t.getUTCDate()));
    return t.toISOString().slice(0, 10);
  }

  function periodKey(day, freq) {
    if (freq === '日') return day;
    if (freq === '月') return day.slice(0, 7);
    const t = new Date(day + 'T00:00:00Z');
    t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7);
    return t.toISOString().slice(0, 10);
  }

  // The bucket key is never the chart date: a Friday observation isn't known on Monday.
  function periods(calendar, freq, lo, hi) {
    const out = [];
    if (!lo || !hi) return out;
    for (const day of calendar) {
      if (day < lo || day > hi) continue;
      const key = periodKey(day, freq);
      if (out.at(-1)?.key !== key) out.push({key, days:[]});
      const p = out.at(-1);
      p.days.push(day);
      p.end = day;
    }
    return out;
  }

  function moving(a, n) {
    if (n === 1) return a;
    return a.map((_, i) => {
      if (i < n - 1) return null;
      const total = sum(a.slice(i + 1 - n, i + 1));
      return total === null ? null : total / n;
    });
  }

  function band(daily, end) {
    const first = end + 1 - 480;
    if (first < 0) return [];
    let total = 0, squares = 0;
    for (let i = first; i <= end; i++) {
      if (!ok(daily[i])) return [];
      total += daily[i];
    }
    const mean = total / 480;
    for (let i = first; i <= end; i++) squares += (daily[i] - mean) ** 2;
    const width = 2 * Math.sqrt(squares / 480);
    return [mean, mean + width, mean - width];
  }

  function marketRows(history, current) {
    const rows = new Map(history.map(([d, b, net]) => [d, [b, net]]));
    const recent = current.map(([d, b, net, buy, repay]) =>
      [d, [b, buy === undefined && repay === undefined ? net :
        ok(buy) && ok(repay) ? buy - repay : null]]);
    const conflict = recent.some(([d, pair]) => pair.some((v, i) => {
      const prev = rows.get(d)?.[i];
      return ok(v) && ok(prev) && Math.abs(v - prev) > 0.00001;
    }));
    if (conflict) rows.clear();
    for (const [d, pair] of recent) rows.set(d, pair);
    return {rows, conflict};
  }
  function knownAt(book,day){
    const series=['history','leverage','marketMargin'], maps=['sh','industry'], ratios=['week','month'];
    const rows={};
    for(const k of series)rows[k]=book[k];
    for(const k of maps)rows[k]=Object.entries(book[k]).sort(([a],[b])=>a.localeCompare(b));
    for(const k of ratios)rows[k]=Object.entries(book.buyShare[k]||{}).sort(([a],[b])=>a.localeCompare(b));
    for(const {header,delta} of book.editions){
      for(const key of Object.keys(rows)){
        const [keep,tail]=delta[key];
        if(keep>rows[key].length||!Number.isInteger(keep)||keep<0)return null;
        rows[key]=rows[key].slice(0,keep).concat(tail);
      }
      if(header.asof>day)continue;
      if(header.observedOn!==header.asof||header.availableAt?.slice(0,10)>header.asof||
          Object.values(rows).some(a=>a.at(-1)?.[0]>header.asof))return null;
      const result={...header,buyShare:{}};
      for(const k of series)result[k]=rows[k];
      for(const k of maps)result[k]=Object.fromEntries(rows[k]);
      for(const k of ratios)if(rows[k].length)result.buyShare[k]=Object.fromEntries(rows[k]);
      return result;
    }
    return null;
  }

  window.flowLeverage = function({data,X,privateView,body,toolbar,select,val,chart,el,table,note,gaps,securities,format,opts,render,charts,lib,axisName,overlay,asOf,onDay}) {
    const book=data.flowLeverage;
    if(book?.editions?.length){
      const strict=asOf&&asOf<=book.asof;
      const known=strict?knownAt(book,asOf):book;
      if(onDay){
        const label=el('label','资料时点',toolbar), pick=el('select',null,label);
        pick.setAttribute('aria-label','两融资料时点');
        pick.append(new Option('最新（含补录）','latest'));
        for(const {header} of book.editions)pick.append(new Option(header.asof+' 当日已知',header.asof));
        if(!known)pick.append(new Option(asOf+' 未留存',asOf));
        pick.value=strict?(known?.asof||asOf):'latest';
        pick.onchange=()=>onDay(pick.value==='latest'?null:pick.value);
      }
      if(!known){
        note('该日尚无可还原的两融版本。最早保存的资料时点是 '+book.editions.at(-1).header.asof+'，不使用后来补齐的数据。');
        return;
      }
      if(strict){
        data={...data,flowLeverage:known,asof:known.asof,observedOn:known.asof};
        note('历史回看 · 仅使用 '+known.asof+' 当日及此前已收到的资料，未纳入后续补录。');
      }
    }
    const cutoff = data.asof || data.flowLeverage?.asof;
    if (!cutoff) { note('暂无已核验的两融统计日。'); return; }
    const snapshot = data.flowLeverage;
    const dated = !!snapshot?.observedOn;
    if (dated && (snapshot.asof !== cutoff || snapshot.observedOn < cutoff ||
        snapshot.availableAt?.slice(0,10) > snapshot.observedOn ||
        (data.observedOn && snapshot.observedOn > data.observedOn))) {
      note('两融批次与回看日期不匹配，未使用后续补录值。');
      return;
    }
    const extra = snapshot?.asof <= cutoff ? snapshot : {};
    const usable = rows => (rows || []).filter(r => r[0] <= cutoff);
    const period = select('leverWindow', '观察区间', Object.keys(windows), '近1年');
    const freq = select('period', '频率', ['日','周','月'], '日');
    const smooth = select('smooth', '趋势', ['原始','MA5','MA20'], '原始');
    const n = smooth === '原始' ? 1 : Number(smooth.slice(2));
    const from = startDate(cutoff, windows[period]);
    // A dated snapshot owns even empty series. Never fall through to a newer host revision.
    const history = usable(extra.history), current = usable(dated ? extra.marketMargin : data.marketMargin);
    const {rows, conflict} = marketRows(history, current);
    const structure = usable(dated ? extra.leverage : data.supplement?.leverage);
    const detail = new Map(structure.map(r => [r[0], r]));
    const sector = (dated ? extra.industry : data.industry) || {};
    const sectorDays = Object.keys(sector).filter(d => d <= cutoff).sort();
    const sh = dated || Object.keys(extra.sh || {}).length ? extra.sh || {} : data.overlay?.['上证综指'] || {};
    const calendar = [...new Set([...rows.keys(), ...detail.keys(), ...sectorDays,
      ...Object.keys(sh), ...(dated ? [] : data.research?.calendar || [])])].filter(d => d <= cutoff).sort();
    const marketDates = [...rows.keys()].sort();
    const market = periods(calendar, freq, marketDates[0], marketDates.at(-1));
    const balances = market.flatMap(p => p.days.map(d => rows.get(d)?.[0]));
    let end = -1;
    for (const p of market) {
      end += p.days.length;
      p.net = sum(p.days.map(d => rows.get(d)?.[1]));
      p.balance = value(balances[end]);
      p.band = band(balances, end);
    }
    // A published date with a missing denominator is not the previous valid stock ratio.
    const through = key => {
      const last = structure.at(-1)?.[0];
      if (!Object.hasOwn(extra, key)) return last;
      if (!last || !extra[key]) return null;
      return extra[key] < last ? extra[key] : last;
    };
    const accountEnd = through('accountThrough'), capEnd = through('floatThrough');
    const accounts = periods(calendar, freq, structure[0]?.[0], accountEnd);
    const cap = periods(calendar, freq, structure[0]?.[0], capEnd);
    const at = i => p => value(detail.get(p.end)?.[i]);
    const ratios = extra.buyShare?.[freq === '周' ? 'week' : 'month'];
    const share = freq === '日' ? at(4) : p => value(ratios?.[p.end]);
    // Warm up averages on prior periods, but never include a pre-window day in a visible sum.
    const inWindow = p => p.days[0] >= from;
    const dates = market.filter(inWindow);
    const span = days => days.length > 1 ? days[0] + ' 至 ' + days.at(-1) : days[0] || '未披露';
    const sessions = dates.flatMap(p => p.days);
    const hasClose = d => ok(sh[d]) && sh[d] > 0;
    const priced = sessions.filter(hasClose);
    const coverage = sessions.length ? ' · 上证同日收盘 ' + priced.length + ' / ' + sessions.length + ' 日' : '';
    const localTime = t => t ? t.replace('T',' ').slice(0,19) : '未披露';
    const labels = {history:'市场长历史', accounts:'账户与担保', floatcap:'流通市值',
      market:'沪深京融资', industry:'申万行业', benchmark:'上证长历史', bars:'上证日线'};
    const receipts = Object.entries(extra.batches || {}).map(([k,b]) =>
      labels[k] + ' · 统计至 ' + b.through + ' · 接收 ' + localTime(b.receivedAt) + (b.backfilled ? '（补录）' : ''));
    if (dated) {
      const nextDay = Date.parse(extra.availableAt?.slice(0,10)) - Date.parse(cutoff) === 86400000;
      const status = extra.backfilled ? (nextDay ? 'T+1 补录' : '跨日补录') : '已知批次';
      note(status + ' · 统计截止 ' + cutoff + ' · 知晓截止 ' + extra.observedOn +
        ' · 最晚接收 ' + localTime(extra.availableAt) + '（北京时间）。' +
        (extra.backfilled ? '补录计入原统计期，不视为统计日已知。' : ''));
    }
    note('市场样本 ' + span(sessions) + coverage + ' · 账户与担保截至 ' + (accountEnd || '未披露') +
      '。按统计日回溯，不代表收盘时已披露。');
    if (conflict) note('市场长历史与沪深京汇总在重叠日期不一致，暂只显示沪深京汇总。');
    const grid = el('div', null, body, 'flv-grid');
    const legend = {type:'scroll', top:2, left:5, right:5, itemWidth:15, itemHeight:9,
      textStyle:{fontSize:11, color:'#3b5364'}};
    const tooltip = {trigger:'axis', renderMode:'richText', confine:true,
      valueFormatter:v => format(v)};
    const zoom = [{type:'inside', zoomOnMouseWheel:'ctrl', moveOnMouseWheel:false},
      {type:'slider', height:16, bottom:6, showDetail:false, brushSelect:false}];
    const axis = (name, scale, primary=true) => ({type:'value', name, scale, splitNumber:4,
      nameGap:10, nameTextStyle:{fontSize:10, align:primary ? 'left' : 'right'},
      axisLabel:{fontSize:10, hideOverlap:true, formatter:v => format(v)},
      splitLine:{show:primary, lineStyle:{color:'#e5ecef'}}});
    function paint(parent, title, option) {
      const node = el('div', null, parent, 'etfb-chart flv-chart');
      node.setAttribute('role', 'img');
      node.setAttribute('aria-label', title);
      const c = lib.init(node);
      charts.push(c);
      c.setOption({animation:false, legend, tooltip, ...option});
    }

    function plot(title, all, unit, specs, wide=false) {
      const parent = el('div', null, grid, wide ? 'flv-plot flv-wide' : 'flv-plot');
      el('h3', title, parent);
      const first = all.findIndex(inWindow);
      const visible = first < 0 ? [] : all.slice(first);
      const ds = visible.map(p => p.end);
      const series = [], facts = [];
      for (const [name, read, color, kind] of specs) {
        const reference = kind === 'band', bars = kind === 'bar';
        const points = moving(all.map(read), reference ? 1 : n).slice(first);
        const last = points.findLastIndex(ok);
        if (last < 0 || !ds.length) continue;
        if (!reference) {
          const start = ds[points.findIndex(ok)];
          const range = start === ds[last] ? start : start + ' 至 ' + ds[last];
          facts.push((wide ? name + ' ' : '') + format(points[last]) + unit + ' · ' + range);
        }
        const line = {name, type:bars ? 'bar' : 'line', data:points, connectNulls:false,
          showSymbol:points.length < 10, symbolSize:4, barMaxWidth:22,
          itemStyle:{color:bars ? p => p.value < 0 ? teal : red : color},
          lineStyle:{color, width:reference ? 1.2 : 1.8, type:reference ? 'dashed' : 'solid'}};
        if (!reference) line.markLine = {silent:true, symbol:'none', label:{show:false},
          lineStyle:{color:bars ? points[last] < 0 ? teal : red : color, type:'dashed', opacity:.7},
          data:[{yAxis:points[last]}]};
        series.push(line);
      }
      if (!facts.length) {
        el('p', '暂无可比观测：未披露或连续样本不足。', parent, 'etfb-note');
        return;
      }
      el('div', facts.join('　'), parent, 'flv-facts');
      const index = ds.map(d => hasClose(d) ? sh[d] : null);
      const base = index.find(ok);
      const normalize = !privateView || extra.normalized;
      const yAxis = [axis(unit, !series.some(s => s.type === 'bar'))];
      if (base) {
        yAxis.push(axis(normalize ? '首值=100' : axisName, true, false));
        series.push({name:'上证综指', type:'line', yAxisIndex:1, connectNulls:false,
          data:index.map(v => normalize && ok(v) ? 100 * v / base : v),
          showSymbol:ds.length < 10, itemStyle:{color:'#798694'},
          lineStyle:{color:'#798694', width:1.2, opacity:.8}, z:1});
      }
      if (!lib) {
        table(title + ' · ' + unit, ['统计日', ...series.map(s => s.name)],
          ds.map((d,i) => [d, ...series.map(s => s.data[i])]), parent);
        return;
      }
      paint(parent, title, {grid:{left:6, right:6, top:55, bottom:40, containLabel:true},
        xAxis:{type:'category', data:ds, boundaryGap:series[0].type === 'bar',
          axisLabel:{hideOverlap:true, fontSize:10}},
        yAxis, dataZoom:zoom, series});
    }

    plot('沪深京 · 融资净买入', market, '亿元', [['买入减偿还', p => p.net, red, 'bar']]);
    plot('融资余额 · 两年波动带', market, '亿元', [
      ['融资余额', p => p.balance, blue],
      ['480日均值', p => value(p.band[0]), gold, 'band'],
      ['均值 + 2σ', p => value(p.band[1]), '#bb6d73', 'band'],
      ['均值 − 2σ', p => value(p.band[2]), teal, 'band']
    ]);
    plot('账户参与度 · 占存量投资者比例', accounts, '%', [
      ['参与交易', at(1), teal], ['有负债', at(2), blue]
    ], true);
    plot('融资余额 / 流通市值', cap, '%', [['余额占比', at(3), blue]]);
    plot('融资买入额 / 市场成交额', accounts, '%', [['买入占比', share, teal]]);
    plot('现金担保物', accounts, '亿元', [['现金担保物', at(5), blue]]);
    plot('市场平均维持担保比例', accounts, '%', [['平均维持担保比例', at(6), gold]]);
    if (!dates.some(p => p.band.length)) note('连续日余额不足 480 个交易日，暂不绘制两年波动带。');
    if (freq !== '日' && !ratios) note('缺少同源成交额，周月融资买入占比未披露。');
    note('虚线标示各指标最近有效值。' + (n > 1 ? smooth + ' 为含当期的连续 ' + n + ' 个' + freq + '度观测均值。' : '') +
      '两年带始终按含当日的 480 个原始日余额计算均值及上下两倍总体标准差。');

    function industry() {
      el('h3', '沪深 A 股 · 申万一级行业融资净买入（亿元）', body);
      const groups = periods(calendar, freq, sectorDays[0], sectorDays.at(-1));
      const choices = groups.filter(p => inWindow(p) && Object.keys(sector[p.end] || {}).length === 31);
      if (!choices.length) { note('所选区间暂无完整的申万 31 行业样本。'); return; }
      const controls = el('div', null, body, 'etfb-controls flv-tools');
      const pick = (...args) => {
        const option = select(...args);
        controls.append(toolbar.lastElementChild);
        return option;
      };
      const day = pick('leverCompare', '当期截止', choices.map(p => p.end));
      const scope = pick('leverSectors', '行业范围', ['前后各六','全部31行业'], '前后各六');
      const i = groups.findIndex(p => p.end === day);
      const now = groups[i], before = i > 0 && inWindow(groups[i-1]) ? groups[i-1] : null;
      const label = p => p ? span(p.days) + '（' + p.days.length + ' 日）' : '未披露';
      note('当期 ' + label(now) + ' · 前期 ' + label(before) + '。按采集时申万分类汇总原始净买入，首末期可能不完整。');
      const totals = (p, key) => !p ? null : sum(p.days.map(d => sector[d]?.[key]));
      const all = Object.keys(sector[day]).map(k => [k, totals(now, k), totals(before, k)]);
      const ranked = all.filter(r => ok(r[1])).sort((a,b) => b[1] - a[1]);
      const shown = scope === '前后各六' && ranked.length > 12
        ? ranked.slice(0,6).concat(ranked.slice(-6)) : ranked;
      const heads = ['申万一级','当期净买入（亿元）','前期净买入（亿元）'];
      if (!shown.length) { note('当期有交易日缺报，行业累计未披露。'); return; }
      if (!lib) { table('行业净买入对照', heads, shown); return; }
      const parent = el('div', null, body, shown.length > 12 ? 'flv-sectors flv-full' : 'flv-sectors');
      paint(parent, '申万行业净买入对照', {
        grid:{left:4, right:22, top:36, bottom:8, containLabel:true},
        xAxis:{...axis('', false), splitNumber:3},
        yAxis:{type:'category', inverse:true, data:shown.map(r => r[0]),
          axisLine:{onZero:false}, axisTick:{show:false}, axisLabel:{interval:0, fontSize:11}},
        series:['当期','前期'].map((name, j) => ({type:'bar', name, barMaxWidth:10,
          data:shown.map(r => r[j+1]), itemStyle:{color:j ? '#c5914d' : blue}}))
      });
      if (ranked.length < all.length) note('当期缺数行业不参与排序。');
      if (before && !all.some(r => ok(r[2]))) note('前期样本不连续，未显示前期合计。');
    }
    industry();

    const headers = ['参与交易账户占比','有负债账户占比','融资余额/流通市值',
      '融资买入/市场成交','现金担保物','平均维持担保比例'];
    table('最近一期可比观测', ['指标','统计日','原始值','单位'], headers.map((name,i) => {
      const limit = i === 2 ? capEnd : accountEnd;
      const row = structure.findLast(r => r[0] >= from && r[0] <= limit && ok(r[i+1]));
      return [name, row?.[0], row?.[i+1], i === 4 ? '亿元' : '%'];
    }));
    gaps([
      ...receipts,
      '沪深京总量优先取 iFinD，早期取东财市场合计。净买入为买入减偿还，不等于余额变动。申万仅含沪深 A 股，不与东财行业或个股榜拼接。',
      '跨越窗口起点的周、月不显示。流量逐日相加，余额、担保物及存量比率取期末值。样本首末期只计已覆盖日期，期内缺数不补零。',
      '参与交易与有负债共用个人和机构存量投资者之和，两者不互斥。融资余额与流通市值取同一来源。',
      '融资买入额剔除融券卖出；成交额由同源两融交易额及已披露占比反推，存在舍入误差。周月先分别加总再相除。',
      '上证综指日线 ' + span(priced) + '。周月取对应期末当日收盘，缺失留空，不跨日替代。' +
        (privateView && !extra.normalized ? '本机显示收盘点位。' : '以窗口内首个有效点归一为 100。')
    ]);
  };
})();

;
/* Offline extensions for ETFBoards.mount. All dates and values come from the selected vintage. */
(() => {
  'use strict';
  const finite = Number.isFinite;
  const col = (rows, i) => rows.map(r => r[i] ?? null);
  const series = (rows, names) => names.map((name,i) => [name,col(rows,i+1)]);
  const pct = (v,total) => finite(v) && total > 0 ? 100*v/total : null;
  const unique = a => [...new Set(a)];
  const rebased = values => {
    const base = values.find(v => finite(v) && v>0);
    return values.map(v => pct(v,base));
  };
  const ink = ['#2266a3','#087c74','#c37c19','#b44048'];
  function bars(table,column,values,base) {
    if(!(base>0))return;
    Array.from(table.tBodies[0].rows).forEach((row,i)=>{
      const cell=row.cells[column], v=values[i];
      if(!finite(v) || v<=0)return;
      cell.classList.add('fr-bar');
      cell.style.setProperty('--fr-width',Math.min(100,100*v/base)+'%');
    });
  }
  function tools(body,el,chart,charts,format) {
    function strip(items) {
      const row=el('div',null,body,'fr-strip');
      for(const [name,value,unit,caption,tone,bounded] of items) {
        const item=el('div',null,row,'fr-metric');
        el('span',name,item);
        el('strong',finite(value)?format(value)+unit:'未披露',item,tone);
        if(bounded && finite(value) && value>=0 && value<=100) {
          const meter=el('meter',null,item,'fr-meter');
          meter.max=100;
          meter.value=value;
          meter.setAttribute('aria-label',name);
        }
        if(caption)el('span',caption,item);
      }
    }
    const grid=()=>el('div',null,body,'fr-grid');
    function plot(parent,title,labels,lines,units) {
      const start=body.children.length, n=charts.length;
      const ref=chart(title,labels,lines,units);
      const node=el('div',null,parent,'fr-pane');
      for(const child of Array.from(body.children).slice(start)) {
        if(child!==node && child!==parent)node.append(child);
      }
      const c=ref || (charts.length>n ? charts.at(-1) : null);
      if(c) {
        c.setOption({grid:{left:6,right:10,top:63,bottom:22,containLabel:true},
          yAxis:units.map(()=>({axisLabel:{formatter:v=>format(v),fontSize:10}})),
          xAxis:{axisLabel:{hideOverlap:true}}});
        c.resize();
      }
    }
    function source(url,label,pattern) {
      if(typeof url!=='string' || !pattern.test(url))return;
      const link=el('a',label,body,'fr-source');
      link.href=url;
      link.target='_blank';
      link.rel='noopener noreferrer';
    }
    const fold=title=>{
      const box=el('details',null,body,'fr-fold');
      el('summary',title,box);
      return box;
    };
    return {strip,grid,plot,source,fold};
  }

  // Missing monthly observations must break lines, including around year boundaries.
  function calendar(rows) {
    if(!rows.length)return [];
    const points=new Map(rows.map(r=>[r[0].slice(0,7),r]));
    const out=[];
    for(let m=rows[0][0].slice(0,7);m<=rows.at(-1)[0].slice(0,7);) {
      out.push(points.get(m)||[m]);
      const y=Number(m.slice(0,4)),k=Number(m.slice(5));
      m=k===12 ? (y+1)+'-01' : y+'-'+String(k+1).padStart(2,'0');
    }
    return out;
  }


  const iso=d=>typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().slice(0,10)===d;
  function cutoff(asOf,latest,f,body,el) {
    if(asOf==null)return f.asof;
    const block=el('div',null,body,'fr-pin');
    const day=iso(asOf)?(asOf<f.asof?asOf:f.asof):null;
    el('strong',day?'回看至 '+day+' · 北京时间日末':'回看日期无效，未展示数据',block);
    if(day && day!==asOf)el('span','所选日期晚于数据截止日',block);
    if(typeof latest==='function') {
      const button=el('button','回到最新',block,'fr-latest');
      button.type='button';
      button.onclick=()=>latest();
    }
    return day;
  }

  // A sample date alone cannot prove that today's copy was available then.
  function vintage(previous,current,day,asof) {
    return [...(previous||[]),current].filter(r=>r && (!r.day || r.day<=day) &&
      (iso(r.available)?r.available<=day:r===current && r.available==null && day===asof))
      .sort((a,b)=>(a.available||asof).localeCompare(b.available||asof)).at(-1)||{};
  }

  window.flowPledge = function({data,X,privateView,body,toolbar,select,val,chart,el,table,note,gaps,securities,format,opts,render,charts,lib,axisName,overlay,asOf,latest}) {
    const f=data.flowRisk;
    if(!f || f.asof!==data.asof){note('质押汇总与看板截止日不一致，暂不展示。');return;}
    const day=cutoff(asOf,latest,f,body,el);
    if(!day)return;
    const {strip,grid,plot,fold}=tools(body,el,chart,charts,format);
    const risk=vintage(f.replay?.pledges,f.pledge,day,f.asof);
    const reg=vintage(f.replay?.registers,f.register,day,f.asof);
    const check=vintage(f.replay?.checks,f.crossCheck,day,f.asof);
    const orgs=Object.keys(risk.orgs||{});
    const issues=[];
    if(day<f.asof && !f.replay)note('旧数据包未保留历史版本。缺少到达日期的质押汇总和公告不回填。');
    if(day<f.asof && f.replay?.maxEventDays)
      note('压力和登记汇总最多回放最近 '+format(f.replay.maxEventDays)+' 个资料更新日。公告期限快照每个观察日仅存末版，晚到或后续替换的版本不倒填。无可用版本不代表零质押。');
    if(orgs.length && risk.day<=day) {
      const name=select('pledgeOrg','质权方样本',orgs,orgs[0]), b=risk.orgs[name];
      el('h3','未解押披露样本 · 阈值情景 · '+risk.day,body);
      if(b.path.length) {
        const axis=select('pledgeMeasure','压力口径',['观察日市值','公告记录数'],'观察日市值');
        const unit=axis==='观察日市值'?'亿元':'条', j=unit==='亿元'?2:1;
        const falls=b.path.map(r=>r[0]+'%');
        const drop=select('pledgeShock','假设再跌',falls,'10%');
        const step=b.path[falls.indexOf(drop)], current=b.path[0];
        const sum=j===1?b.valid:b.value;
        const fraction=x=>finite(pct(x,sum))?'占可估样本 '+format(pct(x,sum))+'%':'占比未披露';
        const stat=(x,unit)=>finite(x)?format(x)+unit:'未披露';
        strip([
          ['可估样本',sum,unit,format(b.companies)+' 家 · '+format(b.valid)+' 条'],
          ['当前预警线及以下',current[j],unit,fraction(current[j]),'fr-warn'],
          ['当前平仓线及以下',current[j+6],unit,fraction(current[j+6]),'fr-danger'],
          ['再跌 '+drop+' · 新增平仓线',step[j+8],unit,'新增预警线 '+stat(step[j+2],unit),'fr-danger']
        ]);
        note(name+' · 起始日 '+risk.lower+' 至 '+risk.day+'，仅未解押公告。'+(risk.available?'版本可知日 '+risk.available+'。':'')+'质押率 40% × 160% / 140%，对应起始复权价的 64% / 56%。预警线及以下包含平仓线及以下，两者不相加。');
        const pair=grid();
        const curves=(rows,offset,type)=>['预警线','平仓线'].map((k,i)=>[
          k,col(rows,j+offset+6*i),type,0,{color:ink[2+i],barMaxWidth:20}
        ]);
        plot(pair,'分档新增 · 每再跌 5 个百分点',falls.slice(1),curves(b.path.slice(1),4,'bar'),[unit]);
        plot(pair,'累计触线 · 含观察日已触线',falls,curves(b.path,0,'line'),[unit]);
        note('金额固定为观察日收盘价 × 公告质押股数。缺同日估值或有效股数 '+format(b.missing)+' 条。触线是静态假设，不是融资额、合同条款或实际平仓量。');
        table('当前互斥区间 · '+name,['假设区间','记录(条)','观察日市值(亿元)'],b.rows);
        table('累计触线与相对当前增量 · '+unit,['再跌','预警合计','预警新增','平仓合计','平仓新增'],
          b.path.map((r,i)=>[falls[i],r[j],r[j+2],r[j+6],r[j+8]]),fold('逐档核对 · '+unit));
        if(b.maturity?.length) {
          const term=b.maturity;
          const t=table('可估敞口 · 按预计解押日分层 · '+risk.day,
            ['期限状态','涉及公司(家)','样本('+unit+')','样本占比(%)','预警线及以下('+unit+')','平仓线及以下('+unit+')'],
            term.map(r=>[r[0],r[1],r[j+1],pct(r[j+1],sum),r[j+3],r[j+5]]));
          bars(t,3,col(term,j+1),sum);
          note('已过预计日：预计解押日早于观察日、仍标未解押，可能存在展期或状态更新滞后。到期当天计入未过；三层均保留，触线不代表实际处置。');
        } else issues.push('此版本没有可估样本的预计解押日分层。');

        const groups={'行业':b.industries,'质权方类型':b.orgTypes,'是否控股':b.holders};
        const key=select('pledgeGroup','压力结构',Object.keys(groups),'行业');
        const rank=select('pledgeRank','排序依据',['预警线及以下','平仓线及以下','全部样本'],'预警线及以下');
        const k={'全部样本':j+1,'预警线及以下':j+3,'平仓线及以下':j+5}[rank];
        const sector=[...groups[key]].sort((a,b)=>(b[k]??-1)-(a[k]??-1));
        const heads=[key,'涉及公司(家)','样本('+unit+')','预警线及以下','平仓线及以下'];
        const matrix=r=>[r[0],r[1],r[j+1],r[j+3],r[j+5]];
        const positive=sector.filter(r=>finite(r[k]) && r[k]>0);
        const title=(privateView?'':'可披露')+key+'排名 · '+rank;
        if(positive.length) {
          const t=table(title+(positive.length>10?' · 前十':''),heads,positive.slice(0,10).map(matrix));
          bars(t,(k-j-1)/2+2,col(positive,k),positive[0][k]);
        } else note(title+'：没有可显示的正值，不代表没有风险。');
        if(sector.length>Math.min(10,positive.length))
          table('分组明细 · '+risk.day,heads,sector.map(matrix),fold('展开'+key+'分组 · 含零值与未披露项'));
        if(!privateView)note('只对可披露且大于零的分组排序，不足三家公司及必要的互补项受保护，不代表全样本名次。');
        note('公司可跨组出现。全部质权方包含证券公司；券商 · 控股股东指质权方为证券公司且出质人为控股股东。');
      } else note('该样本无满足估值和展示条件的记录。');
    } else note('截至 '+day+'，包内没有当时可用的未解押公告估值版本，不用后续收盘价或解押状态倒推。');


    if(check.rows?.length) {
      const excess=check.rows[1], unmatched=check.rows[2];
      el('h3','公告与登记同日核对 · 全部质权方 · '+check.day,body);
      strip([
        ['高于登记余额',excess[1],' 家','合并同一公司各笔公告','fr-warn'],
        ['超出股数',excess[6],' 亿股','仅统计高于登记余额组','fr-warn'],
        ['超额组相关市值',excess[4],' 亿元','整组公告市值，非差额'],
        ['登记未匹配',unmatched[1],' 家','余额未知，不计入超出股数']
      ]);
      const t=table('同日同公司 · 版本可知日 '+check.available,
        ['核对结果','公司(家)','公告(条)','可估公告(亿股)','相关市值(亿元)','登记余额(亿股)','超出(亿股)'],
        check.rows.map(r=>[...r.slice(0,6),r===excess?r[6]:'不适用']));
      const values=col(check.rows,4);
      bars(t,4,values,Math.max(...values.filter(finite)));
      note('仅在可核对的最近同日，将近三年可估公告逐公司合计，与登记余额（万股换算为股）比较，容差 '+format(check.toleranceShares)+' 股。范围、展期或更新节奏不同均可能形成差异；不据此扣减敞口，不与其他日期相加。');
    } else note('截至 '+day+' 无可披露的同日公告与已对平登记明细，不跨日估算差额。');

    const history=reg.history??(Number.isInteger(reg.historySize)?f.register.history.slice(0,reg.historySize):[]);
    const hist=history.filter(r=>r[0]<=day);
    if(hist.length) {
      const periods={'近一月':1,'近一年':12,'近三年':36,'全部':null};
      const w=select('pledgeRange','登记历史',Object.keys(periods),'近一年');
      const last=hist.at(-1), start=new Date(last[0]+'T00:00:00Z');
      start.setUTCMonth(start.getUTCMonth()-periods[w]);
      const range=w==='全部'?hist:hist.filter(r=>r[0]>=start.toISOString().slice(0,10));
      const pair=grid(),dates=col(range,0);
      plot(pair,'全市场登记 · 质押股数与市值',dates,
        [['质押股数',col(range,1)],['登记市值',col(range,2),'line',1]],['亿股','亿元']);
      plot(pair,'登记比例与沪深300 · 窗口首个有效值为 100',dates,
        [['登记比例',col(range,3)],['沪深300',rebased(col(range,5)),'line',1]],['%','指数']);
      table('最新登记周报',['登记日','股数(亿股)','市值(亿元)','登记比例(%)','涉及公司(家)'],[last.slice(0,5)]);
      note('登记历史 '+dates[0]+' 至 '+last[0]+'。'+(reg.available?'汇总版本可知日 '+reg.available+'。':'')+'仅沪深300归一化；登记总量与近三年公告不是同一范围，不能加总。');
    } else note('包内没有截至 '+day+' 可用的登记周报版本，不按登记日倒填后来收到的周报。');
    if(reg.day && reg.day<=day) {
      const pair=grid();
      plot(pair,'公司总质押率分布 · '+reg.day,['<10%','10%至<30%','30%至<50%','≥50%','未披露'],
        [['公司数',col(reg.bands,1),'bar']],['家']);
      plot(pair,'高质押公司数 · 有明细的登记周',col(reg.high,0),
        [['≥50%',col(reg.high,2),'bar',0,{color:ink[3]}],['30%至不足50%',col(reg.high,3),'bar',0,{color:ink[2]}]],['家']);
      table('登记结构 · '+reg.day,['总质押率','公司(家)','股数(亿股)','市值(亿元)'],reg.bands);
      table('高质押记录 · 按登记周',['登记日','登记公司(家)','≥50%(家)','30%至不足50%(家)','比例未披露(家)'],
        [...reg.high].reverse(),fold('高质押分周核对 · 仅含公司明细与登记总量可核对的日期'));
      const ind=reg.industries.filter(r=>finite(r[3]) && r[3]>0).slice(0,10);
      if(ind.length)plot(body,(privateView?'':'可披露')+'行业质押市值排名'+(ind.length===10?' · 前十':'')+' · '+reg.day,col(ind,0),[['质押市值',col(ind,3),'bar']],['亿元']);
      if(privateView && reg.companies)securities('本机 · 公司总质押率',
        ['证券代码','公司','行业','总质押率(%)','质押市值(亿元)','股数(亿股)'],reg.companies);
      else if(privateView && day<f.asof)note('此回看版本只保留登记汇总，不拼接最新公司明细。');
    } else issues.push('无可与同日登记周报核对的公司明细，不反推高质押公司数。');


    const visible=new Set(f.announcements||[]);
    const observations=(data.pledge||[]).filter(r=>{
      const stamp=f.announcementAvailable?.[r.day];
      return r.day<=day && visible.has(r.day) && (iso(stamp)?stamp<=day:day===f.asof && stamp==null);
    }).sort((a,b)=>a.day.localeCompare(b.day));
    if(observations.length) {
      const d=select('pledgeDay','公告快照',observations.map(r=>r.day));
      const v=observations.find(r=>r.day===d);
      plot(body,'公告记录 · 预计期限核对 · '+d,col(v.groups,0),
        [['有剩余股数的记录',col(v.groups,1),'bar']],['条']);
      table('记录覆盖，不代表市场存续合同',['期限状态','记录(条)','涉及公司(家，不跨组相加)'],v.groups);
      note('公告口径 '+d+(f.announcementAvailable?.[d]?' · 版本可知日 '+f.announcementAvailable[d]:'')+' · 来源返回 '+format(v.records)+' 条，正剩余股数涉及 '+format(v.issuers)+' 家。可能重复或到期未更新，不能据此推算待购回市值。');
      if(privateView && v.issuerRows)securities('本机 · 公司质押公告覆盖',
        ['代码','公司','正剩余记录','其中已过预计到期日','最近公告日'],v.issuerRows);
    } else issues.push('没有截止日内已到达的公告期限快照。');
    if(!privateView)issues.push('分组中不足三家公司的非空样本不展示。未披露或受保护的单元不按零计算。');
    if(issues.length)gaps(issues);
  };


  function knownDate(released,available,source,back) {
    if(!iso(released) || (available!=null && !iso(available)))return null;
    const stamp=String(source||'').match(/\/P0(\d{4})(\d\d)(\d\d)\d*\.pdf$/);
    const version=stamp && stamp.slice(1).join('-');
    if((version && !iso(version)) || (back && !version && !available))return null;
    return [released,available,version].filter(Boolean).sort().at(-1);
  }

  function priorMonth(m,n=1) {
    const d=new Date(m+'-01T00:00:00Z');
    d.setUTCMonth(d.getUTCMonth()-n);
    return d.toISOString().slice(0,7);
  }

  function officialPanel(archive, sec, day, {body,select,el,table,note,format,issues,back}, ui) {
    const {strip,grid,plot,fold,source}=ui;
    const scope=sec?'securities':'all', label=sec?'证券私募':'全部私募基金';
    const available=archive.rows.map(r=>({...r,available:knownDate(r.released,r.available,r.source,back)}))
      .filter(r=>r.available && r.available<=day && r.month<=r.released.slice(0,7));
    if(!back && archive.missing?.length)issues.push('尚未核齐原件的统计月：'+archive.missing.join('、')+'。');
    if(!available.length){note('截至 '+day+' 暂无已核验的协会月报原件。');return;}
    const month=select('privateReport','统计月',available.map(r=>r.month));
    const range=select('privateRange','观察窗口',['近六月','近一年','全部'],'全部');
    const points=calendar(available.filter(r=>r.month<=month).map(r=>[r.month,r]))
      .slice(range==='全部'?0:range==='近六月'?-6:-12);
    const months=col(points,0), last=points.at(-1)[1], m=last[scope];
    const known=new Set(available.map(r=>r.month));
    const comparable=(m,section)=>section==='change'?known.has(priorMonth(m)):
      section==='annual'?known.has(priorMonth(m,12)):true;
    const field=(key,section)=>points.map(([,r])=>r && comparable(r.month,section)?
      (section?r[scope][section][key]:r[scope][key])??null:null);
    const delta=(key,unit)=>{
      const v=comparable(month,'change')?m.change[key]:null;
      return finite(v)?'较上月 '+(v>0?'+':'')+format(v)+unit:'上月不可比';
    };
    const header=el('div',null,body,'fr-report');
    el('strong',label+' · '+month,header);
    el('span','协会公布 '+last.released+' · 版本可知日 '+last.available,header);
    strip([
      ['存续管理人',m.managers,' 家',delta('managers',' 家')],
      ['存续基金',m.funds,' 只',delta('funds',' 只')],
      ['存续规模',m.assets,' 万亿元',delta('assets',' 万亿元')],
      ['新备案规模',m.newYi,' 亿元',delta('newYi',' 亿元')]
    ]);
    const managers=grid();
    plot(managers,label+' · 存续管理人',months,[
      ['较上月变化',field('managers','change'),'bar',1,{color:'#72b8b0'}],
      ['管理人数',field('managers'),'line',0,{color:ink[0]}]
    ],['家','增减(家)']);
    plot(managers,label+' · 管理人登记',months,[
      ['当月通过',field('approved'),'bar'],
      ...(!sec?[['当月注销',field('cancelled'),'bar',1,{color:ink[2]}]]:[])
    ],sec?['家']:['通过(家)','注销(家)']);
    if(!sec)note('注销仅列协会明确披露的月份，未披露不按零处理，不用存续之差反推。');
    const main=grid();
    plot(main,label+' · 期末存续',months,
      [['存续数量',field('funds')],['存续规模',field('assets'),'line',1]],['只','万亿元']);
    plot(main,sec?'证券私募 · 新备案':'私募基金新备案 · 月度',months,
      [['新备案数量',field('newFunds'),'bar'],['新备案规模',field('newYi'),'line',1]],['只','亿元']);
    const mix=grid();
    if(sec) {
      plot(mix,'证券类占全部私募 · 存续',months,[
        ['管理人数',field('managers','share')],['基金数',field('funds','share')],['规模',field('assets','share')]
      ],['%']);
      plot(mix,'证券类占全部私募 · 新备案',months,
        [['数量占比',field('newFunds','share')],['规模占比',field('newYi','share')]],['%']);
    } else {
      plot(mix,'全部私募 · 管理人规模分组',months,
        [['非零规模',field('nonzero')],['1 亿以上',field('large')]],['家']);
      plot(mix,'1 亿以上管理人 · 占全行业比重',months,
        [['管理人数占比',field('largeManagerShare')],['管理规模占比',field('largeShare')]],['%']);
      note('1 亿以上管理人包含在非零规模管理人中。管理规模占比按协会表 1 和表 2 的亿元合计计算。');
    }
    const changes=grid();
    plot(changes,label+' · 存续较上月变化',months,[
      ['基金数变化',field('funds','change'),'bar'],['规模变化',field('assets','change'),'line',1]
    ],['只','万亿元']);
    plot(changes,label+' · 新备案较上月变化',months,[
      ['数量变化',field('newFunds','change'),'bar'],['规模变化',field('newYi','change'),'line',1]
    ],['只','亿元']);
    const measures=[['存续管理人(家)','managers'],['存续基金(只)','funds'],['存续规模(万亿元)','assets'],
      ['新备案数量(只)','newFunds'],['新备案规模(亿元)','newYi']];
    table(sec?'协会证券类月报':'协会公开月报',['指标',month,'较上月增减','同比(%)'],
      measures.map(([name,k])=>[name,m[k],comparable(month,'change')?m.change[k]:null,
        comparable(month,'annual')?m.annual[k]:null]));
    const shown=points.filter(r=>r[1]).reverse().map(r=>r[1]);
    const records=fold('逐月核对 · '+months[0]+' 至 '+month);
    table('管理人 · 第 1 页'+(sec?'':'及第 4、5 页'),
      ['统计月','存续(家)','登记通过(家)',...(sec?[]:['注销(家)','非零规模(家)','1 亿以上(家)','其管理规模(亿元)'])],
      shown.map(r=>{const x=r[scope];return [r.month,x.managers,x.approved,...(sec?[]:[x.cancelled,x.nonzero,x.large,x.largeYi])];}),records);
    table('基金存续与备案 · 第 6 页',
      ['统计月','基金数(只)','规模(万亿元)','新备案(只)','新备案(亿元)','单只平均(万元)','公布日','版本可用日'],
      shown.map(r=>{const x=r[scope];return [r.month,x.funds,x.assets,x.newFunds,x.newYi,x.averageWan,r.released,r.available];}),records);
    source(last.source,'查看 '+month+' 协会原件',/^https:\/\/www\.amac\.org\.cn\/sjtj\/tjbg\/smjj\//);
    note('管理人登记不等于产品备案，备案不等于成立。存续基金含自主发行和顾问管理，含 FOF。规模受季度末净资产更新、新备案募集等影响，其变化不是净流入或投资收益。');
    note('环比只比相邻月份，同比只比去年同月。公布日与原件网址日期不同时，按较晚者纳入；缺期或缺披露不补零。');
  }

  window.flowPrivate = function({data,X,privateView,body,toolbar,select,val,chart,el,table,note,gaps,securities,format,opts,render,charts,lib,axisName,overlay,asOf,latest}) {
    const f=data.flowRisk;
    if(!f || f.asof!==data.asof){note('私募汇总与看板截止日不一致，暂不展示。');return;}
    const day=cutoff(asOf,latest,f,body,el);
    if(!day)return;
    const back=day<f.asof;
    const ui=tools(body,el,chart,charts,format);
    const {grid,plot,strip,fold,source}=ui;
    const funds=f.funds, issues=[];
    const scope=select('privateScope','基金口径',['私募证券投资基金','全部私募基金'],'私募证券投资基金');
    const sec=scope==='私募证券投资基金';
    if(funds.amac)officialPanel(funds.amac,sec,day,{body,select,el,table,note,format,issues,back},ui);
    else {
      const byMonth=new Map((funds.months||[]).map(r=>[r[0],r]));
      const allowed=(m,released,url)=>{
        const known=knownDate(released,funds.monthAvailable?.[m],url,back);
        return known && known<=day && m<=released.slice(0,7);
      };
      const market=(data.supplement?.privateMarket||[]).filter(r=>byMonth.get(r[0])?.[1]===r[6] && allowed(r[0],r[6],r[7]));
      const filings=(data.filings||[]).filter(r=>allowed(r[0],r[5],r[3]));
      const visible=new Set(market.map(r=>r[0]));
      const all=sec?market:filings;
      if(all.length) {
        const hist=select('privateRange','备案历史',['近六月','近一年','全部'],'全部');
        const rows=calendar(all).slice(hist==='全部'?0:hist==='近六月'?-6:-12);
        const months=col(rows,0), last=rows.at(-1);
        const current=byMonth.get(last[0]), released=last[sec?6:5];
        const known=knownDate(released,funds.monthAvailable?.[last[0]],last[sec?7:3],back);
        const avg=last[1]>0 && finite(last[2])?10000*last[2]/last[1]:null;
        strip([
          ['新备案数量',last[1],' 只',last[0]+' · '+scope],
          ['新备案规模',last[2],' 亿元',released+' 公布 · '+known+' 可知'],
          ['单只平均备案规模',avg,' 万元','当月规模 / 新备案数量'],
          ...(sec?[['证券类规模占比',current[3],'%','占全部私募新备案规模',null,true]]:[])
        ]);
        const pair=sec?grid():body;
        plot(pair,sec?'证券私募 · 新备案':'私募基金新备案 · 月度',months,
          [['新备案数量',col(rows,1),'bar'],['新备案规模',col(rows,2),'line',1]],['只','亿元']);
        if(sec) {
          plot(pair,'证券私募 · 期末存续',months,
            [['存续数量',col(rows,3)],['存续规模',col(rows,4),'line',1]],['只','万亿元']);
          const derived=rows.map(r=>{
            const values=byMonth.get(r[0]);
            if(r.length===1)return [r[0]];
            return visible.has(priorMonth(r[0]))?values:values.slice(0,5);
          });
          const other=grid();
          plot(other,'证券类占全部私募新备案比重',months,
            [['数量占比',col(derived,2)],['规模占比',col(derived,3)]],['%']);
          plot(other,'证券私募 · 期末存续较上月变化',months,
            [['数量变化',col(derived,5),'bar'],['规模变化',col(derived,6),'line',1]],['只','万亿元']);
          table('协会证券类月报',['统计月','新备案(只)','新备案(亿元)','存续(只)','存续(万亿元)','页码','公布日','单只平均(万元)'],
            [...market].reverse().map(r=>[...r.slice(0,7),byMonth.get(r[0])[4]]),fold('协会证券类月报 · 全部已核月份'));
        } else {
          table('协会公开月报',['统计月','新备案(只)','新备案(亿元)','发布日期','原件页码'],
            [...filings].reverse().map(x=>[x[0],x[1],x[2],x[5],x[4]]));
        }
        source(last[sec?7:3],'查看最新协会月报',/^https:\/\/www\.amac\.org\.cn\/sjtj\/tjbg\/smjj\//);
        note('备案数量不等于成立数量。存续规模变动包含净值和申赎等影响，并非净流入。占比只比同一份月报，存续环比只比相邻月份。');
      } else note(scope+' · 截至 '+day+' 无可核验月报版本。');
    }

    const versions=new Map();
    if(privateView)for(const r of [...(funds.priorReadings||[]),...(funds.readings||[])]) {
      const key=JSON.stringify([r[0],r[1],r[2],r[4]]);
      if(iso(r[5]) && r[5]<=day && r[0]<=r[5] && (versions.get(key)?.[5]||'')<r[5])versions.set(key,r);
    }
    const readings=[...versions.values()].sort((a,b)=>b[0].localeCompare(a[0])||b[5].localeCompare(a[5]));
    if(readings.length) {
      const measures=['股票仓位指数','A股信心指数','对当月趋势乐观的受访经理比例','正收益占比'];
      const indicators=measures.map(metric=>readings.find(r=>r[2]===metric)).filter(Boolean);
      if(indicators.length) {
        el('h3','仓位与调查 · 各指标最近一次披露',body);
        strip(indicators.map(([period,sample,metric,value,unit,published])=>[
          sample+' · '+(metric===measures[2]?'当月乐观占比':metric),value,unit,period+' 观察 · '+published+' 披露',
          null,unit==='%'
        ]));
      }
      const trends=new Map();
      for(const [date,sample,metric,v,unit] of [...readings].reverse()) {
        if(![...measures,'成立数量'].includes(metric))continue;
        const k=sample+' · '+metric;
        if(!trends.has(k))trends.set(k,{unit,rows:[],metric});
        trends.get(k).rows.push([date,v]);
      }
      for(const [title,{unit,rows,metric}] of trends) {
        if(rows.length<2 && metric!=='成立数量')continue;
        const history=rows.every(r=>r[0].length===7)?calendar(rows):rows;
        plot(body,title+' · 已披露观察期',col(history,0),[[metric,col(history,1),'bar',0,
          {label:{show:history.length<=4,position:'top',formatter:p=>format(p.value)}}]],[unit]);
      }
      const returns=readings.filter(r=>r[2].includes('月收益') || r[2].includes('月超额收益'));
      if(returns.length) {
        const pair=grid();
        for(const excess of [false,true]) {
          const sample=returns.filter(r=>r[2].includes('超额')===excess);
          if(sample.length)plot(pair,excess?'披露样本 · 月超额收益':'披露样本 · 月绝对收益',
            sample.map(r=>r[0]+'\n'+r[1]),[[excess?'平均月超额':'平均月收益',col(sample,3),'bar',0,
              {color:excess?ink[1]:ink[0],label:{show:true,formatter:p=>format(p.value)}}]],['%']);
        }
      }
      table('本机研究 · 已公布的调查和策略样本',['观察期','样本','指标','数值','单位','发布日期'],
        readings.map(r=>r.slice(0,6)));
      for(const url of unique(col(readings,6))) {
        source(url,'原始披露 · '+readings.find(r=>r[6]===url)[5],/^https:\/\/(?:www|static|ly)\.simuwang\.com\//);
      }
      note('各调查和策略的母样本不同。乐观占比不是信心指数，披露的超额沿用原基准；离散摘数不外推为最新仓位或净值。');
    } else issues.push('股票仓位、经理信心和策略摘数只在本机按已披露观察期列示，非连续商业净值。');
    if(!readings.some(r=>r[2]==='成立数量'))issues.push('未取得按成立日统计的可比新产品数量，未用备案数或存续差额替代。');


    const visibleAt=stamp=>iso(stamp)?stamp<=day:!back && stamp==null;
    const perf=(funds.performance||[]).filter(r=>r.end<=day && visibleAt(r.available) && r.n>=(privateView?3:10));
    if(perf.length) {
      const periods=['周','月','年'].filter(p=>perf.some(r=>r.period===p));
      const p=select('navPeriod','收益周期',periods,periods[0]);
      const panel=perf.filter(r=>r.period===p);
      const sizes=['全部规模',...unique(panel.filter(r=>r.size).map(r=>r.size))];
      const size=select('navSize','管理人规模',sizes,sizes[0]);
      const rows=panel.filter(r=>size===sizes[0]?r.size===null:r.size===size);
      const strategies=unique(rows.map(r=>r.strategy));
      const strategy=select('navStrategy','历史策略',strategies,strategies[0]);
      const periodsForStrategy=rows.filter(r=>r.strategy===strategy).sort((a,b)=>a.end.localeCompare(b.end)||a.start.localeCompare(b.start));
      const interval=r=>r.start+' 至 '+r.end;
      const end=select('navDate','业绩区间',periodsForStrategy.map(interval));
      const selected=periodsForStrategy.find(r=>interval(r)===end);
      const dates=periodsForStrategy.filter(r=>r.end<selected.end || r===selected);
      const same=rows.filter(r=>interval(r)===end);
      const refs=unique(dates.flatMap(r=>Object.keys(r.vs)));
      const ref=refs.length?select('navIndex','业绩参照',refs,refs[0]):null;
      const kind=ref?select('navMode','收益口径',['绝对收益','相对超额'],'绝对收益'):'绝对收益';
      const ex=kind==='相对超额', unit=ex?'百分点':'%';
      const net=(r,x)=>!ex?x:finite(r.vs[ref]?.[0])?x-r.vs[ref][0]:null;
      const positive=r=>ex?(r.vs[ref]?.[1]??null):r.positive;
      const rate=ex?'跑赢比例':'正收益占比';
      const history=[];
      dates.forEach((r,i)=>{
        if(i && dates[i-1].end<r.start)history.push(null);
        history.push(r);
      });
      const labels=history.map(r=>r?.end??'缺期');
      const trace=get=>history.map(r=>r?get(r):null);
      const name=strategy+' · '+size+' · '+p+'度';
      el('h3',name+' · '+end,body);

      strip([
        ['有效产品',selected.n,' 只','同起止日复权净值'],
        ['等权'+kind,net(selected,selected.mean),unit,ex?'相对'+ref:'不按规模加权'],
        ['中位数',net(selected,selected.q[2]),unit,'P50'],
        [rate,positive(selected),'%',ex?'严格跑赢'+ref:'收益严格大于零',null,true]
      ]);
      const ranges=same.map(r=>r.q.map(x=>net(r,x)));
      const values=ranges.flat().filter(finite), lo=Math.min(...values), hi=Math.max(...values);
      const panelTitle='策略分布 · '+kind+'（'+unit+'）';
      if(values.length) {
        const plotArea=el('div',null,body,'fr-ranges');
        el('strong',panelTitle+' · '+end,plotArea);
        const position=x=>hi>lo?100*(x-lo)/(hi-lo):50;
        ranges.forEach((q,i)=>{
          if(!finite(q[2]))return;
          const outer=el('div',null,plotArea,'fr-quant');
          el('span',same[i].strategy,outer);
          const track=el('div',null,outer,'fr-track');
          for(const [a,b,cls] of [[0,4,'fr-span'],[1,3,'fr-iqr'],[2,2,'fr-mid']]) {
            const mark=el('i',null,track,cls);
            mark.style.left=position(q[a])+'%';
            mark.style.width=position(q[b])-position(q[a])+'%';
          }
          track.title=q.map((v,j)=>'P'+[10,25,50,75,90][j]+' '+format(v)).join(' · ');
          el('b',format(q[2]),outer);
        });
        el('span','细线 P10 至 P90 · 色带 P25 至 P75 · 竖线与右值为中位数',plotArea);
      }
      table('同样本区间业绩 · '+unit,['策略','有效产品(只)','等权','P10','P25','P50','P75','P90',rate+'(%)'],
        same.map((r,i)=>[r.strategy,r.n,net(r,r.mean),...ranges[i],positive(r)]));
      const pair=grid();
      plot(pair,name+' · '+kind+'分位',labels,
        [[1,'P25'],[2,'中位数'],[3,'P75']].map(([i,k])=>[k,trace(r=>net(r,r.q[i])),'line',0,{showSymbol:true}]),[unit]);
      plot(pair,name+' · '+rate,labels,[[rate,trace(positive),'bar']],['%']);
      if(ref)plot(body,name+' · 同期绝对收益与'+ref,labels,
        [['样本等权收益',trace(r=>r.mean),'bar'],[ref,trace(r=>r.vs[ref]?.[0]??null),'line',0,{showSymbol:true}]],['%']);
      table('逐期核对 · '+name,['起日','止日','产品(只)','样本收益(%)',...(ref?[ref+'(%)','超额(百分点)','跑赢(%)']:[]),'正收益(%)'],
        [...dates].reverse().map(r=>[r.start,r.end,r.n,r.mean,...(ref?[r.vs[ref]?.[0],finite(r.vs[ref]?.[0])?r.mean-r.vs[ref][0]:null,r.vs[ref]?.[1]]:[]),r.positive]),
        fold('历史样本与对标区间'));
      note('分位数为含端点线性插值。各期只列通过授权与样本门槛的组合，成员可能变化，不连乘为产品净值。超额＝产品收益减同起止日指数涨跌幅，缺任一端则留空。');
    } else note('截至 '+day+'，包内没有当时可用且达到展示门槛的授权复权净值汇总。周月策略收益分布、正收益占比及超额均未披露。');


    const refs=(funds.reference||[]).filter(r=>r[0].slice(0,7)<day.slice(0,7) && visibleAt(funds.referenceAvailable?.[r[0]]));
    if(back)note('协会按公开原件可知日，调查按披露日。净值汇总及市场参照只保留当前版本，晚到、后续修订或缺版本时间的观测不倒填。');
    if(refs.length) {
      const w=select('privateRefRange','市场参照',['近一年','近三年','全部'],'全部');
      const points=calendar(refs).slice(w==='全部'?0:w==='近一年'?-12:-36);
      const start=points.findIndex(r=>[1,2,3].every(i=>finite(r[i])));
      if(start>=0) {
        const r=points.slice(start);
        plot(body,'市场参照 · 宽基走势（非私募收益）',col(r,0),
          series(r,['沪深300','中证500','中证1000']).map(([k,a])=>[k,rebased(a)]),['首日=100']);
        note(r[0][0]+' 至 '+r.at(-1)[0]+' · 已结束自然月的最后可见交易日，三条指数按共同起点归一化。缺值留空，不能代表基金仓位或产品表现。');
      }
    }
    issues.push('同一策略、起止日和规模组最低样本量：'+(privateView?'本机 3 只。':'公开 10 只，且须获汇总授权。'));
    gaps(issues);
  };
})();

;
'use strict';

// Older packages still hand the single-basis comparison to unlockSameMonth.
window.flowSupply = function({D,root,state,local,head,chapter,statline,chart1,plot,bar,line,axis,dateAxis,table,fmt,ok,sg,select,esc,render,selectedDate}) {
  const u = D.unlockCalendar, boards = window.ETF_BOARDS_DATA || {};
  const pin = selectedDate(), observed = u?.stamp?.slice(0, 10);
  const months = Object.keys(u?.months || {}).sort();
  if (!observed || !months.length || (pin && observed > pin) || u.industryDate > observed) {
    head('限售股解禁', pin ? '截至 ' + pin + ' 未载入可用的日历快照' : '尚无可核验的日历快照');
    message('不以较晚的解禁安排回填历史。未取得快照不代表没有解禁。');
    return null;
  }
  const cutoff = pin || observed, current = observed.slice(0, 7);
  const suggested = u.week?.days?.at(-1)?.[0]?.slice(0, 7);
  const base = months.includes(current) ? current : months[0];
  const supply = boards.flowSupply;
  const extra = supply?.stamp === u.stamp && !(supply.asof > cutoff) &&
    supply.industryDate === u.industryDate ? supply : null;
  const currentBook = extra?.current;
  const dual = currentBook?.stamp === u.stamp && currentBook.industryDate === u.industryDate &&
    months.every(k => currentBook.months?.[k]?.stats?.[1] === u.months[k].stats[1]);
  const detail = local && boards.audience !== 'public' && Array.isArray(D.unlockEvents);
  const all = '*', sectorKey = 'fsIndustry', typeKey = 'fsType';
  const cells = new Map(), industries = new Set(), types = new Set(), dates = [];
  const key = (a, b, c) => [a, b, c].join('\x1f');
  const cmp = (a, b) => a.localeCompare(b, 'zh');
  const stampText = s => s.slice(0, 16).replace('T', ' ');
  const number = (x, unit) => ok(x) ? fmt(x) + ' ' + unit : '未披露';
  const total = (rows, i) => rows.reduce((sum, r) => sum + r[i], 0);
  const pct = (a, b) => ok(a) && b > 0 ? 100 * a / b : null;
  const get = (period, sector, kind) => cells.get(key(period, sector, kind));
  const perBatch = (r) => key(r[0], r[1], r[3]);
  const supplement = new Map(detail && dual ? (extra.batches || []).map(
    ([d,k,t,q,v,origin]) => [key(d,k,t),[q,v,origin]]) : []);
  const bands = ['不足10%', '10%至不足30%', '30%及以上', '未披露'];
  const band = v => bands[!ok(v) ? 3 : v < 10 ? 0 : v < 30 ? 1 : 2];

  function message(text) {
    const p = document.createElement('p');
    p.className = 'fsup-note';
    p.textContent = text;
    root.append(p);
  }
  function section(...args) {
    chapter(...args);
    root.lastElementChild.classList.add('fsup-chapter');
  }
  function fold(title, headers, rows, styles) {
    if (!rows.length) return;
    const box = document.createElement('details'), summary = document.createElement('summary');
    box.className = 'fsup-detail';
    summary.textContent = title + ' · ' + rows.length + ' 项';
    box.append(summary);
    root.append(box);
    box.append(table(title, headers, rows, styles, null, 32));
  }
  function add(period, sector, kind, stats) {
    const id = key(period, sector, kind);
    if (detail && cells.has(id)) return;
    const copy = stats.slice();
    if (!detail && copy[0]===1 && ok(copy[3])) copy[2]=null;
    cells.set(id,copy);
  }
  // Local-only intersections use the existing batches, never company counts from margins.
  function stats(rows) {
    const priced = rows.filter(r => ok(r[7]));
    const out = [new Set(rows.map(r => r[1])).size, rows.length, total(rows, 5),
      priced.length ? total(priced, 7) : null, priced.length];
    if (dual) {
      const matches = rows.map(r => supplement.get(perBatch(r))).filter(Boolean);
      const valued = matches.filter(r => ok(r[1]));
      out.push(matches.length===rows.length && matches.every(r=>ok(r[0])) ? total(matches,0) : null,
        valued.length ? total(valued,1) : null, valued.length);
    }
    return out;
  }
  if (detail) {
    const groups = new Map();
    for (const r of D.unlockEvents) {
      for (const period of ['', r[0].slice(0, 7), r[0]]) {
        for (const sector of ['', r[4]]) for (const kind of ['', r[3]]) {
          const id = key(period, sector, kind);
          if (!groups.has(id)) groups.set(id, []);
          groups.get(id).push(r);
        }
      }
    }
    for (const [id, rows] of groups) cells.set(id, stats(rows));
  }
  for (const [period, sector, kind, ...s] of extra?.groups || []) {
    if (s[0] >= 3 && (!detail || ok(s[3]))) add(period, sector, kind, s);
  }
  for (const m of months) {
    const b = u.months[m];
    add(m, '', '', b.stats);
    for (const [d, ...s] of b.days) { dates.push(d); add(d, '', '', s); }
    for (const [g, ...s] of b.industries) { industries.add(g); add(m, g, '', s); }
    for (const [k, ...s] of b.types) { types.add(k); add(m, '', k, s); }
  }
  if (dual && !detail) {
    function attach(period,g,k,stats) {
      const cell = get(period,g,k);
      if (!cell || cell[0]!==stats[0] || cell[1]!==stats[1]) return;
      cell.splice(5,3,...stats.slice(2,5));
    }
    for (const [period,g,k,...a] of currentBook.groups || []) {
      if (a[0]>=3) attach(period,g,k,a);
    }
    for (const m of months) {
      const b = currentBook.months[m];
      attach(m,'','',b.stats);
      for (const [d,...a] of b.days) attach(d,'','',a);
      for (const [g,...a] of b.industries) attach(m,g,'',a);
      for (const [k,...a] of b.types) attach(m,'',k,a);
    }
  }
  if (!detail && !extra) {
    // Only the additive margins are available in earlier calendar packages.
    function roll(g, k) {
      const rows = months.map(t => get(t, g, k)).filter(r => r?.[1]);
      const valid = rows.filter(r => ok(r[3]));
      if (rows.length) add('', g, k, [null, total(rows, 1), rows.every(r=>ok(r[2]))?total(rows, 2):null,
        valid.length ? total(valid, 3) : null, total(rows, 4)]);
    }
    roll('', '');
    for (const g of industries) roll(g, '');
    for (const k of types) roll('', k);
  }
  const available = (items, title) => [[all, title], ...[...items].sort(cmp).map(k => [k, k])];
  const periods = [[base,base+(current===base?' · 快照月':'')],[all,'全期'],...months.filter(d=>d!==base)];
  const controls = select('um', '解禁月份', periods, months.includes(suggested) ? suggested : base)
    + select(sectorKey, '申万一级', available(industries, '全部行业'), all)
    + select(typeKey, '限售类型', available(types, '全部类型'), all)
    + select('fsMetric', '图表指标', [['3', '参考市值'], ['2', dual?'解禁股数':'计划股数'], ['1', '解禁批次']], '3');
  const m = state.um === all ? '' : state.um;
  const sector = state[sectorKey] === all ? '' : state[sectorKey];
  const kind = state[typeKey] === all ? '' : state[typeKey];
  const scope = m || '全期', metric = Number(state.fsMetric);
  const unit = ['', '批', '亿股', '亿元'][metric];
  const label = ['', '解禁批次', dual?'股数':'计划股数', '参考市值'][metric];
  const paired = dual && metric!==1;
  const subset = sector || kind;
  const s = get(m, sector, kind);
  const span = months[0] + ' 至 ' + months.at(-1);
  const complete = a => a?.[1]>0 && a[4]===a[1] && ok(a[3]);
  const change = (a,b) => complete(a) && complete(b) && b[3]>0 ? (a[3]/b[3]-1)*100 : null;
  const historical = (book,k) => {
    const h=book.historyMonths?.[k];
    return book.months[k]?.stats ?? (h?.[1] && h[1]<=observed ? h[0] : null);
  };
  const signedPct = x => ok(x) ? (x>=.005?'+':'') + fmt(Math.abs(x)<.005?0:x) + '%' : '未披露';
  function readout(title,book,qty,amount,priced) {
    const last = m && !subset ? historical(book,(Number(m.slice(0,4))-1)+m.slice(4)) : null;
    const rate = last ? change(book.months[m].stats,last) : null;
    return [title,number(amount,'亿元'),(ok(rate)?'同比 '+signedPct(rate)+' · ':'') +
      (ok(qty)?number(qty,'亿股'):'股数未单列') + ' · 有价 ' + countText(priced) + '/' + s[1] + ' 批'];
  }
  const countText = x => ok(x) ? String(x) : '未披露';
  head('限售股解禁', '沪深京普通 A 股 · ' + span + ' · 快照 ' + stampText(u.stamp) + '（北京）', controls);
  root.lastElementChild.classList.add('fsup-head');
  if (s && s[1]) {
    const [n, count, qty, amount, priced] = s;
    const coverage = !subset && dual ? currentBook.coverage?.[m] : null;
    statline(dual ? [
      readout('计划参考市值',u,qty,amount,priced),
      readout('当批参考市值',currentBook,s[5],s[6],s[7]),
      ['涉及公司',ok(n)?fmt(n,0)+' 家':'无法去重',scope+' · '+count+' 批'],
      ['计划减当批',priced===count && s[7]===count && ok(amount) && ok(s[6]) ?
        number(amount-s[6],'亿元'):'未完整计价',coverage ?
          '数量不同 '+coverage[1]+' 批 · 计划为正且当批为零 '+coverage[2]+' 批' : '同一组批次 · 两方完整计价才计算']
    ] : [
      ['有价部分参考市值', ok(amount) ? number(amount, '亿元') : priced ? '小样本不展示' : '未披露', priced + ' / ' + count + ' 批有价'],
      ['计划解禁股数', number(qty, '亿股'), scope + ' · ' + (sector || '全部行业')],
      ['涉及公司', ok(n) ? fmt(n, 0) + ' 家' : '无法去重', ok(n) ? '区间内按证券代码去重' : '跨月公司数不可相加'],
      ['估值覆盖率', number(pct(priced, count), '%'), count + ' 批，未计价 ' + (count - priced) + ' 批']
    ]);
    root.lastElementChild.classList.add('fsup-stats');
  } else {
    message(!detail && (subset || !m) ? '当前组合无可展示的汇总，可能未列计划或未达到披露门槛。' : '当前范围未列符合条件的计划。');
  }
  message(dual ? '计划、当批分别按来源披露股数 × 各批参考价，仅汇总有价批次；两者不相加。当批不是已核实的实际上市流通量，解禁也不代表减持。快照日之后均为安排，可能修订。' :
    '解禁不等于减持。计划股数 × 各批参考价，仅汇总有价批次；参考价不保证同日。历史计划不等于实际上市流通量，未来安排可能修订。');
  const origin = dual && currentBook.industrySources;
  if (origin) message('全期申万一级 · ' + (u.industryDate || '日期未披露') + '：原映射 ' + origin['原映射'] +
    ' 批，同日全市场行业表补齐 ' + origin['同日补齐'] + ' 批，未映射 ' + origin['未映射'] +
    ' 批。冲突 ' + origin['冲突批次'] + ' 批，不覆盖原分类。');
  if (!detail && extra) message('交叉分组至少覆盖 ' + extra.minCompanies + ' 家。单一公司不并列股数和市值，部分股数按相邻解禁日合并；未单列不等于零。');
  if (!extra && !detail) message('未载入同一快照的交叉汇总，仅展示原日历已提供的分组。');

  const selectedDays = dates.filter(d => d.startsWith(m));
  const days = selectedDays.map(d => [d, get(d, sector, kind)]);
  const monthly = months.map(d => [d, get(d, sector, kind)]);
  const byValue = (a, b) => (b[1][metric] ?? -1) - (a[1][metric] ?? -1) || cmp(a[0], b[0]);
  const sectors = [...industries].map(g => [g, get(m, g, kind)]).filter(r => r[1]).sort(byValue);
  const categories = [...types].map(k => [k, get(m, sector, k)]).filter(r => r[1]).sort(byValue);
  const value = row => row[1]?.[1] ? row[1][metric] : null;
  const other = row => row[1]?.[1] ? row[1][metric+3] ?? null : null;
  const color = '#307c80', accent = '#bd6529', blue = '#4774af';
  const windows = paired && metric===2 && !subset && !detail ? currentBook.quantityWindows : null;
  const ranges = months.filter(t=>t.startsWith(m) && windows?.[t]).flatMap(t=>windows[t]);
  const dailyRows = ranges.length ? months.filter(t=>t.startsWith(m)).flatMap(t=>
    windows[t]?.map(([start,end,p,c])=>[start===end?start:start+' 至 '+end.slice(5),[null,1,p,null,0,c]]) ??
    days.filter(([d])=>d.startsWith(t))) : days;
  function toggle(k, choice) {
    state[k] = state[k] === choice ? all : choice;
    state.fsDay = all;
    render();
  }
  function pair(drawLeft, drawRight) {
    const grid = document.createElement('div');
    grid.className = 'fsup-pair';
    root.append(grid);
    for (const draw of [drawLeft, drawRight]) {
      const c = draw();
      grid.append(root.lastElementChild);
      c?.resize();
    }
  }
  function timeline(rows, daily) {
    const labels = rows.map(r => r[0]), zoom = rows.length > 40;
    const covered = rows.filter(r => r[1]?.[1]).length;
    const tag = daily ? scope : m ? '选中 ' + m : '全期';
    const note = daily ? (ranges.length?'区间为合并日合计，不拆到单日。':'按日历原日期，不顺延。') :
      (paired?'各月按同一筛选范围统计。':'各月按当前行业、类型统计；橙色为所选月份。');
    if (!covered) {
      message((daily ? '每日' : '月度') + ' · 此组合没有可展示的分组，不以零填充。');
      return;
    }
    if (!rows.some(r => ok(value(r)) || (paired && ok(other(r))))) {
      message((daily ? '每日' : '月度') + ' · 有计划但无可展示的' + label + '。');
      return;
    }
    const c = plot((daily ? ranges.length?'分段':'每日' : '月度') + '解禁' + label, tag + ' · ' + unit, {
      legend:{show:paired,top:0,itemWidth:13,textStyle:{fontSize:11}},
      grid:{left:6, right:12, top:paired?35:18, bottom:zoom ? 45 : 12, containLabel:true},
      xAxis:{...dateAxis(labels), axisLabel:{hideOverlap:true, formatter:d => daily && m ? d.slice(5) : d.slice(2).replaceAll('-', '/')}},
      yAxis:{...axis(''), minInterval:metric === 1 ? 1 : 0, splitNumber:4},
      dataZoom:zoom ? [{type:'inside', zoomOnMouseWheel:'ctrl'}, {type:'slider', height:18, bottom:6}] : [],
      series:paired ? [bar('计划',rows.map(value),blue),bar('当批',rows.map(other),color)] :
      [bar(label + '（' + unit + '）', rows.map(value), p => {
        const d = labels[p.dataIndex];
        if (daily) return d > observed ? blue : color;
        return d === m ? accent : d > current ? blue : color;
      })]
    }, note + (daily && !paired ? '蓝色为快照日之后的计划。' : '') +
       (subset && !detail ? ' 已展示 ' + covered + ' 个' + (daily ? '日期' : '月份') + '，空白含未达门槛或未列计划。' : ''), 232);
    if (!daily) c.on('click', e => toggle('um', labels[e.dataIndex]));
    return c;
  }
  function rank(title, tag, data, unitName, note, active, onPick) {
    if (!data.length) { message(title + ' · 暂无可比较的' + tag); return; }
    const cats = {type:'category', inverse:true, data:data.map(r => r[0]),
      axisTick:{show:false}, axisLine:{show:false}};
    const both = (paired && !!onPick) || (dual && !onPick && data[0].length===3);
    const c = plot(title, tag + ' · ' + unitName, {
      legend:{show:both,top:0,itemWidth:12,textStyle:{fontSize:11}},
      grid:{left:4, right:4, top:both?34:8, bottom:8, containLabel:true},
      xAxis:{...axis(''), splitNumber:3, show:false},
      yAxis:[{...cats, axisLabel:{interval:0, width:both?88:106, overflow:'truncate', color:'#31475f',
          fontWeight:active?'bold':'normal',formatter:v=>v===active?'› '+v:v}},
        {...cats, position:'right', axisLabel:{interval:0, color:'#31475f',
          formatter:(_, i) => both ? fmt(data[i][1])+'\n'+(ok(data[i][2])?fmt(data[i][2]):'未披露') :
            fmt(data[i][1], unitName === '批' ? 0 : 2)}}],
      series:both ? [bar('计划',data.map(r=>r[1]),blue),bar('当批',data.map(r=>r[2]),color)] :
        [bar(tag, data.map(r => r[1]), p => active && data[p.dataIndex][0] === active ? accent : color)]
    }, (both?(onPick?'按计划排序，':'')+'上为计划、下为当批。':'')+note, Math.max(135, data.length * (both?38:27) + (both?44:24)));
    if (onPick) c.on('click', e => onPick(data[e.dataIndex][0]));
    return c;
  }
  function peers(rows, isSector) {
    const selected = isSector ? sector : kind;
    const ranked = rows.filter(r => ok(value(r))).map(r => [r[0], value(r),other(r)]);
    const top = ranked.slice(0, 10);
    const chosen = ranked.find(r => r[0] === selected);
    if (chosen && !top.includes(chosen)) top.splice(9, 1, chosen);
    return rank(isSector ? '申万一级行业排序' : '限售类型排序', label, top, unit,
      scope + ' · ' + (isSector ? kind || '全部类型' : sector || '全部行业') +
      '。' + (chosen && ranked.indexOf(chosen) >= 10 ? '前九及所选项。' : '按披露值列前十。') +
      (isSector ? '申万映射 ' + (u.industryDate || '日期未披露') + '，未映射计入总量。' : '组合类型按原批次归类，不拆分。'),
      selected, name => toggle(isSector ? sectorKey : typeKey, name));
  }
  pair(() => timeline(monthly, false), () => timeline(dailyRows, true));
  // A suppressed day must not make another date appear to be the peak.
  const dayCount = days.reduce((n, r) => n + (r[1]?.[1] || 0), 0);
  function peak(i,basis) {
    if (!(s?.[i]>0) || dayCount!==s[1] || days.some(([,a])=>a?.[1] && !ok(a[i]))) return '';
    const ranked = days.filter(r => ok(r[1]?.[i])).sort((a,b)=>b[1][i]-a[1][i]);
    if (ranked.length >= 3) {
      const sum = rows => rows.reduce((n, row) => n + row[1][i], 0);
      const share = pct(sum(ranked.slice(0, 3)), sum(ranked));
      return basis + label + '最高日 ' + ranked[0][0] + '，' + fmt(ranked[0][1][i],metric===1?0:2) +
        ' ' + unit + '，前三日占 ' + number(share,'%') + '。';
    }
  }
  const peaks = [peak(metric,paired?'计划':''),paired && peak(metric+3,'当批')].filter(Boolean);
  if (peaks.length) message(scope+' · '+peaks.join(' '));
  pair(() => peers(sectors, true), () => peers(categories, false));
  const styles = ['', 'int', 'int', '', '', 'int', ''];
  function breakdown(title, keyName, rows) {
    if (dual) {
      fold(title,[keyName,'公司数','批次','计划（亿股）','当批（亿股）','计划市值（亿元）','当批市值（亿元）',
        '计划有价','当批有价','计划覆盖率（%）','当批覆盖率（%）'],rows.filter(r=>r[1]?.[1]).map(([name,a])=>
        [name,a[0],a[1],a[2],a[5]??null,a[3],a[6]??null,a[4],a[7]??null,pct(a[4],a[1]),pct(a[7],a[1])]),
        ['','int','int','','','','','int','int']);
      return;
    }
    fold(title, [keyName, '公司数', '批次', '计划（亿股）', '参考市值（亿元）', '有价批次', '覆盖率（%）'],
      rows.filter(r => r[1]?.[1]).map(([name, a]) => [name, ...a, pct(a[4], a[1])]), styles);
  }
  breakdown('月度解禁规模', '月份', monthly);
  breakdown('逐日解禁日历', '日期', days);
  if (ranges.length) fold('合并日期股数',['起始日期','结束日期','计划（亿股）','当批（亿股）'],ranges,[]);
  breakdown('行业解禁规模', '申万一级', sectors);
  breakdown('限售股份类型', '原始类型', categories);

  const sup = boards.supplement, sourceDay = sup?.unlockAsOf;
  const independent = sourceDay && sourceDay <= cutoff && sourceDay <= observed;
  const bandMonths = independent ? months.filter(k => k.startsWith(m) &&
    bands.some(b => sup.unlockBands?.[k]?.[b] > 0)) : [];
  const linked = detail && extra?.ratioStamp?.slice(0, 10) === observed && Array.isArray(extra.ratios);
  const ratios = new Map(linked ? extra.ratios.map(([d, code, k, v]) => [key(d, code, k), v]) : []);
  const batches = detail ? D.unlockEvents
    .filter(r => r[0].startsWith(m) && (!sector || r[4] === sector) && (!kind || r[3] === kind))
    .map(r => [...r.slice(0,8), ratios.get(perBatch(r)) ?? null,
      ...(dual ? supplement.get(perBatch(r)) || [null,null,null] : [])]) : [];
  const ratioCount = batches.filter(r => ok(r[8])).length;

  section(1, '解禁占流通 A 股比例', '当批口径 · ' + scope);
  message('流通比为当批占流通 A 股比例，沿用来源披露值，不是计划比例或占总股本比例。可超过 100%，不跨批相加，不用计划量倒推分母。');
  function histogram(names, counts, title, note) {
    return plot(title, '批', {
      grid:{left:4, right:10, top:24, bottom:6, containLabel:true}, legend:{show:false},
      xAxis:{...dateAxis(names), axisLabel:{interval:0, fontSize:11, formatter:k => k.replace('至不足', '至\n不足')}},
      yAxis:{...axis(''), minInterval:1, splitNumber:3},
      series:[{...bar('解禁批次', counts, p => [color, blue, accent, '#adb6c0'][p.dataIndex]),
        label:{show:true, position:'top', color:'#31475f'}}]
    }, note, 184);
  }
  function independentBars() {
    if (!bandMonths.length) { message('当前月份范围没有可用的独立比例快照。'); return; }
    const counts = bands.map(k => bandMonths.reduce((n, t) => n + (sup.unlockBands[t][k] ?? 0), 0));
    return histogram(bands, counts, '全市场 · 解禁占流通股比例分布',
      '观察日 ' + sourceDay + '，覆盖 ' + bandMonths.length + ' 个月。按批次计，不受行业和类型筛选影响。');
  }
  if (linked && batches.length) {
    const counts = bands.map(k => batches.filter(r => band(r[8]) === k).length);
    pair(independentBars, () => histogram([...bands.slice(0, 3), '无匹配值'], counts, '当前筛选 · 当批流通比',
      '比例快照 ' + stampText(extra.ratioStamp) + '（北京），' + ratioCount + ' / ' + batches.length +
      ' 批有值。仅匹配同日快照中日期、代码、类型和计划量一致的批次。'));
  } else {
    independentBars();
  }
  const amountSort = '按参考市值', currentSort='按当批参考市值', floatSort = '按占流通股比例';
  const sortControl = () => select('unlockSort', '排序', [[amountSort, '按计划参考市值'],
    ...(dual?[currentSort]:[]), [floatSort, '按当批占流通 A 股比例']], amountSort);
  const descending = j => (a, b) => (b[j] ?? -1) - (a[j] ?? -1);
  function searchable(host, title, cols, rows, formats) {
    const input = document.createElement('input');
    input.type = 'search';
    input.placeholder = '公司名称、代码或关键词';
    input.setAttribute('aria-label', title + '筛选');
    input.className = 'fsup-search';
    const panel = document.createElement('div');
    panel.className = 'fsup-results';
    host.append(panel);
    panel.append(input);
    let el;
    function draw() {
      const query = input.value.trim().toLowerCase();
      const hits = query ? rows.filter(r => r.some(v => String(v ?? '').toLowerCase().includes(query))) : rows;
      el?.remove();
      el = table(title, cols, hits, formats, null, 40);
      panel.append(el);
    }
    input.oninput = draw;
    draw();
  }
  if (detail) {
    section(2, '个股与解禁批次', [scope, sector, kind].filter(Boolean).join(' · '), sortControl());
    const byRatio = state.unlockSort === floatSort;
    const byCurrent = dual && state.unlockSort === currentSort;
    if (!linked) message('没有可与主日历核对的同日比例快照。独立补源另列，不跨日拼接。');
    const companies = new Map();
    for (const r of batches) {
      if (!companies.has(r[1])) companies.set(r[1], []);
      companies.get(r[1]).push(r);
    }
    const leaders = [];
    for (const [code, rows] of companies) {
      const [, count, qty, amount, priced, units, batchAmount] = stats(rows);
      const peak = rows.filter(r => ok(r[8])).sort(descending(8))[0];
      const first = rows[0];
      leaders.push([code, first[2], first[4], count, qty, amount, priced, peak?.[8] ?? null,
        peak?.[0] ?? null, peak?.[3] ?? null,...(dual?[units,batchAmount]:[])]);
    }
    const sortColumn = byRatio ? 7 : byCurrent ? 11 : 5;
    const top = leaders.filter(r => ok(r[sortColumn])).sort(descending(sortColumn)).slice(0, 10);
    if (top.length) {
      rank('个股前十', byRatio ? '最高单批流通比' : byCurrent?'按当批有价合计':'按计划有价合计',
        top.map(r => [r[1] + ' ' + r[0],...(dual && !byRatio?[r[5],r[11]]:[r[sortColumn]])]),
        byRatio ? '%' : '亿元', '按代码去重。市值只合计有价批次；流通比取最高单批，表内列对应日期和类型。');
      fold('前十公司与最高比例批次', ['代码','公司','申万一级','批次','计划（亿股）',...(dual?['当批（亿股）']:[]),
        '计划市值（亿元）',...(dual?['当批市值（亿元）']:[]),'计划有价批次','最高单批流通比（%）','对应日期','对应类型'],
        dual?top.map(r=>[...r.slice(0,5),r[10],r[5],r[11],...r.slice(6,10)]):top,
        dual?['','','','int','','','','','int']:['','','','int','','','int']);
    } else {
      message('当前筛选没有可用于个股排名的' + (byRatio ? '流通比。' : '参考市值。'));
    }
    const dayOptions = [...new Set(batches.map(r => r[0]))].sort();
    const filters = select('fsDay', '解禁日', [[all, '全部日期'], ...dayOptions], all)
      + select('fsBand', '单批流通比', [[all, '全部比例'], ...bands.slice(0, 3), [bands[3], '未披露或未匹配']], all)
      + select('fsPrice', '计价状态', [[all, '全部批次'], ['yes', '已计价'], ['no', '未计价']], all);
    section(3, '本机公司解禁明细', '以下筛选仅限批次表', filters);
    const sort = descending(byRatio ? 8 : byCurrent ? 10 : 7);
    const rows = batches.filter(r => (state.fsDay === all || r[0] === state.fsDay)
      && (state.fsBand === all || band(r[8]) === state.fsBand)
      && (state.fsPrice === all || ok(r[byCurrent?10:7]) === (state.fsPrice === 'yes')))
      .sort((a, b) => sort(a, b) || cmp(a[0], b[0]) || cmp(a[1], b[1]));
    const fields=['解禁日','代码','公司','限售类型','申万一级','计划（亿股）'];
    searchable(root,'解禁批次排名',dual?
      [...fields,'当批（亿股）','计划市值（亿元）','当批市值（亿元）','参考价（元）','当批占流通 A 股（%）','行业来源']:
      [...fields,'参考价（元）','计划市值（亿元）','当批占流通 A 股（%）'],
      dual?rows.map(r=>[...r.slice(0,6),r[9],r[7],r[10],r[6],r[8],r[11]]):rows,[]);
    if (independent && sup.unlockFloat?.length) {
      const source = sup.unlockFloat.filter(r => months.includes(r[2].slice(0, 7)) && r[2].startsWith(m));
      const box = document.createElement('details'), summary = document.createElement('summary');
      box.className = 'fsup-detail';
      summary.textContent = '独立补源批次 · ' + sourceDay + ' · ' + scope + '全市场（' + source.length + ' 批）';
      box.append(summary);
      root.append(box);
      searchable(box, '独立批次排名', ['代码','公司','解禁日','股份类型','补源计划市值（亿元）','当批占流通 A 股（%）'],
        source.sort(descending(byRatio ? 5 : 4)), []);
    }
  }
  const link = document.createElement('a');
  link.href = 'https://data.eastmoney.com/dxf/detail.html';
  link.className = 'unlock-link';
  link.textContent = '数据来源：东方财富解禁个股明细';
  root.append(link);

  const compareControl = m ? '' : select('fsCompare', '对照月份', months, base);
  section(detail ? 4 : 2, '前五年同月对照', '全市场整月 · 不分行业和限售类型', compareControl);
  if (dual) {
    const target=m || state.fsCompare;
    const samples=Array.from({length:6},(_,i)=>{
      const k=(Number(target.slice(0,4))-i)+target.slice(4);
      const plan=historical(u,k), batch=historical(currentBook,k);
      return [k,plan?.[1]?plan:null,batch?.[1]?batch:null];
    });
    const series=samples.slice().reverse();
    const [,plan,batch]=samples[0];
    const diff=(x,y)=>complete(x)&&complete(y)?x[3]-y[3]:null;
    const shares=(x,y)=>ok(x?.[2]) && y?.[2]>0 ? (x[2]/y[2]-1)*100 : null;
    const coverage=a=>a?a[4]+' / '+a[1]:'未收录';
    plot('与前五年同月相比',target+' · 亿元',{
      xAxis:{...dateAxis(series.map(r=>r[0].slice(0,4))),axisLabel:{hideOverlap:true}},yAxis:axis(''),
      grid:{left:6,right:12,top:38,bottom:12,containLabel:true},
      series:[bar('计划参考市值',series.map(r=>r[1]?.[3]??null),blue),
        bar('当批参考市值',series.map(r=>r[2]?.[3]??null),color)]
    },'整月参考市值 · 计划同比 '+signedPct(change(plan,samples[1][1]))+
      '，当批同比 '+signedPct(change(batch,samples[1][2]))+'。历史月为事后回查，计价不完整不算市值变化率。',238);
    table('逐年同月对照 · '+target,['月份','计划市值（亿元）','当批市值（亿元）','计划市值差（亿元）','当批市值差（亿元）',
      '计划市值变化（%）','当批市值变化（%）','计划（亿股）','当批（亿股）','计划股数变化（%）','当批股数变化（%）',
      '公司数','计划有价 / 批次','当批有价 / 批次'],samples.slice(1).map(([k,a,b])=>
      [k,a?.[3]??null,b?.[3]??null,diff(plan,a),diff(batch,b),change(plan,a),change(batch,b),a?.[2]??null,
        b?.[2]??null,shares(plan,a),shares(batch,b),a?.[0]??null,coverage(a),coverage(b)]),
      ['','','','sign','sign','sign','sign','','','sign','sign','int']);
    message('差额与变化率均为所选月对各年同月；仅第一行为同比。基数为零不算百分比，参考价变化也会影响市值。');
    return null;
  }
  // The legacy exporter records zero sums for an empty month. Keep it out of comparisons.
  const compareStats = a => !a[1] ? [0,0,null,null,0] :
    (!detail && a[0]===1 && ok(a[3]) ? [a[0],a[1],null,a[3],a[4]] : a);
  const compareMonths = Object.fromEntries(months.map(k => [k, {stats:compareStats(u.months[k].stats)}]));
  const historyMonths = Object.fromEntries(Object.entries(u.historyMonths || {})
    .filter(([, row]) => row[1] && row[1] <= observed)
    .map(([k, [a, d]]) => [k, [compareStats(a), d]]));
  return {calendar:{months:compareMonths, historyMonths}, month:m || state.fsCompare};
};

;
(() => {
'use strict';
const palette=['#274fa6','#ca5638','#20786e','#8760af','#506bb8','#b27b2c','#4a889b','#b44e71'];
window.flowInstitutions=function(ctx){
 const {data,privateView,body,el,select,chart,table,note,securities,format}=ctx;
 const stock=data.flowInvestors;
 const f=v=>Number.isFinite(v)?format(v):'—';
 const signed=(v,u='')=>Number.isFinite(v)?(v>=.005?'+':'')+f(Math.abs(v)<.005?0:v)+u:'—';
 const cls=v=>v>.005?'fi-positive':v<-.005?'fi-negative':'';
 const heading=(key,title,meta)=>{
   const row=el('div',null,body,'fi-heading');
   el('b',key,row);el('h3',title,row);el('span',meta,row);
 };
 function metrics(host,items){
   const line=el('div',null,host,'fi-metrics');
   for(const [label,value,caption,v] of items){
     const box=el('div',null,line);el('span',label,box);el('strong',value,box,cls(v));el('small',caption,box);
   }
 }
 function rangePanel(groups,choice){
   const bands=groups.filter(([k,x])=>x.bounds?.companies>0);
   if(!bands.length)return;
   const x0=Math.min(0,...bands.map(([,x])=>Math.min(x.bounds.matched,x.bounds.low)));
   const x1=Math.max(0,...bands.map(([,x])=>Math.max(x.bounds.matched,x.bounds.high)));
   if(!(x1>x0))return;
   const pos=v=>100*(v-x0)/(x1-x0);
   const selected=stock.groups[choice].bounds;
   const line=el('div',null,body,'fi-title fi-sensitive');
   el('strong','只看到前十名，会改变增减持的判断吗？',line);
   el('span','期末价折算 · 亿元',line);
   if(selected){
     const verdict=selected.low>0?'下限仍为正，净增持方向较稳。':
       selected.high<0?'上限仍为负，净减持方向较稳。':'区间包含零，不能确认净增减方向。';
     el('p',choice+' · '+selected.companies+' 家满足条件，双期同名可比部分为 '+signed(selected.matched)+
       ' 亿元。计入只出现一期的记录后，范围为 '+signed(selected.low)+' 至 '+signed(selected.high)+' 亿元。'+verdict,
       body,'fi-brief');
   }
   const panel=el('div',null,body,'fi-bands');
   for(const [n,{bounds:b}] of bands){
     const row=el('div',null,panel,'fi-band'+(choice===n?' fi-chosen':''));
     el('span',n,row);const scale=el('span',null,row,'fi-scale');
     const track=el('i',null,scale);
     track.style.left=pos(b.low)+'%';track.style.width=(pos(b.high)-pos(b.low))+'%';
     const zero=el('i',null,scale,'fi-zero');zero.style.left=pos(0)+'%';
     const dot=el('i',null,scale,'fi-dot');dot.style.left=pos(b.matched)+'%';
     const desc=signed(b.low)+' 至 '+signed(b.high);
     el('span',desc,row);
     el('b',signed(b.matched),row,cls(b.matched));
     row.title=n+' · '+b.companies+' 家，配对 '+b.pairs+' 条、新见 '+b.entries+' 条、退出 '+b.away+' 条。';
   }
   note('色带和右侧区间：仅对两期前十名完整、股类及行情可比的子样本，假设未上榜时持股在零与该期末位股数之间。竖线为零，圆点和末列为同一子样本两期均上榜的净变化，可能在区间外。未计两期都未上榜者；不是全市场上下界，也不是置信区间。');
 }
 if(stock&&ctx.asOf&&ctx.asOf<stock.timing?.availableFrom){
   heading('01','流通股东中的机构持仓','回看基准 '+ctx.asOf);
   note('这批数据在 '+stock.timing.availableFrom+' 才完成核验，不能提前放进 '+ctx.asOf+' 的回看。');
   if(ctx.latest)el('button','查看已核验的最新结果',body,'fi-latest').onclick=ctx.latest;
 }else if(stock){
   const names=['合计','公募基金','保险','银行理财',...Object.keys(stock.slices||{})],groups=stock.groups;
   const choice=select('holderGroup','机构类别',names,'合计'),g=groups[choice],net=g.netStock;
   const timing=stock.timing,display=names.map(n=>[n,groups[n]]);
   heading('01','流通股东中的机构持仓',stock.start+' 至 '+stock.end+' · 估值截至 '+stock.through);
   const line=el('div',null,body,'fi-brief');
   const dir=v=>v>0?'净增持':v<0?'净减持':'净变化';
   el('b',choice+' · '+(Number.isFinite(g.net)?dir(g.net)+' '+f(Math.abs(g.net))+' 亿元':'仅观察可见持仓'),line);
   const offset=g.inc-net.inc;
   el('span',g.used?'把同一只股票的增减股数相抵，'+(net.counts['增持']||0)+' 家净增持、'+(net.counts['减持']||0)+
      ' 家净减持。相抵后增持 '+f(net.inc)+' 亿、减持 '+f(net.dec)+' 亿，比逐条统计各少 '+f(offset)+' 亿元。':
      '无可比记录，未把新上榜当成买入，也不把消失当作清仓。',line);
   if(choice==='银行理财')el('span',' 样本过少，不代表理财行业。',line);
   const priced=a=>a.pricePath.at(-1)?.[1];
   const explanation=a=>a.priceCoverage.length?'存续成本覆盖 '+f(a.priceCoverage.at(-1)[2])+'%':'可估样本不足';
   metrics(body,[
     ['可见持仓（亿元）',f(g.visible),g.count+' 家 · '+g.seats+' 条具名记录'],
     ['可比市值占比',Number.isFinite(g.coverage.valuePct)?f(g.coverage.valuePct)+'%':'—',g.used+' / '+g.seats+' 条可比'],
     ['净增持成本偏离',signed(priced(net),'%'),net.model+' 家 · '+explanation(net),priced(net)],
     ['净增持股季末以来',signed(priced(net.quarterEnd),'%'),'季末收盘为基准 · '+net.quarterEnd.model+' 家',priced(net.quarterEnd)]
   ]);
   note('按季末价折算变动，不是净流入。所选样本 '+stock.pairSize+' 家两期可核；'+timing.notice+
       ' 公告调样，'+(timing.effective||'未确认')+' 生效，'+timing.verifiedOn+' 本机核验。整段为事后回看，不是当时可交易的信号。');
   const dates=net.pricePath.map(r=>r[0]);
   if(dates.length){
     const groupCurves=[['同股净增持',net],['持有人毛增持',g],['净增持 · 从季末算',net.quarterEnd]];
     const lines=groupCurves.flatMap(([n,x],i)=>x.pricePath.length===dates.length?
       [[n,x.pricePath.map(r=>r[1]),'line',0,{color:palette[i],lineStyle:{width:i?1.7:2.7,type:i===2?'dashed':'solid'}}]]:[]);
     chart(choice+' · 两种增持口径的估算偏离',dates,lines,['%']);
     note('同股净增持只纳入合并股数增加的股票；毛增持保留每条增持记录。两者假设按当季成交量加权均价买入，核实的纯派息调整除息前价格；虚线只看季末之后。按当日可估样本重算分子和分母，不能当成真实持仓收益。');
   }
   const grouped=display.map(([n,x])=>[stock.slices?.[n]?'其中 · '+n:n,String(x.count),x.visible,
       f(x.coverage.valuePct),String(x.used),x.netStock.used?x.netStock.inc:null,x.netStock.used?-x.netStock.dec:null,
       signed(x.net),signed(priced(x.netStock),'%'),signed(priced(x),'%'),String(x.entries),String(x.away)]);
   table('机构对照 · 同股相抵后',
     ['机构','公司','可见市值（亿）','可比市值占比（%）','可比记录','增持（亿）','减持（亿）','净变化（亿）','净增持偏离','毛增持偏离','新见','不再出现'], grouped);
   note('“其中”不能加回合计。各类分别在同一股票内相抵，增减两列不能跨组相加，净额可对账。指数标识来自名称，其他公募不等于主动型；险资区分具名产品、自有资金和其他名义。新见和不再出现只说明前十名单变化。');
   rangePanel(display,choice);
   const sorts={'同股净增持':[6,1],'同股净减持':[6,-1],'可见市值':[4,1],'持有人毛增持':[9,1],'持有人毛减持':[10,-1],'持有人数':[3,1]};
   const rankable=Object.keys(sorts).filter(title=>{
     const [c,s]=sorts[title];return g.rows.some(r=>Number.isFinite(r[c])&&r[c]*s>0);
   });
   if(rankable.length){
     const sort=select('holderSort','公司排序',rankable,rankable[0]);
     const [col,s]=sorts[sort];
     let rows=g.rows.filter(r=>Number.isFinite(r[col])&&r[col]*s>0);
     rows.sort((a,b)=>s*(b[col]-a[col])||a[0].localeCompare(b[0]));
     if(!privateView)rows=rows.slice(0,10);
     const fields=['代码','股票','指数样本','净变化（亿）','可见持仓（亿）','可见 / 可比','毛增持（亿）','毛减持（亿）','均价假设（元）','估算偏离'];
     const title=choice+' · '+sort+(privateView?'排名':'前列');
     const details=rows.map(([k,n,b,count,v,a,d,p,r,up,down])=>[k,n,b,signed(d),v,count+' / '+a,signed(up),signed(down),f(p),signed(r,'%')]);
     (privateView?securities:table)(title,fields,details);
   }else note(privateView?'该口径没有可列示的持股公司。':'该分类无满足公开汇总门槛的单家公司。');
   const src=stock.sources[stock.end];
   note('沪深300、中证500、中证1000 · '+stock.end+' 核验 '+stock.size+' / 1,800 家：同花顺 '+
     (src['同花顺']||0)+' 家，公开披露补充 '+(src['补充']||0)+' 家，排除 '+(src['排除']||0)+' 家。两期同名、同股且股数可比才用于增减测算，保留并列。'+
     '有增持记录才估算该股的买入均价与偏离，含净减持中的毛增持。'+
     (privateView?'':'公开版按合格样本排序，各项只列至少 3 条记录的公司汇总，对小样本及可反推的子组同时隐藏，横线不代表零。'));
 }else if('flowInvestors' in data)note('尚无两期可核对的机构流通持仓。');

 window.flowHolder(ctx);
};
})();

;
'use strict';

window.flowHolder = function(ctx) {
  const {data, body, el, select, table, format, charts, lib} = ctx;
  let book = data.flowInstitutions;
  const historical = ctx.asOf && ctx.asOf < book?.asof;
  if (historical) {
    const periods=book.periods.filter(d=>book.cutoffs[d]<ctx.asOf);
    const timeline=book.timeline.filter(d=>d<=periods.at(-1));
    const assets={};
    for (const [key,source] of Object.entries(book.assets)) {
      const path=source.chart.filter(r=>r[0]<=ctx.asOf);
      const report=source.rows[periods.at(-1)], point=path.at(-1);
      let current=null;
      if (point && report?.costStart && point[0]>=report.knownFrom && point[1]>0 && point[2]>0)
        current={day:point[0],start:report.costStart,deviation:100*(point[1]/point[2]-1)};
      assets[key]={...source,current,chart:path,starts:[]};
    }
    book={...book,periods,timeline,assets,asof:ctx.asOf};
  }
  const root = el('div', null, body, 'fh');
  const note = (text, host = root) => el('p', text, host, 'fh-note');
  const subtitle = (text, host = root) => el('h4', text, host);
  const ok = Number.isFinite;
  const value = (n, unit = '', sign = false) => !ok(n) ? '未披露' :
    (sign && n >= .005 ? '+' : '') + format(Math.abs(n) < .005 ? 0 : n) + unit;
  const signed = n => value(n, '', true);
  const percent = n => value(n, '%', true);
  const count = n => ok(n) ? String(n) : '—';
  const tone = n => !ok(n) || Math.abs(n) < .005 ? '' : n > 0 ? 'fh-up' : 'fh-down';
  const active = '主动权益', passive = '被动权益', debt = '二级债基', total = '三类合计';
  const groups = [active, passive, debt], all = [...groups, total];
  const blue = '#285abe', orange = '#be672d', teal = '#187b73', red = '#be4956';
  const colors = [blue,orange,teal];
  const head = el('div', null, root, 'fh-head');
  el('b', '02', head);
  el('h3', '机构持有基金 · 半年报与年报', head);
  if (!book?.periods?.length || (data.asof && book.asof > data.asof)) {
    note('当前日期尚无可用的持有人报告，不沿用较晚快照。');
    return;
  }
  if (!book.asof || !book.passiveStart || !all.every(name=>book.assets?.[name]?.rows)) {
    note('该快照缺少分段核验信息，不展示旧口径的成本参照。');
    return;
  }
  const {assets,periods,cutoffs,passiveStart} = book;
  if (historical) note('按披露截止和交易日回看，估值曲线截至 '+ctx.asOf+'，使用现已核验的历史数据复算。');
  const days = book.timeline || periods, end = periods.at(-1);
  const row = (name, d = end) => assets[name].rows[d];
  const focus = select('fundOwner','基金口径',all,total);
  el('span', periods[0] + ' 至 ' + end + ' · ' + periods.length + ' 期披露 · 截至 ' + book.asof, head);
  const latest = row(total);
  const driver = groups.filter(k => ok(row(k).net)).sort((a,b) => Math.abs(row(b).net) - Math.abs(row(a).net))[0];
  const brief = el('div', null, root, 'fh-brief');
  el('strong', end + '　机构可见持仓 ' + value(latest.visible,' 亿元'), brief);
  el('span', ok(latest.net) && driver ?
    '同码份额变化折算 ' + signed(latest.net) + ' 亿元，' + driver + '变动最大（' + signed(row(driver).net) + ' 亿元）。' :
    '三类尚无完整相邻可比期，合计只列已披露的持有结构。', brief);
  const strip = el('dl', null, root, 'fh-strip');
  for (const name of all) {
    const r = row(name), cell = el('div', null, strip, name === focus ? 'fh-focus' : '');
    el('dt',name + '（亿元）',cell);
    el('dd',value(r.visible),cell);
    el('small',ok(r.net) ? '可比变化 ' + signed(r.net) : r.status,cell,tone(r.net));
  }
  note('事后回看：本期最早按 ' + latest.knownFrom + ' 纳入。按折算比例调整同一码上期份额，差额乘本期末单位净值。仅计相邻两期可比代码，不是实际申赎金额。');
  if (book.gaps?.length) note('报告断档：' + book.gaps.join('、') + '。不跨期计增减；恢复后重设成本起点。');

  function panel(parent, title) {
    const block = el('section', null, parent, 'fh-panel');
    subtitle(title,block);
    return block;
  }
  function chart(host, title, xs, series, unit = '', compact = false) {
    if (!lib || !xs.length) return;
    const node = el('div', null, host, 'fh-chart');
    node.setAttribute('role','img');
    node.setAttribute('aria-label',title);
    const c = lib.init(node);
    charts.push(c);
    c.setOption({
      animation:false, color:colors, textStyle:{fontFamily:'"Microsoft YaHei",sans-serif',fontSize:11},
      legend:{type:'scroll',top:3,left:0,right:0,itemWidth:14,itemHeight:8,textStyle:{fontSize:11,color:'#415877'}},
      grid:{left:4,right:10,top:42,bottom:6,containLabel:true},
      tooltip:{trigger:'axis',renderMode:'richText',confine:true,valueFormatter:x=>value(x,unit)},
      xAxis:{type:'category',data:xs,boundaryGap:!compact,axisTick:{show:false},
        axisLine:{onZero:false,lineStyle:{color:'#c4d0de'}},
        axisLabel:{hideOverlap:true,fontSize:10,formatter:d=>compact?d.slice(2,7):d.slice(2,4)+(d.endsWith('06-30')?'中':'末')}},
      yAxis:{type:'value',scale:compact,splitNumber:4,axisLabel:{fontSize:10,hideOverlap:true,formatter:n=>value(n)},
        splitLine:{lineStyle:{color:'#e4ebf2'}}},
      series:series.map(s=>({showSymbol:false,connectNulls:false,barMaxWidth:40,...s}))
    });
  }
  const overview = el('div',null,root,'fh-pair');
  const size = panel(overview,'机构持有市值构成（亿元）');
  chart(size,'三类机构持有市值',days,groups.map((name,i)=>({
    name,type:'bar',stack:'holdings',itemStyle:{color:colors[i]},data:days.map(d=>row(name,d)?.visible??null)
  })),' 亿元');
  const flows = panel(overview,focus + ' · 可比变化折算（亿元）');
  const selected = days.map(d=>row(focus,d));
  if (selected.some(r=>ok(r?.net))) {
    chart(flows,focus + '机构份额增减',days,[
      {name:'增持',type:'bar',stack:'delta',itemStyle:{color:red},data:selected.map(r=>r?.added??null)},
      {name:'减持',type:'bar',stack:'delta',itemStyle:{color:teal},data:selected.map(r=>ok(r?.reduced)?-r.reduced:null)},
      {name:'净变化',type:'line',showSymbol:true,symbol:'circle',symbolSize:6,itemStyle:{color:blue},
        data:selected.map(r=>r?.net??null)}
    ],' 亿元');
  } else note('没有相邻且通过核验的样本，不补零。',flows);
  table('最新持有结构 · ' + end,
    ['类别','有效代码','持有市值（亿元）','双边披露代码','机构占比','可比代码','增持折算（亿元）','减持折算（亿元）','净变化（亿元）'],
    all.map(name=>{
      const r=row(name);
      return [name,count(r.count),r.visible,count(r.comparable),value(r.share,'%'),count(r.pairs),
        r.added,ok(r.reduced)?-r.reduced:null,signed(r.net)];
    }),root);
  note('机构占比只在机构和个人份额均有披露的代码中，按持有市值计算。主动权益含普通股票型与偏股混合型；被动权益为固定宽基 ETF；二级债基不代表所有固收＋。');

  function matrix(host, caption, headers) {
    const box = el('div',null,host,'fh-scroll');
    const grid = el('table',null,box);
    grid.setAttribute('aria-label',caption);
    const head = el('tr',null,el('thead',null,grid));
    for (const h of headers) el('th',h,head).scope = 'col';
    const body = el('tbody',null,grid);
    return (cells, highlight) => {
      const tr = el('tr',null,body,highlight?'fh-current':'');
      cells.forEach((cell,j)=>{
        const [v,cls] = Array.isArray(cell) ? cell : [cell,''];
        const td = el(j?'td':'th',v,tr,cls);
        if (!j) td.scope = 'row';
      });
    };
  }
  const audit = el('div',null,root,'fh-pair');
  const tests = panel(audit,'主动权益 · 净值异常复核');
  const a = row(active);
  if (ok(a.flagged)) {
    el('p','触发 ' + a.flagged + ' 个，复核通过 ' + a.verified + ' 个，待核 ' + a.unresolved + ' 个。',tests,'fh-caption');
    const cases = [['原阈值',a.strictNet],['复核后',a.net],['全部同码',a.allNet]];
    const low = Math.min(0,...cases.map(([,n])=>n??0));
    const span = Math.max(.01,Math.max(0,...cases.map(([,n])=>n??0))-low);
    for (const [label,n] of cases) {
      const line = el('div',null,tests,'fh-scenario');
      el('span',label,line);
      const track = el('div',null,line,'fh-meter');
      if (ok(n)) {
        const bar = el('i',null,track,n<0?'fh-left':'');
        bar.style.marginLeft = (100 * (Math.min(0,n)-low) / span) + '%';
        bar.style.width = (100 * Math.abs(n) / span) + '%';
      }
      el('b',signed(n),line,tone(n));
    }
    note('单位：亿元。折算后单位净值倍数超出 0.50 至 2.00 时，合并同合同全部份额类别，机构与个人合计市值在两期都与报告净资产相差不超过 0.10% 才恢复。全部同码含待核项，仅作敏感性对照。',tests);
    if (a.unresolved) note('待核代码本期机构持有 ' + value(a.omittedVisible,' 亿元') + '，不计当期增减，不继承上期成本。',tests);
  } else note('尚无相邻两期可复核的主动权益样本。',tests);
  const check = panel(audit,'宽基 ETF · 份额对账');
  const addCheck = matrix(check,'ETF 份额对账',['报告期','已对照','份额冲突','净值冲突','缺对照','折算冲突']);
  for (const d of periods) {
    const {check:r,splitConflicts} = row(passive,d);
    if (r) addCheck([d,count(r.tested),[r.tested?count(r.conflicts):'—',r.conflicts?'fh-warn':''],
      r.tested?count(r.navMismatch):'—',count(r.missing),count(splitConflicts)],d===passiveStart);
  }
  note('机构与个人份额之和对照期末总份额，容差 1.00%。单位净值按四位小数核对，容许半个末位的舍入差。折算比例与日库冲突时不续算。',check);
  note(end<passiveStart?'早期份额尚未核齐，只看披露结构。':
    '早期只看披露结构。以 ' + passiveStart + ' 为核对起点，不跨分段计算被动及三类合计的增减。',check);

  // Floating bars start at the previous subtotal on the right, at zero on the left.
  function bridgeBars(host, title, steps) {
    const block = el('div',null,host,'fh-breakdown');
    el('b',title,block);
    const edges = steps.flatMap(([,n,start=0])=>[start,start+n]);
    const lo = Math.min(0,...edges), span = Math.max(0,...edges)-lo || 1;
    for (const [label,n,start=0,level=false] of steps) {
      const line = el('div',null,block,'fh-step');
      el('span',label,line);
      const track = el('div',null,line,'fh-axis');
      track.setAttribute('aria-hidden','true');
      const zero = el('i',null,track,'fh-zero');
      zero.style.left = (-100*lo/span) + '%';
      if (Math.abs(n)>=.005) {
        const bar = el('i',null,track,level?'fh-level':n>0?'fh-positive':'fh-negative');
        bar.style.left = (100*(Math.min(start,start+n)-lo)/span) + '%';
        bar.style.width = (100*Math.abs(n)/span) + '%';
      }
      el('b',level?value(n):signed(n),line,level?'':tone(n));
    }
    return block;
  }

  function breakdown(host, d) {
    const r = row(passive,d), a = r.attribution, prev = row(passive,a.previous);
    const detail = el('details',null,host,'fh-attribution');
    detail.open = d===days.at(-1);
    const summary = el('summary',null,detail);
    el('strong',a.previous + ' 至 ' + d,summary);
    el('span',count(a.checked) + ' / ' + count(a.common) + ' 只同码 · ' +
      count(a.sessions) + ' 个交易日 · ' + a.knownFrom + ' 起纳入',summary);
    const b = a.bridge;
    if (!b || !['matched','mismatch'].includes(a.status) || !a.common ||
        !a.sessions || a.common!==a.checked || a.common!==r.pairs ||
        ![a.institution,a.retail,a.combined,a.daily,a.gap,a.grossGap,b.opening,b.holdings,
          b.navEffect,b.scope,b.closing,b.residual].every(ok)) {
      el('b','核验不全',summary,'fh-issue');
      note('两端披露、日库份额链或折算核验未覆盖全部同码样本，不以部分样本对账。',detail);
      return;
    }
    const matched = a.status==='matched' && a.mismatches===0 && !a.grossGap && !b.residual;
    el('b',matched?'逐只相符':'存在差异',summary,matched?'fh-ok':'fh-issue');
    const columns = el('div',null,detail,'fh-pair');
    const left = bridgeBars(columns,'可比份额变化 × 期末单位净值',[
      ['机构',a.institution],['个人',a.retail],['两者合计',a.combined],
      ['日库总份额',a.daily],['合计减日库',a.gap]
    ]);
    const difference = x => x && Math.abs(x)<.005 ? value(x*1e8,' 元') : value(x,' 亿元');
    note('日库两端共有 ' + count(a.dailyCommon) + ' 只，仅核对同一组 ' + a.checked +
      ' 只。逐只绝对差合计 ' + difference(a.grossGap) + '，份额或净值有差 ' +
      count(a.mismatches) + ' 只。',left);
    const held = b.opening+b.holdings;
    const right = bridgeBars(columns,'机构持有市值 · 全部可见样本',[
      ['期初市值',b.opening,0,true],['持仓折算',b.holdings,b.opening],
      ['净值因素',b.navEffect,held],['进出范围差',b.scope,held+b.navEffect],
      ['期末市值',b.closing,0,true]
    ]);
    note('持有人报告 ' + count(prev.count) + ' → ' + count(r.count) + ' 只，日库 ' +
      count(a.openDaily) + ' → ' + count(a.closeDaily) + ' 只。净值因素按期初份额重估；' +
      '本期独有 ' + count(r.unpaired) + ' 只、上期独有 ' + count(r.gone) + ' 只，仅计范围差。' +
      (b.residual?'未解释差额 ' + difference(b.residual) + '。':''),right);
    if (a.concentration?.length) {
      const band = el('div',null,detail,'fh-concentration');
      const base = el('div',null,band);
      el('b','机构减持集中度',base);
      el('span',count(r.decreases) + ' 只减持共 ' + value(r.reduced,' 亿元'),base);
      for (const h of a.concentration) {
        const part = el('div',null,band);
        el('b','前 ' + h.count + ' 只占 ' + value(h.pct,'%'),part);
        el('span',value(h.reduced,' 亿元'),part);
        const track = el('div',null,part,'fh-meter');
        el('i',null,track).style.width = h.pct + '%';
      }
      const head = a.concentration.at(-1), rest = el('div',null,band);
      el('b','剔除减持前 ' + head.count + ' 只',rest);
      el('span','其余 ' + (a.common-head.count) + ' 只净变化 ' + signed(head.restNet) + ' 亿元',rest,tone(head.restNet));
    }
  }

  const reconciled = periods.filter(d=>{
    const r = row(passive,d), a = r?.attribution;
    return a && a.previous>=passiveStart && a.previous<d && row(passive,a.previous) &&
      days[days.indexOf(d)-1]===a.previous && a.knownFrom<=book.asof && r.knownFrom<=book.asof;
  });
  if (reconciled.length) {
    const section = panel(root,'宽基 ETF · 份额与机构市值归因（亿元）');
    note('日库逐日核对总份额变动，统一折算到期末份额单位，再按期末净值计价。机构份额也会因场内转手而变化，折算减持不是实际现金净赎回。',section);
    for (const d of reconciled.reverse()) breakdown(section,d);
  }

  subtitle('持有成本参照 · 分资产观察');
  note('首期、首次可见和断档重现的份额按期末值计入；增加按本期末值计，减少只扣数量。披露截止后才切换持仓。估算偏离＝（估值÷成本－1）×100%，不是实际盈亏。分位为同类、同起点的历史偏离不高于当前值的天数占比。');
  const costs = el('div',null,root,'fh-pair');
  for (const name of groups) {
    const {bm,current,chart:path} = assets[name], etf = name === passive;
    const block = panel(costs,name + ' · ' + bm);
    if (current) {
      const since = el('div',null,block,'fh-quote');
      el('strong',percent(current.deviation),since,tone(current.deviation));
      el('span',current.start + ' 起算，估值至 ' + current.day,since);
      const h = current.history;
      if (h) {
        const line = el('div',null,block,'fh-rank');
        el('b','同类分位 ' + value(h.percentile,'%'),line);
        const track = el('div',null,line,'fh-meter');
        el('i',null,track).style.width = h.percentile + '%';
        el('span',h.first + ' 至 ' + h.last + '，' + h.days + ' 日',line);
      }
      if (current.day < book.asof) note('估值滞后：其后无完整确认数据，不补前值。',block);
    } else note('当前报告未取得完整可比估值，不沿用前期偏离。',block);
    if (path?.length) {
      chart(block,name + '估值与成本',path.map(r=>r[0]),[
        {name:etf?'相对估值':'同类基准',type:'line',data:path.map(r=>r[1]),itemStyle:{color:blue},lineStyle:{width:1.7}},
        {name:etf?'留存成本＝100':'成本参照',type:'line',step:'end',data:path.map(r=>r[2]),
          itemStyle:{color:orange},lineStyle:{width:1.8}}
      ],'',true);
    }
    if (etf && current && !historical) {
      note(current.count + ' 只 ETF，留存成本 ' + value(current.funded,' 亿元') +
        '，按逐只单位净值估值 ' + value(current.marked,' 亿元') + '。已调份额折算，未计现金分红。',block);
    } else if (!etf) note('基准首期＝100，按各期机构持有市值加权合成成本参照。不是逐基金买入价。',block);
  }
  if (!historical) {
  const alt = panel(costs,'起点敏感性 · 估算偏离');
  const alternatives = groups.map(name=>new Map(assets[name].starts || []));
  const base = assets[passive].current;
  const reversal = base && assets[passive].starts?.find(([,n])=>n*base.deviation<0);
  if (reversal) el('p','同估至 ' + base.day + '，宽基 ETF 从 ' + base.start + ' 起算偏离 ' +
    percent(base.deviation) + '，改从 ' + reversal[0] + ' 起算则为 ' + percent(reversal[1]) + '。',alt,'fh-brief');
  const addStart = matrix(alt,'同类资产不同起点',['起算报告期',...groups]);
  for (const d of periods) {
    if (alternatives.some(m=>m.has(d))) addStart([d,...alternatives.map(m=>m.has(d)?[percent(m.get(d)),tone(m.get(d))]:'—')],d===passiveStart);
  }
  note('逐列比较：同一资产固定估值日，仅改变首期。各类估值日可能不同，留空表示早期未核齐或报告中断。三类基准不同，不合成总成本。',alt);
  }

  const headers = ['报告期','持有（亿元）','净变化（亿元）','机构占比','可比','首次可见','断档重现',
    '上期独有','折算','异常通过','剔除','取价日','披露截止','最早纳入','状态'];
  const history = [...days].reverse().map(d=>{
    const r = row(focus,d);
    return r ? [d,r.visible,ok(r.net)?signed(r.net):'—',value(r.share,'%'),count(r.pairs),count(r.firstSeen),
      count(r.returned),count(r.gone),count(r.adjusted),count(r.verified),count(r.omitted),
      r.tradeDay,cutoffs[d],r.knownFrom,r.status] : [d,...Array(headers.length-2).fill(null),'报告断档'];
  });
  table(focus + ' · 半年度核对',headers,history,root);
  const last = row(focus);
  if (ok(last.unpaired)) note(focus + '本期未配对 ' + last.unpaired + ' 个代码，其中样本内首次可见 ' +
    last.firstSeen + ' 个，断档重现 ' + last.returned + ' 个。不据此认定买入，也不把上期独有当作卖出。');
  note('最早纳入为集中披露截止日次日，曲线在截止后首个可估值交易日更新。并非逐份公告日或本机首次取得日。按当前分类事后回看，可能有存续偏差。');
  note('基金持有人为所有机构合计，不能拆成保险或银行理财的申购额。与前文具名股票持仓可能重叠，不相加。');
};
