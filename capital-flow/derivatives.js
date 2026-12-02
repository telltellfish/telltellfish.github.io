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
   const near=['MO','IO','HO'].map(p=>codes(book?.o,p)[0]),same=near.every(x=>x&&x.slice(2)===near[0]?.slice(2)),ordered=same?near.filter(k=>ok(book.o[k].move)).sort((a,b)=>book.o[b].move-book.o[a].move):[];
   push('指数期权',ordered.length===3?ordered.map(k=>names[k.slice(0,2)]+' '+pct(book.o[k].move)).join('、')+'。同到期月（'+near[0].slice(2)+'）平值跨式成本'+(book.o[ordered[0]].move===book.o[ordered[1]].move?'最高值并列。':'以'+names[ordered[0].slice(0,2)]+'最高，两侧波动定价相对更贵。'):'当日缺少三个指数同到期月的可比结算价，不做强弱排序。','options');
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
 function options(){
   if(!dates.length){head('指数期权','暂无经过核验的交易所合约链。');return}
   let ctrl=dateControl()+select('opProd','标的指数',['MO','IO','HO'].map(opt),'MO');
   const day=state.derDay,p=state.opProd,book=books[day].o,months=codes(book,p);
   ctrl+=select('opMonth','到期合约月',months,months[0])+select('opMetric','执行价分布',['成交量','持仓量'],'持仓量');
   head('指数期权','中金所现金交割的股指期权 · 沪深300、上证50、中证1000；不混入 ETF 期权。',ctrl);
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
 return {title,overview,seats,options};
};
