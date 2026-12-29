/* Standalone adapter. The host owns navigation; only the opt-in minute surfaces read public tapes. */
(() => {
  'use strict';
  const sections = [
    ['daily','日度资金全景','ETF 综合看板'],['signals','大额申赎与放量','ETF 综合看板'],['minute','历史分时对照','ETF 综合看板'],
    ['theme','主题 ETF 分时','ETF 综合看板'],['fundMargin','ETF 融资','ETF 综合看板'],['margin','两融看板 · 总量与结构','两融与利率'],
    ['pledge','股权质押 · 登记与风险','股东与供给'],['private','私募基金 · 证券私募市场与业绩','机构与基金'],['cost','宽基成本','ETF 资金'],['rescue','救市复盘','市场复盘'],
    ['marketReview','行情复盘','市场复盘'],['costReplay','宽基成本','ETF 资金'],['institutionCost','机构成本','机构与基金']
  ];
  const format=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}):'未披露';
  const prefix=a=>{let t=0;return a.map(v=>Number.isFinite(v)&&t!==null?(t+=v):(t=null));};
  const dateKey=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
  function minuteReceipt(data,d){
    const t=data?.eventTiming?.[d];
    return dateKey(d)&&dateKey(t?.minute)&&[t.turn,t.index].every(v=>dateKey(v)&&d<=v&&v<=t.minute)?t.minute:null;
  }
  // Each close owns its baseline. A later roster, even a complete one, is not a substitute.
  function fixedMinutes(data,flow,d,cut){
    const m=flow?.intraday?.[d],b=m?.baseline20,parts=m?.fixedSlices?.all;
    const h=data.turnoverHistory,entry=h?.days?.[d],days=flow?.etfHistory?.calendar;
    const tape=data.minutes?.find(v=>v.day===d),receipt=minuteReceipt(data,d);
    if(!receipt||(cut&&receipt>cut)||flow?.asof!==data.asof||h?.asof!==data.asof||!Array.isArray(entry)||
       !Array.isArray(days)||m?.n!==20||tape?.n!==20||parts?.n!==20||parts.days!==20||b?.days!==20)return;
    const at=days.indexOf(d),prior=days.slice(Math.max(0,at-20),at),[start,second,prev,rows]=entry;
    if(at<20||prior.some((v,i)=>!dateKey(v)||v>=d||(i&&v<=prior[i-1]))||start!==prior[0]||
       start!==b.start||prev!==b.end||prev!==prior[19]||second!==prior[18])return;
    const vector=a=>Array.isArray(a)&&a.length===241&&a.every(v=>Number.isFinite(v)&&v>=0);
    if(!vector(m.amount)||!vector(tape.amount)||m.times?.length!==241||data.clock?.length!==241||
       tradingMinutes.some((t,i)=>t!==m.times[i]||t!==data.clock[i]||Math.abs(m.amount[i]-tape.amount[i])>.000006))return;
    const ids=rs=>Array.isArray(rs)&&rs.length===20&&rs.every(r=>Number.isInteger(r?.[0])&&h.funds?.[r[0]])?
      new Set(rs.map(r=>h.funds[r[0]][0])):null;
    const own=ids(rows);
    if(own?.size!==20)return;
    // Cumulative lines and six independently rounded period totals are in 100m yuan.
    const matches=(line,slices)=>vector(line)&&line.every((v,i)=>!i||v>=line[i-1])&&
      Array.isArray(slices)&&slices.length===6&&slices.every(v=>Number.isFinite(v)&&v>=0)&&
      [29,89,120,179,209,240].every((i,j)=>Math.abs(line[i]-slices.slice(0,j+1).reduce((a,v)=>a+v,0))<.00004);
    if(!matches(b.mean,parts.mean))return;
    const previous={},changes={};
    for(const p of [prev,second]){
      const curve=b.previous?.[p],seen=minuteReceipt(data,p);
      if(!matches(curve,parts.previous?.[p])||(cut&&(!seen||seen>cut)))continue;
      const old=ids(h.days[p]?.[3]);
      if(old?.size===20)changes[p]=[...own].filter(k=>!old.has(k)).length;
      // Prior-day receipts cover that day's picks only, not the new entrants' historical bars.
      if(cut){
        const original=data.minutes.find(v=>v.day===p);
        if(changes[p]!==0||original?.n!==20||!vector(original.amount)||
           prefix(original.amount).some((v,i)=>Math.abs(v-curve[i])>.00001))continue;
      }
      previous[p]=curve;
    }
    return {start,prev,second,mean:b.mean,previous,changes};
  }
  const ma=(a,n)=>a.map((_,i)=>i+1<n?null:a.slice(i+1-n,i+1).reduce((t,v)=>t+v,0)/n);
  function mount(root,data,opt={}) {
    if(typeof root==='string')root=document.querySelector(root);
    if(!root||data?.schema!=='etf-boards/1')throw Error('ETFBoards: 容器或数据版本错误');
    if(root.__boards)root.__boards.destroy();
    const lib=opt.echarts||window.echarts;
    let tab=opt.view||'daily', alive=true, charts=[], opts={}, obs, cleanup=null;
    if(opt.costPreferences)Object.assign(opts,opt.costPreferences);
    function el(tag,text,parent,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;if(parent)parent.append(e);return e}
    const wrap=el('div',null,root,'etfb');const nav=el('nav',null,wrap);nav.setAttribute('aria-label','资金研究看板');
    const body=el('section',null,wrap);let toolbar;
    const val=(key,values,def)=>values.includes(opts[key])?opts[key]:def;
    function select(key,label,values,def=values.at(-1),host=toolbar){
      const active=val(key,values,def),l=el('label',label,host);const s=el('select',null,l);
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
    const visible=d=>!opt.asOf||d<=opt.asOf;
    // Omitted on older hosts: a dated visit must fail closed. Explicit null means revised.
    const supplied=typeof opt.knownBy==='function'?opt.knownBy():opt.knownBy;
    const knownBy=supplied===undefined?opt.asOf||null:supplied;
    const strict=knownBy!==null;
    const isoDay=t=>typeof t==='string'&&/^\d{4}-\d\d-\d\d$/.test(t);
    const inRange=d=>visible(d)&&(!strict||(isoDay(knownBy)&&d<=knownBy));
    const known=(d,t)=>isoDay(t)&&d<=t&&t<=knownBy;
    const edition=(d,versions)=>versions?.findLast(v=>known(d,v[0]));
    const basis=strict?'当时可知 · '+knownBy+' 日终':'事后复算 · 含补录与修订';
    const flow=r=>!Number.isFinite(r[2])?'未披露':r[2]>100?regimes[0]:r[2]<-100?regimes[1]:regimes[2];
    const activity=(data.events||[]).flatMap(row=>{
      const [d,turn,,change]=row;
      if(!inRange(d))return [];
      if(!strict)return [row];
      const t=data.eventTiming?.[d];
      if(!known(d,t?.turn))return [];
      return [[d,turn,edition(d,t.net)?.[1]??null,known(d,t.index)?change:null]];
    });
    const byDay=new Map(activity.map(r=>[r[0],r]));
    const replays=[...(strict?[]:data.caseMinutes||[]),...(data.minutes||[])].flatMap(m=>{
      const row=byDay.get(m.day);
      // A late index close does not make a validated ETF turnover curve unavailable.
      const t=data.eventTiming?.[m.day];
      if(!row||(strict&&(!dateKey(t?.minute)||!known(m.day,t.minute)||t.turn>t.minute)))return [];
      const indexReturn=!strict||dateKey(t?.index)&&known(m.day,t.index)?m.indexReturn:null;
      return [{...m,indexReturn,regime:flow(row)}];
    }).sort((a,b)=>a.day.localeCompare(b.day));
    function observedOverlay(group,days,allowed){
      const dated=days.filter(d=>allowed(d)&&Number.isFinite(data.overlay?.[group]?.[d]));
      const xs=overlay(group,dated),values=new Map(dated.map((d,i)=>[d,xs[i]]));
      return days.map(d=>values.get(d)??null);
    }
    function rollingNote(){
      note(basis+'。'+(strict?'成交、申赎分别按回执核验；未披露不参与申赎分组。无可靠时点的早期样本仅用于事后复算。':'按现有回执还原历史，不代表当日已知。'));
    }
    function intraday(){
      rollingNote();
      const request=opts.d===opt.replayDay&&isoDay(opts.d)?opts.d:null;
      if(request&&!replays.some(r=>r.day===request)){
        note(request+' 在当前口径下没有已核分时，不以其他交易日代替。');
        if(typeof location!=='undefined'&&strict&&visible(request)&&[...data.caseMinutes||[],...data.minutes||[]].some(r=>r.day===request)){
          const u=new URL(location.href);
          u.searchParams.set('basis','revised');
          el('a','按 '+request+' 事后复算',toolbar).href=u.href;
        }
        if(replays.length){
          const dates=[request,...replays.map(r=>r.day)];
          select('d','改看交易日',dates,request);
        }
        return;
      }
      if(!replays.length){note('没有可用且通过日成交核对的分钟数据。');return}
      const kind=select('regime','样本类型',['全部',...regimes],'全部');
      const ds=replays.filter(r=>kind==='全部'||r.regime===kind).map(r=>r.day);
      if(!ds.length){note('这类样本暂时没有可核验的分时。');return}
      if(opts.d===opt.replayDay&&opts.d&&!ds.includes(opts.d))note('指定交易日无可用分时，当前显示 '+ds.at(-1)+'。');
      const d=select('d','回看日',ds),m=replays.find(r=>r.day===d),prior=replays.filter(r=>r.day<d);
      const baseline=fixedMinutes(data,window.FLOW,d,knownBy);
      const hasMean=!strict&&!!baseline;
      const fixed=new Map(Object.keys(baseline?.previous||{}).map(p=>[
        (p===baseline.prev?'同名单前日':'同名单前二日')+' · '+p,p]));
      const means=regimes.map(g=>[g,prior.filter(r=>r.regime===g)]).filter(([,group])=>group.length);
      const choices=[...(hasMean?['近20日同刻均值']:[]),...means.map(([g])=>g+'日均值'),...prior.map(r=>r.day).reverse()];
      choices.splice(1,0,...fixed.keys());
      const comp=choices.length?select('base','对照基准',choices,choices[0]):null;
      if(!strict){
        const link=el('a','ETF盘中分时 →',toolbar);
        link.href=privateView?'../盘中试用/ETF成交分时.html':'index.html#minute';
        opt.minuteRefresh?.(body,replays.at(-1).day+' '+data.clock.at(-1));
      }
      const avg=new Map(means.map(([g,group])=>[g,meanMinutes(group)]));
      const same=comp==='近20日同刻均值',paired=fixed.get(comp);
      const curve=same?baseline.mean:paired?baseline.previous[paired]:null;
      const ref=curve?curve.map((v,i)=>v-(curve[i-1]??0)):prior.find(r=>r.day===comp)?.amount??avg.get(comp?.replace(/日均值$/,''));
      const running=prefix(m.amount),last=running.at(-1),base=ref&&prefix(ref).at(-1);
      const event=byDay.get(d);
      note(d+' · '+(Number.isFinite(event[2])?m.regime:'申赎未披露')+'。当日成交 '+format(last)+' 亿元'+(Number.isFinite(base)?'，较'+comp+(last>=base?'多':'少')+' '+format(Math.abs(last-base))+' 亿元':'')+'。'+(Number.isFinite(event[2])?'当日净申赎 '+format(event[2])+' 亿元。':''));
      const spec=ref?[['高于 / 低于基准',m.amount.map((v,i)=>Number.isFinite(v)&&Number.isFinite(ref[i])?{value:v-ref[i],itemStyle:{color:v>=ref[i]?'#3e66ad':'#d78241'}}:null),'bar']]:[['所选日成交',m.amount,'bar']];
      if(m.indexReturn)spec.push(['上证综指较昨收',m.indexReturn,'line',1]);
      chart(ref?'每分钟成交额与基准的差额':'所选日 · 每分钟成交额',data.clock,spec,m.indexReturn?['亿元','%']:['亿元']);
      const compare=paired||comp,changed=baseline?.changes[compare];
      note(same?'基准为同一篮子此前20个交易日的同一分钟成交均值，'+baseline.start+' 至 '+baseline.prev+'。':
        (paired?'按 '+d+' 的 20 只回算 '+paired+' 同刻成交。':ref?'历史对照按各交易日当时入选的20只 ETF，成分可能不同。':'此前没有可比交易日，不计算差额。')+
        (Number.isInteger(changed)?'两日换样 '+changed+' 只。':''));
      if(baseline&&fixed.size<2)note('同名单对照仅列可核日期。'+(strict?'换样或缺少当时回执时，须另看事后复算。':'缺少完整同版基准时留空。'));
      const cumulative=[['所选日累计',running]];
      if(curve)cumulative.push([comp,curve]);
      else if(prior.some(r=>r.day===comp))cumulative.push([comp,prefix(ref)]);
      if(!paired&&baseline?.changes[comp]&&baseline.previous[comp])cumulative.push(['同名单 · '+comp,baseline.previous[comp]]);
      if(paired&&changed&&prior.some(r=>r.day===paired))cumulative.push(['滚动名单 · '+paired,prefix(prior.find(r=>r.day===paired).amount)]);
      for(const [g,group] of means)cumulative.push([g+'均值（此前'+group.length+'日）',prefix(avg.get(g))]);
      if(cumulative.length>1)chart('累计成交与不同申赎状态的历史均值',data.clock,cumulative,['亿元']);
      if(m.ranking){
        const traces=window.FLOW?.traces?.[d],times=window.FLOW?.intraday?.[d]?.times||[];
        const bin=k=>{const v=traces?.[k];if(!v)return null;const a=v.filter((_,i)=>times[i]!=='13:00');return a.length===241&&a.every(Number.isFinite)?Array.from({length:25},(_,i)=>a.slice(i*10,(i+1)*10).reduce((t,x)=>t+x,0)):null};
        const relative=m.ranking.map(r=>[r[0],r[1],r[2],r[8]>0?r[3]/r[8]:null,bin(r[0]),r[3],r[8],r[4],r[5]]).sort((a,b)=>(b[3]??-1)-(a[3]??-1));
        table('单只 ETF · 按成交倍数排序',['代码','名称','分类','较前20日均值(倍)','日内分布','成交额(亿)','前20日均(亿)','涨跌(%)','占比(%)'],relative);
      } else window.flowTurnover?.(context(),m);
    }
    function signals(){
      const mode=select('evt','观测日',['异动与最近三日','大额净申购','大额净赎回','成交放量','全部'],'异动与最近三日');
      rollingNote();
      const volume=r=>data.turnRatios[r[0]]>=1.6;
      const all=activity, rows=all.filter((r,i)=>mode==='全部'||mode===flow(r)||(mode==='成交放量'&&volume(r))||(mode==='异动与最近三日'&&(regimes.slice(0,2).includes(flow(r))||volume(r)||i>=all.length-3)));
      note('滚动 20 只：净申赎超过 +100 或低于 −100 亿元为大额申赎；二级成交额达到同一篮子此前 20 个交易日日均的 1.60 倍为成交放量。两种信号独立，可同时发生。');
      if(!rows.length){note('当前口径暂无符合条件的记录。');return}
      const thresholds=levels=>({markLine:{silent:true,symbol:'none',label:{show:false},lineStyle:{type:'dashed',color:'#a66a2e'},data:levels.map(yAxis=>({yAxis}))}});
      const dates=rows.map(r=>r[0]);
      const ratios=rows.map(r=>Number.isFinite(data.turnRatios[r[0]])?{value:data.turnRatios[r[0]],itemStyle:{color:volume(r)?'#315e99':'#a3b4cb'}}:null);
      if(ratios.some(Boolean))chart('成交倍数 · 放量线 1.60 倍',dates,[['较前20日均值',ratios,'bar',0,thresholds([1.6])]],['倍']);
      const flows=rows.map(r=>Number.isFinite(r[2])?{value:r[2],itemStyle:{color:r[2]<0?'#28866e':'#b44c49'}}:null);
      if(flows.some(Boolean))chart('净申赎 · 大额分界 ±100 亿元',dates,[['日净申赎',flows,'bar',0,thresholds([-100,100])]],['亿元']);
      const events=table('事件核对',['交易日','成交（亿）','净申赎（亿）','上证涨跌（%）','申赎状态','成交倍数','成交状态'],rows.slice().reverse().map(r=>[...r,flow(r),data.turnRatios[r[0]]??null,Number.isFinite(data.turnRatios[r[0]])?(volume(r)?'成交放量':'未放量'):'基准未齐']));
      const available=new Set(replays.map(r=>r.day));
      for(const tr of events.tBodies[0].rows){
        const cell=tr.cells[0],day=cell.textContent;
        if(!available.has(day))continue;
        const link=el('a',day+' · 分时',null);link.href='#boards/minute/'+day;
        cell.replaceChildren(link);
      }
    }
    function broadBreakdown(h,rows,days){
      const groups=h.broadOrder;
      if(!groups?.length||!rows.some(r=>Object.keys(r.broad||{}).length))return;
      const all='全部宽基';
      const head=el('div',null,body,'broad-controls');
      el('h3','宽基累计净申赎',head);
      const controls=el('div',null,head,'etfb-controls');
      const group=select('wideGroup','指数',[all,...groups],all,controls);
      const start=select('wideStart','累计起点',days,days[0],controls);
      const selected=rows.filter(r=>r.day>=start);
      const active=group===all?groups:[group];
      const ds=selected.map(r=>r.day),a=start,b=ds.at(-1);
      if(h.gaps.some(d=>d>=a&&d<=b)){
        note('所选区间存在缺失批次，请从完整交易日起算。');return;
      }
      const colors=['#345abc','#db7040','#248579','#9d528c','#be9034','#627895','#a94b52','#658e42','#3c99bf','#916844','#7870ba','#407050','#a1aab3'];
      const signed=v=>Number.isFinite(v)?(v>0?'+':'')+format(v):'—';
      const roll=active.map(k=>{
        const cash=selected.map(r=>r.broad?.[k]);
        const path=prefix(cash),value=path.at(-1),count=cash.filter(Number.isFinite).length;
        return {k,cash,path,value,count,color:colors[groups.indexOf(k)%colors.length]};
      });
      const complete=roll.every(v=>v.count===ds.length);
      const sums=ds.map((_,i)=>roll.every(v=>Number.isFinite(v.path[i]))?
        roll.reduce((n,v)=>n+v.path[i],0):null);
      const ranked=roll.slice().sort((a,b)=>(b.value??-Infinity)-(a.value??-Infinity));
      const headline=el('div',null,body,'broad-headline');
      const metric=(label,value,detail)=>{
        const node=el('div',null,headline);
        el('span',label,node);
        el('strong',signed(value),node,value>0?'broad-red':value<0?'broad-green':'');
        el('small',detail,node);
      };
      metric(group+' · 累计（亿）',sums.at(-1),ds.length+' 个交易日');
      if(group===all){
        const pos=ranked.find(r=>r.value>0),neg=ranked.findLast(r=>r.value<0);
        metric('净申购最多（亿）',pos?.value,pos?.k||'没有可比正值');
        metric('净赎回最多（亿）',neg?.value,neg?.k||'没有可比负值');
      }else{
        const v=roll[0],count=v.cash.filter(c=>c>0).length;
        metric('末日净额（亿）',v.cash.at(-1),b);
        metric('净申购日占比（%）',v.count?count*100/v.count:null,count+' / '+v.count+' 日');
      }
      if(group===all){
        const spec=roll.filter(r=>r.path.some(Number.isFinite)).map(v=>[v.k,v.path,'bar',0,{stack:'capital',itemStyle:{color:v.color},barMaxWidth:24}]);
        if(complete)spec.push(['累计净额',sums,'line',0,{lineStyle:{width:2.2,color:'#202e43'},itemStyle:{color:'#202e43'}}]);
        if(spec.length)chart('累计分布 · 正负分别堆叠',ds,spec,['亿元']);
      }else{
        chart(group+' · 当日与累计',ds,[
          ['当日净申赎',roll[0].cash.map(v=>Number.isFinite(v)?{value:v,itemStyle:{color:v>0?'#d86557':'#339580'}}:null),'bar'],
          ['累计净额',roll[0].path,'line',1,{lineStyle:{color:'#244f98'},itemStyle:{color:'#244f98'}}]
        ],['当日（亿）','累计（亿）']);
      }
      note(a+' 至 '+b+'，包含起算日。使用与上方分类同一批次的规模指数 ETF，科创创业50 即双创50。'+
        (!complete?'有分组未单列，出现缺口后该组累计与合计留空。':'')+
        (group===all&&complete?'深色线为完整合计，单独查看指数可切换为每日净额与累计。':''));
      if(group===all){
        const t=table('区间贡献 · 按累计金额排序',['指数','末日（亿）','区间累计（亿）','净申购日','有效日'],
          ranked.map(v=>[v.k,signed(v.cash.at(-1)),signed(v.value),String(v.cash.filter(x=>x>0).length),v.count+' / '+ds.length]));
        const peak=Math.max(...ranked.map(v=>Math.abs(v.value||0)));
        ranked.forEach((v,i)=>{
          const cells=t.tBodies[0].rows[i].cells;
          const dot=el('i',null,null,'broad-key');dot.style.backgroundColor=v.color;cells[0].prepend(dot);
          if(peak&&Number.isFinite(v.value)){
            cells[2].style.setProperty('--pct',100*Math.abs(v.value)/peak+'%');
            cells[2].className='broad-scale '+(v.value>0?'broad-red':'broad-green');
          }
        });
      }
    }
    function daily(){
      const periods={'近一周 · 5日':5,'近一月 · 20日':20,'近一年 · 250日':250,'全部已收录':Infinity};
      const win=select('dailyWindow','统计区间',Object.keys(periods),'近一月 · 20日'),n=periods[win];
      const h=data.equityEtfHistory,calendar=window.FLOW?.etfHistory?.calendar;
      const sessions=calendar?.length?calendar:[...new Set([...(data.events||[]).map(r=>r[0]),
        ...(h?.series||[]).map(r=>r.day),...(h?.gaps||[])])].sort();
      const span=(a,b,len=n)=>sessions.filter(d=>d>=a&&d<=b&&inRange(d)).slice(-len);
      const total=values=>values.length&&values.every(Number.isFinite)?values.reduce((a,v)=>a+v,0):null;
      const signed=v=>(Number.isFinite(v)&&v>=.005?'+':'')+format(v);
      const fixedLink=el('a','固定十类与扩展宽基申赎 →',toolbar);fixedLink.href='#etf';
      rollingNote();
      const latest=activity.findLast(r=>Number.isFinite(r[1])),latestNet=activity.findLast(r=>Number.isFinite(r[2]));
      if(latest||latestNet){
        if(latest)el('h3','活跃 20 只 · '+latest[0]+' 成交 '+format(latest[1])+' 亿元',body);
        note((latestNet?latestNet[0]+' 净申赎 '+format(latestNet[2])+' 亿元。':'区间申赎未披露。')+
          (latest&&latestNet&&latest[0]>latestNet[0]?latest[0]+' 申赎未披露。':'')+
          '按此前20日成交额逐日选取，成分可变。成交与申赎分别截至各自末个已核日。');
        for(const [j,label] of [[1,'成交额'],[2,'净申赎']]){
          const end=j===1?latest:latestNet;
          if(!end)continue;
          const days=span(activity[0][0],end[0]);
          if(days.at(-1)!==end[0]){note(label+'交易日历不匹配，暂停汇总。');continue}
          const values=days.map(d=>byDay.get(d)?.[j]??null),count=values.filter(Number.isFinite).length;
          const complete=(n===Infinity||days.length===n)&&count===days.length;
          note(label+' · '+days[0]+' 至 '+end[0]+'，已核 '+count+' / '+days.length+' 个交易日。'+
            (complete?(j===2?'滚动样本合计 '+signed(total(values))+' 亿元。':''):
             '不足完整窗口，不计算区间合计。'));
          // For short histories retain pending dates as explicit blanks, never as zeroes.
          if(j===2&&days.length<n&&n!==Infinity&&latest&&latest[0]>end[0]){
            const pending=span(end[0],latest[0],Infinity).slice(1,1+n-days.length);
            for(const d of pending){days.push(d);values.push(null)}
          }
          const ix=observedOverlay('上证综指',days,d=>!strict||known(d,data.eventTiming?.[d]?.index));
          const hasIndex=ix.some(Number.isFinite);
          const specs=[[label,values,'bar']];
          if(hasIndex)specs.push(['上证综指',ix,'line',1]);
          chart('活跃 20 只 · 日'+label+(hasIndex?'与上证综指':''),days,specs,hasIndex?['亿元',axisName]:['亿元']);
        }
      }else note('滚动 20 只暂无可核验的成交样本。');
      const full=(h?.series||[]).filter(r=>inRange(r.day)&&(!strict||known(r.day,r.available)));
      if(!full.length){note('本次回看尚无已验收的股票 ETF 分类批次。');return}
      const last=full.at(-1),dates=span(full[0].day,last.day),byDate=new Map(full.map(r=>[r.day,r]));
      if(dates.at(-1)!==last.day||byDate.size!==full.length){note('股票 ETF 批次与交易日历未对齐。');return}
      const rows=dates.map(d=>byDate.get(d)).filter(Boolean),counts=rows.map(r=>r.eligible);
      const discrepancies=new Set(h.conflicts.filter(r=>dates.includes(r.day)&&(!strict||known(r.day,r.available))).map(r=>r.day));
      const styles=[...new Set([...h.styleOrder,...rows.flatMap(r=>Object.keys(r.styles))])].filter(k=>rows.some(r=>Number.isFinite(r.styles[k])));
      const missing=dates.filter(d=>!byDate.has(d)||h.gaps.includes(d));
      const leader=Object.entries(last.styles).filter(([,v])=>Number.isFinite(v)).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]))[0];
      el('h3','股票 ETF · '+last.day+' 净申赎 '+signed(last.total)+' 亿元',body);
      note((leader?'当日绝对变动最大的是'+leader[0]+'（'+signed(leader[1])+' 亿元）。':'')+
        '同批固定十类对照 '+signed(last.fixedControl)+' 亿元。两组样本有交集，不相加。'+
        (latestNet&&latestNet[0]!==last.day?'与活跃 20 只的申赎截止日不同，不直接比较。':''));
      const spans=new Map([[1,'当日'],[5,'近一周'],[20,'近一月'],[250,'近一年']]);
      const summaries=[];
      const summary=(label,w)=>{
        const net=total(w.map(r=>r.total)),control=total(w.map(r=>r.fixedControl));
        summaries.push([label,w[0].day+' 至 '+last.day,net==null?'未披露':signed(net),
          control==null?'未披露':signed(control),net==null?'未披露':w.filter(r=>r.total>0).length+' / '+w.length]);
      };
      for(const [len,label] of spans){
        if(len>dates.length||missing.some(d=>d>=dates.at(-len)))continue;
        summary(label,rows.slice(-len));
      }
      if(rows.length>1&&!spans.has(rows.length)&&!missing.length)summary('所示区间',rows);
      if(summaries.length)table('净申赎累计 · 亿元',['期限','交易日','股票 ETF','同批固定十类','股票 ETF 净申购日'],summaries);
      chart('股票 ETF · 分类净申赎',dates,[
        ...styles.map(k=>[k.replace(/ETF$/,''),dates.map(d=>byDate.get(d)?.styles[k]??null),'bar',0,{stack:'classified'}]),
        ['股票 ETF 合计',dates.map(d=>byDate.get(d)?.total??null),'line',0,{lineStyle:{width:2,color:'#182e45'},itemStyle:{color:'#182e45'}}]
      ],['亿元']);
      note(dates[0]+' 至 '+last.day+' · '+rows.length+' 日，样本 '+Math.min(...counts)+' 至 '+Math.max(...counts)+' 只。扩展组按每批可比样本计算，分类随名录调整。合并分类包含不单列的样本，未单列不等于零。'+
        (rows.length<n&&Number.isFinite(n)?'记录不足所选期限，只统计完整窗口。':'')+(missing.length?'区间缺 '+missing.length+' 日，不作连续累计。':''));
      broadBreakdown({...h,gaps:missing},rows,dates);
      window.flowOuter?.({...context(),windowSize:n});
      const audit=el('details',null,body);el('summary','样本筛选与批次差异'+(discrepancies.size?' · '+discrepancies.size+' 日':''),audit);
      el('p','同一天只计一次，优先采用以该日为截止日的批次；若同截止日有修订，采用最新核验版本。'+
        (strict?'仅列截止日已可用的批次。':'含之后才核验的批次。')+
        (discrepancies.size?'下列交易日有批次口径或金额修订：'+[...discrepancies].join('、')+'。':''),audit);
      table('样本核对 · '+last.day,['项目','只数'],[['映射表',last.mapping],['股票型名录',last.master],['代码交集',last.intersection],['批次可算样本',last.eligible],['未计入',last.excluded]],audit);
      table('扩展样本与固定十类对照',['交易日','股票 ETF（亿）','固定十类（亿）','样本（只）','折算（只）','核验可用日'],
        rows.slice().reverse().map(r=>[r.day+(discrepancies.has(r.day)?' *':''),signed(r.total),signed(r.fixedControl),String(r.eligible),String(r.adjusted),r.available]));
    }
    function fundMargin(){
      note(basis+'。融资名录、固定篮子申赎与指数分别按各自可见日核验。');
      const ready=window.flowFinancing?window.flowFinancing(context()):d=>!strict||
        data.etfFinancing?.some(r=>r.day===d&&known(d,r.available));
      const available=(data.etfMargin||[]).filter(r=>inRange(r[0])&&ready(r[0]));
      const gs=[...new Set(available.map(r=>r[1]))];
      if(!gs.length){note('尚无 ETF 本身的融资明细。');return}
      const bar=el('div',null,body,'etfb-controls ff-controls');
      const g=select('fund','固定篮子类别',gs,gs.includes('科创50')?'科创50':gs[0],bar);
      const all=available.filter(r=>r[1]===g),source=data.flowReplay;
      const tape=!wrongBasket(data.subscriptionCost,source)&&fixedTape(source,data.categories,knownBy);
      const n={'近一周':5,'近一月':20,'近一年':250,'全部':Infinity},period=select('fmWindow','观察区间',Object.keys(n),'近一月',bar);
      const calendar=window.FLOW?.etfHistory?.calendar;
      const ds=(calendar?.length?calendar:source?.days||all.map(r=>r[0]))
        .filter(d=>d>=all[0][0]&&d<=all.at(-1)[0]).slice(-n[period]);
      if(ds.at(-1)!==all.at(-1)[0]||ds.some((d,i)=>i&&d<=ds[i-1])){
        note('固定篮子融资交易日历未对平。');return;
      }
      const record=new Map(all.map(r=>[r[0],r])),rs=all.filter(r=>r[0]>=ds[0]);
      const scope=select('fmSample','融资样本',['当日有效披露','完整篮子'],'当日有效披露',bar);
      const sample=(d,j)=>!record.has(d)?null:scope==='完整篮子'?(record.get(d)?.[j+4]??null):(data.etfReported?.[d]?.[g]?.[j]??null);
      const proof=ds.map(d=>tape?tape(d,g):{}),flows=proof.map(r=>r.net??null);
      const ref=benchmark(proof.map(r=>r.index),ds);
      const spec=[['融资余额 · '+scope,ds.map(d=>sample(d,1))]];
      if(ref)spec.push([g,ref.xs,'line',1]);
      chart(g+' · ETF 融资余额'+(ref?'与标的指数':''),ds,spec,ref?['亿元','基日=100']:['亿元']);
      const buy=[['融资净买入 · '+scope,ds.map(d=>sample(d,2)),'bar']];
      const count=flows.filter(Number.isFinite).length;
      if(count)buy.push(['同类固定篮子申赎',flows]);
      chart(g+' · ETF 融资与申赎',ds,buy,['亿元']);
      const end=ds.at(-1),coverage=d=>data.etfReported?.[d]?.[g]?.[0]??null;
      note(ds[0]+' 至 '+end+'，末日有效披露 '+(coverage(end)??'未披露')+' / '+record.get(end)[2]+
        ' 只。披露样本逐日可变，余额变化不等于融资净买入。'+(ref?'指数 '+ref.base+' = 100。':'指数未核齐。')+
        (tape?'固定申赎已核 '+count+' / '+ds.length+' 日。':'无匹配的固定篮子版本，不叠加申赎。'));
      table('融资披露覆盖',['交易日','篮子标的数','余额有效','净额有效','两项均披露','融资余额(亿)','融资净买入(亿)'],rs.slice().reverse().map(r=>[r[0],...r.slice(2,5),coverage(r[0]),sample(r[0],1),sample(r[0],2)]));
      if(data.fundMarginRows&&rs.length){const d=select('fmDay','基金明细日',rs.map(r=>r[0]),rs.at(-1)[0],el('div',null,body,'etfb-controls ff-controls'));securities('本机 · ETF 融资明细',['代码','名称','篮子','融资余额(亿)','融资净买入(亿)'],(data.fundMarginRows[d]||[]).filter(r=>r[2]===g))}
      note('融资仅取固定篮子中有融资资格的 ETF，不是成分股融资；申赎取同类完整固定篮子，样本不同。'+
        (strict?'无当期可见名录的日期不补录。':'早期按首份已核验融资名录回溯，上市前不计，不代表历史资格。'));
    }
    function theme(){
      if(data.topicTapes?.length&&window.flowTopics){
        const scope=select('themeFocus','范围',['跨指数主题','精确跟踪指数'],opt.replayDay==='exact'?'精确跟踪指数':'跨指数主题');
        if(scope==='跨指数主题'){
          if(opt.asOf)note('跨指数主题为事后回看，归组按各日标注的名单日期，不代表当时已知。');
          cleanup=window.flowTopics(context());return
        }
      }
      const end=X.dates.at(-1);
      if(!dateKey(end)||!visible(end)){note('该回看日尚无当时版本的精确基准样本。');return}
      // The expanded sample has no receipt field of its own. Match its accepted batch,
      // not a fixed-basket receipt or a later revision that happens to cover the same date.
      const receipts=X.dates.map((day,i)=>{
        const row=X.series?.[i],matches=data.equityEtfHistory?.series?.filter(r=>r.day===day&&r.through===end&&
          row?.day===day&&['eligible','master','mapping','intersection','candidates'].every(k=>Number.isInteger(X[k])&&r[k]===X[k])&&
          ['total','fixedControl'].every(k=>Number.isFinite(row[k])&&row[k]===r[k]));
        const stamp=matches?.length===1?matches[0].available:null;
        return dateKey(stamp)&&stamp>=end?stamp:null;
      });
      const ready=data.equityEtfHistory?.asof===data.asof&&receipts.every(Boolean)?receipts.sort().at(-1):null;
      note('申赎截至 '+end+' · '+(ready?ready+' 可知':'批次可知日未核')+' · '+basis+'。');
      if(typeof location!=='undefined'&&opt.asOf){
        const url=new URL(location.href);
        url.hash='boards/theme/exact';
        if(strict)url.searchParams.set('basis','revised');else url.searchParams.delete('basis');
        el('a',strict?'按事后批次复盘':'按当时回执回看',toolbar).href=url.href;
      }
      if(strict&&(!ready||ready>knownBy)){note('截至回看日尚未核齐该批名单与申赎，不用后补样本回填。');return}
      const names=Object.keys(X.benchmarks);if(!names.length){opt.minuteRefresh?.(body);note('主题基准映射未就绪。');return}
      const n=select('theme','精确跟踪基准',names,names.includes('国证芯片')?'国证芯片':names[0]),m=data.themes[n],q=X.benchmarks[n];
      if(!opt.asOf)opt.minuteRefresh?.(body,m&&m.day+' '+data.clock.at(-1));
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
      const roster=names;
      table('主题覆盖 · 同名不等于同一基准',['主题或精确基准','成交分钟','指数分时','同篮子20日均值'],roster.map(g=>{
        const b=data.themes[g];return [g,b?b.day:(privateView?'无完整样本':'未达公开覆盖条件'),b?.indexReturn?'已核对':'未展示',b?.mean20?'20 个交易日':'未展示'];
      }));
      gaps(['此处按完全相同的基准归组，不含 LOF。白酒、光模块等按披露持仓筛选的篮子列在跨指数主题。精确基准的公开汇总至少含三只产品。']);
    }
    const context=()=>({data,X,privateView,body,toolbar,select,val,chart,el,table,note,gaps,securities,
      format,opts,render,charts,lib,axisName,overlay,asOf:opt.asOf,knownBy,latest:opt.latest,onDay:opt.onDay});
    const margin=()=>window.flowLeverage(context());
    const pledge=()=>window.flowPledge(context());
    const privateFunds=()=>window.flowPrivate(context());
    function marketReview(){
      // The host may remount this board to change the knowledge cutoff.
      const prefs=opt.marketPreferences;
      if(prefs)for(const k of ['fmMode','fmWindow','mpIndex','mpView'])opts[k]??=prefs[k];
      window.flowMarket({...context(),marketDay:opt.marketDay});
      if(prefs)for(const k of ['fmMode','fmWindow','mpIndex','mpView'])prefs[k]=opts[k];
      if(opts.mpDay)opt.onMarketDay?.(opts.mpDay);
    }
    const costReplay=()=>window.flowReplay({...context(),onCostClock:opt.onCostClock,priorCash,costLedger:(end,cut)=>
      data.subscriptionCost&&costWindow(data.subscriptionCost,data.flowReplay,end,cut)});
    const institutionCost=()=>window.flowInstitutions({...context(),revised:!!opt.asOf&&!strict});
    // Map by class and session, never by a positional join to the financing universe.
    function fixedTape(source,categories,cut){
      if(!source?.days?.length||!categories?.length||source.series?.length!==categories.length||
         new Set(categories).size!==categories.length||
         source.series.some(s=>!categories.includes(s.name))||
         new Set(source.series.map(s=>s.name)).size!==categories.length||
         source.days.some((d,i)=>!isoDay(d)||(i>0&&source.days[i-1]>=d)))return null;
      const positions=new Map(source.days.map((d,i)=>[d,i]));
      const columns=new Map(source.series.map((s,j)=>[s.name,j]));
      const pick=(d,versions)=>versions?.findLast(v=>isoDay(v[0])&&d<=v[0]&&v[0]<=cut);
      return (d,g)=>{
        const i=positions.get(d),j=columns.get(g),s=source.series[j];
        if(i==null||!s||d>source.asof||(cut!==null&&(!isoDay(cut)||d>cut)))return {};
        const timing=source.timing,stamp=timing?.index?.[d]?.[j];
        let net=s.net?.[i],index=s.index100?.[i];
        if(cut!==null){
          const v=pick(d,timing?.net?.[d]);
          net=v?.[1]?.length===categories.length?v[1][j]:null;
          if(!isoDay(stamp)||stamp<d||stamp>cut)index=null;
        }
        return {net:Number.isFinite(net)?net:null,index:Number.isFinite(index)&&index>0?index:null};
      };
    }
    function benchmark(values,days){
      const first=values.findIndex(v=>Number.isFinite(v)&&v>0);
      if(first<0)return null;
      const xs=values.map(v=>Number.isFinite(v)&&v>0?100*v/values[first]:null);
      return {xs,base:days[first],count:xs.filter(Number.isFinite).length};
    }
    function wrongBasket(original,source){
      return (original?.cohort!=null&&source&&original.cohort!==source.cohort)||
        (original?.fixedN!=null&&original.fixedN!==data.fixedN);
    }
    // One dated batch covers pre-handoff cash only. Never supply it as a NAV lot or a quote.
    function priorCash(cut){
      const c=data.subscriptionCost,s=data.flowReplay,f=window.FLOW,h=f?.etfHistory,stamp=data.receiptDays?.etfHistory;
      if(!c||!s||wrongBasket(c,s)||!dateKey(c.start)||!dateKey(cut)||!dateKey(stamp)||stamp>cut||
         s.asof!==data.asof||!fixedTape(s,c.categories,cut))return;
      const jan=c.start.slice(0,4)+'-01-01',before=d=>d>=jan&&d<c.start;
      // Older standalone exports have only a batch receipt and no separate host or cohort.
      if(!f&&!s.schema&&!s.cohort&&!c.cohort){
        const legacy=new Map();
        for(const [i,d] of s.days.entries())if(before(d)){
          const net=s.series.map(r=>r.net?.[i]);
          if(d>stamp||!net.every(Number.isFinite))return;
          legacy.set(d,[stamp,net]);
        }
        return legacy;
      }
      if(f?.asof!==data.asof||!Array.isArray(h?.rows)||!Array.isArray(h.calendar)||
         f.net?.[0]?.[0]!==c.start||!Array.isArray(f.categories)||
         new Set(f.categories).size!==s.series.length||f.categories.length!==s.series.length)return;
      const columns=s.series.map(r=>f.categories.indexOf(r.name)+1);
      if(columns.includes(0))return;
      const dates=h.calendar.filter(before),rows=h.rows.filter(r=>before(r?.[0]));
      const sessions=s.days.filter(before),offset=s.days.indexOf(dates[0]);
      if(!dates.length||dates.length!==rows.length||dates.length!==sessions.length||
         h.calendar[0]>jan||dates.at(-1)>stamp||offset<0)return;
      const tape=new Map();
      for(const [i,d] of dates.entries()){
        const row=rows[i],net=columns.map(j=>row[j]);
        if(d!==sessions[i]||row[0]!==d||row.length!==columns.length+1||net.some((v,j)=>
          !Number.isFinite(v)||!Number.isFinite(s.series[j].net?.[offset+i])||
          Math.abs(v-s.series[j].net[offset+i])>=.000002))return;
        tape.set(d,[stamp,net]);
      }
      return tape;
    }
    function costWindow(original,source,through=opt.asOf,cut=knownBy){
      const history=[],categories=original.categories;
      const tape=fixedTape(source,categories,cut);
      if((source&&!tape)||wrongBasket(original,source))return null;
      const series=source?.series.map(s=>({name:s.name,net:[],index100:[]}))||[];
      const offset=source?.days.indexOf(original.start)??-1;
      for(const raw of original.history){
        const d=raw[0],i=offset+history.length;
        if(!isoDay(d)||(!history.length&&d!==original.start)||(through&&d>through)||(data.asof&&d>data.asof)||
           (cut!==null&&(!isoDay(cut)||d>cut))||d>original.end||
           (source&&(offset<0||source.days[i]!==d)))break;
        let row=raw;
        if(cut!==null){
          // A category net cannot reconstruct individual NAV lots. Require a full
          // ledger edition, or proof of every canonical input on legacy snapshots.
          if(original.timing){
            const version=original.timing[d]?.findLast(v=>isoDay(v[0])&&d<=v[0]&&v[0]<=cut);
            if(!version||(version.length>1&&!Array.isArray(version[1])))break;
            if(version.length>1)row=[d,...version[1]];
          }else{
            const stamp=data.receiptDays?.fixed?.[d];
            if(!isoDay(stamp)||stamp<d||stamp>cut)break;
          }
        }
        if(row.length!==categories.length+1||row.slice(1).some(v=>!Array.isArray(v)||v.length!==3||
           !v.every(Number.isFinite)||v[0]<0||v[1]<0))break;
        const sample=series.map(s=>tape(d,s.name));
        if(series.some(({name},j)=>{
          const value=row[categories.indexOf(name)+1]?.[2];
          return !Number.isFinite(value)||!Number.isFinite(sample[j].net)||Math.abs(value-sample[j].net)>=.000002;
        }))break;
        series.forEach((s,j)=>{s.net.push(sample[j].net);s.index100.push(sample[j].index)});
        history.push(row);
      }
      return {categories,start:original.start,end:history.at(-1)?.[0],history,series};
    }
    function yearFlows(c,source){
      const year=c.end.slice(0,4),jan=year+'-01-01',jul=year+'-07-01';
      const calendar=source?.days||c.history.map(r=>r[0]);
      const dates=calendar.filter(d=>d>=jan&&d<=c.end);
      const rows=new Map(c.history.map(r=>[r[0],r]));
      const positions=new Map(calendar.map((d,i)=>[d,i]));
      const prior=strict&&source?priorCash(knownBy):null;
      const leg=(days,boundary)=>{
        if(!days.length||calendar[0]>boundary)return null;
        const groups=Object.fromEntries(c.categories.map(g=>[g,0]));
        for(const d of days){
          const row=rows.get(d);
          if(!row&&(d>=c.start||!source||(strict&&!prior?.has(d))))return null;
          for(const [j,g] of c.categories.entries()){
            const k=source?.series.findIndex(s=>s.name===g);
            const v=row?row[j+1][2]:strict?prior.get(d)[1][k]:source.series[k]?.net[positions.get(d)];
            if(!Number.isFinite(v))return null;
            groups[g]+=v;
          }
        }
        return {start:days[0],end:days.at(-1),groups,total:Object.values(groups).reduce((a,b)=>a+b,0)};
      };
      let first=leg(dates.filter(d=>d<jul),jan);
      const second=leg(dates.filter(d=>d>=jul),jul);
      const {h1,h1Year}=data.subscriptionCost;
      if(!source&&!strict&&c.start===jul&&(!h1Year||h1Year===year)&&
          h1?.length===c.categories.length&&h1.every(Number.isFinite)){
        first={groups:Object.fromEntries(c.categories.map((g,j)=>[g,h1[j]])),total:h1.reduce((a,b)=>a+b,0)};
      }
      return {year,first,second};
    }
    function costSummary(c,period){
      const {year,first,second}=period;
      if(first&&second&&c.series.length&&window.flowCostSummary){
        const a=first.total,b=second.total,compare=a<0;
        const half={year,start:first.start,mid:first.end,restart:second.start,end:second.end,
          h1:first.groups,h2:second.groups,netH1:a,netH2:b,recovery:compare&&b>=0?100*b/-a:null,
          gap:compare?Math.max(0,-a-b):null,excess:compare?Math.max(0,a+b):null};
        const flowReplay={asof:c.end,days:c.history.map(r=>r[0]),series:c.series,half};
        if(window.flowCostSummary({...context(),data:{...data,subscriptionCost:c,flowReplay}}))return true;
      }
      const legs=[[year+'年上半年',first],[year+'年下半年',second]].filter(([,leg])=>leg);
      if(legs.length){
        note(legs.map(([label,leg])=>label+(leg.start?' · '+leg.start+' 至 '+leg.end:'')+' 净申赎 '+format(leg.total)+' 亿元').join('；')+'。');
        chart('当年净申赎 · 截至 '+c.end,c.categories,
          legs.map(([label,leg])=>[label,c.categories.map(g=>leg.groups[g]),'bar']),['亿元']);
      }
      if(!first)note(year+' 年上半年缺少完整可用记录，不计算回流比例。');
      return false;
    }
    function cashBeyondLedger(original,source,through,selected){
      const read=source&&original&&fixedTape(source,original.categories,knownBy);
      if(!read||!source.days.includes(original.start))return;
      const names=selected?[selected]:original.categories;
      let end,total=0;
      for(const d of source.days){
        if(d<original.start)continue;
        if(!inRange(d)||d>source.asof||d>data.asof)break;
        const line=names.map(g=>read(d,g).net);
        if(!line.every(Number.isFinite))break;
        end=d;
        total+=line.reduce((s,v)=>s+v,0);
      }
      if(end&&(!through||end>through))note((selected||'固定篮子')+' · 仅净申赎 '+original.start+' 至 '+end+
        '：'+format(total)+' 亿元。未用于延伸成本或盈亏。');
    }
    function cost(){
      const original=data.subscriptionCost,source=data.flowReplay;
      if(wrongBasket(original,source)){note('固定篮子版本或样本数不一致，暂停跨模型核算。');return}
      const c=original&&costWindow(original,source);
      if(!c?.history.length){
        note(basis+'。尚无从建仓日起连续可核验的留存成本样本。申赎净额不能替代逐只净值账本。');
        cashBeyondLedger(original,source);
        return;
      }
      const ixs=c.categories,rows=c.history,days=rows.map(r=>r[0]),g=select('costIndex','指数篮子',['十类合计',...ixs],'十类合计'),idx=ixs.indexOf(g);
      const sum=a=>a.reduce((s,x)=>s+x,0),net=ixs.map((_,j)=>sum(rows.map(r=>r[j+1][2])));
      const traces=rows.map(r=>idx<0?[0,1,2].map(j=>sum(r.slice(1).map(x=>x[j]))):r[idx+1]);
      const [basisCost,value]=traces.at(-1),pnl=value-basisCost;
      const deviation=traces.map(([b,v])=>b>0?100*(v/b-1):null);
      const header=el('div',null,body,'fr-root');
      el('p',basis+' · '+g+' · 固定建仓 '+c.start+' 至 '+c.end+'，累计净申赎 '+format(idx<0?sum(net):net[idx])+' 亿元。',header,'fr-fine');
      const stats=el('dl',null,header,'fr-stats');
      for(const [label,v] of [['留存成本（亿）',basisCost],['净值市值（亿）',value],['留存浮盈亏（亿）',pnl],['留存偏离（%）',basisCost>0?100*pnl/basisCost:null]]){
        const pair=el('div',null,stats);el('dt',label,pair);el('dd',format(v),pair);
      }
      const next=source?.days.find(d=>inRange(d)&&d>c.end&&d<=source.asof)||
        original.history.find(r=>inRange(r[0])&&r[0]>c.end)?.[0];
      if(next){
        note(next+' 起回执或版本未齐，成本仅结转至 '+c.end+'，不跨缺口，不用净申赎倒推。');
        cashBeyondLedger(original,source,c.end,ixs[idx]);
      }
      const pairs=source&&window.flowReplay?.compare?.(context(),c,idx<0?null:g);
      costSummary(c,yearFlows(c,source));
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
          ['十类合计',traces.map(([b,v])=>v-b),'line',0,{color:'#25447d'}],
          ['成本偏离',deviation,'line',1,{color:'#a57128',lineStyle:{type:'dashed'}}]
        ],['亿元','%']);
        note('期末贡献最高为'+hi.name+'（'+format(hi.path.at(-1))+' 亿），最低为'+lo.name+
          '（'+format(lo.path.at(-1))+' 亿）。三组按整段同一口径计算，正负贡献相抵后为十类合计。');
      }
      if(idx>=0){
        const quotes=c.series.find(s=>s.name===g)?.index100||[];
        const ref=benchmark(quotes,days);
        if(ref){
          const xs=ref.xs;
          chart(g+' · 指数与申赎等效成本',days,[[g,xs],['等效成本',xs.map((x,i)=>{
            const [b,v]=traces[i];return Number.isFinite(x)&&v>0&&b>0?x*b/v:null;
          })]],['基日=100']);
          note('指数 '+ref.base+' 收盘归一为 100，覆盖 '+ref.count+' / '+days.length+' 日。'+
            (ref.base!==c.start?'建仓日指数未核齐，基日前留空，净值建仓日不变。':'')+
            '等效成本＝归一指数 × 逐只留存成本 ÷ 净值市值，不是可成交买价。');
        }else note('该指数尚无可核的同日收盘，仅列净值模型。');
        chart(g+' · 估算浮盈亏与成本偏离',days,[['浮盈亏',traces.map(([b,v])=>v-b),'bar'],['成本偏离',deviation,'line',1]],['亿元','%']);
      }
      const detail=el('div',null,body,'cost-check');detail.id='cost-check';
      const other=new Map((pairs||[]).map(r=>[r.name,r]));
      const audit=ixs.map((name,j)=>{
        const [b,v]=rows.at(-1)[j+1],row=[name,net[j],b,v,v-b,b?100*(v/b-1):null],model=other.get(name);
        if(other.size)row.push(model?.rate??'—',model?.gap??'—',Number.isFinite(model?.gap)?'可比':model?.reason||'无法核对');
        return row;
      });
      const heads=['宽基','累计净额(亿)','留存成本(亿)','净值市值(亿)','浮盈亏(亿)','净值偏离(%)'];
      if(other.size)heads.push('折份偏离(%)','差值(百分点)','可比性');
      table('十类成本与偏差明细',heads,audit.sort((a,b)=>b[4]-a[4]),detail);
      const title=detail.querySelector('h3');
      if(other.size)el('span','可比 '+audit.filter(r=>Number.isFinite(r[7])).length+' / '+audit.length+' 类',title,'cost-count');
      el('span',c.start+' 至 '+c.end,title,'cost-range');
      if(other.size)el('p','逐只 ETF 以净值建仓，赎回最多冲至零。指数折份按分类日净额折算，曾出现负份额时不列收益。差值为净值偏离减指数折份偏离，按未舍入值计算。',detail,'fr-fine');
      note('赎回按平均成本结转，折算调整份额。建仓后跨年不清仓，半年净额按自然年单独计算。未计分红、费税及二级交易，不代表实际持仓成本。');
    }
    function rescue(){
      const until=visible(data.asof)?data.asof:opt.asOf;
      const pool=(data.stability||[]).filter(r=>r.day<=until);
      const cohorts=['主组','补充组'].filter(c=>pool.some(e=>e.cohort===c));
      const group=cohorts.length>1?select('fmPolicyGroup','事件样本',['全部',...cohorts],'全部'):'全部';
      const ev=pool.filter(r=>group==='全部'||r.cohort===group).map(r=>{
        const dates=r.dates.filter(d=>d<=until),ref=window.flowPolicy.source(r);
        const masked=!ref?.day||ref.day>until;
        const paths=Object.fromEntries(Object.entries(r.paths).map(([k,v])=>[k,v.slice(0,dates.length)]));
        return {...r,dates,paths,ref,masked,through:dates.at(-1),pending:dates.length<r.dates.length||r.through===data.asof,
          ...(masked?{kind:'仅看行情',title:'回看日尚无同期来源可核'}:{})};
      });
      if(!ev.length){note('截至 '+until+' 没有可核验的稳市事件。');return}
      const selected=select('rescueDate','事件日',ev.map(r=>r.day)),e=ev.find(r=>r.day===selected),label=el('p',e.kind+' · '+e.title+'　',body,'etfb-note');
      if(e.ref&&!e.masked&&(!opt.asOf||e.ref.day)){
        const a=el('a',e.ref.label==='公开来源'?'核对公开来源':'核对回顾来源',label);
        a.href=e.url;a.target='_blank';a.rel='noreferrer';
        el('span',' · '+e.ref.day+(e.sourceClock?' '+e.sourceClock:''),label);
        if(e.supplementOn<=until&&/^https:\/\//.test(e.supplement||'')){
          const b=el('a','　补充出处 '+e.supplementOn,label);
          b.href=e.supplement;b.target='_blank';b.rel='noopener noreferrer';
        }
        if(e.fact)note(e.fact);
      }
      const offset=n=>n===0?'T日':'T'+(n>0?'+':'')+n;
      const index=select('rescueIndex','对照指数',['沪深300','上证综指'],'沪深300'),ends=[0,5,20,60];
      const series=e.paths[index],last=e.dates.length-21;
      note(e.through+' 收盘（'+offset(last)+'）：'+index+'较事件前收盘 '+format(series.at(-1))+'%。');
      chart('公告或措施前后 · 相对T−1收盘',e.dates.map((d,i)=>offset(i-20)+' · '+d),Object.entries(e.paths).map(([k,v])=>[k,v]),['%']);
      const future=(r,k)=>r.pending&&20+k>=r.dates.length;
      const pending=ev.reduce((s,r)=>s+ends.filter(k=>future(r,k)).length,0);
      const valid=ev.reduce((s,r)=>s+ends.filter(k=>Number.isFinite(r.paths[index][20+k])).length,0);
      const eligible=ev.filter(r=>!r.masked),count=eligible.reduce((s,r)=>s+ends.filter(k=>Number.isFinite(r.paths[index][20+k])).length,0);
      note('截至 '+until+' · '+ev.length+' 个事件 · '+valid+' 个已到观察日，'+pending+' 个观察日尚未到达。计入统计 '+count+' 个观测。'+(valid>count?'其余 '+(valid-count)+' 个仅看行情，来源在回看日之后。':''));
      table('跨事件对照 · '+index+'相对T−1收盘',['事件日','事件','观察至','截至该日(%)',...ends.map(k=>offset(k)+'(%)')],
        ev.slice().reverse().map(r=>[r.day,r.title,r.through+'（'+offset(r.dates.length-21)+'）',r.paths[index].at(-1),
          ...ends.map(k=>Number.isFinite(r.paths[index][20+k])?r.paths[index][20+k]:future(r,k)?'未到期 · 还差'+(20+k-r.dates.length+1)+'个交易日':'行情待核验')]));
      note('T为所列事件交易日，0%基准为前一交易日收盘。事件可能盘后公布，T日涨跌不视为公告反应。这是同期行情回看，不估计政策的因果效果，也不从ETF成交推断买方。');
      const policy={...context(),policyGroup:group,selectedEvent:selected};
      window.flowAfterpolicy?.(policy);
      window.flowPolicy(policy);
    }
    const views={minute:intraday,signals,daily,fundMargin,theme,margin,pledge,private:privateFunds,cost,rescue,marketReview,costReplay,institutionCost};
    function render(){if(!alive)return;if(!Object.hasOwn(views,tab))throw Error('未知看板: '+tab);
      cleanup?.();cleanup=null;
      for(const c of charts)c.dispose();charts=[];body.replaceChildren();nav.replaceChildren();
      const five=opt.ids?.length===5&&opt.ids.every(id=>sections.slice(0,5).some(r=>r[0]===id));
      nav.classList.toggle('five-boards',!!five);
      for(const [id,title,group] of sections.filter(([id])=>!opt.ids||opt.ids.includes(id))){if(opt.ids?.length===1)break;const btn=el('button',null,nav);if(five)el('b',String(sections.findIndex(s=>s[0]===id)+1).padStart(2,'0'),btn);el('span',title,btn);btn.type='button';btn.title=group+' · '+title;btn.setAttribute('aria-pressed',String(id===tab));btn.onclick=()=>api.show(id);}
      const item=sections.find(s=>s[0]===tab);el('small',five?'ETF 综合看板 · '+(sections.indexOf(item)+1)+' / 5':item[2],body);el('h2',item[1],body);toolbar=el('div',null,body,'etfb-controls');views[tab]();
      // Only keep display choices. The observation cutoff and revision mode belong to the URL.
      if(opt.costPreferences)for(const k of ['costIndex','frStart','frPeriod','frGroup'])opt.costPreferences[k]=opts[k];
    }
    const api={show(id){if(!Object.hasOwn(views,id))throw Error('未知看板');tab=id;render();opt.onViewChange?.(id);return api;},destroy(){alive=false;cleanup?.();cleanup=null;obs?.disconnect();for(const c of charts)c.dispose();charts=[];wrap.remove();delete root.__boards;}};
    if(tab==='minute')opts.d=opt.replayDay;
    root.__boards=api;render();if(window.ResizeObserver){obs=new ResizeObserver(()=>charts.forEach(c=>c.resize()));obs.observe(root);}
    return api;
  }
  // Analyze observed, consecutive minutes only; a lunch break or missing value splits a window.
  function minuteLens(times,amount,returns){
    const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3)),windows=[];
    for(let i=14;i<times.length;i++){
      const j=i-14,a=amount.slice(j,i+1);
      if(times[j]==='09:30'||a.length!==15||!a.every(v=>Number.isFinite(v)&&v>=0)||times.slice(j,i+1).some((t,k)=>t==='13:00'||(k&&minutes(t)!==minutes(times[j+k-1])+1)))continue;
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
  // A new trading minute warrants an immediate attempt. In a break only
  // unfinished streams recheck the static publication, at most once per 5 min.
  function tapeReader(){
    let last=null;
    const read=(wall,target,received,force=false)=>{
      const today=wall.slice(0,10),hm=wall.slice(11,16);
      const weekday=new Date(today+'T00:00Z').getUTCDay()%6!==0;
      if(!force&&target&&received>=target)return false;
      const session=weekday&&target&&(hm>='09:31'&&hm<='11:40'||hm>='13:02'&&hm<='15:16');
      const late=weekday&&(target==='11:30'||target==='15:00'&&hm<'15:40');
      const stamp=weekday&&target?today+target:'idle';
      if(!force&&last&&!session&&(stamp==='idle'||last.stamp===stamp&&(!late||Date.now()-last.at<300000)))return false;
      last={stamp,at:Date.now(),alternate:stamp!=='idle'&&last?.stamp===stamp&&!last.alternate};
      return true;
    };
    // An early miss may be cached after the immutable minute arrives. Only the
    // scheduled retry uses the short spelling of the same public branch.
    read.url=url=>last?.alternate?url.replace('/refs/heads/codex/','/codex/'):url;
    return read;
  }
  function watchMinute(check,first=24){
    // A late second opportunity is only a clock tick. The consumer skips
    // all network work when the target minute has already been verified.
    let timer,stopped=false;
    const arm=()=>{
      const ms=Date.now()%60000;
      const lead=1000*first;
      const delay=(ms<lead?lead:ms<49000?49000:60000+lead)-ms;
      timer=setTimeout(()=>{if(!stopped){arm();check()}},delay);
    };
    const resume=()=>{if(!stopped&&!document.hidden)check()};
    arm();
    document.addEventListener('visibilitychange',resume);
    return ()=>{stopped=true;clearTimeout(timer);document.removeEventListener('visibilitychange',resume)};
  }
  window.ETFBoards=Object.freeze({mount,views:sections.map(([id])=>id),schema:'etf-boards/1',minuteLens,clockTick,minuteLabels,tradingMinutes,minuteProjection,minuteReceipt,fixedMinutes,windowMarks,windowText,watchMinute,tapeReader});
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
    const gap = finite(p.gapPct) ? p.gapPct : (mid / last - 1) * 100;
    const deviation = finite(p.vsMidPct) ? p.vsMidPct : (last / mid - 1) * 100;
    return {normalized:[100,low,mid,last], gap, deviation, needed:Math.max(0,gap)};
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
    function grid(label, headers, parent = root, cls = '') {
      const frame = el('div', null, parent, 'fm-scroll');
      frame.tabIndex = 0;
      frame.setAttribute('role', 'region');
      frame.setAttribute('aria-label', label);
      const table = el('table', null, frame, cls ? 'fm-grid ' + cls : 'fm-grid');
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

  function recovery(v, current, fixed, horizon, mode, group, select) {
    const {lead, text, num, pct, title, strip, picker, grid, plot, el, root} = v;
    const n = elapsed(current), level = current.recovered;
    const prior = p => p.path[p.zero + n]?.[0] < current.peak;
    const matched = group && group.through === current.path.at(-1)[0] && group.progress === n &&
      Array.isArray(group.samples) && group.samples.every(p => usable(p, group.through) &&
        elapsed(p) === n && p.end === p.path.at(-1)[0] && prior(p) &&
        fixed.some(q => q.bottom === p.bottom && q.label === p.label)) ? group : null;
    const sameWindow = '同窗同进度', classic = '固定历史事件';
    const choice = matched ? select('fmReference','历史参照',[sameWindow,classic],classic) : classic;
    const aligned = choice === sameWindow, peers = aligned ? matched.samples : fixed;
    if (matched) {
      const summary = el('div',null,root,'fm-reference');
      el('b','上证综指 · ' + day(n) + ' 修复中位数',summary);
      for (const [label,samples] of [[sameWindow,matched.samples],[classic,fixed]]) {
        const values = valid(samples.filter(prior).map(p => at(p,n)));
        el('span',label + '　' + (values.length ? pct(median(values)) : '无样本') +
          '（' + values.length + ' 次）',summary,choice === label ? 'fm-chosen' : '');
      }
      const omitted = matched.excluded.map(r => r.label + '：' + r.reason);
      text('同窗以各历史事件的 ' + day(n) + ' 为终点，向前取含当日的 ' +
        matched.sessions + ' 个交易日重选峰谷，低点须不变。固定事件保留原阶段峰谷，只对齐低点进度。' +
        (omitted.length ? '同窗未纳入：' + omitted.join('；') + '。' : ''));
    }
    const same = valid(peers.filter(prior).map(p => at(p, n))), mid = median(same);
    const {gap, deviation, needed} = levels(current);
    const status = level >= 100 ? '已收复阶段高点' : level < 0 ? '跌破阶段低点' :
      finite(current.hits?.[2]) ? '收复高点后回落' : level >= 50 ? '已达半山腰' :
      finite(current.hits?.[1]) ? '跌回半山腰下方' :
      level < 25 && finite(current.hits?.[0]) ? '回补四分之一后回落' : '尚未回到半山腰';
    const relative = !finite(mid) ? '暂无同进度样本。' :
      same.length + ' 次历史同期修复中位数 ' + pct(mid) + '，本轮' +
      (Math.abs(level - mid) < .005 ? '与之持平。' :
        (level >= mid ? '高出 ' : '低于中位数 ') + num(Math.abs(level - mid)) + ' 个百分点。');
    lead('上证综指 · ' + choice + ' · ' + (n ? '低点后第 ' + n + ' 个交易日' : '低点当日收盘'),
      '修复 ' + pct(level) + '，' + status, relative);
    const hit = current.hits?.[1];
    strip([
      ['阶段跌幅', pct(current.drop), current.peak + ' 至 ' + current.bottom, 'fm-down'],
      ['低点以来反弹', pct(current.rebound, true), '以低点为基数 · 收盘', tone(current.rebound)],
      ['跌幅修复比例', pct(level), '已收回的峰谷点差比例', 'fm-blue'],
      ['最新相对中点偏离', pct(deviation, true),
        (gap > 0 ? '至中点需涨 ' + pct(needed) : '已达中点') +
        (finite(hit) ? ' · 首达 ' + day(hit) : ' · 收盘未达'), tone(deviation)]
    ]);
    text('截至 ' + current.path.at(-1)[0] + ' · ' + horizon + ' · ' + mode +
      '。阶段跌幅＝低点 / 峰值 − 1；反弹＝收盘 / 低点 − 1；修复＝（收盘 − 低点）/（峰值 − 低点）。');

    const head = title('上证主跌浪后，收回了多少跌幅？', choice + ' · D 为低点交易日 · 修复 50% 即半山腰');
    const end = aligned ? {value:day(n)} : picker(head, 'fmPath', '对照至', [...new Set([n, 60, 120, 250, 500])].sort((a,b) => a-b).map(day),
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
    if (!aligned) end.onchange = redraw;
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
      (aligned ? '同窗路径、首次回补和最高修复均截到 ' + day(n) + '。' :
        '固定历史事件的首次回补和最高修复另看各自已有收盘，最多到 D+500。') +
      '阶段峰谷为指定区间内跨日最大跌幅，事后识别，不是当日可知的买卖信号。低于 0% 表示再创新低，超过 100% 表示越过原高点。');
  }

  function indices(v, rows, showPoints, horizon, mode, through) {
    const {el, title, grid, text, pct, num} = v;
    const records = Object.values(rows).filter(p => usable(p, through)).sort((a,b) => b.recovered - a.recovered);
    const points = showPoints && records.every(p => [p.high,p.low,p.mid,p.last].every(x => finite(x) && x > 0));
    const reached = records.filter(p => p.recovered >= 50).length;
    title('多指数半山腰', horizon + ' · ' + mode + ' · ' + through);
    if (!records.length) { text('当前窗口内没有可核对的跨日峰谷。'); return; }
    text(reached + ' / ' + records.length + ' 个指数收盘已回到或超过峰谷中点。' +
      (points ? '汇总点位单位为指数点。' : '各指数独立归一化，阶段峰值＝100.00。') +
      '按修复比例排序，各自峰谷日不同。');
    const row = grid('指数峰谷和半山腰', ['指数','回补率','阶段高点','阶段低点','半山腰 / 首达','最新收盘',
      '相对中点偏离','至中点需涨','阶段跌幅','低点反弹'], v.root, 'fm-levels');
    for (const p of records) {
      const {normalized,gap,deviation,needed} = levels(p);
      const values = points ? [p.high,p.low,p.mid,p.last] : normalized;
      const hit = p.hits?.[1], first = Number.isInteger(hit) ? p.path[p.zero + hit]?.[0] : null;
      const cells = row([[p.label, day(elapsed(p))], pct(p.recovered), [num(values[0]),p.peak],
        [num(values[1]),p.bottom],[num(values[2]),first || '收盘未达'],[num(values[3]),p.path.at(-1)[0],'fm-blue'],
        [pct(deviation,true),gap > 0 ? '低于中点' : gap < 0 ? '高于中点' : '位于中点',tone(deviation)],
        [pct(needed),gap < 0 ? '回至中点 ' + pct(gap) : gap === 0 ? '已达中点' : '以最新为基数'],
        pct(p.drop),pct(p.rebound,true)], p.label === SH);
      const track = el('div', null, cells[1], 'fm-track');
      const bar = el('i', null, track, p.recovered >= 50 ? 'fm-over' : '');
      bar.style.width = Math.min(100, Math.max(0,p.recovered)) + '%';
    }
    text('半山腰＝高低点均值，首达指低点起首次收盘不低于中点。偏离＝最新收盘 / 中点 − 1；需涨＝中点 / 最新收盘 − 1，已达时为 0.00%。回补率条形竖线为 50%。');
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
    if (window.flowPaths?.(ctx,{v,indices,recovery,comparison})) return;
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
    const key = mode === '收盘' ? 'close' : 'range';
    const choices = ['120 交易日','250 交易日','500 交易日'];
    const ytd = model.ytd;
    if (ytd?.[key] && ytd.end === model.through && ytd.start?.slice(0,4) === model.through.slice(0,4))
      choices.unshift('年初至今');
    const choice = select('fmWindow','主跌窗口',choices,'250 交易日');
    const annual = choice === '年初至今';
    const rows = annual ? ytd[key] : model.windows?.[key]?.[choice.split(' ')[0]] || {};
    const horizon = annual ? choice + ' · ' + ytd.start + ' 起 · ' + ytd.sessions + ' 个交易日' : choice;
    const history = (model.history?.[key] || []).filter(p =>
      usable(p,model.through) && p.bottom !== rows[SH]?.bottom);
    const showPoints = !model.normalized && (model.pointBasis === 'index' || (privateView && data.audience !== 'public'));
    indices(v, rows, showPoints, horizon, mode, model.through);
    const group = model.matched?.[key]?.[annual ? 'ytd' : choice.split(' ')[0]];
    if (usable(rows[SH],model.through)) recovery(v,rows[SH],history,horizon,mode,
      group?.sessions === (annual ? ytd.sessions : Number(choice.split(' ')[0])) ? group : null,select);
    else v.text('截至 ' + model.through + '，当前窗口没有可核对的上证跨日主跌段。');
    comparison(v, model.comparison, until);
  };

  // Policy small multiples are independent of the host's original event chart.
  const radius = 105;
  const checkpoints = [0,5,20,60,105];
  // The original eleven in 参考看板核对.md stay fixed when other events are added.
  const primary = new Set(['2008-09-19','2015-07-06','2018-10-19','2022-03-16',
    '2023-10-23','2024-01-22','2024-02-06','2024-09-24','2025-04-07',
    '2026-11-02','2026-11-27']);
  function eventSource(e) {
    if (!/^https:\/\//i.test(e.url || '')) return null;
    let path;
    try { path = new URL(e.url).pathname; } catch { return null; }
    const validDay=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
    if (e.sourceOn && !validDay(e.sourceOn)) return null;
    if (e.sourceOn) return {
      day:e.sourceOn, label:e.sourceOn > e.day ? '回顾来源' : '公开来源', explicit:true
    };
    // A date in a government archive URL identifies the page, not the disclosure time.
    const stamp = path.match(/\/t(\d{4})(\d{2})(\d{2})_\d+\.s?html?$/i);
    const day = stamp ? stamp.slice(1).join('-') : null;
    return {day:validDay(day)?day:null, label:validDay(day) && day > e.day ? '回顾来源' : '公开来源'};
  }

  function eventPath(p, eventDay, through, until) {
    if (!p?.dates || eventDay > through || !Number.isInteger(p.zero) || p.zero < 1 || p.dates[p.zero] !== eventDay ||
        p.line?.length !== p.dates.length || p.line[p.zero - 1] !== 0) return null;
    // A duplicate or unordered trading date would shift every subsequent checkpoint.
    for(let i=0;i<p.dates.length;i++){
      const d=p.dates[i];
      if(d>through)break;
      if(!/^\d{4}-\d\d-\d\d$/.test(d)||!Number.isFinite(Date.parse(d))||
         new Date(d).toISOString().slice(0,10)!==d||(i&&d<=p.dates[i-1]))return null;
    }
    const values = [], dates = [];
    for (let j = -radius; j <= radius; j++) {
      const k = p.zero + j, d = p.dates[k];
      const known = d && d <= through;
      values.push(known && finite(p.line[k]) ? p.line[k] : null);
      dates.push(known ? d : null);
    }
    const first = values.findIndex(finite), end = values.findLastIndex(finite);
    // A dated but missing close, or a lagging feed, is not a future observation.
    const lastDue = dates.findLastIndex(Boolean);
    const pendingAfter = through === until && p.dates.at(-1) >= through ? lastDue : 2 * radius;
    return first < 0 ? null : {values, dates, first, end, lastDue, pendingAfter};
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
    const tail = Math.max(...paths.filter(Boolean).map(p => p.pendingAfter));
    if (tail < 2 * radius) {
      panel.append(svg('rect',{x:x(tail),y:9,width:344-x(tail),height:112,fill:'#f1f4f7'}));
      if (344-x(tail) > 48) panel.append(svg('text',{x:339,y:23,'text-anchor':'end'},'未到期'));
    }
    for (const value of [hi, 0, lo]) {
      panel.append(svg('line',{x1:36,x2:344,y1:y(value),y2:y(value),stroke:value ? '#e3eaf1' : '#a2b0c1'}));
      if (value || Math.min(hi,-lo)/(hi-lo) > .105) {
        panel.append(svg('text',{x:31,y:y(value)+3,'text-anchor':'end'},value + '%'));
      }
    }
    panel.append(svg('line',{x1:x(radius),x2:x(radius),y1:5,y2:123,stroke:copper,'stroke-dasharray':'4 2'}));
    for (const k of [20,60]) {
      panel.append(svg('line',{x1:x(radius+k),x2:x(radius+k),y1:9,y2:122,stroke:'#c3ced9','stroke-dasharray':'2 3'}));
    }
    for (const [i,anchor] of [[0,'start'],[radius,'middle'],[radius+20,'middle'],[radius+60,'middle'],[2*radius,'end']]) {
      panel.append(svg('text',{x:x(i),y:139,'text-anchor':anchor,class:i === radius ? 'fm-zero' : ''},offset(i-radius)));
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
      for (const k of j ? [0] : checkpoints) {
        const i = radius + k;
        if (finite(p.values[i])) panel.append(svg('circle',{cx:x(i),cy:y(p.values[i]),r:k ? 2.15 : 3,fill:color,stroke:'#fff'}));
      }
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
      status.textContent = offset(i-radius) + ' · ' + (i > tail ? '未到期' : !stamp && i > radius ? '待更新' :
        (stamp || '无观测') + '  ' + names.map((name,j) => name + ' ' + pct(paths[j]?.values[i],true)).join('  '));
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

  function policyStats(v,head,paths,focus,through,overlaps) {
    const {root,el,picker,pct,lead}=v;
    const modes=['固定样本','各期有效'];
    const at=(p,k)=>p.values[radius+k], stamp=(p,k)=>p.dates[radius+k];
    const validAt=(p,k)=>finite(at(p,k)) && at(p,k)>-100 && stamp(p,k) && stamp(p,k)<=through;
    const fixed=paths.filter(p=>checkpoints.every(k=>validAt(p,k)));
    const mode=picker(head,'fmPolicySample','样本口径',modes,fixed.length?modes[0]:modes[1]);
    const complete=paths.filter(p=>p.values.length===2*radius+1&&p.values.every(finite)).length;
    const summarize=values=>{
      const n=values.length, up=values.filter(x=>x>0).length, down=values.filter(x=>x<0).length;
      return {n,mid:median(values),breadth:n?up+' 涨 · '+down+' 跌 · '+(n-up-down)+' 平':'无有效样本'};
    };
    const summary=el('div',null,root,'fm-sample');
    const bar=el('div',null,root,'fm-pairbar');
    const periods=new Map(checkpoints.slice(1).map((end,i)=>[offset(checkpoints[i])+' 至 '+offset(end),[checkpoints[i],end]]));
    const period=picker(bar,'fmPolicyPair','配对区间',[...periods.keys()],'T+20 至 T+60');
    const result=el('div',null,bar,'fm-pair-result');
    const audit=el('details',null,root,'fm-pair-audit');
    const caption=el('summary',null,audit);
    const list=el('div',null,audit,'fm-pair-list');
    function pair() {
      const [a,b]=periods.get(period.value);
      const rows=[];
      for(const p of mode.value===modes[0]?fixed:paths) {
        if(!validAt(p,a)||!validAt(p,b)||stamp(p,a)>=stamp(p,b))continue;
        // Each path is a cumulative percentage relative to the same T-1 close.
        const rate=100*((100+at(p,b))/(100+at(p,a))-1);
        if(finite(rate))rows.push([stamp(p,0),stamp(p,a),stamp(p,b),rate]);
      }
      const s=summarize(rows.map(r=>r[3]));
      result.replaceChildren();
      el('strong',s.n?'区间中位数 '+pct(s.mid,true):'暂无完整配对',result,tone(s.mid));
      el('span',s.n?s.breadth+' / '+s.n+' 件':'不以其他期间替代',result);
      audit.hidden=!s.n;
      caption.textContent='逐事件核对 · '+focus+' · '+period.value+' · '+s.n+' 件';
      list.replaceChildren();
      for(const [day,start,end,rate] of rows.sort((x,y)=>y[0].localeCompare(x[0]))){
        const item=el('div',null,list);
        el('b','事件 '+day,item);
        el('span',start+' 至 '+end,item);
        el('strong',pct(rate,true),item,tone(rate));
      }
    }
    function draw() {
      const locked=mode.value===modes[0];
      const stats=checkpoints.map(k=>{
        const all=summarize(paths.filter(p=>validAt(p,k)).map(p=>at(p,k)));
        const common=summarize(fixed.map(p=>at(p,k)));
        return {k,main:locked?common:all,other:locked?all:common};
      });
      const end=stats.at(-1).main;
      summary.replaceChildren();
      lead((through?'行情截至 '+through:'行情待核验')+' · 固定 '+fixed.length+' / '+paths.length+' 件 · '+complete+' 个完整双边窗口',
        end.n?focus+'在 T+105 的中位涨跌为 '+pct(end.mid,true):'尚无可核对的 T+105 收盘',
        '固定样本须五个时点收盘齐全。'+(!locked?'各期有效样本数可不同。':'')+
        '事件重叠：'+overlaps+' 对观察窗口有交集。样本不独立，不能据此推断政策效果。',summary);
      const metrics=el('dl',null,summary,'fm-strip fm-checkpoints');
      for(const {k,main,other} of stats) {
        const d=el('div',null,metrics);
        el('dt',offset(k)+' 中位数',d);
        el('dd',main.n?pct(main.mid,true):'暂无',d,tone(main.mid));
        el('small',main.breadth+(main.n?' / '+main.n+' 有值':''),d);
        el('small',(locked?'各期':'固定')+' '+(other.n?pct(other.mid,true)+' · '+other.n+' 有值':'无样本'),d,'fm-other');
      }
      pair();
    }
    mode.onchange=draw;
    period.onchange=pair;
    draw();
    v.text('区间收益按同一事件两端收盘价逐件计算后取中位数，不是两个时点中位数之差。涨跌按未舍入值统计。');
  }

  window.flowPolicy = function(ctx) {
    const {data, val, select} = ctx, model = data.flowMarket;
    const v = view(ctx, 'fm-policy'), {el,root,title,text,pct,picker} = v;
    const until = cutoff(data.asof || model?.through,ctx.asOf);
    const pool = (data.stability || []).filter(e => e.day <= until);
    const groups = ['主组','补充组'];
    const groupOf = e => e.cohort || (primary.has(e.day) ? groups[0] : groups[1]);
    const available = groups.filter(name => pool.some(e => groupOf(e) === name));
    const scope = ctx.policyGroup || (available.length > 1 ? select('fmPolicyGroup','长窗样本',['全部',...available],'全部') : '全部');
    const events = available.filter(group => scope === '全部' || group === scope)
      .flatMap(group => pool.filter(e => groupOf(e) === group));
    const focus = val('rescueIndex',[CSI,SH],CSI), names = [focus, focus === CSI ? SH : CSI];
    const active = ctx.selectedEvent || val('rescueDate',events.map(e => e.day),events.at(-1)?.day);
    const head = title('稳市事件前后 105 个交易日', scope + ' · ' + events.length + ' 个事件 · ' + focus + ' 为主线');
    if (!events.length) { text('当前没有可核验的重点事件。'); return; }
    const axis = picker(head, 'fmPolicyAxis', '纵轴', ['统一刻度','逐图刻度'], '统一刻度');
    const through = model?.through && (!data.asof || model.through <= data.asof)
      ? cutoff(model.through, until) : null;
    const map = new Map((model?.policy || []).map(item => [item.day,item]));
    const samples = events.map(e => {
      const ref = eventSource(e), later = ref?.day ? ref.day > until : !!ctx.asOf || !!e.sourceOn;
      const event = later ? {day:e.day,cohort:e.cohort,kind:'仅看行情',title:'回看日尚无同期来源可核'} : e;
      return {e:event,ref,later,paths:names.map(name =>
        through ? eventPath(map.get(e.day)?.[name], e.day, through, until) : null)};
    });
    const main = samples.filter(r => !r.later && r.ref?.day).map(r => r.paths[0]).filter(Boolean);
    let overlaps = 0;
    for (const [i,a] of main.entries()) {
      for (const b of main.slice(i+1)) {
        if (a.dates[a.first] <= b.dates[b.end] && b.dates[b.first] <= a.dates[a.end]) overlaps++;
      }
    }
    policyStats(v,head,main,focus,through,overlaps);
    const legend = el('div',null,root,'fm-legend');
    names.forEach((name,j) => el('span',name,legend,j ? 'fm-second' : 'fm-first'));
    el('span','T 事件日',legend,'fm-event');
    el('span','0% 为 T 前一交易日收盘',legend);
    text('T 是事件交易日，主组为原始事件，补充组单列。链接日期来自网址，晚于 T 的材料标为回顾来源。报道时间未必是首次披露时间，不能将 T 日涨跌全部归因于公告。');
    if (ctx.asOf) text('回看基准 ' + until + ' · 事件为事后归组，不是当日已知清单。来源晚于回看日的事件仅留行情，不计入统计；未标日期不代表当时已披露。');
    const gallery = el('div',null,root,'fm-gallery');
    const common = bounds(samples.flatMap(r => r.paths));
    function draw() {
      gallery.replaceChildren();
      let section;
      for (const {e,paths,ref,later} of samples) {
        const group = groupOf(e);
        if (group !== section) {
          section = group;
          const subset = samples.filter(r => groupOf(r.e) === group);
          const mature = subset.filter(r => !r.later && r.ref?.day && finite(r.paths[0]?.values[2*radius])).length;
          const heading = el('div',null,gallery,'fm-group');
          el('strong',group + ' · ' + subset.length + ' 个事件',heading);
          el('span',focus + ' · T+105 有效 ' + mature + ' 个',heading);
        }
        const item = el('article',null,gallery,'fm-case' + (active === e.day ? ' fm-active' : ''));
        const top = el('header',null,item);
        el('time',e.day,top).dateTime = e.day;
        el('span',e.kind,top);
        if (ref && !later && (!ctx.asOf || ref.day)) {
          const source = el('a',ref.label,top);
          source.href = e.url;
          source.target = '_blank';
          source.rel = 'noopener noreferrer';
          source.setAttribute('aria-label',e.day + ' 事件' + ref.label);
        }
        el('h4',e.title,item);
        el('p',later ? '事后归组 · 不计入样本统计' : ref?.day ? (ref.explicit?'来源日期 ':'链接日期 ') + ref.day +
          (e.sourceClock ? ' '+e.sourceClock : '') + (ref.day > e.day ? ' · 事后资料' : '') : '链接未标明日期',item,'fm-source');
        if (paths.some(Boolean)) {
          mini(v,item,paths,names,axis.value === '统一刻度' ? common : bounds(paths),e);
        } else {
          text('缺少可核验的事件窗口，保留原事件信息。',item);
        }
        const p = paths[0], strip = el('div',null,item,'fm-outcomes');
        for (const k of checkpoints) {
          const i = radius+k, value = p?.values[i], stamp = p?.dates[i];
          const absent = !p ? '待核验' : i > p.pendingAfter ? '未到期' : i > p.lastDue ? '待更新' : '缺观测';
          const col = el('div',null,strip);
          el('span',offset(k),col);
          el('b',finite(value) ? pct(value,true) : absent,col,tone(value));
          if (stamp) {
            const date = el('time',stamp.slice(2).replaceAll('-','/'),col);
            date.dateTime = date.title = stamp;
          }
        }
        text(focus + (p ? ' · ' + offset(p.first-radius) + ' 至 ' + offset(p.end-radius) +
          ' · 截至 ' + p.dates[p.end] : ' · 暂无可核验路径'), item);
        if (e.fact && (!ctx.asOf || ref?.day) && active !== e.day) el('p',e.fact,item,'fm-fact');
      }
    }
    axis.onchange = draw;
    draw();
  };
  window.flowPolicy.source = eventSource;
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
// [code, cumulative yuan, latest-minute yuan, quote vs previous close, bins].
// With no trade in the last minute, this payload does not identify the last execution price.
function tradeStats(rows){
  const day=rows.filter(r=>r[1]>0),minute=day.filter(r=>r[2]>0);
  const mean=rs=>avg(rs.map(r=>r[3]));
  return {n:rows.length,day:day.length,minute:minute.length,quote:mean(rows),quoteUp:rows.filter(r=>r[3]>0).length,dayQuote:mean(day),
    last:mean(minute),up:minute.filter(r=>r[3]>0).length,down:minute.filter(r=>r[3]<0).length};
}
const coverage=(n,size)=>n+' / '+size+' 只';
const tradeMove=r=>r[1]>0&&r[2]>0?r[3]:null;
function checked(j,clock,codes) {
  const n=j?.amount?.length;
  const percent=v=>valid(v)&&Math.abs(v)<100;
  if(!n||'summary' in j||n>clock.length||clock[n-1]!==j.time||!/^\d{4}-\d{2}-\d{2}$/.test(j.day)||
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

function showStyles(target,data,day,knownBy,calendar){
    const products=data.products,codes=Object.keys(products).sort();
    const offset=target.querySelector('.fa-scroll')?.scrollLeft;
    const receipts=window.ETF_BOARDS_DATA.receiptDays?.active;
    const visible=d=>!knownBy||(d<=receipts?.[d]&&receipts[d]<=knownBy);
    const through=Object.keys(data.styles).filter(d=>d<=day&&visible(d)).sort().at(-1);
    const ds=calendar.filter(d=>d<=through).slice(-20);
    if(!ds.length){target.textContent='截至观察日尚无完整风格申赎回执。';return}
    const group=['均衡','价值','红利','质量','成长','合计'];
    const view=group.map(style=>{
      const idx=codes.map((k,i)=>style==='合计'||products[k][1]===style?i:-1).filter(i=>i>=0);
      const a=ds.map(d=>(visible(d)&&data.styles[d]?.[style])||[null,null]);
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
(window.flowTapeInputs??={}).active={base,checked};
window.flowActive=({data,root,esc,selectedDate,onDay,knownBy,observationDay})=>{
  if(!data?.calendar?.length||!Array.isArray(data.tapes))return;
  const out=document.createElement('section');
  out.className='fa-tape';root.append(out);
  const {products,calendar,clock}=data,codes=Object.keys(products).sort();
  // Observation controls the trading window. The receipt cutoff never follows this selector.
  const bound=selectedDate(),pin=observationDay||bound,stamps=window.ETF_BOARDS_DATA.receiptDays?.activeMinute;
  out.classList.toggle('fa-pinned',!!pin);
  const choices=calendar.filter(d=>!bound||d<=bound);
  const revised=data.tapes.filter(t=>(!bound||t.day<=bound)&&calendar.includes(t.day)&&
    !data.gaps?.includes(t.day)&&t.time==='15:00'&&t.amount?.length===clock.length&&
    /^\d{4}-\d\d-\d\d$/.test(stamps?.[t.day])&&valid(Date.parse(stamps[t.day]))&&
    t.day<=stamps[t.day]&&(!knownBy||stamps[t.day]<=knownBy));
  const staticDays=new Map(revised.map(j=>[j.day,checked(j,clock,codes)]));
  const lastStatic=revised.at(-1);
  let day=pin?choices.findLast(d=>d<=pin):lastStatic?.day;
  const picker='<label>观察日<select aria-label="主动ETF交易日"></select></label>';
  function tradingDays(select,selected,extra){
    const ds=choices.slice().reverse();
    if(extra&&extra>ds[0])ds.unshift(extra);
    options(select,[['latest',bound?'截止内最新':'最新'],...ds.map(d=>[d,d])],selected || 'latest');
  }
  if(!day||!staticDays.has(day)){
    out.innerHTML='<div class="fa-head"><h3>主动 ETF 成交分时</h3><div class="fa-tools">'+picker+
      '</div></div><p class="fa-note fa-gap"></p><div class="fa-styles"></div>';
    const pick=out.querySelector('select');
    tradingDays(pick,day);
    pick.onchange=()=>onDay?.(pick.value==='latest'?null:pick.value);
    out.querySelector('.fa-gap').textContent=knownBy?
      '截至 '+knownBy+(day&&day!==knownBy?'，观察日 '+day:'')+' 尚无当时可用的完整分时。后来补录的成交仅用于事后复盘。':
      (pin||'当前')+' 尚无完整分时，不用其他交易日替代。';
    showStyles(out.querySelector('.fa-styles'),data,pin||choices.at(-1),knownBy,calendar);
    return;
  }
  out.innerHTML='<div class="fa-head"><h3>主动 ETF 成交分时</h3><div class="fa-tools">'+
    picker+
    '<label>对照<select aria-label="主动ETF累计对照"></select></label>'+
    '<button type="button" class="fa-refresh"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-activity"></use></svg>立即刷新</button>'+
    '<button type="button" class="fa-auto">暂停自动</button></div></div>'+
    '<div class="fa-state" role="status"></div><div class="fa-numbers"></div><p class="fa-note fa-dual"></p><div class="fa-coverage"></div>'+
    '<div class="fa-plot" role="img" aria-label="主动ETF分钟成交与上证综指涨跌、累计成交对比"></div>'+
    '<p class="fa-note fa-description"></p><div class="fa-pace"></div><div class="fa-rank"></div><div class="fa-styles"></div>';
  const $=s=>out.querySelector(s);
  const [pick,ref]=out.querySelectorAll('select');
  const box=$('.fa-plot'),graph=echarts.init(box,null,{renderer:'canvas'});
  const strength=document.createElement('div');
  $('.fa-description').after(strength);
  const status=$('.fa-state'),auto=$('.fa-auto'),button=$('.fa-refresh');
  let stopped=false,busy=false,manual=!!pin,pause=false,ctrl=null,live=null,mode='mean';
  let order=1,desc=true;
  const active=()=>live?.day===day&&day>lastStatic.day?live:staticDays.get(day);
  let point;
  const pulse=window.flowActivePulse?.({before:$('.fa-pace'),data,asOf:pin,knownBy,stamps,
    onPoint:p=>{if(!stopped&&p.day===day){point=p;drawPoint()}}});
  function observation(){
    const x=active();
    if(!point||point.day!==day||point.time===x.time)return x;
    // The tape only quotes its endpoint; five-minute bars cannot reconstruct earlier quotes.
    return {day,time:point.time,amount:x.amount.slice(0,point.end+1),pct:x.pct.slice(0,point.end+1),rows:null};
  }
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
    const time=observation().time;
    status.dataset.asof='分时 '+day+' '+time;
    const stamp=document.getElementById('stamp');
    if(stamp&&!pin&&out.isConnected)stamp.textContent=status.dataset.asof;
    if(!text&&!manual&&!recent&&now.slice(11,16)>='09:31'&&new Date(now.slice(0,10)+'T00:00Z').getUTCDay()%6)
      text='今日暂未收到完整快照';
    const receipt=stamps?.[day];
    const received=receipt>day?' · 分时 '+esc(receipt)+' 可知':'';
    const basis=knownBy?' · 知悉截止 '+knownBy:pin?' · 事后复算':'';
    status.innerHTML='<strong>'+day+' '+time+(time!==x.time?' · 回看，快照至 '+x.time:'')+' · '+flag+'</strong>'+basis+received+'　'+codes.length+' 只 · 与宽基样本分开统计'+
       (text?'　'+esc(text):'')+(busy?'　正在核对':'');
    auto.disabled=manual;auto.textContent=manual?'回看中':pause?'恢复自动':'暂停自动';
    button.disabled=busy||!!pin;button.title=pin?'固定观察日不读取最新成交':'检查最新完整分钟';
  }
  function chart(){
    const x=observation(),past=prev().slice(-20),mean=past.length===20;
    const chosen=mode==='mean'?null:staticDays.get(mode);
    const refValues=chosen?chosen.amount:mean?clock.map((_,i)=>avg(past.map(t=>t.amount[i]))):null;
    const label=chosen?chosen.day:'前20日均值',m=x.amount.length;
    const total=sum(x.amount)/1e8,baseValue=refValues?sum(refValues.slice(0,m))/1e8:null;
    const diff=rate(total,baseValue),top=x.rows?.reduce((a,b)=>a[1]>=b[1]?a:b);
    const name=top?products[top[0]][0].replace('主动ETF',' · '):'';
    const compare=(text,amount)=>text+' '+(valid(amount)?fmt(amount)+' 亿（'+ratio(rate(total,amount))+'）':'—');
    const at=t=>sum(t.amount.slice(0,m))/1e8;
    $('.fa-dual').textContent=day+' '+x.time+' · '+compare(past.length?'前日 '+past.at(-1).day:'前日',past.length?at(past.at(-1)):null)+
      ' · '+compare('前20日同刻均值',mean?avg(past.map(at)):null);
    $('.fa-numbers').innerHTML=[
      ['累计成交（亿元）',fmt(total),'单分钟 '+fmt(x.amount.at(-1)/1e4)+' 万元'],
      ['较'+label+'同时刻',ratio(diff),baseValue===null?'前序完整日 '+past.length+' / 20':fmt(baseValue)+' 亿元',sign(diff)],
      ['成交居首',top?.[1]>0?esc(name):'—',top?.[1]>0?fmt(top[1]/1e8)+' 亿元 · 占 '+(total?fmt(top[1]/1e6/total)+'%':'—'):top?'尚无成交':'无逐只快照','fa-short'],
      ['上证综指',ratio(x.pct.at(-1)),'相对前收',sign(x.pct.at(-1))]
    ].map(([k,v,n,cl])=>'<div><span>'+k+'</span><b class="'+(cl||'')+'">'+v+'</b><small>'+n+'</small></div>').join('');
    const t=x.rows&&tradeStats(x.rows);
    $('.fa-coverage').innerHTML=!t?'':[
      ['全样本报价等权',t.quote,t.n+' 只，含未成交报价'],
      ['日内已交易报价等权',t.dayQuote,coverage(t.day,t.n)+'（'+fmt(100*t.day/t.n)+'%）'],
      ['本分钟成交等权',t.last,coverage(t.minute,t.n)+'（'+fmt(100*t.minute/t.n)+'%）'],
      ['本分钟成交涨跌',null,t.minute?t.up+' 涨 / '+t.down+' 跌 / '+(t.minute-t.up-t.down)+' 平':'无成交样本']
    ].map(([key,v,hint],i)=>'<div><span>'+key+'</span><b class="'+sign(v)+'">'+
      (i===3?hint:ratio(v))+'</b>'+(i===3?'':'<small>'+hint+'</small>')+'</div>').join('');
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
    $('.fa-description').textContent=(t?'涨跌均较各自昨收。日内已交易按累计成交额大于零筛选，仍取当前报价；本分钟成交等权只取该分钟有成交的基金。':'所选时点无完整逐只快照，报价和单只成交留空。')+'成交额不是净流入。'+
       (refValues?'对照日显示完整路径，差幅只取截至 '+x.time+' 的累计值。':'尚无连续 20 个已核交易日，均线留空。')+
       (day>lastStatic.day?' 盘中排名未经收盘日线复核。':' 已逐只对账日线。');
  }
  function pace(){
    if(!data.styleTurn)return;
    const x=observation(),m=x.amount.length-1,sumAll=sum(x.amount),history=prev().slice(-20);
    const priorDay=history.at(-1)?.day,custom=mode!=='mean'&&mode!==priorDay;
    const label=mode==='mean'?'前20日均值':mode;
    const groups=[...new Set(codes.map(k=>products[k][1]))];
    const values=groups.map(name=>{
      const rows=x.rows?.filter(r=>products[r[0]][1]===name),g=point?.groups[name];
      const total=g?g.total:rows?sum(rows.map(r=>r[1])):null;
      const last=rows?sum(rows.map(r=>r[2])):g?.last;
      const selected=custom&&staticDays.has(mode)?data.styleTurn[mode]?.[name]:null;
      return {name,total,last,prior:g?.prior,mean:g?.mean,
        ref:list(selected,clock.length,money)?selected[m]:null,
        share:sumAll&&valid(total)?100*total/sumAll:null,trades:rows?tradeStats(rows):null};
    }).sort((a,b)=>(b.total??-1)-(a.total??-1));
    const comparison=(g,base)=>{
      if(!valid(base))return '<td>—</td>';
      const delta=rate(g.total,base);
      return '<td class="'+sign(delta)+'">'+ratio(delta)+'<small>'+fmt(base/1e4)+' 万</small></td>';
    };
    const quote=t=>!t?'<td>—</td>'.repeat(4):
      '<td class="'+sign(t.quote)+'">'+ratio(t.quote)+'<small>报价涨 '+t.quoteUp+' / '+t.n+'</small></td>'+
      [[t.dayQuote,t.day],[t.last,t.minute]].map(([v,n])=>'<td class="'+sign(v)+'">'+ratio(v)+
        '<small>'+coverage(n,t.n)+'</small></td>').join('')+'<td>'+(t.minute?t.up+' / '+t.minute:'—')+'</td>';
    const prior=$('.fa-pace .fa-scroll')?.scrollLeft||0;
    $('.fa-pace').innerHTML=header('风格成交对照',day+' '+x.time+' · 主图对照 '+label)+
      '<div class="fa-scroll"><table><thead><tr><th>风格</th><th>累计（万）</th><th>成交占比</th>'+
       '<th>较前日</th><th>较20日均</th>'+(custom?'<th>较 '+mode+'</th>':'')+'<th>本分钟（万）</th><th>全样本报价</th>'+
      '<th>已交易报价</th><th>本分钟成交</th><th>上涨 / 本分钟成交</th></tr></thead><tbody>'+values.map(g=>
        '<tr><th>'+esc(g.name)+'</th><td><b>'+(valid(g.total)?fmt(g.total/1e4):'—')+'</b></td>'+
        '<td><span class="fa-pct"><i style="width:'+Math.min(g.share||0,100)+'%"></i>'+
        '<span>'+(valid(g.share)?fmt(g.share)+'%':'—')+'</span></span></td>'+
        comparison(g,g.prior)+comparison(g,g.mean)+(custom?comparison(g,g.ref):'')+
        '<td>'+(valid(g.last)?fmt(g.last/1e4):'—')+'</td>'+quote(g.trades)+'</tr>').join('')+'</tbody></table></div>'+
      '<p class="fa-note">下行为同刻累计基准，前日 '+(priorDay||'未核')+'。'+
        (history.length<20?'连续历史未满20日，均值留空。':'')+'涨跌按各风格内等权，单只风格仅代表该产品。</p>';
    $('.fa-pace .fa-scroll').scrollLeft=prior;
  }
  function ranking(){
    const x=observation(),past=prev(),total=sum(x.amount);
    const rows=(x.rows||codes.map(k=>[k])).map(([code,amt,last,move,spark],i)=>{
      const history=past.map(t=>t.rows[i][1]/1e8);
      return [code,valid(amt)?amt/1e8:null,total&&valid(amt)?amt*100/total:null,valid(last)?last/1e4:null,x.rows?tradeMove(x.rows[i]):null,spark,history.at(-1),history.at(-2),
         history.length>=20?avg(history.slice(-20)):null,move];
    });
    const titles=['基金 / 代码','累计（亿）','占比','最新分钟（万）','本分钟成交涨跌','日内成交分布','前1日（亿）','前2日（亿）','前20日均（亿）','报价涨跌'];
    const columns=[0,1,2,3,4,9,5,6,7,8];
    rows.sort((a,b)=>{
      const u=a[order],v=b[order];
      if(u==null||v==null)return (u==null)-(v==null);
      return (desc?-1:1)*(order===0?u.localeCompare(v):u-v)||a[0].localeCompare(b[0]);
    });
    const board=$('.fa-rank'),offset=board.querySelector('.fa-scroll')?.scrollLeft||0;
    board.innerHTML=header('单只成交排名',day+' '+x.time+(x.rows?' · 本分钟成交 '+coverage(tradeStats(x.rows).minute,codes.length):' · 无逐只快照，仅列历史'))+
       '<div class="fa-scroll"><table><thead><tr>'+columns.map(i=>i===5?'<th>'+titles[i]+'</th>':
        '<th aria-sort="'+(order===i?(desc?'descending':'ascending'):'none')+'"><button type="button" data-i="'+i+'">'+titles[i]+
          (order===i?(desc?' ↓':' ↑'):'')+'</button></th>').join('')+'</tr></thead><tbody>'+
       rows.map(([k,a,p,l,r,b,u,v,m,q])=>'<tr><th>'+esc(products[k][0])+'<small>'+k+' · '+products[k][1]+'</small></th>'+
        '<td><b>'+fmt(a)+'</b></td><td>'+(valid(p)?fmt(p)+'%':'—')+'</td><td>'+fmt(l)+'</td><td class="'+sign(r)+'">'+
        (!x.rows?'—':valid(r)?ratio(r):'<small>'+(a>0?'本分钟无成交':'日内未成交')+'</small>')+'</td><td class="fa-quote">'+ratio(q)+
        '</td><td>'+(b?bars(b,x.amount.length):'—')+'</td><td>'+fmt(u)+'</td><td>'+fmt(v)+'</td><td>'+fmt(m)+'</td></tr>').join('')+
        '</tbody></table></div><p class="fa-note">日内分布为各基金每 5 个交易分钟的成交额，按各自峰值缩放。历史列是前几个交易日的全天成交，近 20 日均值不含观察日。</p>';
    board.querySelector('.fa-scroll').scrollLeft=offset;
  }
  $('.fa-rank').onclick=e=>{
    const button=e.target.closest('button[data-i]');if(!button)return;
    const next=Number(button.dataset.i);desc=next===order?!desc:next!==0;order=next;ranking();
    $('.fa-rank button[data-i="'+order+'"]').focus({preventScroll:true});
  };
  function drawPoint(){
    state();chart();pace();ranking();
    const x=observation(),past=prev().slice(-20);
    const values=x.amount.map(v=>v/1e4);
    let cumulative=0;
    const mean=past.length===20?values.map((_,i)=>cumulative+=avg(past.map(p=>p.amount[i]))/1e4):null;
    window.etfPulse?.render(strength,clock.slice(0,values.length),values,mean,
                            {label:'主动 ETF · '+codes.length+' 只',unit:'万元'});
  }
  function paint(){
    tradingDays(pick,manual?day:'latest',live?.day);
    const history=prev().slice().reverse();
    const full=history.length>=20;
    if(!history.some(h=>h.day===mode))mode=full?'mean':history[0]?.day||'mean';
    const choices=full?[['mean','前20日均值']]:history.length?[]:[['mean','暂无前期']];
    options(ref,[...choices,...history.map((h,i)=>[h.day,(i?'':'前一日 · ')+h.day])],mode);
    ref.disabled=!history.length;
    point=pulse?.update(active());
    drawPoint();
    showStyles($('.fa-styles'),data,manual&&pin?pin:day,knownBy,dates());
  }
  async function refresh(force=false){
    if(stopped||busy||pin||knownBy||document.hidden||(!force&&(manual||pause)))return;
    const now=shanghai(),today=now.slice(0,10);
    const cutoff=shanghai(Date.now()-(force?60000:75000)).slice(11,16);
    const end=clock.findLast(t=>t<=cutoff);
    const weekday=new Date(today+'T00:00Z').getUTCDay()%6!==0;
    if(!force&&lastStatic.day>=today)return;
    if(!mayRead(now,end,live?.day===today?live.time:null,force))return;
    busy=true;ctrl=new AbortController();state();
    const timeout=setTimeout(()=>ctrl?.abort(),10000);
    const read=async path=>{
      const version=path==='active.json'?'?at='+today.replaceAll('-','')+(end||'open').replace(':',''):'';
      const r=await fetch(mayRead.url(base+path+version),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});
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
      if(weekday&&end&&now.slice(11,16)<'15:40')try{t=await read('actives/'+today.replaceAll('-','')+'/'+end.replace(':','')+'.json')}catch{}
      if(!t)t=await read('active.json');
      if(!stopped&&(!pause||force)&&t.day+' '+t.time<=shanghai(Date.now()-60000).slice(0,16)&&t.day>lastStatic.day&&
         (!live||t.day+' '+t.time>live.day+' '+live.time)){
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
  const mayRead=window.ETFBoards.tapeReader();
  const watch=()=>refresh();
  const observer=new ResizeObserver(()=>{if(!stopped){graph.resize();chart()}});
  observer.observe(box);
  paint();watch();
  const stopClock=pin?()=>{}:window.ETFBoards.watchMinute(watch);
  return ()=>{stopped=true;stopClock();observer.disconnect();ctrl?.abort();pulse?.destroy();graph.dispose()};
};
})();

;
/* Legacy v1 has only quotes. The optional trade block is aggregated before distribution. */
(() => {
'use strict';
const base='https://raw.githubusercontent.com/telltellfish/telltellfish.github.io/refs/heads/codex/etf-theme-minute/';
const names=['芯片','半导体设备','光模块/CPO','传媒','机器人','商业航天/卫星','创新药','军工','白酒','农林牧渔','高股息红利','油气','煤炭'];
const fmt=new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const valid=Number.isFinite,num=x=>valid(x)?fmt.format(Math.abs(x)<.005?0:x):'—';
const pct=x=>valid(x)?(x>=.005?'+':'')+num(x)+'%':'—';
const yi=x=>valid(x)?num(x/1e8):'—',change=(x,z)=>valid(x)&&valid(z)&&z>0?(x/z-1)*100:null;
const cash=v=>Number.isSafeInteger(v)&&v>=0&&v<1e14;
const stamp=(date=Date.now())=>new Date(date).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'});
const total=vs=>vs.reduce((a,b)=>a+b,0);
const cum=vs=>{let x=0;return vs.map(y=>(x+=y)/1e8)};
const same=(a,b)=>a.length===b.length&&a.every((e,i)=>e===b[i]);
const tick=x=>x>=.005?'topic-positive':x<=-.005?'topic-negative':'';
function inspect(x,clock){
  const p=x?.pool, n=clock.indexOf(x?.time)+1;
  const key=/^\d{4}-\d\d-\d\d$/;
  if(x?.version!==1||'summary' in x||!n||!key.test(x.day)||!p||!key.test(p.report)||p.report>p.knownOn||
     !key.test(p.universe)||p.universe>x.day||!Array.isArray(x.sessions)||x.sessions.length!==20||
     !x.sessions.every((t,i)=>key.test(t)&&t<x.day&&(!i||t>x.sessions[i-1]))||
     ![p.mappedOn,p.lofOn,p.knownOn].every(v=>key.test(v)&&v<=stamp().slice(0,10))||
     Object.keys(x.series).length!==names.length||Object.keys(p.groups).length!==names.length)throw Error('主题版本不符');
  const used=new Set(),hasTrades=Object.hasOwn(x.series[names[0]],'trade');
  for(const g of names){
    const r=x.series[g],codes=p.groups[g];
    if(!r||!Array.isArray(codes)||codes.length<2||codes.length>350||new Set(codes).size!==codes.length||
      !Array.isArray(r.amount)||r.amount.length!==n||!r.amount.every(cash)||!cash(r.total)||
      Math.abs(total(r.amount)-r.total)>(n+1)/2||!Array.isArray(r.pct)||r.pct.length!==n||
      !r.pct.every(v=>valid(v)&&Math.abs(v)<100)||!Array.isArray(r.history)||r.history.length!==3||
      !r.history.every(([size,v,z])=>Number.isInteger(size)&&size>=0&&size<=codes.length&&
       (size<2?v===null&&z===null:cash(v)&&cash(z)&&v<=r.total&&(size<codes.length||v===r.total)))||
      ![r.up,r.down,r.etfs].every(v=>Number.isInteger(v)&&v>=0&&v<=codes.length)||r.up+r.down>codes.length)
      throw Error('主题成交未对平');
    if(Object.hasOwn(r,'trade')!==hasTrades||hasTrades&&!validTrade(r.trade,r,codes.length))
      throw Error('主题已成交覆盖或等权不符');
    let etfs=0;
    for(const code of codes){
      const m=p.roster[code];
      if(!/^\d{6}\.(SH|SZ)$/.test(code)||!Array.isArray(m)||m.length!==7||
         !['ETF','LOF'].includes(m[1])||!key.test(m[3])||m[3]>x.day||
         ![m[0],m[2]].every(s=>typeof s==='string'&&s.length<=70)||
         !m.slice(4).every(v=>Number.isInteger(v)&&v>=0&&v<=10)||
         g==='光模块/CPO'&&m[4]<5||g==='白酒'&&m[5]<5)throw Error('主题成员不符');
      used.add(code);if(m[1]==='ETF')etfs++;
    }
    if(r.etfs!==etfs)throw Error('主题样本不齐');
  }
  if(used.size!==Object.keys(p.roster).length)throw Error('主题名单不符');
  return x;
}
function sameTime(book,prior,g){
  if(!prior||book.sessions.at(-1)!==prior.day||!same(book.pool.groups[g],prior.pool.groups[g]))return null;
  const r=prior.series[g],n=book.series[g].amount.length;
  return r.amount.length>=n?total(r.amount.slice(0,n)):null;
}
function validTrade(t,r,size){
  const count=(x,n)=>Number.isInteger(x)&&x>=0&&x<=n;
  const move=(x,n)=>n?valid(x)&&Math.abs(x)<100:x===null;
  const n=r.amount.length;
  if(!t||!same(Object.keys(t).sort(),['counts','down','minute','minutePct','pct','up'])||
     !Array.isArray(t.counts)||t.counts.length!==n||!Array.isArray(t.pct)||t.pct.length!==n||
     !t.counts.every((c,i)=>count(c,size)&&(!i||c>=t.counts[i-1])&&move(t.pct[i],c)&&(c||!r.amount[i])))return false;
  const k=t.counts.at(-1);
  return count(t.up,k)&&count(t.down,k-t.up)&&count(t.minute,k)&&move(t.minutePct,t.minute)&&
    t.minute>=k-(t.counts.at(-2)??0)&&(k>0||!r.total)&&
    (t.minute>0||!r.amount.at(-1)&&(n===1||t.pct.at(-1)===t.pct.at(-2)))&&
    (t.minute!==k||t.minutePct===t.pct.at(-1));
}
function continues(before,next){
  if(before.day!==next.day)return next.day>before.day;
  if(before.time>=next.time||!same(before.sessions,next.sessions))return false;
  const prefix=(a,b,fields)=>fields.every(k=>a[k].every((v,i)=>b[k][i]===v));
  return names.every(g=>{
    const prev=before.series[g],fresh=next.series[g];
    return same(before.pool.groups[g],next.pool.groups[g])&&prefix(prev,fresh,['amount','pct'])&&
      (!prev.trade||fresh.trade&&prefix(prev.trade,fresh.trade,['counts','pct']));
  });
}
function minuteTip(items,clock,row,size){
  const i=items[0]?.dataIndex;
  if(!Number.isInteger(i)||i<0||i>=row.amount.length)return '';
  const lines=[clock[i]];
  for(const item of items){
    const label=['分钟成交','全样本报价','已成交等权'][item.seriesIndex];
    if(label)lines.push((item.marker||'')+label+'  '+(item.seriesIndex?pct(item.value):num(item.value)+' 亿元'));
  }
  if(row.trade){
    const count=row.trade.counts[i];
    lines.push('已成交覆盖  '+count+' / '+size+' 只（'+num(100*count/size)+'%）');
  }
  return lines.join('\n');
}
function referenceAt(book,history,profiles,g,size){
  const dates=book.sessions.slice(-size),prior=dates.map(d=>history.find(r=>r.day===d));
  if(dates.length!==size||prior.some(r=>!r||r.series[g].amount.length!==241))return null;
  const keys=pool=>pool.groups[g].filter(k=>pool.roster[k][3]<=dates[0]).sort();
  const codes=keys(book.pool),n=codes.length,whole=n===book.pool.groups[g].length;
  if(n<2||prior.some(r=>!same(keys(r.pool),codes)))return null;
  const [matched,value,basis]=book.series[g].history[size===5?1:2];
  if(matched!==n||!cash(value)||!cash(basis))return null;
  const complete=prior.every(t=>t.pool.groups[g].length===n);
  let curve;
  if(complete){
    curve=prior[0].series[g].amount.map((_,i)=>total(prior.map(t=>t.series[g].amount[i]))/size);
  }else{
    const anchor=profiles?.[dates.at(-1)]?.[size],row=anchor?.groups?.[g];
    if(!row||!same(anchor.days,dates)||!same(row.codes,codes)||Math.abs(basis-row.daily)>2||
        !Array.isArray(row.mean)||row.mean.length!==241||!row.mean.every(cash))return null;
    curve=row.mean;
  }
  if(Math.abs(total(curve)-basis)>Math.max(130,basis*.00005))return null;
  const avg=total(curve.slice(0,book.series[g].amount.length));
  return {curve,n,whole,value,avg,delta:change(value,avg)};
}
function compLabel(ref){
  return ref&&valid(ref.delta)?pct(ref.delta)+(ref.whole?'':' · '+ref.n+'只'):'—';
}
function rolling(book,g,len){
  const [size,current,before]=book.series[g].history[len];
  if(!before||!valid(current))return '—';
  return num(100*current/before)+'%'+(size===book.pool.groups[g].length?'':' · '+size+'只');
}
function window15(row,clock){
  let best=null;
  for(let i=15;i<row.amount.length;i++){
    if(i>=121&&i-14<121)continue;
    const v=total(row.amount.slice(i-14,i+1));
    if(best===null||best.value<v)best={value:v,period:clock[i-14]+'–'+clock[i]};
  }
  return best;
}
(window.flowTapeInputs??={}).theme={base,inspect,referenceAt,continues,names};
window.flowTopics=({body,toolbar,data,el,opts,lib,asOf,onDay})=>{
  const clock=data.clock,history=data.topicTapes.map(x=>inspect(x,clock));
  const closed=history.at(-1);
  let current=asOf?history.findLast(x=>x.day<=asOf):closed;
  if(!current){
    el('p','首个对账完成的跨指数主题分时为 '+history[0].day+'，当前回看日没有可用快照。',body,'etfb-note');
    const back=el('button','查看最新',toolbar);back.onclick=()=>onDay?.(null);
    return;
  }
  const linked=names.find(g=>location.hash==='#boards/theme/'+encodeURIComponent(g));
  let focus=names.includes(opts.topic)?opts.topic:linked||'芯片',pending=false,closedView=false,ctrl=null;
  const label=el('label','交易日',toolbar),sessions=el('select',null,label);
  sessions.setAttribute('aria-label','主题交易日');
  sessions.add(new Option('最新','latest'));
  for(const t of [...history].reverse())sessions.add(new Option(t.day,t.day));
  sessions.value=asOf?current.day:'latest';
  sessions.onchange=()=>onDay?.(sessions.value==='latest'?null:sessions.value);
  const refresh=el('button',asOf?'返回最新':'立即刷新',toolbar,'topics-fetch');
  const pause=el('button','暂停自动',toolbar,'topics-auto');
  toolbar.classList.add('topic-controls');
  if(!asOf)refresh.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-activity"></use></svg>');
  pause.hidden=!!asOf;
  const out=el('div',null,body,'topic-view');
  const supplement=window.topicSubset?.({data,body:out,el,lib,asOf,current});
  const status=el('div',null,out,'topic-status');
  status.setAttribute('role','status');
  const settlement=el('div',null,out,'topic-settlement');
  const ribbon=el('div',null,out,'topic-info');
  const grid=el('div',null,out,'topic-matrix');
  const title=el('div',null,out,'topic-head');
  const heading=el('h3',null,title),subtitle=el('span',null,title);
  const kpis=el('div',null,out,'fa-numbers');
  const coverage=el('div',null,out,'topic-coverage');
  const compareText=el('p',null,out,'topic-reference');
  const benchmark=(g,size)=>referenceAt(current,history,data.topicProfiles,g,size);
  const nodes=['分钟成交额、全样本报价与已成交等权涨跌','累计成交额与上日对照'].map(t=>{
    const node=el('div',null,out,'etfb-chart topic-graph');node.setAttribute('role','img');node.setAttribute('aria-label',t);
    return node;
  });
  const charts=nodes.map(node=>lib?.init(node));
  const commentary=el('p',null,out,'etfb-note');
  const strength=el('div',null,out);
  el('h3','13 组主题成交对照',out);
  const outer=el('div',null,out,'etfb-table'),table=el('table',null,outer,'topic-table');
  const header=el('tr',null,el('thead',null,table)),rows=el('tbody',null,table);
  const filters=el('div',null,out,'topic-head');
  const listTitle=el('h3',null,filters),search=el('input',null,filters);
  search.placeholder='基金名称、代码或基准';search.type='search';search.setAttribute('aria-label','筛选主题成分');
  const members=el('div',null,out,'topic-members');
  const note=el('p',null,out,'etfb-note');
  let order=1,desc=true,previous=null,live=null;
  const cards=new Map();
  const labels=['主题','成交（亿）','较上日同刻','全样本报价','报价涨 / 样本','已成交等权','已成交 / 样本','本分钟等权','本分钟 / 样本','较5日同刻','较20日同刻','5日全天进度','20日全天进度','前3只占比','ETF / LOF'];
  labels.forEach((l,i)=>{
    const th=el('th',l,header);th.scope='col';
    if([0,1,2,3,5,6,7,8,9,10,13].includes(i)){
      th.textContent='';const btn=el('button',l,th);
      btn.onclick=()=>{desc=order===i?!desc:i!==0;order=i;rank()};
    }
  });
  for(const g of names){
    const btn=el('button',null,grid);
    btn.setAttribute('aria-label',g+'主题');btn.onclick=()=>choose(g);
    cards.set(g,[btn,el('span',g,btn),el('strong',null,btn),el('small',null,btn)]);
  }
  const breadth=['报价等权上涨','同刻放量'].map(label=>{
    const metric=el('div',null,grid,'topic-count');
    el('span',label,metric);
    return [el('strong',null,metric),el('small',null,metric)];
  });
  function choose(g){
    focus=opts.topic=g;
    search.value='';paint();
  }
  function settlementNote(){
    settlement.replaceChildren();
    const proof=data.topicSettlements?.[current.day];
    if(proof&&current!==live){
      for(const evt of proof.adjusted){
        const groups=names.filter(g=>current.pool.groups[g].includes(evt.code));
        const cash=Number(evt.cashPerTen);
        if(!groups.length||!(cash>0))continue;
        el('span',groups.join('、')+' · '+evt.code.slice(0,6)+' 当日除息，每 10 份派 '+num(cash)+' 元。收盘版已按除息参考价重算涨跌。',settlement);
        if(/^https:\/\/(?:www\.sse\.com\.cn|disc\.static\.szse\.cn)\/[^?#]+\.pdf$/i.test(evt.source)){
          const a=el('a','分红公告',settlement);a.href=evt.source;a.target='_blank';a.rel='noopener noreferrer';
        }
      }
      const changes=[proof.pricePoints?'报价 '+proof.pricePoints+' 处':'',proof.amountPoints?'成交额 '+proof.amountPoints+' 处':''].filter(Boolean);
      if(changes.length)el('span','与 '+proof.through+' 盘中快照相比，逐只分钟'+changes.join('、')+'按盘后回执校正。',settlement);
    }else if(current===live){
      el('span','分时按盘中参考价计算，除息和成交修订以核定收盘版为准。',settlement);
    }
    settlement.hidden=!settlement.childElementCount;
  }
  function state(message=''){
    const now=stamp(),date=now.slice(0,10),hm=now.slice(11,16);
    const tag=asOf?'历史回看':current===live?(current.time==='15:00'?'收盘待对账':
      date===current.day&&current.time==='11:30'&&hm>='11:30'&&hm<'13:02'?'午间休市':
      current.day===date&&current.time>=stamp(Date.now()-180000).slice(11,16)?'盘中汇总':'最近完整时点'):'已对账收盘';
    status.textContent=current.day+' '+current.time+' · '+tag+'　'+Object.keys(current.pool.roster).length+
      ' 只去重样本 · 13 组　'+(pending?'刷新中':message);
    status.dataset.asof='分时 '+current.day+' '+current.time;
    const header=document.getElementById('stamp');
    if(header&&!asOf&&out.isConnected)header.textContent=status.dataset.asof;
    refresh.disabled=pending;
    pause.textContent=opts.topicPause?'恢复自动':'暂停自动';
    pause.title=opts.topicPause?'恢复每分钟自动刷新':'暂停每分钟自动刷新';
    pause.setAttribute('aria-label',pause.title);
    pause.setAttribute('aria-pressed',String(!!opts.topicPause));
  }
  function rank(){
    const unavailable=i=>!current.series[focus].trade&&i>=5&&i<=8;
    if(unavailable(order)){order=1;desc=true}
    const lines=names.map(g=>{
      const r=current.series[g],pc=r.pct.at(-1),count=current.pool.groups[g].length;
      const chg=change(r.total,sameTime(current,previous,g));
      const five=benchmark(g,5),twenty=benchmark(g,20);
      const t=r.trade,k=t?.counts.at(-1),move=t?.pct.at(-1);
      const values=[g,r.total,chg,pc,null,move,t?k/count:null,t?.minutePct,t?t.minute/count:null,five?.delta,twenty?.delta,null,null,r.top3];
      return [values,[g,yi(r.total),pct(chg),pct(pc),r.up+' / '+count,pct(move),t?k+' / '+count:'—',
        pct(t?.minutePct),t?t.minute+' / '+count:'—',compLabel(five),compLabel(twenty),rolling(current,g,1),
        rolling(current,g,2),valid(r.top3)?num(r.top3)+'%':'—',r.etfs+' / '+(count-r.etfs)]];
    });
    for(const [i,h] of [...header.children].entries()){
      h.hidden=unavailable(i);
      const b=h.querySelector('button');if(!b)continue;
      h.setAttribute('aria-sort',i===order?desc?'descending':'ascending':'none');
      b.textContent=labels[i]+(i===order?desc?' ↓':' ↑':' ↕');
    }
    lines.sort(([a],[b])=>{
      const x=a[order],y=b[order];
      if(x==null||y==null)return Number(x==null)-Number(y==null);
      return (typeof x==='string'?x.localeCompare(y,'zh-CN'):x-y)*(desc?-1:1);
    });
    rows.replaceChildren();
    for(const [values,text] of lines){
      const tr=el('tr',null,rows);tr.classList.toggle('topic-chosen',text[0]===focus);
      text.forEach((v,i)=>{
        if(unavailable(i))return;
        const td=el('td',i?v:null,tr,[2,3,5,7,9,10].includes(i)?tick(values[i]):'');
        if(!i)el('button',v,td).onclick=()=>{choose(v);heading.scrollIntoView({block:'start'})};
      });
    }
  }
  function list(){
    const roster=current.pool.roster,keys=current.pool.groups[focus],q=search.value.trim().toLowerCase();
    members.replaceChildren();
    const chosen=keys.filter(k=>[k,roster[k][0],roster[k][2]].join(' ').toLowerCase().includes(q));
    listTitle.textContent=focus+' · 样本 '+chosen.length+' / '+keys.length;
    for(const k of chosen){
      const [name,kind,b,listed,h,s,n]=roster[k],item=el('div',null,members);
      el('strong',name,item);el('span',k+' · '+kind+' · '+b,item);
      if(focus==='光模块/CPO'||focus==='白酒')el('small',current.pool.report+' 前十披露命中 '+(focus==='白酒'?s:h)+' / '+n,item);
    }
    if(!chosen.length)el('span','没有匹配的成分',members);
  }
  search.oninput=list;
  function plot(){
    if(!lib)return;
    const series=current.series[focus],ref=previous?.series[focus],size=current.pool.groups[focus].length;
    const tip=items=>minuteTip(items,clock,series,size);
    const compare=sameTime(current,previous,focus)!=null;
    const small=nodes[0].clientWidth<560;
    const ticks=small?[0,60,120,180,240]:[0,30,60,90,120,150,180,210,240];
    const chart=(idx,ys,series)=>{
      const z=idx===0;
      charts[idx].setOption({
        grid:{left:small?3:16,right:small?8:22,top:small?72:60,bottom:15,containLabel:true},
        legend:{top:5,type:'scroll',textStyle:{color:'#344b68',fontSize:small?11:12}},
        tooltip:{trigger:'axis',renderMode:'richText',confine:true,formatter:z?tip:undefined,valueFormatter:num},
        animation:false,xAxis:{type:'category',data:clock,axisTick:{show:false},axisLine:{onZero:false},
          axisLabel:{interval:i=>ticks.includes(i),fontSize:small?10:11,color:'#60778e',hideOverlap:true}},
        yAxis:ys.map((name,i)=>({type:'value',name,scale:false,splitNumber:4,axisLabel:{formatter:v=>num(v)},
          splitLine:{show:i===0,lineStyle:{color:'#e5edf5'}},nameTextStyle:{color:'#586f89'}})),
        series:series.map(([name,values,kind,colour,y],i)=>({name,type:kind,data:values,yAxisIndex:y||0,
            itemStyle:{color:colour},lineStyle:{width:1.9},showSymbol:false,barWidth:'73%',z:kind==='line'?4:1,
            markLine:z&&i===1?{symbol:'none',silent:true,label:{show:false},lineStyle:{color:'#8796a9'},data:[{yAxis:0}]}:undefined}))
      },true);
    };
    const prices=[['分钟成交（亿）',series.amount.map(v=>v/1e8),'bar','#5478d4'],
      ['全样本报价（%）',series.pct,'line',series.trade?'#837389':'#cc5e27',1]];
    if(series.trade)prices.push(['已成交等权（%）',series.trade.pct,'line','#c65325',1]);
    chart(0,['亿元','%'],prices);
    const cp=[['累计成交（亿）',cum(series.amount),'line','#275ac1']];
    if(compare)cp.push(['上日 '+previous.day.slice(5),cum(ref.amount),'line','#b97826']);
    for(const [size,color] of [[5,'#148273'],[20,'#7960b0']]){
      const mean=benchmark(focus,size);
      if(mean?.whole)cp.push(['前'+size+'日同刻均值',cum(mean.curve),'line',color]);
    }
    chart(1,['亿元'],cp);
  }
  function paint(){
    const pool=current.pool;
    previous=history.findLast(x=>x.day<current.day)||null;
    const available=[pool.mappedOn,pool.lofOn,pool.knownOn].sort().at(-1);
    ribbon.textContent='成交额（亿元） / 全样本报价等权（含未成交报价）　·　基准归组，部分主题交叉；芯片含设备，不跨组加总。'+
      (current.day<available?' 按 '+available+' 已知名单回溯。':'');
    const returns=[],pace=[];
    for(const g of names){
      const [btn,,v,x]=cards.get(g),r=current.series[g],pc=r.pct.at(-1);
      if(valid(pc))returns.push(pc);
      const vs=change(r.total,sameTime(current,previous,g));
      if(valid(vs))pace.push(vs);
      btn.setAttribute('aria-pressed',String(g===focus));
      v.textContent=yi(r.total);x.className=tick(pc);x.textContent=pct(pc);
    }
    [returns,pace].forEach((values,i)=>{
      const [value,explain]=breadth[i];
      value.textContent=values.length?values.filter(x=>x>0).length+' / '+values.length:'暂无';
      explain.textContent=!values.length?'无可比组':i?'较上日':'较昨收';
    });
    const r=current.series[focus],prev=sameTime(current,previous,focus);
    heading.textContent=focus+' · 分钟成交与报价对照';
    subtitle.textContent=r.etfs+' 只 ETF / '+(pool.groups[focus].length-r.etfs)+' 只 LOF';
    const chg=change(r.total,prev),active=window15(r,clock),mean=benchmark(focus,5);
    const compare=[];
    let basis=null;
    for(const size of [5,20]){
      const ref=benchmark(focus,size);
      if(!ref)continue;
      if(ref.whole)basis={days:size,mean:cum(ref.curve)};
      compare.push('前 '+size+' 日同刻 · '+ref.n+' 只可比：本日 '+yi(ref.value)+' 亿，均值 '+yi(ref.avg)+' 亿（'+pct(ref.delta)+'）');
    }
    window.etfPulse?.render(strength,clock.slice(0,r.amount.length),r.amount.map(v=>v/1e8),basis?.mean,
                            {label:focus+' · '+pool.groups[focus].length+' 只',days:basis?.days});
    compareText.replaceChildren();
    for(const label of compare)el('span',label,compareText);
    compareText.hidden=!compare.length;
    kpis.replaceChildren();
    for(const [label,v,explain,color] of [
      ['累计成交',yi(r.total)+' 亿',mean?'较前5日同刻 '+compLabel(mean):'前5日可比样本未齐'],
      ['较上日同刻',pct(chg),prev!=null?current.sessions.at(-1)+' · '+yi(prev)+' 亿':'未取得同一篮子的上日分钟'],
      ['全样本报价等权',pct(r.pct.at(-1)),r.up+' 涨 / '+r.down+' 跌 / '+(pool.groups[focus].length-r.up-r.down)+' 平',tick(r.pct.at(-1))],
      ['成交最集中 · 15 分钟',active?yi(active.value)+' 亿':'—',active?active.period:'未满 15 分钟']
    ]){
      const cell=el('div',null,kpis);el('span',label,cell);
      el('strong',v,cell,color||(label==='较上日同刻'?tick(chg):''));el('small',explain,cell);
    }
    coverage.replaceChildren();
    const t=r.trade;
    if(t){
      const count=t.counts.at(-1),size=pool.groups[focus].length;
      for(const [label,move,n,detail] of [
        ['日内已成交等权',t.pct.at(-1),count,count?t.up+' 涨 / '+t.down+' 跌 / '+(count-t.up-t.down)+' 平':'日内尚无成交'],
        ['本分钟成交等权',t.minutePct,t.minute,'较各自昨收']
      ]){
        const box=el('div',null,coverage);
        el('span',label,box);el('strong',pct(move),box,tick(move));
        el('small','覆盖 '+n+' / '+size+' 只（'+num(n/size*100)+'%） · '+detail,box);
      }
    }else{
      el('small','旧版快照仅有全样本报价，未提供已成交等权和覆盖率。',coverage);
    }
    const scope=focus==='光模块/CPO'?'光通信持仓代理，不是纯 CPO 指数。中际旭创、新易盛、天孚通信、光迅科技、剑桥科技、长芯博创，前十持仓中至少命中 5 家。':
      focus==='白酒'?'白酒持仓代理，含中证白酒与中证酒。按 9 只白酒样本筛选，前十持仓至少命中 5 家，酒类产品可能同时持有啤酒等非白酒公司。':
      '按所列跟踪基准归类，基金价格涨跌相对各自前收等权平均，不是官方主题指数。';
    commentary.textContent=scope+' 全样本报价可含零成交报价。'+
      (t?'已成交等权从首次成交起纳入，只在有成交的分钟更新价格；本分钟成交等权只取该分钟有成交的基金。':'')+
      '分钟成交不是净申购。'+(prev!=null?'同刻对照只比较截至 '+current.time+' 的成交。':'首个可用日或名单变化时不作跨日同刻对照。');
    note.textContent='数据：同花顺 iFinD。ETF 名册 '+pool.universe+'，LOF 名册 '+pool.lofOn+'，持仓筛选 '+pool.report+
      '。仅含场内被动指数股票基金，不含联接。成交额按全组汇总。5、20 日同刻比较只取连续覆盖的共同成分，有新上市时另标可比只数，不把子样本均线叠到全组曲线。全天进度＝可比样本累计成交 ÷ 前 5 或 20 个交易日全天均额，不作全天预测。';
    settlementNote();state();rank();list();plot();
  }
  async function pull(force=false){
    if(closedView||asOf||pending||document.hidden||(!force&&opts.topicPause))return;
    const now=stamp(),today=now.slice(0,10);
    const weekday=new Date(today+'T00:00Z').getUTCDay()%6!==0;
    const cutoff=stamp(Date.now()-(force?60000:75000)).slice(11,16);
    const tip=clock.findLast(t=>t<=cutoff);
    if(!force&&today<=closed.day)return;
    if(!mayRead(now,tip,current.day===today?current.time:null,force))return;
    pending=true;ctrl=new AbortController();state();
    const timeout=setTimeout(()=>ctrl?.abort(),13000);
    const read=async path=>{
      const r=await fetch(mayRead.url(base+path),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});
      if(!r.ok)throw Error('主题未就绪');
      const x=inspect(await r.json(),clock);
      if(x.day+' '+x.time>stamp(Date.now()-60000).slice(0,16)||x.day<today&&x.time!=='15:00'||
         x.pool.universe!==x.sessions.at(-1)||[x.pool.mappedOn,x.pool.lofOn,x.pool.knownOn].some(d=>d>x.day)||
         path.startsWith('themes/')&&(x.time!==tip||x.day!==today))
        throw Error('时点不符');
      return x;
    };
    let msg='';
    try{
      let x;
      if(weekday&&tip&&now.slice(11,16)<'15:40')try{x=await read('themes/'+today.replaceAll('-','')+'/'+tip.replace(':','')+'.json')}catch{}
      if(!x)x=await read('themes.json?at='+today.replaceAll('-','')+(tip||'open').replace(':',''));
      if(!closedView&&(!opts.topicPause||force)&&x.day+' '+x.time>current.day+' '+current.time){
        if(!continues(current,x))throw Error('前缀冲突');
        current=live=x;supplement?.update(x);paint();
      }else if(force)msg='暂无更新的完整时点';
    }catch{msg='未取得新时点，保留已核数据'}
    finally{clearTimeout(timeout);pending=false;if(!closedView)state(msg)}
  }
  const mayRead=window.ETFBoards.tapeReader();
  const watch=()=>pull(),observe=new ResizeObserver(()=>{if(!closedView){charts.forEach(c=>c?.resize());plot()}});
  observe.observe(nodes[0]);
  refresh.onclick=()=>asOf?onDay?.(null):pull(true);
  pause.onclick=()=>{opts.topicPause=!opts.topicPause;state();if(!opts.topicPause)pull(true)};
  paint();watch();
  const stopClock=asOf?null:window.ETFBoards.watchMinute(watch);
  return ()=>{closedView=true;supplement?.dispose();stopClock?.();ctrl?.abort();observe.disconnect();charts.forEach(c=>c?.dispose());
    const header=document.getElementById('stamp');
    if(header&&!asOf&&header.textContent===status.dataset.asof)header.textContent='收盘基准 '+(window.FLOW?.asof||data.asof);
  };
};
})();

;
(() => {
'use strict';
const total='当日全部标的';
const finite=Number.isFinite;
function windowSum(values,n){
  const xs=values.slice(-n);
  return xs.length===n&&xs.every(finite)?xs.reduce((v,t)=>v+t,0):null;
}
window.flowFinancing=ctx=>{
 const {data,privateView,body,el,select,chart,table,note,format,asOf,securities}=ctx;
 const panes=data.etfFinancing||[];
 const supplied=typeof ctx.knownBy==='function'?ctx.knownBy():ctx.knownBy;
 const cut=supplied===undefined?asOf||null:supplied;
 const iso=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d);
 const visible=d=>iso(d)&&(!asOf||d<=asOf)&&(!data.asof||d<=data.asof);
 const usable=panes.filter(x=>visible(x.day)&&(cut===null||
   (iso(cut)&&iso(x.available)&&x.day<=x.available&&x.available<=cut)));
 const last=usable.at(-1);
 const published=new Map(usable.map(r=>[r.day,r]));
 // Before the dated roster, historical eligibility was reconstructed retrospectively.
 const dateOK=d=>visible(d)&&(cut===null||published.has(d));
 const f=(v,suffix='')=>finite(v)?format(v)+suffix:'—';
 const signed=(v,unit='')=>finite(v)?(v>=.005?'+':'')+f(Math.abs(v)<.005?0:v,unit):'—';
 const cls=v=>!finite(v)||Math.abs(v)<.005?'':v>0?'ff-up':'ff-down';
 const head=(text,order,stamp)=>{
   const title=el('div',null,body,'fi-heading fi-stop');
   el('b',order,title);el('h3',text,title);el('span',stamp,title);return title;
 };
 if(!last){
   if(panes.length)note(cut===null?'所选日尚无全品种名录，固定篮子按已核历史复算。':
     '当时尚无可核的融资名录，未用后补历史推断当日资格。');
   return dateOK;
 }
 const calendar=(data.etfFinancingCalendar?.length?data.etfFinancingCalendar:panes.map(r=>r.day))
   .filter(d=>d>=usable[0].day&&d<=last.day);
 if(!calendar.length||calendar.at(-1)!==last.day||calendar.some((d,i)=>i&&d<=calendar[i-1])){
   note('融资交易日历未对平，暂停窗口统计。');return dateOK;
 }
 const get=(g,d,col)=>published.get(d)?.groups[g]?.[col]??null;
 const all=Object.keys(last.groups);
 const selected=all.filter(n=>n!==total).sort((a,b)=>(get(b,last.day,5)??-Infinity)-(get(a,last.day,5)??-Infinity));
 const series=(g,col)=>calendar.map(d=>get(g,d,col));
 const flow=(g,n)=>windowSum(series(g,5),n);
 const spans=[1,5,20,250].filter(n=>calendar.length>=n),title={1:'当日',5:'近一周',20:'近一月',250:'近一年'};
 const ranked=selected.filter(g=>finite(get(g,last.day,5)));
 const a=last.groups[total],top=ranked[0],low=ranked.at(-1);
 const summary=head('场内 ETF 融资全景','01',last.day+' · '+a[1]+' 只 · '+
   (iso(last.available)?last.available+' 可见':'回执日未核'));
 const line=el('div',null,body,'ff-lead');
 el('b',finite(a[5])?'全部标的'+(a[5]>0?'净买入':a[5]<0?'净偿还':'净额持平')+' '+
   f(Math.abs(a[5]),' 亿元')+'。':'全部标的净额未披露。',line);
 if(top&&low){
   const buy=get(top,last.day,5),sell=get(low,last.day,5);
   el('span','分类最高为'+top+'（'+signed(buy)+' 亿），最低为'+low+'（'+signed(sell)+' 亿）。',line);
 }
 el('span','含债券、跨境和商品 ETF，不能当成 A 股资金净流入。',line);
 const stats=el('div',null,body,'fi-metrics');
 const metric=(k,v,signedValue,start)=>{
   const e=el('div',null,stats);el('span',k,e);
   el('strong',signedValue?signed(v):f(v),e,signedValue?cls(v):'');
   el('small',start,e);
 };
 metric('融资余额（亿元）',a[2],false,'当日名录内已披露余额');
 metric('当日净买入（亿元）',a[5],true,'买入 '+f(a[3])+' · 偿还 '+f(a[4]));
 for(const n of [5,20]){
   const v=flow(total,n);
   metric(title[n]+'净买入（亿元）',v,true,v!=null?calendar.at(-n)+' 起 · '+n+' 个交易日':'不足 '+n+' 个完整交易日');
 }
 const names=[total,...selected];
 const t=table('分类净买入与融资规模（亿元）',
   ['类别',...spans.map(n=>title[n]+'净买入'),'标的','余额','买入','偿还'],
   names.map(g=>[g,...spans.map(n=>signed(flow(g,n))),String(last.groups[g][1]),...last.groups[g].slice(2,5)]));
 t.classList.add('ff-class');
 for(const [i,r] of [...t.tBodies[0].rows].entries())for(const [j,n] of spans.entries()){
   const tone=cls(flow(names[i],n));
   if(tone)r.cells[1+j].classList.add(tone);
 }
 note('分类互斥，其他股票型包括策略、风格和未单列类型。净买入＝融资买入额－偿还额，余额不是累计净买入。每个交易日按该批名录汇总，缺报不计为零。');
 const controls=el('div',null,body,'etfb-controls ff-controls');
 const group=select('financingType','走势类别',names,total,controls);
 const ranges={'近一周':5,'近一月':20,'近一年':250,'全部已核日':Infinity};
 const period=select('financingWindow','区间',Object.keys(ranges).filter(k=>k==='全部已核日'||ranges[k]<=calendar.length),'全部已核日',controls);
 const ds=calendar.slice(-ranges[period]),obs=c=>ds.map(d=>get(group,d,c));
 chart(group+' · ETF 余额与净买入',ds,[
   ['融资余额',obs(2),'line',0,{itemStyle:{color:'#2355b6'}}],
   ['融资净买入',obs(5),'bar',1,{itemStyle:{color:p=>p.value>=0?'#c15557':'#289078'}}]
 ],['余额（亿）','净买入（亿）']);
 chart(group+' · 融资交易两端',ds,[['买入',obs(3),'bar'],['偿还',obs(4),'bar']],['亿元']);
 const end=published.get(ds.at(-1));
 const today=end.groups[group],repairs=usable.filter(x=>x.repaired).map(r=>r.day.slice(5)+'（'+r.repaired+' 只）');
 const statsText=group+' · '+end.day+' 有效标的 '+today[1]+' 只，区间完整 '+obs(5).filter(finite).length+' / '+ds.length+' 日。';
 note(statsText+(repairs.length?'补查 '+repairs.join('、')+'；只补原样本空字段。':'')+
   (cut===null?'事后复算包含已核修订。':'仅用截止日前已核版本；无法还原补查前版本的日期留空。'));
 if(privateView){
   const detail=el('div',null,body,'etfb-controls ff-controls');
   const chosen=select('financingDetail','逐只日期',ds.filter(d=>published.has(d)),ds.at(-1),detail);
   const fields={'净买入居前':0,'净偿还居前':0,'融资余额较高':2};
   const rank=select('financingSort','排序',Object.keys(fields),'净买入居前',detail);
   const records=published.get(chosen).records.filter(r=>group===total||r[2]===group);
   const namesByDay=calendar.filter(d=>d<=chosen).slice(-250).map(d=>
      new Map((published.get(d)?.records||[]).map(r=>[r[0],finite(r[4])&&finite(r[5])?(r[4]-r[5])/1e8:null])));
   const items=records.map(([code,label,type,b,buy,repay])=>{
     const values=namesByDay.map(byCode=>byCode.get(code));
     return [code,label,...[b,buy,repay].map(x=>finite(x)?x/1e8:null),...spans.map(n=>windowSum(values,n)),type];
   });
   const column=fields[rank]||5;
   items.sort((a,b)=>(rank==='净偿还居前'?1:-1)*(a[column]-b[column])||a[0].localeCompare(b[0]));
   securities('逐只融资 · '+chosen+'（亿元）',
     ['代码','基金','余额','买入','偿还',...spans.map(n=>title[n]+'净买入'),'当日分类'],
     items.map(r=>[...r.slice(0,5),...r.slice(5,-1).map(v=>signed(v)),r.at(-1)]));
   note('逐只窗口按代码连续跟踪，分类以所选日为准。中途进入名录或缺任一交易日，区间值留空。');
 }
 const fixed=head('固定宽基篮子 · 融资与申赎对照','02','与上方按全品种分组的范围不同');
 const jump=el('div',null,null,'fi-jump');
 summary.before(jump);
 for(const [n,link] of [[summary,'全品种融资'],[fixed,'固定宽基对照']]){
   n.tabIndex=-1;
   const b=el('button',link,jump);b.type='button';b.onclick=()=>{n.focus({preventScroll:true});n.scrollIntoView({block:'start'})};
 }
 return dateOK;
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
  const recorded = '当时可知', review = '历史复算';
  const iso = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;

  // Receipts and revisions are selectable cutoffs, never additional trading sessions.
  function knowledgeDays(data, source, sessions, limit) {
    const dates = new Set(sessions.filter(d => !limit || d <= limit));
    const add = (stamp, day) => {
      if (iso(stamp) && stamp >= day && (!limit || stamp <= limit)) dates.add(stamp);
    };
    add(limit || data.receiptDays?.asof || data.asof, sessions[0]);
    const ledger = data.subscriptionCost;
    const aligned = ledger && (!ledger.cohort || ledger.cohort === source.cohort) &&
      (ledger.fixedN == null || ledger.fixedN === data.fixedN);
    for (const [i,d] of sessions.entries()) {
      if (limit && d > limit) break;
      for (const v of source.timing?.net?.[d] || []) {
        if (Array.isArray(v?.[1]) && v[1].length === source.series.length && v[1].some(finite)) add(v[0],d);
      }
      source.timing?.index?.[d]?.forEach((stamp,j) => {
        if (source.series[j]?.index100?.[i] > 0) add(stamp,d);
      });
      if (aligned && d >= ledger.start && d <= ledger.end) {
        for (const v of ledger.timing?.[d] || []) {
          if (Array.isArray(v) && (v.length === 1 || Array.isArray(v[1]))) add(v[0],d);
        }
      }
    }
    return [...dates].sort();
  }

  // The record date belongs to the input, not the exchange session. Revisions
  // are day-end editions in Beijing time. No receipt means no point-in-time value.
  function visibleSeries(source, days, until, prior) {
    const evidence = source.timing;
    const known = (stamp, d) => iso(stamp) && d <= stamp && stamp <= until;
    const receipts = days.map(d => prior?.get(d) ?? evidence?.net?.[d]?.findLast(v => known(v?.[0],d) &&
      Array.isArray(v[1]) && v[1].length === source.series.length));
    const hasData = v => v?.[1]?.some(finite);
    const first = receipts.findIndex(hasData), end = receipts.findLastIndex(hasData);
    if (first < 0) return {days:[], series:[]};
    const dates = days.slice(first,end+1);
    return {days:dates, series:source.series.map((s,j) => {
      const quotes = dates.map(d => prior?.has(d) ? null : evidence?.index?.[d]?.[j]);
      return {name:s.name, net:dates.map((_,i) => receipts[first+i]?.[1][j] ?? null),
        index100:dates.map((d,i) => known(quotes[i],d) ? s.index100?.[first+i] ?? null : null),
        netDates:dates.map((_,i) => finite(receipts[first+i]?.[1][j]) ? receipts[first+i][0] : null),
        quoteDates:dates.map((d,i) => known(quotes[i],d) ? quotes[i] : null)};
    })};
  }

  function replay(s, days, start, end) {
    let cash = 0, units = 0, cost = 0, negativeFrom, missingFlow, missingIndex;
    const points = [], base = s.index100[start];
    const tooEarly = s.eligibleFrom === null || days[start] < s.eligibleFrom;
    for (let i = start; i <= end; i++) {
      const flow = s.net[i], price = s.index100[i];
      if (!finite(flow)) missingFlow ||= days[i];
      if (!finite(price) || price <= 0) missingIndex ||= days[i];
      if (!missingFlow) cash += flow;
      // A missing day invalidates this prefix, never just skip it or carry a close.
      const point = {cash:missingFlow ? null : clean(cash), delta:null, pnl:null, rate:null,
        netDate:s.netDates?.[i], quoteDate:s.quoteDates?.[i]};
      if (missingFlow || missingIndex) {
        const flowFirst = missingFlow && (!missingIndex || missingFlow <= missingIndex);
        point.reason = tooEarly ? '起日不足三只' : (flowFirst ? '申赎' : '指数') + (s.netDates ? '待核' : '缺失');
        point.gap = flowFirst ? missingFlow : missingIndex;
      } else {
        const prior = units;
        units += flow / price;
        const value = units * price;
        point.index = 100 * price / base;
        point.delta = clean(value - cash);
        // Subsequent inflows cannot undo the contribution of a negative balance.
        if (clean(value) < 0) negativeFrom ||= days[i];
        point.negativeFrom = negativeFrom;
        if (negativeFrom) point.reason = '曾有负份额';
        else {
          // Same signed units and close as the original curve. A redemption
          // removes the corresponding fraction of book cost, not its proceeds.
          if (clean(value) === 0) cost = 0;
          else if (flow < 0) cost *= units / prior;
          else cost += flow;
          point.cost = cost;
          point.value = clean(value);
          point.realized = clean(cost - cash);
          if (cost > 0 && point.value > 0) {
            point.pnl = clean(value - cost);
            point.rate = 100 * (value / cost - 1);
          } else point.reason = '无留存份额';
        }
      }
      points.push(point);
    }
    const eligible = s.eligibleFrom && s.eligibleFrom <= days[end] ? s.eligibleFrom : null;
    return {name:s.name, points, tooEarly, eligible, missingFlow, missingIndex, ...points.at(-1)};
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
        const reason = r.reason || '未披露';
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
      '留存浮盈亏 ' + signed(r.pnl,' 亿') + ' · 偏离 ' + signed(r.rate, '%');
    el('small', label, box, r.reason ? 'fr-na' : ui.tone(r.rate));
    if (!finite(r.points[0].cash)) {
      el('div', r.tooEarly ? (r.eligible ? '可比申赎始于 ' + r.eligible : '截至当日尚无可比篮子') :
        '起算日申赎不完整，累计值未披露', box, 'fr-empty');
      return;
    }
    if (!lib) return;
    const node = el('div', null, box, 'fr-plot');
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', r.name + ' · 累计净申赎 ' + signed(r.cash, ' 亿元') + ' · 折算差额 ' + signed(r.delta, ' 亿元'));
    const c = lib.init(node);
    charts.push(c);
    const ticks = new Set([0, Math.floor((dates.length - 1) / 2), dates.length - 1]);
    const multiYear = dates[0].slice(0,4) !== dates.at(-1).slice(0,4);
    const tip = entries => {
      const i = entries[0]?.dataIndex;
      if (i == null) return '';
      const p = r.points[i];
      return [r.name + '  ' + dates[i], '累计净申赎  ' + signed(p.cash, ' 亿元'),
        '折算差额  ' + signed(p.delta, ' 亿元'),
        finite(p.cost) && '留存成本  ' + fmt(p.cost,' 亿元'),
        finite(p.realized) && '赎回损益  ' + signed(p.realized,' 亿元'),
        finite(p.pnl) && '留存模型浮盈亏  ' + signed(p.pnl,' 亿元'),
        p.reason, p.negativeFrom && '首次负份额  ' + p.negativeFrom,
        finite(p.rate) && '留存偏离  ' + signed(p.rate, '%'),
        '指数（起日=100）  ' + fmt(p.index),
        p.netDate && '申赎可见  ' + p.netDate,
        p.quoteDate && '收盘可见  ' + p.quoteDate].filter(Boolean).join('\n');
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
      series:[['累计净申赎', 'cash'], ['折算差额', 'delta']].map(([name, key]) => ({
        type:'line', name, data:r.points.map(p => p[key]), showSymbol:dates.length < 6, symbolSize:5,
        connectNulls:false, lineStyle:{width:1.8}, emphasis:{focus:'series'}
      }))
    });
  }
  function controls(days, series, observed, endDays, end, strict, {data, el, select, val, opts, toolbar, render, costLedger}) {
    const core = '核心六类', all = '全部十类', extra = '扩展四类';
    // Only mount one year's sessions per picker. Values remain complete ISO trading days.
    function session(key, label, values, active) {
      if (endDays[0].slice(0,4) === endDays.at(-1).slice(0,4)) return select(key, label, values, active);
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
    const endLabel = strict ? '知悉截至' : '截至';
    if (!days.length) {
      session('frEnd', endLabel, endDays, end);
      return null;
    }
    const hi = days.length - 1;
    const anchor = data.subscriptionCost?.start;
    const calendar = costLedger && iso(anchor) ? observed : days;
    const yearKey = calendar.at(-1).slice(0,4), jan = yearKey+'-01-01', jul = yearKey+'-07-01';
    const year = calendar.find(d => d >= jan), half = calendar.find(d => d >= jul);
    const period = opts.frPeriod === '当年' ? year : opts.frPeriod === '下半年' ? half || year : null;
    // Preserve an explicitly chosen start across modes. A later first receipt
    // must not silently shorten the user's interval and produce a new total.
    const fallback = costLedger && calendar.includes(anchor) ? anchor : year;
    const wanted = period || val('frStart',endDays,fallback);
    const starts = days.includes(wanted) ? days : [...days,wanted].sort();
    const start = session('frStart', '起算日', starts, wanted);
    session('frEnd', endLabel, endDays, end);
    const group = select('frGroup', '图组', [all, core, extra], costLedger && calendar.includes(anchor) ? all : core);
    const bar = el('div', null, toolbar, 'fr-presets');
    const presets = new Map();
    function preset(label, from, to=end, view=group) {
      const key = [from,to,view].join('|');
      if (presets.has(key)) {
        const prior=presets.get(key);
        prior.title+=' · 同'+label;
        return;
      }
      const button = el('button', label, bar);
      presets.set(key,button);
      button.title=from+' 至 '+to+' · '+view;
      button.type = 'button';
      button.disabled = from === start && to === end && view === group;
      button.onclick = () => {
        opts.frPeriod = endDays[0].slice(0,4) !== endDays.at(-1).slice(0,4) ? label : null;
        Object.assign(opts, {frStart:from, frGroup:view});
        if (to !== end) opts.frEnd = to;
        render();
      };
    }
    if (!strict || year > days[0] || year.slice(5,7) === '01') preset('当年', year);
    if (days.includes(anchor)) preset('对齐宽基成本',anchor,end,all);
    if (half && half !== year) preset('下半年', half);
    preset(strict ? '全部可知期' : '全历史', days[0]);
    const complete = i => series.every(s => finite(s.net[i]) && finite(s.index100[i]) && s.index100[i] > 0);
    let last = hi;
    while (last >= 0 && !complete(last)) last--;
    if (last >= 0 && series.length === 10 && (!strict || last === hi)) {
      let first = last;
      while (first > 0 && complete(first-1)) first--;
      const i = days.indexOf(start);
      const from = days[i <= last ? Math.max(i, first) : first];
      if (!costLedger || from !== anchor || (!strict && days[last] !== end))
        preset('十类对齐 ' + from + ' 至 ' + days[last], from, strict ? end : days[last], all);
    }
    return {start,lo:days.indexOf(start), hi, group, range:group === core ? [0,6] : group === extra ? [6,10] : [0,10]};
  }

  function conclusion(rows, ui) {
    const {signed} = ui, valid = rows.filter(r => finite(r.pnl));
    const delta = sum(rows.map(r => r.delta));
    const text = [];
    if (finite(delta) && valid.length < rows.length) text.push('折算差额合计 ' + signed(delta, ' 亿元'));
    if (valid.length) text.push(valid.length + ' 类留存浮盈亏 ' + signed(sum(valid.map(r => r.pnl)), ' 亿元'));
    const ordered = valid.filter(r => finite(r.rate)).sort((a,b) => b.rate - a.rate);
    if (ordered.length) {
      const high = ordered[0], low = ordered.at(-1);
      if (high.rate !== low.rate) {
        text.push('留存偏离最高 ' + high.name + ' ' + signed(high.rate, '%') +
          '，最低 ' + low.name + ' ' + signed(low.rate, '%'));
      } else text.push(high.name + ' 留存偏离 ' + signed(high.rate, '%'));
    }
    const negative = rows.filter(r => r.negativeFrom);
    if (negative.length) text.push(negative.length + ' 类曾有负份额，仅列差额');
    const excluded = rows.filter(r => r.reason && !r.gap && !r.negativeFrom);
    if (excluded.length) text.push(excluded.length + ' 类无留存份额，仅列差额');
    const early = rows.filter(r => r.tooEarly);
    if (early.length) text.push(early.map(r => r.name).join('、') + '在起日不足三只');
    const absent = rows.filter(r => r.missingFlow && !r.tooEarly);
    const quotes = rows.filter(r => r.missingIndex && !r.missingFlow && !r.tooEarly);
    if (absent.length) text.push(absent.length + ' 类缺申赎，不计算区间净额及留存');
    if (quotes.length) text.push(quotes.length + ' 类缺指数，仅列净额，不计入留存榜');
    return text.length ? text.join('；') + '。' : '';
  }
  window.flowReplay = function(ctx) {
    const {data,body,select,val,el,table,note,gaps,format,opts,lib,asOf} = ctx;
    const source = data.flowReplay;
    if (!source?.days?.length || !source.series?.length) {
      note('尚无已核验的宽基申赎样本。');
      return;
    }
    const all = source.days.filter(d => d <= source.asof && (!data.asof || d <= data.asof) && (!asOf || d <= asOf));
    if (!all.length) { note('截至观察日尚无可比样本。'); return; }
    const supplied = typeof ctx.knownBy === 'function' ? ctx.knownBy() : ctx.knownBy;
    const cut = supplied === undefined ? asOf : supplied;
    if (cut != null && !iso(cut)) { note('资料截止日无效，暂不显示复盘。'); return; }
    const past = cut || (opts.frEnd && opts.frEnd < all.at(-1));
    const mode = select('frMode','资料口径',[recorded,review],past ? recorded : review);
    const strict = mode === recorded;
    // Keep a pinned basis. An unpinned first move into the past still defaults to known-only.
    if (asOf || strict) opts.frMode = mode;
    const endDays = strict ? knowledgeDays(data,source,all,cut || asOf) : all;
    if (!endDays.length) { note('资料截止日早于申赎样本。'); return; }
    const end = val('frEnd',endDays,endDays.findLast(d => !opts.frEnd || d <= opts.frEnd) || endDays[0]);
    if (ctx.onCostClock) {
      const key = mode + end;
      if (opts.frClock && opts.frClock !== key) ctx.onCostClock(end,strict);
      opts.frClock = key;
    }
    const observed = all.filter(d => d <= end);
    const prior = strict && ctx.priorCash?.(end);
    const {days,series} = strict ? visibleSeries(source,observed,end,prior) : {days:observed,
      series:source.series.map(s=>({...s,net:s.net??[],index100:s.index100??[]}))};
    const settings = controls(days, series, observed, endDays, end, strict, ctx);
    if (!settings) {
      note('截至 ' + end + ' 未找到带可靠时间的完整申赎分组。当时可知无数据，未用历史复算倒填。');
      return;
    }
    if (settings.lo < 0) {
      note('截至 ' + end + '，指定起点 ' + settings.start + ' 不在可知申赎区间 ' +
        days[0] + ' 至 ' + days.at(-1) + '，未缩短区间计算。');
      return;
    }
    const ui = widgets(el, format);
    const {lo, hi, group, range} = settings;
    const dates = days.slice(lo, hi+1), rows = series.map(s => replay(s, days, lo, hi));
    const shown = rows.slice(...range);
    const root = el('div', null, body, 'fr-root');
    const notice = el('div',null,root,'fr-availability');
    el('b',mode,notice);
    el('span',strict ? '北京时间 ' + end + ' 日终 · 已知申赎观察日 ' + days[0] + ' 至 ' + days.at(-1) +
      '。各点统一使用知悉截止日前（含当日）已收的最新版本，指数须有同日收盘证据。' :
      '按当前核验版本还原观察日；包括迟报、修订和事后补录，不能用于当时信号回测。',notice);
    const header = el('div', null, root, 'fr-key');
    el('b', group + ' · ' + dates[0] + ' 至 ' + dates.at(-1) + ' · ' + dates.length + ' 个交易日', header);
    el('span', '累计净申赎', header, 'fr-flow');
    el('span', '折算差额', header, 'fr-delta');
    el('span', '单位：亿元', header);
    const windows = el('div',null,root,'fr-windows');
    const period = el('div',null,windows,'fr-call');
    const cash = sum(shown.map(r=>r.cash));
    el('strong', '累计净申赎 ' + ui.signed(cash,' 亿元'),period,ui.tone(cash));
    const detail = conclusion(shown,ui);
    if (detail) el('span',detail,period);
    const anchor = data.subscriptionCost?.start;
    const last = dates.at(-1), jan = last.slice(0,4)+'-01-01';
    const year = observed.find(d => d >= jan), first = days.indexOf(year);
    if (ctx.costLedger && year && source.days[0] <= jan && series.length === 10 &&
        (lo !== first || shown.length !== series.length)) {
      const amount = first < 0 ? null : sum(series.map(s => sum(days.slice(first).map((_,i)=>s.net[first+i]))));
      const receipt = prior && prior.get(year)?.[0];
      const annual=el('div',null,windows,'fr-year');
      el('strong','年内净申赎 '+(finite(amount) ? ui.signed(amount,' 亿元') : '申赎未齐，不合计'),annual,ui.tone(amount));
      el('span','固定十类 · '+year+' 至 '+last+'。'+(receipt?'建仓前净额于 '+receipt+' 核验。':'')+
        '不据此倒推留存成本。',annual);
    }
    if (last < observed.at(-1)) el('p',observed.at(-1)+' 申赎尚未核齐，区间仅计至 '+last+'。',root,'fr-fine');
    if (anchor && anchor <= dates.at(-1) && ctx.costLedger) {
      if (dates[0] === anchor) {
        const book = ctx.costLedger(dates.at(-1),strict ? end : null);
        if (book?.end === dates.at(-1) && book.history.length === dates.length)
          compare(ctx,book,null,rows,root);
        else el('p','逐只净值账本'+(book?.end?'仅核至 '+book.end:'未对齐')+
          '，不跨缺口、不比较差值，不用净申赎倒推成本。',root,'fr-fine');
      } else el('p','本页按分类净额折算指数份额。逐只净值模型固定从 '+anchor+
        ' 建仓，起点不同，不比较偏差。',root,'fr-fine');
    }
    const panels = el('div', null, root, 'fr-panels' + (shown.length === 4 ? ' fr-four' : ''));
    for (const r of shown) panel(panels, r, dates, ui, ctx);
    if (!lib) note('图形组件不可用，当前列示期末数值。');
    const count = rows.filter(r => finite(r.pnl)).length;
    el('h3', dates.at(-1) + ' · 十类横向对照 · ' + count + ' 类可比留存偏离', root, 'fr-title');
    el('p', '折算差额 = 期末折算市值 − 累计净申赎，含赎回影响。净申购增加成本，赎回按移动平均成本结转。' +
      '留存浮盈亏 = 折算市值 − 留存成本；留存偏离 = 留存浮盈亏 ÷ 留存成本。后两榜仅纳入全程无负份额、期末仍有正成本的模型。', root, 'fr-fine');
    const ranks = el('div', null, root, 'fr-ranks');
    ui.ranking(ranks, '累计净申赎', rows, 'cash');
    ui.ranking(ranks, '留存浮盈亏', rows, 'pnl');
    ui.ranking(ranks, '留存偏离', rows, 'rate', true);
    if (table) {
      const detail = el('details',null,root,'fr-explain');
      el('summary','十类差额与留存核对 · 亿元',detail);
      table('全程无负份额时，折算差额 = 赎回损益 + 留存浮盈亏',
        ['宽基','净申购','折算差额','折算市值','留存成本','赎回损益','留存浮盈亏','留存偏离'],
        rows.map(r => [r.name,r.cash,r.delta,r.value,r.cost,r.realized,
          r.pnl ?? (r.cost === 0 ? '已清零' : null),finite(r.rate) ? ui.signed(r.rate,'%') : r.reason]),detail);
    }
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
      '起算日也计入。每日净额按该类当日收盘指数折份；有符号净份额不代表真实做空。按分类日净额建模，不是逐只 ETF 的净值成本或账户收益，未计分红、跟踪误差及费税。',
      '当时可知仅限制输入回执：旧历史无可靠时点不倒填，区间缺申赎则累计中断，缺指数仍可列净额。固定分类沿用当前核验名单。各点是同一截止日的回看，不代表每一日当时已知的信号。'
    ]);
  };
  // The adapter has already reconciled every class's daily cash against the NAV ledger.
  function compare(ctx,book,selected,models,host=ctx.body) {
    const {el,format,body}=ctx, {signed}=widgets(el,format);
    const days=book.history.map(r=>r[0]), finish=book.history.at(-1);
    const comparisons=(models||book.series.map(s=>replay(s,days,0,days.length-1))).map(r=>{
        const [basis,value]=finish[book.categories.indexOf(r.name)+1];
        const nav=basis>0&&value>0?100*(value/basis-1):null;
        const gap=finite(nav)&&finite(r.rate)?nav-r.rate:null;
        const reason=r.negativeFrom?'负份额始于 '+r.negativeFrom:r.gap?'缺指数 '+r.gap:
          !finite(nav)?'净值模型无留存':r.reason;
        return {name:r.name,nav,rate:r.rate,gap,reason};
      });
    const rows=selected?comparisons.filter(r=>r.name===selected):comparisons;
    if(!rows.length)return comparisons;
    const valid=rows.filter(r=>finite(r.gap)).sort((a,b)=>Math.abs(b.gap)-Math.abs(a.gap));
    const top=valid[0], panel=host===body?el('div',null,body,'fr-root'):host;
    const result=top?(valid.length>1?'绝对偏差最大：':'')+top.name+'，逐只净值 '+signed(top.nav,'%')+
      '，指数折份 '+signed(top.rate,'%')+'，相差 '+signed(top.gap,' 个百分点')+'。':
      selected?selected+'：'+rows[0].reason+'，不计算偏差。':'无共同可比留存，不计算偏差。';
    if(host!==body && ctx.onCostClock){
      const summary=el('p','同起点对照 · 可比 '+valid.length+' / '+rows.length+' 类。'+result+' ',panel,'fr-fine');
      const link=el('a','查看成本与偏差明细',summary,'cost-check-link');
      link.href='#etfCost/check';
    }else{
      el('p','同起点对照 · '+book.start+' 至 '+book.end+' · '+valid.length+' / '+rows.length+
        ' 类可比。'+result,panel,'fr-call');
    }
    return comparisons;
  }
  window.flowReplay.compare=compare;
  window.flowCostSummary = function({data,X,privateView,body,toolbar,select,val,chart,el,table,note,gaps,securities,format,opts,render,charts,lib,axisName,overlay,asOf}) {
    const source = data.flowReplay, h = source?.half, c = data.subscriptionCost;
    if (!h || !c?.history?.length || source.days.at(-1) !== c.end || h.end > c.end ||
        c.end > source.asof || (data.asof && c.end > data.asof) || (asOf && c.end > asOf) ||
        c.history.at(-1)[0] !== c.end) return false;
    const ui = widgets(el, format), {fmt, signed, tone} = ui;
    const root = el('div', null, body, 'fr-root');
    const dates = h.start && h.mid ? h.start + ' 至 ' + h.mid : '未披露';
    const later = h.restart ? h.restart + ' 至 ' + h.end : '未披露';
    el('p', '固定十类 · 上半年 ' + dates + ' ｜ 下半年 ' + later +
      (h.start && h.restart && finite(h.netH1) && finite(h.netH2) ?
        ' · 年内净申赎 ' + signed(h.netH1+h.netH2,' 亿元') + '，不等于留存成本。' : ''), root, 'fr-fine');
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

  function replayRows(rows,patch,start,end){
    const map=new Map((rows||[]).filter(([d])=>d>=start&&d<=end).map(r=>[r[0],r]));
    for(const r of patch||[]){
      if(r.length===1)map.delete(r[0]);
      else map.set(r[0],r);
    }
    return [...map.values()].sort((a,b)=>a[0].localeCompare(b[0]));
  }

  // Apply reverse deltas to the complete vintage, never a subset filtered by the user.
  window.marginClock=(root,day,cut)=>{
    const latest=root.marginClock;
    if(!latest)return day?null:root;
    const eligible=r=>r.seen&&r.seen.slice(0,10)>=r.day&&(!day||r.day<=day)&&(!cut||r.seen.slice(0,10)<=cut);
    let scopes=root.scopes;
    const patches=[];
    const result=r=>({scopes,asof:r.day,seen:r.seen,daily:(k,entry)=>{
      if(!entry)return [];
      let {rows=[],changes={}}=entry;
      for(const date of patches)rows=replayRows(rows,changes[date],'',date);
      return rows;
    }});
    if(eligible(latest))return result(latest);
    for(const edition of latest.editions){
      const range=edition.day;
      scopes=Object.fromEntries(Object.entries(edition.scopes).map(([k,delta])=>{
        const src=scopes[k]||{};
        return [k,{...src,...delta,
          recent:replayRows(src.recent,delta.recent,edition.first,range),
          monthly:replayRows(src.monthly,delta.monthly,'',range.slice(0,7))}];
      }));
      patches.push(range);
      if(eligible(edition))return result(edition);
    }
    return null;
  };

  window.flowLeverage = function({data,X,privateView,body,toolbar,select,val,chart,el,table,note,gaps,securities,format,opts,render,charts,lib,axisName,overlay,asOf,onDay,knownBy}) {
    const book=data.flowLeverage;
    const cut=knownBy===undefined?asOf:knownBy;
    if(book?.observedOn){
      const current=book.availableAt?.slice(0,10)<=book.observedOn;
      const known=!cut?book:current&&book.observedOn<=cut&&book.asof<=cut?book:
        book.editions?.length?knownAt(book,cut):null;
      if(onDay){
        const label=el('label','资料时点',toolbar), pick=el('select',null,label);
        pick.setAttribute('aria-label','两融资料时点');
        pick.append(new Option('最新（含补录）','latest'));
        const days=new Set([book.observedOn,...(book.editions||[]).map(x=>x.header.asof)]);
        if(asOf)days.add(asOf);
        for(const d of [...days].sort().reverse())pick.append(new Option(d+' 当日已知',d));
        if(asOf&&!cut)pick.append(new Option(asOf+' 事后复盘','revised'));
        pick.value=asOf?(cut?asOf:'revised'):'latest';
        pick.onchange=()=>{if(pick.value!=='revised')onDay(pick.value==='latest'?null:pick.value,'original')};
      }
      if(!known){
        note('该日尚无可还原的两融版本。最早保存的资料时点是 '+(book.editions?.at(-1)?.header.asof||book.observedOn)+'，不使用后来补齐的数据。');
        return;
      }
      if(cut){
        data={...data,flowLeverage:known,asof:known.asof,observedOn:known.observedOn};
        note('历史回看 · 仅使用 '+known.observedOn+' 当日及此前已收到的资料，未纳入后续补录。');
      }
    }
    const stamp=data.asof||data.flowLeverage?.asof;
    const cutoff=asOf&&asOf<stamp?asOf:stamp;
    if (!cutoff) { note('暂无已核验的两融统计日。'); return; }
    const snapshot = data.flowLeverage;
    const dated = !!snapshot?.observedOn;
    if (dated && (snapshot.asof !== stamp || snapshot.observedOn < stamp ||
        !snapshot.availableAt||snapshot.availableAt.slice(0,10) > snapshot.observedOn ||
        (data.observedOn && snapshot.observedOn > data.observedOn))) {
      note('两融批次与回看日期不匹配，未使用后续补录值。');
      return;
    }
    if(cut&&!dated){note('缺少当时版本，不使用后来补录值。');return}
    const extra = snapshot || {};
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
    const cashFlags = dated ? Object.entries(extra.cashQuality || {}) :
      (data.supplement?.cashEvidence?.rows || []);
    const flagged = cashFlags.filter(([d]) => d >= from && d <= accountEnd && detail.has(d));
    if (flagged.length) {
      const datesFor = key => flagged.filter(r => r[1] === key).map(r => r[0]).sort();
      const conflicts = datesFor('inconsistent'), review = datesFor('review');
      const reasons = [
        conflicts.length && '组成矛盾：' + conflicts.join('、'),
        review.length && '现金占比达到 99%，待核：' + review.join('、')
      ].filter(Boolean);
      note('现金担保物 · 以下日期的原始日值留空，不替换为担保物总额。' + reasons.join('；') + '。');
    }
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
    function strip(items,integerCounts=false) {
      const row=el('div',null,body,'fr-strip');
      for(const [name,value,unit,caption,tone,bounded] of items) {
        const item=el('div',null,row,'fr-metric');
        el('span',name,item);
        const count=integerCounts&&unit===' 家'&&Number.isInteger(value);
        el('strong',finite(value)?(count?value.toLocaleString('zh-CN'):format(value))+unit:'未披露',item,tone);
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
      return node;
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
  function cutoff(asOf,latest,f,body,el,terms=false) {
    if(asOf==null)return f.asof;
    const block=el('div',null,body,'fr-pin');
    const day=iso(asOf)?(asOf<f.asof?asOf:f.asof):null;
    el('strong',day?'回看至 '+(terms?asOf:day)+' · 北京时间日末':'回看日期无效，未展示数据',block);
    if(day && day!==asOf)el('span',terms?'行情截至 '+day+' · 公告按各版可知日显示':'所选日期晚于数据截止日',block);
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

  // An announcement can arrive after the last market close. Match the edition
  // selected by flowContinuity, not the valuation day's legacy announcement list.
  function announcementAt({data,body,asOf,knownBy}) {
    const book=data.flowContinuity;
    const day=body.querySelector('[data-field="continuityDay"]')?.value;
    const cut=(typeof knownBy==='function'?knownBy():knownBy)??asOf??book.observedOn;
    if(!iso(day)||!iso(cut)||!iso(book.observedOn)||day>book.asof||book.asof!==data.asof||
       (asOf!=null&&(!iso(asOf)||day>asOf)))return null;
    const until=[cut,asOf??cut,book.observedOn].sort()[0];
    const editions=book.panels.filter(r=>r.day===day);
    const version=editions.filter(r=>iso(r.available)&&day<=r.available&&r.available<=until&&
      r.availableAt?.slice(0,10)===r.available&&r.availableAt.endsWith('+08:00')&&
      Number.isFinite(Date.parse(r.availableAt))).sort((a,b)=>a.availableAt.localeCompare(b.availableAt)).at(-1);
    if(!version)return null;
    // issuerRows has no receipt ID. A recomputed comparison can reuse the same
    // source, but different source receipts with identical totals are ambiguous.
    const unique=editions.every(r=>r===version||version.receivedAt&&version.sourceAt&&
      version.receivedAt===r.receivedAt&&version.sourceAt===r.sourceAt);
    return {version,until,unique};
  }

  // Local drill-down reuses the exact panel rows; never infer names from another tape.
  function addedIssuers(book,index,name,drop,warning) {
    const records=book.details?.[index];
    if(!Array.isArray(records)||records.length!==book.panels[index].total?.[1]||!Array.isArray(book.catalog))return;
    const current=new Set(), byCode=new Map();
    for(const [id,amount,band,,,,close,initial] of records) {
      const meta=book.catalog[id];
      if(!meta?.[0]||!finite(amount)||amount<=0||![0,1,2].includes(band)||
         !finite(close)||!finite(initial)||close<=0||initial<=0)return;
      if(name!=='全部质权方'&&meta[12]!=='证券公司')continue;
      if(name==='券商 · 控股股东'&&meta[7]!=='是')continue;
      const code=meta[0];
      if(band>=(warning?1:2)) {current.add(code);continue;}
      // Same inclusive comparison and relative tolerance as flow_risk._step.
      const x=close*(100-drop), y=initial*(warning?64:56);
      if(x>y&&x-y>Math.max(x,y)*1e-13)continue;
      if(!byCode.has(code))byCode.set(code,[code,meta[1],null,0,0]);
      const r=byCode.get(code);
      r[3]++;r[4]+=amount;
    }
    const rows=[...byCode.values()].sort((a,b)=>b[4]-a[4]||a[0].localeCompare(b[0]));
    const split=[current.size,0,0,0,0,0,0,null];
    for(const r of rows) {
      const repeat=current.has(r[0]), i=repeat?4:1;
      r[2]=repeat?'存量加压':'新增公司';
      split[i]++;split[i+1]+=r[3];split[i+2]+=r[4];
    }
    if(rows.length>=10)split[7]=pct(rows.slice(0,10).reduce((t,r)=>t+r[4],0),split[3]+split[6]);
    return {rows,split};
  }

  function issuerPressure(ctx,risk,name,b,step,day,j,strip,fold) {
    const {data,privateView,select,body,el,note,format,securities}=ctx;
    const book=data.flowThresholds, local=privateView&&data.audience==='local';
    if(book?.schema!=='pledge-thresholds/1'||book.asof!==data.asof||!iso(book.observedOn)||
       !Array.isArray(book.panels)||!iso(risk.available)||risk.available>day||risk.available>book.observedOn)return;
    const index=book.panels.findLastIndex(p=>p.day===risk.day&&p.available===risk.available&&
      p.lower===risk.lower&&(!p.superseded||iso(p.superseded)&&p.superseded>day));
    if(index<0)return;
    const p=book.panels[index], pressure=p.issuerStress?.[name];
    if(!pressure&&!local)return; // Legacy public packages contain no company split.
    const tools=el('div',null,body,'etfb-controls fr-issuer-controls');
    const line=select('issuerLine','触线公司拆分',['平仓线','预警线'],'平仓线',tools);
    const warning=line==='预警线', drop=step[0], offset=warning?3:9;
    const n=step[offset], value=step[offset+1];
    if(!drop||n===0&&value===0) {note('该档没有新增触线公告，不计算公司集中度。');return;}
    const detail=local?addedIssuers(book,index,name,drop,warning):null;
    const split=pressure?.[warning?0:1]?.[drop]??(local&&!pressure?detail?.split:null);
    const same=(a,b)=>a===b||finite(a)&&finite(b)&&Math.abs(a-b)<=1e-7;
    if(!Array.isArray(split)||split.length!==8||!Number.isInteger(n)||!(value>0)||
       ![0,1,2,4,5].every(k=>Number.isInteger(split[k])&&split[k]>=0)||
       ![3,6].every(k=>finite(split[k])&&split[k]>=0)||
       split[2]+split[5]!==n||!same(split[3]+split[6],value)||split[0]<split[4]||
       split[1]>split[2]||split[4]>split[5]||split[0]+split[1]>b.companies||
       (!local&&[split[1],split[4],split[0]-split[4]].some(k=>k>0&&k<3))||
       (local&&(!detail||!split.every((x,i)=>same(x,detail.split[i]))))) {
      note('该档公司分组受保护或未能与原压力表核对，不作拆分。');return;
    }
    const [base,fresh,n1,v1,repeat,n2,v2,share]=split;
    const showShare=finite(share)&&share>0&&share<=100&&fresh+repeat>=(local?10:13);
    const caption=(records,amount)=>j===1?records.toLocaleString('zh-CN')+' 条':format(amount)+' 亿元';
    strip([['触线公司合计',base+fresh,' 家','当前 '+base.toLocaleString('zh-CN')+' 家'],
           ['新增公司',fresh,' 家',caption(n1,v1),'fr-danger'],
           ['存量加压',repeat,' 家',caption(n2,v2),'fr-warn'],
           ['新增市值前十占比',showShare?share:null,'%','按标的公司合并',null,true]],true);
    body.lastElementChild.classList.add('fr-issuer-split');
    note(name+' · '+risk.day+' 估值，'+risk.available+' 可知。再跌 '+drop+'% 触及'+line+
      '的新增公告涉及 '+(fresh+repeat).toLocaleString('zh-CN')+' 家；存量加压指已有其他公告触线，只计本次新增部分。不是实际平仓。');
    if(local) {
      const box=fold('本机 · 新增触线公司明细 · '+line+' · '+drop+'%');
      box.classList.add('fr-issuer-detail');
      const start=body.children.length;
      securities('新增触线公司',['证券代码','公司','归类','新增公告（条）','新增市值（亿元）','占新增（%）'],
        detail.rows.map(r=>[...r,pct(r[4],value)]));
      box.append(...Array.from(body.children).slice(start));
    }
  }

  window.flowPledge = function(ctx) {
    const {data,privateView,body,select,chart,el,table,note,gaps,securities,format,charts,asOf,latest}=ctx;
    const f=data.flowRisk;
    if(!f || f.asof!==data.asof){note('质押汇总与看板截止日不一致，暂不展示。');return;}
    const day=cutoff(asOf,latest,f,body,el,!!data.flowContinuity);
    if(!day)return;
    const {strip,grid,plot,fold}=tools(body,el,chart,charts,format);
    const risk=vintage(f.replay?.pledges,f.pledge,day,f.asof);
    const reg=vintage(f.replay?.registers,f.register,day,f.asof);
    const check=vintage(f.replay?.checks,f.crossCheck,day,f.asof);
    const orgs=Object.keys(risk.orgs||{});
    const issues=[];
    const jump=body.querySelector&&el('div',null,body,'fi-jump fr-shortcuts');
    function stop(node,label,id){
      if(!node||!jump)return;
      const btn=el('button',label,jump);
      node.tabIndex=-1;node.id='pledge-'+id;node.classList.add('fi-stop');
      btn.type='button';
      btn.onclick=()=>{node.focus({preventScroll:true});node.scrollIntoView({block:'start'})};
    }
    if(day<f.asof && !f.replay)note('旧数据包未保留历史版本。缺少到达日期的质押汇总和公告不回填。');
    if(day<f.asof && f.replay?.maxEventDays)
      note('压力和登记汇总最多回放最近 '+format(f.replay.maxEventDays)+' 个资料更新日。公告期限快照每个观察日仅存末版，晚到或后续替换的版本不倒填。无可用版本不代表零质押。');
    if(orgs.length && risk.day<=day) {
      const name=select('pledgeOrg','质权方样本',orgs,orgs[0]), b=risk.orgs[name];
      stop(el('h3','未解押披露样本 · 阈值情景 · '+risk.day,body),'压力情景','stress');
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
        issuerPressure(ctx,risk,name,b,step,day,j,strip,fold);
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
        const withheld=sector.filter(r=>!finite(r[k])).length;
        if(withheld || !positive.length) {
          const zero=sector.filter(r=>r[k]===0).length;
          // Use the published scenario total, never a sum or residual of protected cells.
          const amount=rank==='全部样本'?sum:current[rank==='预警线及以下'?j:j+6];
          const status=el('div',null,body,'fr-coverage fr-pledge-coverage');
          el('strong',name+' · '+(rank==='全部样本'?'':'当前')+rank+'合计 '+stat(amount,unit),status);
          const counts=[];
          if(positive.length)counts.push(positive.length+' 项为正');
          if(zero)counts.push(zero+' 项为零');
          if(withheld)counts.push(withheld+' 项未披露');
          el('span',sector.length?'已列'+key+' '+sector.length+' 项：'+counts.join(' · '):'暂无可列示的'+key+'分组',status);
          if(!positive.length)el('span','无可排名正值，不代表零风险',status,'fr-gap');
        }
        if(positive.length) {
          const t=table(title+(positive.length>10?' · 前十':''),heads,positive.slice(0,10).map(matrix));
          bars(t,(k-j-1)/2+2,col(positive,k),positive[0][k]);
        }
        if(sector.length>Math.min(10,positive.length))
          table('分组明细 · '+risk.day,heads,sector.map(matrix),fold('展开'+key+'分组 · 含零值与未披露项'));
        if(!privateView)note('只对可披露且大于零的分组排序，不足三家公司及必要的互补项受保护，不代表全样本名次。');
        note('公司可跨组出现。全部质权方包含证券公司；券商 · 控股股东指质权方为证券公司且出质人为控股股东。');
      } else note('该样本无满足估值和展示条件的记录。');
    } else note('截至 '+day+'，包内没有当时可用的未解押公告估值版本，不用后续收盘价或解押状态倒推。');


    if(data.flowThresholds)window.flowThresholds(ctx);
    stop(body.querySelector?.('.ptx'),'参考线与双方','lines');
    if(check.rows?.length) {
      const excess=check.rows[1], unmatched=check.rows[2];
      stop(el('h3','公告与登记同日核对 · 全部质权方 · '+check.day,body),'登记核对','check');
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
      stop(pair,'登记历史','history');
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


    const continuity=data.flowContinuity&&window.flowContinuity(ctx);
    const visible=new Set(f.announcements||[]);
    const observations=(data.pledge||[]).filter(r=>{
      const stamp=f.announcementAvailable?.[r.day];
      return r.day<=day && visible.has(r.day) && (iso(stamp)?stamp<=day:day===f.asof && stamp==null);
    }).sort((a,b)=>a.day.localeCompare(b.day));
    if(continuity) {
      stop(body.querySelector('.plc-root'),'公告与期限','terms');
      stop(body.querySelector('.due-calendar'),'预计结束日','calendar');
      const selected=announcementAt(ctx);
      if(selected&&privateView&&data.audience==='local') {
        const {version,unique}=selected;
        const rows=(data.pledge||[]).filter(r=>r.day===version.day);
        const v=rows.length===1&&rows[0];
        if(unique&&version.issuers>0&&Array.isArray(v?.issuerRows)&&v.issuerRows.length===version.issuers&&
           version.records===v.records&&version.issuers===v.issuers&&
           JSON.stringify(version.groups)===JSON.stringify(v.groups)) {
          securities('本机 · 公司质押公告覆盖 · '+version.day+' · 可知日 '+version.available,
            ['代码','公司','正剩余记录','其中已过预计到期日','最近公告日'],v.issuerRows);
        } else note('未能核对该版公司明细，仅列当时可知的公告汇总。');
      }
    } else if(observations.length) {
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

  const windows={'近六月':6,'近一年':12,'近三年':36,'近五年':60,'全部':0};
  const windowOf=(points,range)=>points.slice(-windows[range]);

  function marketAnalysis(points,scope,known,{body,table,el,note,format,analysis,day},ui) {
    const {plot,grid,fold}=ui;
    const dates=col(points,0), month=dates.at(-1), all=scope==='all';
    const rows=points.map(([m,r])=>{
      const a=analysis?.[m];
      if(!r || !a || !iso(a.available) || a.available>day || a.available!==r.available)return null;
      const prior=known.has(priorMonth(m)) && iso(a.priorAvailable) && a.priorAvailable<=day;
      return {month:m,data:r[scope],metrics:a[scope],a,prior};
    });
    const last=rows.at(-1);
    if(!last)return;
    const {data:x,metrics:t,a,prior}=last;
    const metric=fn=>rows.map(r=>r?fn(r)??null:null);
    const bridge=key=>metric(r=>r.prior?r.metrics.effects?.[key]:null);
    const unit=(v,u)=>finite(v)?format(v)+u:'未披露';
    const panel=el('div',null,body,'fr-month');
    el('strong','备案规模拆解 · '+month,panel);
    const e=prior && t.effects;
    if(e) {
      const signed=v=>(v>0?'+':'')+format(v);
      for(const [k,v] of [['只数影响',e.volumeYi],['单只规模影响',e.ticketYi],['合计环比',e.deltaYi]]) {
        const cell=el('span',k+' ',panel);
        el('b',signed(v)+' 亿元',cell);
      }
    } else el('span','缺相邻可比月或有效备案只数，不拆分。',panel);
    const pair=grid();
    plot(pair,'单只规模 · 新备案与期末存续',dates,[
      ['新备案',metric(r=>r.data.averageWan),'bar',0,{color:ink[1]}],
      ['期末存续',metric(r=>r.metrics.assetsPerFundYi),'line',1,{color:ink[0]}]
    ],['万元/只','亿元/只']);
    if(rows.some(r=>r?.prior && r.metrics.effects)) {
      plot(pair,'新备案规模环比 · 两项贡献',dates,[
        ['只数影响',bridge('volumeYi'),'bar',0,{color:ink[0]}],
        ['单只规模影响',bridge('ticketYi'),'bar',0,{color:ink[2]}],
        ['合计变化',bridge('deltaYi'),'line',0,{color:ink[1]}]
      ],['亿元']);
    }
    note('备案规模＝只数 × 单只平均规模。两项贡献分别用本月与上月的平均单只规模、平均只数加权，交互项各分一半。');
    const density=grid();
    const bands=all && rows.some(r=>finite(r?.metrics.largeFundsPerManager))?[
      ['1 亿以上',metric(r=>r.metrics.largeFundsPerManager)],
      ['其余管理人',metric(r=>r.metrics.restFundsPerManager)]]:[];
    plot(density,'产品密度 · 存续基金数 / 管理人数',dates,[
      [all?'全部':'证券类',metric(r=>r.metrics.fundsPerManager),'line',0,{color:ink[0]}],...bands
    ],['只/家']);
    if(rows.some(r=>r?.prior)) {
      plot(density,'存续基金数变动 · 备案与其他差额',dates,[
        ['新备案',metric(r=>r.data.newFunds),'bar'],
        ['其他差额',metric(r=>r.prior?r.metrics.otherFunds:null),'bar',0,{color:ink[2]}],
        ['存续净变化',metric(r=>r.prior?r.data.change.funds:null),'line',0,{color:ink[1]}]
      ],['只']);
    }
    note((all?(bands.length?'1 亿以上按管理人管理规模划分，其余组含零规模管理人。':'本窗口未披露管理人规模分组。'):'证券类密度为基金分类与管理人分类的总量之比，非逐家匹配。')+
      '其他差额＝存续净变化－新备案，不能据此反推清盘只数。');
    if(a.categories?.length) {
      if(all && rows.filter(r=>r?.a.categories?.length).length>1) {
        const comparison=grid();
        const categories=field=>a.categories.map(({name},i)=>[name,
          metric(r=>r.a.categories?.find(v=>v.name===name)?.[field]),'line',0,{color:ink[i]}]);
        plot(comparison,'三类基金 · 新备案规模占比',dates,categories('share'),['%']);
        plot(comparison,'三类基金 · 单只平均备案规模',dates,categories('averageWan'),['万元/只']);
      }
      table('协会三类基金对照 · '+month,['分类','备案(只)','备案(亿元)','规模占比(%)','单只平均(万元)','存续(只)','存续(万亿元)'],
        a.categories.map(r=>[r.name,r.newFunds,r.newYi,r.share,r.averageWan,r.funds,r.assets]));
      const other=points.at(-1)[1].otherFilings;
      note('占比分母为全部私募当月新备案规模。'+(other?'表 2 另列资产配置和其他类，合计 '+unit(other[0],' 只')+
        '、'+unit(other[1],' 亿元')+'；顾问管理已包含在证券类。':'')+
        '全部备案只数对平，总额减全部分项为 '+unit(a.filingGapYi,' 亿元')+'（独立舍入）。存续三类未必覆盖全部。');
    }
    const detail=fold('密度、备案及存续变化核对 · '+dates[0]+' 至 '+month);
    const valid=rows.filter(Boolean).reverse();
    table('所选口径 · 仅相邻月份计算差额',
      ['统计月','产品密度(只/家)','单只存续(亿元)','单只备案(万元)','存续变化(只)','新备案(只)','其他差额(只)'],
      valid.map(r=>[r.month,r.metrics.fundsPerManager,r.metrics.assetsPerFundYi,r.data.averageWan,
        r.prior?r.data.change.funds:null,r.data.newFunds,r.prior?r.metrics.otherFunds:null]),detail);
    if(all) {
      table('全部管理人 · 通过减注销与存续变化核对',
        ['统计月','通过(家)','注销(家)','通过减注销(家)','存续变化(家)','差额(家)','零规模(家)','1 亿以上组产品占比(%)'],
        valid.map(r=>[r.month,r.data.approved,r.data.cancelled,r.metrics.registeredNet,
          r.prior?r.data.change.managers:null,r.prior?r.metrics.managerGap:null,r.metrics.zeroManagers,r.metrics.largeFundShare]),detail);
      note(month+' 全部管理人：登记通过 '+unit(x.approved,' 家')+'，注销 '+unit(x.cancelled,' 家')+
        (prior && finite(t.managerGap)?'，存续变化与通过减注销的差额为 '+unit(t.managerGap,' 家')+'。':'，本期不作登记净额核对。'));
    } else note('协会未列证券类单独注销数，不以管理人存续变化倒算。');
  }

  function officialPanel(archive, sec, day, ctx, ui) {
    const {body,select,el,table,note,format,issues,back,chooseRange}=ctx;
    const {strip,grid,plot,fold,source}=ui;
    const scope=sec?'securities':'all', label=sec?'证券私募':'全部私募基金';
    const available=archive.rows.map(r=>({...r,available:knownDate(r.released,r.available,r.source,back)}))
      .filter(r=>r.available && r.available<=day && r.month<=r.released.slice(0,7));
    if(!back && archive.missing?.length)issues.push('尚未核齐原件的统计月：'+archive.missing.join('、')+'。');
    if(!available.length){note('截至 '+day+' 暂无已核验的协会月报原件。');return;}
    const month=select('privateReport','协会统计月',available.map(r=>r.month));
    const range=chooseRange();
    const points=windowOf(calendar(available.filter(r=>r.month<=month).map(r=>[r.month,r])),range);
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
    el('strong',label+'市场月报 · '+month,header);
    el('span','协会公布 '+last.released+' · 版本可知日 '+last.available,header);
    el('span',months[0]+' 至 '+month+' · 已核 '+format(points.filter(r=>r[1]).length)+' 期'+
      (windows[range]>points.length?' · 不足所选窗口':''),header);
    for(const [,r] of points)if(r?.coverFunds!=null)
      note(r.month+' 存续总数：原件首页 '+format(r.coverFunds)+' 只，与表 1、表 3 及产品存续正文不一致。采用后三者一致的 '+format(r.all.funds)+' 只。');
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
    const cancelled=sec?null:field('cancelled');
    const showCancelled=cancelled?.some(finite);
    const zeroLabel={show:true,position:'top',fontSize:10,formatter:p=>p.value===0?'0':''};
    const registration=plot(managers,label+' · 管理人登记',months,[
      ['当月通过',field('approved'),'bar',0,{label:zeroLabel}],
      ...(showCancelled?[['当月注销',cancelled,'bar',1,{color:ink[2],label:zeroLabel}]]:[])
    ],showCancelled?['通过(家)','注销(家)']:['家']);
    if(cancelled) {
      const gaps=months.filter((_,i)=>!finite(cancelled[i]));
      if(gaps.length) {
        const status=el('div',null,registration,'fr-coverage fr-cancel-coverage');
        el('strong','注销已披露 '+(months.length-gaps.length)+' / '+months.length+' 期',status);
        const first=gaps[0], last=gaps.at(-1);
        const span=gaps.length===1?first:
          months.indexOf(last)-months.indexOf(first)+1===gaps.length?first+' 至 '+last:gaps.length+' 期';
        el('span',span+' 未披露，不补零、不按存续差额推算',status,'fr-gap');
      }
    }
    const main=grid();
    plot(main,label+' · 期末存续',months,
      [['存续数量',field('funds')],['存续规模',field('assets'),'line',1]],['只','万亿元']);
    plot(main,sec?'证券私募 · 新备案':'私募基金新备案 · 月度',months,
      [['新备案数量',field('newFunds'),'bar'],['新备案规模',field('newYi'),'line',1]],['只','亿元']);
    marketAnalysis(points,scope,known,ctx,ui);
    const mix=grid();
    if(sec) {
      plot(mix,'证券类占全部私募 · 存续',months,[
        ['管理人数',field('managers','share')],['基金数',field('funds','share')],['规模',field('assets','share')]
      ],['%']);
      plot(mix,'证券类占全部私募 · 新备案',months,
        [['数量占比',field('newFunds','share')],['规模占比',field('newYi','share')]],['%']);
    } else if(field('large').some(finite)) {
      plot(mix,'全部私募 · 管理人规模分组',months,
        [['非零规模',field('nonzero')],['1 亿以上',field('large')]],['家']);
      plot(mix,'1 亿以上管理人 · 占全行业比重',months,
        [['管理人数占比',field('largeManagerShare')],['管理规模占比',field('largeShare')]],['%']);
      note('1 亿以上管理人包含在非零规模管理人中。规模占比按协会表 1、表 2 的亿元合计计算。旧版未披露的月份留空。');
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
    table('管理人 · 第 1 页'+(sec?'':'，规模分组仅见新版第 4、5 页'),
      ['统计月','存续(家)','登记通过(家)',...(sec?[]:['注销(家)','非零规模(家)','1 亿以上(家)','其管理规模(亿元)'])],
      shown.map(r=>{const x=r[scope];return [r.month,x.managers,x.approved,...(sec?[]:[x.cancelled,x.nonzero,x.large,x.largeYi])];}),records);
    table('基金存续与备案 · 逐月原件',
      ['统计月','基金数(只)','规模(万亿元)','新备案(只)','新备案(亿元)','单只平均(万元)','产品页','公布日','版本可用日'],
      shown.map(r=>{const x=r[scope];return [r.month,x.funds,x.assets,x.newFunds,x.newYi,x.averageWan,
        r.layout==='tables'?'5、6':String(r.filingPage??6),r.released,r.available];}),records);
    source(last.source,'查看 '+month+' 协会原件',/^https:\/\/www\.amac\.org\.cn\/sjtj\/tjbg\/smjj\//);
    note('管理人登记不等于产品备案，备案不等于成立。存续基金含自主发行和顾问管理，含 FOF。规模受季度末净资产更新、新备案募集等影响，其变化不是净流入或投资收益。');
    note('环比只比相邻月份，同比只比去年同月。可知日不早于公布日与原件网址日期，遇无明确版本日的同址替换则从核验日纳入。缺期不补零。');
  }

  window.flowPrivate = function({data,X,privateView,body,toolbar,select,val,chart,el,table,note,gaps,securities,format,opts,render,charts,lib,axisName,overlay,asOf,latest}) {
    const f=data.flowRisk;
    if(!f || f.asof!==data.asof){note('私募汇总与看板截止日不一致，暂不展示。');return;}
    const reading=window.flowStrategyplus?.reading?.(data,asOf);
    const through=reading?.through||f.asof;
    const requested=cutoff(asOf,latest,{asof:through},body,el);
    if(!requested)return;
    const day=requested<f.asof?requested:f.asof;
    if(requested>day)note('行情及协会资料截至 '+day+'，策略周月报单独核对至 '+requested+'。');
    const back=day<f.asof;
    const ui=tools(body,el,chart,charts,format);
    const {grid,plot,strip,fold,source}=ui;
    const funds=f.funds, issues=[];
    const report=privateView&&data.strategyResearch;
    const research=report&&reading?.local?reading.local.rows:[];
    const jump=el('div',null,body,'fi-jump');
    const section=(label,title)=>{
      const h=el('h3',title,body,'fi-stop fr-section'),link=el('button',label,jump);
      // Keep the date basis in view when jumping to the first strategy panel.
      const prev=h.previousElementSibling;
      const target=prev?.classList.contains('strategy-clock')?prev:h;
      if(target!==h){
        target.id||='private-strategy-clock';
        target.classList.add('fi-stop');
      }
      target.tabIndex=-1;link.type='button';
      link.onclick=()=>{target.focus({preventScroll:true});target.scrollIntoView({block:'start'})};
    };
    section('行业规模','协会月报 · 行业规模与新备案');
    const scope=select('privateScope','基金口径',['私募证券投资基金','全部私募基金'],'私募证券投资基金');
    const sec=scope==='私募证券投资基金';
    let windowName;
    const chooseRange=()=>windowName??=select('privateRange','观察窗口',Object.keys(windows),'全部');
    const edition=funds.amac?.prior?.find(v=>day<=v.through);
    if(funds.amac)officialPanel(edition||funds.amac,sec,day,{body,select,el,table,note,format,issues,back,
      day,analysis:edition?edition.monthAnalysis:funds.monthAnalysis,chooseRange},ui);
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
        const rows=windowOf(calendar(all),chooseRange());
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

    if(reading&&data.flowStrategyplus.localOnly===privateView){
      const ctx={data,privateView,day:reading.end,reading,section,el,body,table,note,select,format,calendar,ui};
      window.flowStrategyplus.controls(ctx,reading);
      if(data.privateBreadth)window.privateBreadth({data,el,note,format,charts,table},{section,grid,plot,strip,day:reading.end,reading});
      if(!window.flowStrategyplus(ctx))note('该版策略资料不完整，暂不展示。');
    }else note('策略资料日期或版本无法核对，暂不展示。');
    const versions=new Map();
    if(privateView)for(const r of [...(funds.priorReadings||[]),...(funds.readings||[])]) {
      // Older snapshots only have the dated survey. A strategy edition needs its own de-duplication rules.
      if(window.strategyLens ? window.strategyLens.includes(research,r,!reading?.local||reading.strict)
                             : report||data.flowStrategyplus)continue;
      const key=JSON.stringify([r[0],r[1],r[2],r[4]]);
      if(iso(r[5]) && r[5]<=day && r[0]<=r[5] && (versions.get(key)?.[5]||'')<r[5])versions.set(key,r);
    }
    const readings=[...versions.values()].sort((a,b)=>b[0].localeCompare(a[0])||b[5].localeCompare(a[5]));
    if(readings.length) {
      section('仓位调查','仓位与经理信心');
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
        const k=sample+' · '+metric+'（'+unit+'）';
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
    const periodNames={'周':'本周','月':'本月','今年以来':'今年以来','年':'近一年'};
    const perf=(funds.performance||[]).filter(r=>Object.hasOwn(periodNames,r.period) && r.end<=day &&
      visibleAt(r.available) && r.n>=(privateView?3:10));
    if(perf.length) {
      const periods=Object.keys(periodNames).filter(p=>perf.some(r=>r.period===p));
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
      const limit=periodsForStrategy.length>1?windows[chooseRange()]:0;
      const boundary=limit?priorMonth(selected.end.slice(0,7),limit-1):'';
      const dates=periodsForStrategy.filter(r=>r.end>=boundary && (r.end<selected.end || r===selected));
      const same=rows.filter(r=>interval(r)===end);
      const peers=[selected];
      if(p==='周' || p==='月')for(const horizon of ['今年以来','年']) {
        const matches=perf.filter(r=>r.period===horizon && r.end===selected.end && r.strategy===strategy &&
          r.size===selected.size && r.n===selected.n && selected.peers?.some(([h,a])=>h===horizon && a===r.start));
        if(matches.length===1)peers.push(matches[0]);
      }
      const refs=unique(dates.flatMap(r=>Object.keys(r.vs)));
      const ref=refs.length?select('navIndex','业绩参照',refs,refs[0]):null;
      const kind=ref?select('navMode','收益口径',['绝对收益','相对超额'],'绝对收益'):'绝对收益';
      const ex=kind==='相对超额', unit=ex?'百分点':'%';
      const net=(r,x)=>!ex?x:finite(r.vs[ref]?.[0])?x-r.vs[ref][0]:null;
      const positive=r=>ex?(r.vs[ref]?.[1]??null):r.positive;
      const rate=ex?'跑赢比例':'正收益占比';
      const history=[];
      dates.forEach((r,i)=>{
        const previous=dates[i-1];
        if(previous && (previous.end!==r.start || r.linkFrom!==previous.start))history.push(null);
        history.push(r);
      });
      const labels=history.map(r=>r?.end??'不可比');
      const trace=get=>history.map(r=>r?get(r):null);
      const report=p==='周'?'私募业绩周报':p==='月'?'私募业绩月报':periodNames[p]+'业绩';
      const name=strategy+' · '+size+' · '+report;
      el('h3',name+' · '+end,body);
      if(selected.available)note('净值截止日 '+selected.end+' · 汇总版本可知日 '+selected.available+'。');

      strip([
        ['有效产品',selected.n,' 只','同起止日复权净值'],
        ['等权'+kind,net(selected,selected.mean),unit,ex?'相对'+ref:'不按规模加权'],
        ['中位数',net(selected,selected.q[2]),unit,'P50'],
        [rate,positive(selected),'%',ex?'严格跑赢'+ref:'收益严格大于零',null,true]
      ]);
      if(peers.length>1) {
        table('同批产品 · 截至 '+selected.end+' · '+kind+'（'+unit+'）',
          ['区间','起日','可知日','样本(只)','等权','P25','中位数','P75',rate+'(%)'],
          peers.map(r=>[periodNames[r.period],r.start,r.available,r.n,net(r,r.mean),
            ...r.q.slice(1,4).map(v=>net(r,v)),positive(r)]));
      }
      if((p==='周'||p==='月') && peers.length<3)
        note('今年以来、近一年仅比较相同截止日、产品、来源和期末复权净值的完整区间。缺少可比区间时不拼接短期收益。');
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
      table('同起止日策略对照 · '+unit,['策略','有效产品(只)','等权','P10','P25','P50','P75','P90',rate+'(%)'],
        same.map((r,i)=>[r.strategy,r.n,net(r,r.mean),...ranges[i],positive(r)]));
      if(dates.length>1)el('h3',report+'长历史 · '+dates[0].start+' 至 '+selected.end+' · '+format(dates.length)+' 期',body);
      const pair=grid();
      plot(pair,name+' · '+kind+'分位',labels,
        [[1,'P25'],[2,'中位数'],[3,'P75']].map(([i,k])=>[k,trace(r=>net(r,r.q[i])),'line',0,{showSymbol:true}]),[unit]);
      plot(pair,name+' · '+rate,labels,[[rate,trace(positive),'bar']],['%']);
      if(ref)plot(body,name+' · 同期绝对收益与'+ref,labels,
        [['样本等权收益',trace(r=>r.mean),'bar'],[ref,trace(r=>r.vs[ref]?.[0]??null),'line',0,{showSymbol:true}]],['%']);
      table('逐期核对 · '+name,['起日','止日','产品(只)','样本收益(%)',...(ref?[ref+'(%)','超额(百分点)','跑赢(%)']:[]),'正收益(%)'],
        [...dates].reverse().map(r=>[r.start,r.end,r.n,r.mean,...(ref?[r.vs[ref]?.[0],finite(r.vs[ref]?.[0])?r.mean-r.vs[ref][0]:null,r.vs[ref]?.[1]]:[]),r.positive]),
        fold('历史样本与对标区间'));
      note('分位数为含端点线性插值。相邻期产品、来源或衔接净值不一致时断线，不连乘为净值。超额＝产品收益减同起止日指数涨跌幅，缺任一端则留空。');
    } else issues.push('截至 '+day+' 暂无逐只复权净值组成的同样本周报。不把月度抽样收益外推成每周净值。');


    const refs=(funds.reference||[]).filter(r=>r[0].slice(0,7)<day.slice(0,7) && visibleAt(funds.referenceAvailable?.[r[0]]));
    if(back)note('协会按公开原件可知日，调查按披露日。净值汇总及市场参照只保留当前版本，晚到、后续修订或缺版本时间的观测不倒填。');
    if(refs.length) {
      section('市场参照','市场参照 · 非私募收益');
      const w=select('privateRefRange','参照区间',['近一年','近三年','近五年','全部'],'全部',el('div',null,body,'etfb-controls'));
      const points=windowOf(calendar(refs),w);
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

// Only apply forward patches up to the selected receipt. No fallback to live cells.
function supplyMatrix(pack, through, visit) {
  const matrix = new Map();
  for (const item of pack.editions) {
    if (item.stamp>through) break;
    for (const id of item.drop) matrix.delete(id);
    for (const [id,...values] of item.set) matrix.set(id,values);
    if (visit) visit(item, matrix);
  }
  return matrix;
}
function supplyPair(a) {
  return [a.slice(0,5),[a[0],a[1],...a.slice(5)]];
}

function supplyEdition(pack, edition) {
  const matrix = supplyMatrix(pack,edition.stamp);
  const {stamp,industryDate,lo,hi} = edition;
  const split = supplyPair;
  const calendar = () => ({stamp,industryDate,months:{},historyMonths:{},week:{days:[]}});
  const plan=calendar(), current=calendar(), books=[plan,current];
  const extra={stamp,industryDate,lo,hi,asof:stamp.slice(0,10),groups:[],
    minCompanies:pack.minCompanies,current};
  Object.assign(current,{groups:[],industrySources:edition.sources,coverage:edition.coverage,
    quantityWindows:edition.windows});
  for (const [id,values] of matrix) {
    const [period,g,k] = pack.keys[id], month=period.slice(0,7);
    const pairs=split(values);
    for (let i=0;i<2;i++) {
      const a=pairs[i];
      if (!period || (g && k) || (period.length===10 && (g || k))) {
        if (a[0]>=pack.minCompanies) (i?current:extra).groups.push([period,g,k,...a]);
        continue;
      }
      const b=books[i].months[month] ??= {days:[],industries:[],types:[]};
      if (period.length===10) b.days.push([period,...a]);
      else if (g) b.industries.push([g,...a]);
      else if (k) b.types.push([k,...a]);
      else b.stats=a;
    }
  }
  for (const [m,seen,...values] of pack.history) {
    if (!(Date.parse(seen)<=Date.parse(stamp)) || plan.months[m]) continue;
    split(values).forEach((a,i)=>{books[i].historyMonths[m]=[a,seen.slice(0,10)];});
  }
  split(edition.week[0]).forEach((a,i)=>{books[i].week.stats=a;});
  for (const [day,...values] of edition.week.slice(1)) {
    split(values).forEach((a,i)=>books[i].week.days.push([day,...a]));
  }
  for (const book of books) for (const month of Object.values(book.months)) {
    month.days.sort((a,b)=>a[0].localeCompare(b[0]));
  }
  return {plan,extra};
}

window.supplyAsOf=(live,pin)=>{
  if(!pin||!live||live.stamp.slice(0,10)<=pin)return live;
  const archive=window.ETF_BOARDS_DATA?.flowSupplyHistory;
  if(archive?.stamp!==live.stamp||archive.version!==1)return null;
  const chosen=archive.editions.findLast(x=>x.stamp.slice(0,10)<=pin);
  return chosen?supplyEdition(archive,chosen).plan:null;
};

// Older packages still hand the single-basis comparison to unlockSameMonth.
window.flowSupply = function({D,root,state,local,head,chapter,statline,chart1,plot,bar,line,axis,dateAxis,table,fmt,ok,sg,select,esc,render,selectedDate,onDay,renderCapital}) {
  const live=D.unlockCalendar, boards=window.ETF_BOARDS_DATA || {};
  const archive=boards.flowSupplyHistory;
  const latest=live?.stamp?.slice(0,10);
  const versions=archive?.version===1 && archive.stamp===live?.stamp && Array.isArray(archive.editions)
    ? archive.editions : [];
  const parentDay=selectedDate();
  const pin=parentDay || (!onDay && state.fsKnownDay) || null;
  const chosen=pin && pin<latest && versions.findLast(v=>v.stamp.slice(0,10)<=pin);
  const past=chosen && supplyEdition(archive,chosen);
  const u=past ? past.plan : live, observed=u?.stamp?.slice(0,10);
  function versionBar() {
    if (!versions.length) return;
    const host=document.createElement('div'), label=document.createElement('label');
    host.className='fsup-versions';
    label.textContent='已知日历';
    const picker=document.createElement('select');
    picker.setAttribute('aria-label','已知日历版本');
    const missing=pin && pin<latest && !chosen;
    if (!missing && observed) host.setAttribute('data-asof',observed);
    function choice(value,title) {
      const option=document.createElement('option');
      option.value=value;
      option.textContent=title;
      picker.append(option);
      return option;
    }
    if (missing) choice('none','此前无归档').disabled=true;
    choice('',latest+' · 最新');
    for (const v of [...versions].reverse()) choice(v.stamp.slice(0,10),v.stamp.slice(0,10));
    picker.value=missing?'none':past?observed:'';
    function pick(day) {
      delete state.um;
      delete state.fsCompare;
      delete state.fsDay;
      if (onDay) onDay(day);
      else { state.fsKnownDay=day; render(); }
    }
    picker.onchange=e=>{e.stopPropagation();pick(picker.value || null);};
    label.append(picker);
    host.append(label);
    if (pin) {
      const reset=document.createElement('button');
      reset.type='button';
      reset.textContent='返回最新';
      reset.onclick=()=>pick(null);
      host.append(reset);
    }
    const info=document.createElement('span');
    info.textContent=missing?'最早归档 '+versions[0].stamp.slice(0,10) :
      pin && pin!==observed?'回看 '+pin+' · 当日无新档，采用 '+observed+' 版本' :
      (versions.length+1)+' 个已知日 · '+versions[0].stamp.slice(0,10)+' 至 '+latest;
    host.append(info);
    root.append(host);
  }
  const months = Object.keys(u?.months || {}).sort();
  if (!observed || !months.length || (pin && observed > pin) || u.industryDate > observed) {
    head('限售股解禁', pin ? '截至 ' + pin + ' 未载入可用的日历快照' : '尚无可核验的日历快照');
    versionBar();
    message('不以较晚的解禁安排回填历史。未取得快照不代表没有解禁。');
    return null;
  }
  const cutoff = pin || observed, current = observed.slice(0, 7);
  const base = months.includes(current) ? current : months[0];
  const supply = past ? past.extra : boards.flowSupply;
  const extra = supply?.stamp === u.stamp && !(supply.asof > cutoff) &&
    supply.industryDate === u.industryDate ? supply : null;
  const currentBook = extra?.current;
  const dual = currentBook?.stamp === u.stamp && currentBook.industryDate === u.industryDate &&
    months.every(k => currentBook.months?.[k]?.stats?.[1] === u.months[k].stats[1]);
  const detail = !past && local && boards.audience !== 'public' && Array.isArray(D.unlockEvents);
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

  function message(text,host=root) {
    const p = document.createElement('p');
    p.className = 'fsup-note';
    p.textContent = text;
    host.append(p);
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
  const controls = select('um', '解禁月份', periods, base)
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
  const complete = (a,i=3) => Number.isInteger(a?.[1]) && a[1]>0 && a[i+1]===a[1] && ok(a[i]);
  // A partial sum is useful for reconciliation, never as a comparable total.
  const comparable = (a,i=3) => complete(a,i) ? a[i] : null;
  const change = (a,b) => complete(a) && complete(b) && b[3]>0 ? (a[3]/b[3]-1)*100 : null;
  const historical = (book,k) => {
    const h=book.historyMonths?.[k];
    return book.months[k]?.stats ?? (h?.[1] && h[1]<=observed ? h[0] : null);
  };
  const signedPct = x => ok(x) ? (x>=.005?'+':'') + fmt(Math.abs(x)<.005?0:x) + '%' : '未披露';
  function readout(title,book,qty,amount,priced) {
    const last = m && !subset ? historical(book,(Number(m.slice(0,4))-1)+m.slice(4)) : null;
    const rate = last ? change(book.months[m].stats,last) : null;
    if (ok(amount) && priced!==s[1]) title+='（有价部分）';
    return [title,number(amount,'亿元'),(ok(rate)?'同比 '+signedPct(rate)+' · ':'') +
      (ok(qty)?number(qty,'亿股'):'股数未单列') + ' · 有价 ' + countText(priced) + '/' + s[1] + ' 批'];
  }
  const countText = x => ok(x) ? String(x) : '未披露';
  head('限售股解禁', '沪深京普通 A 股 · ' + span + ' · 快照 ' + stampText(u.stamp) + '（北京）', controls);
  root.lastElementChild.classList.add('fsup-head');
  versionBar();
  if (s && s[1]) {
    const [n, count, qty, amount, priced] = s;
    const coverage = !subset && dual ? currentBook.coverage?.[m] : null;
    statline(dual ? [
      readout('计划参考市值',u,qty,amount,priced),
      readout('当批参考市值',currentBook,s[5],s[6],s[7]),
      ['涉及公司',ok(n)?fmt(n,0)+' 家':'无法去重',scope+' · '+count+' 批'],
      ['市值差 · 计划减当批',priced===count && s[7]===count && ok(amount) && ok(s[6]) ?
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
  if (dual && u.week?.days?.length===7 && currentBook.week?.days?.length===7 &&
      u.week.days.every((r,i)=>r[0]===currentBook.week.days[i][0])) weekSummary();
  message(dual ? '计划是原安排，当批是本次列示的数量，两者不相加。当批不等于实际上市流通量，解禁不代表卖出。' :
    '仅列计划数量。解禁不代表卖出，后续安排可能修订。');
  const origin = dual && currentBook.industrySources;
  const method=document.createElement('details'), summary=document.createElement('summary');
  method.className='fsup-detail fsup-method';
  summary.textContent='计价口径与行业覆盖'+(origin?' · 全期未映射 '+origin['未映射']+' 批':'');
  method.append(summary);
  root.append(method);
  message('按各批股数 × 来源参考价估算市值，仅汇总有价批次。各批取价日可能不同，快照日后的安排可能修订。',method);
  if (origin) message('全期申万一级 · ' + (u.industryDate || '日期未披露') + '：原映射 ' + origin['原映射'] +
    ' 批，同日全市场行业表补齐 ' + origin['同日补齐'] + ' 批，未映射 ' + origin['未映射'] +
    ' 批。冲突 ' + origin['冲突批次'] + ' 批，不覆盖原分类。',method);
  if (!detail && extra) message('交叉分组至少覆盖 ' + extra.minCompanies + ' 家。单一公司不并列股数和市值，部分股数按相邻解禁日合并；未单列不等于零。',method);
  if (past) message('历史版仅含当时的汇总。可反推单家公司数量的分组不列股数；不沿用最新批次明细或股本比例。');
  if (!extra && !detail) message('未载入同一快照的交叉汇总，仅展示原日历已提供的分组。');

  function weekSummary() {
    const week=u.week, otherWeek=currentBook.week;
    const pairRow=(d,p,c)=>[d,p[0],p[1],p[1]?p[2]:null,c[1]?c[2]:null,
      p[1]?p[3]:null,c[1]?c[3]:null,p[4],c[4]];
    const rows=week.days.map(([d,...p],i)=>pairRow(d,p,otherWeek.days[i].slice(1)));
    rows.push(pairRow('七日合计',week.stats,otherWeek.stats));
    const box=document.createElement('details'), summary=document.createElement('summary');
    box.className='fsup-detail fsup-week';
    const line=document.createElement('span');
    line.className='fsup-week-line';
    const part=(tag,text)=>{
      const node=document.createElement(tag);
      node.textContent=text;
      line.append(node);
    };
    const end=week.days[6][0];
    part('strong','快照起七日 · 全市场');
    part('span',observed+' 至 '+end);
    part('span',countText(week.stats[0])+' 家 / '+countText(week.stats[1])+' 批');
    for (const [label,a] of [['计划',week.stats],['当批',otherWeek.stats]]) {
      part('b',label+' '+(complete(a)?number(a[3],'亿元'):a[1]?countText(a[4])+'/'+a[1]+' 批有价':'未列计划'));
    }
    summary.append(line);
    // Split the seven-day calendar only when its published batch counts reconcile.
    if (end.slice(0,7)!==current && week.days.every((r,i)=>
        Date.parse(r[0])===Date.parse(observed)+86400000*i && Number.isInteger(r[2]) && r[2]>=0) &&
        total(week.days,2)===week.stats[1]) {
      const split=document.createElement('span');
      split.className='fsup-week-split';
      split.textContent=[current,end.slice(0,7)].map(month=>{
        const rows=week.days.filter(r=>r[0].startsWith(month));
        const first=Number(rows[0][0].slice(8)), last=Number(rows.at(-1)[0].slice(8));
        const span=Number(month.slice(5))+' 月 '+first+(first===last?'':' 至 '+last)+' 日';
        const n=total(rows,2);
        return span+(n?' '+n+' 批':'未列计划');
      }).join(' · ');
      line.append(split);
    }
    box.append(summary);
    root.append(box);
    box.append(table('七日解禁安排 · 全市场',['日期','公司数','批次','计划（亿股）','当批（亿股）',
      '计划市值（亿元）','当批市值（亿元）','计划有价','当批有价'],rows,
      ['','int','int','','','','','int','int']));
  }

  const selectedDays = dates.filter(d => d.startsWith(m));
  const days = selectedDays.map(d => [d, get(d, sector, kind)]);
  const monthly = months.map(d => [d, get(d, sector, kind)]);
  const byValue = (a, b) => (b[1][metric] ?? -1) - (a[1][metric] ?? -1) || cmp(a[0], b[0]);
  const sectors = [...industries].map(g => [g, get(m, g, kind)]).filter(r => r[1]).sort(byValue);
  const categories = [...types].map(k => [k, get(m, sector, k)]).filter(r => r[1]).sort(byValue);
  const value = ([,a]) => metric===3 ? comparable(a) : a?.[1] ? a[metric] : null;
  const other = ([,a]) => metric===3 ? comparable(a,6) : a?.[1] ? a[metric+3]??null : null;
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
    const partial = metric===3 && rows.some(([,a])=>a?.[1] &&
      (a[4]!==a[1] || (paired && a[7]!==a[1])));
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
    }, note + (partial ? '计价不全的市值留空，有价部分见明细。' : '') +
       (daily && !paired ? '蓝色为快照日之后的计划。' : '') +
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
      yAxis:[{...cats, axisLabel:{interval:0, width:both?88:106, lineHeight:14,overflow:'truncate', color:'#31475f',
          fontWeight:active?'bold':'normal',formatter:v=>v===active?'› '+v:v}},
        {...cats, position:'right', axisLabel:{interval:0, color:'#31475f',
          formatter:(_, i) => both ? fmt(data[i][1])+'\n'+(ok(data[i][2])?fmt(data[i][2]):'未披露') :
            fmt(data[i][1], unitName === '批' ? 0 : 2)}}],
      series:both ? [bar('计划',data.map(r=>r[1]),blue),bar('当批',data.map(r=>r[2]),color)] :
        [bar(tag, data.map(r => r[1]), p => active && data[p.dataIndex][0] === active ? accent : color)]
    }, (both?(onPick?'按计划排序，':'')+'上为计划、下为当批。':'')+note, Math.max(135, data.length * (both?38:onPick?27:36) + (both?44:24)));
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
    if (metric===3 && (!complete(s,i) || days.some(([,a])=>a?.[1]&&!complete(a,i)))) return '';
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
  function categoryPanel() {
    pair(() => peers(sectors, true), () => peers(categories, false));
    breakdown('月度解禁规模', '月份', monthly);
    breakdown('逐日解禁日历', '日期', days);
    if (ranges.length) fold('合并日期股数',['起始日期','结束日期','计划（亿股）','当批（亿股）'],ranges,[]);
    breakdown('行业解禁规模', '申万一级', sectors);
    breakdown('限售股份类型', '原始类型', categories);
  }

  const inputCapital = !past && extra?.capital;
  const through = inputCapital?.through, received = inputCapital?.received;
  const isoDay = d => typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  const moveDay=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
  const nextMonth=k=>moveDay(k+'-01',32).slice(0,7)+'-01';
  const aligned=(x,y,n)=>ok(x)&&ok(y)&&Math.abs(x-y)<=(n+1)*0.0000051;
  // Reconcile every intersecting month before accepting a subset of its dates.
  // Retain missing prices and pooled quantities as missing, never monthly residuals.
  function interval(book,start,end,weekly=false) {
    if(!isoDay(start)||!isoDay(end)||end<start)return null;
    const rows=[], periods=[];
    // The exact seven-day vintage stands on its own across a month boundary.
    if(weekly)periods.push(null);
    else for(let k=start.slice(0,7);k<=end.slice(0,7);k=nextMonth(k).slice(0,7))periods.push(k);
    for(const k of periods) {
      const block=weekly?book.week:book.months?.[k], days=block?.days, a=block?.stats;
      if(!Array.isArray(days)||!Array.isArray(a)||!Number.isInteger(a[1])||
         (weekly&&(days.length!==7||end!==moveDay(start,6)))||
         days.some((r,i)=>!Array.isArray(r)||!isoDay(r[0])||(weekly?r[0]!==moveDay(start,i):!r[0].startsWith(k))||
           !Number.isInteger(r[2])||r[2]<0||!Number.isInteger(r[5])||r[5]<0||r[5]>r[2])||
         new Set(days.map(r=>r[0])).size!==days.length||
         total(days,2)!==a[1]||total(days,5)!==a[4])return null;
      if(a[1]&&a[1]===a[4]&&(!days.every(r=>!r[2]||(ok(r[4])&&r[4]>=0))||
         !aligned(total(days.filter(r=>r[2]),4),a[3],days.length)))return null;
      rows.push(...days.filter(r=>r[2]>0&&r[0]>=start&&r[0]<=end));
    }
    const n=total(rows,2), priced=total(rows,5);
    const safe=rows.some(r=>Number.isInteger(r[1])&&r[1]>=Math.max(3,extra.minCompanies||3));
    const value=n&&priced===n&&safe&&rows.every(r=>ok(r[4])&&r[4]>=0)?total(rows,4):null;
    return {rows,n,priced,value,safe};
  }
  function splitIssuers(bucket) {
    if(!detail||boards.audience!=='local'||!bucket?.n||!Array.isArray(extra.batches)||
       extra.batches.length!==D.unlockEvents.length||supplement.size!==extra.batches.length)return null;
    const rows=new Map(bucket.rows.map(r=>[r[0],[]])), byCode=new Map(), seen=new Set();
    for(const r of D.unlockEvents) {
      if(!rows.has(r[0]))continue;
      const id=perBatch(r), v=supplement.get(id);
      if(!v||seen.has(id)||!r[1]||!ok(v[0])||v[0]<0||(v[1]!=null&&(!ok(v[1])||v[1]<0)))return null;
      seen.add(id);
      rows.get(r[0]).push([r[1],v[0],v[1]]);
      if(!byCode.has(r[1]))byCode.set(r[1],{name:r[2],batches:[]});
      byCode.get(r[1]).batches.push([r[0],r[3],v[0],v[1]]);
    }
    for(const [d,firms,n,q,v,priced] of bucket.rows) {
      const items=rows.get(d), pricedRows=items.filter(r=>ok(r[2]));
      if(items.length!==n||new Set(items.map(r=>r[0])).size!==firms||pricedRows.length!==priced||
         (ok(q)&&!aligned(q,total(items,1),n))||(priced&&!aligned(v,total(pricedRows,2),priced)))return null;
    }
    return byCode;
  }
  function picker(host,label,choices,draw) {
    const tools=document.createElement('div'), wrap=document.createElement('label');
    tools.className='etfb-controls fsup-pickers';
    wrap.setAttribute('style','min-width:0;max-width:100%');
    wrap.textContent=label;
    const input=document.createElement('select'), area=document.createElement('div');
    input.setAttribute('aria-label',label);
    input.setAttribute('style','max-width:100%;text-overflow:ellipsis');
    for(const text of choices) {
      const option=document.createElement('option');
      option.textContent=option.value=text;
      input.append(option);
    }
    wrap.append(input);tools.append(wrap);host.append(tools,area);
    input.onchange=e=>{e.stopPropagation();area.replaceChildren();draw(input.value,area);};
    draw(choices[0],area);
  }
  function rolling() {
    if(!dual||![extra.lo,extra.hi,cutoff].every(isoDay))return;
    if(cutoff<extra.lo||cutoff>extra.hi) {
      message('所选日期在已核日历范围之外，不计算滚动窗口。');
      return;
    }
    const fields=[], menu=new Map();
    const spanDays=from=>Math.round((Date.parse(extra.hi)-Date.parse(from))/86400000)+1;
    for(const n of [7,30,90]) {
      const length=Math.min(n,spanDays(cutoff)), through=moveDay(cutoff,length-1);
      const weekly=n===7&&length===7&&cutoff===observed&&!!currentBook.week?.stats;
      const a=interval(currentBook,cutoff,through,weekly), companies=splitIssuers(a);
      const label=n+' 日'+(length<n?' · 仅覆盖 '+length+' 日':'')+' · 至 '+through;
      const firms=companies?.size??(weekly&&a&&currentBook.week.stats[0]>=3?currentBook.week.stats[0]:null);
      const amount=!a?'覆盖未核齐':!a.n?'未列计划':!a.safe?'未单列':
        ok(a.value)?number(a.value,'亿元'):'估值不全';
      fields.push([label,amount,a?.n&&a.safe?(firms?firms+' 家 · ':'')+a.n+' 批 · 有价 '+a.priced+'/'+a.n:'不计作零']);
      if(companies)menu.set(label,{companies,a});
    }
    message('当批滚动窗口 · 全市场 · '+observed+' 版，自 '+cutoff+' 起含当日。窗口相互重叠，日历截至 '+extra.hi+'。');
    statline(fields);
    root.lastElementChild.classList.add('fsup-rolling');
    const k=cutoff.slice(0,7), stats=currentBook.months[k]?.stats;
    if(stats&&extra.lo<=k+'-01'&&extra.hi>=moveDay(nextMonth(k),-1)) {
      const rest=interval(currentBook,cutoff,moveDay(nextMonth(k),-1));
      if(complete(stats)&&stats[3]>0&&ok(rest?.value))
        message(k+' 当月剩余（含起日） '+number(rest.value,'亿元')+'，占整月 '+fmt(pct(rest.value,stats[3]))+'%。到日不代表实际减持。');
    }
    if(!menu.size)return;
    const box=document.createElement('details'), title=document.createElement('summary');
    box.className='fsup-detail fsup-issuers';
    title.textContent='本机 · 窗口内公司与分批安排';
    box.append(title);root.append(box);
    picker(box,'解禁窗口',[...menu.keys()],(key,host)=>{
      const item=menu.get(key);
      picker(host,'窗口内日期',['全部日期',...item.a.rows.map(r=>r[0])],(day,area)=>{
        const a=day==='全部日期'?item.a:interval(currentBook,day,day);
        const companies=day==='全部日期'?item.companies:splitIssuers(a);
        if(companies)showCompanies(area,a,companies);
        else message('当期批次未核齐。',area);
      });
    });
    function showCompanies(host,a,companies) {
      const ranked=[...companies].map(([code,{name,batches}])=>{
        const cash=batches.every(r=>ok(r[3]))?total(batches,3):null;
        return [code,name,batches.length,total(batches,2),cash,ok(cash)?pct(cash,a.value):null];
      }).sort((x,y)=>(y[4]??-1)-(x[4]??-1));
      if(a.value>0)message('第一家公司占 '+fmt(ranked[0][5])+'%，剔除后 '+number(a.value-ranked[0][4],'亿元')+'。按证券代码去重。',host);
      else message('当批市值不全或为零，不算集中度。',host);
      const make=(label,headers,rows,styles)=>host.append(table(label,headers,rows,styles,null,12));
      make('公司合计',['代码','公司','批次','当批（亿股）','市值（亿元）','占比（%）'],ranked,['','','int']);
      const choices=ranked.map(r=>r[0]+' '+r[1]);
      picker(host,'拆分公司',choices,(name,area)=>{
        const [code]=ranked[choices.indexOf(name)];
        const list=companies.get(code).batches.slice().sort((a,b)=>cmp(a[0],b[0]));
        area.append(table('当批安排 · '+name,['日期','限售类型','当批（亿股）','市值（亿元）'],list));
      });
    }
  }
  rolling();
  function concentration() {
    if (!dual || !extra.hi || !isoDay(cutoff) || !isoDay(extra.hi) || cutoff>extra.hi) return;
    const limit = new Date(Date.parse(cutoff)+89*86400000).toISOString().slice(0,10);
    const end = limit<extra.hi ? limit : extra.hi;
    const fields = [];
    for (const k of months.filter(k=>k>=cutoff.slice(0,7)&&k<=end.slice(0,7))) {
      const {stats:a,days:rows} = currentBook.months[k];
      const valid = Array.isArray(rows) && complete(a) &&
        new Set(rows.map(r=>r[0])).size===rows.length &&
        rows.every(([d,...v])=>isoDay(d)&&d.startsWith(k)&&complete(v)) &&
        total(rows,2)===a[1] && Math.abs(total(rows,4)-a[3])<=(rows.length+1)*0.0000051;
      // Aggregate dates can be protected. Never infer a missing day's amount by subtraction.
      if (!valid) {
        if (a?.[1]) fields.push([k,'暂不比较','计价或逐日覆盖不全']);
        continue;
      }
      const ranked=rows.filter(r=>r[0]>=cutoff&&r[0]<=end).sort((x,y)=>y[4]-x[4]||cmp(x[0],y[0]));
      if (!ranked.length || !(ranked[0][4]>0)) continue;
      const [day,firms,count,,amount]=ranked[0];
      if (!detail && !(firms>=extra.minCompanies)) {
        fields.push([k,'未单列','集中日样本受保护']);
        continue;
      }
      fields.push([day+(ranked[1]?.[4]===amount?' · 并列':''),number(amount,'亿元'),
        count+' 批 · 占整月 '+fmt(pct(amount,a[3]))+'%']);
    }
    if (!fields.length) return;
    message('当批集中日 · 全市场 '+cutoff+' 至 '+end+'（含首日，最长 90 日） · '+
      observed+' 版。各月仅比较窗口内的单日参考市值，占比以整月为分母。');
    statline(fields);
    root.lastElementChild.classList.add('fsup-focus');
  }
  concentration();
  const receiptDay = typeof received==='string' && Number.isFinite(Date.parse(received)) ?
    new Date(Date.parse(received)+8*3600000).toISOString().slice(0,10) : null;
  const capital = inputCapital && isoDay(through) && receiptDay && through<=receiptDay &&
    through<=observed && receiptDay<=cutoff && inputCapital.months &&
    Array.isArray(inputCapital.bands) && inputCapital.bands.length===6 ? inputCapital : null;
  const legacy = !past && !inputCapital;
  const measures = [
    ['before','基准流通 A 股','按占流通股比例'],
    ['total','基准总股本','按占总股本比例'],
    ['same','当日流通 A 股','按当日流通股比例'],
    ['sameTotal','当日总股本','按当日总股本比例']
  ];
  const quantity = x => ok(x) && x>=0 ? x : null;
  const sizeInYi = x => ok(x) && x>0 ? x/1e8 : null;
  const thresholds = [5,10,20,50,100];
  function bucket(x) {
    if (quantity(x)===null) return -1;
    const i=thresholds.findIndex(limit=>x<limit);
    return i<0 ? 5 : i;
  }
  const batches = detail ? D.unlockEvents.filter(r=>r[0].startsWith(m) &&
    (!sector || r[4]===sector) && (!kind || r[3]===kind)) : [];
  const exclusions = Array.isArray(capital?.exclusions) ? capital.exclusions.filter(x=>
    isoDay(x?.day) && isoDay(x.ended) && x.ended<=observed && x.ended<=x.day &&
    typeof x.code==='string' && /^\d{6}(?:\.(SH|SZ|BJ))?$/.test(x.code) && x.day.startsWith(m)) : [];
  const excluded = r => exclusions.find(x=>x.day===r[0] && (x.code===r[1] || x.code===r[1].slice(0,6)) &&
    (!x.kind || x.kind===r[3]));
  function exclusionNote(items) {
    if (!items.length) return;
    const codes=[...new Set(items.map(x=>x.code.slice(0,6)))].join('、');
    const p=document.createElement('p');
    p.className='fsup-note fsup-exclusion';
    p.textContent='原日历保留'+items.length+'笔已摘牌计划('+codes+')，不作为A股新增流通压力，未计入占比分布。';
    const hosts=['www.hkex.com.hk','www.hkexnews.hk','www1.hkexnews.hk','www.sse.com.cn',
      'static.sse.com.cn','www.szse.cn','www.bse.cn','www.cninfo.com.cn','static.cninfo.com.cn'];
    const seen=new Set();
    for (const {source,code,ended} of items) {
      if (!source || seen.has(source)) continue;
      let url;
      try {url=new URL(source);} catch {continue;}
      if (url.protocol!=='https:' || url.username || url.password || !hosts.includes(url.host)) continue;
      seen.add(source);
      const a=document.createElement('a');
      a.href=url.href;
      a.target='_blank';
      a.rel='noopener noreferrer';
      a.textContent=(items.length>1?code.slice(0,6)+' ':'')+ended+' 摘牌公告';
      p.append(a);
    }
    root.append(p);
  }
  const records = new Map();
  const localCapital = detail && capital && Array.isArray(capital.rows);
  if (localCapital) {
    for (const row of capital.rows) {
      if (!Array.isArray(row) || row.length<12) continue;
      const [day,code,type,baseDay,before,totalPct,same,sameTotal,bf,bt,sf,st]=row;
      const id=key(day,code,type);
      if (records.has(id)) { records.set(id,null); continue; }
      // Only an exact batch can supply a denominator. Pct columns are percentage points.
      const reference=isoDay(baseDay) && baseDay<day && baseDay<=through &&
        (day<=through || baseDay===through);
      const closed=day<=through;
      records.set(id,{
        baseDay:reference?baseDay:null,
        before:reference?quantity(before):null, total:reference?quantity(totalPct):null,
        same:closed?quantity(same):null, sameTotal:closed?quantity(sameTotal):null,
        baseFloat:reference?sizeInYi(bf):null, baseTotal:reference?sizeInYi(bt):null,
        dayFloat:closed?sizeInYi(sf):null, dayTotal:closed?sizeInYi(st):null
      });
    }
  }
  const record = r => excluded(r) ? null : records.get(perBatch(r));
  const selectedMonths = months.filter(t=>t.startsWith(m));
  const validCount = n => Number.isSafeInteger(n) && n>=0;
  const sumBins = a => a.reduce((x,y)=>x+y,0);
  function distribution() {
    const filter = !!(subset && localCapital);
    const fields=measures.slice(0,3).map(([name])=>name);
    const result={filter,months:0,batches:0,planned:0,eligible:0,confirmed:0};
    if (filter) {
      result.batches=batches.length;
      result.exclusions=batches.map(excluded).filter(Boolean);
      for (const name of fields) result[name]=Array(6).fill(0);
      for (const r of batches) {
        result.planned+=Number(r[0]>through);
        if (excluded(r)) continue;
        result.eligible++;
        result.confirmed+=Number(r[0]<=through);
        const item=record(r);
        for (const name of fields) {
          const index=bucket(item?.[name]);
          if (index>=0) result[name][index]++;
        }
      }
      return result;
    }
    result.exclusions=exclusions;
    const rows=[];
    for (const month of selectedMonths) {
      const v=capital.months[month];
      const omitted=exclusions.filter(x=>x.day.startsWith(month));
      const count=v?.excluded??omitted.length;
      if (!validCount(v?.batches) || !validCount(v.planned) || v.planned>v.batches ||
          v.batches!==u.months[month].stats[1] || count!==omitted.length) continue;
      // A delisted future plan was never in the population with confirmed closing data.
      const eligible=v.batches-count;
      const confirmed=v.batches-v.planned-omitted.filter(x=>x.day<=through).length;
      if (confirmed<0 || confirmed>eligible) continue;
      rows.push({...v,eligible,confirmed});
      result.batches+=v.batches;
      result.planned+=v.planned;
      result.eligible+=eligible;
      result.confirmed+=confirmed;
    }
    result.months=rows.length;
    for (const name of fields) {
      const valid=rows.length && rows.every(v=>Array.isArray(v[name]) && v[name].length===6 &&
        v[name].every(validCount) && sumBins(v[name])<=(name==='same'?v.confirmed:v.eligible));
      result[name]=valid?capital.bands.map((_,i)=>rows.reduce((n,v)=>n+v[name][i],0)):null;
    }
    return result;
  }

  function capitalPanel() {
    const v=distribution(), {batches:n,planned,eligible,confirmed}=v;
    const range=m || span;
    const tag=v.filter?[range,sector,kind].filter(Boolean).join(' · '):range+' · 全市场';
    section(1,'当批解禁占比',tag);
    if (subset && !v.filter) message('当前行业或类型没有分档明细。以下仅为 '+range+' 全市场月度汇总，不代表所选分组。');
    exclusionNote(v.exclusions);
    if (!v.filter && v.months<selectedMonths.length) message('月度批次可核对 '+v.months+' / '+
      selectedMonths.length+' 个月，仅计匹配月份，缺月不补零。');
    if (!n) { message(tag+' 未取得可核对的股本分档。'); return; }
    message('分子为当批股数，不是计划股数。已收盘批次用解禁前一交易日的股本；未来或未收盘的可计批次（'+
      (eligible-confirmed)+' 批）以 '+through+' 收盘股本为参考。');
    const baseName='占流通 A 股', totalName='占总股本';
    function node(parent,tag,text,cls) {
      const el=document.createElement(tag);
      if (text!=null) el.textContent=text;
      if (cls) el.className=cls;
      parent.append(el);
      return el;
    }
    const panel=node(root,'div',null,'fsup-capital');
    const counted = bins => bins && sumBins(bins)>0;
    if (counted(v.before) || counted(v.total)) {
      const columns=[[baseName,v.before,color],[totalName,v.total,accent]];
      const c=plot('当批占比分布',tag+' · 批',{
        legend:{top:0,left:0,selectedMode:false,itemWidth:12,itemHeight:8,
          textStyle:{fontSize:11,color:'#385265'}},
        grid:{left:83,right:44,top:31,bottom:4,containLabel:false},
        tooltip:{trigger:'axis',confine:true,renderMode:'richText',axisPointer:{type:'shadow'},
          valueFormatter:x=>ok(x)?fmt(x,0)+' 批':'未披露'},
        xAxis:{type:'value',min:0,minInterval:1,splitNumber:3,
          axisLabel:{show:false},axisTick:{show:false},axisLine:{show:false},
          splitLine:{lineStyle:{color:'#e4ecef'}}},
        yAxis:{type:'category',inverse:true,data:capital.bands,axisTick:{show:false},
          axisLine:{show:false},axisLabel:{interval:0,color:'#374f61',fontSize:11,margin:9}},
        series:columns.map(([name,bins,paint])=>({
          ...bar(name,counted(bins)?bins:capital.bands.map(()=>null),paint),
          barWidth:10,barGap:'40%',itemStyle:{color:paint,borderRadius:[0,2,2,0]},
          label:{show:true,position:'right',distance:4,fontSize:11,fontWeight:600,color:'#29465a',
            formatter:p=>ok(p.value)?fmt(p.value,0):''}
        }))
      },'各档含下限、不含上限。100% 计入末档；超过 100% 表示当批股数超过基准流通 A 股。',282);
      panel.append(root.lastElementChild);
      c?.resize();
    } else {
      node(panel,'p',eligible?'基准日股本未覆盖，无法统计分布。':'剔除摘牌计划后没有可统计批次。','fsup-note');
    }
    const info=node(panel,'div',null,'fsup-cap-info');
    node(info,'h4','覆盖与高占比批次');
    const counts=node(info,'div',null,'fsup-cap-counts');
    for (const [name,amount] of [['日历批次',n],['未来或未收盘',planned],['纳入范围',eligible]]) {
      const box=node(counts,'div');
      node(box,'span',name);
      node(box,'strong',ok(amount)?fmt(amount,0)+' 批':'未披露');
    }
    const matrix=node(info,'table');
    matrix.setAttribute('aria-label','当批占比覆盖与高占比批数');
    const h=node(node(matrix,'thead'),'tr');
    for (const title of ['分母','有值 / 范围','≥20%','≥100%']) node(h,'th',title).scope='col';
    const body=node(matrix,'tbody');
    for (const [name,title] of measures.slice(0,3)) {
      const bins=v[name], line=node(body,'tr');
      node(line,'th',title).scope='row';
      node(line,'td',bins?sumBins(bins)+' / '+(name==='same'?confirmed:eligible):'未披露');
      for (const pos of [3,5]) node(line,'td',counted(bins)?fmt(sumBins(bins.slice(pos)),0):'未披露');
    }
    node(info,'p','iFinD及公司公告补核 · 股本截至 '+through+' · 接收 '+stampText(received)+'（北京）','fsup-note');
    node(info,'p','当日流通 A 股只计已确认收盘的解禁批次。更换分母会改变占比，不代表股东卖出。','fsup-note');
    fold('当批占比六档核对 · '+tag,['占比区间','基准流通 A 股（批）','基准总股本（批）','当日流通 A 股（批）'],
      capital.bands.map((band,i)=>[band,...[v.before,v.total,v.same].map(a=>counted(a)?a[i]:null)]),
      ['','int','int','int']);
  }

  const sup = legacy ? boards.supplement : null, sourceDay = sup?.unlockAsOf;
  const independent = sourceDay && sourceDay <= cutoff && sourceDay <= observed;
  const linked = legacy && detail && extra?.ratioStamp?.slice(0,10)===observed && Array.isArray(extra.ratios);
  const ratios = new Map(linked ? extra.ratios.map(([d,code,k,v])=>[key(d,code,k),v]) : []);
  function sourcePanel() {
    section(1,'旧版来源核对',scope);
    message('东财 FREE_RATIO 原字段，仅按来源百分数展示，分母未核验。不能据此判断流通 A 股或总股本占比。');
    const bandMonths=independent?selectedMonths.filter(k=>bands.some(b=>sup.unlockBands?.[k]?.[b]>0)):[];
    function histogram(names, counts, title, note) {
      return plot(title, '批', {
        grid:{left:4,right:10,top:24,bottom:6,containLabel:true}, legend:{show:false},
        xAxis:{...dateAxis(names),axisLabel:{interval:0,fontSize:11,formatter:k=>k.replace('至不足','至\n不足')}},
        yAxis:{...axis(''),minInterval:1,splitNumber:3},
        series:[{...bar('来源批次',counts,p=>[color,blue,accent,'#adb6c0'][p.dataIndex]),
          label:{show:true,position:'top',color:'#31475f'}}]
      },note,184);
    }
    function market() {
      if (!bandMonths.length) {message('当前月份没有同口径来源分档。');return;}
      const counts=bands.map(k=>bandMonths.reduce((n,t)=>n+(sup.unlockBands[t][k]??0),0));
      return histogram(bands,counts,'全市场 · 东财原字段分布',
        scope+' · '+sourceDay+' 归档，覆盖 '+bandMonths.length+' 个月。全市场汇总，不随行业或类型筛选。');
    }
    if (linked && batches.length) {
      const values=batches.map(r=>ratios.get(perBatch(r)));
      const counts=bands.map(k=>values.filter(x=>band(x)===k).length);
      pair(market,()=>histogram([...bands.slice(0,3),'无匹配值'],counts,'当前筛选 · 东财原字段分布',
        '旧版核对 · '+stampText(extra.ratioStamp)+'（北京），'+values.filter(ok).length+' / '+batches.length+' 批匹配。'));
    } else market();
  }
  if (capital) {
    capitalPanel();
    section(2,'行业与限售类型',scope+' · '+label);
  }
  categoryPanel();
  if (legacy) sourcePanel();
  else if (!past && !capital) message('股本资料与当前日历日期不一致，未采用后续数据或旧比例。');
  if (!past && extra && typeof renderCapital==='function') {
    renderCapital({root,stamp:u.stamp,asof:cutoff,month:m,industry:sector,kind,privateView:detail});
  }
  const amountSort='按参考市值', currentSort='按当批参考市值', sourceSort='按东财原字段';
  const ratioSorts=localCapital?measures.map(([name,label,id])=>[id,'按'+label+'占比']):[];
  if (linked && state.unlockSort==='按占流通股比例') state.unlockSort=sourceSort;
  const sortControl=()=>select('unlockSort','排序',[[amountSort,'按计划参考市值'],
    ...(dual?[currentSort]:[]),...ratioSorts,...(linked?[[sourceSort,'按东财原字段（核对）']]:[])],amountSort);
  const descending = j => (a,b) => (b[j]??-1)-(a[j]??-1);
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
    section(capital?3:2,'个股与解禁批次',[scope,sector,kind].filter(Boolean).join(' · '),sortControl());
    const chosenRatio=localCapital && measures.find(x=>x[2]===state.unlockSort);
    const [measure,measureLabel]=chosenRatio || measures[0];
    const sourceRank=linked && state.unlockSort===sourceSort;
    const byRatio=!!chosenRatio || sourceRank;
    const byCurrent=dual && state.unlockSort===currentSort;
    const displayName=r=>excluded(r)?r[2]+'（已摘牌）':r[2];
    const ratio=r=>localCapital ? record(r)?.[measure]??null : ratios.get(perBatch(r))??null;
    const money=r=>byCurrent?supplement.get(perBatch(r))?.[1]??null:r[7];
    const score=byRatio?ratio:money;
    const order=(a,b)=>(score(b)??-1)-(score(a)??-1) || cmp(a[0],b[0]) || cmp(a[1],b[1]);
    if (capital && !localCapital) message('本版只含月度股本汇总，不显示逐批占比。');
    const companies=new Map();
    for (const r of batches) {
      if (!companies.has(r[1])) companies.set(r[1],[]);
      companies.get(r[1]).push(r);
    }
    const leaders=[];
    for (const [code,rows] of companies) {
      const a=stats(rows), [,count,qty,,priced,units]=a;
      const amount=comparable(a), batchAmount=comparable(a,6);
      // Every ratio for a leader belongs to the very same peak batch, not a sum or independent maxima.
      const peak=rows.filter(r=>ok(ratio(r))).sort((a,b)=>ratio(b)-ratio(a) || cmp(a[0],b[0]))[0];
      const best=peak?ratio(peak):null;
      const name=rows.every(excluded)?displayName(rows[0]):rows[0][2], industry=rows[0][4];
      const amounts=[qty,...(dual?[units]:[]),amount,...(dual?[batchAmount]:[]),priced];
      const values=[code,name,industry,count,...amounts];
      if (localCapital) {
        const entry=peak && record(peak);
        values.push(peak?.[0]??null,peak?.[3]??null,entry?.baseDay??null,
          ...measures.map(([k])=>entry?.[k]??null));
      } else if (legacy) values.push(best,peak?.[0]??null,peak?.[3]??null);
      leaders.push({code,name,amount,batchAmount,values,score:byRatio?best:byCurrent?batchAmount:amount});
    }
    const top=leaders.filter(r=>ok(r.score)).sort((a,b)=>b.score-a.score || cmp(a.code,b.code)).slice(0,10);
    if (top.length) {
      const metricName=sourceRank?'东财原字段（核对）':chosenRatio?'单批占'+measureLabel:
        byCurrent?'按当批参考市值':'按计划参考市值';
      rank('个股前十',metricName,top.map(x=>[x.name+'\n'+x.code,...(dual && !byRatio?
        [x.amount,x.batchAmount]:[x.score])]),byRatio?'%':'亿元',byRatio?
        '每家公司取最高单批，不跨批相加。':'公司按代码去重，计价不全的市值不排名。');
      const fields=['代码','公司','申万一级','批次','计划（亿股）',...(dual?['当批（亿股）']:[]),
        '计划市值（亿元）',...(dual?['当批市值（亿元）']:[]),'计划有价批次'];
      if (localCapital) fields.push('解禁日','限售类型','基准日',...measures.map(([,label])=>label+'（%）'));
      else if (legacy) fields.push('东财原字段峰值（%）','对应日期','对应类型');
      fold(localCapital?'前十公司 · '+measureLabel+'占比最高批次':legacy?'前十公司与最高比例批次':'前十公司解禁规模',
        fields,top.map(x=>x.values),dual?['','','','int','','','','','int']:['','','','int','','','int']);
    } else message('当前筛选没有可排名的'+(byRatio?'单批占比。':'有价批次。'));
    const dayOptions=[...new Set(batches.map(r=>r[0]))].sort();
    const bandOptions=localCapital ? capital.bands : bands.slice(0,3);
    const missing='未披露';
    const filters=select('fsDay','解禁日',[[all,'全部日期'],...dayOptions],all)
      + (localCapital || linked ? select('fsBand',localCapital?measureLabel+'分档':'东财原字段分档',
          [[all,'全部比例'],...bandOptions,[missing,'未披露或未匹配']],all):'')
      + select('fsPrice','计价状态',[[all,'全部批次'],['yes','已计价'],['no','未计价']],all)
      + (localCapital?select('fsColumns','明细口径',['当批占比','股本分母','解禁规模'],'当批占比'):'');
    section(capital?4:3,'本机公司解禁明细',localCapital?'股本截至 '+through+' · 分母单位：亿股':'按解禁批次',filters);
    const bandOf=r=>localCapital?bandOptions[bucket(ratio(r))]??missing:band(ratio(r));
    const rows=batches.filter(r=>(state.fsDay===all || r[0]===state.fsDay)
      && (!(localCapital || linked) || state.fsBand===all || bandOf(r)===state.fsBand)
      && (state.fsPrice===all || ok(money(r))===(state.fsPrice==='yes'))).sort(order);
    if (localCapital && state.fsColumns!=='解禁规模') {
      const baseView=state.fsColumns==='股本分母';
      const orderOfFields=[measures.find(x=>x[0]===measure),...measures.filter(x=>x[0]!==measure)];
      const fields=baseView?['基准流通 A 股','基准总股本','当日流通 A 股','当日总股本'].map(x=>x+'（亿股）'):
        orderOfFields.map(([,label])=>'占'+label+'（%）');
      searchable(root,'解禁批次排名',['公司','代码','解禁日',...fields,'基准日','取值方式','当批（亿股）',
        '限售类型','申万一级'],rows.map(r=>{
        const entry=record(r);
        const values=baseView?['baseFloat','baseTotal','dayFloat','dayTotal'].map(k=>entry?.[k]??null):
          orderOfFields.map(([k])=>entry?.[k]??null);
        return [displayName(r),r[1],r[0],...values,entry?.baseDay??null,
          excluded(r)?'已摘牌 · 不计占比':!entry?.baseDay?'未披露':r[0]>through?'最近收盘参考':'前一交易日',
          supplement.get(perBatch(r))?.[0]??null,r[3],r[4]];
      }),[]);
    } else {
      const fields=['解禁日','代码','公司','限售类型','申万一级','计划（亿股）',...(dual?['当批（亿股）']:[]),
        '计划市值（亿元）',...(dual?['当批市值（亿元）']:[]),'参考价（元）',
        ...(legacy?['东财原字段（%）']:[]),...(dual?['行业来源']:[])];
      searchable(root,'解禁批次排名',fields,rows.map(r=>{
        const [qty,amount,origin]=supplement.get(perBatch(r)) || [null,null,null];
        return [r[0],r[1],displayName(r),r[3],r[4],r[5],...(dual?[qty]:[]),r[7],...(dual?[amount]:[]),r[6],
          ...(legacy?[ratio(r)]:[]),...(dual?[origin]:[])];
      }),[]);
    }
    if (independent && sup.unlockFloat?.length) {
      const source=sup.unlockFloat.filter(r=>selectedMonths.includes(r[2].slice(0,7)));
      const box=document.createElement('details'), summary=document.createElement('summary');
      box.className='fsup-detail';
      summary.textContent='东财原字段核对 · '+sourceDay+' · '+scope+'全市场（'+source.length+' 批）';
      box.append(summary);
      root.append(box);
      searchable(box,'独立批次排名',['代码','公司','解禁日','股份类型','补源计划市值（亿元）','东财原字段（%）'],
        source.sort(descending(sourceRank?5:4)),[]);
    }
  }
  const link = document.createElement(past?'span':'a');
  if (!past) link.href = 'https://data.eastmoney.com/dxf/detail.html';
  link.className = 'unlock-link';
  link.textContent = past?'数据来源：东方财富解禁日历归档':'数据来源：东方财富解禁个股明细';
  root.append(link);

  const compareControl = m ? '' : select('fsCompare', '对照月份', months, base);
  section(past ? 1 : (detail ? 4 : 2) + (capital?1:0), '前五年同月对照', '全市场整月 · 不分行业和限售类型', compareControl);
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
    const prior=samples[1][0];
    const position=(title,index) => {
      const amounts=samples.slice(1).map(r=>comparable(r[index])).filter(ok).sort((x,y)=>x-y);
      const now=comparable(samples[0][index]);
      if(!ok(now))return [title,'暂不比较','当月计价不全或未列计划'];
      if(amounts.length!==5)return [title,'暂不比较','前五年完整 '+amounts.length+'/5 期'];
      const med=amounts[2], above=amounts.filter(x=>now>x).length;
      return [title,'高于 '+above+' / 5 年','中位数 '+number(med,'亿元')+
        (med>0?' · 较中位数 '+signedPct(100*(now/med-1)):'')];
    };
    statline([position('计划市值 · '+target,1),position('当批市值 · '+target,2)]);
    root.lastElementChild.classList.add('fsup-position');
    function revisionTrail() {
      const points=[];
      const add=(stamp,a,b)=>{
        const eligible=a?.[1]>0?a:null, ref=b?.[1]>0?b:null;
        points.push([stamp.slice(0,10),eligible?.[1]??null,eligible?.[2]??null,
          comparable(eligible),coverage(eligible),shares(eligible,ref),change(eligible,ref)]);
      };
      if(versions.length) {
        const id=k=>archive.keys.findIndex(([period,g,t])=>period===k&&!g&&!t);
        const monthID=id(target), refID=id(prior);
        // A later backfill must not supply the denominator of an earlier forecast.
        const previous=archive.history.filter(([k])=>k===prior);
        supplyMatrix(archive,u.stamp,(item,matrix)=>{
          if(item.stamp===u.stamp)return;
          const fetchMonth=i=>matrix.has(i)?supplyPair(matrix.get(i))[1]:null;
          const pastRef=previous.findLast(([,seen])=>Date.parse(seen)<=Date.parse(item.stamp));
          const ref=fetchMonth(refID)??(pastRef?supplyPair(pastRef.slice(2))[1]:null);
          add(item.stamp,fetchMonth(monthID),ref);
        });
      }
      add(u.stamp,batch,samples[1][2]);
      const usable=points.filter(r=>r[1]>0);
      if(usable.length<2) {
        message(target+' · 可知的当批月度快照不足两期，不画修订轨迹。');
        return;
      }
      const curves=[['当批股数',5,blue],['当批参考市值',6,color]]
        .filter(([,i])=>points.filter(r=>ok(r[i])).length>=2);
      if(curves.length && typeof line==='function') {
        plot('当批预期修订 · '+target,'同比（%）',{
          xAxis:{...dateAxis(points.map(r=>r[0])),axisLabel:{hideOverlap:true,showMaxLabel:true,
            formatter:d=>d.slice(5)}},yAxis:axis(''),
          grid:{left:6,right:12,top:38,bottom:12,containLabel:true},
          series:curves.map(([name,i,paint])=>line(name,points.map(r=>r[i]),paint,
            {showSymbol:true,symbolSize:5,connectNulls:false}))
        },'横轴为日历可知日，截至 '+observed+'。各版均与当时已收录的 '+prior+
          ' 比较。缺价时市值留空；市值变化也受参考价影响，非实际流通量。',228);
        root.lastElementChild.classList.add('fsup-revisions');
      } else message('同期基数不足，不画同比轨迹。');
      fold('当批修订明细 · '+target,['可知日','批次','当批（亿股）','参考市值（亿元）','有价 / 批次',
        '股数同比（%）','市值同比（%）'],points.slice().reverse(),['','int','','','','sign','sign']);
    }
    revisionTrail();
    function attribution() {
      const previous=new Map();
      for(const v of versions) {
        const d=v.stamp?.slice(0,10);
        if(isoDay(d)&&d<observed&&Date.parse(v.stamp)<Date.parse(u.stamp)&&
           isoDay(v.industryDate)&&v.industryDate<=d&&isoDay(v.lo)&&isoDay(v.hi)&&
           v.lo.slice(0,7)<=target&&v.hi.slice(0,7)>=target)previous.set(d,v);
      }
      if(!previous.size||![extra.lo,extra.hi,cutoff].every(isoDay))return;
      const host=document.createElement('div');
      host.className='fsup-attribution'; root.append(host);
      picker(host,'对照旧版',[...previous.keys()].sort().reverse(),(day,area)=>{
        const old=supplyEdition(archive,previous.get(day)).extra;
        const first=target+'-01', last=moveDay(nextMonth(target),-1);
        const start=[first,old.lo,extra.lo].sort().at(-1);
        const end=[last,old.hi,extra.hi].sort()[0];
        if(start>end) {message('两版无共同覆盖区间。',area);return;}
        const bounds=start===first&&end===last?'整月':'共同覆盖段';
        const rows=[], intervals=[];
        const value=a=>!a?'覆盖未核齐':!a.n?'未列计划':!a.safe?'未单列':!ok(a.value)?'缺价':a.value;
        const pair=(name,lo,hi)=>{
          if(lo>hi)return;
          const before=interval(old.current,lo,hi), after=interval(currentBook,lo,hi);
          const a=value(before), b=value(after), full=ok(a)&&ok(b);
          const delta=full?b-a:null;
          rows.push([name,lo===hi?lo:lo+' 至 '+hi,a,b,delta,full&&a>0?100*delta/a:null]);
          intervals.push({name,before,after,delta});
        };
        pair(bounds,start,end);
        if(cutoff>=start&&cutoff<=end) {
          pair('选日前',start,moveDay(cutoff,-1));
          pair('选日当天',cutoff,cutoff);
        }
        const next=cutoff<start?start:moveDay(cutoff,1);
        if(next>start)pair('共同未来',next,end);
        const future=next<=end?rows.at(-1):null;
        const rate=r=>ok(r?.[4])?number(r[4],'亿元')+'（'+signedPct(r[5])+'）':'不比较';
        message(day+' 版至 '+observed+' 版 · '+target+' 当批参考市值 · '+bounds+'变化 '+rate(rows[0])+
          (next===start?'，全段在选日之后。':future?'；选日后变化 '+rate(future)+'。':'，已无共同未来日期。'),area);
        const box=document.createElement('details'), summary=document.createElement('summary');
        box.className='fsup-detail';summary.textContent='修订归因 · 按 '+cutoff+' 分段及逐日核对';
        box.append(summary);area.append(box);
        const units=['变化（亿元）','变动（%）','旧版（亿元）','本版（亿元）'];
        const view=([label,d,a,b,delta,rate])=>[label,delta,rate,a,b,d];
        box.append(table('两版同区间',['窗口',...units,'共同日期'],rows.map(view),['','sign','sign']));
        message('选日后从次日起算；仅比较两版共同覆盖的日历范围。变化含安排与参考价调整，非实际解禁。',box);
        const {before,after}=intervals[0];
        if(!before||!after)return;
        const map=a=>new Map(a.rows.map(([d,...s])=>[d,s]));
        const a=map(before), b=map(after);
        const dates=[...new Set([...a.keys(),...b.keys()])].sort();
        const min=Math.max(3,old.minCompanies||3,extra.minCompanies||3);
        const list=[];
        for(const d of dates) {
          const left=a.get(d), right=b.get(d);
          if(!left||!right||left[0]<min||right[0]<min||!complete(left)||!complete(right))continue;
          list.push([d,d<cutoff?'选日前':d===cutoff?'选日当天':'共同未来',
            left[3],right[3],right[3]-left[3],change(right,left)]);
        }
        list.sort((a,b)=>Math.abs(b[4])-Math.abs(a[4])||cmp(a[0],b[0]));
        if(list.length)box.append(table('逐日变化 · 按绝对额排序',['日期',...units,'窗口'],list.map(view),
          ['','sign','sign'],null,10));
        message('仅列两版均完整计价且达到披露门槛的同日数据。单版独有日期不补零，逐日展示项不一定加总至区间差额。',box);
      });
    }
    attribution();
    plot('与前五年同月相比',target+' · 亿元',{
      xAxis:{...dateAxis(series.map(r=>r[0].slice(0,4))),axisLabel:{hideOverlap:true}},yAxis:axis(''),
      grid:{left:6,right:12,top:38,bottom:12,containLabel:true},
      series:[bar('计划参考市值',series.map(r=>comparable(r[1])),blue),
        bar('当批参考市值',series.map(r=>comparable(r[2])),color)]
    },'整月参考市值 · 计划同比 '+signedPct(change(plan,samples[1][1]))+
      '，当批同比 '+signedPct(change(batch,samples[1][2]))+'。历史月为事后回查；计价不全的市值不画柱、不算变化率。',238);
    table('逐年同月对照 · '+target,['月份','计划市值（亿元）','当批市值（亿元）','计划市值差（亿元）','当批市值差（亿元）',
      '计划市值变化（%）','当批市值变化（%）','计划（亿股）','当批（亿股）','计划股数变化（%）','当批股数变化（%）',
      '公司数','计划有价 / 批次','当批有价 / 批次'],samples.slice(1).map(([k,a,b])=>
      [k,comparable(a),comparable(b),diff(plan,a),diff(batch,b),change(plan,a),change(batch,b),a?.[2]??null,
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
 const date=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&
   Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const stop=ctx.asOf&&ctx.asOf<data.asof?ctx.asOf:data.asof;
 if(!date(stop)||(ctx.asOf!=null&&!date(ctx.asOf))||(ctx.knownBy!=null&&!date(ctx.knownBy))){
   note('观察日或知悉日无效，暂不展示机构成本。');return;
 }
 const f=v=>Number.isFinite(v)?format(v):'—';
 const signed=(v,u='')=>Number.isFinite(v)?(v>=.005?'+':'')+f(Math.abs(v)<.005?0:v)+u:'—';
 const cls=v=>v>.005?'fi-positive':v<-.005?'fi-negative':'';
 const jump=el('div',null,body,'fi-jump');
 const heading=(key,title,meta)=>{
   const row=el('div',null,body,'fi-heading');
   el('b',key,row);el('h3',title,row);el('span',meta,row);
   return row;
 };
 function bookmark(node,title){
   if(!node)return;
   const link=el('button',title,jump);
   link.type='button';
   link.onclick=()=>{node.focus({preventScroll:true});node.scrollIntoView({block:'start'})};
   node.tabIndex=-1;
   node.classList.add('fi-stop');
 }
 function metrics(host,items){
   const line=el('div',null,host,'fi-metrics');
   for(const [label,value,caption,v] of items){
     const box=el('div',null,line);el('span',label,box);el('strong',value,box,cls(v));el('small',caption,box);
   }
 }
 function combined(){
   const book=data.flowInstitutions,m=book?.mix;
   if(!m?.history.length||!book.passiveStart||book.asof>data.asof)return;
   const complete=values=>Array.isArray(values)&&values.length===m.groups.length&&
     values.every(v=>Number.isFinite(v)&&v>0);
   const hist=m.history.filter(([d,p])=>date(d)&&d<=stop&&d<=book.asof&&date(p)&&p<d&&
     (!book.cutoffs||(book.periods.includes(p)&&book.cutoffs[p]<d&&
       m.groups.every(g=>book.assets[g]?.rows[p]?.knownFrom<=d))))
     .map(([d,p,v])=>[d,p,complete(v)?v:null]);
   const last=hist.findLast(r=>r[2]!=null);
   if(!last)return;
   const [day,report,marks]=last;
   const cohorts=m.vintages[report],starts=Object.keys(cohorts||{}).filter(s=>date(s)&&s<=report&&
     (!book.periods||book.periods.includes(s))&&complete(cohorts[s])).sort();
   if(!starts.length)return;
   const checked=data.flowQuality?.availableFrom;
   const top=heading('总览','三类基金的机构成本',(ctx.revised?'事后复算 · ':'')+'估值 '+day+' · 持有人报告 '+report+
     (checked?' · 复核版可用 '+checked:' · 事后复算'));
   bookmark(top,'综合成本');
   const controls=el('div',null,body,'etfb-controls fi-mix-controls');
   const start=select('mixStart','共同起算报告',starts,starts[0],controls);
   const periods={'近一月':20,'近一季':60,'近一年':250,'全部可比日':Infinity};
   const range=select('mixWindow','估值区间',Object.keys(periods),'近一年',controls);
   const dates=hist.filter(r=>r[0]<=day&&r[1]&&r[1]>=start).slice(-periods[range]);
   const sum=a=>a.reduce((t,v)=>t+v,0);
   const costs=cohorts[start],basis=sum(costs),market=sum(marks);
   const diff=100*(market/basis-1);
   const impact=marks.map((v,i)=>100*(v-costs[i])/basis);
   const trend=dates.map(([d,p,values])=>{
     const b=m.vintages[p]?.[start];
     if(!complete(b)||!values)return null;
     const cost=sum(b);
     return {d,p,diff:100*(sum(values)/cost-1),parts:values.map((v,i)=>100*(v-b[i])/cost)};
   });
   const leader=impact.map((v,i)=>[i,v]).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]))[0];
   const brief=el('div',null,body,'fi-brief');
   el('b','组合估值'+(Math.abs(diff)<.005?'接近':diff>0?'高于':'低于')+'估算成本'+(Math.abs(diff)<.005?'':' '+f(Math.abs(diff))+'%')+'。',brief);
   el('span',m.groups[leader[0]]+'影响最大，贡献 '+signed(leader[1])+' 个百分点。'+
       '三类先折算为市值再合计，不是机构账户的实际盈亏。',brief);
   if(day<hist.at(-1)[0]){
     const end=hist.at(-1)[0],pending=m.groups.filter(g=>
       !book.assets[g]?.chart.some(r=>r[0]===end&&Number.isFinite(r[1])&&Number.isFinite(r[2])));
     note('图表与合计均截至 '+day+'。'+end+' '+(pending.length?pending.join('、')+'估值未齐。':'缺少三类可比估值。'));
   }
   metrics(body,[['合计偏离',signed(diff,'%'),'按估算成本加权',diff],...m.groups.map((g,i)=>{
     const v=100*(marks[i]/costs[i]-1);
     return [g+' · 偏离',signed(v,'%'),'贡献 '+signed(impact[i])+' 个百分点',v];
   })]);
   const color=['#b74c45','#216eac','#248572'];
   const switches=dates.flatMap(([d,p],j)=>j&&p!==dates[j-1][1]?[j]:[]);
   const changes=switches.map(j=>({xAxis:dates[j][0],name:dates[j][1]}));
   if(trend.some(Boolean)){
     const sh=dates.map(r=>book.shanghai?.[r[0]]??null);
     if(sh.some(Number.isFinite)){
       chart('上证综指与组合成本偏离',dates.map(r=>r[0]),[
         ['上证综指',sh,'line',0,{lineStyle:{color:'#315dae',width:2},itemStyle:{color:'#315dae'}}],
         ['成本偏离',trend.map(v=>v?.diff??null),'line',1,
           {lineStyle:{color:'#bd5934',width:2},itemStyle:{color:'#bd5934'},
            markLine:{silent:true,symbol:'none',label:{show:false},lineStyle:{color:'#8291a4',type:'dashed'},
              data:[{yAxis:0},...changes.map(m=>({...m,lineStyle:{color:'#996222',width:1.5,type:'dashed'}}))]}}]
       ],['指数（点）','偏离（%）']);
       if(switches.length){
         const strip=el('div',null,body,'fi-switches');
         el('b','竖虚线 · 持仓报告切换，跨线变化不是单日收益',strip);
         for(const j of switches){
           const [date,next]=dates[j],prev=dates[j-1][1];
           const values=trend[j-1]&&trend[j]?
             signed(trend[j-1].diff,'%')+' → '+signed(trend[j].diff,'%'):'相邻估值不全';
           const item=el('span',date+'　'+values,strip);
           el('small',prev+' → '+next,item);
         }
       }
       note('左轴为上证综指收盘点位，仅作市场参照。右轴为组合估值相对自身成本的偏离，低于零表示估值低于成本。两条线的交点没有交易含义。');
     }
     chart('组合偏离与分项贡献',dates.map(r=>r[0]),[
       ...m.groups.map((name,i)=>[name,trend.map(v=>v?.parts[i]??null),'bar',0,
         {stack:'holder',barMaxWidth:20,itemStyle:{color:color[i]}}]),
       ['合计偏离',trend.map(v=>v?.diff??null),'line',0,
         {lineStyle:{color:'#1c293b',width:2.3},itemStyle:{color:'#1c293b'},
          markLine:{silent:true,symbol:'none',label:{show:false},lineStyle:{color:'#8291a4',type:'dashed'},data:changes}}]
     ],['百分点']);
     note('色柱是各类估值与成本之差占合计成本的比例，深色线是三项之和。'+
       (changes.length?'竖虚线标记持有人报告切换，跳变可能来自样本或持仓调整。':'')+'估值日按当时已过披露截止期的最新报告持仓复算。');
   }else note('所选窗口没有三类齐备的共同估值日。');
   table('同一估值日 · 更换起算假设',['共同起点','参考成本（亿）','估算市值（亿）','合计偏离',...m.groups.map(g=>g+'偏离')],
     starts.map(s=>[s, sum(cohorts[s]),market,signed(100*(market/sum(cohorts[s])-1),'%'),
       ...marks.map((v,i)=>signed(100*(v/cohorts[s][i]-1),'%'))]));
   note('基准期按已披露持仓建仓，此后仅相邻可比份额继承成本，新增加的部分按期末估值。主动权益按中证偏股基金、二级债基按同花顺二级债基的区间涨跌重估，被动权益用逐只 ETF 净值。二级债基不是全部固收+，未计现金分红和交易费用。');
   return {start,day,dates,range,history:hist};
 }
 const ready=window.flowQuality?.available?.(ctx) ?? (!('flowQuality' in data)&&ctx.knownBy==null);
 const selectedMix=ready ? combined() : null;
 // Ranks and coverage are closing snapshots; cutting only the chart would leak the final prices.
 const stockPending=stock&&(!date(stock.through)||stock.through>stop||stock.end>stop||
   (stock.timing?.knownFrom&&stock.timing.knownFrom>stop)||
   (ctx.knownBy!=null&&(!date(stock.timing?.availableFrom)||stock.timing.availableFrom>ctx.knownBy)));
 if(!ready){
   heading('总览','三类基金的机构成本','暂无对应版本');
   note('缺少截至所选日可核验的基金持仓成本版本，暂不列示组合、分项和复核结果。');
   if(ctx.asOf&&ctx.latest&&!stockPending&&window.flowQuality?.available?.({...ctx,asOf:null,knownBy:null}))
     el('button','查看已核验的最新结果',body,'fi-latest').onclick=ctx.latest;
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
 if(stockPending){
   bookmark(heading('01','流通股东中的机构持仓','回看基准 '+ctx.asOf),'机构持股');
   note(ctx.revised?'缺少截至回看日的同版持股估值和排名，不借用后续收盘价。':
     '截至回看日尚无同版可核的持股与估值，不用后续数据代替。');
   if(ctx.latest)el('button','查看已核验的最新结果',body,'fi-latest').onclick=ctx.latest;
 }else if(stock){
   const names=['合计','公募基金','保险','银行理财',...Object.keys(stock.slices||{})],groups=stock.groups;
   const timing=stock.timing,display=names.map(n=>[n,groups[n]]);
   bookmark(heading('01','流通股东中的机构持仓',stock.start+' 至 '+stock.end+' · 估值截至 '+stock.through),'机构持股');
   const bar=el('div',null,body,'etfb-controls fi-mix-controls');
   const choice=select('holderGroup','机构类别',names,'合计',bar),g=groups[choice],net=g.netStock;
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
   const groupCurves=[['同股净增持',net],['持有人毛增持',g],['净增持 · 从季末算',net.quarterEnd]];
   const paths=groupCurves.map(([,x])=>new Map(x.pricePath.filter(([d])=>!ctx.asOf||d<=ctx.asOf)));
   const dates=[...new Set(paths.flatMap(p=>[...p.keys()]))].sort();
   if(dates.length){
     const lines=groupCurves.flatMap(([n],i)=>paths[i].size?
       [[n,dates.map(d=>paths[i].get(d)??null),'line',0,{color:palette[i],lineStyle:{width:i?1.7:2.7,type:i===2?'dashed':'solid'}}]]:[]);
     const grossOnly=paths[1].size&&!paths[0].size;
     chart(choice+' · '+(grossOnly?'毛增持成本偏离':'增持成本偏离对照'),dates,lines,['%']);
     if(grossOnly)note('毛增持可估 '+g.model+' 条。'+(net.counts['增持']?'净增持成本缺少可比价格。':'同股相抵后没有净增持样本。')+'不据此推断行业表现。');
     note('同股净增持只纳入合并股数增加的股票；毛增持保留每条增持记录。按当季成交量加权均价估计买入，核实的纯派息调整除息前价格。'+(paths[2].size?'虚线以季末收盘为基准。':'')+'每日按可估样本重算，不是实际持仓收益。');
   }
   const grouped=display.map(([n,x])=>[stock.slices?.[n]?'其中 · '+n:n,String(x.count),x.visible,
       f(x.coverage.valuePct),String(x.used),x.netStock.used?x.netStock.inc:null,x.netStock.used?-x.netStock.dec:null,
       signed(x.net),signed(priced(x.netStock),'%'),signed(priced(x),'%'),String(x.entries),String(x.away)]);
   table('机构对照 · 同股相抵后',
     ['机构','公司','可见市值（亿）','可比市值占比（%）','可比记录','增持（亿）','减持（亿）','净变化（亿）','净增持偏离','毛增持偏离','新见','不再出现'], grouped);
   note('“其中”不能加回合计。各类分别在同一股票内相抵，增减两列不能跨组相加，净额可对账。指数标识来自名称，其他公募不等于主动型；险资区分具名产品、自有资金和其他名义。新见和不再出现只说明前十名单变化。');
   if(data.flowOverlap){
     window.flowOverlap(ctx,{choice,f,signed,cls});
     bookmark(body.querySelector('.po-root'),'公募席位');
   }
   rangePanel(display,choice);
   const sorts={'同股净增持':[6,1],'同股净减持':[6,-1],'可见市值':[4,1],'持有人毛增持':[9,1],'持有人毛减持':[10,-1],'持有人数':[3,1]};
   const rankable=Object.keys(sorts).filter(title=>{
     const [c,s]=sorts[title];return g.rows.some(r=>Number.isFinite(r[c])&&r[c]*s>0);
   });
   if(rankable.length){
     const sort=select('holderSort','公司排序',rankable,rankable[0],el('div',null,body,'etfb-controls fi-mix-controls'));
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

 window.flowHolder(ctx,selectedMix);
 bookmark(body.querySelector('.fh-head'),'机构持有基金');
 if(data.flowQuality)bookmark(body.querySelector('.fq'),'成本敏感性');
 if(data.flowPassive)bookmark(body.querySelector('#passive-coverage'),'被动覆盖');
 window.listedOwners(ctx,{heading,bookmark,metrics,signed,f,cls});
 if(data.flowCalibration)window.flowCalibration(ctx,{heading,bookmark,metrics,signed,f,cls,selectedMix});
 // Keep dated deep links addressable without drawing a later edition's contents.
 const cutoff=ctx.knownBy??ctx.asOf;
 const empty=!cutoff?null:ctx.revised===true&&ctx.knownBy===null?
   '事后复算 · 截至 '+stop+' 暂无可核对的已披露样本':
   '当时可知 · 截至 '+cutoff+' 暂无已核样本';
 if(data.flowNamed||empty)window.flowNamed?.(ctx,{heading,bookmark,empty});
 if(data.flowInsurance||empty)window.flowInsurance?.(ctx,{heading,bookmark,empty});
 if(data.flowSubscriber)window.flowSubscriber(ctx,{heading,bookmark});
 if(data.flowFof)window.flowFof(ctx,{heading,bookmark,metrics,signed,f,cls});
};
})();

;
'use strict';

window.flowHolder = function(ctx, selectedMix) {
  const {data, body, el, select, table, format, charts, lib} = ctx;
  let book = data.flowInstitutions;
  // Never substitute the legacy audit or its component charts for a blocked edition.
  if ((ctx.asOf || ctx.knownBy != null || 'flowQuality' in data) && !window.flowQuality?.available?.(ctx)) {
    if (data.flowPassive) window.flowPassive?.(ctx,{host:body});
    return;
  }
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
  const focus = select('fundOwner','基金口径',all,total,el('div',null,root,'etfb-controls fi-mix-controls'));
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
    ['类别','有效代码','机构市值（亿元）','双边披露代码','其中机构（亿元）','双边合计（亿元）','机构占比','跨期可比','增持折算（亿元）','减持折算（亿元）','份额差折算（亿元）'],
    all.map(name=>{
      const r=row(name);
      return [name,count(r.count),r.visible,count(r.comparable),r.pairedValue,r.pairedTotal,value(r.share,'%'),count(r.pairs),
        r.added,ok(r.reduced)?-r.reduced:null,signed(r.net)];
    }),root);
  note('机构市值含单边披露。占比＝双边披露样本中的机构市值 ÷ 该样本机构与个人市值合计。主动权益含普通股票型与偏股混合型；被动权益为固定宽基 ETF；二级债基不代表所有固收＋。');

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
  const pairedCost = data.flowQuality && window.flowQuality?.(ctx, {selectedMix, host:root});
  const audit = el('div',null,root,pairedCost?'fh-single':'fh-pair');
  if (!pairedCost && !('flowQuality' in data)) {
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
  }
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

  if(data.flowPassive) window.flowPassive(ctx,{host:root});

  // A single basis makes each leg reconcile to the headline for every vintage.
  function aligned(name) {
    if(!selectedMix)return assets[name];
    const {start,day,dates}=selectedMix, m=book.mix, i=m.groups.indexOf(name);
    const tape=selectedMix.history||m.history;
    const point=([d,period,marks])=>{
      const cost=m.vintages[period]?.[start]?.[i], mark=marks?.[i];
      return mark>0&&cost>0?[d,mark/cost*100,100]:[d,null,null];
    };
    const history=tape.filter(([d,p])=>p>=start&&d<day).map(point).filter(r=>ok(r[1]));
    const last=tape.find(r=>r[0]===day), funded=m.vintages[last[1]][start][i];
    const current={day,start,deviation:point(last)[1]-100,marked:last[2][i],funded,
      count:assets[name].rows[last[1]].count};
    if(history.length)current.history={first:history[0][0],last:history.at(-1)[0],days:history.length,
      percentile:100*history.filter(r=>r[1]-100<=current.deviation).length/history.length};
    return {bm:assets[name].bm,current,chart:dates.map(point)};
  }
  subtitle('持有成本参照 · 分资产观察'+(selectedMix?' · '+selectedMix.start+' 起算 · '+selectedMix.range:''));
  note('首期、首次可见和断档重现的份额按期末值计入；增加按本期末值计，减少只扣数量。披露截止后才切换持仓。估算偏离＝（估值÷成本－1）×100%，不是实际盈亏。分位为同类、同起点的历史偏离不高于当前值的天数占比。');
  const costs = el('div',null,root,'fh-pair');
  for (const name of groups) {
    const {bm,current,chart:path} = aligned(name), etf = name === passive;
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
        {name:selectedMix||etf?'相对估值':'同类基准',type:'line',data:path.map(r=>r[1]),itemStyle:{color:blue},lineStyle:{width:1.7}},
        {name:selectedMix?'参考成本＝100':etf?'留存成本＝100':'成本参照',type:'line',step:'end',data:path.map(r=>r[2]),
          itemStyle:{color:orange},lineStyle:{width:1.8}}
      ],'',true);
    }
    if(selectedMix) {
      note('估计市值 '+value(current.marked,' 亿元')+'，参考成本 '+value(current.funded,' 亿元')+'。'+
        (etf?count(current.count)+' 只 ETF，按单位净值估值。':'按同类基准变动重估，不是逐基金买入价。'),block);
    } else if (etf && current && !historical) {
      note(current.count + ' 只 ETF，留存成本 ' + value(current.funded,' 亿元') +
        '，按逐只单位净值估值 ' + value(current.marked,' 亿元') + '。已调份额折算，未计现金分红。',block);
    } else if (!etf) note('基准首期＝100，按各期机构持有市值加权合成成本参照。不是逐基金买入价。',block);
  }
  if (!historical && !selectedMix) {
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

  const headers = ['报告期','市值（亿）','份额差折算（亿）','机构占比','可比','首次可见','断档重现',
    '上期独有','折算','异常通过','剔除','取价日','披露截止','最早纳入','状态'];
  const history = [...days].reverse().map(d=>{
    const r = row(focus,d);
    return r ? [d,r.visible,ok(r.net)?signed(r.net):'—',value(r.share,'%'),count(r.pairs),count(r.firstSeen),
      count(r.returned),count(r.gone),count(r.adjusted),count(r.verified),count(r.omitted),
      r.tradeDay,cutoffs[d],r.knownFrom,r.status] : [d,...Array(headers.length-2).fill(null),'报告断档'];
  });
  table(focus + ' · 半年度核对',headers,history,root);
  note('相邻两期同码份额差，调整折算比例后按本期末净值计价。不是市值差，也不是实际申赎。');
  const last = row(focus);
  if (ok(last.unpaired)) note(focus + '本期未配对 ' + last.unpaired + ' 个代码，其中样本内首次可见 ' +
    last.firstSeen + ' 个，断档重现 ' + last.returned + ' 个。不据此认定买入，也不把上期独有当作卖出。');
  note('最早纳入为集中披露截止日次日，曲线在截止后首个可估值交易日更新。并非逐份公告日或本机首次取得日。按当前分类事后回看，可能有存续偏差。');
  note('基金持有人为所有机构合计，不能拆成保险或银行理财的申购额。与前文具名股票持仓可能重叠，不相加。');
};

;
(() => {
'use strict';
window.listedOwners=(ctx,ui)=>{
  const {data,privateView,asOf,body,el,note,table,select,securities}=ctx;
  const {heading,bookmark,metrics,f,signed,cls}=ui;
  const book=data.listedOwners;
  const valid=book?.periods.filter(r=>r.available<=(asOf||data.asof))||[];
  if(!valid.length)return;
  const head=heading('03','宽基 ETF 持有人',book.size+' 只固定样本 · '+valid.length+' 期');
  bookmark(head,'宽基 ETF 持有人');
  const picked=valid.length>2?select('ownerPeriod','持有人报告期',valid.map(p=>p.period),valid.at(-1).period,
    el('div',null,body,'etfb-controls fi-mix-controls')):valid.at(-1).period;
  const sequence=valid.filter(p=>p.period<=picked);
  const current=sequence.at(-1),prior=sequence.find(p=>p.period===current.previous),lastRanks=sequence.filter(p=>p.reported).at(-1);
  const old=new Map(prior?.products.map(p=>[p.code,p]));
  const names=new Map(current.products.map(r=>[r.code,r.name]));
  const mean=(period,k,rows=period.products)=>rows.length?rows.reduce((sum,p)=>sum+p[k],0)/rows.length:null;
  const paired=current.products.filter(p=>old.has(p.code)&&Array.isArray(p.deltaYi));
  const pairedDelta=k=>paired.length?paired.reduce((v,p)=>v+p[k]-old.get(p.code)[k],0)/paired.length:null;
  const diff=p=>old.has(p.code)?p.institution-old.get(p.code).institution:null;
  const dated=(t,r,top=false)=>{
    const url=new URL(r.source);
    if(url.protocol!=='https:'||!['www.sse.com.cn','static.cninfo.com.cn'].includes(url.hostname))return;
    t.replaceChildren();
    const page=top?r.topPage:r.page;
    const a=el('a','第 '+page+' 页',t);
    url.hash='page='+page;
    a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';
    a.setAttribute('aria-label',r.name+(top?' 前十持有人':' 持有人结构')+' PDF 第 '+page+' 页');
  };
  const lead=el('div',null,body,'fi-brief');
  const share=mean(current,'institution');
  el('b',current.period+' · 机构份额占比均值 '+f(share)+'%',lead);
  if(prior){
    const down=paired.filter(p=>diff(p)<0).length;
    const fewer=paired.filter(p=>p.deltaYi[0]<0).length;
    el('span',paired.length+' 只可比样本较 '+prior.period+' 变动 '+signed(pairedDelta('institution'))+' 个百分点。'+down+' 只机构占比下降，'+fewer+' 只机构份额减少。',lead);
  }
  el('span','机构不含联接基金；各 ETF 等权，不代表全市场金额占比。',lead);
  const metric=(name,k)=>[name,f(mean(current,k))+'%',prior?'同样本 '+signed(pairedDelta(k))+' 个百分点':'期末份额占比'];
  metrics(body,[metric('机构（剔除联接）','institution'),metric('联接基金','feeder'),metric('个人','individual'),
    ['前十名披露',current.reported?current.reported+' / '+book.size:'中报未列示',current.reported?'按上市份额计算':'未列示不等于退出']]);
  const stack=(parent,values)=>{
    const bar=el('span',null,parent,'fo-stack');
    for(const k of ['institution','feeder','individual'])el('i',null,bar,'fo-'+k).style.width=values[k]+'%';
  };
  if(sequence.length>1){
    const common=sequence[0].products.map(x=>x.code).filter(k=>sequence.every(p=>p.products.some(z=>z.code===k)));
    const path=el('div',null,body,'fo-history');
    el('b','持有人变化 · 全程可比 '+common.length+' 只',path);
    for(const period of sequence){
      const pool=period.products.filter(p=>common.includes(p.code));
      const values=Object.fromEntries(['institution','feeder','individual'].map(k=>[k,mean(period,k,pool)]));
      const line=el('div',null,path);
      el('span',period.period,line);stack(line,values);
      for(const [k,title] of [['institution','机构'],['feeder','联接'],['individual','个人']]){
        const val=el('span',null,line);
        el('small',title+' ',val);el('b',f(values[k])+'%',val);
      }
    }
  }
  if(sequence.some(t=>t.products.length<book.size))note('2024 年报未取得易方达中证 A500 ETF 的对应原件。跨期图固定共同样本，期末值按各期已核实的全部样本统计。');
  const key=el('div',null,body,'fo-key');
  for(const [k,name] of [['institution','机构（剔除联接）'],['feeder','联接基金'],['individual','个人']]){
    const item=el('span',null,key);el('i',null,item,'fo-'+k);el('span',name,item);
  }
  const rankByCode=new Map(lastRanks?.products.map(p=>[p.code,p]));
  const order={'机构占比':(a,b)=>b.institution-a.institution,'基金代码':(a,b)=>a.code.localeCompare(b.code)};
  const pairedOrder=cmp=>(a,b)=>a.deltaYi&&b.deltaYi?cmp(a,b):Number(!!b.deltaYi)-Number(!!a.deltaYi);
  if(prior)Object.assign(order,{'机构份额增加':pairedOrder((a,b)=>b.deltaYi[0]-a.deltaYi[0]),
    '机构份额减少':pairedOrder((a,b)=>a.deltaYi[0]-b.deltaYi[0]),'占比降幅':pairedOrder((a,b)=>diff(a)-diff(b))});
  if(lastRanks)order['前十集中度']=(a,b)=>rankByCode.get(b.code).topPct-rankByCode.get(a.code).topPct;
  const sort=select('ownerOrder','逐只排序',Object.keys(order),'机构占比',key);
  const pp=[...current.products].sort(order[sort]);
  if(prior)note('主行是期末占比，下行是较上期的份额变化（亿份）。变动按拆分比例调整，三类之和为总份额变化，不等于交易金额。');
  const shares=table('逐只持有结构 · '+current.period,
    ['基金 / 代码','持有结构','机构 %',...(prior?['机构变化（百分点）']:[]),'联接 %','个人 %',
      ...(prior?['总变化（亿份）']:[]),...(lastRanks?['前十 % · '+lastRanks.period]:[]),'结构原表'],
    pp.map(p=>[p.name,'',p.institution,...(prior?[signed(diff(p))]:[]),p.feeder,p.individual,
      ...(prior?[signed(p.deltaYi?.[3])]:[]),...(lastRanks?[rankByCode.get(p.code).topPct]:[]),'']));
  shares.classList.add('fo-shares');
  const labels=['基金','结构','机构 %',...(prior?['较上期(点)']:[]),'联接 %','个人 %',
    ...(prior?['总增减(亿份)']:[]),...(lastRanks?[lastRanks.period.slice(2,4)+(lastRanks.period.endsWith('06-30')?'中':'末')+'前十 %']:[]),'报告'];
  for(const [i,row] of [...shares.tBodies[0].rows].entries()){
    [...row.cells].forEach((c,j)=>c.dataset.label=labels[j]);
    const p=pp[i];
    el('small',p.code,row.cells[0]);
    stack(row.cells[1],p);
    if(prior&&p.deltaYi){
      for(const [j,col] of [2,4,5].entries())el('small',signed(p.deltaYi[j])+' 亿份',row.cells[col],cls(p.deltaYi[j]));
      row.cells[3].className=cls(diff(p));
      el('small','上期 '+f(old.get(p.code).institution)+'%',row.cells[3]);
      row.cells[6].className=cls(p.deltaYi[3]);
    }
    if(lastRanks)dated(el('small',null,row.cells[row.cells.length-2]),rankByCode.get(p.code),true);
    dated(row.lastElementChild,p);
  }
  note('样本固定于 '+book.rosterDay+'，事后回看。'+current.available+' 起有 '+current.products.length+' 只可核对。机构、联接和个人占总份额。'+(lastRanks?'前十按 '+lastRanks.period+' 上市份额计算，原表链接指向对应报告期。':''));
  if(lastRanks){
    const period=lastRanks.period,n=lastRanks.reported,concentration=lastRanks.products.filter(p=>Number.isFinite(p.topPct));
    const overall=concentration.reduce((v,p)=>v+p.topPct,0)/n;
    const lead=el('div',null,body,'fi-brief fo-ranking');
    el('b',period+' · 前十持有人合计占上市份额均值 '+f(overall)+'%',lead);
    if(current!==lastRanks)el('span',current.period+' 未列前十名表，不能据此判断谁还持有或已退出。',lead);
    if(lastRanks.overlap){
      const m=lastRanks.overlap;
      el('span',lastRanks.previous+' 至 '+period+'，'+m.funds+' 只 ETF 有 '+m.matched+' 条前十机构记录可比：份额增加 '+m.increased+' 条，减少 '+m.decreased+' 条，不变 '+m.unchanged+' 条。仅匹配两期均唯一同名的机构。',lead);
    }
    const mix=table('最近披露前十名 · 按账户名称归类（'+period+'）',
      ['可识别账户','上榜记录','涉及 ETF','占上市份额均值','占比对照'],
      lastRanks.mix.map(g=>[g.name,String(g.entries),String(g.funds),f(g.meanPct)+'%','']));
    mix.classList.add('fo-breakdown');
    for(const [i,r] of [...mix.tBodies[0].rows].entries()){
      const line=el('span',null,r.lastElementChild,'fo-stack');
      const seg=el('i',null,line,'fo-institution');
      seg.style.width=(100*lastRanks.mix[i].meanPct/lastRanks.mix[0].meanPct)+'%';
    }
    note('先按每只 ETF 的上市份额计算占比，再对 '+n+' 只取等权平均。未进入前十的账户不计，联接基金另列。汇金系限汇金投资及汇金资管，其他仅按账户名称归类，不穿透受益人。条长相对最大分类。');
    if(privateView){
      if(lastRanks.matches?.length)securities('连续上榜机构 · '+lastRanks.previous+' 至 '+period,
        ['基金 / 代码','登记账户','类别','上期（万份）','本期（万份）','增减（万份）','上期页','本期页'],
        [...lastRanks.matches].sort((a,b)=>Math.abs(b.changeShares)-Math.abs(a.changeShares))
        .map(r=>[r.code+' '+names.get(r.code),r.name,r.category,r.priorShares/1e4,r.currentShares/1e4,signed(r.changeShares/1e4),r.priorPages,r.pages]));
      const rankings=[...lastRanks.ranks].sort((a,b)=>a.code.localeCompare(b.code)||a.rank-b.rank);
      securities('前十名原表 · '+period,['基金 / 代码','账户名','序号','并列名次','类别','持有（万份）','上市占比 %','PDF 页'],
        rankings.map(r=>[r.code+' '+names.get(r.code),r.name,r.sequence,String(r.rank),r.category,r.shares/1e4,r.listedPct,r.pages]));
      note('名次按持有份额计算，相同份额并列。同名不同序号按原表逐行保留；账户不等于最终投资者。');
    }
  }
  if(current.related){
    const text=el('div',null,body,'fi-brief');
    el('b',current.period+' · 关联方附注',text);
    el('span','共 '+current.related+' 条，其中 '+current.paired+' 条能比较前后份额；'+current.linked+' 条可与前期前十名单一一核对。附注不是完整的前十名单。',text);
    if(privateView){
      const units=v=>Number.isFinite(v)?v/1e4:null;
      securities('关联方逐只核对 · '+current.period,
        ['基金 / 代码','关联方','上期（万份）','本期（万份）','变动（万份）','前期前十序号','匹配依据','PDF 页'],
        [...current.parties].sort((a,b)=>Number(!!b.match)-Number(!!a.match)||a.code.localeCompare(b.code))
          .map(r=>[r.code+' '+names.get(r.code),r.name,units(r.prior),units(r.current),signed(units(r.delta)),
            r.sequence??'—',r.match==='exact'?'全称一致':r.match==='reportAlias'?'原文简称':'未匹配',r.pages]));
    }
  }
};
})();

;
(() => {
'use strict';
window.flowCalibration = function(ctx, {heading, bookmark, signed, f, cls, selectedMix}) {
  const {data, asOf, privateView, body, el, select, table} = ctx;
  const book = data.flowCalibration;
  if (book?.schema !== 'flow-calibration/1' || !book.observedOn || !book.asof) return;
  if (data.asof && book.asof > data.asof) return;
  const seen = asOf && asOf < book.observedOn ? asOf : book.observedOn;
  const last = [book.asof, data.asof, asOf].filter(Boolean).sort()[0];
  const allowed = x => !!x?.available && x.available <= seen;
  const visible = items => (items || []).filter(x => allowed(x) && (x.end || x.period) <= last);
  const quarters = visible(book.quarters);
  const etfs = visible(book.etfs);
  const periods = new Set(etfs.map(x => x.period));
  const pairs = items => visible(items).filter(x => periods.has(x.start) && periods.has(x.end));
  const changes = pairs(book.changes), insurance = pairs(book.insurance);
  if (!quarters.length && !etfs.length) return;
  const known = [...quarters, ...etfs, ...changes, ...insurance].map(r => r.available).sort().at(-1);
  bookmark(heading('04', '估值校准与持有人对账', '事后复算 · 最近本机可知日 '+known), '估值校准');
  const host = el('div', null, body, 'vc-root');
  const local = privateView && data.audience === 'local';
  const note = (target, text) => el('p', text, target, 'vc-note');
  const amount = n => Number.isFinite(n) ? f(n)+' 亿' : '未披露';
  const span = r => r.start+' 至 '+r.end;
  const pct = n => f(n)+'%';
  const line = (parent, label, value, tone='') => {
    const row = el('div', null, parent, 'vc-stat');
    el('span', label, row);
    el('strong', value, row, tone);
  };
  const folding = (parent, title) => {
    const node = el('details', null, parent, 'vc-fold');
    el('summary', title, node);
    return node;
  };

  function comparison() {
    const groups = [...new Set(quarters.map(q => q.group))];
    const controls = el('div', null, host, 'etfb-controls vc-choose');
    el('b', '季度复权净值与指数代理', controls);
    const group = select('vcAsset', '资产', groups, groups.includes('二级债基')?'二级债基':groups[0], controls);
    const series = quarters.filter(x => x.group === group);
    const end = select('vcEnd', '季末', series.map(x => x.end), series.at(-1).end, controls);
    const r = series.find(x => x.end === end);
    const grid = el('div', null, host, 'vc-grid vc-compare');
    const plot = el('div', null, grid, 'vc-pane');
    el('b', '净值收益率减指数收益率 · 百分点', plot);
    const bars = el('div', null, plot, 'vc-bars');
    const max = Math.max(.01, ...series.map(q => Math.abs(q.spreadPp)));
    for (const q of series) {
      const k = q.end.slice(2,4)+'Q'+Number(q.end.slice(5,7))/3;
      const tag = el('button', null, bars, 'vc-bar'+(q.end===end?' vc-picked':''));
      tag.type = 'button';
      tag.title = q.end+' · '+signed(q.spreadPp)+' 个百分点';
      tag.setAttribute('aria-label', tag.title);
      tag.setAttribute('aria-pressed', String(q.end===end));
      const field = el('span', null, tag, 'vc-axis');
      const ink = el('i', null, field, q.spreadPp<0?'vc-below':'vc-above');
      ink.style.height = 'calc('+Math.abs(q.spreadPp)/max+' * var(--vc-amplitude,35%))';
      el('b', signed(q.spreadPp), ink, 'vc-label');
      el('small', k, tag);
      tag.onclick = () => {
        const picker = controls.querySelector('[data-field="vcEnd"]');
        picker.value = q.end;
        picker.onchange();
      };
    }
    note(plot, r.fromDay+' 至 '+r.toDay+' · '+r.report+' 持仓 · 本机可知 '+r.available);
    const check = el('div', null, grid, 'vc-pane');
    line(check, '合格代码 / 持有代码', r.eligible+' / '+r.universe);
    line(check, '复权净值加权收益', signed(r.navPct,'%'), cls(r.navPct));
    line(check, r.benchmark, signed(r.proxyPct,'%'), cls(r.proxyPct));
    line(check, '净值与代理之差', signed(r.spreadPp)+' 个百分点', cls(r.spreadPp));
    if (r.protected) {
      note(check, '未合格代码不足 3 个，隐藏金额与市值覆盖率。期初统一为 100，净值法 '+f(100+r.navPct)+'，代理法 '+f(100+r.proxyPct)+'。');
    } else {
      note(check, '共同期初 '+amount(r.startYi)+'元，净值法期末 '+amount(r.endYi)+'元，代理法 '+amount(r.proxyEndYi)+'元，相差 '+signed(r.gapYi)+' 亿元。报告市值覆盖 '+pct(r.coveragePct)+'。');
    }
    let cost = allowed(r.cost) ? r.cost : null;
    if (selectedMix && cost && selectedMix.start !== cost.start) {
      const mix = data.flowInstitutions.mix, i = mix.groups.indexOf(r.group);
      const costYi = mix.vintages[r.report]?.[selectedMix.start]?.[i];
      const mark = mix.history.find(x=>x[0]===r.toDay && x[1]===r.report)?.[2]?.[i];
      cost = costYi>0 && Math.abs(mark-r.proxyEndYi)<.00001 ?
        {...cost, start:selectedMix.start, costYi, navPct:100*(r.endYi/costYi-1),
         proxyPct:100*(r.proxyEndYi/costYi-1)} : null;
      if (!cost)note(host,selectedMix.start+' 起算的共同成本不适用于该季度，仅比较两种收益率。');
    }
    if (cost) {
      const verdict = el('div', null, host, 'vc-verdict');
      el('b', cost.navPct*cost.proxyPct<0 ? '两种估值落在成本线两侧' : '同一参考成本下的偏离', verdict);
      el('span', '复权净值 '+signed(cost.navPct,'%')+'，指数代理 '+signed(cost.proxyPct,'%')+
          '。共同起算 '+cost.start+'，成本 '+amount(cost.costYi)+'元，本机可知 '+cost.available+'。', verdict);
    }
    note(host, '按报告日机构份额乘单位净值建篮子，持有至下一报告期；第二季沿用第一季末复权市值。分母为合格代码的季初市值之和，两种方法共用，不穿透底层持仓。期初持仓可能事后才披露，不是实时收益。'+
      (group==='二级债基'?'二级债基仅作固收＋代理，不代表全部固收＋。':'主动权益仅含普通股票型和偏股混合型基金。'));
    const audit = folding(host, '各季分母与核验范围');
    note(audit, '按份额代码核对净值，缺失、报告日单位净值不符的剔除。单季复权净值倍数超出 0.5 至 2 时，仅保留与单位净值倍数相对差不超过 0.10% 的代码。覆盖率按报告日机构持有市值计算。');
    table('季度对照 · 亿元', ['报告期','估值交易日','合格 / 全部','季初','净值法期末','指数法期末','差额','差值（百分点）','可知日'],
      series.map(x => [x.report, x.fromDay+' 至 '+x.toDay, x.eligible+' / '+x.universe,
        ...(x.protected ? ['保护','保护','保护','保护'] : [x.startYi, x.endYi, x.proxyEndYi, signed(x.gapYi)]),
        signed(x.spreadPp), x.available]), audit);
    if (local && r.rows?.length) quarterDetail(r);
  }

  function fundPanel(grid) {
    const pane = el('div', null, grid, 'vc-pane');
    el('b', '宽基 ETF 机构持有 · 亿元', pane);
    const legend = el('div', null, pane, 'vc-key');
    el('span', '剔除联接', legend);
    el('span', '联接基金', legend);
    const max = Math.max(...etfs.map(r => r.includingYi), .01);
    for (const r of etfs) {
      const row = el('div', null, pane, 'vc-stack');
      el('span', r.period+' · '+r.products+' 只', row);
      const track = el('span', null, row, 'vc-track');
      for (const v of [r.excludingYi, r.feederYi]) el('i', null, track).style.width = (100*v/max)+'%';
      el('strong', f(r.includingYi), row);
      row.title = '剔除联接 '+amount(r.excludingYi)+'元，联接 '+amount(r.feederYi)+'元';
    }
    const r = etfs.at(-1);
    line(pane, '含联接 / 剔除联接', pct(r.includingPct)+' / '+pct(r.excludingPct));
    note(pane, r.period+' 以 '+r.products+' 只基金总市值 '+amount(r.totalYi)+'元为分母，非等权。含联接 '+amount(r.includingYi)+'元，扣除 '+amount(r.feederYi)+'元后为 '+amount(r.excludingYi)+'元。');
    note(pane, '本机可知 '+r.available+'。联接按登记持有单列，不穿透最终投资人。');
  }

  function insurancePanel(grid) {
    const pane = el('div', null, grid, 'vc-pane');
    el('b', '保险账户 × 宽基 ETF · 同名登记行', pane);
    for (const r of insurance) {
      const item = el('div', null, pane, 'vc-ins');
      line(item, span(r), signed(r.changeYi)+' 亿', cls(r.changeYi));
      el('div', '期初 '+f(r.priorYi)+' → 期末 '+f(r.currentYi)+' 亿元', item);
      note(item, r.products+' / '+r.comparable+' 只可比 ETF · 保险 '+r.matches+' / 同名机构 '+r.allMatches+' 行 · 可知 '+r.available);
    }
    const end = etfs.at(-1);
    if (!end.reported) note(pane, end.period+' 未列前十名，不能据此判断退出或清仓。');
    note(pane, '仅两期前十中都唯一同名的保险登记行，两端份额均按本期末净值折算。非净申赎、非全行业持仓；与宽基机构口径重叠，不加总。');
  }

  function quarterDetail(r) {
    const box = folding(host, r.group+' · '+r.end+' 逐代码核验');
    note(box, '复权 / 单位净值日期：'+r.trades.join('、')+'。净值回执按 '+r.periods.join('、')+
      ' 的 pfreturn、pftrade 核对。指数 '+r.indexCode+' 回执 '+r.marks.map(m=>m[2].slice(0,12)).join('、')+'。');
    const bar = el('div', null, box, 'etfb-controls vc-choose');
    const query = el('input', null, bar);
    query.type = 'search';
    query.placeholder = '基金代码或待核原因';
    query.setAttribute('aria-label', query.placeholder);
    const prev = el('button', '上一页', bar), next = el('button', '下一页', bar);
    prev.type = next.type = 'button';
    const label = el('small', null, bar), panel = el('div', null, box);
    let offset = 0;
    const draw = () => {
      const text = query.value.trim().toUpperCase();
      const list = r.rows.filter(x => !text || x[0].includes(text) || x[5]?.includes(text));
      const pages = Math.max(1, Math.ceil(list.length/20));
      prev.disabled = !offset;
      next.disabled = offset+1 >= pages;
      label.textContent = (offset+1)+' / '+pages+' 页 · '+list.length+' 行';
      panel.replaceChildren();
      if (!list.length) return;
      const cells = a => a.map(x => f(x)).join(' / ');
      table('期初与期末为合格篮子市值 · 亿元',
        ['代码','报告份额','单位净值（元）','报告市值','各期复权净值','各期单位净值','季初','季末','核验','份额回执'],
        list.slice(offset*20,offset*20+20).map(([k,n,v,adj,raw,reason,i]) => {
          const seed = n*v/1e8;
          const mark = j => reason ? null : seed*(adj.at(j)/adj[0]);
          return [k,n,v,seed,cells(adj),cells(raw),mark(-2),mark(-1),reason || '合格',r.receipts[i].slice(0,12)];
        }), panel);
    };
    query.oninput = () => { offset = 0; draw(); };
    prev.onclick = () => { offset--; draw(); };
    next.onclick = () => { offset++; draw(); };
    box.ontoggle = () => { if (box.open && !panel.childElementCount) draw(); };
  }
  function fundTables() {
    const audit = folding(host, '宽基 ETF 存量与相邻两期份额变化');
    table('按期末净值折算 · 亿元', ['报告期','只数','总市值','含联接','联接','剔除联接','含联接占比','剔除后占比','可知日'],
      etfs.map(x => [x.period, String(x.products), x.totalYi, x.includingYi, x.feederYi, x.excludingYi,
        pct(x.includingPct), pct(x.excludingPct), x.available]), audit);
    if (changes.length) {
      table('同一批 ETF 的份额变化折算 · 亿元', ['可比期间','只数','含联接变化','联接变化','剔除后变化','可知日'],
        changes.map(x => [span(x), String(x.products), signed(x.includingYi), signed(x.feederYi),
          signed(x.excludingYi), x.available]), audit);
      note(audit, '仅相邻报告共同代码，份额先校准折算，再乘本期末单位净值。不是两期市值直接相减，也不是实际资金流。');
    }
    if (!local) return;
    for (const r of etfs) {
      if (!r.rows?.length) continue;
      const section = folding(audit, r.period+' · 逐只对账');
      const prior = changes.find(x => x.end === r.period);
      const delta = new Map(prior?.rows?.map(d => [d[0], d]) || []);
      table('期末 '+r.tradeDay+' · 持有金额及变化为亿元',
        ['代码','基金','净值（元）','含联接','联接','剔除后','剔除后变化','联接变化','原表机构含联接','结构页','报告摘要','份额回执'],
        r.rows.map(a => [a.code,a.name,a.nav,a.includingShares*a.nav/1e8,a.feederShares*a.nav/1e8,
          a.excludingShares*a.nav/1e8,signed(delta.get(a.code)?.[1]),signed(delta.get(a.code)?.[2]),
          a.includesFeeder?'是':'否',String(a.page),a.sha256.slice(0,12),a.receipt.slice(0,12)]), section);
    }
    for (const r of insurance) {
      if (!r.rows?.length) continue;
      const section = folding(audit, span(r)+' · 保险匹配 '+r.matches+' 行');
      table('同名登记行 · 期末净值折算', ['代码','登记名','期初份额','期末份额','净值（元）','期初（亿）','期末（亿）','变化（亿）','前期页','本期页'],
        r.rows.map(([k,n,a,b,v,x,y,z,p,t]) => [k,n,a,b,v,x,y,signed(z),p,t]), section);
    }
  }
  if (quarters.length) comparison();
  if (etfs.length) {
    const grid = el('div', null, host, 'vc-grid vc-funds');
    fundPanel(grid);
    if (insurance.length) insurancePanel(grid);
    fundTables();
  }
};
})();

;
(() => {
'use strict';
window.flowOverlap = function(ctx, {choice, f, signed, cls}) {
  const {data, asOf, el, body, privateView, table} = ctx;
  const x = data.flowOverlap, stock = data.flowInvestors;
  if (x?.schema !== 'product-overlap/1' || !stock || !x.groups?.length || !x.availableFrom ||
      x.asof !== data.asof || stock.asof !== x.asof || stock.end !== x.report || stock.vintage !== x.vintage ||
      (x.prior && stock.start !== x.prior) || x.availableFrom > x.observedOn ||
      (asOf && (asOf < x.availableFrom || asOf < x.report || asOf < stock.timing?.availableFrom))) return;
  const matches = (a,b) => a && a.seats===b.seats && Math.abs(a.visible-b.valueYi)<.00001;
  const fund = stock.groups['公募基金'];
  if (!matches(fund,x) || !x.parents.every(p=>matches(stock.groups[p.name],p))) return;
  if (choice && !['合计','公募基金',...x.parents.map(p=>p.name)].includes(choice)) return;

  const local = privateView && data.audience==='local' && !!x.rows;
  const root = el('div',null,body,'po-root');
  const caption = el('div',null,root,'po-caption');
  el('b','公募席位 · 按基金合同复核',caption);
  el('span',x.report+(local?' · 已核验 ':' · 公开单列 ')+x.labeledSeats+' / '+x.seats+' 条 · 覆盖市值 '+f(x.coveragePct)+'%',caption);
  const help = (target,text) => el('p',text,target,'po-note');
  help(root,'分母为股票前十流通股东中的可见公募市值 '+f(x.valueYi)+' 亿元。按合同全称和同季资料核验，A/C 等份额合并；同一基金持有不同股票分计席位。');
  if(!local) help(root,'少量已核验的小样本并入“待核或未单列”，仍计入总席位与总市值。未单列不等于未核实。');
  const headers = ['产品类别','合同 / 席位','市值（亿元）','占公募','可比席位','变化（亿元）'];
  const first = el('div',null,root,'po-grid po-head');
  for (const h of headers) el('span',h,first);
  const alias = {'被动指数型股票基金':'被动股票指数','增强指数型股票基金':'增强股票指数',
    '灵活配置型基金':'灵活配置','普通股票型基金':'普通股票','偏股混合型基金':'偏股混合',
    '股债平衡型基金':'股债平衡','混合债券型基金(二级)':'二级债基','偏债混合型基金':'偏债混合'};
  for (const [i,p] of x.parents.entries()) {
    const group = el('div',null,root,'po-block'+(i?' po-second':'')+(choice===p.name?' po-current':''));
    const title = el('div',null,group,'po-band');
    el('strong',p.name,title);
    el('span',p.seats+' 条 · '+f(p.valueYi)+' 亿元',title);
    for (const r of x.groups.filter(g=>g.parent===p.name)) {
      const row = el('div',null,group,'po-grid po-row'+(r.contracts==null?' po-pending':''));
      const label = el('b',alias[r.category]||r.category,row);
      label.title=r.category;
      const pair = el('span',(r.contracts??'—')+' / '+r.seats,row);
      pair.dataset.hint='合同 / 席位';
      const amount = el('span',null,row,'po-amount');
      const bar = el('span',null,amount,'po-meter');
      el('i',null,bar).style.width=Math.min(100,r.pct)+'%';
      el('strong',f(r.valueYi),amount);
      el('span',f(r.pct)+'%',row,'po-pct');
      el('span',String(r.comparable??'—'),row,'po-compare').dataset.hint='可比';
      el('b',signed(r.changeYi),row,'po-delta '+cls(r.changeYi)).dataset.hint='变化（亿）';
    }
  }
  if (x.prior) help(root,x.prior+' 至 '+x.report+'，只比较两期同股、同登记名且同合同同类别的可核席位。变化按股数差乘本期末收盘价折算，不是基金申赎或实际成交。');
  else help(root,'缺少可核上期，变化不补零。');
  const proof = el('details',null,root,'po-proof');
  el('summary','名录、报告与核验时间',proof);
  help(proof,'本期集中披露截止 '+x.disclosureCutoff+'，不是逐家公司公告日。名录收到 '+x.catalogueReceived+
    '，指数调样公告 '+x.vintage+'，本机核验 '+x.verifiedOn+'。固定名单事后复算。');
  help(proof,'股票股东表确认席位，基金季末净值、股票资产和重仓表核对合同。两张前十表的排序对象不同，不要求互相上榜。未核实名录不等于主动；“—”表示未核实、不可比或受小样本保护。');
  table('基金端的同季证据',['类别','基金重仓也列出同股（条）','已核基金季报公告日'],
    x.groups.filter(g=>g.contracts).map(g=>[alias[g.category]||g.category,String(g.cross??'—'),
      g.firstPublished?g.firstPublished+' 至 '+g.lastPublished:'仅核季末资料']),proof);
  if (local) renderLocal();

  function renderLocal() {
    const box = el('details',null,root,'po-proof');
    el('summary','本机 · 逐席核验与待核原因',box);
    help(box,Object.entries(x.exclusions).map(([why,n])=>why+' '+n+' 条').join('；'));
    const bar = el('div',null,box,'etfb-controls po-filter');
    const mode = el('select',null,bar);
    mode.setAttribute('aria-label','核验状态或产品类别');
    const types = [...new Set(x.groups.filter(g=>g.contracts).map(g=>g.category))];
    for (const type of ['待核','全部','可比',...types]) {
      el('option',alias[type]||type,mode).value=type;
    }
    mode.value=Object.keys(x.exclusions).length?'待核':'全部';
    const input = el('input',null,bar);
    input.type='search';
    input.placeholder='股票、基金代码、登记名或原因';
    input.setAttribute('aria-label',input.placeholder);
    const back = el('button','上一页',bar), next = el('button','下一页',bar);
    back.type=next.type='button';
    const status=el('small',null,bar), panel=el('div',null,box);
    let page = 0;
    function draw() {
      const term=input.value.trim().toLowerCase();
      const list=x.rows.filter(r=>{
        const p=x.products[r.product];
        if (!(mode.value==='全部' || (mode.value==='待核' && r.reason) ||
            (mode.value==='可比' && r.changeYi!=null) || mode.value===p?.category)) return false;
        return !term || [r.stock,r.name,r.holder,r.reason,p?.manager,p?.classes.join(' ')].join(' ').toLowerCase().includes(term);
      });
      const pages=Math.max(1,Math.ceil(list.length/20));
      page=Math.max(0,Math.min(page,pages-1));
      back.disabled=!page;
      next.disabled=page+1>=pages;
      status.textContent=(page+1)+' / '+pages+' 页 · '+list.length+' 条';
      panel.replaceChildren();
      if (!list.length) return;
      table('报告期 '+x.report+' · 市值与变化为亿元',
        ['股票','登记名','核验依据或原因','二级类别','市值','名次','股数','可比上期股数','变化','管理人',
          '份额代码','基金公告日','公告编号','本期回执','上期回执'],
        list.slice(page*20,page*20+20).map(r=>{
          const p=x.products[r.product];
          return [r.stock+' '+r.name,r.holder,r.reason||r.cross,p?.category,r.valueYi,String(r.place),
            r.shares,r.priorShares,signed(r.changeYi),p?.manager,p?.classes.join('、'),p?.notice?.published,
            p?.notice?.uid,r.receipt?.slice(0,12),r.priorReceipt?.slice(0,12)];
        }),panel);
    }
    box.ontoggle=()=>{if(box.open&&!panel.childElementCount)draw();};
    mode.onchange=input.oninput=()=>{page=0;draw();};
    back.onclick=()=>{page--;draw();};
    next.onclick=()=>{page++;draw();};
  }
};
})();

;
/* Aggregate-only projection. Never fall back to the local strategy tables. */
(() => {
  'use strict';
  const iso = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
  const month = d => Number(d.slice(0,4))*12 + Number(d.slice(5,7))-1;
  const week = d => Math.floor((Date.parse(d)/86400000+3)/7);
  const colors = ['#266e9f','#ac6315'];

  function visible(rows, weekly, day) {
    const period = weekly ? week : month;
    const points = [];
    let prior;
    for (const r of rows) {
      if (!iso(r.end) || !iso(r.knownAt) || r.knownAt < r.end || r.knownAt > day ||
          (weekly && (!iso(r.start) || r.start >= r.end)) ||
          !Number.isInteger(r.up) || r.up < 0 || r.up > 8 ||
          !Number.isInteger(r.widthBin) || r.widthBin < 0) continue;
      const slot = period(r.end);
      if (prior && slot <= prior.slot) return [];
      if (prior) {
        for (let i=prior.slot+1; i<slot; i++) {
          const label = weekly ? new Date((i*7+1)*86400000).toISOString().slice(0,10)
            : Math.floor(i/12)+'-'+String(i%12+1).padStart(2,'0');
          points.push({label});
        }
      }
      // A late issue may be missing in the middle of a replay. Do not expose
      // its paired movement until both editions are actually in this view.
      const standard = p=>new Date(p.end).getUTCDay()===5&&Date.parse(p.end)-Date.parse(p.start)===4*86400000;
      const pair = prior && prior.slot+1===slot && prior.end===r.prevEnd && Number.isInteger(r.moveBin) &&
        (!weekly || (standard(prior)&&standard(r)));
      const p = {end:r.end,slot,known:r.knownAt,share:r.up*12.5,
        label:weekly?r.end:r.end.slice(0,7), start:weekly?r.start:null,
        width:r.widthBin, move:pair?r.moveBin:null, delta:pair?r.up*12.5-prior.share:null,
        pairKnown:pair && prior.known>r.knownAt?prior.known:r.knownAt};
      points.push(p);
      prior=p;
    }
    return points;
  }

  // Draw the published interval itself, not an estimated point at its midpoint.
  function interval(points,key,name,index) {
    const color=colors[index];
    return {name,type:'custom',xAxisIndex:1,yAxisIndex:1,clip:true,color,
      itemStyle:{color},encode:{x:0,y:[1,2]},silent:true,
      data:points.flatMap((p,i)=>Number.isInteger(p[key])?[[i,p[key]/4,(p[key]+1)/4]]:[]),
      renderItem(params,api) {
        const [x,y]=api.coord([api.value(0),api.value(1)]);
        const top=api.coord([api.value(0),api.value(2)])[1];
        const w=Math.min(13,api.size([1,0])[0]*.39);
        const left=x+(index?0.06:-1.06)*w;
        const center=left+w/2;
        const zero=api.coord([api.value(0),0])[1];
        return {type:'group',children:[
          {type:'line',shape:{x1:center,x2:center,y1:zero,y2:top<zero?y:top},
            style:{stroke:color,opacity:.32,lineWidth:1.5}},
          {type:'rect',shape:{x:left,y:top,width:w,height:y-top},
            style:{fill:color,stroke:color,lineWidth:1}}
        ]};
      }};
  }

  function draw(panel,points,{charts,format},plot,band,clockLabel,period) {
    const labels=points.map(p=>p.label);
    const n=charts?.length;
    plot(panel,period+' · 正收益类别占比（%）',labels,[
      ['正收益覆盖',points.map(p=>p.share??null),'bar',0,{
        barMaxWidth:24,barMinHeight:2,
        itemStyle:{color:p=>p.value===50?'#718294':p.value>50?'#bf5155':'#228374'},
        markLine:{silent:true,symbol:'none',label:{show:false},
          lineStyle:{color:'#8291a3',type:'dashed'},data:[{yAxis:50}]}
      }]
    ],['%']);
    const node=panel.querySelector?.('.etfb-chart');
    const c=charts?.length>n ? charts.at(-1) : node && window.echarts?.getInstanceByDom?.(node);
    if (!c) return;
    const tooltip=params=>{
      const p=points[labels.indexOf(params[0]?.axisValue ?? params[0]?.axisValueLabel)];
      if (!p?.end) return '无完整样本';
      return [(p.start?p.start+' 至 ':'')+p.end+' · '+clockLabel+' '+p.known,
        '正收益覆盖  '+format(p.share)+'%',
        '四分位距  '+band(p.width)+' 个百分点',
        ...(p.move==null?['无相邻同口径比较']:['同类变动中位数  '+band(p.move)+' 个百分点']),
        ...(p.pairKnown>p.known?['比较'+clockLabel+'  '+p.pairKnown]:[])].join('\n');
    };
    const frame={left:47,right:15,containLabel:false};
    const axis={type:'category',data:labels,boundaryGap:true,axisTick:{show:false},
      axisLabel:{fontSize:10,hideOverlap:true,formatter:s=>s.length===10?s.slice(5):s},
      axisLine:{lineStyle:{color:'#758495'},onZero:false}};
    const value={type:'value',name:'',axisLabel:{formatter:v=>format(v),fontSize:10},
      splitLine:{lineStyle:{color:'#e0e9ee'}},splitNumber:3};
    c.setOption({
      tooltip:{trigger:'axis',renderMode:'richText',confine:true,formatter:tooltip},
      axisPointer:{link:[{xAxisIndex:'all'}]},
      grid:[{...frame,top:10,height:92},{...frame,top:151,bottom:27}],
      xAxis:[{...axis,gridIndex:0,show:false},{...axis,gridIndex:1}],
      yAxis:[{...value,min:0,max:100,interval:25,gridIndex:0},{...value,gridIndex:1}],
      legend:{top:112,selectedMode:false,itemWidth:10,itemHeight:8,itemGap:12,
        data:['四分位距','同类变动中位数'],formatter:s=>s+' (百分点)'},
      series:[{name:'正收益覆盖'},interval(points,'width','四分位距',0),
        interval(points,'move','同类变动中位数',1)]
    });
    c.resize();
  }

  window.privateBreadth = function(ctx,{section,grid,plot,strip,day,reading}) {
    const {data,el,note,format}=ctx;
    const doc=data.privateBreadth;
    if (doc?.schema!=='private_breadth.v1' || !iso(day) || !iso(doc.asof) ||
        doc.asof!==(reading?.through??data.asof) || doc.classes!==8 || doc.stepBp!==25 ||
        !Array.isArray(doc.weekly) || !Array.isArray(doc.monthly)) return;
    const cutoff=day<doc.asof?day:doc.asof;
    const clockLabel=reading?.strict?'核验日':'版本代理日';
    const eligible=(rows,w)=>reading?reading.publicRows(rows,w):rows;
    const sets=[visible(eligible(doc.weekly,true),true,cutoff),visible(eligible(doc.monthly,false),false,cutoff)];
    if (!sets.some(a=>a.length)) return;
    section('策略扩散','策略扩散 · 固定类别的正收益覆盖');
    const pair=grid();
    pair.classList.add('fd-grid');
    const band=k=>'['+format(k/4)+', '+format((k+1)/4)+')';
    sets.forEach((points,i)=>{
      if (!points.length) return;
      const panel=el('div',null,pair,'fd-panel');
      const full=points.filter(p=>p.end), last=full.at(-1);
      const known=full.map(p=>p.known).sort();
      const period=i?'月度':'周度';
      const name=period+(i?' · 排排网代销样本均值':' · 新财富成分中位数');
      const cap=el('div',null,panel,'fd-cap');
      el('strong',name,cap);
      el('span',full.length+' 期 · '+(i?full[0].label:full[0].start)+' 至 '+(i?last.label:last.end),cap);
      const headline=el('div',null,panel,'fd-lead');
      el('b',format(last.share)+'%',headline);
      el('span','截至 '+last.end+' · '+clockLabel+' '+last.known,headline);
      const move=last.delta;
      if (move!=null) el('strong',move===0?'覆盖持平':'较上'+(i?'月':'周')+
        (move>0?'扩大':'收窄')+format(Math.abs(move))+' 个百分点',headline,move>0?'fd-up':move<0?'fd-down':'');
      if(last.pairKnown>last.known)el('span','比较'+clockLabel+' '+last.pairKnown,headline);
      draw(panel,points,ctx,plot,band,clockLabel,period);
      el('div','本期四分位距 '+band(last.width)+(last.move==null?' · 无相邻可比期':
        ' · 同类变动中位数 '+band(last.move))+'（百分点）',panel,'fd-bands');
      el('div',clockLabel+' '+known[0]+(known[0]===known.at(-1)?'':' 至 '+known.at(-1))+
        (i?' · 仅分策略月平均收益':' · 8 类中 5 类为不同基准指增'),panel,'fd-meta');
      if(reading?.local)window.strategyLens.drill(panel,full,!i,ctx,reading.local.grades);
      else if(ctx.table){
        const fold=el('details',null,panel,'fd-history');
        fold.style.minWidth='0';
        el('summary',period+'覆盖核对',fold);
        ctx.table(period+'扩散历史（区间单位：百分点）',['截至','覆盖 %','四分位距','同类变动',clockLabel],
          full.slice().reverse().map(p=>[p.end,format(p.share),band(p.width),p.move==null?'—':band(p.move),
            p.pairKnown>p.known?p.known+' / 比较 '+p.pairKnown:p.known]),fold);
      }
    });
    note('两组各固定 8 类，产品样本可变。覆盖率是收益为正的类别占比，不是产品盈利比例或全市场估计。四分位距反映中间一半类别的分化；相邻同类先作差再取中位数。两项按 0.25 个百分点分档，左含右不含。');
    note((reading?.strict?'按汇总核验日，前后两期均可见才比较。':
      '版本代理日取周报公开日与分布表修改日的较晚日、月报原件修改日，非确证首发日。')+
      '缺期不补，非标准周不计变化；不跨来源比较或复利。');
  };
})();

;
(() => {
'use strict';
function edition(book,day,cut){
  if(!cut)return null;
  return book?.revisions?.[day]?.find(r=>r.received.slice(0,10)<=cut&&cut<r.until.slice(0,10))||null;
}
function visible(book,clock,proof,cut,fixed={}){
  if(!book||!cut)return book;
  const by=s=>typeof s==='string'&&s.slice(0,10)<=cut;
  const days={};
  const times=proof?.schema==='radar-evidence/1'?proof:{};
  for(const [d,r] of Object.entries(book.days)){
    if(d>cut||!by(clock?.days?.[d]?.first||fixed[d]))continue;
    const prior=edition(clock,d,cut);
    const row={...r,...prior?.radar};
    const volume=by(times.turn?.[d]),close=by(times.change?.[d]);
    if(!volume)row.ratio=row.turn=null;
    if(!close)row.change=null;
    if(!volume||!close)row.event=null;
    row.future=Object.fromEntries(Object.entries(r.future).map(([h,[end,ret]])=>
      [h,[end,end<=cut&&by(times.future?.[d]?.[h])?ret:null]]));
    days[d]=row;
  }
  return {...book,days};
}
function available(first,calendar){
  if(!first)return null;
  const d=first.slice(0,10),minute=first.slice(11,16);
  // A report arriving at the closing print was not actionable at that print.
  return calendar.find(t=>t>d||t===d&&minute<'15:00')||null;
}
function phase(first,nextDay){
  if(!first||!nextDay)return null;
  const stamp=first.slice(0,16);
  return stamp<nextDay+'T09:30'?0:stamp<nextDay+'T15:00'?1:2;
}
function study({clock,dates,series,calendar,end,field,median,proof}){
  const windows=[1,5,20],counts=[0,0,0];
  const after={},byEvent=windows.map(()=>[]),byReceipt=windows.map(()=>[]);
  const eligible=calendar.filter(v=>v<=end),seen=new Set();
  const usable=c=>c&&c[0]<=end&&Number.isFinite(c[1]);
  for(const d of dates.slice().sort().reverse()){
    const row=series[d],received=clock.days[d]?.first;
    if(!received||!row)continue;
    const need=field==='event'&&proof?[received,proof.turn[d],proof.change[d]]:[received];
    if(!need.every(Boolean))continue;
    const first=need.sort((a,b)=>Date.parse(a)-Date.parse(b)).at(-1);
    const start=available(first,eligible);
    const initial=clock.revisions[d]?.[0]?.radar||row;
    const changed=initial[field]!==row[field];
    after[d]={first,start,changed,received};
    if(changed)continue;
    const id=phase(first,row.future[1]?.[0]);
    if(id===null||!usable(row.future[1]))continue;
    counts[id]++;
    // A single historic import can contain months of signals with an identical next return.
    if(id===2){after[d].delayed=true;continue}
    if(!start)continue;
    if(seen.has(start)){after[d].duplicate=true;continue}
    seen.add(start);
    for(const [i,h] of windows.entries()){
      const fromEvent=row.future[h],fromReceipt=series[start]?.future[h];
      if(!usable(fromEvent)||!usable(fromReceipt))continue;
      byEvent[i].push(fromEvent[1]);byReceipt[i].push(fromReceipt[1]);
    }
  }
  return {counts,after,comparison:windows.map((n,i)=>[n,byEvent[i].length,median(byEvent[i]),median(byReceipt[i])])};
}
function paired(section,comparison){
  const area=section('沪深300后续涨跌中位数','及时回执 · 逐窗配对');
  const grid=document.createElement('div');grid.className='receipt-pairs';area.append(grid);
  const max=Math.max(.01,...comparison.flatMap(x=>x.slice(2)).filter(Number.isFinite).map(Math.abs));
  for(const [h,count,a,b] of comparison){
    const col=document.createElement('div'),caption=document.createElement('strong');
    caption.textContent=h+' 日 · '+(count?count+' 对':'暂无完整配对');
    col.append(caption);grid.append(col);
    for(const [i,v] of [a,b].entries()){
      const row=document.createElement('div'),label=document.createElement('span'),score=document.createElement('b');
      const track=document.createElement('span'),fill=document.createElement('i');track.className='rc-axis';
      const valid=Number.isFinite(v);
      label.textContent=i?'收到后首个收盘':'事件日收盘';
      score.textContent=valid?(v>0?'+':'')+v.toFixed(2)+'%':'未满';
      const width=valid?Math.abs(v)/max*50:0;
      fill.style.width=width+'%';fill.style.left=(v<0?50-width:50)+'%';
      track.append(fill);row.append(label,track,score);col.append(row);
    }
  }
  const note=document.createElement('p');note.className='note';
  note.textContent='每个窗口只比较两个起点均已走完、次日收盘前已收齐的同一批触发日。分类变化剔除，起算日相同只保留最近的事件。回执指本机首次收齐，不是供应商首发。样本少、区间可能重叠，不作为策略收益。';
  area.append(note);
}
function draw(ctx){
  const {dates,section,end,kind}=ctx;
  const result=study(ctx),{counts,comparison}=result,n=counts.reduce((a,b)=>a+b,0);
  const area=section(ctx.field==='event'?'何时能判断 · 申赎、成交与指数齐备':'何时拿到完整申赎数据',kind+' · '+n+' 个次日可核样本');
  const lane=document.createElement('div');lane.className='receipt-timeline';area.append(lane);
  if(n){
    const colors=['#2a5dbc','#c97522','#77869a'];
    for(const [i,label] of ['次日开盘前','次日盘中','次日收盘及以后'].entries()){
      const item=document.createElement('div'),number=document.createElement('b'),hint=document.createElement('span');
      item.style.setProperty('--receipt-color',colors[i]);
      hint.textContent=label;number.textContent=counts[i]+' 次';item.append(hint,number);lane.append(item);
    }
    const track=document.createElement('div');track.className='receipt-share';track.setAttribute('aria-hidden','true');
    counts.forEach((v,i)=>{const el=document.createElement('span');el.style.background=colors[i];el.style.width=v/n*100+'%';track.append(el)});
    lane.append(track);
  }
  const note=document.createElement('p');note.className='note';area.append(note);
  note.textContent=n?'共 '+dates.length+' 次触发。首版在次日收盘及以后才收齐的有 '+counts[2]+' 次，不能用这些次日涨跌推断收到数据后的表现。':'截至 '+end+' 尚无兼具首版回执和次日行情的触发样本。';
  if(comparison.some(r=>r[1]))paired(section,comparison);
  return result;
}
window.etfReceiptStudy={edition,visible,available,phase,study,draw};
})();

;
'use strict';

(() => {
const iso = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;

// Summary, holder rows and sensitivity all use the same verified edition.
function qualityRows(ctx) {
  const {data, asOf} = ctx;
  const known = typeof ctx.knownBy === 'function' ? ctx.knownBy() : ctx.knownBy;
  const q = data?.flowQuality, book = data?.flowInstitutions;
  const cut = known === undefined ? asOf : known;
  if (q?.schema !== 'institution-quality/1' || !iso(q.asof) || q.asof !== data.asof ||
      q.asof !== data.flowInstitutions?.asof || !iso(q.availableFrom) || !iso(q.observedOn) ||
      q.asof > q.availableFrom || q.availableFrom > q.observedOn || !iso(q.report) ||
      q.report > q.asof || !Array.isArray(q.rows) ||
      (data.flowInstitutions.periods && q.report !== data.flowInstitutions.periods.at(-1)) ||
      (asOf != null && !iso(asOf)) || (cut != null && (!iso(cut) || cut < q.availableFrom))) return [];
  // A later verification edition cannot move the disclosure date or the valuation day.
  const end = asOf && asOf < q.asof ? asOf : q.asof;
  const periods = book.periods?.filter(d => iso(d) && iso(book.cutoffs?.[d]) &&
    d < book.cutoffs[d] && book.cutoffs[d] < end);
  const report = periods ? periods.at(-1) : q.report;
  if (!report || (end === q.asof && report !== q.report)) return [];
  if (periods && periods.some(d => Object.values(book.assets || {}).some(s => {
    const r = s.rows?.[d];
    return !iso(r?.knownFrom) || r.knownFrom <= book.cutoffs[d] || r.knownFrom > end ||
      !iso(r.tradeDay) || r.tradeDay > d;
  }))) return [];
  const pairs = q.rows.filter(r => r && iso(r.period) && iso(r.prior) && iso(r.knownFrom) &&
    r.prior < r.period && r.period <= report && r.period < r.knownFrom && r.knownFrom <= end &&
    (!periods || (periods.includes(r.period) && periods.includes(r.prior) && book.cutoffs[r.period] < r.knownFrom)) &&
    Number.isFinite(r.net) && r.pairs > 0);
  return pairs.some(r => r.period === report) ? pairs : [];
}

window.flowQuality = function(ctx, {selectedMix, host} = {}) {
  const {data, body, el, format, select, table, privateView} = ctx;
  const q = data?.flowQuality, pairs = qualityRows(ctx);
  const ok = Number.isFinite, total = '三类合计';
  const num = v => ok(v) ? format(Math.abs(v) < .005 ? 0 : v) : '未披露';
  const sign = (v, unit = '') => ok(v) ? (v >= .005 ? '+' : '') + num(v) + unit : '未披露';
  const tone = v => v >= .005 ? 'fq-up' : v <= -.005 ? 'fq-down' : '';
  const periods = [...new Set(pairs.map(r => r.period))].sort();
  if (!periods.length) return false;
  const root = el('section', null, host || body, 'fq');
  const line = (text, cls = 'fq-note') => el('p', text, root, cls);
  const heading = text => {
    const h = el('div', null, root, 'fq-head');
    el('h4', text, h);
    return h;
  };
  function metric(row, label, text, sub, cls = '') {
    const cell = el('div', null, row, 'fq-cell');
    el('span', label, cell, 'fq-label');
    el('b', text, cell, cls);
    if (sub) el('small', sub, cell);
    return cell;
  }
  const report = periods.at(-1);
  const from = pairs.filter(r => r.period === report).map(r => r.knownFrom).sort().at(-1);
  const costs = (Array.isArray(q.costs) ? q.costs : []).filter(r => r && r.period === report &&
    iso(r.start) && r.start <= r.period && iso(r.day) && from <= r.day && r.day <= q.asof &&
    (!ctx.asOf || r.day <= ctx.asOf) &&
    [r.strictPct, r.deviationPct, r.gapPp].every(ok));
  const start = selectedMix?.start || costs.map(r => r.start).sort()[0];
  const marks = costs.filter(r => r.start === start && (!selectedMix || r.day === selectedMix.day));
  if (marks.length === 4 && new Set(marks.map(r => r.day)).size === 1 &&
      new Set(marks.map(r => r.group)).size === 4 && marks.some(r => r.group === total)) {
    const head = heading('严格筛选对成本偏离的影响');
    el('span', start + ' 共同起算 · 持仓 ' + report + ' · 估值 ' + marks[0].day, head);
    const peak = marks.filter(r => r.group !== total).sort((a,b) => Math.abs(b.gapPp)-Math.abs(a.gapPp))[0];
    const flips = marks.filter(r => r.strictPct*r.deviationPct < 0);
    const summary = Math.abs(peak.gapPp) >= .005 ?
      peak.group + '受影响最大：成本偏离从 ' + sign(peak.strictPct,'%') + ' 变为 '+sign(peak.deviationPct,'%')+
        '，相差 ' + num(Math.abs(peak.gapPp)) + ' 个百分点。' :
      start === report ? '起算期就是持仓报告期，两种口径均从当期估值起算。' :
        '各类成本偏离的差异均小于 0.01 个百分点。';
    const crossing=flips.map(r=>r.group+(r.deviationPct>0?'从低于成本变为高于成本':'从高于成本变为低于成本')).join('；');
    line(summary + (crossing ? crossing+'。' : Math.abs(peak.gapPp)>=.005?'复核前后均未跨过成本线。':''), 'fq-brief');
    const plot = el('div', null, root, 'fq-plot');
    const scale = Math.max(.01, ...marks.map(r => Math.abs(r.gapPp)));
    for (const r of marks) {
      const row = el('div', null, plot, 'fq-cost' + (r.group === total ? ' fq-sum' : ''));
      el('strong', r.group, row);
      metric(row, '严格偏离', sign(r.strictPct, '%'));
      metric(row, '核验后偏离', sign(r.deviationPct, '%'));
      const track = el('div', null, row, 'fq-track');
      track.setAttribute('aria-hidden','true');
      const bar = el('i', null, track, r.gapPp < 0 ? 'fq-left' : '');
      bar.style.width = (Math.abs(r.gapPp) < .005 ? 0 : Math.abs(r.gapPp)*50/scale) + '%';
      metric(row, '差值（百分点）', sign(r.gapPp), null, 'fq-delta');
    }
    line('两列持仓和估值日相同。严格口径下，折算后净值倍数超出 0.50 至 2.00 的代码按本期末重设成本；核验通过才继承原有份额成本。差值＝核验后偏离减严格偏离，合计按总估值与总成本计算。');
  } else if (selectedMix) {
    line('当前起点与估值日没有完整的三类成本核对，仅列可核的持仓变化。');
  }

  const head = heading('可比样本与剔除金额（亿元）');
  const period = periods.length > 1 && select ?
    select('qualityPeriod', '持仓报告期', periods, periods.at(-1), el('div', null, head, 'etfb-controls')) :
    periods.at(-1);
  const rows = pairs.filter(r => r.period === period);
  if (!rows.length) return true;
  const dataDay = rows.map(r => r.knownFrom).sort().at(-1);
  line(rows[0].prior + ' 至 ' + period + ' · 披露口径自 ' + dataDay + ' 纳入 · 本机核验 ' + q.availableFrom +
    (period < report ? ' · 仅对照本期份额变化，不改上方估值日。' : ''));
  const driver = rows.filter(r => r.group !== total && r.restored>0 && ok(r.verifiedNet))
    .sort((a,b) => Math.abs(b.verifiedNet)-Math.abs(a.verifiedNet))[0];
  if (driver) {
    const changed = driver.strictNet*driver.net < 0 ? '，净变化方向反转' : '';
    const pct = ok(driver.impactPct) ? '，相当于复核后净变化的 ' + num(driver.impactPct) + '%（按绝对值）' : '';
    line(driver.group + '复核后补回 ' + driver.restored + ' 个基金代码，对应变化 '+
      sign(driver.verifiedNet)+' 亿元'+pct+changed+'。','fq-brief');
  }
  const grid = el('div', null, root, 'fq-grid');
  for (const r of rows) {
    const row = el('div', null, grid, 'fq-row' + (r.group === total ? ' fq-sum' : ''));
    metric(row,'可比市值覆盖',r.group,ok(r.comparablePct) ? num(r.comparablePct)+'%' : '未披露');
    metric(row,'严格净变化',sign(r.strictNet),r.strictPairs+' 个代码',tone(r.strictNet));
    metric(row,'复核补回',r.restored ? sign(r.verifiedNet) : '无补回',r.restored+' 个代码',tone(r.verifiedNet));
    metric(row,'计入净变化',sign(r.net),r.pairs+' 个代码',tone(r.net));
    metric(row,'剔除期末市值',num(r.omittedVisible),r.omitted+' 个代码');
    metric(row,'待核若纳入',r.pending ? sign(r.pendingNet) : '无待核',
      r.pending+' 个待核'+(r.blocked?' · '+r.blocked+' 个拦截':''));
  }
  const residuals = rows.filter(r => ok(r.unexplainedNet) && Math.abs(r.unexplainedNet) >= .005);
  if (residuals.length) {
    line('尚未解释的净变化（亿元）：' + residuals.map(r => r.group+' '+sign(r.unexplainedNet)).join('、')+'。','fq-alert');
  } else if (rows.every(r => ok(r.unexplainedNet))) {
    line('按未舍入金额核对，严格净变化与复核补回之和同计入净变化的差额均小于 0.01 亿元。');
  }
  line('覆盖率＝可比代码期末机构市值 ÷ 全部可见机构市值。剔除市值不含本期新见代码。待核列只试算可核对的同码份额差，不含硬性拦截，也不计入结果。份额差按期末净值折算，不代表申赎或成交。');
  if (rows.some(r => r.group === '主动权益' && r.restored)) {
    line('主动权益按合同合并各份额类别，两期机构与个人合计市值均与报告净资产相差不超过 0.10% 才恢复。');
  }

  if (privateView && data.audience === 'local' && Array.isArray(q.details) && table) {
    const traced = q.details.filter(r => r?.period === period && r.prior === rows[0].prior)
      .sort((a,b) => Math.abs(b.changeYi || 0)-Math.abs(a.changeYi || 0));
    if (traced.length) {
      const box = el('details', null, root, 'fq-detail');
      el('summary','本机核验底表 · ' + period + ' · ' + traced.length + ' 个异常或拦截代码',box);
      const grid = table('逐代码核验 · 份额为份，净值为元，金额为亿元',
        ['代码','类别','处理','上期核对','本期核对','上期份额','折算倍数','本期份额','上期净值','本期净值','调整后倍数',
          '期末市值','变化折算','上期回执前缀','本期回执前缀'],
        traced.map(r => [r.code,r.group,r.status,r.priorChecked?'通过':'未确认',r.checked?'通过':'未确认',
          r.priorShares,r.ratio,r.shares,r.priorNav,r.nav,r.multiple,r.visible,
          r.status==='拦截'?'不试算':sign(r.changeYi),r.priorReceipt?.slice(0,12),r.receipt?.slice(0,12)]),box);
      if (grid?.tBodies?.length) {
        const search = el('input', null, box, 'fq-search');
        search.type = 'search';
        search.placeholder = '代码、类别或处理结果';
        search.setAttribute('aria-label',search.placeholder);
        box.insertBefore(search,box.children[1]);
        search.oninput = () => {
          const key = search.value.trim().toLowerCase();
          traced.forEach((r,i) => {
            grid.tBodies[0].rows[i].hidden = ![r.code,r.group,r.status].join(' ').toLowerCase().includes(key);
          });
        };
      }
    }
  }
  return true;
};
window.flowQuality.available = ctx => !('flowQuality' in ctx.data)
  ? !ctx.asOf && ctx.knownBy == null : qualityRows(ctx).length > 0;
})();

;
'use strict';

window.flowNamed = function(ctx, {heading, bookmark, empty} = {}) {
  const {data, asOf, knownBy, privateView, body, el, format, table} = ctx;
  const sectionHeading = meta => {
    const section = heading?.('05','具名机构持有基金',meta);
    if (section) { section.id='named-holders'; bookmark?.(section, '具名持有'); }
    return section;
  };
  const unavailable = () => { if (empty) sectionHeading(empty); return false; };
  let q = data?.flowNamed;
  const local = privateView && data?.audience === 'local';
  const iso = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
  if (q?.schema !== 'named-holders/1' || q.asof !== data.asof || !iso(q.asof) ||
      !iso(q.availableFrom) || !iso(q.observedOn) || q.availableFrom < '2026-12-25' ||
      q.asof > q.observedOn || q.availableFrom > q.observedOn ||
      ![q.matrix,q.cohorts,q.series,q.pairs].every(Array.isArray) || !q.cohorts.length ||
      q.matrix.length !== 9 || (!local && (q.rows || q.matches || q.reports))) return unavailable();
  const revised = ctx.revised === true && knownBy === null;
  const end = asOf && asOf < q.asof ? asOf : q.asof;
  if ((asOf != null && !iso(asOf)) || (!revised && asOf && asOf < q.availableFrom) ||
      (knownBy != null && (!iso(knownBy) || knownBy < q.availableFrom)) ||
      q.matrix.some(r=>!r || [r.period,r.through].some(d=>d!=null&&(!iso(d)||d>q.asof)))) return unavailable();
  for (const list of [q.cohorts,q.series,q.pairs,q.reports||[],q.rows||[],q.matches||[]]) {
    if (!Array.isArray(list) || list.some(r=>!iso(r?.period) || r.period > q.asof ||
      !iso(r.available) || r.available > q.availableFrom ||
      (r.checkedAt && r.checkedAt > r.available) || (r.tradeDay && (!iso(r.tradeDay) || r.tradeDay > r.period)) ||
      (r.publishedFrom && (!iso(r.publishedFrom) || r.publishedFrom > q.asof || r.publishedFrom > r.available)))) return unavailable();
  }
  if (q.cohorts.some(r=>!iso(r.publishedFrom) || r.publishedFrom < r.period)) return unavailable();
  const cohorts = q.cohorts.filter(r=>r.publishedFrom<=end);
  if (!cohorts.length) return unavailable();
  const includes = (strategy,d)=>cohorts.some(r=>r.strategy===strategy && r.period===d);
  const visible = r=>includes(r.strategy,r.period) && (!r.prior || includes(r.strategy,r.prior));
  // A matrix cell is a whole-strategy conclusion. Do not backfill it from a later report.
  const partial = new Set(q.cohorts.filter(r=>r.publishedFrom>end).map(r=>r.strategy));
  q = {...q,cohorts,series:q.series.filter(visible),pairs:q.pairs.filter(visible),
    reports:q.reports?.filter(visible),rows:q.rows?.filter(visible),matches:q.matches?.filter(visible)};
  if ([...q.series,...(q.reports||[])].some(r=>r.publishedFrom>end) ||
      q.reports?.some(r=>!iso(r.announced)||r.announced>end||r.announced<r.period)) return unavailable();
  const active = '主动ETF', passive = '被动ETF', fof = '独立FOF';
  const ok = Number.isFinite;
  const money = v => ok(v) ? format(v)+' 亿元' : '未披露';
  const section = sectionHeading((revised?'事后复算 · 披露至 '+end+' · ':'')+'本机核验 '+q.availableFrom+' · 披露样本');
  const root = el('section', null, body, 'fnh');
  const note = text => el('p',text,root,'fnh-note');
  const titled = (tag,text,parent,cls,role) => {
    const node = el(tag,text,parent,cls);
    node.setAttribute('role',role);
    return node;
  };
  if (!section) el('h4','具名机构持有基金 · 本机核验 '+q.availableFrom,root);
  const a = q.cohorts.find(r => r.strategy === active);
  const wide = q.cohorts.filter(r => r.strategy === passive);
  const brief = el('div',null,root,'fnh-brief');
  if (a) el('span','主动 ETF · '+a.period+' 上市前持仓，'+a.publishedFrom+' 公告，'+
    a.products+' 份公告共 '+a.entries+' 行（含并列）。',brief);
  if (wide.length) el('span','宽基 ETF · '+wide.length+' 期中 '+wide.filter(r=>r.reported).length+
    ' 期列出前十。各格使用最近可核期，不跨格相加。',brief);
  const grid = titled('div',null,root,'fnh-matrix','table');
  grid.setAttribute('aria-label','机构类别与基金策略的具名披露');
  const header = titled('div',null,grid,'fnh-line fnh-header','row');
  for (const label of ['持有人','主动 ETF','被动 ETF · 宽基','二级债基']) {
    titled('b',label,header,'','columnheader');
  }
  for (const group of ['保险','理财子','公募']) {
    const row = titled('div',null,grid,'fnh-line','row');
    titled('strong',group,row,'fnh-owner','rowheader');
    for (const strategy of [active,passive,'二级债基']) {
      const v = q.matrix.find(x=>x.group===group && x.strategy===strategy);
      const pending = partial.has(strategy) || v?.period>end || v?.through>end;
      const found = !pending && v?.periods > 0;
      const cell = titled('div',null,row,found?'fnh-hit':'fnh-gap','cell');
      el('span',strategy,cell,'fnh-mobile');
      if (pending) {
        el('span','截至回看日无完整同版结论',cell);
      } else if (found) {
        if (v.kind === fof) el('small','独立 FOF',cell);
        el('b',v.status==='小样本'?'小样本 · 金额不公开':money(v.valueYi),cell);
        el('span',v.period+' · '+v.funds+' 只 / '+v.entries+' 条',cell);
      } else {
        el('span',v?.status || '缺具名底稿',cell);
        if (group==='理财子' && v?.status==='前十未见确证') {
          const samples=cohorts.filter(r=>r.strategy===strategy && r.reported>0).sort((a,b)=>a.period.localeCompare(b.period));
          const n=samples.reduce((s,r)=>s+r.reported,0);
          if (n>0 && n===v.inspected && samples.at(-1).period===v.through) {
            const filings=local && q.reports?.filter(r=>r.strategy===strategy && r.entries>0);
            const unique=filings?.length===n && filings.every(r=>r.code) ? new Set(filings.map(r=>r.code)).size : null;
            el('small',v.through+' 止 · '+(strategy===active?'上市前 '+n+' 只':
              samples.length+' 期 '+n+' 只次'+(unique?'，去重 '+unique+' 只':'')),cell);
          }
        }
      }
    }
  }
  const missing=wide.filter(r=>r.reported===0 && r.products>0).sort((a,b)=>a.period.localeCompare(b.period)).at(-1);
  if (missing) note('理财子 · '+missing.period+' 宽基 '+missing.products+' 只均未列前十，无法判断持有或退出。'+
    '只次按产品跨期累计；银行理财直接持股不计入 ETF 持有。');
  const series = q.series.filter(r=>r.strategy===passive);
  if (wide.length) {
    el('b','宽基 ETF · 同期净值折算的可见市值',root,'fnh-caption');
    const trend = titled('div',null,root,'fnh-trend','table');
    trend.setAttribute('aria-label','分期宽基登记持有对照');
    const head = titled('div',null,trend,'fnh-bar','row');
    for (const name of ['报告期 · 样本','保险','独立 FOF','联接另列']) {
      titled('b',name,head,'','columnheader');
    }
    const scale = Math.max(...series.filter(r=>r.kind==='保险' && ok(r.valueYi)).map(r=>r.valueYi),.01);
    for (const c of wide) {
      const row = titled('div',null,trend,'fnh-bar','row');
      const date = titled('div',c.period,row,'','rowheader');
      el('small',c.products+' 只',date);
      if (!c.reported) titled('span',c.reported===0?'本期未列前十':'披露情况待核',row,'fnh-missing','cell');
      for (const key of (c.reported?['保险',fof,'联接']:['联接'])) {
        const v = series.find(r=>r.period===c.period && r.kind===key);
        const cell = titled('div',null,row,'','cell');
        cell.setAttribute('data-label',key==='联接'?'联接另列':key);
        if (!v) {
          el('span','未见确证',cell);
          continue;
        }
        if (key==='保险' && !v.protected && ok(v.valueYi)) {
          const bar = el('i',null,cell);
          bar.setAttribute('aria-hidden','true');
          bar.style.width = 100*v.valueYi/scale+'%';
        }
        el('b',v.protected?'小样本':money(v.valueYi),cell);
        el('small',v.entries+' 条',cell);
      }
    }
  }
  const independent = series.filter(r=>r.kind===fof);
  const pending = wide.reduce((s,r)=>s+(r.pending||0),0);
  if (independent.length || pending) {
    const split = el('div',null,root,'fnh-split');
    const part = el('div',null,split);
    if (independent.length) {
      el('b','独立 FOF · '+independent.length+' 期 '+independent.reduce((s,r)=>s+r.entries,0)+' 条',part);
      const comparable = q.pairs.filter(r=>r.kind===fof);
      el('span',comparable.length+' 组相邻期同名对照。',part);
      if (local && comparable.length) {
        const diff = el('div',null,split);
        el('b','独立 FOF · 同名份额变化折算',diff);
        for (const p of comparable) {
          el('span',p.prior+' 至 '+p.period+' · '+p.matches+' 条，'+
            (p.changeYi>=.005?'+':'')+money(p.changeYi),diff);
        }
      }
    }
    if (pending) el('span',pending+' 条全称待核，未计入。',part);
  }
  if (wide.length) note('宽基以当期披露为准。联接单列，不并入独立 FOF，不穿透最终持有人。样本和上榜名单有变化，跨期市值不可直接作增减持。');
  note('仅按登记名称认定。企业与职业年金不归保险，基金管理公司、私募和券商资管计划不归公募。未见确证不代表零持有。');
  note('按各期份额与同期单位净值折算；同名变化只比较同一 ETF 两期唯一同名记录，统一按后一期净值计价。不是交易、申赎或盈亏。主动非上市基金与二级债基只有机构合计，不能拆给三类持有人。');
  if (!local || !table || !Array.isArray(q.rows) || !Array.isArray(q.reports)) return true;
  const details = el('details',null,root,'fnh-details');
  el('summary','本机原表核验 · '+q.reports.length+' 份报告',details);
  const controls = el('div',null,details,'etfb-controls');
  const choice = el('select',null,el('label','披露样本',controls));
  const labels = q.cohorts.map(r=>r.strategy+' '+r.period);
  labels.forEach((name,i)=>{el('option',name,choice).value=String(i)});
  const search = el('input',null,controls);
  search.type = 'search';
  search.placeholder = 'ETF 代码、名称、机构或类别';
  search.setAttribute('aria-label',search.placeholder);
  const result = el('div',null,details);
  function draw() {
    const focus = q.cohorts[Number(choice.value) || 0];
    const key = (search.value||'').trim().toLowerCase();
    const included = r => r.strategy===focus.strategy && r.period===focus.period;
    const filings = new Map(q.reports.filter(included).map(r=>[r.code,r]));
    const rows = q.rows.filter(r=>included(r) && filings.has(r.code) &&
      [r.code,filings.get(r.code).title,r.holder,r.kind].join(' ').toLowerCase().includes(key))
      .sort((a,b)=>b.valueYi-a.valueYi);
    result.replaceChildren();
    if (!rows.length) {
      el('p','没有符合条件的机构记录。',result,'fnh-note');
      return;
    }
    table('登记行 · '+rows.length+' 条，份额为万份，市值为亿元'+
      (focus.strategy===active?'。本批场内与基金总份额相等。':'。附列联接按上市份额，关联方表按总份额。'),
      ['代码','类别','登记名称','原序号','并列位次','持有份额','市值','原表 %','复算 %','分母','分母万份','原表页'],
      rows.map(r=>[r.code,r.kind,r.holder,r.sequence??'另列',r.tied?String(r.rank):'不并列',
        r.shares/1e4,r.valueYi,r.pctText.replace(/%$/,''),r.pct,r.basis,r.baseShares/1e4,r.pages]),result);
    const picked = new Set(rows.map(r=>r.code));
    table('原件与计价依据 · PDF 页码，净值为元',
      ['代码','公告日','净值日','净值','净值页','日期佐证页','净值回执','基金或公告名称','原件 SHA-256'],
      [...filings.values()].filter(r=>picked.has(r.code)).map(r=>[r.code,r.announced,r.tradeDay,
        r.nav.toFixed(4),r.navPage?String(r.navPage):'持有人底表',r.navProofPage?String(r.navProofPage):'底表',
        r.navReceipt || '同一公告',r.title,r.sha256]),result);
    const same = (q.matches||[]).filter(m=>included(m) && m.kind===fof &&
      rows.some(r=>r.code===m.code && r.holder===m.holder));
    if (same.length) table('独立 FOF 同名核验 · 万份，亿元',
      ['代码','登记名称','前期','前期份额','本期份额','份额变化','变化折算','前期页','本期页'],
      same.map(m=>[m.code,m.holder,m.prior,m.priorShares/1e4,m.shares/1e4,m.changeShares/1e4,
        m.changeYi,m.priorPages,m.pages]),result);
  }
  choice.onchange = () => {search.value='';draw()};
  search.oninput = draw;
  details.ontoggle = () => {if (details.open) draw()};
  return true;
};

;
(() => {
'use strict';
const short=d=>d.slice(0,4)+'Q'+(+d.slice(5,7)/3);
// Keep the source key for old archives, move lookups and code filters.
const bucketLabel=key=>key==='主动权益'?'主动权益（扩展）':key;
const finite=Number.isFinite;
const iso=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&
  finite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
function comparison(current,prior,choice,cut,local){
  if(!prior||!choice||choice.books!==current.books||choice.priorBooks!==prior.books||
     !['quarter','half','year'].includes(choice.horizon))return;
  const pair=current[choice.horizon],b=pair?.bridge;
  if(!b||pair.period!==prior.period||b.common!==choice.common||
    b.common<(local?1:3)||
    ![b.common,b.joined,b.left].every(v=>Number.isInteger(v)&&v>=0)||
    b.common+b.left!==prior.books||b.common+b.joined!==current.books||
    ![current.value,prior.value,b.carry,b.newTop,b.lostTop,b.comparable,b.sample,b.total].every(finite))return;
  // A legacy year has an aggregate bridge only. New windows require their own clock.
  if(choice.horizon==='half'||pair.codeChanges!==undefined||pair.available!==undefined){
    if(!iso(pair.available)||!iso(choice.available)||pair.available>cut||
      [prior.available,current.available,choice.available].some(d=>d>pair.available))return;
  }
  // Amounts in the two summaries are rounded separately to 7 decimals (yi).
  if(Math.abs(b.carry+b.newTop+b.lostTop-b.comparable)>3e-7||
    Math.abs(b.sample+b.comparable-b.total)>3e-7||
    Math.abs(current.value-prior.value-b.total)>3e-7)return;
  return pair;
}

// Registries contain contract name, manager and integer cents. Match the ledger's
// contract key exactly. Never match on display ticker, share class or row order.
function registry(period){
  if(!Array.isArray(period.registry)||period.registry.length!==period.books)return;
  const books=new Map(),codes=new Map();
  let total=0,count=0;
  for(const row of period.registry){
    if(!Array.isArray(row)||!row[0]||!row[1]||!Array.isArray(row[6])||!row[6].length)return;
    const id=JSON.stringify([row[1],row[0]]),items=new Map();
    if(books.has(id))return;
    for(const leg of row[6]){
      if(!Array.isArray(leg))return;
      const [code,v]=leg;
      if(!code||items.has(code)||!Number.isSafeInteger(v)||v<=0)return;
      items.set(code,v);
      total+=v;count++;
      codes.set(code,1+(codes.get(code)||0));
    }
    books.set(id,items);
  }
  if(!Number.isSafeInteger(total)||Math.abs(total/1e10-period.value)>1e-7||
     count!==period.positions||codes.size!==period.ranking.length||
     !period.ranking.every(r=>codes.get(r[0])===r[3]))return;
  return books;
}
function localChanges(prior,current,bridge){
  const a=registry(prior),b=registry(current);
  if(!a||!b)return;
  const changes=new Map();
  let n=0,carry=0,added=0,lost=0;
  for(const [id,end] of b){
    const start=a.get(id);
    if(!start)continue;
    n++;
    for(const code of new Set([...start.keys(),...end.keys()])){
      const entered=!start.has(code),left=!end.has(code);
      const value=(end.get(code)??0)-(start.get(code)??0);
      if(entered)added+=value;else if(left)lost+=value;else carry+=value;
      const row=changes.get(code)||[0,0,0,0];
      row[0]+=Number(entered)-Number(left);
      row[1]+=value;
      if(entered)row[2]++;
      if(left)row[3]++;
      changes.set(code,row);
    }
  }
  if(n!==bridge.common||Math.abs(carry/1e10-bridge.carry)>1e-7||
     Math.abs(added/1e10-bridge.newTop)>1e-7||Math.abs(lost/1e10-bridge.lostTop)>1e-7)return;
  for(const row of changes.values())row[1]/=1e10;
  return changes;
}
function publicChanges(prior,current,pair){
  if(!Array.isArray(pair.codeChanges))return;
  const bookCounts=p=>new Map(p.ranking.map(r=>[r[0],r[3]]));
  const before=bookCounts(prior),after=bookCounts(current),changes=new Map();
  for(const item of pair.codeChanges){
    if(!Array.isArray(item)||item.length!==5)return;
    const [code,start,end,both,amount]=item;
    if(changes.has(code)||!finite(amount)||![start,end].every(Number.isSafeInteger)||
       Math.min(start,end)<3||Math.max(start,end)>pair.bridge.common||
       (both!==null&&(!Number.isSafeInteger(both)||both<3||both>Math.min(start,end)||
         start+end-both>pair.bridge.common))||
       !(before.get(code)>=start&&after.get(code)>=end))return;
    changes.set(code,both===null?[end-start,amount]:[end-start,amount,end-both,start-both]);
  }
  return changes;
}
window.flowFof=(ctx,ui)=>{
  const {data,body,el,table,chart,select,note,privateView,asOf,knownBy}=ctx;
  const {heading,bookmark,f,signed,cls,metrics}=ui;
  const source=data.flowFof;
  if(source?.schema!=='fof/2'||source.asof!==data.asof)return;
  const end=asOf??data.asof,cut=knownBy??asOf??source.observedOn;
  if(![end,cut,source.asof,source.observedOn].every(iso))return;
  const periods=source.periods.filter(p=>iso(p.period)&&iso(p.available)&&p.period<=end&&
    p.period<=source.asof&&p.period<p.available&&p.available<=cut&&p.available<=source.observedOn);
  const head=heading('06','公募 FOF · 持有哪些基金',periods.length?periods.length+' 期 · 前十含并列':'持仓披露');
  head.id='fof-investments';
  bookmark(head,'公募投基金');
  if(!periods.length){note('截至 '+cut+' 尚未核验相应报告。回看不倒填后来取得的持仓。');return}
  const tools=el('div',null,body,'etfb-controls fi-mix-controls');
  const d=select('fofPeriod','FOF 报告期',periods.map(p=>p.period),periods.at(-1).period,tools);
  const hist=periods.filter(p=>p.period<=d), p=hist.at(-1);
  const n=x=>finite(x)?x.toLocaleString('zh-CN'):'—';
  const pct=x=>finite(x)?f(x)+'%':'—';
  const signedCount=x=>finite(x)?(x>0?'+':'')+n(x):'—';
  const summary=el('div',null,body,'fof-summary');
  el('strong',short(d)+' · '+n(p.books)+' 只公募 FOF',summary);
  el('span','名录内 '+n(p.poolN)+' 只组合中，'+pct(p.books/p.poolN*100)+' 有可核对的前十持仓。底层为基金，不是股票。',summary);
  metrics(body,[
    ['合并净资产',f(p.nav)+' 亿',n(p.returned)+' 个份额，按合同去重'],
    ['基金投资市值',f(p.funds)+' 亿','其余资产未纳入重仓比较'],
    ['可见前十市值',f(p.value)+' 亿','占基金投资市值 '+pct(p.coverage)],
    ['同管理人占比',pct(p.same),'按已识别管理人的市值 · 覆盖 '+pct(p.managers)]
  ]);
  let selected;
  window.flowFofAttribution?.(ctx,{period:d,onWindow:w=>{selected=w}});
  const prior=hist.find(x=>x.period===selected?.start);
  const local=privateView&&data.audience==='local'&&Array.isArray(p.registry);
  const pair=comparison(p,prior,selected,cut<source.observedOn?cut:source.observedOn,local);
  const horizon=selected?.horizon;
  const label={quarter:'环比',year:'同比',half:'较半年前'}[horizon];
  // Only the original quarter payload certifies share comparisons and class switches.
  const q=horizon==='quarter'?pair:null;
  let changes;
  if(pair&&!q){
    if(!local)changes=publicChanges(prior,p,pair);
    else if(pair.codeChanges==='registry')changes=localChanges(prior,p,pair.bridge);
  }
  const compare=!!q||!!changes?.size;
  const change=r=>q?r[5]:changes?.get(r[0]);
  const shares=q&&selected.action&&iso(p.actionAsOf)&&p.actionAsOf<=cut&&p.actionAsOf<=source.observedOn;
  if(pair){
    const b=pair.bridge;
    const names=[...new Set([...p.buckets,...prior.buckets].map(r=>r.label))]
      .filter(s=>!['待识别','其他','其他及REITs'].includes(s));
    const moves=names.every(s=>finite(pair.moves?.[s]?.diff))?
      names.map(s=>[s,pair.moves[s]]).sort((a,b)=>b[1].diff-a[1].diff):[];
    const up=moves.at(0),down=moves.at(-1);
    const box=el('div',null,body,'fof-signal');
    const title=el('b','前十市值'+label+'（亿元） · '+short(pair.period)+' 至 '+short(d)+'　',box);
    el('span',n(b.common)+(q?' 只连续披露组合':' 只两端均披露组合'),title).style.display='inline-block';
    const strip=el('div',null,box,'fof-bridge');
    strip.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,12em));gap:6px;margin:4px 0';
    const amounts=[['同批变化',b.comparable],['样本进出',b.sample],['合计',b.total]];
    const peak=Math.max(...amounts.map(([,v])=>Math.abs(v)));
    for(const [name,v] of amounts){
      const item=el('span',name,strip,
        'ffa-effect'+(v>=.005?' ffa-up':v<=-.005?' ffa-down':''));
      item.style.cssText='position:relative;padding-bottom:9px;text-align:center';
      el('b',signed(v),item).style.display='block';
      item.style.setProperty('--ffa-width',(peak?Math.abs(v)/peak*50:0)+'%');
    }
    if(b.comparable*b.total<0&&Math.min(Math.abs(b.comparable),Math.abs(b.total))>=.005){
      el('p','样本进出使合计与同批组合方向相反，不能据此判断同批加减仓。',box);
    }
    if(up?.[1].diff>=.005&&down?.[1].diff<=-.005&&
       f(up[1].diff)!==f(moves[1][1].diff)&&f(down[1].diff)!==f(moves.at(-2)[1].diff)){
      el('p','同批已分类投向中，'+bucketLabel(up[0])+'在前十市值中的占比升幅最大（'+signed(up[1].diff,' 个百分点')+
          '），'+bucketLabel(down[0])+'降幅最大（'+signed(down[1].diff,' 个百分点')+'）。',box);
    }
    const details=el('details',null,box,'ffa-check');
    el('summary','同批变化与样本进出 · 亿元',details);
    el('p','两端在榜 '+signed(b.carry)+'，新进前十 '+signed(b.newTop)+'，退出前十 '+signed(b.lostTop)+
      '。样本新增 '+n(b.joined)+' 只、退出 '+n(b.left)+' 只。市值变化还包含价格影响，不等于买卖。',details);
  }else if(selected){
    note(short(selected.start)+' 至 '+short(d)+' 缺少可核对的全部前十拆分，仅列上方分类归因。');
  }
  if(hist.length>=2){
    const labels=hist.map(x=>short(x.period));
    const historyPlot=chart('基金投资与重仓覆盖',labels,[
      ['可见重仓',hist.map(x=>x.value),'bar',0,{stack:'fund',itemStyle:{color:'#2454ae'}}],
      ['未在前十列示',hist.map(x=>x.funds-x.value),'bar',0,{stack:'fund',itemStyle:{color:'#c7d8ef'}}],
      ['前十覆盖率',hist.map(x=>x.coverage),'line',1,{color:'#be5d29',lineStyle:{width:2.5}}]
    ],['亿元','%']);
    historyPlot?.setOption({xAxis:{axisLabel:{showMinLabel:true,showMaxLabel:true}}});
    const labelsBySize=[...new Set(hist.slice().reverse().flatMap(k=>k.buckets.map(v=>v.label)))];
    const matrix=labelsBySize.map(key=>hist.map(x=>x.buckets.find(r=>r.label===key)?.weight));
    const cap=Math.max(1,...matrix.flat().filter(finite));
    const grid=table('重仓配置轨迹 · 占当季可见前十（%）',['方向',...labels],
      matrix.map((line,i)=>[bucketLabel(labelsBySize[i]),...line.map(v=>finite(v)?f(v):'—')]));
    grid.classList.add('fof-heat');
    const viewport=grid.parentElement;
    viewport.scrollLeft=viewport.scrollWidth;
    [...grid.tBodies[0].rows].forEach((tr,i)=>matrix[i].forEach((v,j)=>{
      if(!finite(v))return;
      const scale=Math.sqrt(v/cap),td=tr.cells[j+1];
      td.style.backgroundColor='rgba(26,72,154,'+(.04+.93*scale)+')';
      td.style.color=scale>.65?'white':'#0d254b';
      td.title=labels[j]+' · '+bucketLabel(labelsBySize[i])+' '+pct(v);
    }));
    note('全表共用色阶，越深表示权重越高。各季均为当季全部可见样本。');
  }
  const movement=x=>pair?.moves?.[x.label]?.diff;
  const mix=p.buckets;
  const t=table('FOF 重仓方向 · '+short(d),
    ['投向','前十市值（亿）','占重仓','持有组合','覆盖组合',...(pair?[label+'（百分点）']:[]),'代码数'],
    mix.map(r=>[bucketLabel(r.label),r.amount,pct(r.weight),n(r.n),pct(r.used),...(pair?[signed(movement(r))]:[]),n(r.codes)]));
  t.classList.add('fof-rot');
  [...t.tBodies[0].rows].forEach((tr,i)=>{
    tr.cells[1].style.setProperty('--amt',mix[i].amount*100/mix[0].amount+'%');
    const c=cls(movement(mix[i]));if(c)tr.cells[5].classList.add(c);
  });
  note((pair?label+'为同批组合的配置权重变化。':'')+'覆盖组合＝该方向持有组合数 ÷ 当季样本数，同只组合可投多个方向。');
  table('哪类 FOF 在配置权益基金',['FOF 类别','组合','净资产（亿）','前十（亿）','覆盖投资','主动权益（扩展）占前十','股票指数占前十'],
    p.kinds.map(r=>[r[0],n(r[1]),r[2],r[3],pct(r[4]),pct(r[5]),pct(r[6])]));
  note('配置表用主动权益（扩展）：普通股票、偏股混合，再加灵活配置和股债平衡。股票指数合并被动及增强股指。二级债基与偏债混合分列。');

  const group=el('section',null,body,'fof-detail');
  el('h3',local?'底层基金 · 全部可见持仓':'底层基金 · 重仓前列',group);
  el('p',n(p.products)+' 个底层代码中，'+n(p.mappedCodes)+' 个已归入 '+n(p.mappedContracts)+
    ' 份基金合同。下表按代码分列，不同份额可能属于同一基金。'+
    (selected&&!compare?'本窗口无逐代码变动对照，仅列当期。':''),group,'etfb-note');
  // Keep the original single-period universe. Only the local decline filter may
  // bring back a prior-only code, with no invented current-period holding.
  const exits=[];
  if(changes?.size){
    const current=new Set(p.ranking.map(r=>r[0]));
    if(local)for(const [code,name,bucket] of prior.ranking){
      if(!current.has(code)&&changes.get(code)?.[0]<0)exits.push([code,name,bucket,null,null]);
    }
    el('p',label+' · 本期名单中 '+n(changes.size-exits.length)+' / '+n(p.ranking.length)+
      ' 个代码可比。'+(local?'减少组合含仅期初在榜的 '+n(exits.length)+' 个代码，沿用期初名称及分类。':
      '仅比较两期名单交集，同批持有两端各至少 3 只；两端均持有不足 3 只时不拆进出。'),group,'etfb-note');
  }
  if(q&&p.switched){
    const s=p.switched;
    el('p','按组合与底层基金合同配对，'+n(s.paired)+' 组连续在榜，'+n(s.entered)+' 组新进、'+
      n(s.left)+' 组退出。连续在榜中有 '+n(s.switched)+' 组的份额代码全部更换，但仍持有同一只基金。',group,'etfb-note');
  }
  const controls=el('div',null,group,'etfb-controls fof-tools');
  const control=(desc,choices)=>{
    const label=el('label',desc,controls),s=el('select',null,label);
    for(const v of choices)el('option',bucketLabel(v),s).value=v;
    return s;
  };
  const sort=control('排序',['市值','持有组合',...(compare?['增加组合','减少组合']:[])]);
  const bucket=control('投向',['全部',...new Set([...mix.map(x=>x.label).filter(k=>p.ranking.some(r=>r[2]===k)),
    ...exits.map(r=>r[2])])]);
  const addSearch=(parent,placeholder)=>{
    const s=el('input',null,parent);s.type='search';s.placeholder=placeholder;s.setAttribute('aria-label',placeholder);return s;
  };
  const search=addSearch(controls,'底层基金代码或简称');
  const prev=el('button','上一页',controls),next=el('button','下一页',controls),pageLabel=el('small',null,controls);
  for(const button of [prev,next])button.type='button';
  const holder=el('div',null,group);
  let page=0;
  const redraw=()=>{
    const s=search.value.trim().toLowerCase(), i=sort.selectedIndex, b=bucket.value;
    const pool=i===3&&exits.length?p.ranking.concat(exits):p.ranking;
    const shown=pool.filter(r=>(b==='全部'||b===r[2])&&(!s||(r[0]+' '+r[1]).toLowerCase().includes(s))&&
      (i<2||change(r)?.[0]*(i===2?1:-1)>0));
    const key=r=>i===0?r[4]:i===1?r[3]:change(r)[0]*(i===2?1:-1);
    shown.sort((a,b)=>key(b)-key(a)||(b[4]??-1)-(a[4]??-1));
    const nPages=Math.max(1,Math.ceil(shown.length/12));
    page=Math.max(0,Math.min(page,nPages-1));
    prev.disabled=!page;next.disabled=page+1===nPages;
    pageLabel.textContent=(page+1)+' / '+nPages+' 页 · '+n(shown.length)+' 个代码';
    holder.replaceChildren();
    if(!shown.length){el('p','所选范围没有匹配记录。',holder,'etfb-note');return}
    const headings=['底层基金','投向','市值（亿）','持有组合'];
    if(compare)headings.push('同批组合数 Δ','同批市值 Δ（亿）','新进 / 退出');
    if(shares)headings.push('份额增 / 减','可比 / 连续');
    const list=shown.slice(page*12,page*12+12);
    const grid=table('本期 '+short(d)+(compare?'　对比 '+short(pair.period):''),headings,
      list.map(r=>{
        const [,name,style,count,amount]=r,m=change(r);
        const row=[name,bucketLabel(style),amount??'未列',n(count)];
        if(compare)row.push(...(m?[signedCount(m[0]),signed(m[1]),
          finite(m[2])&&finite(m[3])?n(m[2])+' / '+n(m[3]):'—']:Array(3).fill('—')));
        if(shares)row.push(...(m?[finite(m[4])?n(m[4])+' / '+n(m[5]):'—',n(m[6])+' / '+n(m[7])]:['—','—']));
        return row;
      }),holder);
    [...grid.tBodies[0].rows].forEach((row,j)=>el('small',list[j][0],row.cells[0]));
    grid.classList.add('fof-board');
  };
  for(const input of [sort,bucket,search])input.oninput=()=>{page=0;redraw()};
  prev.onclick=()=>{page--;redraw()};next.onclick=()=>{page++;redraw()};
  redraw();
  if(!local||compare)note((local?'':'公开范围为市值、持有组合数各前 20、各类市值前 4、环比组合数增减各前 12 的去重并集，至少 3 只 FOF 才列示；变动须两期均达门槛。')+
    (compare?'新进、退出仅指进出前十，不等同建仓或清仓。'+(!q?
    '只比较两端，不推定中间持续持有；未核齐全窗口折算，不列份额增减。':shares?
    '份额增减按已收录的折算比例调整上季份额。可比数只计同代码连续在榜、能核对折算且不受舍入歧义的组合，含份额不变。':
    '本期缺少折算对照，暂不比较持有份额。'):'') );
  if(local){
    const index=new Map(p.ranking.map(r=>[r[0],r]));
    el('h3','逐只 FOF 核对 · '+short(d),body);
    const tools=el('div',null,body,'etfb-controls fof-tools');
    const find=addSearch(tools,'FOF 名称、管理人或份额代码');
    const s=el('select',null,tools);s.setAttribute('aria-label','选择公募 FOF');
    const view=el('div',null,body,'fof-lookup');
    function details(){
      view.replaceChildren();
      if(!s.value){el('p','没有匹配的 FOF。',view,'etfb-note');return}
      const [name,manager,style,codes,nav,funds,items]=p.registry[Number(s.value)];
      el('b',manager+' · '+style+' · '+name,view);
      el('p',codes.join(' / ')+'　净资产 '+f(nav/1e10)+' 亿元　基金投资 '+f(funds/1e10)+' 亿元',view,'etfb-note');
      table('重仓明细 · '+items.length+' 行',['代码','基金','方向','市值（万元）','份额（万份）','占净资产','接口原值'],
        items.map(([k,v,qty,bp,a])=>[k,index.get(k)[1],bucketLabel(index.get(k)[2]),v/1e6,qty/1e6,pct(v/nav*100),pct(bp/100)+(a?' · 已核原表':'')]),view);
    }
    find.oninput=()=>{
      const q=find.value.trim().toLowerCase();
      s.replaceChildren();
      p.registry.forEach(([name,manager,,codes],i)=>{
        if(!q||[name,manager,...codes].join(' ').toLowerCase().includes(q))
          el('option',codes[0].slice(0,6)+' · '+name,s).value=String(i);
      });
      s.disabled=!s.options.length;details();
    };
    s.onchange=details;find.oninput();
  }
  note('同花顺 iFinD · '+p.available+' 完成核验。名录中本期末已成立的 '+n(p.listed)+' 个份额中，'+
    n(p.returned)+' 个能核对前十；按管理人与合同名合并，每个组合仅计一次。按本版名录回溯，不代表当时全部存续产品。'+
    '底层按代码分列，分类覆盖 '+pct(p.mapped)+'，未对应的 '+n(p.unknown)+' 个代码保留金额。'+
    (p.corrected?'本期 '+p.corrected+' 处比例差异已核原表，金额、份额不变，权重重算。':'')+
    (local?'':'横线表示缺少可比样本或未达到展示门槛。'));
};
})();

;
(() => {
  'use strict';
  const finite = Number.isFinite;
  const date = x => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) &&
    finite(Date.parse(x)) && new Date(x).toISOString().slice(0,10) === x;
  const bands = ['预警线上方','预警区间','平仓线及以下'];
  const flags = ['是','否','未披露'];

  window.flowThresholds = function({data,privateView,body,select,el,format,table,securities,asOf,knownBy}) {
    const book = data?.flowThresholds;
    if (book?.schema !== 'pledge-thresholds/1' || book.asof !== data.asof ||
        !date(book.asof) || !date(book.observedOn) || !Array.isArray(book.panels)) return;
    const end = asOf ?? book.asof;
    // A dated visit is conservative even when the outer page also supports hindsight.
    const cut = knownBy ?? asOf ?? book.observedOn;
    if (!date(end) || !date(cut)) return;
    const visible = p => p && date(p.day) && date(p.available) && p.day <= end &&
      p.day <= book.asof && p.day <= p.available && p.available <= cut && p.available <= book.observedOn &&
      (p.superseded == null || (date(p.superseded) && p.superseded > cut));
    const shown = book.panels.filter(visible);
    const root = el('section',null,body,'ptx');
    const title = t => el('h3',t,root);
    const note = t => el('p',t,root,'etfb-note');
    title('质押参考线与交易双方 · 全部质权方');
    if (!shown.length) { note('截至 '+cut+' 尚无可核验的同日质押样本。'); return; }
    const tools = el('div',null,root,'etfb-controls ptx-tools');
    const choose = (k,t,values,def=values[0]) => select('ptx'+k,t,values,def,tools);
    const days = [...new Set(shown.map(p=>p.day))].sort().reverse();
    const day = choose('Day','观察日',days);
    const p = shown.findLast(v=>v.day===day);
    if (!p?.total) { note('本日没有可展示的同日估值样本，未使用前一期替代。'); return; }
    const local = privateView && data.audience === 'local' && Array.isArray(book.catalog);
    const tabs = ['参考线与行业','质权方与用途','股东身份'];
    if (local) tabs.push('逐笔核对');
    const tab = choose('Tab','专题',['全部观察',...tabs]);
    const cash = tab!==tabs[3] && choose('Unit','口径',['市值','记录'])==='市值';
    const j = cash ? 1 : 0, unit = cash ? '亿元' : '条';
    const fmt = x=>finite(x)?format(x):'未披露';
    const value = (x,u=unit)=>finite(x)?(u.trim()==='条'&&Number.isInteger(x)?x.toLocaleString('zh-CN'):format(x))+u:'未披露';
    const pct = (v,n)=>finite(v)&&n>0?value(100*v/n,'%'):'未披露';
    const delta = (a,b)=>finite(a)&&finite(b)?b-a:null;
    const signed = v=>finite(v)?(v>=0.005?'+':'')+fmt(Math.abs(v)<0.005?0:v):'未披露';
    const pair = (book.matches||[]).findLast(m=>visible(m) && m.day===day &&
      m.contractAvailable===p.available && date(m.boardAvailable) && m.boardAvailable>=day &&
      m.available===[m.contractAvailable,m.boardAvailable].sort()[1]);
    const stats = (...cells)=>{
      const box=el('div',null,root,'ptx-stats');
      for (const [label,text,caption] of cells) {
        const cell=el('div',null,box);
        el('span',label,cell);
        el('strong',text,cell);
        el('span',caption,cell);
      }
    };
    const fold = label=>{
      const node=el('details',null,root,'ptx-fold');
      el('summary',label,node);
      return node;
    };
    function bar(parent,n,base,cls) {
      const box=el('div',null,parent,'ptx-b '+cls);
      if (finite(n) && base>0) box.style.setProperty('--pc',Math.min(100,100*n/base)+'%');
      el('span',fmt(n),box);
    }
    function compare(rows,labels) {
      const box=el('div',null,root,'ptx-grid');
      const header=el('div',null,box,'ptx-row ptx-head');
      labels.forEach(t=>el('span',t,header));
      const base=Math.max(0,...rows.flatMap(r=>r.slice(1,3).filter(finite)));
      for (const [label,a,b] of rows) {
        const row=el('div',null,box,'ptx-row');
        el('span',label,row);
        bar(row,a,base,'ptx-fixed');
        bar(row,b,base,'ptx-ref');
        const gap=delta(a,b);
        el('strong',signed(gap),row,gap>0?'ptx-plus':gap<0?'ptx-minus':'');
      }
    }
    note(day+' · 估值可知日 '+p.available+' · 起始日自 '+p.lower+'，同日可估 '+value(p.total[1],' 条')+
      '，市值 '+value(p.total[2],' 亿元')+'。'+(p.incomplete?
      (finite(p.missing)?'另有 '+value(p.missing,' 条'):'另有记录')+'缺同日有效估值或股数，未计入。':''));

    function levels() {
      if (!p.common || !p.bands?.length) { note('缺少可核验或可披露的双线共同样本。'); return; }
      const common=p.common[1+j], changed=p.changed[1+j];
      const last=p.bands[2], shift=delta(last[1+j],last[3+j]);
      stats(['双线共同样本',value(common),'占可估样本 '+pct(common,p.total[1+j])],
            ['同一记录分档不同',value(changed),'占共同样本 '+pct(changed,common)],
            ['平仓线及以下差额',signed(shift)+unit,'来源参考线减统一情景']);
      compare(p.bands.map(r=>[r[0],r[1+j],r[3+j]]),['互斥档（'+unit+'）','统一情景','来源参考线','差额']);
      note('统一情景采用起始复权价的 64.00%／56.00%；来源采用逐笔参考线，须与来源状态复算一致。'+
        '分档差异不是跨日变动，两者均非实际合同条款或平仓事实。'+
        (p.partialLines?(local?'缺线或状态不符的记录未对照。':'公开对照仅含线价齐全的行业。'):''));
      const level=choose('Level','行业比较',['三档不同','预警及以下','平仓及以下']);
      if (level==='三档不同') {
        const list=[...(p.industries||[])].sort((a,b)=>b[12+j]-a[12+j]);
        const head=list.filter(r=>r[12+j]>0).slice(0,8);
        title('分档不同的行业 · 按差异规模排序');
        if (head.length) {
          const grid=el('div',null,root,'ptx-grid');
          const h=el('div',null,grid,'ptx-row ptx-head');
          for (const t of ['行业（'+unit+'）','共同样本','分档不同','行业内占比']) el('span',t,h);
          for (const r of head) {
            const tr=el('div',null,grid,'ptx-row');
            el('span',r[0],tr);
            el('span',fmt(r[2+j]),tr);
            bar(tr,r[12+j],head[0][12+j],'ptx-warn');
            el('strong',pct(r[12+j],r[2+j]),tr);
          }
        } else note('没有可展示的非零分档差异。');
        if (list.length) table('分档对照 · '+unit,['行业','共同样本','分档不同','行业内占比'],
          list.map(r=>[r[0],r[2+j],r[12+j],pct(r[12+j],r[2+j])]),fold('行业分档差异全表'));
      } else {
        const offset=(level==='预警及以下'?4:8)+j;
        const rows=(p.industries||[]).map(r=>[r[0],r[offset],r[offset+2],r[12+j]]);
        const top=rows.filter(r=>finite(r[1])&&finite(r[2])&&r[1]!==r[2])
          .sort((a,b)=>Math.abs(b[2]-b[1])-Math.abs(a[2]-a[1])).slice(0,8);
        title('行业差异 · '+level+' · 按差额绝对值排序');
        if (top.length) compare(top,['行业（'+unit+'）','统一情景','来源参考线','差额']);
        else note('没有可展示的非零行业差额。');
        if (rows.length) table('行业对照 · '+unit,['行业','统一情景','来源参考线','差额','三档不同'],
          rows.map(([k,a,b,n])=>[k,a,b,delta(a,b),n]),fold('行业全表 · 按三档不同的规模核对'));
      }
      note('预警及以下包含平仓及以下。行业沿用公告来源分类，差额可以相互抵消。');
    }
    function lenders() {
      title('质权方集中度与出质用途');
      const b=p.lenders||{};
      if (b.coded) {
        stats(['质权方代码覆盖',pct(b.coded[2],p.total[2]),value(b.entities,' 个代码')],
              ['前五市值占比',value(b.top5,'%'),'按质权方代码归集'],
              ['前十市值占比',value(b.top10,'%'),'有代码市值 '+value(b.coded[2],' 亿元')]);
        note('集中度以有代码的质押市值为分母，未合并母子公司，不按同名推断。金额按观察日收盘价乘公告股数，非融资额。');
        if (local && b.leaders?.length) table('本机 · 按代码汇总的质权方前十',
          ['质权方代码','名称','公司（家）','记录（条）','市值（亿元）','占比（%）'],b.leaders,fold('质权方前十 · 同代码多名称并列'));
      } else note('本日质权方代码覆盖不足，集中度未展示。');
      const rows=p.purposes||[];
      if (rows.length) {
        title('披露用途 · 统一情景（'+unit+'）');
        const plot=el('div',null,root,'ptx-grid');
        const header=el('div',null,plot,'ptx-row ptx-head');
        for (const label of ['用途','可估合计','预警及以下','平仓及以下']) el('span',label,header);
        const base=Math.max(0,...rows.map(r=>r[2+j]).filter(finite));
        for (const r of rows) {
          const row=el('div',null,plot,'ptx-row');
          el('span',r[0],row);
          bar(row,r[2+j],base,'ptx-fixed');
          bar(row,r[4+j],base,'ptx-warn');
          bar(row,r[6+j],base,'ptx-line');
        }
      }
      const other=rows.find(r=>r[0]==='其他或未披露')?.[2+j];
      note((finite(other)?'四类明确用途占可估样本 '+pct(p.total[1+j]-other,p.total[1+j])+'。':'')+
        '担保是出质用途，不等同上市公司担保负债。补充质押不代表新增融资或风险已化解。预警及以下含平仓及以下。');
    }
    function identities() {
      title('质押股东身份交叉核对');
      if (!pair?.matched) { note('截至 '+cut+' 未见同日同批次可展示的身份配对，不沿用其他日期。'); return; }
      const n=pair.matched[1+j];
      stats(['唯一配对',value(n),'占可估样本 '+pct(n,p.total[1+j])],
            ['配对公司',value(pair.matched[0],' 家'),'两份回执齐备 '+pair.available]);
      title('第一大股东及一致行动人 × 控股股东（'+unit+'）');
      const box=el('div',null,root,'ptx-grid');
      const head=el('div',null,box,'ptx-row ptx-head');
      for (const t of ['第一大及一致行动人','控股','非控股','控股未披露']) el('span',t,head);
      for (const a of flags) {
        const row=el('div',null,box,'ptx-row');
        el('span',a,row);
        for (const b of flags) {
          const cell=pair.grid.find(r=>r[0]===a&&r[1]===b);
          bar(row,cell?.[3+j],n,a==='是'&&b==='否'?'ptx-warn':'ptx-ref');
        }
      }
      note('行：第一大股东及一致行动人；列：控股股东。两者不是同一身份。仅按证券、公告日、起始日、出质人、质权人、原始股数六项双侧唯一匹配。未配对不推定为否。');
      if (pair.origin) {
        table('身份配对覆盖 · 来源正剩余记录（条）',['第一大及一致行动人','来源合计','唯一配对','覆盖率'],flags.map(a=>{
          const cells=pair.grid.filter(r=>r[0]===a).map(r=>r[3]);
          const count=cells.length===3 && cells.every(finite)?cells.reduce((x,y)=>x+y,0):null;
          return [a,pair.origin[a],count,pct(count,pair.origin[a])];
        }),root);
        note('来源合计为同日正剩余记录，包含三年观察窗外的公告。配对为零不代表该类股东没有质押。');
      }
    }
    function recordsTable() {
      const records=book.details?.[book.panels.indexOf(p)]||[];
      const match=new Map(pair?.pairs||[]);
      const filters=['分档不同','全部可估','担保','补充质押','来源线未核'];
      if (match.size) filters.push('身份已配对');
      const mode=choose('Scope','筛选',filters);
      const list=[];
      for (const [id,yi,fixed,ref,warn,line,close,initial] of records) {
        const row=book.catalog[id];
        if (!row || (mode===filters[0] && (ref==null||fixed===ref)) ||
            (mode===filters[4] && ref!=null) || (mode===filters[5] && !match.has(id)) ||
            (['担保','补充质押'].includes(mode)&&mode!==row[6])) continue;
        list.push([row[0],row[1],row[5],yi,bands[fixed],bands[ref],row[6],row[2],row[3],row[4],
                   row[7],match.get(id)??'未配对',row[8],row[9],initial,close,warn,line,row[11]]);
      }
      note('金额为亿元，复权价及来源线价为元。'+(pair?'身份配对可知日 '+pair.available+'。':'暂无当期身份配对。'));
      securities('本机 · '+day+' · '+mode,
        ['代码','公司','行业','市值','统一情景','来源档位','用途','出质人','质权方','质权方代码','控股股东',
         '第一大及一致行动人','公告日','起始日','起始复权价','当日复权价','预警参考线','平仓参考线','公告标识'],
        list.sort((a,b)=>b[3]-a[3]));
    }
    const all=tab==='全部观察';
    if(all||tab===tabs[0])levels();
    if(all||tab===tabs[1])lenders();
    if(all||tab===tabs[2])identities();
    if(local&&tab===tabs[3])recordsTable();
    if (!local) note('仅展示可披露汇总。少于三家公司及必要的互补项受保护，未展示不代表零。');
  };
})();

;
/* Announcement snapshots only. The host owns the knowledge date and board lifecycle. */
(() => {
  'use strict';
  const labels = {
    newPast:'新跨过预计日', stillPast:'连续已过且未变', firstSeen:'样本首次可见',
    reappeared:'再次可见', disappeared:'本期未见', reduced:'剩余股数减少',
    increased:'剩余股数增加', dueChanged:'预计日字段变化', unresolved:'本期不可配对',
    priorUnresolved:'前期不可配对', matched:'同笔可比'
  };
  const terms = {
    '已过预计到期日':'已过预计日', '未过预计到期日':'未过预计日',
    '预计到期日缺失':'缺预计日', '起始日缺失':'缺起始日', '起始日在观察日之后':'起始日在后'
  };
  const iso = d => typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  const count = n => Number.isInteger(n) ? n.toLocaleString('zh-CN') : '未单列';
  const date = v => v ? v.slice(0,4)+'-'+v.slice(4,6)+'-'+v.slice(6) : '未披露';
  const event = (row,key) => row.events?.[key]?.[0];
  const fixed = n => Number.isFinite(n) ? n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}) : '未计';
  const span = ([start,end])=>start.slice(5)+' 至 '+end.slice(5);

  function maturities(panel,root,el,local){
    const schedule=panel.maturity;
    if(!schedule)return;
    const area=el('section',null,root,'due-calendar');
    area.id='pledge-calendar';
    const head=el('header',null,area,'plc-head');
    el('h4','未来 90 天 · 质押预计结束日',head);
    if(schedule.restricted){
      el('p','本版预计日期分组涉及小样本，未单独披露。',area,'plc-note');return;
    }
    const {windows,bands,issuers}=schedule,scale=local?1e8:1;
    const interactive=local&&issuers?.length&&typeof document!=='undefined';
    const filters=[];
    function range(host,cls,caption){
      const node=el(interactive?'button':'div',null,host,cls);
      if(interactive){
        node.type='button';
        node.title='查看'+caption+'的公司明细';
        node.setAttribute('aria-controls','due-companies');
        filters.push(node);
      }
      return node;
    }
    const amount=(n,divisor=scale)=>Number.isFinite(n)?fixed(n/divisor):'未计';
    el('span',panel.available+' 至 '+windows.at(-1)[1],head);
    const strip=el('div',null,area,'due-windows');
    windows.forEach((r,i)=>{
      const [,end,n,firms,shares,priced,value]=r;
      const block=range(strip,'due-range',[7,30,90][i]+' 天内');
      el('span',[7,30,90][i]+' 天内 · 至 '+end.slice(5),block);
      el('strong',value==null?'估值不完整':amount(value)+' 亿元',block);
      el('span',count(n)+' 条 · '+count(firms)+' 家 · '+amount(shares)+' 亿股',block);
      if(value==null)el('small','有价 '+count(priced)+' / '+count(n)+' 条',block);
    });
    const known=windows.every(x=>x[6]!=null),field=known?6:4,unit=known?'亿元':'亿股';
    el('p','含可知日，三个累计窗口相互重叠。只计快照中剩余为正、已起押且有有效预计日的公告。股数乘 '+panel.day+
      ' 不复权收盘价是参考市值，不是融资额、实际解押或待卖金额。',area,'plc-note');
    if(bands.length){
      const max=Math.max(...bands.map(r=>r[field]));
      const full=bands.slice(0,-1),peak=full.reduce((a,b)=>b[field]>a[field]?b:a);
      const legend=el('div',null,area,'plc-head');
      el('h4','每周分布 · '+unit,legend);
      if(peak[field]>0)el('span','完整周最高 '+span(peak)+' · '+amount(peak[field])+' '+unit,legend);
      const bars=el('div',null,area,'due-bars');
      for(const row of bands){
        const item=range(bars,'due-bucket',span(row));
        el('span',span(row),item);
        const track=el('div',null,item,'due-rail');
        const mark=el('i',null,track,row===peak?'due-peak':'');
        mark.style.width=(max>0?100*row[field]/max:0)+'%';
        el('strong',amount(row[field]),item);
        el('span',count(row[2])+' 条 · '+count(row[3])+' 家',item);
      }
      el('p','每段 7 个自然日，最后一段 6 天。跨周有同一公司重复出现，不能加总公司数。'+
        (known?'':'收盘价不齐，整图改列股数。'),area,'plc-note');
    }else el('p','本版分周小样本不单列。',area,'plc-note');
    if(!interactive)return;
    const bar=el('div',null,area,'plc-head');
    el('h4','按公司和预计日汇总',bar);
    const tools=el('div',null,bar,'due-filter'),search=el('input',null,tools);
    search.type='search';search.placeholder='代码或公司';search.setAttribute('aria-label','到期公司筛选');
    const pick=el('select',null,tools);
    pick.setAttribute('aria-label','预计结束日范围');
    const choices=[...windows,...bands];
    choices.forEach((r,i)=>{
      el('option',i<3?[7,30,90][i]+' 天内':span(r),pick).value=String(i);
    });
    pick.value='2';
    const result=el('small',null,area,'plc-note');
    const box=el('div',null,area,'etfb-table due-list'),table=el('table',null,box);
    box.id='due-companies';
    result.setAttribute('aria-live','polite');
    const tr=el('tr',null,el('thead',null,table));
    for(const name of ['预计结束日','公司','代码','公告条数','剩余股数（万）','参考市值（亿）'])el('th',name,tr).scope='col';
    const body=el('tbody',null,table);
    function redraw(){
      const query=search.value.trim().toUpperCase(),[a,b]=choices[+pick.value];
      body.replaceChildren();box.scrollTop=0;
      const codes=new Set();let n=0,market=0,covered=0;
      filters.forEach((node,i)=>node.setAttribute('aria-pressed',String(i===+pick.value)));
      for(const [d,code,name,cnt,shares,priced,value] of issuers){
        if(d<a||d>b||!(code+name).toUpperCase().includes(query))continue;
        const line=el('tr',null,body);
        for(const v of [d,name,code,count(cnt),amount(shares,1e4),priced===cnt?amount(value):'未计'])el('td',v,line);
        codes.add(code);n+=cnt;
        if(priced===cnt&&Number.isFinite(value)){market+=value;covered+=cnt}
      }
      result.textContent=a+' 至 '+b+(n?' · '+count(codes.size)+' 家公司 · '+count(n)+' 条公告 · '+
        (covered===n?'参考市值 '+amount(market)+' 亿元':'估值不完整'):' · 无匹配公告');
    }
    filters.forEach((node,i)=>node.onclick=()=>{
      pick.value=String(i);
      redraw();
      if(box.getBoundingClientRect().top>window.innerHeight-180){
        bar.scrollIntoView({block:'start'});
        pick.focus({preventScroll:true});
      }
    });
    search.oninput=redraw;
    pick.onchange=redraw;
    redraw();
  }

  window.flowContinuity = function({data,body,el,select,table,privateView,asOf,knownBy}){
    const book=data.flowContinuity;
    if(!book)return false;
    const root=el('section',null,body,'plc-root');
    const head=el('div',null,root,'plc-head');
    el('h3','质押公告 · 预计期限与连续观察',head);
    const note=text=>el('p',text,root,'plc-note');
    const cutoff=(typeof knownBy==='function'?knownBy():knownBy)??asOf??book.observedOn;
    if(book.schema!=='pledge-continuity/1'||!iso(book.asof)||book.asof!==data.asof||!iso(book.observedOn)||
       !iso(cutoff)||(asOf!=null&&!iso(asOf))){
      note('期限快照与回看日期不符，暂不展示。');return true;
    }
    const until=cutoff<book.observedOn?cutoff:book.observedOn;
    const byDay=new Map();
    for(const row of book.panels){
      const {day,available,availableAt}=row;
      if(!iso(day)||!iso(available)||day>book.asof||(asOf&&day>asOf)||day>available||available>until||
         availableAt?.slice(0,10)!==available||!availableAt.endsWith('+08:00')||
         !Number.isFinite(Date.parse(availableAt)))continue;
      if(!byDay.has(day)||byDay.get(day).availableAt<availableAt)byDay.set(day,row);
    }
    const dates=[...byDay.keys()].sort();
    if(!dates.length){note('截至 '+until+' 未收到可核验的公告快照。');return true;}
    const day=select('continuityDay','快照日',dates,dates.at(-1),head);
    const r=byDay.get(day), paired=r.state==='paired'&&r.previous<day&&byDay.has(r.previous)&&r.events;
    note('可知截至 '+until+' · 本版可见 '+r.availableAt.slice(0,19).replace('T',' ')+'（北京） · 来源 '+count(r.records)+' 条');
    const strip=el('dl',null,root,'plc-strip');
    const metric=(name,n,desc)=>{
      const item=el('div',null,strip);
      el('dt',name+'（条）',item);el('dd',count(n),item);el('small',desc,item);
    };
    metric('正剩余记录',r.positive,count(r.issuers)+' 家公司');
    if(paired){
      for(const key of ['matched','stillPast','newPast']){
        const [n,companies]=r.events[key];
        metric(labels[key],n,companies==null?'小样本保护':count(companies)+' 家公司');
      }
    }
    const grid=el('div',null,root,'plc-grid');
    const left=el('div',null,grid,'plc-terms');
    el('h4','正剩余记录 · 条 / 公司数',left);
    for(const [name,n,firms] of r.groups){
      const row=el('div',null,left,'plc-term');
      el('span',terms[name]||name,row);
      const track=el('span',null,row,'plc-track');
      if(Number.isInteger(n)&&r.positive>0){
        const mark=el('i',null,track);
        mark.style.width=(100*n/r.positive)+'%';
        mark.className=name==='已过预计到期日'?'plc-past':name==='未过预计到期日'?'plc-not-yet':'plc-other';
        row.title='占正剩余记录 '+(100*n/r.positive).toFixed(2)+'%';
      }
      el('b',count(n),row);el('span',firms==null?'未单列':count(firms)+' 家',row);
    }
    el('p','预计日当天仍属未过。占位日期按缺期限处理'+
      (r.placeholders==null?'。':'，共 '+count(r.placeholders)+' 条、'+count(r.placeholderIssuers)+' 家。')+
      '公司跨组不加总。',left,'plc-note');
    if(!paired){
      note(r.state==='base'?'首个可见截面作为基线，不计入变化。':'缺少前一交易日的可比快照，不跨日补算。');
    }else{
      const right=el('div',null,grid,'plc-trend');
      const bar=el('div',null,right,'plc-head');
      el('h4','相邻交易日 · 条',bar);
      const metric=select('continuityMetric','指标',Object.values(labels),labels.newPast,bar);
      const key=Object.keys(labels).find(k=>labels[k]===metric);
      const history=dates.filter(d=>d<=day).slice(-10).map(d=>byDay.get(d));
      const peak=Math.max(1,...history.map(x=>event(x,key)??0));
      const series=el('div',null,right,'plc-bars');
      for(const x of history){
        const item=el('div',null,series,'plc-bar');
        const n=event(x,key),amount=n==null?(x.events?'保护':'断点'):count(n);
        item.title=x.day+' · '+metric+' · '+amount+(n==null?'':' 条');
        el('b',amount,item);
        const mark=el('i',null,item);
        mark.style.height=(Number.isInteger(n)?100*n/peak:0)+'%';
        el('span',x.day.slice(5),item);
      }
      el('p',r.previous+' 至 '+day+'，连续已过指两期均过同一预计日且剩余股数未变。仅期限不变且本期跨过预计日计为新跨过。',right,'plc-note');
      const changes=el('dl',null,root,'plc-changes');
      for(const k of ['firstSeen','reappeared','disappeared','reduced','increased','dueChanged','unresolved','priorUnresolved']){
        const item=el('div',null,changes),[n,firms]=r.events[k];
        el('dt',labels[k],item);el('dd',n==null?'未单列':count(n)+' 条 / '+count(firms)+' 家',item);
      }
    }
    note('按证券、出质人、质权人、公告日、起始日和原始股数唯一匹配。重复、脱敏或身份有歧义的记录不强配。首次可见仅指样本内首次出现；本期未见可能源于更新或覆盖变化。各变化可重叠，不代表解押、平仓或风险新增。'+
      (privateView?'':'非空小样本及必要关联项不单列。'));
    maturities(r,root,el,privateView&&data.audience==='local');
    if(paired&&privateView&&data.audience==='local'&&r.detail?.length&&table){
      const fold=el('details',null,root,'plc-detail');
      el('summary','本机变化核对 · '+count(r.detail.length)+' 个标记',fold);
      table('公告快照行号从 1 起，剩余数量单位为股',
        ['变化','代码','公告日','起始日','前预计日','本预计日','前剩余','本剩余','前行号','本行号'],
        r.detail.map(([k,code,notice,start,d0,q0,i0,d1,q1,i1])=>[
          labels[k],code,date(notice),date(start),i0?date(d0):'未见',i1?date(d1):'未见',
          i0?count(q0):'未见',i1?count(q1):'未见',i0?String(i0):'未见',i1?String(i1):'未见'
        ]),fold);
    }
    return true;
  };
})();

;
/* Public-safe counts. Source-level rendering lives only in the local script. */
(() => {
  'use strict';
  const horizons={ytd:'年初至今','1y':'近一年','2y':'近两年','3y':'近三年','5y':'近五年'};
  const iso=d=>typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;

  // Replaced only for the public script. An unsealed copy has no strict releases.
  const releases={"1w:2026-07-03:2026-08-19":"2026-12-25","1w:2026-07-10:2026-08-19":"2026-12-25","1w:2026-07-17:2026-08-19":"2026-12-25","1w:2026-07-24:2026-08-19":"2026-12-25","1w:2026-07-31:2026-08-19":"2026-12-25","1w:2026-08-07:2026-08-12":"2026-12-25","1w:2026-08-14:2026-08-19":"2026-12-25","1w:2026-08-21:2026-08-26":"2026-12-25","1w:2026-08-28:2026-09-02":"2026-12-25","1w:2026-09-04:2026-09-09":"2026-12-25","1w:2026-09-11:2026-09-16":"2026-12-25","1w:2026-09-18:2026-09-23":"2026-12-25","1w:2026-09-24:2026-09-30":"2026-12-25","1w:2026-10-09:2026-10-14":"2026-12-25","1w:2026-10-16:2026-10-21":"2026-12-25","1w:2026-10-23:2026-10-29":"2026-12-25","1w:2026-10-30:2026-11-04":"2026-12-25","1w:2026-11-06:2026-11-11":"2026-12-25","1w:2026-11-13:2026-11-18":"2026-12-25","1w:2026-11-20:2026-11-25":"2026-12-25","1w:2026-11-27:2026-12-02":"2026-12-25","1w:2026-12-04:2026-12-09":"2026-12-25","1w:2026-12-11:2026-12-16":"2026-12-25","1y:2026-02-27:2026-03-05":"2026-12-25","1y:2026-03-31:2026-05-11":"2026-12-25","1y:2026-04-30:2026-05-11":"2026-12-25","1y:2026-05-29:2026-06-10":"2026-12-25","2y:2026-04-30:2026-05-11":"2026-12-25","2y:2026-05-29:2026-06-10":"2026-12-25","2y:2026-07-31:2026-08-11":"2026-12-25","2y:2026-08-31:2026-09-18":"2026-12-25","2y:2026-09-30:2026-10-13":"2026-12-25","2y:2026-10-30:2026-11-09":"2026-12-25","2y:2026-11-30:2026-12-09":"2026-12-25","3y:2026-03-31:2026-05-11":"2026-12-25","3y:2026-04-30:2026-05-11":"2026-12-25","3y:2026-05-29:2026-06-10":"2026-12-25","3y:2026-07-31:2026-08-11":"2026-12-25","3y:2026-08-31:2026-09-18":"2026-12-25","3y:2026-09-30:2026-10-13":"2026-12-25","3y:2026-10-30:2026-11-09":"2026-12-25","3y:2026-11-30:2026-12-09":"2026-12-25","5y:2026-07-31:2026-08-11":"2026-12-25","5y:2026-08-31:2026-09-18":"2026-12-25","5y:2026-09-30:2026-10-13":"2026-12-25","5y:2026-10-30:2026-11-09":"2026-12-25","5y:2026-11-30:2026-12-09":"2026-12-25","monthly:2026-01-30:2026-02-06":"2026-12-25","monthly:2026-02-27:2026-03-05":"2026-12-25","monthly:2026-03-31:2026-05-11":"2026-12-25","monthly:2026-04-30:2026-05-11":"2026-12-25","monthly:2026-05-29:2026-06-10":"2026-12-25","monthly:2026-07-31:2026-08-11":"2026-12-25","monthly:2026-08-31:2026-09-18":"2026-12-25","monthly:2026-09-30:2026-10-13":"2026-12-25","monthly:2026-10-30:2026-11-09":"2026-12-25","monthly:2026-11-30:2026-12-09":"2026-12-25","weekly:2026-07-03:2026-08-19":"2026-12-25","weekly:2026-07-10:2026-08-19":"2026-12-25","weekly:2026-07-17:2026-08-19":"2026-12-25","weekly:2026-07-24:2026-08-19":"2026-12-25","weekly:2026-07-31:2026-08-19":"2026-12-25","weekly:2026-08-07:2026-08-12":"2026-12-25","weekly:2026-08-14:2026-08-19":"2026-12-25","weekly:2026-08-21:2026-08-26":"2026-12-25","weekly:2026-08-28:2026-09-02":"2026-12-25","weekly:2026-09-04:2026-09-09":"2026-12-25","weekly:2026-09-11:2026-09-16":"2026-12-25","weekly:2026-09-18:2026-09-23":"2026-12-25","weekly:2026-09-24:2026-09-30":"2026-12-25","weekly:2026-10-09:2026-10-14":"2026-12-25","weekly:2026-10-16:2026-10-21":"2026-12-25","weekly:2026-10-23:2026-10-28":"2026-12-25","weekly:2026-10-30:2026-11-04":"2026-12-25","weekly:2026-11-06:2026-11-11":"2026-12-25","weekly:2026-11-13:2026-11-18":"2026-12-25","weekly:2026-11-20:2026-11-25":"2026-12-25","weekly:2026-11-27:2026-12-02":"2026-12-25","weekly:2026-12-04:2026-12-09":"2026-12-25","weekly:2026-12-11:2026-12-16":"2026-12-25","ytd:2026-03-31:2026-05-11":"2026-12-25","ytd:2026-04-30:2026-05-11":"2026-12-25","ytd:2026-05-29:2026-06-10":"2026-12-25","ytd:2026-07-31:2026-08-11":"2026-12-25","ytd:2026-08-31:2026-09-18":"2026-12-25","ytd:2026-09-30:2026-10-13":"2026-12-25","ytd:2026-10-30:2026-11-09":"2026-12-25","ytd:2026-11-30:2026-12-09":"2026-12-25"};
  function reading(data,asOf){
    const doc=data?.flowStrategyplus,through=doc?.asof,market=data?.asof;
    const query=new URLSearchParams(window.location?.search);
    const pin=query.get('date');
    if(!iso(market)||!iso(through)||through<market||doc?.schema!=='strategyplus.v1'||
       doc.classes!==8||typeof doc.strict!=='boolean'||typeof doc.localOnly!=='boolean'||
       (data.audience!=null&&doc.localOnly!==(data.audience==='local'))||
       (data.privateBreadth?data.privateBreadth.asof!==through:through!==market)||
       (pin!=null&&!iso(pin))||(asOf!=null&&!iso(asOf)))return null;
    const end=[pin,asOf,through].filter(Boolean).sort()[0];
    const strict=doc.strict||(pin!=null&&query.get('basis')!=='revised');
    const local=doc.localOnly===true?window.strategyLens?.prepare?.(data,end,strict):null;
    const publicRows=(rows,weekly)=>rows.flatMap(row=>{
      if(!iso(row?.end)||!iso(row.knownAt)||row.end>row.knownAt||row.knownAt>end)return [];
      if(doc.localOnly)return local?.level(row,weekly)??[];
      if(!strict)return [row];
      const kind=weekly==null?row.horizon:weekly?'weekly':'monthly';
      const knownAt=releases[[kind,row.end,row.knownAt].join(':')];
      return iso(knownAt)&&knownAt>=row.knownAt&&knownAt<=end?[{...row,knownAt}]:[];
    });
    return {end,through,strict,query,publicRows,local};
  }

  function controls(ctx,clock){
    const {el,body,data,privateView}=ctx;
    const {end,through,strict,query}=clock;
    const pinned=query.has('date'),mode=strict?'当时可知':pinned?'事后复算':'最新';
    const block=el('div',null,body,'etfb-controls strategy-clock'+(privateView?' fs-controls fs-clock':''));
    el('span','策略周月报 · '+mode+' · 资料截至 '+end+'。'+
      (strict?(privateView?'缺核验日的摘要不列示。':'仅含当日已核汇总。'):'按来源版本日回看，非实际接收日。'),block);
    const linkTo=(date,revised)=>{
      const q=new URLSearchParams(query);
      q.set('date',date);
      if(revised)q.set('basis','revised');else q.delete('basis');
      return '?'+q.toString()+window.location.hash;
    };
    const label=el('label','回看至 ',block),date=el('input',null,label);
    date.type='date';date.value=end;date.max=through;
    date.onchange=()=>{
      if(iso(date.value)&&date.value<=through)window.location.assign(linkTo(date.value,pinned&&!strict));
      else date.value=end;
    };
    if(!data.flowStrategyplus.strict){
      const link=el('a',strict?'看事后复算':'看当时可知',block,'fr-source');
      link.href=linkTo(query.get('date')||end,strict);
    }
  }

  window.flowStrategyplus=function(ctx){
    const {data,privateView,section,body,note,format,table}=ctx;
    const plus=data?.flowStrategyplus,ui=ctx.ui||ctx;
    const clock=ctx.reading||reading(data,ctx.day??ctx.asOf);
    if(!clock||plus?.localOnly!==privateView)return false;
    const cutoff=clock.end;
    if(privateView===true){
      if(plus.localOnly!==true||!window.strategyLens?.enhanced)return false;
      return window.strategyLens.enhanced({...ctx,ui,day:cutoff,reading:clock},plus);
    }
    if(plus.localOnly!==false||!Array.isArray(plus.breadth))return false;
    const visible=clock.publicRows(plus.breadth).filter(r=>Number.isInteger(r.up)&&r.up>=0&&r.up<=8);
    if(!visible.length){
      if(ctx.reading&&!body.querySelector('.fd-panel'))note('截至 '+cutoff+'，没有符合该口径的策略汇总。');
      return true;
    }
    const weekly=visible.filter(r=>r.horizon==='1w').sort((a,b)=>a.end.localeCompare(b.end));
    const monthly=visible.filter(r=>Object.hasOwn(horizons,r.horizon));
    section('多期扩散','固定八类 · 不同期限的正收益覆盖');
    const pct=r=>r?r.up*12.5:null;
    if(weekly.length){
      const last=weekly.at(-1);
      ui.plot(body,'策略指数周收益为正的类别占比（%）',weekly.map(r=>r.end.slice(2)),
        [['正收益覆盖',weekly.map(pct),'bar',0,{color:'#25796f'}]],['%']);
      note('截至 '+last.end+'，八类中 '+last.up+' 类指数上涨。可知日 '+last.knownAt+
        '。不同于成分收益中位数；各周独立，不跨空档计收益。');
    }
    if(monthly.length){
      const dates=[...new Set(monthly.map(r=>r.end))].sort().reverse();
      const keys=Object.keys(horizons).filter(k=>monthly.some(r=>r.horizon===k));
      const find=(d,k)=>monthly.find(r=>r.end===d&&r.horizon===k);
      const t=table('分策略平均收益为正的类别占比（%）',
        ['统计截至',...keys.map(k=>horizons[k]),'可知日'],
        dates.map(d=>[d,...keys.map(k=>{const r=find(d,k);return r?format(pct(r)):'—'}),
          monthly.filter(r=>r.end===d).map(r=>r.knownAt).sort().at(-1)]));
      t.classList.add('fsp-summary');
      for(const [i,row] of [...t.tBodies[0].rows].entries())keys.forEach((k,j)=>{
        const r=find(dates[i],k);
        if(!r){row.cells[j+1].classList.add('fsp-gap');return}
        const cell=row.cells[j+1];
        cell.style.backgroundColor='rgba(33,124,113,'+(.04+.27*r.up/8)+')';
        cell.title=horizons[k]+' · '+r.up+' / 8 类为正';
      });
    }
    note('周度与月度各取固定八类，不跨来源合并。分母为类别，不是产品。'+
      (clock.strict?'按汇总核验日。':'可知日为来源版本代理日，不代表实际接收时间。'));
    return true;
  };
  Object.assign(window.flowStrategyplus,{reading,controls});
})();

;
/* One ranking for archived cases and verified closes. No file reads or live fallbacks. */
(() => {
  'use strict';
  const hhmm = t => String(Math.floor(t / 60)).padStart(2,'0') + ':' + String(t % 60).padStart(2,'0');
  const slots = Array.from({length:24}, (_,i) => {
    const t = (i < 12 ? 570 : 780) + (i % 12) * 10;
    return hhmm(i ? t + 1 : t) + ' 至 ' + hhmm(t + 10);
  });
  const valid = Number.isFinite;
  const amount = x => Number.isSafeInteger(x) && x >= 0;
  const sum = a => a.reduce((s,x) => s+x,0);
  const iso = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;

  function closeReady(data,d,cut) {
    const t = data.eventTiming?.[d];
    return data.minutes?.some(m=>m.day===d && m.n===20) &&
      iso(t?.minute) && [t.turn,t.index].every(v=>iso(v) && d<=v && v<=t.minute) &&
      (cut == null || (iso(cut) && t.minute<=cut));
  }

  function unpack(ctx, m) {
    const {data, asOf, knownBy} = ctx;
    // A dated legacy host without an explicit revised basis also fails closed.
    if ((ctx.strict && knownBy == null) || (knownBy === undefined && asOf) || !m || m.ranking) return;
    const h = data?.turnoverHistory, d = m.day;
    const recent = data.minutes?.some(r=>r.day===d);
    const archived = data.caseMinutes?.some(r=>r.day===d);
    if (h?.retrospective !== true || h.v !== 1 || h.asof !== data.asof ||
        !iso(d) || !iso(h.asof) || d > h.asof || (asOf && (!iso(asOf) || d > asOf)) ||
        (recent ? archived || !closeReady(data,d,knownBy) : !archived || knownBy != null) ||
        !Array.isArray(h.funds) || !Array.isArray(m.amount) || m.amount.length !== 241 ||
        !m.amount.every(v => valid(v) && v >= 0)) return;
    const entry = h.days?.[d];
    if (!Array.isArray(entry) || entry.length !== 4) return;
    const [start, second, prior, records] = entry;
    if (![start,second,prior].every(iso) || !(start < second && second < prior && prior < d) ||
        !Array.isArray(records) || records.length !== 20) return;
    const rows = [], seen = new Set();
    for (const r of records) {
      if (!Array.isArray(r) || r.length !== 7 || !r.slice(0,3).every(amount) ||
          !r.slice(3,6).every(v => v === null || Number.isSafeInteger(v)) ||
          !Array.isArray(r[6]) || r[6].length !== 24 || !r[6].every(amount) ||
          Math.abs(sum(r[6])*100-r[1]) > 1200) return;
      const fund = h.funds[r[0]];
      if (!Array.isArray(fund) || fund.length !== 3 || !fund.every(x => typeof x === 'string') ||
          !/^\d{6}\.(SH|SZ)$/.test(fund[0]) || seen.has(fund[0])) return;
      seen.add(fund[0]);
      const [code,name,group] = fund;
      rows.push({code,name,group,cash:r[1]/1e6,mean:r[2]/1e6,ratio:r[2] ? r[1]/r[2] : null,
        prev:r[3],prev2:r[4],price:r[5],bins:r[6]});
    }
    const total = sum(rows.map(r => r.cash));
    if (!(total > 0) || Math.abs(total-sum(m.amount)) > .000011) return;
    for (let i=0; i<24; i++) {
      const curve = m.amount.slice(i ? i*10+1 : 0, i*10+11);
      if (Math.abs(sum(rows.map(r=>r.bins[i]))-sum(curve)*1e4) > 10.002) return;
    }
    const earlier = knownBy == null || closeReady(data,prior,knownBy) ? h.days[prior]?.[3] : null;
    const previous = Array.isArray(earlier) && earlier.length === 20 ?
      new Set(earlier.map(r => r?.[0]).filter(id => amount(id) && id < h.funds.length)) : null;
    const entrants = previous?.size === 20 ?
      new Set(records.filter(r => !previous.has(r[0])).map(r => h.funds[r[0]][0])) : null;
    return {start,second,prior,rows,total,entrants};
  }

  window.flowTurnover = function(ctx, m) {
    const {body,el,format,opts = {}} = ctx;
    for (const node of Array.from(body.children)) if (node.className === 'ftv-history') node.remove();
    const pack = unpack(ctx,m);
    if (!pack) return false;
    const {start,second,prior,rows,total,entrants} = pack;
    const prices = rows.filter(r => valid(r.price)).length;
    const pct = v => valid(v) ? (v>0 ? '+' : '')+format(v/100)+'%' : '未核';
    const root = el('section',null,body,'ftv-history');
    root.setAttribute('aria-label','历史单只 ETF 成交排名');
    const head = el('div',null,root,'ftv-head');
    el('h3','单只 ETF 历史成交排名 · 分时段',head);
    const basis = ctx.knownBy == null ? '事后复算' : '截至 '+ctx.knownBy+' 日终已核';
    el('span',m.day+' · 滚动 20 只 · '+basis,head,'ftv-stamp');
    if (entrants) el('span',entrants.size ? '较前日更换 '+entrants.size+' 只' : '与前日成分相同',
                     head,'ftv-change');
    const tools = el('div',null,root,'ftv-tools');
    function picker(label,items,value) {
      const wrap = el('label',label,tools), s = el('select',null,wrap);
      s.setAttribute('aria-label',label);
      for (const [key,text] of items) el('option',text,s).value = key;
      s.value = items.some(([k]) => k === value) ? value : items[0][0];
      return {input:s,wrap};
    }
    const periods = [['day','全日'],...slots.map((s,i) => [String(i),s])];
    const order = [['ratio','全日成交倍数'],['cash','全日成交额'],['mean','前20日均额'],
      ['prev','较前日变化'],['prev2','较前二日变化']];
    if (prices) order.push(['price','收盘变动']);
    const {input:span} = picker('成交时段',periods,opts.ftvSpan);
    const {input:sort,wrap:sortLabel} = picker('排名依据',order,opts.ftvSort);
    const segmentLabel = el('span','按时段成交额从高到低',tools,'ftv-sorting');
    const readout = el('div',null,tools,'ftv-summary');
    readout.setAttribute('aria-live','polite');
    const scroll = el('div',null,root,'ftv-scroll');
    scroll.tabIndex = 0;
    const table = el('table',null,scroll);
    table.setAttribute('aria-label','滚动20只历史成交贡献');
    const header = el('tr',null,el('thead',null,table)), tbody = el('tbody',null,table);
    function spark(row,cell,slot) {
      const spark = el('span',null,cell,'ftv-bars');
      const visible = slot < 0 ? row.bins : row.bins.slice(0,slot+1);
      const peak = Math.max(1,...visible);
      const pos = visible.indexOf(peak);
      spark.setAttribute('role','img');
      spark.setAttribute('aria-label',pos < 0 ? '未见分段成交' :
        '峰值时段 '+slots[pos]+'，'+format(peak)+' 万元');
      row.bins.forEach((v,i) => {
        const bar = el('i',null,spark,i === slot ? 'ftv-highlight' : '');
        if (i >= visible.length) { bar.style.visibility = 'hidden'; return; }
        bar.style.height = (v ? Math.max(4,100*v/peak) : 0)+'%';
        bar.title = slots[i]+' · '+format(v)+' 万元';
      });
    }
    function draw() {
      const day = span.value === 'day', slot = day ? -1 : Number(span.value);
      segmentLabel.hidden = day;
      sortLabel.hidden = !day;
      const key = day ? sort.value : 'segment', value = r => day ? r.cash : r.bins[slot]/1e4;
      const ranked = rows.map(r => ({...r,segment:value(r),
        cumulative:day ? r.cash : sum(r.bins.slice(0,slot+1))/1e4}));
      const compare = (a,b) => a.code.localeCompare(b.code);
      ranked.sort((a,b) => b.segment-a.segment || compare(a,b));
      const bucket = day ? total : sum(ranked.map(r => r.segment));
      const cumulative = sum(ranked.map(r => r.cumulative));
      const top = sum(ranked.slice(0,3).map(r => r.segment));
      const share = value => bucket > 0 ? format(100*value/bucket)+'%' : '未核';
      readout.textContent = (day ? '全日' : slots[slot])+' · 成交前三占 '+share(top)+'　'+
        (day ? '高于自身均额 '+rows.filter(r => r.mean>0 && r.cash>r.mean).length+' / '+
           rows.filter(r => r.mean>0).length+' 只' : '时段合计 '+format(bucket)+' 亿元');
      ranked.sort((a,b) => (b[key] ?? -Infinity)-(a[key] ?? -Infinity) || compare(a,b));
      const heading = day ? '全日' : '时段';
      const labels = ['基金／分类',heading+'额（亿）',heading+'占比',
        ...(day ? ['日内分布','全日倍数','前20日均（亿）','较前日','较前二日','收盘变动']
                : ['截至本段分布','累计额（亿）','累计占比'])];
      const keys = ['',day ? 'cash' : 'segment','','','ratio','mean','prev','prev2','price'];
      // Keep the sorted metric next to the sticky fund name on narrow screens.
      const columns = day ? [0,keys.indexOf(key),...keys.map((_,i) => i).filter(i => i && keys[i] !== key)]
                          : [0,1,2,3,4,5];
      header.replaceChildren();
      columns.forEach(i => {
        const th = el('th',labels[i],header); th.scope = 'col';
        if (keys[i] === key) th.setAttribute('aria-sort','descending');
      });
      tbody.replaceChildren();
      ranked.forEach((r,i) => {
        const tr = el('tr',null,tbody), fund = el('td',null,tr);
        const block = el('div',null,fund,'ftv-fund');
        el('b',String(i+1),block);
        const label = el('div',null,block);
        el('strong',r.name.replace(/etf|a500|csi/gi,t=>t.toUpperCase()),label);
        const detail = el('span',r.code+' · '+r.group,label);
        if (entrants?.has(r.code)) el('em','新入选',detail,'ftv-change');
        const cells = [];
        for (const j of columns.slice(1)) cells[j] = el('td',null,tr);
        cells[1].textContent = format(r.segment);
        cells[1].className = 'ftv-cash';
        cells[2].textContent = share(r.segment);
        cells[2].className = 'ftv-share';
        if (bucket>0) cells[2].style.setProperty('--ftv-share',100*r.segment/bucket+'%');
        spark(r,cells[3],slot);
        if (!day) {
          cells[4].textContent = format(r.cumulative);
          cells[5].textContent = cumulative>0 ? format(100*r.cumulative/cumulative)+'%' : '未核';
          return;
        }
        cells[4].textContent = valid(r.ratio) ? format(r.ratio)+' 倍' : '未核';
        cells[4].className = 'ftv-ratio';
        cells[5].textContent = format(r.mean);
        for (const j of [6,7,8]) {
          const v = r[keys[j]];
          cells[j].textContent = pct(v);
          cells[j].className = v === null ? 'ftv-muted' : v>0 ? 'ftv-up' : v<0 ? 'ftv-down' : '';
        }
      });
    }
    sort.onchange = () => { opts.ftvSort = sort.value; draw(); };
    span.onchange = () => { opts.ftvSpan = span.value; draw(); };
    draw();
    el('p','各日独立选样，非固定十类。全日倍数按同只 '+start+' 至 '+prior+' 的 20 个交易日均额计算。'+
       '较前日（'+prior+'）、前二日（'+second+'）均比较同只全日成交额，非同刻对照。',root,'etfb-note');
    el('p','时段占比以这 20 只当段成交合计为分母，累计占比从开盘算至本段。每只按已显示时段的峰值缩放，上午、下午各 12 段，首段含开盘；分段取整至万元。'+
       '收盘变动按相邻交易日收盘比计算（'+prices+' / 20 只可核），不等于除息参考价涨跌或含息收益。',root,'etfb-note');
    return true;
  };
  window.flowTurnover.checked=unpack;
})();

;
'use strict';

window.flowAfterpolicy = function(ctx) {
  const {data, asOf, knownBy, body, el, val, format} = ctx;
  const book = data?.flowAfterpolicy;
  const iso = x => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) &&
    Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10) === x;
  if (book?.schema !== 'after-policy/1' || !book.retrospective || !iso(book.asof) ||
      data.asof !== book.asof || !iso(book.through) || book.through > book.asof ||
      !iso(book.observedOn) || book.asof > book.observedOn || book.verifiedOn !== '2026-12-25' ||
      book.verifiedOn > book.observedOn || !Array.isArray(book.events) ||
      [asOf,knownBy].some(d=>d!=null && !iso(d))) return false;
  const until = [asOf,knownBy,book.asof].filter(Boolean).sort()[0];
  const last = until < book.through ? until : book.through;
  const seen = knownBy && knownBy < book.observedOn ? knownBy : book.observedOn;
  const visible = x => iso(x?.available) && x.available >= book.verifiedOn && x.available <= seen;
  const finite = Number.isFinite;
  const indices = ['沪深300','上证综指'];
  const index = val?.('rescueIndex',indices,indices[0]) || indices[0];
  const days = [1,5,20,60], evening = '有晚间报道依据';
  const clock = t => typeof t === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
  const validProof = e => {
    if (!iso(e.proofOn) || e.proofOn > until || e.proofOn > e.available ||
        (e.proofClock != null && !clock(e.proofClock)) ||
        e.clock !== (e.proofOn === e.day ? e.proofClock : null)) return false;
    if (e.role === '仅事件窗') return ['时间待核','此前已公开','盘前','盘中','午间休市'].includes(e.phase);
    if (e.sourceOn !== e.day || !clock(e.clock)) return false;
    if (e.role === evening) return e.phase === evening && e.clock > '15:00';
    return e.role === '盘中参照' && e.phase === '盘中' && e.clock >= '09:30' && e.clock < '15:00';
  };
  const pool = book.events.filter(e=>visible(e) && iso(e.day) && e.day <= last &&
    iso(e.sourceOn) && e.day <= e.sourceOn && e.sourceOn <= until && e.sourceOn <= e.available &&
    iso(e.prior) && e.prior < e.day && Array.isArray(e.windows) && validProof(e));
  if (!pool.length || new Set(pool.map(e=>e.day)).size !== pool.length) return false;
  const scope = ctx.policyGroup || val?.('fmPolicyGroup',['全部','主组','补充组'],'全部') || '全部';
  const group = pool.filter(e=>scope === '全部' || e.cohort === scope);
  if (!group.length) return false;
  // The parent can select a price-only day before its source is visible.
  // Do not silently highlight a different event in that case.
  const choices = (Array.isArray(data.stability) ? data.stability : group)
    .filter(e=>iso(e?.day) && e.day<=last && (scope==='全部' || e.cohort===scope))
    .map(e=>e.day).sort();
  const active = ctx.selectedEvent || val?.('rescueDate',choices,choices.at(-1)) || choices.at(-1);
  const selected = group.find(e=>e.day === active);
  const after = group.filter(e=>e.role === evening).reverse();
  const controls = group.filter(e=>e.role === '盘中参照');
  const names = new Map(pool.map(e=>[e.day,e.title]));
  const matured = (e,w) => visible(w) && iso(w.end) && w.end <= last && w.end > e.day &&
    w.end <= w.available && w.available >= e.available && days.includes(w.n);
  const points = new Map();
  for (const e of [...after,...controls]) {
    const byN = new Map();
    for (const w of e.windows) {
      if (!matured(e,w)) continue;
      const pair = w.values?.[index];
      if (!finite(pair?.eventPct) || !finite(pair.closePct) || !finite(e.dayPct?.[index]) ||
          !Array.isArray(w.overlaps) || byN.has(w.n)) return false;
      const replay = (1+e.dayPct[index]/100)*(1+pair.closePct/100);
      if (Math.abs(100*(replay-1)-pair.eventPct)>1e-6) return false;
      const crossed = w.overlaps.filter(d=>names.has(d) && d > e.day && d <= w.end);
      byN.set(w.n,{...pair,end:w.end,crossed});
    }
    points.set(e.day,byN);
  }

  const pct = x => (x >= .005 ? '+' : '')+format(Math.abs(x)<.005?0:x)+'%';
  const median = a => {
    const v = a.slice().sort((x,y)=>x-y), m = Math.floor(v.length/2);
    return v.length%2 ? v[m] : (v[m-1]+v[m])/2;
  };
  const root = el('section',null,body,'fap');
  const head = el('header',null,root,'fap-title');
  el('h3','稳市事件 · 两种收盘基准',head);
  el('span',index+' · '+scope+' '+group.length+' 件中 '+after.length+' 件'+evening,head);
  const note = text => el('p',text,root,'fap-note');
  const hosts = new Set(['www.cls.cn','m.cls.cn','www.news.cn','www.xinhuanet.com','www.xjhj.gov.cn',
    'www.mof.gov.cn','news.cctv.com','www.csrc.gov.cn','www.stcn.com','app.www.gov.cn',
    'finance.people.com.cn','finance.sina.com.cn']);
  function link(parent,label,href,title) {
    let url;
    try { url=new URL(href); } catch { return; }
    if (url.protocol!=='https:' || url.username || url.password || !hosts.has(url.host)) return;
    const a = el('a',label,parent);
    a.href=url.href;
    a.rel='noopener noreferrer';
    a.target='_blank';
    a.title=title;
    a.setAttribute('aria-label',label+' · '+title);
  }
  function source(parent,e,full=false) {
    const date = full || e.proofOn!==e.day ? e.proofOn+' ' : '';
    const stamp = date+(e.proofClock||'');
    link(parent,[e.publisher,stamp.trim()].filter(Boolean).join(' '),e.proofUrl,e.day+' · '+e.timing);
  }
  function evidence() {
    const ledger = el('details',null,root,'fap-evidence');
    el('summary','逐件核验时间与来源 · '+group.length+' 件 · 截至 '+until,ledger);
    el('p','标题日期为事件日，链接标注报道日期和北京时间，不保证首次发布时间。原事件页与报道不同的，分别列出。',ledger,'fap-note');
    for (const e of group.slice().reverse()) {
      const line = el('div',null,ledger,'fap-proof'+(e.day===active?' fap-active':''));
      const title = el('div',null,line,'fap-subject');
      el('b',e.day,title);
      el('span',e.title,title);
      const status = el('div',null,line,'fap-status');
      el('b',e.phase,status);
      el('small',e.role===evening?'纳入配对中位数':e.role,status);
      const detail = el('div',null,line,'fap-detail');
      const links = el('div',null,detail,'fap-stamp');
      source(links,e,true);
      if (e.url!==e.proofUrl) {
        const original = ['原事件页',e.sourceOn,e.sourceClock].filter(Boolean).join(' ');
        link(links,original,e.url,e.day+' · '+e.title);
      }
      el('span',e.timing,detail);
    }
  }
  if (selected?.role === '仅事件窗') {
    const first = selected.windows.find(w=>matured(selected,w) && w.n===1);
    const change = first?.values?.[index]?.eventPct;
    const original = finite(change)?first.end+' 较 T 前收盘 '+pct(change):'未到期';
    const info = note(selected.day+' · '+selected.phase+' · 仅事件窗 T+1：'+original+'。'+selected.timing);
    source(info,selected);
  }
  if (!after.length && !controls.length) {
    evidence();
    return true;
  }
  const subtitle = el('div',null,root,'fap-key');
  el('span','事件窗：T 前收盘起算',subtitle);
  el('b','剔除当日：T 收盘起算',subtitle);
  el('span','终点相同 · 交易日 · 截至 '+last,subtitle);
  const stats = new Map();
  for (const n of days) {
    const pairs = after.map(e=>points.get(e.day).get(n)).filter(Boolean);
    if (!pairs.length) continue;
    const mid = key=>median(pairs.map(p=>p[key]));
    stats.set(n,{eventPct:mid('eventPct'),closePct:mid('closePct'),count:pairs.length,
      others:pairs.filter(p=>p.crossed.length).length});
  }
  const scales = new Map(days.map(n=>[n,Math.max(.01,...[...points.values()].map(p=>p.get(n))
    .filter(Boolean).flatMap(p=>[Math.abs(p.closePct),Math.abs(p.eventPct)]))]));
  const table = el('div',null,root,'fap-table');
  table.setAttribute('role','table');
  table.setAttribute('aria-label',index+' 事件窗与收盘后累计涨跌幅');
  function row(cls) {
    const line = el('div',null,table,'fap-row '+cls);
    line.setAttribute('role','row');
    return line;
  }
  function cell(parent,cls,role='cell') {
    const node = el('div',null,parent,cls);
    node.setAttribute('role',role);
    return node;
  }
  const labels = row('fap-head');
  for (const label of ['事件及当日证据',...days.map(n=>'T+'+n)]) {
    cell(labels,'','columnheader').textContent=label;
  }
  function value(parent,x,n,second) {
    const number = el('div',null,parent,'fap-rate '+(second?'fap-new':'fap-old'));
    const bar = el('i',null,number,x<0?'fap-down':'fap-up');
    bar.style.width = 49*Math.abs(x)/scales.get(n)+'%';
    bar.setAttribute('aria-hidden','true');
    el('span',pct(x),number);
  }
  function draw(e) {
    const control = e?.role === '盘中参照';
    const line = row(!e?'fap-mid':(control?'fap-control ':'')+(e.day===active?'fap-selected':''));
    const first = cell(line,'fap-event','rowheader');
    if (!e) {
      el('b','晚间报道组 · 配对中位数',first);
      el('small','仅计同窗到期样本',first);
    } else {
      const stamp = el('div',null,first,'fap-stamp');
      el('b',e.day,stamp);
      source(stamp,e);
      el('span',e.title,first);
      if (control) el('small','盘中参照 · 不计中位数。'+e.timing,first);
      else {
        el('small',e.cohort+' · T 日 '+pct(e.dayPct[index]),first);
        if (e.day===active || e.proofUrl!==e.url) el('small',e.timing,first);
      }
    }
    const values = e?points.get(e.day):stats;
    for (const n of days) {
      const box = cell(line,'fap-box'), p = values.get(n);
      el('span','T+'+n,box,'fap-mobile');
      if (!p) {
        el('span',e?'未到期':'无到期样本',box,'fap-empty');
        continue;
      }
      value(box,p.eventPct,n,false);
      value(box,p.closePct,n,true);
      const tag = e?p.end:p.count+' 件';
      el('small',tag,box);
      box.setAttribute('aria-label','T+'+n+' · '+tag+' · 事件窗 '+pct(p.eventPct)+'，T 收盘起 '+pct(p.closePct));
      if (e) {
        box.title = e.prior+' / '+e.day+' 至 '+p.end;
        for (const d of p.crossed) {
          const flag = el('small','跨 '+d,box,'fap-cross');
          flag.title = names.get(d);
        }
      } else if (p.others) el('small',p.others+' 件跨事件',box,'fap-cross');
    }
  }
  if (after.length) draw(null);
  after.forEach(draw);
  controls.forEach(draw);
  note('上行含 T 日，下行剔除 T 日，均至 T+n 收盘。条长按列比较。晚间报道组仅有当晚报道依据，不保证首次发布时间。');
  note('按事后核验的事件回看。跨事件标记覆盖其他组；相邻窗口可能重叠，不能视为独立样本或政策效果。');
  evidence();
  return true;
};

;
/* Optional flowMarket adapter. The parent supplies its own view, ranked table and bond chart. */
(() => {
  'use strict';
  const SH = '上证综指', date = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const mark = n => n ? 'D+' + n : 'D';
  const colors = ['#213956','#58748d','#ac6029','#79548d','#087d70','#b2435d','#2089af'];
  const windows = {'年初至今':'ytd','120 交易日':'120','250 交易日':'250','500 交易日':'500'};

  function phase(b, id, end, width, label, frame) {
    const w = b.waves[id];
    if (!w) return null;
    const [top, low, drop, hits, track] = w, n = end - low, start = end - width + 1;
    if (!(0 <= start && start <= top && top < low && n >= 0 && end < b.days.length &&
        drop < 0 && drop > -100 && b.paths[track]?.length > n)) return null;
    const path = [];
    let bestRate = -Infinity, best, rebound;
    for (let i = 0; i <= n; ++i) {
      const value = b.paths[track][i];
      if (!Number.isFinite(value)) return null;
      rebound = value / b.scale;
      const rate = rebound * (100 + drop) / -drop;
      if (rate > bestRate) { bestRate = rate; best = b.days[low+i]; }
      path.push([b.days[low+i], rate]);
    }
    const points = frame != null && b.points?.[id];
    const [high, bottom] = points || [100, 100 + drop];
    const last = points ? b.closes?.[b.names.indexOf(label)]?.[frame] : bottom*(1+rebound/100);
    if (![high,bottom,last].every(x => Number.isFinite(x) && x > 0)) return null;
    const mid = (high+bottom)/2;
    return {label, start:b.days[start], end:b.days[end], peak:b.days[top], bottom:b.days[low],
      days:low-top, high, low:bottom, mid, last, drop, rebound, recovered:path.at(-1)[1], best, bestRate,
      gapPct:100*(mid/last-1), vsMidPct:100*(last/mid-1), zero:0, path,
      hits:hits.map(i => Number.isInteger(i) && i >= 0 && i <= n ? i : null)};
  }

  function at(b, day, name, mode, key, knownBy = null) {
    if (b?.schema !== 'market-paths/1' || b.scale !== 1e9 || !date(day) || day > b.asof ||
        (knownBy !== null && (!date(knownBy) || day > knownBy))) return null;
    const frame = b.frames.findIndex(([pos]) => b.days[pos] === day);
    if (frame < 0) return null;
    const [end, year, cells] = b.frames[frame];
    const lane = b.lanes.findIndex(([s,m,k]) => s === name && m === mode && k === String(key));
    const cell = b.cells[cells[lane]];
    if (!cell) return null;
    const [wave, stamp, links] = cell, available = b.stamps[stamp];
    if (!date(available) || available < day || available > b.observedOn ||
        (knownBy !== null && available > knownBy)) return null;
    const sessions = key === 'ytd' ? year : Number(key);
    const current = phase(b, wave, end, sessions, name, frame);
    if (!current) return null;
    const progress = current.path.length-1, samples = [], excluded = [];
    for (const [i, [ref, proof]] of links.entries()) {
      const [label, start, stop] = b.anchors[i];
      if (stop >= day) continue;
      const arrived = b.stamps[proof];
      if (knownBy !== null && (!date(arrived) || arrived > knownBy)) continue;
      if (ref < 0) {
        excluded.push({label, reason:b.reasons[-ref-1]});
        continue;
      }
      const target = b.waves[ref]?.[1] + progress;
      const p = phase(b, ref, target, sessions, label);
      if (!p || p.bottom < start || p.bottom > stop || stop >= current.peak || p.end >= current.peak ||
          samples.at(-1)?.end >= p.peak || !date(arrived) || arrived < p.end || arrived > b.observedOn) continue;
      samples.push({...p, available:available > arrived ? available : arrived});
    }
    return {current, through:day, progress, sessions, available, samples, excluded, retrospective:true};
  }

  function recent(ctx, v, book, days, day, name, mode, key, known) {
    const i = days.indexOf(day);
    if (i < 1) return;
    const strip = ctx.el('div', null, v.root, 'mp-days');
    let prior;
    for (const d of days.slice(Math.max(0,i-4),i+1)) {
      const row = at(book,d,name,mode,key,known), p = row?.current;
      const button = ctx.el('button', null, strip);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(d === day));
      button.disabled = !p;
      button.title = d + (p ? ' · 峰值 ' + p.peak + ' · 低点 ' + p.bottom : ' · 无可核截面');
      ctx.el('span', d.slice(5), button);
      ctx.el('strong', p ? v.pct(p.recovered) : '无截面', button);
      const change = prior && p && (prior.peak !== p.peak || prior.bottom !== p.bottom);
      ctx.el('small', p ? mark(row.progress) + (change ? ' · 换段' : '') : '不连算', button,
        change ? 'mp-shift' : '');
      button.onclick = () => { ctx.opts.mpDay = d; ctx.render(); };
      prior = p;
    }
  }

  function compare(v, group, name, mode, horizon) {
    const {current:p, progress:n, samples, excluded} = group;
    const values = samples.map(r => r.recovered).sort((a,b) => a-b), k = values.length;
    const mid = k ? (values[(k-1)>>1]+values[k>>1])/2 : null;
    const delta = p.recovered - mid;
    const status = p.recovered >= 100 ? '已收复峰值' : p.recovered >= 50 ? '已达半山腰' :
      p.hits[1] !== null ? '回落至中点以下' : '尚未回到半山腰';
    v.lead(name + ' · ' + p.end + ' 收盘 · ' + mark(n),
      '修复 ' + v.pct(p.recovered) + '，' + status, k
        ? k + ' 次同窗同进度修复中位数 ' + v.pct(mid) + '，本轮' +
          (Math.abs(delta) < .005 ? '与之持平。' : (delta > 0 ? '高出 ' : '低于中位数 ') +
            v.num(Math.abs(delta)) + ' 个百分点。')
        : '暂无合格同窗样本，不用其他指数或固定事件替代。');
    v.title(name + ' · 主跌浪后同进度修复', horizon + ' · ' + mode + ' · D 为低点交易日');
    const labels = p.path.map((_,i) => mark(i)), rows = [p,...samples];
    const draw = v.plot(name + ' 截至 ' + p.end + ' 的收盘修复路径');
    draw(labels, rows.map((r,i) => {
      const color = colors[i % colors.length];
      const extra = {lineStyle:{color, width:i ? 1.6 : 3}, z:i ? 2 : 6};
      if (!i) {
        extra.markLine = {silent:true, symbol:'none', label:{show:false}, data:[{yAxis:0},{yAxis:50}]};
        extra.markPoint = {silent:true, symbol:'circle', symbolSize:8, label:{show:false},
          data:[{coord:[mark(n),p.recovered]}]};
      }
      return [i ? r.label : '本轮',r.path.map(x => x[1]),color,extra];
    }), '%', {y:{min:x => Math.min(0,Math.floor(x.min)), max:x => Math.max(50,Math.ceil(x.max))}});
    const row = v.grid('主跌浪同窗比较',['阶段','峰值日 / 低点日','观察至','阶段跌幅',
      mark(n)+' 反弹',mark(n)+' 修复','回补25%','回补50%','回补100%','最高修复']);
    for (const r of rows) {
      row([r === p ? '本轮' : r.label,[r.peak,r.bottom],r.end,v.pct(r.drop),v.pct(r.rebound,true),
        [v.pct(r.recovered),null,'fm-blue'],...r.hits.map(t => t === null ? '未达' : mark(t)),
        [v.pct(r.bestRate),r.best]],r === p);
    }
    v.text('反弹以低点为基数；修复＝（收盘－低点）/（峰值－低点）。各段只看到 ' + mark(n) +
      '，回补日和最高修复同步截断。历史对照以同一指数的阶段低点为锚，向前取含终点的 ' +
      group.sessions + ' 个交易日重选峰谷，低点须不变。历史阶段事后识别，按时间顺序剔除重叠段，不是当时发布的信号。');
    if (excluded.length) v.text('未纳入：' + excluded.map(r => r.label+'：'+r.reason).join('；') + '。');
  }

  function flowPaths(ctx, {v, indices, recovery, comparison}) {
    const {data, select, asOf} = ctx, b = data.marketPaths, m = data.flowMarket;
    const cut = typeof ctx.knownBy === 'function' ? ctx.knownBy() : ctx.knownBy;
    const bound = cut === undefined ? asOf || null : cut;
    if (b?.schema !== 'market-paths/1' || b.asof !== data.asof || !b.frames?.length) {
      if (bound === null) return false;
      v.text('缺少可核对的同日回执档案，不引用后来识别的主跌段。');
      return true;
    }
    const days = b.frames.map(r => b.days[r[0]]).filter(d => d <= data.asof &&
      (!asOf || d <= asOf) && (bound === null || date(bound) && d <= bound));
    if (!days.length) {
      v.text('所选日期早于本期回看范围，不借用较晚截面。');
      return true;
    }
    const requested = ctx.opts?.mpDay || ctx.marketDay;
    const validDay = date(requested) && Number.isFinite(Date.parse(requested)) &&
      new Date(requested).toISOString().slice(0,10) === requested;
    const initial = !requested ? days.at(-1) : validDay ? days.findLast(d=>d<=requested) : null;
    const day = select('mpDay','观察收盘',[...days].reverse(),initial || '');
    if (!day) {
      v.text('观察日无可用收盘，请在可选范围内重新选择。');
      return true;
    }
    const known = !asOf && bound === null &&
      select('mpBasis','资料口径',['历史复算','当时可知'],'历史复算') === '当时可知' ? day : bound;
    const strict = known !== null;
    const caption = select('fmMode','峰谷口径',['日内高低','收盘'],'日内高低');
    const mode = caption === '收盘' ? 'close' : 'range';
    const choice = select('fmWindow','主跌窗口',Object.keys(windows),'250 交易日');
    const key = windows[choice], annual = key === 'ytd';
    const groups = new Map();
    for (const name of b.names) {
      const row = at(b,day,name,mode,key,known);
      if (row) groups.set(name,row);
    }
    const label = ctx.el('p',null,v.root,'mp-stamp');
    ctx.el('strong',day + ' 收盘',label);
    ctx.el('span',strict ? '当时可知 · 资料截止 '+known+' 日末' :
      '历史复算 · 含后来补录，非当时发布记录',label);
    if (requested && requested!==day) ctx.el('span','采用截止范围内最近收盘',label);
    if (!groups.size) {
      v.text(strict ? '截至 '+known+' 未收齐该观察日的完整截面。事后复算可核对补录，不以其他日期替代。' :
        '该窗口无完整行情或尚无跨交易日跌幅，不补零。');
      if (!strict && comparison && m?.comparison) comparison(v,m.comparison,day);
      return true;
    }
    const fixed = !strict && recovery && day === m?.through && groups.has(SH)
      ? (m.history?.[mode] || []).filter(p => p.bottom !== groups.get(SH).current.bottom &&
          p.peak < p.bottom && p.end < groups.get(SH).current.peak && p.path?.at(-1)?.[0] <= day) : [];
    const classic = fixed.length > 0 &&
      select('mpView','历史参照',['同窗同进度','上证固定事件'],'同窗同进度') === '上证固定事件';
    const name = classic ? SH :
      select('mpIndex','对照指数',[...groups.keys()],groups.has(SH) ? SH : groups.keys().next().value);
    const group = groups.get(name), rows = {};
    const horizon = annual ? choice + ' · ' + group.current.start + ' 起 · ' + group.sessions + ' 个交易日' : choice;
    if (group.available > day) ctx.el('span','本轮资料齐于 ' + group.available,label);
    recent(ctx,v,b,days,day,name,mode,key,known);
    if (classic) recovery(v,group.current,fixed,horizon,caption,null,select);
    else compare(v,group,name,caption,horizon);
    const summary = m?.through === day && !m.normalized && m.pointBasis === 'index' &&
      (annual ? m.ytd?.[mode] : m.windows?.[mode]?.[key]);
    let points = true;
    for (const [key,item] of groups) {
      const p = item.current, prior = summary?.[key];
      if (prior && prior.peak === p.peak && prior.bottom === p.bottom && prior.end === day &&
          Math.abs(prior.recovered-p.recovered) < 1e-5) rows[key] = prior;
      else {
        rows[key] = p;
        points = points && ctx.privateView && !!b.points;
      }
    }
    const ranked = {...v, grid(...args) {
      const row = v.grid(...args);
      return cells => row(cells,cells[0][0] === name);
    }};
    indices(ranked,rows,points,horizon,caption,day);
    const missing = b.names.filter(s => !groups.has(s));
    if (missing.length) v.text('无合格截面：' + missing.join('、') + '。');
    if (!strict && comparison && m?.comparison) comparison(v,m.comparison,day);
    return true;
  }

  flowPaths.at = at;
  window.flowPaths = flowPaths;
})();

;
/* Inside flowHolder, after the passive bridge: window.flowPassive?.(ctx,{host:root}). */
(() => {
  'use strict';
  const ok = Number.isFinite;
  const iso = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
  const period = d => d.slice(0,4) + (d.endsWith('06-30') ? ' 中报' : ' 年报');
  const ratio = (a,b) => ok(a) && b > 0 ? 100*a/b : null;

  function visible(book, asOf, knownBy) {
    if (!book || book.schema !== 'passive-scope/1' || !iso(book.asof) ||
        !iso(book.rosterAvailable) || !iso(book.observedOn) ||
        book.rosterDay > book.asof || book.rosterAvailable > book.observedOn) return [];
    const strict = knownBy !== null;
    const limit = asOf && asOf < book.asof ? asOf : book.asof;
    if (!iso(limit) || strict && (!iso(knownBy) || book.rosterAvailable > knownBy)) return [];
    const ready = d => iso(d) && d >= book.rosterAvailable && d <= book.observedOn && (!strict || d <= knownBy);
    return book.periods.filter(r => iso(r.period) && iso(r.reportedFrom) && r.period < r.reportedFrom &&
      r.reportedFrom <= limit && r.reportedFrom <= r.available && ready(r.available)).map(r => {
      const before = book.periods.find(p => p.period === r.previous);
      const adjacent = r.period.endsWith('12-31') ? r.period.slice(0,4)+'-06-30' :
        (Number(r.period.slice(0,4))-1)+'-12-31';
      const paired = !!before && r.previous === adjacent && ready(r.changeAvailable) &&
        r.changeAvailable >= r.available && r.changeAvailable >= before.available && ready(before.available);
      return {...r,paired};
    });
  }

  function flowPassive(ctx,{host=ctx.body}={}) {
    const {data,el,select,format,asOf,privateView} = ctx, book = data.flowPassive;
    const bound = typeof ctx.knownBy === 'function' ? ctx.knownBy() : ctx.knownBy;
    const known = bound === undefined ? asOf || null : bound;
    const root = el('section',null,host,'fps');
    root.id = 'passive-coverage';
    const top = el('div',null,root,'fps-head');
    el('h4','被动配置 · 固定宽基的样本覆盖',top);
    const note = s => el('p',s,root,'fps-note');
    const periods = data.asof === book?.asof ? visible(book,asOf,known) : [];
    if (!periods.length) {
      note(known !== null ? '截至所选日，持有人报告与 ETF 名录尚未同时核齐，不引用后来补录。' :
        '暂无可核的境内股票 ETF 名录与持有人报告交集。');
      return;
    }
    const value = (n,sign=false) => ok(n) ?
      (sign && n >= .005 ? '+' : '') + format(Math.abs(n)<.005 ? 0 : n) : '未披露';
    const pct = n => ok(n) ? value(n)+'%' : '未披露';
    const count = n => Number.isInteger(n) ? String(n) : '未披露';
    const tone = n => !ok(n) || Math.abs(n)<.005 ? '' : n>0 ? 'fps-pos' : 'fps-neg';
    const dates = periods.map(r => r.period).reverse();
    const selected = select('fpsPeriod','报告期',dates,dates[0],el('div',null,top,'etfb-controls'));
    const p = periods.find(r => r.period === selected);
    const keys = book.order.slice(0,3), [fixed,,,outside] = book.order;
    const amount = r => {
      const values = keys.map(k=>r.groups[k]?.valueYi);
      return values.every(ok) ? values.reduce((a,b)=>a+b,0) : null;
    };
    const a = p.groups[fixed], b = p.groups[outside];
    if (a && b) {
      const lead = el('div',null,root,'fps-lead');
      el('strong','固定宽基占只数 '+pct(ratio(a.count,p.eligible))+'，占机构持有市值 '+
        pct(ratio(a.valueYi,amount(p))),lead);
      if (p.paired && ok(a.changeYi) && ok(b.changeYi)) {
        el('span','份额变动折算：篮内 '+value(a.changeYi,true)+' 亿，篮外 '+value(b.changeYi,true)+' 亿',lead);
      } else el('span',p.status==='连续' ? '当前可知范围内无完整可比金额' : p.status+'，仅看结构',lead);
    } else note(period(p.period)+'：'+p.status+'，不跨缺口计算。');
    note((known !== null ? '截至 '+known+' 可核。' : '事后复算。')+'以 '+book.rosterDay+
      ' 存续名录和分类回看，仅纳入各期末已上市样本；不覆盖其后已退出者，存在存续偏差。');

    const legend = el('div',null,root,'fps-legend');
    el('b','机构持有市值构成',legend);
    keys.forEach((k,i)=>el('span',k,legend,'fps-key fps-g'+i));
    const timeline = el('div',null,root,'fps-timeline');
    const headers = el('div',null,timeline,'fps-line fps-label');
    ['报告期','三组占比','篮内市值占比','篮内只数占比'].forEach(s=>el('span',s,headers));
    for (const r of periods.filter(s=>s.period<=selected)) {
      const line = el('div',null,timeline,'fps-line'+(r===p?' fps-current':''));
      el('span',period(r.period),line);
      const total = amount(r), row = r.groups[fixed];
      if (!row || !(total>0)) {
        el('span',row?'未披露或样本受保护':r.status,line,'fps-missing');
        continue;
      }
      const bar = el('div',null,line,'fps-bar');
      const labels = keys.map((k,i)=>{
        const share = ratio(r.groups[k].valueYi,total);
        const part = el('i',null,bar,'fps-g'+i);
        part.style.width = share+'%';
        return k+' '+pct(share);
      });
      bar.title = labels.join('，');
      bar.setAttribute('role','img');
      bar.setAttribute('aria-label',bar.title);
      el('strong',pct(ratio(row.valueYi,total)),line);
      el('span',pct(ratio(row.count,r.eligible)),line);
    }
    if (!a || !b) return;

    function table(parent,caption,headings) {
      const scroll = el('div',null,parent,'fps-scroll');
      scroll.tabIndex = 0;
      const tab = el('table',null,scroll);
      tab.setAttribute('aria-label',caption);
      const head = el('tr',null,el('thead',null,tab));
      headings.forEach(k=>el('th',k,head).scope='col');
      const body = el('tbody',null,tab);
      return (cells,subtotal=false) => {
        const tr = el('tr',null,body,subtotal?'fps-total':'');
        cells.forEach((x,i)=>{
          const [text,cls] = Array.isArray(x) ? x : [x,''];
          const cell = el(i?'td':'th',text,tr,cls);
          if (!i) cell.scope='row';
        });
      };
    }
    const cols = ['分组','只数','机构市值(亿)'];
    if (p.paired) cols.push('折算变动(亿)','通过 / 同码','已折算','净值异常','折算缺证 / 冲突','本期独有 / 上期独有');
    const add = table(root,'分组持有市值及份额变动',cols);
    for (const key of book.order) {
      const r = p.groups[key], sub = key===outside;
      const cells = [sub?'篮外小计':key,count(r.count),value(r.valueYi)];
      if (p.paired) cells.push([value(r.changeYi,true),tone(r.changeYi)],count(r.passed)+' / '+count(r.same),
        count(r.adjusted),count(r.navOutlier),count(r.noSplitProof)+' / '+count(r.splitConflict),
        count(r.onlyNow)+' / '+count(r.onlyPrior));
      add(cells,sub);
    }
    note(p.period+' · 被动股票基金名录 '+p.universe+' 只，份额或净值不完整 '+p.incomplete+
      ' 只；完整 '+p.complete+' 只中，非境内股票 ETF 名录交集 '+p.unmapped+' 只、尚未上市或上市日缺失 '+
      p.notListed+' 只，纳入 '+p.eligible+' 只。固定篮优先，篮外仅单一规模指数标签单列；行业主题等含策略、风格和其余样本。'+
      '纳入样本中分类缺失或重叠 '+p.unclearStyle+' 只。');
    note('机构市值＝机构份额 × '+p.tradeDay+' 单位净值。篮外小计是后两组之和，不与三组重复相加。'+
      (p.paired ? '与 '+p.previous+' 同码初筛：（期末份额－上期份额 × 期间折算因子）× 期末单位净值。'+
       '折算证据缺失、冲突或调整后净值比不在 0.50 至 2.00 倍内均剔除。' : '')+
      '仅衡量样本代表性，不等同逐日对账、实际成本或净流入。'+
      ' 资料齐于 '+(p.paired?p.changeAvailable:p.available)+'。');
    if (privateView && data.audience==='local' && p.paired) {
      const issues = (book.issues||[]).filter(r=>r.period===selected);
      if (issues.length) {
        const box = el('details',null,root,'fps-issues');
        el('summary','本机复核 · '+issues.length+' 只未通过初筛',box);
        const row = table(box,'未通过初筛明细',['代码','分组','原因','上期净值','本期净值','折算因子','调整后净值比']);
        const reasons = {navOutlier:'净值异常',noSplitProof:'折算缺证',splitConflict:'折算冲突'};
        issues.forEach(r=>row([r.code,r.group,reasons[r.reason],value(r.priorNav),value(r.nav),
          value(r.factor),value(r.multiple)]));
      }
    }
  }
  window.flowPassive = flowPassive;
})();

;
'use strict';

// After flowNamed in #institutionCost: window.flowSubscriber(ctx, {heading, bookmark}).
window.flowSubscriber = function(ctx, {heading, bookmark, period} = {}) {
  const {data, el, body, asOf, knownBy, select, table} = ctx;
  const q = data?.flowSubscriber;
  const local = ctx.privateView && data?.audience === 'local';
  const iso = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
  if (q?.schema !== 'large-subscriber/1' || q.asof !== data.asof || !q.retrospective ||
      ![q.asof, q.observedOn].every(iso) || q.asof > q.observedOn ||
      [asOf, knownBy].some(d => d != null && !iso(d)) || !Array.isArray(q.panels) ||
      (!local && 'filings' in q) || (local && !Array.isArray(q.filings))) return false;

  const reasons = {
    feeder:'联接另列', sameAmount:'同量排除', category:'类别待核', incomplete:'份额不全',
    balance:'份额不平', ratio:'占比不符', interval:'区间待核', duplicate:'序号冲突',
    bounds:'超基金总量', accepted:'入组'
  };
  const fields = ['openingYi','issuedYi','redeemedYi','closingYi','netYi','weightPct'];
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const ok = p => {
    if (!p || ![p.period,p.knownFrom,p.available].every(iso) ||
        p.period > p.knownFrom || p.knownFrom > q.asof || p.available < p.knownFrom ||
        p.available < '2026-12-25' || p.available > q.observedOn ||
        ![p.reports,p.tables,p.explicitNone,p.unlocated,p.unread,p.rows,p.entries,p.products].every(count) ||
        p.tables+p.explicitNone+p.unlocated+p.unread !== p.reports ||
        p.products > p.entries || p.products > p.tables ||
        !Object.keys(reasons).every(k => count(p.reasons?.[k])) ||
        Object.keys(reasons).reduce((a,k)=>a+p.reasons[k],0) !== p.rows ||
        p.reasons.accepted !== p.entries) return false;
    const m = p.metrics;
    if (!p.entries || (!local && p.products < 3)) return m === null && p.masked === !!p.entries;
    return !!m && p.masked === false && fields.every(k => Number.isFinite(m[k]) &&
      (k === 'netYi' || m[k] >= 0)) && m.weightPct <= 100 &&
      Math.abs(m.netYi-m.issuedYi+m.redeemedYi) < 1e-7 &&
      Math.abs(m.openingYi+m.netYi-m.closingYi) < 1e-7;
  };
  if (!q.panels.every((p,i) => ok(p) && (!i || q.panels[i-1].period < p.period))) return false;
  const cut = knownBy || asOf || q.observedOn;
  const visible = q.panels.filter(p => p.knownFrom <= (asOf || q.asof) && p.available <= cut);
  if (!visible.length) return false;
  const dates = visible.map(p => p.period);
  const title = '大额匿名机构申赎与集中度';
  const head = heading?.('05B',title,'宽基 ETF · 期间持有比例曾达 20%');
  const root = el('section',null,body,'fsub');
  if (!head) el('h4',title,root);
  (head || root).id = 'large-subscriber';
  bookmark?.(head || root,'大额申赎');
  const tools = el('div',null,root,'etfb-controls fsub-tools');
  const preferred = dates.includes(period) ? period : dates.at(-1);
  const pick = select?.('subscriberPeriod','报告期',dates,preferred,tools) || preferred;
  const focus = visible.find(p => p.period === pick) || visible.at(-1);
  const hist = visible.filter(p => p.period <= focus.period);
  el('span','全组披露可知 '+focus.knownFrom+' · 本机可用 '+focus.available,tools);
  const fmt = n => Number.isFinite(n) ? n.toLocaleString('zh-CN',
    {minimumFractionDigits:2,maximumFractionDigits:2}) : '未披露';
  const caption = el('div',null,root,'fsub-caption');
  el('b','申赎与持有 · 亿份',caption);
  el('span','年报为全年，中报为上半年。样本随期变化，不能累加。',caption);
  const grid = el('div',null,root,'fsub-grid');
  grid.setAttribute('role','table');
  grid.setAttribute('aria-label','大额匿名机构分期申赎与期末集中度');
  const intro = el('div',null,grid,'fsub-line fsub-head');
  intro.setAttribute('role','row');
  const titles = ['报告期 · 入组','申购','赎回','净申购','期末持有','期末集中度'];
  for (const t of titles) el('b',t,intro).setAttribute('role','columnheader');
  const max = Math.max(0.01,...hist.flatMap(p => p.metrics ?
    [p.metrics.issuedYi,p.metrics.redeemedYi] : []));
  for (const p of hist) {
    const row = el('div',null,grid,'fsub-line'+(p===focus?' fsub-current':''));
    row.setAttribute('role','row');
    const label = el('div',null,row,'fsub-label');
    label.setAttribute('role','rowheader');
    el('b',p.period.slice(0,4)+(p.span === 'annual'?' 年报':' 中报'),label);
    el('small',p.products+' 只 / '+p.entries+' 条',label);
    const m = p.metrics;
    if (!m) {
      const text = p.masked ? '不足 3 只 ETF，份额和比例不公开' : '无可核全项，未作零值';
      const gap = el('span',text,row,'fsub-gap');
      gap.setAttribute('role','cell');
      gap.setAttribute('aria-colspan','5');
      continue;
    }
    function measure(j, value, cls, scale) {
      const cell = el('div',null,row,'fsub-cell '+cls);
      cell.setAttribute('role','cell');
      cell.setAttribute('data-label',titles[j]);
      el('b',(j===3 && value>0?'+':'')+fmt(value)+(j===5?'%':''),cell);
      if (scale) {
        const track = el('span',null,cell,'fsub-track');
        track.setAttribute('aria-hidden','true');
        el('i',null,track).style.width = (100*value/scale)+'%';
      }
    }
    measure(1,m.issuedYi,'fsub-in',max);
    measure(2,m.redeemedYi,'fsub-out',max);
    measure(3,m.netYi,m.netYi>0?'fsub-plus':m.netYi<0?'fsub-minus':'');
    measure(4,m.closingYi,'');
    measure(5,m.weightPct,'fsub-ratio',100);
  }
  const summary = el('div',null,root,'fsub-summary');
  const m = focus.metrics;
  if (m) {
    el('b','期初 '+fmt(m.openingYi)+' + 申购 '+fmt(m.issuedYi)+' − 赎回 '+fmt(m.redeemedYi)+
      ' = 期末 '+fmt(m.closingYi)+' 亿份',summary);
  }
  const missing = Object.entries(reasons).filter(([k]) => k!=='accepted' && focus.reasons[k])
    .map(([k,label]) => label+' '+focus.reasons[k]+' 条');
  const gap = focus.period === '2024-12-31' && focus.reports === 19 ?
    '固定样本另有 1 份未在官方目录找到，不计入以下 19 份。' : '';
  if (gap) el('span',gap,summary);
  el('span',focus.period+' · '+focus.reports+' 份定报：列出清单 '+
    focus.tables+' 份，明确无 '+focus.explicitNone+' 份，未定位 '+focus.unlocated+' 份，表格待核 '+
    focus.unread+' 份。',summary);
  el('span','共核 '+focus.rows+' 行，入组 '+focus.entries+' 条'+
    (missing.length?'；'+missing.join('，'):'')+'。',summary);
  el('p','期末集中度 = 入组机构期末份额 ÷ 对应 ETF 期末总份额（基金去重）。期间曾达 20%，期末可低于 20%。'+
    '只认本行明示机构、四项齐全且勾稽通过的记录；联接和同量项剔除，不推定身份。',root,'fsub-note');
  el('p','固定宽基样本回溯。申赎是披露份额，不是成交金额、持仓成本或收益；不与具名持仓、FOF 相加。',root,'fsub-note');
  if (!local || !table) return true;
  const docs = q.filings.filter(f => f.period === focus.period);
  const stamp = t => typeof t === 'string' && iso(t.slice(0,10)) ? t.slice(0,10) : null;
  if (docs.length !== focus.reports || docs.some(f => !stamp(f.knownAt) ||
      f.knownAt.slice(0,10)>focus.knownFrom || !stamp(f.localAt) || !stamp(f.receivedAt) ||
      f.localAt.slice(0,10)>focus.available || f.receivedAt.slice(0,10)>focus.available ||
      !iso(f.rosterDay) || f.rosterDay>focus.available || !Array.isArray(f.checks))) return true;
  const details = el('details',null,root,'fsub-detail');
  el('summary','本机复验 · '+focus.period+' · '+docs.length+' 份定报',details);
  const content = el('div',null,details);
  const statuses = {none:'明示无',unlocated:'未定位',unread:'表格待核',table:'已列表'};
  let drawn = false;
  details.ontoggle = () => {
    if (!details.open || drawn) return;
    drawn = true;
    const rows = docs.flatMap(f => f.checks.map(r => [f,r]));
    const page = ref => ref ? 'P'+ref.pdf+(ref.printed?' / 印'+ref.printed:'') : '未定位';
    const refs = r => r.refs.map(ref => page(ref)+' · y '+ref.y.map(fmt).join('~')).join('；');
    const picked = rows.filter(([,r]) => r.reason==='accepted');
    if (picked.length) table('入组明细 · 份，占比为 %',
      ['ETF','表内序号','期初','申购','赎回','期末','基金期末总份额','原占比','复算占比','期末达 20%','页码与纵坐标'],
      picked.map(([f,r]) => [f.code,String(r.seq),r.opening,r.issued,r.redeemed,r.closing,f.total,
        fmt(Number(r.pctText.replace(/%$/,''))),fmt(100*r.closing/f.total),r.atLeast20?'是':'否',refs(r)]),content);
    const gaps = rows.filter(([,r]) => r.reason!=='accepted');
    if (gaps.length) table('未入组 · 同量仅作排除，不确认身份',
      ['ETF','表内序号','原因','页码与纵坐标'],
      gaps.map(([f,r]) => [f.code,String(r.seq),reasons[r.reason],refs(r)]),content);
    table('定报覆盖与原件定位',
      ['ETF','章节','章节页','公开可知','本机收件（北京）','SHA-256'],
      docs.map(f => [f.code,statuses[f.status],page(f.header),stamp(f.knownAt),
        f.receivedAt.slice(0,19).replace('T',' '),f.sha256]),content);
  };
  return true;
};

;
/* After flow-fof's metrics: window.flowFofAttribution?.(ctx, {period:d}).
   No extra chart or file loads. Seven rows per render; amounts arrive in cents. */
(() => {
  'use strict';
  const bands = [
    ['active','主动权益（核心）','普通股票＋偏股混合'],
    ['activeWide','主动权益（扩展）','核心＋灵活配置、股债平衡'],
    ['passive','被动权益','固定篮子 ETF'],
    ['passiveWide','全被动股指','含篮子外及场外，不含增强'],
    ['bond','二级债基','机构模型固收口径'],
    ['plus','固收＋','二级债基＋偏债混合'],
    ['wide','宽口径敏感性','再含一级债、可转债']
  ];
  const iso = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
  const labels = {quarter:'上季',half:'半年前',year:'上年同期'};
  const titles = {reported:'披露单位估值',nav:'两端净值核准'};
  const finite = Number.isFinite;
  const sign = v => v >= 5e7 ? ' ffa-up' : v <= -5e7 ? ' ffa-down' : '';
  const quarter = d => d.slice(0,4)+' 年 '+(+d.slice(5,7)/3)+' 季度';
  window.flowFofAttribution = function(ctx, {period,host,onWindow}={}) {
    const {data,el,body,select,asOf,knownBy,privateView,format}=ctx;
    const src=data?.flowFofAttribution;
    if (src?.schema!=='fof-attribution/1' || src.asof!==data.asof ||
        !iso(src.asof) || !iso(src.observedOn) || !Array.isArray(src.periods) ||
        !(src.private===false || (src.private===true && privateView && data.audience==='local'))) return false;
    const end=asOf??src.asof, cut=knownBy??asOf??src.observedOn;
    if (!iso(end) || !iso(cut)) return false;
    const known=d=>iso(d) && d<=cut && d<=src.observedOn;
    const history=src.periods.filter(p=>iso(p?.period) && p.period<=end && p.period<=src.asof &&
      known(p.available) && p.period<p.available && p.rows && p.windows);
    if (!history.length || (period && !history.some(p=>p.period===period))) return false;

    const root=el('section',null,host||body,'ffa-panel');
    root.setAttribute('aria-label','公募 FOF 配置穿透与市值拆分');
    const bar=el('div',null,root,'etfb-controls ffa-tools');
    el('strong','公募 FOF　市值变化来自哪里？',bar);
    const days=history.map(p=>p.period);
    const d=period||select('fofPeriod','FOF 报告期',days,days.at(-1),bar);
    const p=history.find(v=>v.period===d);
    const options=Object.keys(labels).filter(k=>{
      const w=p.windows[k], prev=history.find(o=>o.period===w?.start);
      if(!prev||!known(w.available)||w.available<prev.available||w.available<p.available)return false;
      const months=(+d.slice(0,4)-prev.period.slice(0,4))*12+(+d.slice(5,7)-prev.period.slice(5,7));
      return months==={quarter:3,half:6,year:12}[k] && Number.isInteger(w.common) &&
        w.common>=(src.private?1:3) && w.common<=Math.min(prev.books,p.books) && w.rows;
    });
    const pick=(field,title,keys,names,def)=>{
      if (keys.length<2) return keys[0];
      const chosen=select(field,title,keys.map(k=>names[k]),names[def],bar);
      return keys.find(k=>names[k]===chosen);
    };
    const horizon=pick('ffaWindow','对比',options,labels,options[0]);
    const w=p.windows[horizon], prev=history.find(o=>o.period===w?.start);
    const action=w && known(w.actionAt) && w.actionAt>=w.available;
    const nav=action && known(w.navAt) && w.navAt>=w.actionAt;
    const basis=nav ? pick('ffaBasis','依据',['reported','nav'],titles,'nav') : 'reported';
    const stamp=nav && basis==='nav' ? w.navAt : action ? w.actionAt : w?.available||p.available;
    if(w)onWindow?.({horizon,start:w.start,available:w.available,common:w.common,books:p.books,priorBooks:prev.books,action});
    const yi=(v,delta=false)=>!finite(v)?'—':
      (delta && v>=5e7?'+':'')+format(Math.abs(v)<5e7?0:v/1e10);
    const pct=(a,b)=>finite(a)&&b>0?format(100*a/b)+'%':'—';
    const minimum=src.private?1:3;
    const validBand=(period,r)=>Number.isSafeInteger(r?.value)&&r.value>0&&r.value<=period.top&&
      Number.isInteger(r.books)&&r.books>=minimum&&r.books<=period.books&&r.books<=r.legs;
    const rows=bands.map(([k,name,desc])=>{
      const r=validBand(p,p.rows[k])?p.rows[k]:null;
      const raw=w?.rows[k],old=prev?.rows[k];
      const match=r&&raw&&validBand(prev,old)&&[raw.before,raw.after,raw.oldLegs,raw.newLegs].every(Number.isSafeInteger)&&
        raw.before>0&&raw.before<=old.value&&raw.after>0&&raw.after<=r.value&&
        raw.oldLegs>=minimum&&raw.oldLegs<=old.legs&&raw.newLegs>=minimum&&raw.newLegs<=r.legs?raw:null;
      const carry=match?.carry;
      const part=action ? carry?.[basis] : null;
      return {k,name,desc,r,match,carry,part};
    });
    const score=x=>Math.abs(x.part.quantity)+Math.abs(x.part.valuation);
    const usable=rows.filter(x=>x.part && ['active','passive','bond'].includes(x.k));
    const flip=x=>x.part.quantity*(x.part.after-x.part.before)<0 &&
      Math.min(Math.abs(x.part.quantity),Math.abs(x.part.after-x.part.before))>=5e7;
    const lead=usable.sort((a,b)=>Number(flip(b))-Number(flip(a)) || score(b)-score(a))[0];
    const signal=el('div',null,root,'ffa-signal');
    if (lead) {
      const {name,part:t}=lead;
      el('b',name+' · '+t.pairs+' 组可拆',signal);
      const change=lead.match.after-lead.match.before, explained=t.after-t.before;
      el('span','同批市值变化 '+yi(change,true)+' 亿元，其中可拆部分 '+yi(explained,true)+
        ' 亿元（份额项 '+yi(t.quantity,true)+'，估值项 '+yi(t.valuation,true)+'），其余变化 '+
        yi(change-explained,true)+' 亿元。'+(flip(lead)?'可拆部分的份额与市值方向相反。':''),signal);
    } else {
      el('b',quarter(d),signal);
      el('span',!w?'没有可比的已核前期，仅列当期可见配置。':!action?
        '尚无可用折算名录，份额与估值暂不拆分。':'当前口径缺少可展示的核心分类配对。',signal);
    }
    const line=text=>el('p',text,root,'ffa-note');
    line((w?w.start+' 至 ':'')+d+'　'+p.books+' 只组合'+(w?'，同批 '+w.common+' 只':'')+
      '　金额：亿元'+(action?'　'+titles[basis]:'')+'　核验：'+stamp);

    // Compare the same two endpoint cohorts, not all visible or matched NAV legs.
    const core=rows.find(r=>r.k==='active').match,wide=rows.find(r=>r.k==='activeWide').match;
    if(core&&wide){
      const start=wide.before-core.before,end=wide.after-core.after;
      const extra=(amount,legs)=>amount===0?legs===0:amount>0&&legs>=minimum;
      if(extra(start,wide.oldLegs-core.oldLegs)&&extra(end,wide.newLegs-core.newLegs)){
        const a=core.after-core.before,b=wide.after-wide.before;
        const opposite=a*b<0&&Math.min(Math.abs(a),Math.abs(b))>=5e7;
        const band=el('div',null,root,'ffa-note ffa-scope');
        band.style.cssText='display:flex;flex-wrap:wrap;gap:3px 12px';
        el('span',(opposite?'同批方向相反':'同批变化')+'：核心 '+yi(a,true)+'，扩展 '+yi(b,true)+' 亿元',band);
        el('b','差额（扩展－核心）'+yi(end-start,true)+' 亿元',band,sign(end-start));
        el('span','灵活配置＋股债平衡：'+yi(start)+' 亿 → '+yi(end)+' 亿',band);
      }
    }

    const cols=['投向／嵌套范围','全部可见','同批期初','同批期末','同批变化','可拆／两端','已拆变化','份额项','估值项','其余变化'];
    const grid=el('div',null,root,'ffa-grid'+(!w?' ffa-first':''));
    grid.setAttribute('role','table');
    grid.setAttribute('aria-label','公募 FOF 前十配置及两端可见持仓拆分，亿元');
    const row=cls=>{
      const u=el('div',null,grid,'ffa-row '+cls);
      u.setAttribute('role','row');
      return u;
    };
    const cell=(parent,i,text,cls='')=>{
      const v=el('div',null,parent,'ffa-cell '+cls);
      v.dataset.label=cols[i];
      v.setAttribute('role',parent.classList.contains('ffa-head')?'columnheader':i?'cell':'rowheader');
      el('b',text,v);
      return v;
    };
    const header=row('ffa-head');
    cols.slice(0,w?cols.length:2).forEach((text,i)=>cell(header,i,text));
    const cap=Math.max(1,...rows.flatMap(x=>[Math.abs(x.part?.quantity||0),Math.abs(x.part?.valuation||0)]));
    for (const {k,name,desc,r,match:m,carry:c,part:t} of rows) {
      const tr=row(['active','passive','bond'].includes(k)?'ffa-main':'ffa-extra');
      el('small',desc,cell(tr,0,name));
      el('small',r?r.books+' 只 · '+pct(r.value,p.top):'缺样本',cell(tr,1,yi(r?.value)));
      if (!w) continue;
      cell(tr,2,yi(m?.before));
      cell(tr,3,yi(m?.after));
      const delta=m?m.after-m.before:null;
      cell(tr,4,yi(delta,true),sign(delta));
      const g=action && c?.gaps;
      const rejected=g && basis==='nav' && g.mismatch===c.pairs;
      const coverage=cell(tr,5,(t?t.pairs:rejected?'0':'—')+' / '+(c?c.pairs:'—'));
      const reason=!action?'缺折算':!c?'样本不足':rejected?'核价不符':
        g?.noSplit===c.pairs?'缺折算':basis==='nav' && g?.noMark===c.pairs?'缺净值':'缺证或小样本';
      el('small',t?'覆盖 '+pct(t.after,m.after):reason,coverage);
      const explained=t?t.after-t.before:null;
      cell(tr,6,yi(explained,true),'ffa-sum '+sign(explained));
      for (const [j,v] of [[7,t?.quantity],[8,t?.valuation]]) {
        const barCell=cell(tr,j,yi(v,true),'ffa-effect'+sign(v));
        if (finite(v)) barCell.style.setProperty('--ffa-width',Math.abs(v)/cap*50+'%');
      }
      cell(tr,9,t?yi(delta-explained,true):'—','ffa-remaining');
    }
    if(w)line('同批变化＝已拆变化＋其余变化。已拆变化＝份额项＋估值项。其余包括进出前十、分类调整与两端在榜但无法拆分的持仓，按未取整金额计算。');
    line('全部可见占比以当季全部前十市值为分母。可拆覆盖＝可拆期末额／同批该类期末额。'+
      '同色组上下套嵌，不能相加；仅穿透一层，不与机构总体、具名或联接持仓重复合计。');
    line('份额项不是净买入，可能含分红再投；现金分红不可辨，除息留在估值项。两项只解释可拆部分，不是含息回报。');

    const details=el('details',null,root,'ffa-check');
    el('summary',w?'前十进出、样本变化与核验缺口':'覆盖边界与披露口径',details);
    const info=s=>el('p',s,details,'ffa-note');
    info('前十含并列，按 FOF 合同合并，底层按份额代码。'+yi(p.top)+'／'+yi(p.funds)+
      ' 亿元基金投资可见，其中未识别 '+yi(p.unmapped)+' 亿元。固定篮子按本版名录回溯，不是全市场。'+
      (src.private?'':'公开金额至少覆盖 3 只组合。')+'横线表示缺样本、缺证据或未达到门槛。');
    if (!w) return true;
    info('同批变化＝可拆两项之和＋两端未拆＋前十及分类边界；再加样本进出得到全样本变化。'+
      '进出含换份额，不代表清仓或建仓。各项先按分计算，展示四舍五入。');
    info('份额项＝（期末份额－折算后期初份额）×期末单位估值，估值项为可拆市值差扣除份额项。'+
      '披露单位估值按该笔市值与份额计算，不是成交价。净值核准要求两端独立单位净值乘份额均与披露市值逐分一致。'+
      (nav?'两种范围不可累加。':'本窗口缺可知的双端净值对照，未跨日补值。'));
    for (const {k,name,r,match:m,carry:c,part:t} of rows) {
      if (!m) { info(name+'：同批两端样本不足。'); continue; }
      const delta=m.after-m.before, sample=r.value-prev.rows[k].value-delta;
      const msgs=['样本进出 '+yi(sample,true)];
      if (c) {
        msgs.push('前十及分类边界 '+yi(delta-c.after+c.before,true));
        if (t) msgs.push('两端未拆 '+yi(c.after-c.before-t.after+t.before,true),'折算 '+t.adjusted+' 组');
        else msgs.push('两端未拆 '+yi(c.after-c.before,true));
        if (action && c.gaps) {
          const g=c.gaps;
          const gaps=[['身份变化',g.identity],['缺折算',g.noSplit],['舍入歧义',g.rounding]];
          if (basis==='nav') gaps.push(['缺净值',g.noMark],['核价不符',g.mismatch]);
          gaps.forEach(([label,v])=>{if(v)msgs.push(label+' '+v+' 组')});
        }
      } else msgs.push('两端样本不足，不推定进出');
      info(name+'：'+msgs.join('，')+'。');
    }
    return true;
  };
})();

;
/* Immediately after flowNamed: window.flowInsurance?.(ctx,{heading,bookmark}). */
(() => {
'use strict';
const valid=d=>typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
const methods={end:'期末净值',mean:'区间日均',low:'区间最低',high:'区间最高'};
const finite=Number.isFinite;
const tone=n=>n>=.005?' ins-up':n<=-.005?' ins-down':'';
const gap=(value,base)=>finite(value)&&base>0?100*(value/base-1):null;

// Local series stores [shares, AUM, net subscriptions] in 100 millions,
// rounded to five decimals. Never treat a split as unchanged units.
function contributions(data,a){
  const flow=window.FLOW,book=flow?.activeETFDetail,named=data.flowNamed;
  const opening=data.activeOpening,receipts=data.receiptDays;
  const positive=v=>finite(v)&&v>0;
  const known=(day,at)=>valid(at)&&day<=at&&at<=a.available;
  if(flow?.asof!==data.asof||named?.asof!==data.asof||receipts?.asof!==data.asof||
     !book?.series||!Array.isArray(flow.activeETF?.daily)||!Array.isArray(named.reports)||
     !Array.isArray(named.rows)||!Array.isArray(a.detail)||a.detail.length!==a.funds||a.funds<2||
     !positive(a.face)||!positive(a.initial)||opening?.listed!==a.listed||
     opening.day!==a.path[0][0]||opening.day>=a.listed||!known(opening.day,receipts.active?.[opening.day]))return;
  const dates=flow.activeETF.daily.map(r=>r[0]).filter(d=>d>=a.listed&&d<=a.through);
  if(dates[0]!==a.listed||dates.length!==a.path.length-1||dates.some((d,i)=>
    d!==a.path[i+1][0]||!known(d,receipts.active[d])))return;
  const lots=[],codes=new Set();
  const seats=named.rows.filter(r=>r.period===a.period&&r.strategy==='主动ETF'&&r.kind==='保险');
  if(seats.length!==a.seats||!seats.every(r=>positive(r.shares)&&known(a.published,r.available)))return;
  for(const row of a.detail){
    if(!row||typeof row.code!=='string'||!row.code)return;
    const {code,shares,nav}=row;
    const reports=named.reports.filter(r=>r.code===code&&r.period===a.period&&r.strategy==='主动ETF');
    const r=reports[0],initial=opening.products?.[code];
    if(reports.length!==1||codes.has(code)||!positive(shares)||!positive(nav)||!positive(initial)||
       !positive(r.total)||shares>r.total||nav!==r.nav||r.tradeDay!==a.period||r.announced!==a.published||
       !known(r.announced,r.available)||book.names?.[code]?.[1]!==a.listed||
       seats.filter(s=>s.code===code).reduce((v,s)=>v+s.shares,0)!==shares)return;
    codes.add(code);
    lots.push({code,held:shares/1e8,base:shares*nav/1e8,prev:r.total/1e8,open:initial*shares/r.total});
  }
  const sum=(key,rows=lots)=>rows.reduce((v,r)=>v+r[key],0);
  if(Math.abs(sum('held')-a.face)>1e-9||Math.abs(sum('base')-a.initial)>1e-9||
     Math.abs(sum('open')-a.path[0][1])>1e-8)return;
  const eps=.00000501;
  for(const [d,total] of a.path.slice(1)){
    for(const lot of lots){
      const row=book.series[d]?.[lot.code];
      if(!Array.isArray(row))return;
      const [units,amount,net]=row;
      if(!positive(units)||!positive(amount)||!finite(net)||units<=eps||amount<=eps||lot.held>units+eps)return;
      const low=(amount-eps)/(units+eps),high=(amount+eps)/(units-eps);
      // Net must reconcile to the unadjusted change, within the export's rounding interval.
      const delta=units-lot.prev;
      if(net<Math.min(delta*low,delta*high)-eps*(1+2*high)||
         net>Math.max(delta*low,delta*high)+eps*(1+2*high))return;
      lot.prev=units;
      lot.low=lot.held*low;
      lot.high=lot.held*high;
      lot.value=lot.held*amount/units;
    }
    if(!positive(total)||total<sum('low')-1e-9||total>sum('high')+1e-9)return;
  }
  lots.sort((x,y)=>y.base-x.base);
  const first=lots[0],rest=lots.slice(1),base=sum('base',rest);
  if(first.base===rest[0].base||!positive(base))return;
  const stable=(lo,hi)=>finite(lo)&&finite(hi)&&Math.round(lo*100)===Math.round(hi*100);
  for(const r of lots){
    const effect=value=>100*(value-r.base)/a.initial;
    if(!stable(effect(r.low),effect(r.high))||r.low<=r.base&&r.high>=r.base)return;
    r.effect=effect(r.value);
  }
  if(!stable(gap(sum('low',rest),base),gap(sum('high',rest),base)))return;
  return {lots,weight:100*first.base/a.initial,excluding:gap(sum('value',rest),base)};
}

window.flowInsurance=function(ctx,{heading,bookmark,empty}={}){
  const {data,body,el,format,select,chart,asOf,knownBy,privateView}=ctx;
  const title='保险持有 ETF · 成本情景';
  const header=meta=>{
    const head=heading?.('05A',title,meta);
    if(head){head.id='insurance-scenarios';bookmark?.(head,'保险情景')}
    return head;
  };
  const unavailable=()=>{if(empty)header(empty);return false};
  const src=data?.flowInsurance, local=privateView && data.audience==='local';
  if(src?.schema!=='insurance/1'||src.asof!==data.asof||!valid(src.asof)||!valid(src.observedOn)||
     src.asof>src.observedOn||!(src.private===false||local&&src.private===true))return unavailable();
  const revised=ctx.revised===true&&knownBy===null;
  const end=asOf&&asOf<src.asof?asOf:src.asof, cut=revised?src.observedOn:knownBy??asOf??src.observedOn;
  if((asOf!=null&&!valid(asOf))||!valid(end)||!valid(cut))return unavailable();
  const known=(r,d)=>r&&valid(r.available)&&valid(d)&&d<=end&&d<=src.asof&&
      d<=r.available&&r.available<=cut&&r.available<=src.observedOn;
  // The review stamp can be late, but each underlying filing must already be published.
  const published=(period,available)=>{
    if(!revised&&available<=end)return true;
    const book=data.flowNamed;
    if(book?.asof!==src.asof||!Array.isArray(book.cohorts))return false;
    const rows=book.cohorts.filter(r=>r?.strategy==='被动ETF'&&r.period===period);
    const r=rows[0];
    return rows.length===1&&valid(r.publishedFrom)&&period<r.publishedFrom&&r.publishedFrom<=end&&
      valid(r.available)&&r.publishedFrom<=r.available&&r.available<=available;
  };
  const stages=src.fixed?.stages;
  const fixed=Array.isArray(stages)&&stages.length===3&&known(src.fixed,stages[2]?.period)&&
    stages.every((s,i)=>valid(s.period)&&valid(s.tradeDay)&&s.tradeDay<=s.period&&published(s.period,src.fixed.available)&&
      (!i||s.period>stages[i-1].period)&&s.value>0&&Object.keys(methods).every(k=>s.cost?.[k]>0))&&
    (local||src.fixed.funds>=3)?src.fixed:null;
  const limit=known(src.boundary,src.boundary?.period)&&[src.boundary.start,src.boundary.period]
    .every(d=>valid(d)&&published(d,src.boundary.available))?src.boundary:null;
  const raw=src.active;
  function activeThrough(){
    if(!known(raw,raw?.listed)||![raw.period,raw.published,raw.through].every(valid)||
       !(raw.period<raw.published&&raw.published<raw.listed&&raw.listed<=raw.through&&
         raw.through<=src.asof&&raw.through<=raw.available&&(local||raw.funds>=3))||
       !Array.isArray(raw.path)||raw.path.at(-1)?.[0]!==raw.through||
       raw.path.some((r,i)=>!Array.isArray(r)||!valid(r[0])||r[0]<raw.published||(i&&r[0]<=raw.path[i-1][0])))return;
    const path=raw.path.filter(r=>r[0]<=end);
    if(!path.some(r=>r[0]===raw.listed)||path.some(r=>!finite(r[1])||r[1]<=0||!finite(r[2])))return;
    return {...raw,path,through:path.at(-1)[0]};
  }
  const a=activeThrough();
  const clues=(src.clues||[]).filter(r=>known(r,r.period)&&published(r.period,r.available));
  if(!fixed&&!limit&&!a&&!clues.length)return unavailable();
  const stamp=[fixed,limit,a,...clues].filter(Boolean).map(v=>v.available).sort().at(-1);
  const head=header((revised?'事后复算 · 观察至 '+end:'事后样本')+' · 核验 '+stamp);
  const root=el('section',null,body,'ins-root');
  if(!head)el('strong',title+'　核验 '+stamp,root);
  const f=v=>finite(v)?format(Math.abs(v)<.005?0:v):'—';
  const signed=(v,u='')=>finite(v)?(v>=.005?'+':'')+f(v)+u:'—';
  const pct=v=>signed(v,'%');
  const text=(s,parent=root)=>el('p',s,parent,'ins-note');
  const fold=(label,parent=root)=>{
    const node=el('details',null,parent,'ins-proof');
    el('summary',label,node);
    return node;
  };
  const audit=(title,cols,rows)=>{
    if(!local||!rows.length)return;
    const box=el('div',null,fold(title),'ins-scroll');
    const t=el('table',null,box),tr=el('tr',null,el('thead',null,t));
    t.setAttribute('aria-label',title);
    for(const label of cols)el('th',label,tr).scope='col';
    const tb=el('tbody',null,t);
    for(const row of rows){
      const r=el('tr',null,tb);
      row.forEach(v=>el('td',v,r));
    }
  };
  const stat=(host,label,value,caption,cls='')=>{
    const box=el('div',null,host,'ins-stat');
    el('span',label,box);el('strong',value,box,cls);el('small',caption,box);
  };

  if(fixed){
    const top=el('div',null,root,'etfb-controls ins-tools');
    el('strong','宽基 ETF　连续三期的同名登记',top);
    const choice=select('insuranceBasis','净增份额计价',Object.values(methods),methods.end,top);
    const method=Object.keys(methods).find(k=>methods[k]===choice)||'end';
    const last=stages[2],cost=last.cost[method],dev=gap(last.value,cost);
    const stripe=el('div',null,root,'ins-stats');
    stat(stripe,'末期估值偏离',pct(dev),last.period+' 截止',tone(dev));
    stat(stripe,'连续样本市值',f(last.value)+' 亿',fixed.pairs+' 组 · '+fixed.funds+' 只 ETF');
    stat(stripe,'模拟成本',f(cost)+' 亿','新增按'+methods[method]);
    stat(stripe,'末期可见覆盖',f(last.coverage)+'%','分母为前十可见保险市值');
    if(fixed.transitions?.length===2){
      text('相邻两段分别匹配 '+fixed.transitions[0]+' 组、'+fixed.transitions[1]+
        ' 组；仅 '+fixed.pairs+' 组贯穿三期。逐期使用同一组登记名，不串接不同样本。');
    }
    const grid=el('div',null,root,'ins-grid');
    grid.setAttribute('role','table');
    grid.setAttribute('aria-label','连续样本三期估值、模拟成本及变动，亿元');
    const columns=['估值交易日','市值／成本（亿元）','偏离','份额项','估值项'];
    const line=cls=>{
      const node=el('div',null,grid,'ins-row '+cls);
      node.setAttribute('role','row');return node;
    };
    const headingRow=line('ins-labels');
    for(const label of columns)el('b',label,headingRow).setAttribute('role','columnheader');
    const peak=Math.max(...stages.flatMap(s=>[s.value,s.cost[method]]));
    for(const s of stages){
      const row=line(''),date=el('div',null,row,'ins-period');
      date.setAttribute('role','rowheader');
      el('b',s.tradeDay,date);
      el('small',s.sessions?s.sessions+' 个交易日':'首期定基',date);
      const bars=el('div',null,row,'ins-bars');
      bars.setAttribute('role','cell');
      for(const [key,v] of [['市值',s.value],['成本',s.cost[method]]]){
        const band=el('div',null,bars);
        el('span',key,band);
        el('i',null,band).style.width=v/peak*100+'%';
        el('b',f(v),band);
      }
      [gap(s.value,s.cost[method]),s.quantity,s.valuation].forEach((v,i)=>{
        const cell=el('div',null,row,'ins-num'+tone(v));
        cell.setAttribute('role','cell');
        el('small',columns[i+2],cell);el('b',!s.sessions&&i?'—':signed(v,i?'':'%'),cell);
      });
    }
    const compare=el('div',null,root,'ins-sensitivity');
    el('b','末期偏离对买入时点假设的敏感性',compare);
    for(const [k,label] of Object.entries(methods)){
      const cell=el('span',label+' ',compare,k===method?'ins-chosen':'');
      const v=gap(last.value,last.cost[k]);
      el('strong',pct(v),cell,tone(v));
    }
    text('三期交集事后确定，不是全行业。首期按当日单位净值定基；减少沿用原单位成本，净增按所选口径估算。区间为上期末次交易日之后至本期末，按折算后单位计价。');
    text('份额项＝折算后份额差 × 期末净值；估值项为市值差的剩余部分。高低值不是实际成交区间。未计现金分红，不是净买入或账户盈亏，不能外推至今。');
    const variants=fold('登记口径敏感性 · 统一按期末净值计价');
    text('只在同一 ETF 内按完整登记名匹配。连续同名不等于同一最终持有人，仅登记公司名不等于自有资金。',variants);
    for(const [k,label] of [['base','三期各自唯一同名'],['tagged','仅产品或自有资金标记'],['merged','同名多席合并试算']]){
      const r=k==='base'?{...fixed,value:last.value,cost:last.cost.end}:fixed.variants?.[k];
      text(label+'：'+(r?r.pairs+' 组，'+r.funds+' 只 ETF，估值 '+f(r.value)+' 亿，模拟成本 '+
        f(r.cost)+' 亿，偏离 '+pct(gap(r.value,r.cost)):'缺可比样本或小样本保护')+'。',variants);
    }
    if(local&&fixed.detail)audit('本机复核 · 各期序号、份额与物理页（按时间顺序）',
      ['ETF','登记标记','三期序号','三期份额（万份）','原表页','末期法成本（亿）'],
      fixed.detail.map(r=>[r.code,r.tagged?'产品或自有':'未细分',r.sequence.join('／'),
        r.shares.map(q=>f(q/1e4)).join('／'),r.pages.join('／'),f(r.cost)]));
  }
  if(limit){
    const band=el('div',null,root,'ins-limit');
    el('b',limit.rejected?'不能把上期保险登记份额原样延续':'未触及机构份额上限，仍不能证明持有不变',band);
    const path=el('div',null,band,'ins-test');
    el('span',limit.start+'　保险可见份额',path);
    el('span',limit.period+'　剔除联接的机构上限',path);
    el('strong',limit.tested+' 只检验 · '+(limit.rejected?'未通过':'未超限'),path);
    text('逐只将上期全部可见保险份额折算到下期，与机构上限比较，不限于连续三期样本。',band);
    if(limit.rejected)text(limit.hits==null?
      '部分产品的假设份额已超过机构上限。小样本不列数量和差额，未披露不代表清仓。':
      limit.hits+' 只超过上限，超出部分按下期净值折合 '+f(limit.gap)+' 亿元。差额不是卖出额。',band);
    if(local&&limit.detail?.length){
      const max=Math.max(...limit.detail.map(x=>x.frozen));
      for(const r of limit.detail){
        const row=el('div',null,band,'ins-cap');
        el('b',r.code,row);
        const scale=el('div',null,row,'ins-cap-scale');
        el('i',null,scale).style.width=r.frozen/max*100+'%';
        el('i',null,scale).style.width=r.cap/max*100+'%';
        el('span','假设 '+f(r.frozen/1e8)+' ／ 上限 '+f(r.cap/1e8)+' 亿份',row);
        el('strong','超出 '+f(r.gap)+' 亿元',row);
        el('small','原表 '+r.oldPage+'、'+r.page+' 页',row);
      }
    }
  }
  for(const clue of clues){
    const detail=fold('保险产品委外线索 · '+clue.period+' · 不计入成本');
    text(finite(clue.value)?clue.seats+' 行、'+clue.funds+' 只 ETF，按当期净值折算 '+f(clue.value)+' 亿元。':
      '登记中存在保险产品相关线索，样本不足，不列金额。',detail);
    text('基金管理人登记不证明保险直接持有。截名只在同一期找到唯一完整前缀时列为线索，不补全身份、不跨期配对。',detail);
    if(local&&clue.detail)for(const r of clue.detail){
      text(r.code+'　序号 '+r.sequence+' · 第 '+r.pages+' 页　'+(r.short?'原表截名':'完整计划标记')+
        '　'+f(r.value)+' 亿元',detail);
    }
  }
  if(a){
    const [t,v,change]=a.path.at(-1);
    const base=gap(v,a.face), registered=gap(v,a.initial);
    const label=el('div',null,root,'ins-sub');
    el('strong','主动 ETF　上市前份额不变的假设',label);
    const dates=el('span',null,label);
    dates.style.cssText='display:flex;flex-wrap:wrap;gap:2px 12px';
    for(const date of [a.period+' 登记',a.published+' 公告',a.listed+' 上市',a.available+' 核验'])
      el('span',date,dates);
    const strip=el('div',null,root,'ins-stats');
    stat(strip,'假设市值',f(v)+' 亿',t+' · '+a.funds+' 只、'+a.seats+' 席');
    stat(strip,'相对 1.00 元面值',pct(base),'面值基数 '+f(a.face)+' 亿',tone(base));
    stat(strip,'相对登记日净值',pct(registered),'登记估值 '+f(a.initial)+' 亿',tone(registered));
    stat(strip,'基金总份额变化',pct(change),'不代表保险持仓变化',tone(change));
    const result=local&&src.private&&contributions(data,a);
    if(result){
      const {lots,weight,excluding}=result,up=lots.filter(r=>r.effect>0).length;
      const summary=el('div',null,root,'ins-sensitivity ins-exclusion');
      el('b','相对登记估值 · '+up+' 涨 '+(lots.length-up)+' 跌 · 最大一只占 '+f(weight)+'%',summary);
      const rest=el('span','剔除最大一只后 ',summary);
      el('strong',pct(excluding),rest,tone(excluding));
      const bars=el('div',null,root,'ins-bars ins-contributions');
      const peak=Math.max(...lots.map(r=>Math.abs(r.effect)));
      for(const r of lots){
        const row=el('div',null,bars);
        row.style.gridTemplateColumns='6.5em minmax(0,1fr) 5.5em';
        el('span',r.code,row);
        const bar=el('span',null,row,'ffa-effect'+(r.effect>0?' ffa-up':' ffa-down'));
        bar.style.cssText='position:relative;height:12px';
        bar.style.setProperty('--ffa-width',(peak?Math.abs(r.effect)/peak*50:0)+'%');
        el('b',signed(r.effect),row,tone(r.effect)).style.textAlign='right';
      }
      text('贡献（百分点）＝各只估值变化 ÷ 全部登记估值。剔除后以其余产品的登记估值为基数。');
    }
    text('按上市前登记份额固定、折算后逐只净值估值。利息折份、非交易过户和上市后买卖不可辨，发行面值不是单户成本。首点为上市前核对日，不是成交价。');
    if(local&&Array.isArray(a.detail)&&a.detail.every(r=>r?.code&&finite(r.shares)))audit('本机复核 · 上市公告物理页',
      ['ETF','可见份额（万份）','面值页','募集页','净值依据页','前十页'],
      a.detail.map(r=>[r.code,f(r.shares/1e4),r.pricePage,r.issuePage,r.navPage,r.topPages]));
    if(chart){
      const plot=chart('主动 ETF · 两个基准的估值偏离（%）',a.path.map(r=>r[0]),[
        ['相对发行面值',a.path.map(r=>gap(r[1],a.face)),'line',0,{color:'#2459b2'}],
        ['相对登记日净值',a.path.map(r=>gap(r[1],a.initial)),'line',0,
          {color:'#a2581b',lineStyle:{type:'dashed'}}]
      ],['%']);
      plot?.setOption?.({grid:{top:56},xAxis:{axisLabel:{formatter:d=>d.slice(5),showMaxLabel:true}}});
    }
  }
  return true;
};
})();

;
/* In ETFBoards.daily(): window.flowOuter?.(context()); */
(() => {
  'use strict';
  const finite = Number.isFinite;
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const amount = n => finite(n) && n >= 0;
  const iso = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
    finite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
  const list = a => Array.isArray(a) ? a : [];
  const groups = new Map([
    ['same','同十指数篮外'], ['review','调样六指数'], ['extra','科创创业50、国证2000'],
    ['otherScale','其余规模类'], ['other','非规模类']
  ]);
  const totals = new Map([['outer','篮外合计'],['fixed','固定十类'],['all','全样本']]);
  const labelFor = (key,c) => totals.get(key) || groups.get(key) || c.name || c.indexCode;
  const change = c => amount(c.assets) && amount(c.priorAssets) ? c.assets-c.priorAssets : null;
  const spans = [1,5,20];
  const decimals = new Intl.NumberFormat('zh-CN',{useGrouping:false,minimumFractionDigits:2,maximumFractionDigits:2});
  const blank = '—';
  const tone = n => !finite(n) || Math.abs(n) < .005 ? '' : n > 0 ? 'broad-red' : 'broad-green';
  const reasons = new Map([['halt','全天停牌'],['zero','交易所报零']]);

  function exceptions(el,parent,{day,ready}) {
    const funds = new Map();
    for (const e of list(day.exceptions)) {
      if (e?.day !== day.day || !ready(day.day,e.available) || !reasons.has(e.reason) ||
          typeof e.code !== 'string' || !/^\d{6}(?:\.(?:SH|SZ))?$/.test(e.code) ||
          typeof e.source !== 'string' || !/^https:\/\/[^/\\\s]/i.test(e.source) || /[\\\s]/.test(e.source)) continue;
      let url;
      try { url = new URL(e.source); } catch { continue; }
      if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) continue;
      const key = e.code.slice(0,6);
      if (!funds.has(key)) funds.set(key,{reason:e.reason,href:url.href});
      else if (funds.get(key)?.reason !== e.reason) funds.set(key,null);
    }
    for (const [reason,title] of reasons) {
      const rows = [...funds.values()].filter(e => e?.reason === reason);
      if (!rows.length) continue;
      el('span',title+' '+rows.length+' 只',parent);
      const links = [...new Set(rows.map(e => e.href))];
      links.forEach((href,i) => {
        const name = (reason === 'halt' ? '公告' : '交易所')+(links.length > 1 ? ' '+(i+1) : '');
        const a = el('a',name,parent);
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.setAttribute('aria-label',title+' · '+name+'原文');
      });
      el('span','。',parent);
    }
  }

  function visible(ctx, book) {
    const {data, asOf, privateView} = ctx;
    const stamp = typeof ctx.knownBy === 'function' ? ctx.knownBy() : ctx.knownBy;
    const known = stamp === undefined ? asOf ?? null : stamp;
    const local = privateView === true && data.audience === 'local' && book?.private === true;
    if (book?.schema !== 'outer/1' || book.unit !== '亿元' || book.private !== local ||
        ![book.asof, book.through, book.observedOn].every(iso) ||
        book.through > book.asof || book.asof > book.observedOn ||
        [asOf,known,data.asof].some(d => d != null && !iso(d))) return;
    const end = [asOf, known, data.asof, book.asof].filter(Boolean).sort()[0];
    // Only explicit revised mode admits later receipts for an earlier observation.
    const cut = known === null ? book.observedOn : [end, book.observedOn].sort()[0];
    const ready = (from,d) => iso(d) && from <= d && d <= cut;
    const mapped = iso(book.reviewDay) && book.reviewDay <= end &&
      ready(book.reviewDay, book.mappingAvailable);
    const days = new Map();
    for (const r of list(book.series)) {
      if (!iso(r?.day) || r.day > end || !iso(r.through) || r.through > book.through ||
          r.through < r.day || !ready(r.through,r.available)) continue;
      if (days.has(r.day)) return;
      days.set(r.day,r);
    }
    const rows = [...days.values()].sort((a,b) => b.day.localeCompare(a.day));
    if (!rows.length) return;
    const history = [];
    for (const r of rows) {
      if (history.length && history.at(-1).day.previousDay !== r.day) break;
      const scoped = mapped && ready(r.available,r.scopeAvailable) &&
        r.scopeAvailable >= book.mappingAvailable;
      const cells = new Map();
      const take = (key,c,at) => {
        if (cells.has(key) || c?.protected !== false || !count(c.n) || !c.n ||
            c.available !== at || !ready(r.available,c.available)) {
          cells.set(key,null);
          return;
        }
        // Coverage itself can change with a late tape, even when the total is absent.
        const covered = ready(c.available,c.turnAvailable) && count(c.covered) &&
          c.covered <= c.n ? c.covered : null;
        cells.set(key,{...c, covered, turnAvailable:covered === null ? null : c.turnAvailable,
          turnover:covered === c.n && amount(c.turnover) ? c.turnover : null});
      };
      for (const key of totals.keys()) take(key,r[key],r.available);
      if (scoped) {
        for (const c of list(r.groups)) if (groups.has(c?.id)) take(c.id,c,r.scopeAvailable);
        for (const c of list(r.review)) if (c?.indexCode) take('review:'+c.indexCode,c,r.scopeAvailable);
        for (const c of list(r.indices)) {
          if (c?.indexCode && c.scaleN === 0) take('index:'+c.indexCode,c,r.scopeAvailable);
        }
      }
      history.push({day:r,cells,scoped});
    }
    const {day,cells,scoped} = history[0];
    const changes = ready(day.available,day.changes?.available) ? day.changes : null;
    function net(key,n) {
      if (history.length < n) return null;
      const values = history.slice(0,n).map(r => r.cells.get(key)?.net);
      return values.every(finite) ? values.reduce((a,b) => a+b) : null;
    }
    return {day,cells,net,history,scoped,changes,local,ready,basis:known===null?'事后复算':'当时可知',
      mapping:scoped ? book.mappingAvailable : null};
  }

  function comparison({el,lib,charts,windowSize=20},root,{history},signed) {
    const rows=history.slice(0,windowSize).reverse().map(({day,cells})=>({
      day:day.day, fixed:cells.get('fixed')?.net, outer:cells.get('outer')?.net
    }));
    // Keep blank observations blank and count divergence only on matched days.
    const pairs=rows.filter(d=>finite(d.fixed)&&finite(d.outer));
    if(pairs.length<2)return;
    const sign=x=>Math.abs(x)<.005?0:Math.sign(x);
    const divergent=pairs.filter(d=>sign(d.fixed)*sign(d.outer)<0);
    const last=rows.at(-1),flow=x=>sign(x)===0?'基本持平':x>0?'净申购':'净赎回';
    const label=last===pairs.at(-1)?'固定十类'+flow(last.fixed)+'，篮外'+flow(last.outer):'逐日净申赎对照';
    const head=el('div',null,root,'fo-contrast');
    el('strong',label,head);
    const short=finite(windowSize)&&rows.length<windowSize?'目前仅有 ':'';
    el('span',short+pairs.length+' 个可比交易日中，'+divergent.length+' 日方向相反',head);
    const recent=divergent.slice(-1)[0];
    head.title='两组均按亿元保留两位小数后比较方向；为零不计相反日。'+
      (recent?'最近一次 '+recent.day+'：固定十类 '+signed(recent.fixed)+' 亿，篮外 '+signed(recent.outer)+' 亿。':'');
    if(!lib||!charts)return;
    const plot=el('div',null,root,'fo-trend');
    plot.setAttribute('role','img');
    plot.setAttribute('aria-label','逐日净申赎，单位亿元。'+rows.map(d=>
      d.day+' 固定十类 '+signed(d.fixed)+'，篮外 '+signed(d.outer)).join('；'));
    const c=lib.init(plot);
    charts.push(c);
    c.setOption({animation:false,color:['#2857b7','#cf7224'],
      grid:{left:5,right:8,top:43,bottom:8,containLabel:true},
      legend:{top:2,right:4,itemWidth:12,itemHeight:9,textStyle:{fontSize:12,color:'#435871'}},
      tooltip:{trigger:'axis',confine:true,renderMode:'richText',axisPointer:{type:'shadow'},
        valueFormatter:v=>finite(v)?signed(v)+' 亿元':blank},
      xAxis:{type:'category',data:rows.map(d=>d.day),axisTick:{show:false},
        axisLine:{onZero:false,lineStyle:{color:'#d2dce9'}},
        axisLabel:{formatter:s=>s.slice(5),fontSize:11,hideOverlap:true,color:'#5e7289',showMaxLabel:true}},
      yAxis:{type:'value',name:'亿元',nameGap:12,nameTextStyle:{align:'left',color:'#55667b'},
        axisLabel:{fontSize:11,color:'#5e7289'},splitNumber:4,splitLine:{lineStyle:{color:'#e7edf4'}}},
      series:[['fixed','固定十类'],['outer','篮外 ETF']].map(([k,name],i)=>({
        name,type:'bar',barMaxWidth:24,barGap:'12%',data:rows.map(d=>finite(d[k])?d[k]:null),
        markLine:i?undefined:{silent:true,symbol:'none',label:{show:false},
          lineStyle:{color:'#8596aa',type:'solid'},data:[{yAxis:0}]}
      }))});
  }

  function breakdown(cells) {
    const names = [...groups.keys()].filter(k => cells.get(k));
    const review = [...cells.keys()].filter(k => k.startsWith('review:') && cells.get(k));
    const large = [...cells.keys()].filter(k => {
      const c = cells.get(k);
      return k.startsWith('index:') && c?.large === true && c.n >= 3 && amount(c.assets) && c.assets >= 100;
    }).sort((a,b) => cells.get(b).assets-cells.get(a).assets);
    const complete = cells.get('review')?.n === 55 && review.length === 6 &&
      review.reduce((sum,k) => sum+cells.get(k).n,0) === 55;
    return {names,review:complete ? review : [],large};
  }

  // Standalone ETFBoards hosts need not supply the application's downloadTable.
  function download(title,headers,rows) {
    const quote = (x,i) => {
      const s = finite(x) && headers[i].endsWith('（亿）') ? decimals.format(x) : String(x ?? '');
      return '"'+s.replaceAll('"','""')+'"';
    };
    const csv = [headers,...rows].map(row => row.map(quote).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = '复盘啦-'+title+'.csv';
    try { a.click(); } finally { setTimeout(() => URL.revokeObjectURL(url),1000); }
  }

  function exportSummary(save,{day,cells,net,basis,mapping},{names,review,large}) {
    const headers = ['交易日','口径','层级','类别','指数代码','样本只数',
      '当日净申赎（亿）','近5日净申赎（亿）','近20日净申赎（亿）','规模（亿）','同样本规模变化（亿）',
      '估值变动（亿）','成交覆盖（只）','成交额（亿）','统计可知日','映射可知日','成交可知日'];
    const text = v => {
      if (typeof v !== 'string') return '';
      const s = v.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu,' ').trim();
      const plain = s.normalize('NFKC').trimStart();
      if (/\d{6}\.(?:SH|SZ)\b|https?:\/\/|[a-f\d]{64}/i.test(plain)) return '';
      return /^[=+@-]/.test(plain) ? "'"+s : s;
    };
    const money = n => finite(n) ? Number(decimals.format(n)) : null;
    const rows = [];
    // Export only these aggregate fields, never DOM text, searches, exceptions or fund records.
    for (const [level,keys] of [['合计',totals.keys()],['篮外分组',names],['调样六指数',review],['非宽基大指数',large]]) {
      for (const k of keys) {
        const c = cells.get(k);
        if (!c) continue;
        const idx = k.includes(':') ? text(c.indexCode) : '';
        rows.push([day.day,basis,level,text(labelFor(k,c)),idx,c.n,...spans.map(n => money(net(k,n))),
          amount(c.assets) ? money(c.assets) : null,money(change(c)),money(c.valuation),c.covered,money(c.turnover),
          c.available,totals.has(k) ? null : mapping,c.turnAvailable]);
      }
    }
    save('篮外ETF汇总-'+day.day+'-'+basis,headers,rows);
  }

  function localSearch(ctx,root,book,view,fmt,signed) {
    const {el,table} = ctx;
    const {day,changes,cells,ready} = view;
    const cols = list(book.detailColumns);
    if (!['code','name','listed','status','group','kind','net','assets','amountYuan','turnAvailable']
      .every(k => cols.includes(k)) || new Set(cols).size !== cols.length) return;
    const pos = Object.fromEntries(cols.map((k,i) => [k,i]));
    const funds = [];
    for (const row of list(day.detail)) {
      if (!Array.isArray(row) || row.length !== cols.length) continue;
      const get = k => row[pos[k]];
      const listed = get('status') === 'listed', g = get('group'), date = get('listed');
      if (!get('code') || !iso(date) || date > day.day) continue;
      if (listed ? !changes || date !== day.day :
          get('status') !== 'eligible' || date === day.day || !groups.has(g) || !cells.get(g)) continue;
      const index = get('mapping') === 'matched' ? [get('indexName'),get('indexCode')].filter(Boolean).join(' ') : '';
      const kind = get('kind'), enhanced = g === 'same' && kind === '增强指数型股票基金';
      const label = listed ? '新上市' : enhanced ? '同指数增强' : groups.get(g);
      const status = !listed && changes && get('added') === true ? '新纳入' : '';
      const name = [get('code'),get('name')].filter(Boolean).join(' ');
      const turnKnown = ready(day.day,get('turnAvailable'));
      const reason = turnKnown ? reasons.get(get('turnSource')) : null;
      const info = [label,status,kind,index,'上市 '+date,reason].filter(Boolean).join(' · ');
      const yuan = get('amountYuan');
      const turn = turnKnown && amount(yuan) ? yuan/1e8 : null;
      funds.push({name,info,match:[name,info,get('style'),groups.get(g)].join(' ').toLowerCase(),
        net:listed ? null : get('net'),assets:get('assets'),turn});
    }
    if (!funds.length) return;
    const box = el('details',null,root,'fo-search');
    el('summary','本机明细检索 · '+day.day,box);
    const controls = el('div',null,box,'etfb-controls');
    const input = el('input',null,controls);
    input.type = 'search';
    input.placeholder = '代码、基金、指数或产品类型';
    input.setAttribute('aria-label','篮外 ETF 明细检索');
    const prev = el('button','上一页',controls), next = el('button','下一页',controls);
    prev.type = next.type = 'button';
    const status = el('span',null,controls);
    status.setAttribute('aria-live','polite');
    const result = el('div',null,box);
    const size = 8;
    let page = 0;
    function draw() {
      const query = input.value.trim().toLowerCase();
      const matches = funds.filter(x => x.match.includes(query));
      const rows = matches.slice(page*size,(page+1)*size);
      prev.disabled = page === 0;
      next.disabled = (page+1)*size >= matches.length;
      status.textContent = matches.length ? matches.length+' 只 · '+(page+1)+' / '+Math.ceil(matches.length)+' 页' : '无匹配记录';
      result.replaceChildren();
      if (!rows.length) return;
      const t = table('逐只核对 · 亿元',['基金','净申赎','规模','成交额'],
        rows.map(x => [x.name,signed(x.net),fmt(x.assets),fmt(x.turn)]),result);
      rows.forEach((x,i) => {
        const cells = t.tBodies[0].rows[i].cells;
        el('small',x.info,cells[0]);
        cells[1].className = tone(x.net);
      });
    }
    input.oninput = () => {page = 0; draw()};
    prev.onclick = () => {page--; draw()};
    next.onclick = () => {page++; draw()};
    box.ontoggle = () => {if (box.open) draw()};
  }

  window.flowOuter = function(ctx) {
    const {data,body,el,format,table} = ctx, book = data.flowOuter;
    const root = el('section',null,body);
    root.id = 'etf-outer';
    root.tabIndex = -1;
    const view = visible(ctx,book);
    const note = (s,parent=root) => el('p',s,parent,'etfb-note');
    if (!view?.cells.get('outer')) {
      el('h3','篮外 ETF',root);
      note('截至所选日，尚无可核的篮外可比样本。');
      return false;
    }
    const {day,cells,net,scoped,changes,local} = view;
    const outer = cells.get('outer');
    if(ctx.toolbar){
      const jump=el('a','固定十类之外 · '+outer.n+' 只 ETF →',ctx.toolbar);
      jump.href='#boards/daily/outer';
      jump.onclick=e=>{
        if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
        e.preventDefault();
        if(location.hash!==jump.hash)history.pushState(history.state,'',jump.hash);
        root.focus({preventScroll:true});
        root.scrollIntoView({block:'start'});
      };
    }
    const fmt = x => amount(x) ? format(x) : blank;
    const signed = x => finite(x) ? (x >= .005 ? '+' : '')+format(Math.abs(x)<.005 ? 0 : x) : blank;
    const coverage = c => count(c.covered) ? c.covered+' / '+c.n : blank;
    const sections = breakdown(cells);
    const title = el('div',null,root,'fo-title');
    const heading=el('h3','篮外 ETF',title);
    el('span',day.day+' · '+outer.n+' 只 · 亿元',heading);
    const save = el('button','导出 CSV',title,'fo-export');
    save.type = 'button';
    save.title = '导出篮外 ETF 汇总 CSV';
    save.setAttribute('aria-label',save.title);
    save.onclick = () => exportSummary(typeof ctx.downloadTable==='function' ? ctx.downloadTable : download,view,sections);
    const summary = el('div',null,root,'broad-headline');
    spans.forEach(n => {
      const box = el('div',null,summary), v = net('outer',n);
      el('span',(n===1?'当日':'近'+n+'日')+'净申赎',box);
      el('strong',signed(v),box,tone(v));
      el('small','固定十类 '+signed(net('fixed',n)),box);
    });
    comparison(ctx,root,view,signed);
    const delta = change(outer);
    const bridge = finite(delta) && finite(outer.net) && finite(outer.valuation) &&
      Math.abs(delta-outer.net-outer.valuation)<.000001;
    const move = note('同样本规模 '+fmt(outer.assets)+' 亿，较上日 '+signed(delta)+' 亿。');
    if (bridge) {
      el('span','其中估值变动 ',move);
      el('b',signed(outer.valuation)+' 亿',move,tone(outer.valuation));
      el('span','。',move);
    } else el('span','估值拆分待核。',move);
    el('span','规模变化不等于净申赎。净申赎按折算后份额增量乘当日净值估算，非到账现金。',move);
    const tape = count(outer.covered) ? '成交覆盖 '+coverage(outer)+' 只，'+
      (amount(outer.turnover) ? '成交额 '+fmt(outer.turnover)+' 亿。' : '总额待核。') : '成交覆盖待核。';
    const listed = count(changes?.listed) ? '当日新上市 '+changes.listed+' 只'+
      (changes.listed && amount(changes.listedAssets) ? '，规模 '+fmt(changes.listedAssets)+' 亿' : '')+'。' : '';
    const trading = note(tape);
    exceptions(el,trading,view);
    if (count(changes?.added) && count(changes.removed) && (changes.added || changes.removed)) {
      el('span','可比样本新纳入 '+changes.added+' 只、移出 '+changes.removed+' 只。',trading);
    }
    el('span',listed+(changes?.listed === 0 ? '' : '上市首日无可比前值，不计申赎。'),trading);
    if (!scoped) {
      note('指数映射尚不可用，仅列篮外合计。');
      return true;
    }

    const {names,review,large} = sections;
    const rank = (a,b) => Math.abs(net(b,1))-Math.abs(net(a,1));
    const leaders = names.filter(k => finite(net(k,1))).sort(rank);
    const lead = leaders.find(k => net(k,1)>=.005), exit = leaders.find(k => net(k,1)<=-.005);
    const head = el('div',null,root,'fo-head');
    const highlights = [lead && '净申购最多：'+groups.get(lead),exit && '净赎回最多：'+groups.get(exit)].filter(Boolean);
    el('strong',highlights.length ? '已披露组中，'+highlights.join('；') : '篮外资金分布',head);
    const modes = el('div',null,head,'fo-modes');
    modes.setAttribute('role','group');
    modes.setAttribute('aria-label','篮外对照项');
    const panels = el('div',null,root,'fo-panels');
    panels.dataset.view = 'flow';
    for (const [key,label] of [['flow','净申赎'],['stock','规模与成交']]) {
      const b = el('button',label,modes);
      b.type = 'button';
      b.setAttribute('aria-pressed',String(panels.dataset.view===key));
      b.onclick = () => {
        panels.dataset.view = key;
        for (const btn of modes.children) btn.setAttribute('aria-pressed',String(btn===b));
      };
    }
    function matrix(parent,title,keys) {
      if (!keys.length) return;
      const heads = ['类别','当日净申赎','近5日','近20日','规模','覆盖（只）','成交额'];
      const rows = keys.map(key => {
        const c = cells.get(key);
        return [labelFor(key,c),...spans.map(n => signed(net(key,n))),fmt(c.assets),coverage(c),fmt(c.turnover)];
      });
      const t = table(title,heads,rows,parent);
      t.setAttribute('aria-label',title+'（亿元）');
      // A shared zero line in each column makes opposing flows easy to compare.
      const peaks = spans.map(n => Math.max(...keys.map(k => net(k,n)).filter(finite).map(Math.abs)));
      keys.forEach((k,i) => {
        const tr = t.tBodies[0].rows[i], row = tr.cells;
        tr.dataset.key = k;
        el('small',cells.get(k).n+' 只',row[0]);
        spans.forEach((n,j) => {
          const x = net(k,n), td = row[j+1];
          if (!finite(x)) return;
          td.className = 'fo-bar '+tone(x);
          if (tone(x)) td.style.setProperty('--fo-width',48*Math.abs(x)/peaks[j]+'%');
        });
      });
    }
    matrix(panels,'固定十类之外 · 互斥分组',names);
    note('同十指数篮外可含增强及新产品，不能全部算作增强。申赎各列独立刻度，成交额仅列全覆盖组。',panels);
    const pair = el('div',null,panels,'fo-pair');
    if (review.length) {
      const box = el('div',null,pair);
      matrix(box,'调样六指数 · 固定 '+cells.get('review').n+' 只',review);
      note('按 '+book.reviewDay+' 被动名单回溯，不含同指数增强。',box);
    }
    if (large.length) {
      const box = el('div',null,pair);
      matrix(box,'非宽基大指数 · 按当日规模',large.slice(0,6));
      note('非规模类、至少 3 只且规模达 100 亿元。按指数代码汇总，不与分组相加。',box);
      if (large.length > 6) {
        const more = el('details',null,box);
        el('summary','其余 '+(large.length-6)+' 个指数',more);
        matrix(more,'其余非宽基大指数',large.slice(6));
      }
    }
    if (local) localSearch(ctx,root,book,view,fmt,signed);
    return true;
  };
})();

;
/* Complete same-clock windows only. The 09:30 opening auction is separate. */
(() => {
  'use strict';
  const finite=Number.isFinite;
  const num=x=>x.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const signed=x=>(x>=.005?'+':'')+num(Math.abs(x)<.005?0:x);
  const clock=i=>{const m=570+i+(i>120?90:0);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
  function compare(times,amount,mean){
    const end=times.length-1;
    if(end<0||end>240||amount.length!==end+1||!mean||mean.length<=end)return null;
    const running=[];
    let sum=0;
    for(let i=0;i<=end;i++){
      if(times[i]!==clock(i)||!finite(amount[i])||amount[i]<0||!finite(mean[i])||
          mean[i]<(i?mean[i-1]:0))return null;
      running.push(sum+=amount[i]);
    }
    function segment(i,n){
      const j=i-n;
      if(j<0||i>end||(j<120&&i>120))return null;
      const today=running[i]-running[j],base=mean[i]-mean[j];
      return {start:times[j+1],end:times[i],today,base,excess:today-base,ratio:base>0?today/base:null};
    }
    let peak=null;
    for(let i=15;i<=end;i++){
      const v=segment(i,15);
      if(v&&finite(v.ratio)&&(!peak||v.excess>peak.excess))peak=v;
    }
    const blocks=Array.from({length:16},(_,k)=>segment((k+1)*15,15));
    return {five:segment(end,5),quarter:segment(end,15),peak,blocks};
  }
  function put(el,tag,s,cls=''){
    const d=document.createElement(tag);
    d.className=cls;d.textContent=s;el.append(d);return d;
  }
  function render(node,times,amount,mean,{label='20 只 ETF',days=20,unit='亿元'}={}){
    const data=compare(times,amount,mean);
    node.replaceChildren();
    node.hidden=!data;
    if(!data)return;
    node.className='minute-pulse';
    node.setAttribute('aria-label',label+' 同刻成交强度');
    const head=put(node,'div','','mp-head');
    put(head,'strong',label+' · 同刻成交强度');
    put(head,'span','截至 '+times.at(-1)+' · 对比前 '+days+' 日同篮子');
    const grid=put(node,'div','','mp-current');
    for(const [label,r] of [['最近 5 分钟',data.five],['最近 15 分钟',data.quarter],['较均值差额最大 · 15 分钟',data.peak]]){
      const box=put(grid,'div','','mp-period');
      put(box,'span',label);
      if(!r){put(box,'b','未满窗口');continue}
      const tone=r.ratio>1.005?'mp-fast':finite(r.ratio)&&r.ratio<.995?'mp-slow':'';
      put(box,'b',finite(r.ratio)?num(r.ratio)+' 倍':'基准为零',tone);
      put(box,'small',r.start+' 至 '+r.end+' · '+(Math.abs(r.excess)<.005?'与均值持平':(r.excess>0?'多成交 ':'少成交 ')+num(Math.abs(r.excess))+' '+unit));
    }
    const strip=put(node,'div','','mp-blocks');
    data.blocks.forEach((r,i)=>{
      const cls=!finite(r?.ratio)?'':r.ratio>=1.005?' mp-fast':r.ratio<.995?' mp-slow':'';
      const box=put(strip,'div','','mp-window'+cls);
      put(box,'span',clock((i+1)*15));
      put(box,'b',finite(r?.ratio)?num(r.ratio)+'×':'—');
      if(r){
        const detail=r.start+' 至 '+r.end+' · 成交 '+num(r.today)+' '+unit+' · 同期均值 '+num(r.base)+' '+unit+' · 差额 '+signed(r.excess)+' '+unit;
        box.title=detail;
        box.setAttribute('aria-label',detail);
        if(cls)box.style.setProperty('--mp-weight',String(Math.min(.84,.16+Math.abs(r.ratio-1)*.58)));
      }
    });
    put(node,'small','每格为截至所示时刻的 15 分钟成交额 ÷ 同刻均值，不含 09:30 集合竞价，不跨午休。差额最大按滚动 15 分钟成交额减同期均值排序，不代表成交额最高。','mp-foot');
  }
  window.etfPulse={compare,render};
})();

;
/* In flowActive: mount once before .fa-pace, update(active()) in paint, destroy on exit. */
(() => {
  'use strict';
  const styles = ['均衡','价值','红利','质量','成长'];
  const counts = [9,4,3,1,1];
  const colors = ['#2658bb','#bf6229','#078276','#98558e','#827124'];
  const heat = ['#31639e','#accce8','#f3f5f7','#f1bd83','#b75520'];
  const finite = Number.isFinite;
  const yuan = n => Number.isSafeInteger(n) && n>=0;
  const iso = d => typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
    finite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  const decimal = new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const fmt = v => finite(v) ? decimal.format(Math.abs(v)<.005?0:v) : '—';
  const signed = v => finite(v) && v>=.005 ? '+'+fmt(v) : fmt(v);
  const tone = v => !finite(v)||Math.abs(v)<.005?'':v>0?'fa-up':'fa-down';
  const sum = values => values.length && values.every(finite) ? values.reduce((a,b)=>a+b) : null;
  const validClock = times => Array.isArray(times) && times.length===241 && times.every((t,i)=>{
    const n=570+i+(i>120?90:0);
    return t===String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  });

  function source(data,stamps,asOf,knownBy) {
    const {products,clock,calendar,tapes,styleTurn,gaps}=data;
    const cut=knownBy===undefined?asOf??null:knownBy;
    if(!validClock(clock)||!Array.isArray(calendar)||!Array.isArray(tapes)||!styleTurn||
       [asOf,cut].some(d=>d!=null&&!iso(d))||
       !calendar.every((d,i)=>iso(d)&&(!i||d>calendar[i-1])))return;
    const codes=Object.keys(products||{});
    const groups=styles.map(s=>codes.filter(k=>products[k]?.[1]===s));
    if(codes.length!==sum(counts)||groups.some((g,i)=>g.length!==counts[i]))return;
    const archived=new Map(tapes.map(x=>[x.day,x]));
    if(archived.size!==tapes.length)return;
    const gap=new Set(gaps);
    const receipt=d=>iso(stamps?.[d])&&d<=stamps[d]&&(!cut||stamps[d]<=cut)?stamps[d]:null;
    const eligible=d=>calendar.includes(d)&&!gap.has(d)&&!!receipt(d)&&archived.has(d);
    const perStyle=x=>{
      if(!Array.isArray(x.rows)||!x.rows.every(Array.isArray))return;
      const rows=new Map(x.rows.map(r=>[r[0],r[1]]));
      if(rows.size!==codes.length||x.rows.length!==codes.length)return;
      const money=groups.map(g=>g.map(k=>rows.get(k)));
      if(money.some(v=>!v.every(yuan)))return;
      return money.map(sum);
    };

    // styleTurn already contains cumulative yuan. A missing tail is not a flat close.
    const curves=(day,n)=>{
      const tape=archived.get(day);
      if(!eligible(day)||tape.time!=='15:00'||tape.amount?.length!==241)return styles.map(()=>null);
      const end=n===241?perStyle(tape):null;
      return styles.map((style,k)=>{
        const v=styleTurn[day]?.[style];
        if(!Array.isArray(v)||v.length<n||v.length>241)return null;
        const line=v.slice(0,n);
        for(let i=0;i<n;i++)if(!yuan(line[i])||(i&&line[i]<line[i-1]))return null;
        // The projection rounds both individual products and aggregate totals to yuan.
        if(n===241&&(!end||Math.abs(line.at(-1)-end[k])>(counts[k]+1)/2))return null;
        return line;
      });
    };
    let liveDay,liveLines;
    return x=>{
      if(!iso(x?.day)||(asOf&&x.day>asOf)||(cut&&x.day>cut))return;
      const day=x.day,n=clock.indexOf(x.time)+1;
      if(!n||!Array.isArray(x.amount)||x.amount.length!==n||!x.amount.every(yuan))return;
      const days=calendar.filter(d=>d<day).slice(-20),previous=days.at(-1);
      const live=!archived.has(day);
      let lines;
      if(live){
        if(cut||asOf||!iso(x.previous)||x.previous>=day||day<=tapes.at(-1)?.day)return;
        const amounts=perStyle(x);
        if(!amounts||Math.abs(sum(amounts)-sum(x.amount))>(n+codes.length)/2)return;
        // Live projections contain current product totals, not minute-by-style histories.
        if(liveDay!==day||liveLines[0].length>n){
          liveDay=day;
          liveLines=styles.map(()=>[]);
        }
        lines=liveLines.map((a,k)=>{
          while(a.length<n)a.push(null);
          a[n-1]=amounts[k];
          return a.slice();
        });
      }else{
        if(!eligible(day))return;
        lines=curves(day,n);
        const last=sum(lines.map(v=>v?.at(-1)));
        if(finite(last)&&Math.abs(last-sum(x.amount))>(n+styles.length)/2)return;
      }
      const adjacent=!live||previous===x.previous;
      const past=adjacent?days.map(d=>curves(d,241)):[];
      const coverage=styles.map((_,k)=>past.filter(row=>row[k]).length);
      const means=styles.map((_,k)=>coverage[k]===20?
        Array.from({length:n},(_,i)=>sum(past.map(row=>row[k][i]))/20):null);
      return {day,live,cut,asOf,clock:clock.slice(0,n),lines,means,prior:past.at(-1),coverage,adjacent,
        historic:day<tapes.at(-1)?.day,
        previous:live?x.previous:previous,priorStamp:adjacent&&previous?receipt(previous):null,
        stamp:live?null:receipt(day),start:days.length===20&&adjacent?days[0]:null};
    };
  }

  function metrics(sample,end) {
    const rows=styles.map((style,k)=>{
      const actual=sample.lines[k]?.[end],base=sample.means[k]?.[end];
      return {style,k,actual,base,delta:finite(actual)&&finite(base)?actual-base:null};
    });
    const base=sum(rows.map(r=>r.base)),delta=sum(rows.map(r=>r.delta));
    const points=v=>finite(delta)&&base>0?100*v/base:null;
    for(const r of rows)r.points=points(r.delta);
    const ranked=rows.filter(r=>finite(r.delta)).sort((a,b)=>b.delta-a.delta||a.k-b.k);
    return {ranked,delta,rate:points(delta),covered:rows.filter(r=>finite(r.actual)).length};
  }

  function plot(sample,end,box) {
    const axis=sample.clock.slice(0,end+1),tiles=[];
    const multiple=(k,i)=>{
      const a=sample.lines[k]?.[i],b=sample.means[k]?.[i];
      return finite(a)&&b>0?a/b:null;
    };
    const series=styles.map((name,k)=>{
      const values=axis.map((_,i)=>{
        const v=sample.lines[k]?.[i],ratio=multiple(k,i);
        if(finite(ratio))tiles.push([i,k,ratio]);
        return finite(v)?v/1e4:null;
      });
      return {type:'line',name,data:values,color:colors[k],connectNulls:false,lineStyle:{width:2},
        showSymbol:sample.live||end<2,symbol:'circle',symbolSize:4,showAllSymbol:true};
    });
    series.push({name:'同刻倍数',type:'heatmap',xAxisIndex:1,yAxisIndex:1,data:tiles,
      progressive:0,emphasis:{disabled:true},tooltip:{trigger:'item'}});
    const formatter=params=>{
      const i=Array.isArray(params)?params[0]?.dataIndex:params.value?.[0];
      if(!Number.isInteger(i)||!axis[i])return '';
      return [axis[i]+' · 累计（万） / 同刻倍数',...styles.map((s,k)=>{
        const a=sample.lines[k]?.[i],m=multiple(k,i);
        return s+'   '+(finite(a)?fmt(a/1e4):'—')+'   /   '+(finite(m)?fmt(m)+'×':'—');
      })].join('\n');
    };
    const tick=i=>{
      const gap=Math.ceil(end*43/Math.max(1,(box?.clientWidth||560)-90));
      const step=[1,5,10,15,30,60,120].find(n=>n>=gap)||240;
      return i===0||i===end||i%step===0&&end-i>=gap;
    };
    const xAxis=[0,1].map(gridIndex=>({
      type:'category',gridIndex,data:axis,boundaryGap:true,axisTick:{show:false},
      axisLine:{lineStyle:{color:'#cfd9e6'}},axisLabel:{show:gridIndex===1,hideOverlap:true,
        showMinLabel:true,showMaxLabel:true,color:'#526682',fontSize:10,interval:tick}
    }));
    const graphic=[{type:'text',left:3,top:202,silent:true,
      style:{text:'同刻倍数 · 前20日均值为 1.00×',fill:'#52677e',fontSize:12}}];
    if(!tiles.length){
      const text=sample.coverage.every(n=>n<20)?'前20日未核齐，倍数留空':'暂无可比的同刻倍数';
      graphic.push({type:'text',left:'center',top:274,z:10,silent:true,
        style:{text,fill:'#52677e',fontSize:12,backgroundColor:'#f5f8fc',padding:[5,8]}});
    }
    return {
      animation:false,legend:{data:styles,top:0,left:'center',itemWidth:13,itemHeight:8,
        itemGap:9,textStyle:{fontSize:11,color:'#405570'},selectedMode:false},
      grid:[{left:72,right:18,top:52,height:138},{left:72,right:18,top:228,bottom:30}],
      graphic,
      xAxis,yAxis:[
        {type:'value',name:'累计（万元）',min:0,splitNumber:3,nameTextStyle:{align:'left',color:'#52677e',fontSize:11},
          axisLabel:{formatter:fmt,fontSize:10,color:'#526682'},splitLine:{lineStyle:{color:'#e9eef4'}}},
        {type:'category',gridIndex:1,data:styles,inverse:true,axisTick:{show:false},axisLine:{show:false},
          axisLabel:{color:'#425a74',fontSize:11,formatter:s=>s+' '+counts[styles.indexOf(s)]+'只'},
          splitLine:{show:true,lineStyle:{color:'#e9eef4'}}}
      ],
      visualMap:{type:'piecewise',show:false,dimension:2,seriesIndex:styles.length,
        pieces:[{lt:.75,color:heat[0]},{gte:.75,lt:1,color:heat[1]},{value:1,color:heat[2]},
          {gt:1,lt:1.5,color:heat[3]},{gte:1.5,color:heat[4]}]},
      tooltip:{trigger:'axis',renderMode:'richText',confine:true,formatter,textStyle:{fontSize:12}},
      axisPointer:{link:[{xAxisIndex:'all'}]},series
    };
  }

  function el(tag,text,parent,cls) {
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    parent.append(node);
    return node;
  }

  function ranking(target,sample,end,report) {
    const {ranked,delta,rate,covered}=report;
    target.replaceChildren();
    const line=el('div',null,target,'fap-lead');
    el('strong','超额成交贡献',line);
    el('span',sample.clock[end]+' · '+covered+' / 5 类有观测',line);
    if(!ranked.length){
      el('p','同刻对照未核齐，暂无贡献排名。',target,'fa-note');
      return;
    }
    const caption=finite(delta)?'合计 '+signed(delta/1e4)+' 万元'+(finite(rate)?'（'+signed(rate)+'%）':''):
      '仅列可比的 '+ranked.length+' 类，合计待核';
    el('b',caption,target,'fap-total '+(finite(delta)?tone(delta/1e4):''));
    const labels=el('div',null,target,'fap-item fap-label');
    for(const label of ['风格','相对均值','增减（万）','贡献（百分点）'])el('span',label,labels);
    const peak=Math.max(...ranked.map(r=>Math.abs(r.delta)));
    const list=el('ol',null,target,'fap-list');
    for(const r of ranked){
      const li=el('li',null,list,'fap-item');
      li.dataset.style=r.style;
      el('span',r.style,li);
      const track=el('span',null,li,'fap-track');
      track.setAttribute('aria-hidden','true');
      const bar=el('i',null,track,r.delta<0?'fap-negative':'');
      bar.style.width=(peak?50*Math.abs(r.delta)/peak:0)+'%';
      el('b',signed(r.delta/1e4),li,tone(r.delta/1e4));
      el('span',signed(r.points),li,tone(r.points));
    }
    el('p','增减额按当日累计减前20日同刻均值排序；贡献百分点以全样本同刻均值为分母。成交放量不代表净买入。',target,'fa-note');
  }

  const instances=new WeakMap();
  window.flowActivePulse=({before,data,asOf,knownBy,onPoint,stamps=window.ETF_BOARDS_DATA?.receiptDays?.activeMinute})=>{
    if(!before?.parentElement||!data||!window.echarts)return;
    instances.get(before)?.destroy();
    const read=source(data,stamps,asOf,typeof knownBy==='function'?knownBy():knownBy);
    if(!read)return;
    const root=document.createElement('section');
    root.className='fa-pulse';
    before.before(root);
    const head=el('div',null,root,'fa-head');
    el('h3','五风格分时与放量贡献',head);
    const tools=el('div',null,head,'fa-tools');
    const day=el('span',null,tools);
    const pick=el('select',null,el('label','截至',tools));
    pick.setAttribute('aria-label','风格分时观察时点');
    const basis=el('p',null,root,'fa-note fap-basis');
    const layout=el('div',null,root,'fap-layout');
    const chartArea=el('div',null,layout,'fap-figure');
    const box=el('div',null,chartArea,'fap-plot');
    box.setAttribute('role','img');
    const key=el('div',null,chartArea,'fap-key');
    for(const [i,text] of ['<0.75×','0.75–1×','1.00×','1–1.5×','≥1.50×'].entries()){
      const item=el('span',null,key);
      el('i',null,item).style.backgroundColor=heat[i];
      el('span',text,item);
    }
    const board=el('div',null,layout,'fap-ranking');
    const note=el('p',null,root,'fa-note fap-scope');
    let sample,graph,stopped=false;
    const observer=new ResizeObserver(()=>{if(box.clientWidth&&graph)graph.resize()});
    observer.observe(box);

    function draw() {
      if(stopped||!sample)return;
      const end=pick.value==='latest'?sample.clock.length-1:sample.clock.indexOf(pick.value);
      if(end<0)return;
      const time=sample.clock[end];
      root.dataset.time=time;
      box.setAttribute('aria-label',sample.day+' 截至 '+time+' 五风格累计成交与前20日同刻倍数');
      if(!graph){
        graph=window.echarts.init(box,null,{renderer:'canvas'});
        graph.on('click',p=>{
          const i=p.seriesType==='heatmap'?p.value[0]:p.dataIndex;
          if(!sample?.clock[i]||!sample.lines.some(line=>finite(line?.[i])))return;
          pick.value=sample.clock[i];
          pick.onchange();
        });
      }
      const options=plot(sample,end,box);
      key.hidden=!options.series.at(-1).data.length;
      graph.setOption(options,true);
      ranking(board,sample,end,metrics(sample,end));
      // Share the verified curves, including live gaps. Never difference across a missing tick.
      const groups=Object.fromEntries(styles.map((name,k)=>{
        const v=sample.lines[k],total=v?.[end],before=end?v?.[end-1]:0;
        return [name,{total,last:finite(total)&&finite(before)?total-before:null,
          prior:sample.prior?.[k]?.[end],mean:sample.means[k]?.[end]}];
      }));
      return {day:sample.day,time,end,groups};
    }
    pick.onchange=()=>{const point=draw();if(point)onPoint?.(point)};

    function update(tape) {
      if(stopped)return;
      const pin=sample?.day===tape?.day?pick.value:'latest';
      sample=read(tape);
      if(!sample){
        root.hidden=true;
        graph?.dispose();graph=null;
        board.replaceChildren();pick.replaceChildren();
        day.textContent=basis.textContent=note.textContent='';
        box.removeAttribute('aria-label');
        delete root.dataset.time;delete root.dataset.day;
        return;
      }
      root.hidden=false;
      root.dataset.day=day.textContent=sample.day;
      const options=[new Option('最新 '+sample.clock.at(-1),'latest')];
      sample.clock.forEach((t,i)=>{
        if(sample.lines.some(line=>finite(line?.[i])))options.push(new Option(t,t));
      });
      pick.replaceChildren(...options);
      pick.value=options.some(o=>o.value===pin)?pin:'latest';
      const timing=sample.cut?'当时可知 · '+sample.cut+' 日终':sample.live?'盘中快照':
        sample.asOf||sample.historic?'事后复盘':'最新收盘';
      basis.replaceChildren();
      el('span',timing,basis);
      if(sample.stamp)el('span','本日分时 '+sample.stamp+' 可知',basis);
      if(sample.previous)el('span','前一交易日 '+sample.previous+
        (sample.priorStamp?'（'+sample.priorStamp+' 可知）':sample.adjacent?'（回执待核）':'（日历未对齐）'),basis);
      const full=sample.coverage.filter(n=>n===20).length;
      const span=sample.start?'基准 '+sample.start+' 至 '+sample.previous+'，':'';
      const missing=sample.coverage.every(n=>n===sample.coverage[0])?
        '各风格 '+sample.coverage[0]+' / 20 日':styles.map((s,i)=>s+' '+sample.coverage[i]+'/20').join('、');
      note.textContent=span+(full===5?'五类均有完整20日。':missing+'，不足20日留空。')+
        '均值为零不算倍数。质量、成长各 1 只，仅代表该样本。'+
        (sample.live?'盘中仅标实收时点，不补历史分钟。':'');
      return draw();
    }
    function destroy() {
      if(stopped)return;
      stopped=true;
      observer.disconnect();
      graph?.dispose();
      root.remove();
      instances.delete(before);
    }
    const api={update,destroy};
    instances.set(before,api);
    return api;
  };
})();

;
/* Optional same-day comparison. Only the public projection from theme_subset.py. */
(() => {
'use strict';
const names = ['芯片','半导体设备','光模块/CPO','传媒','机器人','商业航天/卫星','创新药',
               '军工','白酒','农林牧渔','高股息红利','油气','煤炭'];
const mounted = new WeakMap();
const label = '最后已核半截面，非实时、非收盘';
const pad = x => String(x).padStart(2, '0');
const clock = Array.from({length:241}, (_, i) => {
  const t = 570 + i + (i > 120 ? 90 : 0);
  return pad(Math.floor(t / 60)) + ':' + pad(t % 60);
});
const offset = 8 * 3600000;
const bjt = () => new Date(Date.now() + offset).toISOString().slice(0,10);
const dayOK = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
const exact = (o, keys) => o && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o,k));
const count = (v,max) => Number.isInteger(v) && v >= 0 && v <= max;
const cash = v => Number.isSafeInteger(v) && v >= 0 && v < 1e14;
const pct = x => Number.isFinite(x) && Math.abs(x) < 100;
const signed = x => x == null ? '未成交' : (x >= .005 ? '+' : '') + (Math.abs(x) < .005 ? 0 : x).toFixed(2) + '%';
const tone = x => x >= .005 ? 'tss-up' : x <= -.005 ? 'tss-down' : '';
const yi = v => v > 0 && v < 500000 ? '<0.01' : (v / 1e8).toFixed(2);
const short = v => v >= 1e8 ? yi(v)+'亿' : v >= 1e4 ? (v / 1e4).toFixed(1)+'万' : v+'元';

function eligible(j, asOf, current) {
  const pin = new URLSearchParams(location.search).getAll('date');
  if (!dayOK(j?.day) || (current && (!dayOK(current.day) || current.day >= j.day))) return false;
  if (pin.length && (pin.length !== 1 || pin[0] !== j.day)) return false;
  const day = asOf ?? pin[0] ?? bjt();
  return j.day === day && day <= bjt() && typeof j.received === 'string' &&
    j.received.startsWith(day+'T') && /T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d\+08:00$/.test(j.received) &&
    Date.parse(j.received) <= Date.now();
}

function valid(j) {
  if (!exact(j,['version','kind','label','day','time','observed','received','times','progress','size','covered','series']) ||
      j.version !== 1 || j.kind !== 'theme-subset' || j.label !== label || !exact(j.series, names) ||
      !count(j.size,350) || !count(j.covered,j.size-1) || j.covered === 0 ||
      !Array.isArray(j.times) || j.times.length < 1 || j.times.length > clock.length) return false;
  const n = j.times.length, am = Math.min(n,121), pm = n-am;
  if (j.time !== clock[n-1] || j.observed !== j.day+'T'+j.time+':00+08:00' ||
      Date.parse(j.received) - Date.parse(j.observed) < 60000 ||
      !exact(j.progress,['am','pm']) ||
      ![['am',am,121],['pm',pm,120]].every(([key,done,total]) => {
        const part = j.progress[key];
        return exact(part,['done','total']) && part.done === done && part.total === total;
      })) return false;
  for (let i=0; i<n; i++) if (j.times[i] !== clock[i]) return false;
  let ready = 0;
  for (const g of names) {
    const r = j.series[g];
    if (!exact(r,['size','covered','metrics']) || !count(r.size,j.size) || r.size < 2 ||
        !count(r.covered,Math.min(r.size,j.covered)) || r.size-r.covered > j.size-j.covered) return false;
    const m = r.metrics;
    if (r.covered !== r.size) {
      if (m !== null) return false;
      continue;
    }
    if (!exact(m,['amount','total','pct','trade','am','pm']) || !exact(m.trade,['counts','pct']) ||
        ![m.amount,m.pct,m.trade.counts,m.trade.pct].every(a => Array.isArray(a) && a.length === n) ||
        !cash(m.total) || !cash(m.am) || (pm ? !cash(m.pm) : m.pm !== null)) return false;
    let morning = 0, afternoon = 0, prior = 0;
    for (let i=0; i<n; i++) {
      const k = m.trade.counts[i], v = m.amount[i];
      if (!cash(v) || !pct(m.pct[i]) || !count(k,r.size) || k < prior ||
          (k ? !pct(m.trade.pct[i]) : m.trade.pct[i] !== null || v !== 0)) return false;
      if (i < 121) morning += v;
      else afternoon += v;
      prior = k;
    }
    // Each minute and each session are rounded separately to whole yuan.
    if ((!prior && m.total) || Math.abs(morning+afternoon-m.total) > (n+1)/2 ||
        Math.abs(morning-m.am) > (am+1)/2 || (pm && Math.abs(afternoon-m.pm) > (pm+1)/2) ||
        Math.abs(m.am+(m.pm ?? 0)-m.total) > (pm ? 1 : 0)) return false;
    ready++;
  }
  return ready > 0 && ready < names.length;
}

function render(j, el) {
  const root = el('section',null,null,'topic-subset');
  root.setAttribute('aria-label','主题成交快照 '+j.day+' '+j.time);
  const groups = names.map(name => ({name,...j.series[name]}));
  const ranked = groups.filter(g => g.metrics);
  const missing = groups.filter(g => !g.metrics);
  const peak = Math.max(...ranked.map(g => g.metrics.total),1);
  const header = el('div',null,root,'tss-head');
  el('h3','主题成交快照',header);
  const when = el('time',j.day+' '+j.time,header);
  when.dateTime = j.observed;
  el('span',label,header,'tss-stamp');
  el('span','北京时间 '+j.received.slice(11,19)+' 收到',header,'tss-received');
  const summary = el('div',null,root,'tss-summary');
  const info = el('div',null,summary,'tss-info');
  el('strong',ranked.length+' / '+names.length+' 组可比',info);
  el('span','样本覆盖 '+j.covered+' / '+j.size+' 只',info);
  const sessions = el('div',null,summary,'tss-sessions');
  for (const [key,txt] of [['am','上午'],['pm','下午']]) {
    const {done,total} = j.progress[key], item = el('span',null,sessions);
    el('span',txt,item);
    const progress = el('progress',null,item);
    progress.max = total;
    progress.value = done;
    progress.setAttribute('aria-label',txt+'分时进程');
    el('span',done+'/'+total,item);
  }
  const gaps = el('div',null,root,'tss-gaps');
  el('strong','样本未齐，不参与排名',gaps);
  for (const g of missing) {
    const note = el('span',g.name+' '+g.covered+'/'+g.size+' 只',gaps);
    note.dataset.theme = g.name;
  }

  const table = el('div',null,root,'tss-table');
  table.setAttribute('role','table');
  table.setAttribute('aria-label','同刻成交与等权涨跌');
  const row = (parent,cls) => {
    const node = el('div',null,parent,'tss-grid '+cls);
    node.setAttribute('role','row');
    return node;
  };
  const top = row(table,'tss-top'), sorters = new Map();
  for (const [cls,txt,key] of [['name','主题'],['amount','累计成交','total'],
    ['quote','报价等权','quote'],['trade','成交等权','trade'],
    ['count','已成交'],['cover','样本覆盖'],['spark','分钟成交']]) {
    const head = el('div',null,top,'tss-'+cls);
    head.setAttribute('role','columnheader');
    if (!key) el('span',txt,head);
    else {
      const b = el('button',txt,head);
      b.type = 'button';
      b.title = '按'+txt+'排序';
      el('span',null,b,'tss-direction').setAttribute('aria-hidden','true');
      b.onclick = () => sort(key);
      sorters.set(key,head);
    }
    if (key === 'total') el('span','（亿元）',head,'tss-unit');
    if (cls === 'spark') el('span',j.times[0]+' 至 '+j.time,head);
  }
  const rows = el('div',null,table,'tss-rows');
  rows.setAttribute('role','rowgroup');
  const n = j.times.length, tracks = [];
  let active = -1;
  function select(i) {
    i = Math.max(0,Math.min(i,n-1));
    if (active === i) return;
    active = i;
    root.style.setProperty('--tss-cursor',((i+.5)*100/n)+'%');
    for (const {node,readout,values} of tracks) {
      const amount = short(values[i]);
      readout.textContent = j.times[i]+' '+amount;
      node.setAttribute('aria-valuenow',i+1);
      node.setAttribute('aria-valuetext',j.times[i]+' 成交 '+values[i].toLocaleString('zh-CN')+' 元');
    }
  }
  function spark(cell,g) {
    const values = g.metrics.amount, max = Math.max(...values,1);
    const node = el('div',null,cell,'tss-track');
    node.tabIndex = 0;
    node.setAttribute('role','slider');
    node.setAttribute('aria-label',g.name+' 分钟成交');
    node.setAttribute('aria-valuemin',1);
    node.setAttribute('aria-valuemax',n);
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg'), path = document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 '+n+' 24');
    svg.setAttribute('preserveAspectRatio','none');
    svg.setAttribute('aria-hidden','true');
    path.setAttribute('d',values.map((v,i) => v ? 'M'+(i+.5)+' 24v-'+Math.max(1,v*24/max).toFixed(2) : '').join(' '));
    path.setAttribute('stroke-width',n > 80 ? '1' : '.76');
    svg.append(path);
    node.append(svg);
    tracks.push({node,values,readout:el('span',null,cell,'tss-readout')});
    const point = e => {
      const box = node.getBoundingClientRect();
      if (box.width) select(Math.floor((e.clientX-box.left)*n/box.width));
    };
    node.onpointermove = node.onpointerdown = point;
    node.onpointerleave = e => { if (e.pointerType === 'mouse') select(n-1); };
    node.onblur = () => select(n-1);
    node.onkeydown = e => {
      const step = {ArrowLeft:active-1,ArrowRight:active+1,ArrowUp:active+1,ArrowDown:active-1,
                    Home:0,End:n-1,Escape:n-1};
      if (Object.hasOwn(step,e.key)) { e.preventDefault(); select(step[e.key]); }
    };
  }

  for (const g of ranked) {
    const m = g.metrics, line = row(rows,'tss-row');
    line.dataset.theme = g.name;
    const field = (cls,caption) => {
      const node = el('div',null,line,'tss-'+cls);
      node.setAttribute('role','cell');
      if (caption) el('span',caption,node,'tss-mini');
      return node;
    };
    const name = field('name');
    g.line = line;
    g.rank = el('span',null,name,'tss-rank');
    el('strong',g.name,name);
    g.total = m.total;
    g.quote = m.pct.at(-1);
    g.trade = m.trade.pct.at(-1);
    const amount = field('amount');
    amount.title = '累计 '+m.total.toLocaleString('zh-CN')+' 元，上午 '+short(m.am)+
      (m.pm == null ? '' : '，下午 '+short(m.pm));
    const bar = el('div',null,amount,'tss-bar');
    el('i',null,bar).style.width = (100*m.total/peak)+'%';
    const value = el('strong',yi(m.total),amount);
    el('span',' 亿',value,'tss-mini');
    el('span',signed(g.quote),field('quote','报价等权'),tone(g.quote));
    el('span',signed(g.trade),field('trade','成交等权'),tone(g.trade));
    el('span',m.trade.counts.at(-1)+' 只',field('count','已成交'));
    el('span',g.covered+'/'+g.size,field('cover','样本覆盖'));
    spark(field('spark'),g);
  }
  let order, desc;
  function sort(key) {
    desc = key === order ? !desc : true;
    order = key;
    for (const [id,head] of sorters) {
      head.setAttribute('aria-sort',key === id ? desc ? 'descending' : 'ascending' : 'none');
      head.querySelector('.tss-direction').textContent = key === id ? desc ? '↓' : '↑' : '↕';
    }
    ranked.sort((a,b) => {
      const x = a[key], y = b[key];
      if (x == null || y == null) return Number(x == null)-Number(y == null);
      return (desc ? y-x : x-y) || names.indexOf(a.name)-names.indexOf(b.name);
    });
    ranked.forEach((g,i) => {
      g.rank.textContent = g[key] == null ? '·' : pad(i+1);
      rows.append(g.line);
    });
  }
  sort('total');
  select(n-1);
  el('p','成交额按主题比较，不跨组加总。分钟柱按各组峰值缩放；成交等权仅计入当日已有成交的样本。',root,'tss-note');
  return root;
}

// lib belongs to the host. The comparison uses one SVG path per complete group.
window.topicSubset = ({data,body,el,lib,asOf,current}) => {
  mounted.get(body)?.dispose();
  const j = data?.topicSubset;
  if (!eligible(j,asOf,current) || !valid(j)) return null;
  const node = render(j,el);
  const before = body.matches('.topic-view') ? body.firstChild : body.querySelector(':scope > .topic-view');
  body.insertBefore(node,before);
  let closed = false, timer;
  function dispose() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange',check);
    window.removeEventListener('pageshow',check);
    window.removeEventListener('popstate',check);
    mounted.delete(body);
    node.remove();
  }
  function check() {
    if (!eligible(j,asOf,current) || data.topicSubset !== j) dispose();
  }
  function update(t) {
    if (closed) return;
    current = t;
    check();
  }
  const handle = {update,dispose};
  mounted.set(body,handle);
  if (!asOf && !new URLSearchParams(location.search).has('date')) {
    const midnight = Date.parse(j.day+'T00:00:00+08:00') + 86400000;
    timer = setTimeout(dispose,Math.max(0,midnight-Date.now()));
  }
  document.addEventListener('visibilitychange',check);
  window.addEventListener('pageshow',check);
  window.addEventListener('popstate',check);
  return handle;
};
})();

;
/* Compare activity, not net purchases. Each tile uses its own complete, validated tape. */
(() => {
'use strict';
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const when=(ms=0)=>new Date(Date.now()-ms).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'});
const n2=new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const pct=v=>(v>=.005?'+':'')+n2.format(Math.abs(v)<.005?0:v)+'%';
const row=(name,href,amount,base,meta='')=>({
  name,href,amount,total:sum(amount),base,meta,pace:base>0?100*(sum(amount)/base-1):null,
});
const ingest={
  minute(j,env,live){
    const {data,flow,api,clock}=env;
    if(!live){
      const m=flow.intraday?.[flow.asof];
      if(!m||m.n!==20||m.times?.length!==clock.length||!m.times.every((t,i)=>t===clock[i])||
         !m.amount.every(v=>Number.isFinite(v)&&v>=0)||m.amount.length!==clock.length)return;
      const b=ETFBoards.fixedMinutes(data,flow,flow.asof);
      return row('宽基 · 20 只','#minute',m.amount,b?.mean.at(-1));
    }
    const {summary:s}=api.minute.checkDesk(j);
    const mean=s.mean?.every((v,i)=>!i||v>=s.mean[i-1])?s.mean.at(-1):null;
    return row('宽基 · 20 只','#minute',s.amount,mean);
  },
  active(j,env,live){
    const {data,clock,api}=env,a=data.flowActive,codes=Object.keys(a.products).sort();
    const test=x=>api.active.checked(x,clock,codes);
    const checked=d=>{
      const stamp=data.receiptDays?.activeMinute?.[d],x=a.tapes.find(t=>t.day===d);
      return x?.time==='15:00'&&d<=stamp&&stamp<=when().slice(0,10)&&!a.gaps?.includes(d)?test(x):null;
    };
    const x=live?test(j):checked(env.flow.asof);
    if(!x||live&&(!/^\d{4}-\d\d-\d\d$/.test(x.previous)||x.previous>=x.day))return;
    const ds=a.calendar.filter(d=>d<x.day).slice(-20);
    const history=ds.length===20&&(!live||x.previous===ds.at(-1))?ds.map(checked):[];
    const basis=history.length===20&&history.every(Boolean)?
      sum(history.map(t=>sum(t.amount.slice(0,x.amount.length))))/20/1e8:null;
    return row('主动 · '+codes.length+' 只','#activeETF',x.amount.map(v=>v/1e8),basis);
  },
  theme(j,env,live){
    const {data,clock,api}=env,t=api.theme;
    const x=t.inspect(live?j:data.topicTapes.find(r=>r.day===env.flow.asof),clock);
    if(live&&(x.pool.universe!==x.sessions.at(-1)||[x.pool.mappedOn,x.pool.lofOn,x.pool.knownOn].some(d=>d>x.day)))return;
    // Groups overlap. Never compute a market total by adding them.
    const name=t.names.reduce((a,b)=>x.series[b].total>x.series[a].total?b:a);
    const n=x.pool.groups[name].length;
    const ref=t.referenceAt(x,data.topicTapes,data.topicProfiles,name,20);
    const item=row('主题居首 · '+name,'#boards/theme/'+encodeURIComponent(name),
      x.series[name].amount.map(v=>v/1e8),null,n+' 只，其中 ETF '+x.series[name].etfs+' 只、LOF '+(n-x.series[name].etfs)+' 只');
    item.total=x.series[name].total/1e8;
    item.pace=ref?.delta??null;
    if(ref&&!ref.whole){
      item.scope='可比 '+ref.n+' / '+n+' 只';
      item.meta+='；可比 '+ref.n+' 只成交 '+n2.format(ref.value/1e8)+' 亿元';
    }
    return item;
  }
};
const routes={minute:['desks','desk','宽基'],active:['actives','active','主动'],theme:['themes','themes','主题']};
function continuous(kind,api,prior,next){
  if(!prior)return true;
  if(kind==='theme')return api.theme.continues(prior,next);
  if(kind==='minute')return api.minute.continues(prior,next);
  const same=(x,y)=>x.every((v,i)=>v===y[i]);
  return prior.day===next.day&&same(prior.amount,next.amount)&&same(prior.pct,next.pct)&&prior.previous===next.previous;
}
function mark(parent,tag,cls,text){
  const item=document.createElement(tag);item.className=cls;
  if(text!==undefined)item.textContent=text;
  parent.append(item);return item;
}
function spark(node,amount,clock){
  // Sixteen trading segments with the opening print included in the first one.
  const bars=[];
  for(let i=0;i<16;i++){
    const start=i?i*15+1:0,end=Math.min(15*(i+1)+1,amount.length);
    if(end>start)bars.push({v:sum(amount.slice(start,end)),a:clock[start],b:clock[end-1]});
  }
  const high=Math.max(...bars.map(x=>x.v),.00000001);
  const strip=mark(node,'span','ts-spark');
  strip.setAttribute('aria-hidden','true');
  for(let i=0;i<16;i++){
    const b=bars[i],bar=mark(strip,'i',!b?'blank':b.v===high?'peak':'');
    if(b){
      bar.style.height=b.v?Math.max(5,100*b.v/high)+'%':'1px';
      bar.title=b.a+' 至 '+b.b+' · '+n2.format(b.v)+' 亿元';
    }
  }
}
window.flowTapeStrip=(root,flow,data)=>{
  const api=window.flowTapeInputs,clock=window.ETFBoards?.tradingMinutes;
  if(!api||!clock||!data||flow.asof!==data.asof)return;
  const env={api,clock,data,flow},items=Object.keys(routes);
  const block=mark(root,'section','tape-strip');
  block.setAttribute('aria-label','ETF 二级成交概览');
  const header=mark(block,'div','ts-head');
  const title=mark(header,'strong',''),status=mark(header,'span','ts-when');
  mark(header,'span','ts-legend','累计成交额 · 较前20日同刻 · 非净申购');
  const links=mark(block,'div','ts-grid');
  const sealed={},latest={},pending={},mayRead=Object.fromEntries(items.map(k=>[k,ETFBoards.tapeReader()]));
  let stopped=false;
  function paint(){
    if(stopped)return;
    const today=when().slice(0,10),limit=when(60000).slice(11,16);
    const current=items.filter(k=>latest[k]?.day===today);
    const live=current.length>0,rows=live?latest:sealed;
    const times=current.map(k=>rows[k].time);
    const close=times.length===items.length&&times.every(t=>t==='15:00');
    const date=live?today:flow.asof;
    title.textContent=live&&!close?(limit>='15:00'?'ETF 盘末成交':'ETF 盘中成交'):'ETF 成交回看';
    const tip=clock.findLast(t=>t<=limit);
    const late=live&&current.some(k=>{
      const lag=clock.indexOf(tip)-clock.indexOf(rows[k].time);
      return lag>2||lag>0&&(tip==='11:30'||tip==='15:00');
    });
    status.textContent=date+(late?' · 部分时点滞后':live&&!close?limit>='11:30'&&limit<'13:01'?' · 午间':'':live?' · 15:00 分时':' · 15:00');
    block.dataset.date=date;
    block.hidden=!items.some(k=>rows[k]?.day===date);
    for(const k of items){
      const old=links.querySelector('[data-feed="'+k+'"]');
      const item=rows[k]?.day===date?rows[k]:null;
      const key=date+' '+(item?.time||'pending')+' '+(live&&!close?'live':'close')+' '+(item?.checking?'check':'done');
      if(old?.dataset.stamp===key)continue;
      const node=document.createElement(item?'a':'div');node.dataset.feed=k;node.dataset.stamp=key;
      node.className='ts-tile';
      if(old)old.replaceWith(node);else links.append(node);
      if(!item){
        mark(node,'span','ts-title',routes[k][2]+'成交');
        mark(node,'span','ts-none','同日数据待核');continue;
      }
      node.href=item.href;
      const tag=mark(node,'span','ts-title');
      mark(tag,'b','',item.name);
      if(live&&!close)mark(tag,'time','',item.time);
      const val=mark(node,'span','ts-value');
      mark(val,'strong','',n2.format(item.total));mark(val,'small','','亿');
      const active=Number.isFinite(item.pace);
      const label=active?pct(item.pace):item.checking?'均值待核':'同刻不可比';
      const trend=mark(val,'span','ts-delta'+(!active?'':item.pace>=.005?' higher':item.pace<=-.005?' lower':''),label);
      if(item.scope)mark(trend,'small','ts-scope',item.scope);
      node.title=[item.name,date,item.time,item.meta,'分段成交（15分钟）'].filter(Boolean).join(' · ');
      spark(node,item.amount,clock);
    }
  }
  for(const k of items)try{
    const ready=ingest[k](null,env,false);
    if(ready&&ready.amount.length===clock.length)sealed[k]={...ready,day:flow.asof,time:'15:00'};
  }catch{ /* Never borrow another basket's date or amount. */ }
  paint();
  if(location.protocol!=='https:'||flow.detail)return;
  // A restored 20-day basket can change independently of today's trades.
  let baseline=null;
  function compareDesk(item,prior){
    const {ref,summary:s}=item.doc, mean=s.mean;
    if(!prior)baseline=null;
    if(!Number.isFinite(item.pace))return;
    if(!prior||baseline?.ref===ref&&baseline.mean.every((v,i)=>i>=mean.length||v===mean[i])){
      if(!baseline||baseline.mean.length<mean.length)baseline={ref,mean};
      return;
    }
    item.checking=true;
    item.pace=null;
  }
  async function verifyMean(item,signal){
    const d=item.doc;
    try{
      const res=await fetch(mayRead.minute.url(api.minute.base+'refs/'+d.ref+'.json'),{signal,credentials:'omit',
        cache:'no-store',referrerPolicy:'no-referrer'});
      if(!res.ok)return;
      const {mean}=api.minute.checkRef(await res.json(),d);
      if(stopped||latest.minute!==item||item.day!==when().slice(0,10)||!mean||
         !mean.every((v,i)=>i===0||v>=mean[i-1])||
         !d.summary.mean.every((v,i)=>v===mean[i])||
         baseline?.ref===d.ref&&!baseline.mean.every((v,i)=>v===mean[i]))return;
      baseline={ref:d.ref,mean};
      item.checking=false;
      item.pace=100*(item.total/mean[d.summary.times.length-1]-1);
      paint();
    }catch{ /* Retain turnover even if the new reference has not arrived. */ }
  }
  async function pull(k,day,target,limit){
    const [dir,head]=routes[k];
    const controller=pending[k]=new AbortController();
    const timer=setTimeout(()=>controller.abort(),11000);
    const ymd=day.replaceAll('-',''),hm=target.replace(':','');
    try{
      if(k==='minute'&&latest.minute?.checking&&latest.minute.day===day&&latest.minute.time===target){
        await verifyMean(latest.minute,controller.signal);
        return;
      }
      for(const path of [dir+'/'+ymd+'/'+hm+'.json',head+'.json?at='+ymd+hm]){
        if(stopped||controller.signal.aborted)break;
        try{
          const res=await fetch(mayRead[k].url(api[k].base+path),{signal:controller.signal,credentials:'omit',
            cache:'no-store',referrerPolicy:'no-referrer'});
          if(!res.ok)continue;
          const doc=await res.json(),desk=k==='minute';
          const slot=desk?doc.summary?.times?.at(-1):doc.time;
          if(stopped||day!==when().slice(0,10)||(desk?doc.summary?.day:doc.day)!==day||
             (desk?('day' in doc||'time' in doc):'summary' in doc)||
             !clock.includes(slot)||slot>limit||path.includes('/')&&slot!==target)continue;
          const prior=latest[k]?.day===day?latest[k]:null;
          if(prior&&slot<=prior.time)continue;
          const result=ingest[k](doc,env,true);
          if(!result||!continuous(k,api,prior?.doc,doc))continue;
          const item={...result,day,time:slot,doc};
          if(desk)compareDesk(item,prior);
          latest[k]=item;
          paint();
          if(item.checking)await verifyMean(item,controller.signal);
          break;
        }catch{ /* Keep this stream's last complete observation. */ }
      }
    }finally{clearTimeout(timer);delete pending[k]}
  }
  function watch(){
    if(document.hidden||stopped)return;
    const wall=when(),day=wall.slice(0,10),cut=when(75000);
    if(block.dataset.date!==flow.asof&&block.dataset.date!==day)paint();
    if(day<=flow.asof||day!==cut.slice(0,10)||new Date(day+'T00:00Z').getUTCDay()%6===0)return;
    const target=clock.findLast(t=>t<=cut.slice(11,16));
    if(!target)return;
    for(const k of items){
      const received=latest[k]?.day===day&&!latest[k].checking?latest[k].time:null;
      if(pending[k]||!mayRead[k](wall,target,received))continue;
      pull(k,day,target,when(60000).slice(11,16));
    }
    paint();
  }
  watch();
  const stop=ETFBoards.watchMinute(watch);
  return ()=>{stopped=true;stop();for(const c of Object.values(pending))c.abort()};
};
})();

;
// Shared by the relay, the dated replay and the standalone minute monitor.
(() => {
  'use strict';
  const finite=Number.isFinite, validDay=s=>/^\d{4}-\d\d-\d\d$/.test(s);
  const number=x=>finite(x)?x.toFixed(2):'暂无';
  function indexPath(day,code,archive=window.FLOW?.intraday||window.ETF_INDEX_REPLAY){
    const snapshot=archive?.[day];
    if(!snapshot?.times?.length||!snapshot.returns?.[code])return [];
    return ETFBoards.minuteProjection(snapshot.times).align(snapshot.returns[code]);
  }
  function rosterChange(day,selection,codes){
    if(!codes?.length||selection!=='all'&&!selection?.startsWith('g:'))return null;
    const data=window.ETF_BOARDS_DATA;
    const record=window.FLOW?.intraday?.[day]||window.ETF_INDEX_REPLAY?.[day];
    const checked=data&&window.flowTurnover?.checked?.({data,knownBy:null},data.minutes?.find(m=>m.day===day));
    const before=record?.members||checked?.rows.map(r=>[r.code,r.name,r.group,r.cash]);
    if(!record||before?.length!==20||new Set(before.map(r=>r?.[0])).size!==20)return null;
    const all=selection==='all',group=selection.slice(2);
    const cohort=before.filter(r=>all||r[2]===group),old=cohort.map(r=>r[0]);
    const added=codes.filter(k=>!old.includes(k)),removed=old.filter(k=>!codes.includes(k));
    if(!added.length&&!removed.length)return null;
    // A two-member group may have a checked daily record but no archived group curve.
    const values=all?record.amount:cohort.map(r=>r[3]);
    if(!values?.length||all&&values.length!==ETFBoards.tradingMinutes.length||!values.every(v=>finite(v)&&v>=0))return null;
    return {added,removed,total:values.reduce((a,b)=>a+b,0)};
  }
  function build({past,now,cumulative,indexName,selection,codes}){
    const ticks=ETFBoards.tradingMinutes,rows=[],times=[],amount=[],moves=[],marks=[],boundaries=[];
    const cutoff=Math.min(ticks.length,now.values.length);
    const days=Object.keys(past).filter(d=>validDay(d)&&d<now.day).sort().slice(-2);
    const slices=[...days.map(d=>({...past[d],day:d})),now];
    slices.forEach(({day,values=[],prices=[],running},i)=>{
      if(i){boundaries.push(times.length);times.push('');amount.push(null);moves.push(null)}
      const start=times.length;
      let sum=0;
      const taken=Math.min(ticks.length,values.length);
      const cash=ticks.map((t,j)=>{
        const x=values[j],v=finite(x)&&x>=0?x:null;
        times.push(day+' '+t);
        sum=finite(v)&&finite(sum)?sum+v:null;
        amount.push(cumulative?(running?running[j]??null:sum):v);
        moves.push(finite(prices[j])?prices[j]:null);
        return v;
      });
      const [peak]=ETFBoards.minuteLens(ticks.slice(0,taken),cash,prices);
      if(peak)marks.push([{xAxis:start+ticks.indexOf(peak.start),itemStyle:{color:'rgba(219,132,39,.15)'}},{xAxis:start+ticks.indexOf(peak.end)}]);
      const n=i===slices.length-1?taken:ticks.length;
      const valid=cash.slice(0,n).filter(finite).length,quotes=prices.slice(0,n).filter(finite).length;
      const part=cash.slice(0,cutoff);
      const same=cutoff&&part.every(finite)?part.reduce((s,x)=>s+x,0):null;
      const change=day===now.day?null:rosterChange(day,selection,codes);
      rows.push({day,n,valid,quotes,peak,same,change,total:valid===n&&n?cash.slice(0,n).reduce((s,x)=>s+x,0):null});
    });
    // Contrast complete, same-clock 15-minute windows. Never bridge lunch or an overnight break.
    let burst=null;
    if(days.length===2){
      for(let j=1;j+14<now.values.length;j++){
        if(j<=120&&j+14>120)continue;
        const sums=slices.map(x=>{
          const a=x.values?.slice(j,j+15);
          return a?.length===15&&a.every(v=>finite(v)&&v>=0)?a.reduce((s,v)=>s+v,0):null;
        });
        if(!sums.every(finite)||!sums[0]||!sums[1])continue;
        const avg=(sums[0]+sums[1])/2,excess=sums[2]-avg;
        if(excess<=0||burst&&excess<=burst.excess)continue;
        const a=now.prices?.[j],b=now.prices?.[j+14];
        burst={start:ticks[j],end:ticks[j+14],total:sums[2],avg,excess,multiple:sums[2]/avg,delta:finite(a)&&finite(b)?b-a:null};
      }
    }
    const leader=burst?'同刻增量最大：'+burst.start+' 至 '+burst.end+' 成交 '+number(burst.total)+' 亿元，较前两日同刻均值多 '+number(burst.excess)+' 亿元（'+number(burst.multiple)+' 倍）'+(finite(burst.delta)?'，'+indexName+'首末涨幅差 '+(burst.delta>0?'+':'')+number(burst.delta)+' 个百分点':'')+'。':'';
    const end=ticks[cutoff-1]||'—',last=rows.at(-1);
    const mean=rows.length===3&&rows.slice(0,2).every(r=>finite(r.same))?(rows[0].same+rows[1].same)/2:null;
    const comparison=finite(last.same)&&mean>0?(last.same/mean-1)*100:null;
    const coverage=rows.filter(r=>r.quotes<r.n||r.valid<r.n).map(r=>r.day.slice(5)+' 成交 '+r.valid+'/'+r.n+'，指数 '+r.quotes+'/'+r.n+' 点。').join('');
    const shift=rows.findLast(r=>r.change&&finite(r.total));
    let swap='';
    if(shift){
      const {added,removed,total}=shift.change;
      const changes=(list,verb)=>list.length?verb+(list.length<3?list.map(s=>s.slice(0,6)).join('、'):list.length+' 只'):'';
      const why=added.length===1&&removed.length===1?removed[0].slice(0,6)+' 换为 '+added[0].slice(0,6):
        [changes(added,'调入 '),changes(removed,'调出 ')].filter(Boolean).join('、');
      swap=shift.day.slice(5)+' 全天按原名单 '+number(total)+' 亿，按所选日名单 '+number(shift.total)+' 亿（'+why+'）。';
    }
    const caption=(rows.length<3?'仅有 '+rows.length+' 个交易日可对照。':'')+leader+swap+coverage+
      '按所选日名单对比，指数各自较昨收'+(cumulative?'，累计成交逐日重置':'')+'。'+(marks.length?'浅橙为各日成交最集中的连续 15 分钟。':'');
    return {times,amount,moves,marks,boundaries,rows,burst,caption,mean,comparison,end};
  }
  function option(track,name,cumulative){
    const {times,amount,moves,marks,boundaries}=track;
    const sep={silent:true,symbol:'none',label:{show:false},lineStyle:{color:'#93a6be',width:1,type:'dashed'},data:boundaries.map(xAxis=>({xAxis}))};
    const cash=cumulative?'累计成交额':'分钟成交额';
    const label=t=>t.endsWith('11:30')?t.slice(5,10):t.slice(-5);
    const show=(_,t)=>t.endsWith('11:30')||innerWidth>=760&&(t.endsWith('10:00')||t.endsWith('14:30'));
    return {animation:false,legend:{type:'scroll',left:'center',top:0,textStyle:{fontSize:11}},
      tooltip:{trigger:'axis',confine:true,renderMode:'richText',formatter:items=>{
        const t=times[items[0]?.dataIndex];
        return t?[t,...items.map(p=>p.seriesName+'  '+(finite(p.value)?number(p.value)+(p.seriesIndex?'%':' 亿元'):'暂无'))].join('\n'):'';
      }},
      grid:{top:60,bottom:26,left:12,right:16,containLabel:true},
      xAxis:{type:'category',data:times,axisLabel:{interval:show,formatter:label,color:'#51647e',hideOverlap:true,fontSize:11},axisTick:{show:false,interval:0},axisLine:{lineStyle:{color:'#b9c6da'}}},
      yAxis:[{type:'value',name:'亿元',splitLine:{lineStyle:{color:'#e3e9f3'}},axisLabel:{fontSize:10}},{type:'value',name:'较昨收 %',scale:true,splitLine:{show:false},axisLabel:{fontSize:10}}],
      series:[{type:cumulative?'line':'bar',name:cash,itemStyle:{color:'#496cce'},lineStyle:{width:1.6},barMinWidth:0.45,showSymbol:false,connectNulls:false,data:amount,markLine:sep,markArea:{silent:true,label:{show:false},data:marks}},
              {type:'line',name:name+'较昨收',yAxisIndex:1,showSymbol:false,connectNulls:false,data:moves,itemStyle:{color:'#d45231'},lineStyle:{width:1.6}}]};
  }
  function clear(chart){
    const strip=chart.getDom().previousElementSibling;
    if(strip?.classList.contains('session-clock'))strip.remove();
  }
  function show(chart,settings){
    const track=build(settings);
    chart.setOption(option(track,settings.indexName,settings.cumulative),true);
    clear(chart);
    const strip=document.createElement('div');
    strip.className='session-clock';
    const {end,rows,comparison}=track;
    for(const row of rows){
      const cell=document.createElement('div'),label=document.createElement('span'),value=document.createElement('strong'),note=document.createElement('small');
      label.textContent=row.day.slice(5)+' · '+end;
      value.textContent=finite(row.same)?number(row.same)+' 亿':'同刻不全';
      note.textContent=row.day===settings.now.day?(finite(comparison)?'较前两日均值 '+(comparison>.00499?'+':'')+number(Math.abs(comparison)<.005?0:comparison)+'%':'同刻均值不足')
        :(end!=='15:00'&&finite(row.total)?'全天 '+number(row.total)+' 亿':row.peak?'高峰 '+row.peak.start+' 至 '+row.peak.end:'同刻累计');
      cell.append(label,value,note);strip.append(cell);
    }
    chart.getDom().before(strip);
    chart.getDom().setAttribute('aria-label','分日成交与指数。'+rows.map(x=>x.day+' 截至 '+end+' 同名单累计 '+number(x.same)+' 亿').join('，')+'。'+track.caption);
    return track.caption;
  }
  window.ETFSessionTrack={indexPath,build,option,show,clear};
})();
