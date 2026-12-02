'use strict';
window.makeDerivativeDesk=function({D,state,root,ok,fmt,sg,sum,esc,select,head,statline,chart1,bar,line,table,signal,calendar}){
 const books=D.derivatives||{}, dates=Object.keys(books).sort(), names={IF:'沪深300',IH:'上证50',IC:'中证500',IM:'中证1000',IO:'沪深300',HO:'上证50',MO:'中证1000'};
 const ratio=(a,b)=>ok(a)&&ok(b)&&b>0?a/b:null, pct=x=>ok(x)?fmt(x)+'%':'暂无';
 const codes=(obj,p)=>Object.keys(obj||{}).filter(k=>!p||k.startsWith(p)).sort();
 const opt=p=>[p,names[p]+' · '+p], col=['#465cad','#cb7840','#7a4a84'];
 function ranked(f,p=''){
   const all=codes(f,p), rr=all.map(k=>f[k][3]).filter(Boolean);
   return {cover:rr.length+'/'+all.length,n:rr.length,l:sum(rr.map(r=>r[2])),s:sum(rr.map(r=>r[3])),oi:sum(all.map(k=>f[k][2]))};
 }
 function seatText(r){
   if(!r.n)return '没有完整席位榜，不能判断哪一侧在增减仓。';
   const diff=r.l-r.s, first=r.l<0&&r.s<0?'多空双减，'+(diff>0?'空头减仓更多':diff<0?'多头减仓更多':'减仓幅度相同'):r.l>0&&r.s>0?'多空双增，'+(diff>0?'多头增仓更多':diff<0?'空头增仓更多':'增仓幅度相同'):'多头'+(r.l===0?'持平':r.l>0?'增仓':'减仓')+'、空头'+(r.s===0?'持平':r.s>0?'增仓':'减仓');
   return first+'；上榜席位的多空增减差'+(diff===0?'持平':diff>0?'改善 ':'走弱 ')+(diff?fmt(Math.abs(diff),0)+' 手':'')+'。';
 }
 function title(net,mg,previous,priorNet,positive,total){
   const a=mg>0?(previous>mg?'杠杆回补放缓':previous>0?'杠杆继续回补':'杠杆资金净回补'):mg<0?'杠杆资金净偿还':'融资买入与偿还持平';
   const b=net===0?'宽基 ETF 申赎持平':net>0?(priorNet<0?'宽基 ETF 由赎转申':'宽基 ETF 净申购'):(priorNet>0?'宽基 ETF 由申转赎':'宽基 ETF 净赎回');
   return a+'，'+b+(net>0&&positive<total/2?'，但回流集中在少数方向':'');
 }
 function overview(day,row,fin,ctx){
   const net=sum(row.slice(1)),m=fin.get(day),i=calendar.indexOf(day),prev=i>0?calendar[i-1]:null,pm=fin.get(prev),p=D.net.find(r=>r[0]===prev),pnet=p&&p.slice(1).every(ok)?sum(p.slice(1)):null,book=books[day],positive=row.slice(1).filter(x=>x>0).length;
   const sections=[],push=(name,txt,link)=>sections.push('<div><dt>'+esc(name)+'</dt><dd>'+esc(txt)+' <a href="#'+link+'" aria-label="查看'+esc(name)+'明细">明细 ↗</a></dd></div>');
   push('融资', (m>0?'融资净买入 ':m<0?'融资净偿还 ':'融资净额 ')+fmt(Math.abs(m))+' 亿元'+(ok(pm)?'，上日为 '+sg(pm)+' 亿元':'')+'。'+(m>0&&pm>m?'回补仍在继续，但力度减弱。':m>0?'杠杆资金在加仓。':m<0?'杠杆资金在收缩。':'买入和偿还相抵。')+(ok(ctx?.[2])?'上涨家数占 '+pct(ctx[2])+'。':''),'margin');
   push('宽基 ETF',(ok(pnet)&&net*pnet<0?'由净'+(pnet<0?'赎回转为净申购':'申购转为净赎回'):'十类合计净申赎')+' '+sg(net)+' 亿元；'+positive+'/'+(row.length-1)+' 类净申购。'+(net>0&&positive<=(row.length-1)/2?'合计为正，但不是普遍加仓。':net<0?'样本份额整体流出，不等于全部 ETF 持有人减仓。':'这是份额变化，不是二级市场买卖方向。'),'etf');
   const r=ranked(book?.f||{});push('股指期货',book?seatText(r)+'榜单覆盖 '+r.cover+' 个挂牌合约。':'当日无席位数据，不沿用其他日期的判断。','seats');
   const ordered=['MO','IO','HO'].filter(p=>ok(book?.research?.[p]?.iv30)).sort((a,b)=>book.research[b].iv30-book.research[a].iv30);
   push('指数期权',ordered.length===3?'30天平值年化隐波：'+ordered.map(k=>names[k]+' '+pct(book.research[k].iv30)).join('、')+'。'+(ok(book.research[ordered[0]].skew)?names[ordered[0]]+'：'+skewText(book.research[ordered[0]].skew):'偏度数据不足。'):'当日缺少三指数完整的固定30天定价，不沿用上一交易日。','options');
   root.insertAdjacentHTML('beforeend','<dl class="judgment">'+sections.join('')+'</dl>');
   root.querySelectorAll('.judgment a').forEach(a=>{if(!book&&['#seats','#options'].includes(a.hash)){a.remove();return}a.onclick=()=>{state.derDay=day;state.ed=day}});
 }
 function dateControl(){return select('derDay','观察日',dates.slice().reverse(),dates.at(-1))}
 function seats(){
   if(!dates.length){head('期指持仓','暂无经过核验的交易所日表。');return}
   let ctrl=dateControl()+select('seatProd','标的指数',['IM','IC','IF','IH'].map(opt),'IM');
   const day=state.derDay,p=state.seatProd,book=books[day].f,months=codes(book,p);
   ctrl+=select('seatMonth','合约范围',[['all','全部挂牌月'],...months.map(m=>[m,m])],'all');
   head('期指持仓','中金所股指期货 · 挂牌合约与前20名会员榜',ctrl);
   const filter=state.seatMonth==='all'?p:state.seatMonth,ks=codes(book,filter),r=ranked(book,filter),ds=dates.filter(d=>d<=day).slice(-20),rs=ds.map(d=>ranked(books[d].f,filter));
   signal(names[p]+' · '+seatText(r)+' 完整榜单 '+r.cover+' 个合约。');
   statline([['上榜多头增减',r.n?sg(r.l,0)+' 手':'暂无','当日持买单榜'],['上榜空头增减',r.n?sg(r.s,0)+' 手':'暂无','当日持卖单榜'],['多空增减差',r.n?sg(r.l-r.s,0)+' 手':'暂无','多头增减 − 空头增减'],['全合约持仓变化',sg(r.oi,0)+' 手','所选范围，不限上榜席位']]);
   chart1('谁在增仓，谁在减仓',filter,ds,[bar('多头增减',rs.map(x=>x.n?x.l:null),col[0]),bar('空头增减',rs.map(x=>x.n?x.s:null),col[1])],'手','取当日两侧各自前20名披露的日增减。榜单可换人，挂牌合约也会更替；缺榜留空。');
   table('挂牌合约与席位覆盖',['合约','成交量（手）','总持仓（手）','总持仓变化','前20多头','前20空头','多头增减','空头增减','多空增减差'],ks.map(k=>{const [v,o,ch,r]=book[k];return [k,v,o,ch,...(r?[...r,r[2]-r[3]]:[null,null,null,null,null])]}),['','int','int','sign','int','int','sign','sign','sign']);
   signal('每张期货合约同时有多方和空方。两侧榜单分别排名；跨合约合计按手数而非按名义本金，不代表全市场净持仓或新增资金。');
   root.insertAdjacentHTML('beforeend','<p><a href="#basis">查看逐合约基差与贴水收敛测算 →</a></p>');
 }
 function skewText(v){return !ok(v)?'缺少包围25Δ的有效档位，不判两侧强弱。':Math.abs(v)<.1?'认沽与认购隐波相差不足0.10个百分点，两侧接近。':(v>0?'认沽保护':'认购上行')+'一侧贵 '+fmt(Math.abs(v))+' 个波动率点。'}
 function research(day,p,mode){
   const x=books[day].research[p],daily=dates.filter(d=>d<=day).slice(-Number(state.opWindow||20)),arr=k=>daily.map(d=>books[d].research[p]?.[k]??null);
   const spread=ok(x.iv30)&&ok(x.rv30)?x.iv30-x.rv30:null,scope=names[p]+' · '+day;
   if(mode==='定价与偏度'){
     signal(names[p]+'：未来30天的平值波动定价为 '+pct(x.iv30)+(ok(spread)?'，比过去30天实际波动'+(spread>=0?'高 ':'低 ')+fmt(Math.abs(spread))+' 个百分点':'')+'。'+skewText(x.skew));
     statline([['30天平值隐波',pct(x.iv30),'年化 · 结算价模型'],['过去30天实际波动',pct(x.rv30),'已发生 · 收盘对数收益'],['下行保护偏度',ok(x.skew)?sg(x.skew)+' 点':'暂无','30天 · 25Δ认沽减认购'],['隐波历史分位',pct(x.rank),'此前40个交易日内 '+x.priorN+' 个有效值']]);
     table('同日三个指数，统一看未来30天',['指数','平值隐波（%）','过去实波（%）','认沽25Δ IV（%）','认购25Δ IV（%）','保护偏度（点）','60天平值隐波（%）'],['MO','IO','HO'].map(k=>{const v=books[day].research[k];return [names[k],v.iv30,v.rv30,v.p25,v.c25,v.skew,v.iv60]}),['','','','','','sign','']);
     chart1('短期波动是否比远期贵',scope,daily,[line('30天平值隐波',arr('iv30'),col[0]),line('60天平值隐波',arr('iv60'),col[2]),line('过去30天实际波动',arr('rv30'),col[1])],'年化 %','在包围目标日的相邻期限之间按总方差插值。近期曲线倒挂是近端定价较贵，不等于指数必跌。');
     chart1('下行保护与上行参与的相对价格',scope,daily,[line('25Δ认沽 IV',arr('p25'),col[2]),line('25Δ认购 IV',arr('c25'),col[0])],'年化 %','两侧取相同绝对远期 Delta、相同30天；与按现货上下5%的绝对权利金是两个问题。');
     const months=codes(books[day].o,p);
     table('实际挂牌月的波动率曲线',['月份','交易所到期日','剩余自然日','平值 IV（%）','25Δ认沽 IV（%）','25Δ认购 IV（%）','有效虚值档数'],months.map(m=>{const r=books[day].o[m],s=r.surface;return [m,r.expiry,s.days,s.atm,s.put25,s.call25,s.used]}),['','','int','','','','int']);
     signal('这是平值模型隐波，不是官方 VIX。用同日结算价，零利率近似、平价反推远期；只用当日有成交的定价档，不外推。缺值表示不可比，不是风险为零。');
   }else if(mode==='成交与持仓'){
     signal('全到期月合计：每100手认购成交，对应 '+fmt(ok(x.pcrVol)?100*x.pcrVol:null)+' 手认沽；每100元认购权利金成交，对应 '+fmt(ok(x.pcrCash)?100*x.pcrCash:null)+' 元认沽。两者都不区分主动买方和卖方。');
     statline([['成交量 PCR',fmt(x.pcrVol),'认沽手数 / 认购手数'],['成交额 PCR',fmt(x.pcrCash),'实际权利金金额之比'],['持仓量 PCR',fmt(x.pcrOI),'未平仓手数之比'],['20日量仓相关',fmt(x.volOiCorr),'总成交与总持仓的日对数变化']]);
     chart1('资金成交与合约手数是否一致',scope,daily,[line('成交额 PCR',arr('pcrCash'),col[0]),line('成交量 PCR',arr('pcrVol'),col[1]),line('持仓量 PCR',arr('pcrOI'),col[2])],'比值','先加总全部挂牌月份的原始量，再算认沽与认购的比值；实际成交额不以结算价乘手数替代。');
     table('认沽／认购：按真实到期月拆分',['月份','认购成交（手）','认沽成交（手）','认购权利金（亿元）','认沽权利金（亿元）','认购持仓增减','认沽持仓增减'],codes(books[day].o,p).map(m=>{const v=books[day].o[m];return [m,v.t[0],v.t[3],...(v.amount?v.amount.map(a=>a/1e8):[null,null]),v.t[2],v.t[5]]}),['','int','int','','','sign','sign']);
     signal('量仓同升和同降都可能使相关系数为正；仅说明活跃度与未平仓量是否同步，不识别资金方向。');
   }else{
     const a=x.audit;signal(names[p]+'：已有 '+a.matured+' 个到期可回访的观测日；去掉窗口重叠后，剩 '+a.independent+' 个。检验的是波幅大小，不是涨跌命中率。');
     statline([['隐波预测误差',ok(a.ivMAE)?fmt(a.ivMAE)+' 点':'暂无','非重叠窗口 · 平均绝对误差'],['沿用过去实波的误差',ok(a.rvMAE)?fmt(a.rvMAE)+' 点':'暂无','同一批起点、同一结果'],['独立窗口数',fmt(a.independent,0),'自 '+a.since+' 开始归档'],['最后已结束窗口',a.lastEnd||'暂无','未结束的不计分']]);
     const ex=a.examples;
     if(ex.length)chart1('当时怎么定价，后来实际波动多大','最近最多12个非重叠窗口',ex.map(r=>r[0]),[bar('起点30天隐波',ex.map(r=>r[2]),col[0]),bar('后30天实际波动',ex.map(r=>r[4]),col[1])],'年化 %','横轴为预测起点，只显示在所选观察日已经走完30个自然日的窗口。');
     table('逐窗核验',['预测起点','观察终点','当时30天隐波（%）','起点过去实波（%）','随后实际波动（%）'],ex.slice().reverse());
     signal('这是历史回放，不是前瞻样本外交易业绩。误差越小表示这批窗口贴得更近；窗口少、市场阶段有限，不据此判断长期预测优势。');
   }
 }
 function options(){
   if(!dates.length){head('指数期权','暂无经过核验的交易所合约链。');return}
   let ctrl=dateControl()+select('opProd','标的指数',['MO','IO','HO'].map(opt),'MO');
   const day=state.derDay,p=state.opProd,book=books[day].o,months=codes(book,p);
   ctrl+=select('opView','研究视角',['定价与偏度','成交与持仓','合约明细','历史验证'],'定价与偏度');
   if(state.opView==='合约明细')ctrl+=select('opMonth','到期合约月',months,months[0])+select('opMetric','执行价分布',['成交量','持仓量'],'持仓量');
   else if(state.opView!=='历史验证')ctrl+=select('opWindow','趋势窗口',[['5','近一周'],['20','近一月'],['60','近三月']],'20');
   head('指数期权','中金所现金交割的股指期权 · 沪深300、上证50、中证1000；不混入 ETF 期权。',ctrl);
   if(state.opView!=='合约明细'){research(day,p,state.opView);return}
   const m=state.opMonth,r=book[m];if(!r){signal('所选日期无已核验的到期合约。');return}
   const [cv,co,dc,pv,po,dp]=r.t,[dw,uw]=r.wings,d=ok(dw)&&ok(uw)?dw-uw:null,metric=state.opMetric==='持仓量'?2:0;
   const wingWord=ok(d)?(Math.abs(d)<.005?'两侧成本相近。':(d>0?'下方保护':'上方参与')+'比另一侧贵 '+fmt(Math.abs(d))+' 元／万元名义本金。'):'执行价覆盖不足，不能比较两侧成本。';
   signal(names[p]+' · '+m+'：平值跨式成本为指数的 '+pct(r.move)+'。距现货同为5%，'+wingWord+' 这是价格反映的相对成本，不是涨跌概率。');
   statline([['平值跨式成本',pct(r.move),'认购与认沽结算价之和 ÷ 指数收盘'],['成交 PCR',fmt(ratio(pv,cv)),'认沽成交量 ÷ 认购成交量'],['持仓 PCR',fmt(ratio(po,co)),'认沽持仓量 ÷ 认购持仓量'],['认沽／认购持仓日变动',sg(dp,0)+' / '+sg(dc,0),'手 · 没有买卖方发起方向']]);
   table('同一指数，不同到期月',['到期合约','挂牌合约数','平值执行价','跨式成本（%）','下方5%认沽（元/万元）','上方5%认购（元/万元）','成交 PCR','持仓 PCR'],months.map(k=>{const x=book[k],t=x.t;return [k,x.n,x.k,x.move,...x.wings,ratio(t[3],t[0]),ratio(t[4],t[1])]}),['','int','','','','','','']);
   chart1('成交与持仓集中在哪些执行价',m,['低于95%','95%–98%','98%–102%','102%–105%','105%及以上'],[bar('认购',r.buckets.map(x=>x[metric]),col[0]),bar('认沽',r.buckets.map(x=>x[metric+1]),col[1])],'手','执行价 ÷ 当日标的收盘；各组左闭右开。成交与持仓不能互换，也不能据此识别买方。');
   const ds=dates.filter(x=>x<=day).slice(-20),hist=ds.map(d=>books[d].o[m]);
   chart1('同一合约月的两侧定价',m,ds,[line('下方5%认沽',hist.map(x=>x?.wings[0]??null),col[2]),line('上方5%认购',hist.map(x=>x?.wings[1]??null),col[0])],'元/万元','按日收盘与交易所结算价计算，相邻执行价线性插值，不外推。结算价不保证可成交；期限、分红与远期基差也会影响两侧价差。');
   signal('跨式成本是同时买入同执行价认购和认沽的权利金比例，不是预测波幅或年化隐含波动率。认沽也可被卖出，不能把 PCR 高直接读成看跌。');
   if(D.optionContracts?.[day])table('所选月份逐合约明细 · 仅本机',['合约','成交量','持仓量','持仓变化','结算价'],D.optionContracts[day].filter(x=>x[0].startsWith(m+'-')),['','int','int','sign','']);
 }
 function overviewCharts(day){
   const book=books[day];
   if(!book){signal('股指期货及指数期权：'+day+' 无已核验合约快照。');return}
   const ps=['IH','IF','IC','IM'],rs=ps.map(p=>ranked(book.f,p));
   if(rs.some(x=>x.n))chart1('股指期货 · 哪侧在增减仓',day,ps.map((p,i)=>names[p]+'\n'+rs[i].cover),
     [bar('上榜多头增减',rs.map(r=>r.n?r.l:null),col[0]),bar('上榜空头增减',rs.map(r=>r.n?r.s:null),col[1])],'手','指数名下为有完整双榜的合约数 / 挂牌数。柱为两侧前20名会员的持仓变化，不代表全市场净多空。').setOption({xAxis:{axisLabel:{interval:0,hideOverlap:false}}});
   else signal('股指期货：'+day+' 无完整双侧席位榜。');
   const ds=calendar.filter(d=>d<=day).slice(-20),opts=['HO','IO','MO'];
   if(opts.some(p=>ok(book.research?.[p]?.iv30)))chart1('指数期权 · 未来30天波动定价',day,ds,opts.map((p,i)=>line(names[p],ds.map(d=>books[d]?.research?.[p]?.iv30??null),col[i],{showSymbol:true,symbolSize:3})),'年化 %','固定30天平值隐含波动率，反映波动定价，不是涨跌预测。同日期限不可比或缺链时留空。');
   else signal('指数期权：'+day+' 缺少可比的固定30天定价。')
 }
 return {title,overview,overviewCharts,seats,options};
};
