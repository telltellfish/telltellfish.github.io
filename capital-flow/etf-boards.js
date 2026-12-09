/* Standalone adapter. Host owns navigation and supplies ECharts; no network requests. */
(() => {
  'use strict';
  const sections = [
    ['minute','盘中分钟观测','ETF 看板'],['signals','大额申赎与成交放量','ETF 看板'],['daily','日度资金全景','ETF 看板'],
    ['fundMargin','ETF 两融资金','ETF 看板'],['theme','主题分时','ETF 看板'],['margin','总量与结构','两融'],
    ['pledge','登记规模、结构与风险情景','股权质押'],['private','证券私募市场与业绩','私募基金'],['cost','宽基成本','ETF 资金'],['rescue','救市复盘','总览与复盘']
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
      s.value=active;s.onchange=()=>{opts[key]=s.value;render();body.querySelector('[data-field="'+key+'"]')?.focus()};s.dataset.field=key;return active;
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
    function table(title,heads,rows){
      el('h3',title,body);const outer=el('div',null,body,'etfb-table'),t=el('table',null,outer),h=el('tr',null,el('thead',null,t)),tb=el('tbody',null,t);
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
      const newest=data.minutes.map(m=>m.day).sort().at(-1);
      const liveLink=el('a',privateView?'本机一分钟行情':'官网一分钟行情',toolbar);
      liveLink.href=privateView?'../盘中试用/ETF成交分时.html':'index.html?minuteTrial=live#minute';
      opt.minuteRefresh?.(body,newest&&newest+' '+data.clock.at(-1));
      if(!data.minutes.length){note('没有通过日成交核对的分钟数据。');return}
      const ds=data.minutes.map(v=>v.day),d=select('d','交易日',ds),m=data.minutes.find(v=>v.day===d);
      const mode=select('mm','成交口径',['分时','累计'],'分时');const others=replays.map(r=>r.day).filter(x=>x<d);
      const baseline=window.FLOW?.intraday?.[d]?.baseline20,hasMean=baseline?.days===20&&baseline.mean?.length===m.amount.length;
      const comp=select('base','对照',[...(hasMean?['近20日同刻均值']:[]),'无',...others,...regimes.map(k=>k+'日均值')],hasMean?'近20日同刻均值':'无');
      const pool=replays.filter(v=>v.day<d&&(v.day===comp||v.regime+'日均值'===comp));
      const arr=mode==='累计'?prefix(m.amount):m.amount;
      const windows=minuteLens(data.clock,m.amount,m.indexReturn);
      const s=[['20 只成交额',arr,'bar',0,{markArea:windowMarks(windows)}],['上证综指较昨收',m.indexReturn,'line',1]];
      if(pool.length){const mean=m.amount.map((_,i)=>pool.every(v=>Number.isFinite(v.amount[i]))?pool.reduce((a,v)=>a+v.amount[i],0)/pool.length:null);s.push([comp,mode==='累计'?prefix(mean):mean]);}
      if(comp==='近20日同刻均值'&&hasMean)s.push([comp,mode==='累计'?baseline.mean:baseline.mean.map((v,i)=>v-(baseline.mean[i-1]??0))]);
      chart(d+' · 成交与指数',data.clock,s,['亿元','%']);
      const pm=data.clock.indexOf('13:30');if(Number.isFinite(m.amount[pm]))note('13:30 · 20只 ETF 成交 '+format(m.amount[pm])+' 亿元；上证综指较昨收 '+format(m.indexReturn?.[pm])+'%。'+windowText(windows));
      const cumulative=[['所选日累计',prefix(m.amount)]];
      if(hasMean)cumulative.push(['此前20日同篮子均值',baseline.mean]);
      for(const kind of regimes){
        const pool=replays.filter(v=>v.day<d&&v.regime===kind),avg=meanMinutes(pool);
        if(avg)cumulative.push([kind+'均值（'+pool.length+'日）',prefix(avg)]);
      }
      chart('20 只 ETF · 分钟累计成交额',data.clock,cumulative,['亿元']);
      note('按此前 20 个交易日日均成交额滚动选出 20 只。'+(comp==='近20日同刻均值'?'同一篮子回看 '+baseline.start+' 至 '+baseline.end+'，共20个完整交易日。':comp==='无'?'未叠加对照。':pool.length?'对照使用相应历史日入选样本：'+pool.length+' 天。':'当前日期之前没有该类已核验样本，未画对照线。'));
      if(m.ranking){
        const traces=window.FLOW?.traces?.[d],times=window.FLOW?.intraday?.[d]?.times||[];
        const bin=k=>{const v=traces?.[k];if(!v)return null;const a=v.filter((_,i)=>times[i]!=='13:00');return a.length===241&&a.every(Number.isFinite)?Array.from({length:25},(_,i)=>a.slice(i*10,(i+1)*10).reduce((t,x)=>t+x,0)):null};
        table('单只 ETF · 按成交额排序',['代码','名称','分类','成交额(亿)','日内成交','涨跌(%)','占比(%)','前一日(亿)','前二日(亿)','前20日均(亿)'],m.ranking.map(r=>[...r.slice(0,4),bin(r[0]),...r.slice(4)]));
      }
      else note('公开口径仅汇总；单只 ETF 排名仅在本机完整版显示。');
      if(opt.heat&&window.FLOW){const D=window.FLOW;opt.heat([...(D.etfHistory?.rows||[]),...D.net].filter(r=>r[0]<=d).slice(-20),body)}
      const wide=data.broadDaily;if(wide){const rows=wide.rows.filter(r=>r[0]<=d).slice(-20).reverse();
        const grid=rows.map(([date,...vs])=>[date,vs.every(Number.isFinite)?vs.reduce((a,b)=>a+b,0):null,...vs]);
        const heat=table('扩展宽基 · 近20交易日净申赎（亿元）',['交易日','合计',...wide.labels.map(s=>s==='科创创业50'?'双创50':s)],grid);
        const maxima=grid[0]?.map((_,i)=>Math.max(.000001,...grid.map(r=>r[i]).filter(Number.isFinite).map(Math.abs)))||[];
        for(let i=0;i<grid.length;i++)for(let j=1;j<grid[i].length;j++){
          const v=grid[i][j];if(!Number.isFinite(v))continue;const td=heat.tBodies[0].rows[i].cells[j],s=Math.abs(v)/maxima[j];
          td.textContent=(v>=.005?'+':'')+format(Math.abs(v)<.005?0:v);td.style.backgroundColor='rgba('+(v<0?'48,137,116':'202,80,81')+','+(s*.42)+')';td.style.color='#172c36';
        }
        note('扩展表按规模指数标签分组，双创50为科创创业50；其余规模指数只计入“其他”。勿与固定十类重复相加。');
      }
    }
    function signals(){
      const mode=select('evt','观测日',['异动与最近三日','大额净申购','大额净赎回','成交放量','全部'],'异动与最近三日');
      const flow=r=>!Number.isFinite(r[2])?'未披露':r[2]>100?regimes[0]:r[2]<-100?regimes[1]:regimes[2];
      const volume=r=>data.turnRatios[r[0]]>=1.6;
      const all=data.events, rows=all.filter((r,i)=>mode==='全部'||mode===flow(r)||(mode==='成交放量'&&volume(r))||(mode==='异动与最近三日'&&(regimes.slice(0,2).includes(flow(r))||volume(r)||i>=all.length-3)));
      note('滚动 20 只：净申赎超过 +100 或低于 −100 亿元为大额申赎；二级成交额达到同一篮子此前 20 个交易日日均的 1.60 倍为成交放量。两种信号独立，可同时发生。');
      const metric=(r,i)=>({value:r[i],itemStyle:{color:i===1?(volume(r)?'#315e99':'#8795aa'):(r[2]<0?'#28866e':'#b44c49')}});
      chart('信号日与近期 · ETF 成交额',rows.map(r=>r[0]),[['日成交额',rows.map(r=>metric(r,1)),'bar']],['亿元']);
      chart('信号日与近期 · ETF 净申赎',rows.map(r=>r[0]),[['日净申赎',rows.map(r=>metric(r,2)),'bar']],['亿元']);
      for(const regime of regimes){
        const ms=replays.filter(m=>m.regime===regime);
        if(!ms.length){note(regime+'日：尚无可回放的完整分钟样本。');continue}
        const d=select('sg'+regime,regime+'案例日',ms.map(m=>m.day)),m=ms.find(v=>v.day===d),sp=[['所选日成交',m.amount,'bar']];
        for(const g of regimes){
          const past=replays.filter(t=>t.regime===g&&t.day<d),avg=meanMinutes(past);
          if(avg)sp.push([g+'均值（此前'+past.length+'日）',avg]);
        }
        chart(regime+'案例 · '+d+' 分钟成交',data.clock,sp,['亿元']);
      }
      table('事件核对',['交易日','成交（亿）','净申赎（亿）','上证涨跌（%）','申赎状态','成交倍数','成交状态'],rows.slice().reverse().map(r=>[...r,flow(r),data.turnRatios[r[0]]??null,Number.isFinite(data.turnRatios[r[0]])?(volume(r)?'成交放量':'未放量'):'基准未齐']));
    }
    function daily(){
      const fixedLink=el('a','固定十类宽基申赎 →',toolbar);fixedLink.href='#etf';
      const periods={'近一周 · 5日':5,'近一月 · 20日':20,'近一年 · 250日':250,'全部已收录':Infinity};
      const win=select('dailyWindow','观察区间',Object.keys(periods),'近一月 · 20日'),n=periods[win],ev=data.events.slice(-n),days=ev.map(r=>r[0]),ix=overlay('上证综指',days);
      chart('20 只 ETF · 日成交额与上证综指',days,[['成交额',ev.map(r=>r[1]),'bar'],['上证综指',ix,'line',1]],['亿元',axisName]);
      chart('20 只 ETF · 日净申赎与上证综指',days,[['净申赎',ev.map(r=>r[2]),'bar'],['上证综指',ix,'line',1]],['亿元',axisName]);
      note('20只按前20日成交额滚动入选。两图覆盖 '+ev.length+' 个已核验交易日；指数与ETF按交易日对齐。');
      const g=select('dailyBasket','宽基申赎',['全部宽基（分项堆叠）',...data.categories],'全部宽基（分项堆叠）');
      const rr=[...(window.FLOW?.etfHistory?.rows||[]),...data.fixed].slice(-n),ds=rr.map(r=>r[0]),j=data.categories.indexOf(g);
      if(j<0)chart('十类宽基 · 日净申赎构成',ds,data.categories.map((k,i)=>[k,rr.map(r=>r[i+1]),'bar',0,{stack:'flow'}]),['亿元']);
      else{const a=rr.map(r=>r[j+1]);chart(g+' · 日净申赎与区间累计',ds,[['日净申赎',a,'bar'],['区间累计',prefix(a),'line',1]],['亿元','亿元'])}
        const cc=Object.keys(X.classified);chart(X.dates.length+'日固定交集 · 分类申赎',X.dates,cc.map(k=>[k,X.series.map(d=>d.styles[k]),'bar']),['亿元']);
        table('同日不同样本，不相加',['交易日','扩展样本净申购(亿)','其中十类(亿)','发生折算(只)'],X.series.map((r,i)=>[r.day,r.total,r.fixedControl,X.adjusted[i]]));
        table('样本核对',['项目','只数'],[['映射表',X.mapping],['股票型名录',X.master],['代码交集',X.intersection],['全期可算的固定交集',X.eligible],...Object.entries(X.excluded)]);
        note('扩展样本仅覆盖 '+X.dates[0]+' 至 '+X.dates.at(-1)+'。按市场类型标签分类，规模指数标签不等于全部宽基；折算按披露事件日处理。');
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
    function margin(){
      const r=data.marketMargin,mode=select('period','净买入口径',['日','周','月'],'日'),smooth=select('smooth','余额口径',['原值','MA5','MA20'],'原值');
      const bins=new Map();
      for(const [d,,n] of r){let k=d;if(mode==='周'){const t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()-(t.getUTCDay()+6)%7);k=t.toISOString().slice(0,10)}if(mode==='月')k=d.slice(0,7);bins.set(k,(bins.get(k)||0)+n)}
      chart('沪深京 · 融资净买入',[...bins.keys()],[['买入减偿还',[...bins.values()],'bar']],['亿元']);
      chart('融资余额 · '+smooth,r.map(x=>x[0]),[['余额',ma(r.map(x=>x[1]),smooth==='原值'?1:Number(smooth.slice(2)))]],['亿元']);
      note('周、月柱只合计已覆盖交易日，首末期可能不完整。余额是存量，不按期求和。');
      const l=data.supplement?.leverage||[],len=select('leverWindow','结构观察区间',['近一月','近一年','全部'],'近一月');
      const cutoff=l.at(-1)?.[0];const since=cutoff?new Date(cutoff):new Date();if(len==='近一月')since.setUTCMonth(since.getUTCMonth()-1);else since.setUTCFullYear(since.getUTCFullYear()-1);
      const rows=len==='全部'?l:l.filter(r=>r[0]>=since.toISOString().slice(0,10));const dates=rows.map(r=>r[0]);
      const headers=['参与交易账户占比','有负债账户占比','融资余额/流通市值','融资买入/市场成交','现金担保物','平均维持担保比例'];
      const trend=(j)=>{const base=l.map(r=>r[j]);const w=smooth==='原值'?1:Number(smooth.slice(2));const sm=base.map((x,i)=>{const a=base.slice(Math.max(0,i-w+1),i+1);return a.length===w&&a.every(Number.isFinite)?a.reduce((p,q)=>p+q,0)/w:null});return sm.slice(-rows.length)};
      if(rows.length){for(const [title,ids,units] of [['账户参与度',[1,2],['%']],['融资杠杆水平',[3,4],['%']],['担保物与保障水平',[5,6],['亿元','%']]])chart(title+' · '+smooth+' · 截至'+cutoff,dates,ids.map((j,i)=>[headers[j-1],trend(j),'line',units.length===2?i:0]),units);
      table('最近一期可比观测',['指标','统计日','原始值','单位'],headers.map((h,i)=>{const q=l.findLast(r=>Number.isFinite(r[i+1]));return [h,q?.[0],q?.[i+1],i===4?'亿元':'%']}));
      note('账户分母为个人与机构存量投资者之和；参与交易和有负债不互斥。融资买入占比剔除了融券卖出；东财账户统计与流通市值取自各自的同源分母。缺失不补零。');}
      else gaps(['两融账户与担保序列尚未取得。']);
    }
    function pledge(){
      const s=data.supplement||{},reg=s.register||[],dist=s.dist||{},ind=s.industries||[];
      if(reg.length){const w=select('pledgeRange','登记历史',['近一月','近一年','全部'],'近一年'),r=w==='全部'?reg:reg.slice(w==='近一月'?-5:-52),dates=r.map(x=>x[0]);
        chart('全市场登记 · 质押股数与市值',dates,[['质押股数',r.map(x=>x[1])],['登记市值',r.map(x=>x[2]),'line',1]],['亿股','亿元']);
        table('最新登记周报',['登记日','股数(亿股)','市值(亿元)','占总股本(%)','涉及公司(家)'],[reg.at(-1)]);
        const bands=['不足10%','10%至不足30%','30%至不足50%','50%以上'];
        chart('公司总质押率分布 · '+s.pledgeDay,bands,[['公司数',bands.map(k=>dist[k]??0),'bar']],['家']);
        chart('行业质押市值前十 · '+s.pledgeDay,ind.slice(0,10).map(x=>x[0]),[['质押市值',ind.slice(0,10).map(x=>x[2]),'bar']],['亿元']);
        if(s.issuers)securities('本机 · 公司总质押率',['证券代码','公司','行业','总质押率(%)','质押市值(亿)'],[...s.issuers].sort((a,b)=>(b[3]??-1)-(a[3]??-1)));}
      const risk=s.risk||{},orgs=Object.keys(risk);
      if(orgs.length){const k=select('pledgeOrg','质权方样本',orgs,orgs[0]),bucket=risk[k];
        table('未解押披露样本 · 阈值情景 · '+s.riskDay,['假设区间','样本记录数','对应股票市值(亿元)'],bucket.rows);
        note('仅近三年起始、来源标记未解押的公告样本。以同口径复权价比较：现价不高于质押起始价的64%进入预警区，不高于56%进入平仓线情景。金额为样本股数按收盘价估值，不是借款或实际平仓额。缺少同日价格或股数 '+bucket.missing+' 条；三类质权方互有包含，不相加。');}
      const a=data.pledge;if(a.length){const d=select('pledgeDay','公告快照',a.map(x=>x.day)),v=a.find(x=>x.day===d);
      chart('公告记录 · 预计期限核对',v.groups.map(r=>r[0]),[['有剩余股数的记录',v.groups.map(r=>r[1]),'bar']],['条']);
      table('记录覆盖，不代表市场存续合同',['期限状态','记录(条)','涉及公司(不跨组相加)'],v.groups);
      if(v.issuerRows)securities('本机 · 公司质押公告覆盖',['代码','公司','正剩余记录','其中已过预计到期日','最近公告日'],v.issuerRows);
      note('来源返回 '+format(v.records,0)+' 条，正剩余股数记录涉及 '+format(v.issuers,0)+' 家公司。公告可重复、也可能到期未更新，不能由此推出当前待购回市值。');}
      else note('无已核验的公告观察日。');
      if(!reg.length)gaps(['未取得中国结算全市场登记周报。']);
    }
    function privateFunds(){
      const market=data.supplement?.privateMarket||[],scope=select('privateScope','基金口径',['私募证券投资基金','全部私募基金'],'私募证券投资基金');
      if(scope==='私募证券投资基金'&&market.length){const m=market.map(x=>x[0]);
        chart('证券私募 · 新备案',m,[['新备案数量',market.map(x=>x[1]),'bar'],['新备案规模',market.map(x=>x[2]),'line',1]],['只','亿元']);
        chart('证券私募 · 期末存续',m,[['存续数量',market.map(x=>x[3])],['存续规模',market.map(x=>x[4]),'line',1]],['只','万亿元']);
        table('协会证券类月报',['统计月','新备案(只)','新备案(亿元)','存续(只)','存续(万亿元)','页码','发布日期'],market.slice().reverse().map(x=>x.slice(0,7)));
        const x=market.at(-1);if(/^https:\/\/www\.amac\.org\.cn\//.test(x[7])){const a=el('a','查看最新原始月报',body);a.href=x[7];a.target='_blank';a.rel='noopener noreferrer';}
        note('新备案是期内新增，存续是期末存量；备案日不是成立日。只展示可在同一期协会原件核对的月份。');}
      const r=scope==='全部私募基金'?data.filings:[];
      if(r.length){chart('私募基金新备案 · 月度',r.map(v=>v[0]),[['新备案数量',r.map(v=>v[1]),'bar'],['新备案规模',r.map(v=>v[2]),'line',1]],['只','亿元']);
      table('协会公开月报',['统计月','新备案(只)','新备案(亿元)','发布日期','原件页码'],r.slice().reverse().map(x=>[x[0],x[1],x[2],x[5],x[4]]));
      const a=el('a','查看最新协会月报',body);if(/^https:\/\/www\.amac\.org\.cn\/sjtj\/tjbg\/smjj\//.test(r.at(-1)[3])){a.href=r.at(-1)[3];a.target='_blank';a.rel='noopener noreferrer';}
      note('全部私募基金新备案，不是私募证券基金新成立或产品存续规模；无报告的月份不补数。');}
      const evidence=data.supplement?.publications||[];
      if(evidence.length){table('本机研究 · 已公布的调查和策略样本',['观察期','样本','指标','数值','单位','发布日期'],evidence.map(r=>r.slice(0,6)));
        for(const url of new Set(evidence.map(r=>r[6]))){const a=el('a','原始披露 · '+evidence.find(r=>r[6]===url)[5]+'　',body);a.href=url;a.target='_blank';a.rel='noopener noreferrer';}
        note('分别保留调查月份、仓位观察日和发布日期。不将乐观占比当作信心指数，不将超额收益当作绝对收益；历史披露不代表当前值。');}
      const perf=data.supplement?.performance||[];
      if(perf.length){const periods=[...new Set(perf.map(r=>r[0]))].sort().reverse(),period=select('navDate','业绩区间',periods,periods[0]);
        table('同样本区间业绩',['期间','策略','管理人规模分组','有效产品','等权收益(%)','正收益比例(%)'],perf.filter(r=>r[0]===period));}
      else note('策略收益、正收益比例和规模分组：尚无获授权且起止复权净值齐备的可比样本，不用备案规模推算收益。');
      gaps(['百亿仓位、经理调查及分策略业绩仅在本机保留可核验的历史披露，不是连续实时序列。按成立日统计的新产品和完整策略周度净值仍缺可比样本。']);
    }
    function cost(){
      const c=data.subscriptionCost;if(!c?.history.length){note('尚无已核验成本样本。');return}
      const ixs=c.categories,rows=c.history,days=rows.map(r=>r[0]),g=select('costIndex','指数篮子',['十类合计',...ixs],'十类合计'),idx=ixs.indexOf(g);
      const sum=a=>a.reduce((s,x)=>s+x,0),net=ixs.map((_,j)=>sum(rows.map(r=>r[j+1][2]))),initial=sum(c.h1),later=sum(net);
      note(c.start+' 至 '+c.end+' · 十类净申赎 '+format(later)+' 亿元；2026上半年 '+format(initial)+' 亿元。'+(initial<0&&later>=0?'净回流相当于上半年净流出额的 '+format(100*later/-initial)+'%。':'两个时期按净申赎正负号列示。'));
      chart('十类宽基 · 分阶段净申赎',ixs,[['2026上半年',c.h1,'bar'],['7月起',net,'bar']],['亿元']);
      const traces=rows.map(r=>idx<0?[0,1,2].map(j=>sum(r.slice(1).map(x=>x[j]))):r[idx+1]);
      chart(g+' · 观察期新增份额的留存成本与净值市值',days,[['留存成本',traces.map(r=>r[0])],['净值市值',traces.map(r=>r[1])]],['亿元']);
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
    }
    const views={minute:intraday,signals,daily,fundMargin,theme,margin,pledge,private:privateFunds,cost,rescue};
    function render(){if(!alive)return;if(!Object.hasOwn(views,tab))throw Error('未知看板: '+tab);
      for(const c of charts)c.dispose();charts=[];body.replaceChildren();nav.replaceChildren();
      const five=opt.ids?.length===5&&opt.ids.every(id=>sections.slice(0,5).some(r=>r[0]===id));
      nav.classList.toggle('five-boards',!!five);
      for(const [id,title,group] of sections.filter(([id])=>!opt.ids||opt.ids.includes(id))){if(opt.ids?.length===1)break;const btn=el('button',null,nav);if(five)el('b',String(sections.findIndex(s=>s[0]===id)+1).padStart(2,'0'),btn);el('span',title,btn);btn.type='button';btn.title=group+' · '+title;btn.setAttribute('aria-pressed',String(id===tab));btn.onclick=()=>api.show(id);}
      const item=sections.find(s=>s[0]===tab);el('small',five?'ETF 专题看板 · '+(sections.indexOf(item)+1)+' / 5':item[2],body);el('h2',item[1],body);toolbar=el('div',null,body,'etfb-controls');views[tab]();
    }
    const api={show(id){if(!Object.hasOwn(views,id))throw Error('未知看板');tab=id;render();opt.onViewChange?.(id);return api;},destroy(){alive=false;obs?.disconnect();for(const c of charts)c.dispose();charts=[];wrap.remove();delete root.__boards;}};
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
