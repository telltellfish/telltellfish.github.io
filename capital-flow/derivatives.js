'use strict';
window.makeDerivativeDesk=function({D,state,root,selectedDate,pinDate,knownBy=()=>null,observed=()=>true,ok,fmt,sg,sum,esc,select,head,chapter,statline,chart1,bar,line,table,signal,calendar,observationDay,overviewDays,register}){
 const books=D.derivatives||{}, dates=Object.keys(books).sort(), names={IF:'沪深300',IH:'上证50',IC:'中证500',IM:'中证1000',IO:'沪深300',HO:'上证50',MO:'中证1000'};
 const indices=['MO','IO','HO'],funds=['510300','588000','159915','510500'],etfs=D.etfOptions||{},fundDates=Object.keys(etfs).sort();
 Object.assign(names,{'510300':'沪深300 ETF','588000':'科创50 ETF','159915':'创业板 ETF','510500':'中证500 ETF'});
 const chainFor=p=>funds.includes(p)?etfs:books;
 const dayTotals=D.etfOptionDaily||{};
 const etfDays=[...new Set([...Object.keys(dayTotals),...fundDates])].sort();
 const metrics=(d,p)=>etfs[d]?.research?.[p]??dayTotals[d]?.[p];
 const sessions=[...new Set([...calendar,...dates,...etfDays,...fundDates.map(d=>etfs[d].previous)])].sort();
 const optionDays=(p,day,n)=>sessions.filter(d=>d>=(funds.includes(p)?fundDates:dates)[0]&&d<=day).slice(-n);
 const ratio=(a,b)=>ok(a)&&ok(b)&&b>0?a/b:null, pct=x=>ok(x)?fmt(x)+'%':'暂无';
 const codes=(obj,p)=>Object.keys(obj||{}).filter(k=>!p||k.startsWith(p)).sort();
 const opt=p=>[p,names[p]+' · '+p], col=['#465cad','#cb7840','#7a4a84'];
 const fundLens=window.etfOptionLens({etfs,funds,names,metrics,ok,fmt,sg,pct,ratio,skewText,statline,chart1,bar,line,table,signal,col});
 function matchedMonth(day,p,m,month){
   if(!funds.includes(p))return month.t;
   const pair=metrics(day,p)?.positions?.matched?.[m],t=month.t.slice();
   t[2]=pair?.[0]??null;t[5]=pair?.[1]??null;
   return t;
 }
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
 function overview(day){
   const book=books[day],r=ranked(book?.f||{}),order=['MO','IO','HO'].filter(p=>ok(book?.research?.[p]?.iv30)).sort((a,b)=>book.research[b].iv30-book.research[a].iv30);
   const ps=Object.values(D.futuresPositions?.[day]||{}),changes=ps.map(g=>g.dayChange);
   const breadth=changes.length===4&&changes.every(ok)?'四个品种中 '+changes.filter(v=>v>0).length+' 个增仓、'+changes.filter(v=>v<0).length+' 个减仓。':'';
   return {seats:book&&Object.keys(book.f||{}).length?breadth+seatText(r)+'完整双榜覆盖 '+r.cover+' 个挂牌合约。':'当日无已核验席位榜。',
     options:pricingSummary(day,order)+etfSummary(day)}
 }
 function etfSummary(day){
   const r=etfs[day]?.research;
   if(!r)return '';
   const valid=funds.filter(p=>ok(r[p].iv30)).sort((a,b)=>r[b].iv30-r[a].iv30);
   if(!valid.length)return fundLens.summary(day);
   return ' ETF 期权另计：'+valid.map(p=>names[p]+' '+pct(r[p].iv30)).join('、')+'（30 天平值隐波）。';
 }
 function pricingSummary(day,order){
   if(!order.length)return '当日没有可比的固定30天定价。';
   const all=books[day].research,p=order[0],x=all[p],parts=[order.map(k=>names[k]+' '+pct(all[k].iv30)).join('、')+'（30天平值隐波，年化）。'];
   if(order.length>1)parts.push('同样名义敞口，'+names[p]+'计入的波动'+(x.iv30===all[order.at(-1)].iv30?'与其他样本相同。':'最大；约为'+names[order.at(-1)]+'的 '+fmt(x.iv30/all[order.at(-1)].iv30)+' 倍。'));
   if(ok(x.rv30))parts.push(names[p]+(x.iv30<x.rv30?'的定价低于过去30天实波 '+pct(x.rv30)+'，没有按近期震荡强度持续来定价。':x.iv30>x.rv30?'的定价高于过去30天实波 '+pct(x.rv30)+'，期权价格已为波动扩大留出余量。':'的定价与近期实波相当。'));
   if(ok(x.skew))parts.push(skewText(x.skew));else parts.push('缺少两侧可比报价，不判断哪一侧更贵。');
   return parts.join('');
 }
 function implications(day,p,x){
   if(!ok(x.iv30))return;
   const near=x.iv30*Math.sqrt(30/365),delta=ok(x.rv30)?x.iv30-x.rv30:null;
   const prev=optionDays(p,day,2).at(-2),y=chainFor(p)[prev]?.research?.[p];
   signal('风险预算｜每 100 万元与'+names[p]+'等幅变动的敞口，30 天一个标准差约 '+fmt(near)+' 万元。用于对比相同本金的波动风险，不是最大可能损失；组合与标的之间仍可能存在跟踪误差。');
   if(ok(delta))signal('定价押注什么｜'+(delta<0?'未来隐波比过去实波低 '+fmt(-delta)+' 个点。若近期震荡延续，实际波动可能超过当前定价；若波动降下来，这个折价有理由存在。':delta>0?'未来隐波比过去实波高 '+fmt(delta)+' 个点。若行情只重复近期的波动，买方为波动扩大的可能性付了溢价；若波动进一步放大，这个溢价可能合理。':'未来定价接近过去实波；新的冲击或显著平静才会拉开差距。')+(ok(x.rank)?' 该标的隐波处在此前 '+x.priorN+' 个有效观察的第 '+fmt(x.rank)+' 百分位。':' 历史有效样本不足，不作贵贱排名。'));
   const movement=ok(y?.iv30)?' 相较 '+prev+'，平值隐波变化 '+sg(x.iv30-y.iv30)+' 点'+(ok(x.skew)&&ok(y.skew)?'，保护偏度变化 '+sg(x.skew-y.skew)+' 点':'')+'。':'';
   const gap=window.FundingEvidence.missingSkew(x);
   signal('该防哪一侧｜'+(gap?gap.reason+'。不据此判断两侧强弱。':skewText(x.skew))+(ok(x.skew)&&Math.abs(x.skew)>=.1?'这是同期限、同绝对敏感度的相对报价，不是买方净流入或涨跌概率。':'')+movement);
   if(funds.includes(p)&&!ok(x.skew)){
     const rows=Object.entries(etfs[day].o).filter(([m,r])=>m.startsWith(p+'-')&&r.surface.days>=3&&ok(r.surface.put25)&&ok(r.surface.call25));
     const ref=rows.sort((a,b)=>Math.abs(a[1].surface.days-30)-Math.abs(b[1].surface.days-30))[0]?.[1];
     if(ref)signal('可比挂牌月｜'+ref.expiry+' 到期（剩 '+ref.surface.days+' 天），25Δ 认沽 '+pct(ref.surface.put25)+'、认购 '+pct(ref.surface.call25)+'。'+skewText(ref.surface.put25-ref.surface.call25)+' 只代表这个到期月，不替代 30 天偏度。');
   }
   if(ok(x.iv60))signal('下一步验证｜30天定价'+(x.iv30>=x.iv60?'高于或等于':'低于')+'60天定价（'+pct(x.iv60)+'）。若平值隐波与认沽偏度一起上升，才同时看到整体风险重估和下行保护加价；若只升平值、偏度不升，首先解释为双向波动变贵。');
   else signal('下一步验证｜60天平值定价缺失，不判断风险是否集中在近端；继续看同口径平值隐波与认沽偏度是否同步上升。');
 }
 function dateControl(){return select('derDay','观察日',dates.slice().reverse(),dates.at(-1))}
 const products=['IM','IC','IF','IH'], num=(x,unit,signed=false)=>ok(x)?(signed?sg(x):fmt(x))+unit:'暂无';
 function priceState(px,ch){
   if(!ok(px)||!ok(ch))return '缺同合约对照';
   if(!px||!ch)return '价格或持仓持平';
   return (px>0?'价升':'价跌')+(ch>0?'增仓':'减仓');
 }
 function positionReadout(x,ch,p,ev){
   const tag=priceState(x.pricePct,ch),b=x.basis5;
   const direction=({'价升减仓':'价格上涨而未平仓合约减少，与空头回补相容，不能确认由空头发起。',
     '价跌减仓':'价格下跌而存量敞口收缩，与多头离场相容，不能确认是多头主动抛售。',
     '价升增仓':'上涨伴随新仓参与，增仓不等于新增仓位全是看多。',
     '价跌增仓':'下跌伴随新仓参与，不能区分方向性做空与套保需求。'})[tag]||'量价方向不明确。';
   const phase=!ok(b)?'5 日基差待核':b<0?'5 日基差走弱':b>0?'5 日基差走强':'5 日基差持平';
   const protection=p==='IC'?'无同标的股指期权':!ok(ev.sk)?'无可比偏度变化':ev.sk>0?'认沽相对升价':ev.sk<0?'认沽相对降价':'认沽偏度持平';
   return {title:[tag,phase,protection].join(' · '),direction};
 }
 function positionCost(day,p){
   if(knownBy()||!window.FundingEvidence)return null;
   const spots=D.marketCompass?.anchors?.[day]?.spots;
   return FundingEvidence.costs(window.ETF_BOARDS_DATA?.subscriptionCost,day,spots)
     .find(row=>row.name===names[p]&&ok(row.anchor))||null;
 }
 function productStrip(day,selected){
   const group=document.createElement('div');group.className='position-strip position-compare';group.setAttribute('aria-label','四指数持仓对照');
   for(const p of products){
     const g=D.futuresPositions[day][p],b=document.createElement('button'),f=books[day].f,front=codes(f,p)[0],x=g?.contracts[front],cost=positionCost(day,p);
     if(!g||!x)continue;
     b.type='button';b.setAttribute('aria-pressed',String(p===selected));b.title='查看'+names[p]+'逐合约分析';
     const pair=(k,v)=>'<span>'+esc(k)+'<b>'+esc(v)+'</b></span>';
     b.innerHTML='<small>'+esc(p)+' · '+esc(names[p])+'<em>'+esc(priceState(x.pricePct,f[front][2]))+'</em></small>'+
       '<strong>'+num(g.oi/10000,' 万手')+'</strong>'+pair('总持仓日变',num(g.dayChange,' 手',true))+
       pair(front+' 基差',num(x.basis,' 点',true))+(cost?pair('ETF 成本偏离',num(cost.gap,'%',true)):'');
     b.onclick=()=>{const ctl=root.querySelector('[data-key=seatProd]');ctl.value=p;ctl.dispatchEvent(new Event('change',{bubbles:true}));root.querySelector('[data-key=seatProd]')?.focus()};group.append(b);
   }
   root.append(group);
 }
 function positionEvidence(day,p,focus,x,ch,g){
   const op={IM:'MO',IF:'IO',IH:'HO'}[p],prev=calendar.filter(d=>d<day).at(-1);
   const opt=books[day]?.research?.[op],old=books[prev]?.research?.[op],diff=(a,b)=>ok(a)&&ok(b)?a-b:null;
   const iv=diff(opt?.iv30,old?.iv30),sk=diff(opt?.skew,old?.skew),wing=diff(opt?.p25,opt?.iv30);
   const cost=positionCost(day,p),rawVix=knownBy()?null:D.marketCompass?.risk?.[day]?.assets?.[{IM:3,IH:0,IF:1}[p]];
   const [cycles,avg]=x.peers[6],other=diff(g.dayChange,ch);
   const volume=books[day].f[focus][0],intensity=ok(ch)&&volume>0?Math.abs(ch)/volume*100:null;
   const front=window.FundingEvidence?.rollingFront(D,calendar,day,p);
   const protection=ok(sk)&&ok(iv)?sk>0&&iv>0?'平值隐波与认沽偏度同步上行，下行保护相对加价':sk<0&&iv<0?'平值隐波与认沽偏度均回落，保护定价降温':sk>0?'认沽偏度抬升，但平值隐波未同步上行':iv>0?'平值隐波抬升，认沽偏度未同步上行':'平值隐波与偏度未同时抬升':'缺少可比期权证据，不能据此确认保护需求';
   const basis=ok(x.basis5)&&ok(x.basis)?(x.basis5>0&&x.basis<0?'贴水较五日前收窄':x.basis5<0?'期货相对现货较五日前走弱':x.basis5>0?'期货相对现货较五日前走强':'基差与五日前持平'):'缺少五日前的基差对照';
   const check=ok(x.basis)&&x.basis<0?'看贴水能否继续收窄':'看期货相对现货能否持续走强';
   const verify=op&&ok(sk)?(sk>0?'、认沽偏度能否回落':'、认沽偏度是否再度抬升'):'';
   const relative=cost?'指数'+(cost.price<cost.anchor?'低于':cost.price>cost.anchor?'高于':'等于')+' ETF 折算成本 '+fmt(cost.anchor)+' 点。':'';
   const details=[
     ['持仓',focus+' 价格 '+num(x.pricePct,'%',true)+'，日增减 '+num(ch,' 手',true)+'，占成交量的 '+pct(intensity)+'（取绝对值）；其余合约合计 '+num(other,' 手',true)+'，含合约进出。'],
     ['基差','收盘 '+num(x.basis,' 点',true)+'；同合约近 5 日 '+num(x.basis5,' 点',true)+'；较同交割阶段均值 '+num(diff(x.basis,avg),' 点',true)+'（'+cycles+' 个可比周期）。']
   ];
   if(front)details.push(['滚动近月',front.front+' 持仓变化 Z20 '+(ok(front.z)?num(front.z,' σ',true):'样本 '+front.count+'/20')+'，5 日基差变化 '+num(front.delta,' 点',true)+(front.roll?'。区间从 '+front.prior+' 切换至 '+front.front+'，含换月影响。':'。')]);
   const vixText=ok(rawVix?.[0])?'同标的波指 '+fmt(rawVix[0])+'（日变 '+num(rawVix[1],' 点',true)+'）。':'';
   const gap=window.FundingEvidence.missingSkew(opt);
   const skew=gap?'25Δ 偏度不计算：'+gap.reason:'25Δ 认沽减认购 '+num(opt.skew,' 点',true)+(ok(sk)?'（日变 '+num(sk,' 点',true)+'）':'（缺前日可比值）');
   const put=ok(wing)?'，认沽翼减平值 '+num(wing,' 点',true):'';
   details.push(['期权',op?vixText+'30 天平值隐波 '+pct(opt?.iv30)+(ok(iv)?'（日变 '+num(iv,' 点',true)+'）':'')+put+'。'+skew+'。隐波按结算价计算，非盘中 IVX。':'无同标的中金所股指期权，不做代理。']);
   if(cost)details.push(['ETF 成本',day+' 收盘 '+num(cost.price,' 点')+'，新增留存份额折算成本 '+num(cost.anchor,' 点')+'，偏离 '+num(cost.gap,'%',true)+'。']);
   else details.push(['ETF 成本',knownBy()?'申赎成本为事后复算，不进入当时判断。':'同日留存成本或指数收盘不完整，不用旧值替代。']);
   const confirmation=op?protection:'需结合后续持仓与基差核对';
   return {sk,details,judgment:basis+'，'+confirmation+'。'+relative+'下一步'+check+verify+'。'};
 }
 function seats(){
   if(!dates.length){head('期指持仓','暂无经过核验的交易所日表。');return}
   let ctrl=dateControl()+select('seatProd','标的指数',['IM','IC','IF','IH'].map(opt),'IM');
   const day=state.derDay,p=state.seatProd,book=books[day].f,months=codes(book,p);
   ctrl+=select('seatMonth','合约范围',[['all','全部挂牌月'],...months.map(m=>[m,m])],'all');
   head('期指持仓','中金所股指期货 · 挂牌合约与前20名会员榜',ctrl);
   const filter=state.seatMonth==='all'?p:state.seatMonth,ks=codes(book,filter),r=ranked(book,filter),ds=dates.filter(d=>d<=day).slice(-20),rs=ds.map(d=>ranked(books[d].f,filter));
   const g=D.futuresPositions[day]?.[p];
   if(!g){
     const totals=ks.map(k=>book[k]);
     statline([['成交量',num(sum(totals.map(v=>v[0])),' 手'),'所选合约'],
       ['总持仓',num(sum(totals.map(v=>v[1])),' 手'),'交易所日表'],
       ['持仓日变化',num(r.oi,' 手',true),'同合约增减合计'],['双榜覆盖',r.cover,'完整披露 / 所选合约']]);
     table('挂牌合约与持仓',['合约','成交量（手）','总持仓（手）','持仓日变化（手）','前20多头增减','前20空头增减'],
       ks.map(k=>{const [v,o,ch,a]=book[k];return [k,v,o,ch,a?.[2]??null,a?.[3]??null]}),['','int','int','sign','sign','sign']);
     chart1('持仓日变化',filter,ds,[bar('同合约日增减合计',rs.map((v,i)=>codes(books[ds[i]].f,filter).length?v.oi:null),col[0])],'手','同一挂牌月的增减，不计退出合约。');
     signal(seatText(r)+'当时可核验合约日表，价格、基差和隐波的联动研究尚未齐备。');
     return;
   }
   const focus=state.seatMonth==='all'?months[0]:filter,x=g.contracts[focus],ch=book[focus][2];
   productStrip(day,p);
   const ev=positionEvidence(day,p,focus,x,ch,g),read=positionReadout(x,ch,p,ev);
   const panel=document.createElement('section');panel.className='position-reading';
   panel.classList.add('position-cross');
   panel.innerHTML='<small>'+esc(names[p]+' · '+focus+(state.seatMonth==='all'?'（近月）':'')+' · '+day+' 收盘')+'</small><h3>'+esc(read.title)+'</h3><p>'+esc(read.direction)+'</p><dl class="position-facts">'+ev.details.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl><p><strong>综合研判　</strong>'+esc(ev.judgment)+'</p>'+
     '<details class="position-method"><summary>持仓、波动与成本怎么算</summary><p>同合约 Z20 用所选合约的当日增减与此前 20 个交易日比较。滚动近月 Z20 取每日近月合约自身的日增减，不相减两个不同合约的持仓。5 日滚动基差可能跨月。</p><p>持仓变化强度 = 当日持仓变化绝对值 ÷ 成交量，不是多空方向。波指和 30 天平值隐波口径不同，前者取 iFinD 收盘，后者取模型估计，日变均按上一交易日。</p><p>折算成本 = 同日指数收盘 × 观察期留存份额成本 ÷ 份额净值市值，只反映近期新增且未赎回的 ETF 份额，不代表全体投资者的实际成本。</p></details>';root.append(panel);
   statline([['所选合约持仓',num(book[focus][1],' 手'),focus+' · 日变 '+num(ch,' 手',true)],['同合约持仓变化 Z20',num(x.z20,' σ',true),'同合约此前 '+x.priorN+' / 20 日；标准差为零不计算'],['收盘基差',num(x.basis,' 点',true),'期货减现货；5日变化 '+num(x.basis5,' 点',true)],['合约价格日变',num(x.pricePct,'%',true),'同一合约收盘对收盘']]);
   table('各挂牌月 · 价格与持仓',['合约','量价状态','成交量（手）','持仓（手）','日变化（手）','价格日变（%）','持仓变化 Z20','基差（点）','5日基差变化（点）'],months.map(k=>{const y=g.contracts[k];return [k,priceState(y.pricePct,book[k][2]),book[k][0],book[k][1],book[k][2],y.pricePct,ok(y.z20)?y.z20:y.priorN<20?'仅 '+y.priorN+' / 20 日':'历史变化无波动',y.basis,y.basis5]}),['','','int','int','sign','sign','sign','sign','sign']);
   if(ok(x.z20))signal(focus+' 今日持仓增减比此前20个交易日的日均增减'+(x.z20<0?'低 ':x.z20>0?'高 ':'相差 ')+fmt(Math.abs(x.z20))+' 个标准差；衡量变化是否异常，不是涨跌概率。');
   const roll=g.rollCap==null?'近月不可比，不判断移仓。':g.rollCap>0?'近月减仓、较远合约 '+g.farAdds.join('、')+' 增仓；最多 '+fmt(g.rollCap,0)+' 手在数量上相互抵消，不是已确认的移仓量。':'未见近月减仓与同合约远月增仓同时出现。';
   signal(names[p]+'全品种｜总持仓日变 '+num(g.dayChange,' 手',true)+'；跨日共有合约 '+num(g.matched,' 手',true)+'，新挂牌持仓 '+num(g.entered,' 手')+'，退出合约前日持仓 '+num(g.exited,' 手')+'。'+roll);
   chart1('近20日 · 持仓日变化',filter,ds,[bar(state.seatMonth==='all'?'品种总持仓日变':focus+' 日变',ds.map(d=>state.seatMonth==='all'?D.futuresPositions[d]?.[p]?.dayChange??null:books[d].f[focus]?.[2]??null),col[0])],'手','总持仓比较两日全部挂牌月；单月只看同一真实合约，上市前不记零。');
   table('同交割阶段的历史基差 · '+focus,['历史范围','有效周期','当前基差（点）','同期均值（点）','当前减均值（点）'],[3,6,9].map(n=>{const [count,mean]=x.peers[n];return ['前'+n+'个交割周期',count+' / '+n,x.basis,mean,ok(mean)&&ok(x.basis)?x.basis-mean:null]}),['','','sign','sign','sign']);
   const hist=ds.map(d=>D.futuresPositions[d]?.[p]?.contracts[focus]);
   chart1('当前合约基差与历史同期',focus,ds,[line('同合约收盘基差',hist.map(v=>v?.basis??null),col[0]),
     line('过去6周期同期均值',hist.map(v=>v?.peers[6][1]??null),col[1],{lineStyle:{type:'dashed'}})],'点','每个日期仅采用当时可见的已完成周期；缺同期限样本时保留断点。');
   signal('本期'+(ok(g.cycleDay)?'为上次近月退出后第 '+g.cycleDay+' 个交易日':'交割序号未核齐')+'。历史只取相同交易日序号、相同相对近月的月份间隔；至少两个有效周期才给均值。基差以点计，指数水平不同也会影响跨期比较。');
   signal(names[p]+' · '+seatText(r)+' 完整榜单 '+r.cover+' 个合约。');
   statline([['上榜多头增减',r.n?sg(r.l,0)+' 手':'暂无','当日持买单榜'],['上榜空头增减',r.n?sg(r.s,0)+' 手':'暂无','当日持卖单榜'],['多空增减差',r.n?sg(r.l-r.s,0)+' 手':'暂无','多头增减 − 空头增减'],['全合约持仓变化',sg(r.oi,0)+' 手','所选范围，不限上榜席位']]);
   chart1('谁在增仓，谁在减仓',filter,ds,[bar('多头增减',rs.map(x=>x.n?x.l:null),col[0]),bar('空头增减',rs.map(x=>x.n?x.s:null),col[1])],'手','取当日两侧各自前20名披露的日增减。榜单可换人，挂牌合约也会更替；缺榜留空。');
   table('挂牌合约与席位覆盖',['合约','前20多头','前20空头','多头增减','空头增减','多空增减差'],ks.map(k=>{
     const seats=book[k][3];return [k,...(seats?[...seats,seats[2]-seats[3]]:[null,null,null,null,null])];
   }),['','int','int','sign','sign','sign']);
   if(r.n){const base=Math.abs(r.l)+Math.abs(r.s);
     signal('完整双榜内：多头变动占 '+pct(base?100*Math.abs(r.l)/base:null)+'，空头变动占 '+pct(base?100*Math.abs(r.s)/base:null)+'；多空增减差占比 '+num(base?100*(r.l-r.s)/base:null,'%',true)+'。分母为两侧汇总增减的绝对值之和；两侧都不动则不算，不是全市场开平仓贡献率。');}
   signal('每张期货合约同时有多方和空方。两侧榜单分别排名；跨合约合计按手数而非按名义本金，不代表全市场净持仓或新增资金。');
 }
 function skewText(v){return !ok(v)?'缺少合格的 25Δ 双侧报价，不判两侧强弱。':Math.abs(v)<.1?'认沽与认购隐波相差不足0.10个百分点，两侧接近。':(v>0?'认沽保护':'认购上行')+'一侧贵 '+fmt(Math.abs(v))+' 个波动率点。'}
 function ivScale(iv){return ok(iv)?'年化 '+pct(iv)+'，按波动随时间平方根缩放，折成30个自然日约 '+pct(iv*Math.sqrt(30/365))+' 的一个标准差。不是预计涨跌幅，也不是保证区间。':'当日平值隐波不可算，不用其他日期代替。'}
 const guides={
   '定价与偏度':[
    ['平值隐含波动率（IV）','用当日结算价反推：模型需要多大的波动才能解释这份权利金？平值取接近标的远期价格的位置；30天是期限，年化只是统一单位。'],
    ['实际波动率（RV）与历史分位','RV 用过去30个自然日内的标的收盘变化（ETF 用复权收益）计算。IV 高于 RV，表示未来定价高于过去实况，不证明期权一定贵。分位比较此前40个交易日的有效 IV，至少20个值；不是涨跌概率。'],
    ['30天与60天','同一标的、同为平值时，30天 IV 高于60天，表示近端波动定价较高；不能由此判断指数会跌。'],
    ['25Δ 与保护偏度','Delta 衡量期权价格对标的微小变化的敏感度。这里认沽取 −0.25、认购取 +0.25，比较相同绝对敏感度，并非相同执行价或25%的涨跌概率。偏度＝认沽 IV 减认购 IV，正值表示下行保护按隐波计更贵。']
   ],
   '成交与持仓':[
    ['成交量、成交额、持仓量','成交量是当日成交手数，成交额是实际成交权利金，持仓量是收盘时未平仓手数。一份合约同时有买方和卖方。'],
    ['三种 PCR','都用认沽除以认购。成交量 PCR 为1.20，表示每100手认购对应120手认沽；若成交额比值不同，说明两侧平均每手成交权利金不同。不识别是买入保护还是卖出认沽。'],
    ['20日量仓相关','比较成交量与持仓量日对数变化的同步程度，范围 −1 到 +1。正值不等于持续增仓；两者一起下降也会正相关。']
   ],
   '合约明细':[
    ['执行价与到期月','执行价是合约约定的点位或价格。先固定同一个月份，再比较成交和持仓在哪些执行价附近集中；合约手数不是权利金金额。'],
    ['平值跨式成本','同到期、同平值执行价的认购与认沽结算价之和，除以标的收盘价。它是两份期权的价格占比，不是30天隐波，也不是保证会实现的涨跌幅。'],
    ['上下5%权利金','相对当日现货，在下方5%取认沽，在上方5%取认购，按每万元名义本金计价。与25Δ的比较基准和单位都不同，不可用来填补那张图的缺口。'],
    ['持仓变化与 PCR','持仓日增减是未平仓手数变化；成交或持仓 PCR 分别是对应认沽手数与认购手数之比。都不能辨别主动买卖方向。']
   ],
   '历史验证':[
    ['比较对象','把起点30天隐波和起点过去30天实波分别当作对照，与随后30天实际波动比较。三者均用年化百分比，检验幅度，不检验方向。'],
    ['平均绝对误差（MAE）','每个窗口取预测值与结果之差的绝对值再平均，单位为波动率点。越小仅表示这一批观察贴得更近。'],
    ['成熟与非重叠窗口','只使用在所选观察日已经走完的窗口；再去除共用同一段行情的窗口，避免把一次波动重复当成多次证据。']
   ]};
 function guide(mode){const el=document.createElement('details');el.className='reader-note';el.innerHTML='<summary>怎么看 · '+esc(mode)+'</summary><dl>'+guides[mode].map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>';root.append(el)}
 const wingReason=list=>window.FundingEvidence.wingReason(list,fmt);
 function wingHistory(p,daily,scope){
   const sides=[['p25','认沽',col[2]],['c25','认购',col[0]]],rows=daily.map(d=>chainFor(p)[d]?.research?.[p]),missing=[];
   rows.forEach((x,i)=>{if(!x){missing.push([daily[i],'两侧','当日无已核验合约链']);return}
     for(const [k,label] of sides)if(!ok(x[k]))missing.push([daily[i],label,wingReason(x.wingGaps?.[k])||'无可比值'])});
   const counts=sides.map(([k])=>rows.filter(x=>ok(x?.[k])).length),paired=rows.filter(x=>ok(x?.p25)&&ok(x?.c25)).length;
   chart1('下行保护与上行参与的相对价格',scope,daily,sides.map(([k,label,c])=>line('25Δ'+label+' IV',rows.map(x=>x?.[k]??null),c,{showSymbol:true,showAllSymbol:true,symbolSize:5})),'年化 %',
    '认沽线高于认购线：同为30天、相同绝对 Delta 时，下行保护按隐波计更贵。'+daily.length+' 个交易日：认沽有效 '+counts[0]+' 天，认购 '+counts[1]+' 天，两侧可比 '+paired+' 天。仅连相邻有效日，孤立观测保留圆点。');
   if(missing.length){const el=document.createElement('details');el.className='reader-note gap-note';el.innerHTML='<summary>断在哪里，为什么？ · '+new Set(missing.map(r=>r[0])).size+' 个交易日</summary><p>先在各到期月找两档有效报价夹住25Δ，再用覆盖30天的到期月换算。任一步不成立，只留空对应一侧，不补零、不跨日连线。</p><ul>'+missing.map(([day,side,why])=>'<li><b>'+esc(day+' · '+side)+'</b>　'+esc(why)+'</li>').join('')+'</ul>';root.append(el)}
 }
 function research(day,p,mode){
   const book=chainFor(p),x=book[day].research[p],daily=optionDays(p,day,Number(state.opWindow||20)),arr=k=>daily.map(d=>book[d]?.research?.[p]?.[k]??null);
   const spread=ok(x.iv30)&&ok(x.rv30)?x.iv30-x.rv30:null,scope=names[p]+' · '+day;
   const isFund=funds.includes(p);
   if(mode==='定价与偏度'){
     if(isFund&&x.front){
       fundLens.front(day,p);
       guide(mode);
       fundLens.sameExpiry(day,p,daily,scope);
     }else{
       implications(day,p,x);
       if(p==='510300'||p==='IO'){
         const a=etfs[day]?.research?.['510300']?.iv30,b=books[day]?.research?.IO?.iv30;
         if(ok(a)&&ok(b))signal('沪深300对照｜同日 30 天平值隐波：510300 ETF 期权 '+pct(a)+'，股指期权 IO '+pct(b)+'，前者减后者为 '+sg(a-b)+' 个波动率点。两者标的及交割方式不同，价差不等于套利收益。');
       }
       if(!funds.includes(p)||!ok(x.iv30))signal(names[p]+' · 未来30天平值隐波：'+ivScale(x.iv30)+(ok(spread)?' 相比过去30天实波，年化口径'+(spread>=0?'高 ':'低 ')+fmt(Math.abs(spread))+' 个百分点。':'')+skewText(x.skew));
       guide(mode);
       statline([['30天平值隐波',pct(x.iv30),'年化 · 结算价模型'],['过去30天实际波动',pct(x.rv30),'已发生 · 收盘对数收益'],['下行保护偏度',ok(x.skew)?sg(x.skew)+' 点':'档位不足','30天 · 25Δ认沽减认购'],['隐波历史分位',x.priorN<20?'样本积累中':pct(x.rank),'此前40日内 '+x.priorN+' 个有效值 · 至少20个']]);
       table(isFund?'四只 ETF 期权 · 同日波动定价':'同日三个指数，统一看未来30天',[isFund?'ETF':'指数','平值隐波（%）','过去实波（%）','认沽25Δ IV（%）','认购25Δ IV（%）','保护偏度（点）','60天平值隐波（%）'],(isFund?funds:indices).map(k=>{const v=book[day].research[k];return [names[k],v.iv30,v.rv30,v.p25,v.c25,v.skew,v.iv60]}),['','','','','','sign','']);
     }
     const months=codes(book[day].o,p);
     if(isFund&&daily.length===1){
       const values=k=>months.map(m=>book[day].o[m].surface[k]);
       chart1('各到期月的波动定价',scope,months.map(m=>book[day].o[m].expiry),[bar('平值 IV',values('atm'),col[0]),bar('25Δ 认沽',values('put25'),col[2]),bar('25Δ 认购',values('call25'),col[1])],'年化 %','首个合约观察日按真实到期日对比；未覆盖有效行权价的档位留空。');
     }else{
       chart1('短期波动是否比远期贵',scope,daily,[line('30天平值隐波',arr('iv30'),col[0],{showSymbol:daily.length<=5,symbolSize:6}),line('60天平值隐波',arr('iv60'),col[2],{showSymbol:daily.length<=5,symbolSize:6}),line('过去30天实际波动',arr('rv30'),col[1],{showSymbol:daily.length<=5,symbolSize:6})],'年化 %','在包围目标日的相邻期限之间按总方差插值。近期曲线倒挂是近端定价较贵，不等于标的必跌。');
       wingHistory(p,daily,scope);
     }
     table('实际挂牌月的波动率曲线',['月份','合约到期日','剩余自然日','平值 IV（%）','25Δ认沽 IV（%）','25Δ认购 IV（%）','有效虚值档数'],months.map(m=>{const r=book[day].o[m],s=r.surface;return [m,r.expiry,s.days,s.atm,s.put25,s.call25,s.used]}),['','','int','','','','int']);
     signal('这是平值模型隐波，不是官方 VIX。用同日结算价，零利率近似、平价反推远期；只用当日有成交的定价档，不外推。缺值表示不可比，不是风险为零。');
   }else if(mode==='成交与持仓'){
     guide(mode);
     signal('全到期月合计：每100手认购成交，对应 '+fmt(ok(x.pcrVol)?100*x.pcrVol:null)+' 手认沽；每100元认购权利金成交，对应 '+fmt(ok(x.pcrCash)?100*x.pcrCash:null)+' 元认沽。两者都不区分主动买方和卖方。');
     const interest=isFund?fundLens.officialPCR(x):x.pcrOI,oiLabel=isFund?'日末持仓 PCR':'持仓量 PCR';
     statline([['成交量 PCR',fmt(x.pcrVol),'认沽手数 / 认购手数'],['成交额 PCR',fmt(x.pcrCash),'实际权利金金额之比'],
       [oiLabel,fmt(interest),'未平仓手数之比'],isFund?
       [x.oiBasis==='prior'?'次日前值 PCR':'盘末快照 PCR',x.oiBasis==='noSnapshot'?'无快照':fmt(x.pcrOI),'按全部挂牌合约合计']:
       ['20日量仓相关',fmt(x.volOiCorr),'需连续21日成交与持仓']]);
     if(isFund)etfActivity(day,p);
     if(daily.length>1)chart1('资金成交与合约手数是否一致',scope,daily,[line('成交额 PCR',arr('pcrCash'),col[0],{showSymbol:daily.length<=5,symbolSize:6}),line('成交量 PCR',arr('pcrVol'),col[1],{showSymbol:daily.length<=5,symbolSize:6}),line(oiLabel,isFund?daily.map(d=>fundLens.officialPCR(metrics(d,p))):arr('pcrOI'),col[2],{showSymbol:daily.length<=5,symbolSize:6})],'比值','先加总全部挂牌月份的原始量，再算认沽与认购的比值；实际成交额不以结算价乘手数替代。');
     const dated=codes(book[day].o,p).map(m=>{const v=book[day].o[m];return [m,{...v,t:matchedMonth(day,p,m,v)}]});
     const hasChanges=dated.some(([,v])=>ok(v.t[2])||ok(v.t[5]));
     table('认沽／认购：按真实到期月拆分',['月份','认购成交（手）','认沽成交（手）','认购权利金（亿元）','认沽权利金（亿元）',...(hasChanges?(isFund?['认购同合约增减','认沽同合约增减']:['认购持仓增减','认沽持仓增减']):[])],dated.map(([m,v])=>[m,v.t[0],v.t[3],...(v.amount?v.amount.map(a=>a/1e8):[null,null]),...(hasChanges?[v.t[2],v.t[5]]:[])]),['','int','int','','','sign','sign']);
     if(isFund)signal('持仓增减只比较相邻交易日相同合约；新挂和到期不算主动增减仓。交易所日末持仓不倒推到单一合约。');
     else signal('量仓同升和同降都可能使相关系数为正；仅说明活跃度与未平仓量是否同步，不识别资金方向。');
   }else{
     guide(mode);const a=x.audit;signal(names[p]+'：已有 '+a.matured+' 个到期可回访的观测日；去掉窗口重叠后，剩 '+a.independent+' 个。检验的是波幅大小，不是涨跌命中率。');
     statline([['隐波预测误差',ok(a.ivMAE)?fmt(a.ivMAE)+' 点':'暂无','非重叠窗口 · 平均绝对误差'],['沿用过去实波的误差',ok(a.rvMAE)?fmt(a.rvMAE)+' 点':'暂无','同一批起点、同一结果'],['独立窗口数',fmt(a.independent,0),'自 '+a.since+' 开始归档'],['最后已结束窗口',a.lastEnd||'暂无','未结束的不计分']]);
     const ex=a.examples;
     if(ex.length)chart1('当时怎么定价，后来实际波动多大','最近最多12个非重叠窗口',ex.map(r=>r[0]),[bar('起点30天隐波',ex.map(r=>r[2]),col[0]),bar('后30天实际波动',ex.map(r=>r[4]),col[1])],'年化 %','横轴为预测起点，只显示在所选观察日已经走完30个自然日的窗口。');
     table('逐窗核验',['预测起点','观察终点','当时30天隐波（%）','起点过去实波（%）','随后实际波动（%）'],ex.slice().reverse());
     signal('这是历史回放，不是前瞻样本外交易业绩。误差越小表示这批窗口贴得更近；窗口少、市场阶段有限，不据此判断长期预测优势。');
   }
 }
 function etfStrip(day,selected){
   if(!day||(!dayTotals[day]&&!etfs[day]))return;
   const historical=!etfs[day],front=fundLens.common(day);
   const group=document.createElement('div');
   group.className='position-strip etfo-strip';group.setAttribute('role','group');group.setAttribute('aria-label','ETF 期权代表合约链');
   root.insertAdjacentHTML('beforeend','<div class="etfo-heading"><strong>ETF 期权</strong><span>'+esc(day)+' · 权利金成交额 / '+(historical?'成交与持仓':front?front.days+' 天挂牌月隐波':'30 天平值隐波')+'</span></div>');
   for(const p of funds){
     const r=metrics(day,p),prior=metrics(etfs[day]?.previous,p);
     const diff=ok(r.iv30)&&ok(prior?.iv30)?r.iv30-prior.iv30:null;
     const b=document.createElement('button');
     b.type='button';b.dataset.etfOption=p;b.setAttribute('aria-pressed',String(p===selected));
     b.title='查看'+names[p]+'期权 · '+p;
     const facts=historical?['成交 '+fmt(r.vol/1e4)+' 万手','持仓 '+fmt(r.oi/1e4)+' 万手']:
       r.front?['剩 '+r.front.days+' 天 · '+pct(r.front.atm),'成交 PCR '+fmt(r.pcrVol)]:
       ['隐波 '+pct(r.iv30),ok(diff)?'隐波日变 '+sg(diff)+' 点':'成交 PCR '+fmt(r.pcrVol)];
     b.innerHTML='<small>'+esc(names[p])+' <b>'+p+'</b></small><strong>'+fmt(r.cashYi)+' <em>亿元</em></strong><span>'+facts[0]+'</span><span>'+facts[1]+'</span>';
     b.onclick=()=>{const ctl=root.querySelector('[data-key=opProd]');ctl.value=p;ctl.dispatchEvent(new Event('change',{bubbles:true}));root.querySelector('[data-etf-option="'+p+'"]')?.focus({preventScroll:true})};
     group.append(b);
   }
   root.append(group);
 }
 function jumpOption(label,target){
   const b=document.createElement('button');b.className='etfo-reset';b.textContent=label;
   b.onclick=()=>{pinDate(target);root.querySelector('[data-key=opProd]').dispatchEvent(new Event('change',{bubbles:true}))};
   root.append(b);
 }
 function etfActivity(day,p){
   const ds=sessions.filter(d=>d>=etfDays[0]&&d<=day).slice(-Number(state.opWindow||20));
   const series=(k,scale=1)=>ds.map(d=>{const v=metrics(d,p)?.[k];return ok(v)?v/scale:null});
   if(ds.length<2)return;
   const scope=names[p]+' · '+day;
   chart1('期权权利金成交额',scope,ds,[bar('权利金成交额',series('cashYi'),col[0])],'亿元','认购与认沽合计，不是 ETF 申赎额。');
   fundLens.interestChart(ds,p,scope);
 }
 function etfDailyView(day,p){
   const r=metrics(day,p),scope=names[p]+' · '+day;
   chapter(1,'成交与持仓',scope);
   statline([['成交量',fmt(r.vol/1e4)+' 万手','认购与认沽合计'],['日末持仓',fmt(r.oi/1e4)+' 万手','未平仓合约'],['成交量 PCR',fmt(r.pcrVol),'认沽成交 ÷ 认购成交'],['持仓量 PCR',fmt(r.pcrOI),'认沽持仓 ÷ 认购持仓']]);
   signal('交易所日表｜仅有标的汇总，不能由总成交额推算各行权价的隐波或偏度。分月定价自 '+fundDates[0]+' 起。');
   jumpOption('查看最新定价',null);
   table('四只 ETF 期权 · '+day,['期权标的','成交额（亿元）','成交量（万手）','持仓量（万手）','成交量 PCR','持仓量 PCR'],funds.map(k=>{
     const v=metrics(day,k);return [names[k]+' · '+k,v.cashYi,v.vol/1e4,v.oi/1e4,v.pcrVol,v.pcrOI]
   }));
   etfActivity(day,p);
 }
 function options(){
   if(!dates.length&&!etfDays.length){head('指数与 ETF 期权','暂无经过核验的合约链。');return}
   const choices=[...(dates.length?indices:[]),...(etfDays.length?funds:[])];
   const requested=new URL(location.href).searchParams.get('option');
   const product=select('opProd','期权标的',choices.map(opt),choices.includes(requested)?requested:choices[0]);
   const p=state.opProd,isFund=funds.includes(p),source=chainFor(p),key=isFund?'etfoDay':'derDay';
   const available=isFund?etfDays:dates,pinned=selectedDate(),choicesByDate=available.slice().reverse();
   const verifiedOn=window.ETF_BOARDS_DATA?.receiptDays?.[isFund?'etfOptions':'options']?.[pinned];
   const late=pinned&&verifiedOn>pinned&&!available.includes(pinned)&&new URLSearchParams(location.search).get('basis')!=='revised';
   if(pinned&&!available.includes(pinned))choicesByDate.unshift([pinned,pinned+(late?' · 后补核验':' · 无记录')]);
   let ctrl=select(key,'观察日',choicesByDate,available.at(-1))+product;
   const day=state[key];
   ctrl+=select('opWindow','趋势窗口',[['5','近一周'],['20','近一月'],['60','近三月']],'20');
   head('指数与 ETF 期权','中金所股指期权与沪深 ETF 期权分开统计。同一指数只选一只活跃 ETF。',ctrl);
   if(!available.includes(day)){
     if(late)signal('当日尚未核验｜'+day+' 的'+names[p]+'期权数据于 '+verifiedOn+' 核验完成。事后复盘可查看这期数据。');
     else signal('观察日无记录｜'+day+' 没有已核验的'+names[p]+'期权记录。可选日期：'+available[0]+' 至 '+available.at(-1)+'。');
     jumpOption('查看最新记录',null);
     if(isFund&&books[day]){
       chapter(1,'同日股指期权',day+' · 与 ETF 期权分开统计');
       table('股指期权定价',['股指','30天平值隐波（%）','过去实波（%）','成交量 PCR','持仓量 PCR'],indices.map(k=>{const v=books[day].research[k];return [names[k],v.iv30,v.rv30,v.pcrVol,v.pcrOI]}));
     }else if(!isFund)etfStrip(day,p);
     return;
   }
   const stripDay=isFund?day:(pinned||day!==dates.at(-1))?day:etfDays.at(-1);
   etfStrip(stripDay,p);
   if(isFund&&!etfs[day])return etfDailyView(day,p);
   const book=source[day].o,months=codes(book,p);
   const x=source[day].research?.[p];
   if(isFund)fundLens.provenance(day,p);
   for(const [i,title] of ['定价与偏度','成交与持仓'].entries()){
     chapter(i+1,title,names[p]+' · '+p+' · '+day);
     if(isFund&&i===1){
       signal('样本口径｜'+names[p]+' 期权共 '+x.n+' 份合约，含 '+x.adjusted+' 份调整合约。成交与持仓统计全部系列；隐波、跨式和上下 5% 权利金只用标准合约。成交额是期权权利金，不是 ETF 成交额或申赎额。');
       if(!ok(book[months[0]]?.t[1]))signal('持仓口径｜仅展示能核验的交易所日末汇总。未取得逐合约持仓，不按比例分配或补零。');
       fundLens.interest(day,p);
     }
     if(x)research(day,p,title);else signal('所选标的当日没有已核验的研究数据。');
   }
   const current=isFund?months.find(k=>book[k].expiry>day):months[0];
   chapter(3,'合约明细','同一到期月',months.length?select('opMonth','到期合约月',months,current||months[0]):'');
   optionContracts(day,p,book,months);
   chapter(4,'历史验证','仅计已结束的窗口');
   if(x?.historyPending)signal('当日合约已经核验，历史回执尚未齐备。暂不展示后补批次计算的分位、量仓相关和历史验证。');
   else if(isFund&&x?.audit&&!x.audit.matured)signal('历史验证｜'+names[p]+' 期权从 '+x.audit.since+' 开始归档，截至观察日还没有走完 30 个自然日的有效样本。');
   else if(x?.audit)research(day,p,'历史验证');else signal('截至观察日暂无可回访数据。');
 }
 function optionContracts(day,p,book,months){
   guide('合约明细');
   const m=state.opMonth,r=book[m];if(!r){signal('所选日期无已核验的到期合约。');return}
   const [cv,co,dc,pv,po,dp]=matchedMonth(day,p,m,r),[dw,uw]=r.wings,d=ok(dw)&&ok(uw)?dw-uw:null;
   const wingWord=ok(d)?(Math.abs(d)<.005?'两侧成本相近。':(d>0?'下方保护':'上方参与')+'比另一侧贵 '+fmt(Math.abs(d))+' 元／万元名义本金。'):'执行价覆盖不足，不能比较两侧成本。';
   const last=months.find(k=>funds.includes(p)&&book[k].expiry===day),expired=m===last;
   if(last){
     const n=book[last].derivedZero,check=book[last].terminalCheck;
     if(check)signal('到期核对｜'+check.positiveOTM+' 份到期时虚值或平值的合约，结算字段仍为正值。保留原值待核，不计入隐波和价差。');
     signal(last+' 已到期｜'+book[last].n+' 份合约仍计入当日成交和原始快照，不计入到期后存续合约，不再计算跨式及两侧保护成本。'+(n?n+' 份合约的结算价原值为空，按上交所到期日规则复算为零，已逐档核对标的收盘和认购认沽配对。':''));
   }
   if(!expired)signal(names[p]+' · '+m+'：平值跨式成本为标的价格的 '+pct(r.move)+'。距现货同为5%，'+wingWord+' 这是价格反映的相对成本，不是涨跌概率。');
   statline([expired?['合约状态','已到期',r.expiry+' · 只计当日交易统计']:['平值跨式成本',pct(r.move),'认购与认沽结算价之和 ÷ 标的收盘价'],['成交 PCR',fmt(ratio(pv,cv)),'认沽成交量 ÷ 认购成交量'],ok(co)?[funds.includes(p)?'逐约持仓 PCR':'持仓 PCR',fmt(ratio(po,co)),'认沽持仓量 ÷ 认购持仓量']:['合约数',fmt(r.n,0),'所选到期月'],ok(dp)&&ok(dc)?[funds.includes(p)?'认沽／认购同约变动':'认沽／认购持仓日变动',sg(dp,0)+' / '+sg(dc,0),'手 · 没有买卖方发起方向']:['当月成交',fmt((cv+pv)/1e4)+' 万手','认购、认沽合计']]);
   table('同一标的，不同到期月',['到期合约','挂牌合约数','平值执行价','跨式成本（%）','下方5%认沽（元/万元）','上方5%认购（元/万元）','成交 PCR',...(ok(co)?['持仓 PCR']:[])],months.map(k=>{const x=book[k],t=x.t;return [k===last?k+' · 已到期':k,x.n,x.k,x.move,...x.wings,ratio(t[3],t[0]),...(ok(co)?[ratio(t[4],t[1])]:[])]}),['','int','','','','','','']);
   for(const [label,j] of [['成交量',0],['持仓量',2]])if(j===0||ok(co))chart1('按执行价看'+label,m,['低于95%','95%–98%','98%–102%','102%–105%','105%及以上'],[bar('认购',r.buckets.map(x=>x[j]),col[0]),bar('认沽',r.buckets.map(x=>x[j+1]),col[1])],'手','执行价 ÷ 当日标的收盘；各组左闭右开。成交与持仓不能互换，也不能据此识别买方。');
   const ds=optionDays(p,day,20),hist=ds.map(d=>chainFor(p)[d]?.o[m]);
   if(hist.filter(Boolean).length>1)chart1('同一合约月的两侧定价',m,ds,[line('下方5%认沽',hist.map(x=>x?.wings[0]??null),col[2],{showSymbol:true,symbolSize:5}),line('上方5%认购',hist.map(x=>x?.wings[1]??null),col[0],{showSymbol:true,symbolSize:5})],'元/万元','按日收盘与交易所结算价计算，相邻执行价线性插值，不外推。结算价不保证可成交；期限、分红与远期基差也会影响两侧价差。');
   signal('跨式成本是同时买入同执行价认购和认沽的权利金比例，不是预测波幅或年化隐含波动率。认沽也可被卖出，不能把 PCR 高直接读成看跌。');
   if(funds.includes(p)){
     const rows=D.etfOptionContracts?.[day]?.filter(r=>r[0]===m);
     if(rows){
       const chain=etfs[day],x=chain.research[p],keys=r=>JSON.stringify(r.slice(0,5));
       const previousMonth=etfs[chain.previous]?.o?.[m];
       const prior=new Map((previousMonth?.expiry===r.expiry&&x.positions&&D.etfOptionContracts?.[chain.previous]||[]).map(r=>[keys(r),r[7]]));
       const label=x.oiBasis==='prior'?'次日前值':'盘末快照';
       const directory=x.directory&&D.etfOptionDirectory?.[day];
       if(directory)signal('次日对照｜'+x.directory.reportDay+' 深交所当日合约表。末两列为该表持仓及其与盘末快照的差，不能作为逐约清算数。');
       table('ETF 期权逐合约明细 · 仅本机',['合约代码','类型','执行价（元）','系列','成交（张）','权利金（万元）',label+'（张）','同约变化','结算价（元）',...(directory?['次日表（张）','次日表减快照']:[])],rows.map(r=>{
         const [,id,k,side,series,v,cash,oi,,st]=r,before=prior.get(keys(r));
         const note=expired&&st===0?' · 按规则核验':expired&&r.terminalCheck&&(side==='C'?k>=r.terminalCheck.spot:k<=r.terminalCheck.spot)?' · 原值待核':'';
         return [id,side==='C'?'认购':'认沽',k.toFixed(3),series==='M'?'标准':'调整 '+series,v,cash/10000,oi,
           ok(oi)&&ok(before)?oi-before:null,st.toFixed(4)+note,...(directory?[directory[id],directory[id]-oi]:[])];
       }),['','','','','int','','int','sign','',...(directory?['int','sign']:[])]);
     }
   }else if(D.optionContracts?.[day])table('所选月份逐合约明细 · 仅本机',['合约','成交量','持仓量','持仓变化','结算价'],D.optionContracts[day].filter(x=>x[0].startsWith(m+'-')),['','int','int','sign','']);
 }
 function overviewCharts(day,kind){
   const book=books[day];
   if(!book){signal(day+' 无已核验合约快照。');return}
   if(kind==='seats'){
   const ps=['IH','IF','IC','IM'],rs=ps.map(p=>ranked(book.f,p));
   if(rs.some(x=>x.n))chart1('股指期货 · 哪侧在增减仓',day,ps.map((p,i)=>names[p]+'\n'+rs[i].cover),
     [bar('上榜多头增减',rs.map(r=>r.n?r.l:null),col[0]),bar('上榜空头增减',rs.map(r=>r.n?r.s:null),col[1])],'手','指数名下为有完整双榜的合约数 / 挂牌数。柱为两侧前20名会员的持仓变化，不代表全市场净多空。').setOption({xAxis:{axisLabel:{interval:0,hideOverlap:false}}});
   else signal('股指期货：'+day+' 无完整双侧席位榜。');
   return}
   const ds=calendar.filter(d=>d<=day).slice(-20),opts=['HO','IO','MO'];
   if(opts.some(p=>ok(book.research?.[p]?.iv30)))chart1('指数期权 · 未来30天波动定价',day,ds,opts.map((p,i)=>line(names[p],ds.map(d=>books[d]?.research?.[p]?.iv30??null),col[i],{showSymbol:true,symbolSize:3})),'年化 %','隐波是从期权价格反推的波动幅度。曲线同为30天期限，按年化单位比较；例如年化20%，折成30天约5.73%的一个标准差，并非预期上涨5.73%。');
   else signal('指数期权：'+day+' 缺少可比的固定30天定价。')
   if(etfs[day]&&!fundLens.overview(day))chart1('ETF 期权 · 未来30天波动定价',day,funds.map(k=>names[k]),[bar('30天平值隐波',funds.map(k=>etfs[day].research[k].iv30),col[0]),bar('过去30天实波',funds.map(k=>etfs[day].research[k].rv30),col[1])],'年化 %','每个指数仅取一只代表 ETF 的期权链，单独比较未来定价和过去波动，不与股指期权加总。');
 }
 function vix(){
   const limit=selectedDate(),available=(D.vixBreadth||[]).filter(r=>!limit||r[0]<=limit);
   const day=observationDay('vixDay',available.map(r=>r[0]));
   const breadth=available.filter(r=>r[0]<=day),raw=D.vixCloses;
   // Independent local histories can advance after the A-share close; a dated replay cannot.
   const pinned=!!limit||new URLSearchParams(location.search).has('volDay');
   const entries=Object.entries(raw?.series||{}).map(([k,v])=>[k,{...v,
     points:v.points.filter(([d])=>v.group==='海外'?(!pinned||d<day):d<=day)}]);
   const series=Object.fromEntries(entries);
   if(!breadth.length){head('波动率指数 · VIX','尚无可比的境内收盘记录。');return}
   const ctl=select('vixDay','观察日',available.map(r=>r[0]).reverse(),day)+select('vixWindow','图表区间',[['5','近一周 · 5期'],['20','近一月 · 20期'],['120','近半年 · 120期'],['250','近一年 · 250期'],['all','全部记录']],'120');
   const tail=a=>state.vixWindow==='all'?a:a.slice(-Number(state.vixWindow));
   head('波动率指数 · VIX','收盘复算 · 比较风险定价水平与风格差，不代表资金流入或流出。',ctl);
   const sharedDay=(!selectedDate()||new URLSearchParams(location.search).get('basis')==='revised')&&overviewDays?.().includes(day);
   window.MarketCompass?.vix({root,D,B:window.ETF_BOARDS_DATA,day,tail,register,sharedDay});
   if(entries.length)chapter(1,'境内升降广度','宽基 ETF 与股指期权');
   {
     const [day,etf,idx]=breadth.at(-1);
     const summary=(x,n)=>x?x[0]+' 升 / '+x[1]+' 降':'暂无';
     const note=(x,n)=>x?'可比 '+x[2]+'/'+n+' 类；持平 '+(x[2]-x[0]-x[1])+' 类':'无可比收盘';
     statline([['宽基 ETF 期权',summary(etf),note(etf,6)],['股指期权',summary(idx),note(idx,3)],['观察日期',day,'按境内交易日对齐']]);
     if(etf?.[2]===6&&idx?.[2]===3){
       const unanimous=(i)=>etf[i]===6&&idx[i]===3;
       signal(unanimous(1)?'六类 ETF 和三个股指的波动定价全部回落：降温覆盖主要风格，不只是某只 ETF 的变化。这并不意味着市场会上涨。':unanimous(0)?'六类 ETF 和三个股指的波动定价全部抬升：更大的波动正在被普遍定价。是否偏向下行，还要看认沽相对认购的价格。':'各类期权的升降并不一致；先区分是局部风格变化，还是多数标的一起重新定价。');
     }
     const rows=tail(breadth);
     chart1('有多少类标的在为波动加价？',day,rows.map(r=>r[0]),[[1,6,'ETF · 六类宽基'],[2,3,'股指 · 三个指数']].map(([j,n,s],i)=>line(s,rows.map(r=>r[j]?.[2]===n?r[j][0]/n*100:null),col[i],{showSymbol:true})),'升温占比 %','较上一交易日上升的类别占比，仅在该组样本齐全时绘图。沪深300、中证500和科创50各选一只固定 ETF，不因同标的有两只产品而多算一票。');
     table('每日升降记录',['境内收盘日','ETF 升 / 降','ETF 可比 / 应有','股指升 / 降','股指可比 / 应有'],rows.slice().reverse().map(([d,e,i])=>[d,summary(e),(e?.[2]||0)+'/6',summary(i),(i?.[2]||0)+'/3']));
   }
   if(entries.length){
     const groups=[['ETF','ETF 期权'],['股指','股指期权'],['海外','海外对照']].filter(([id])=>entries.some(([,s])=>s.group===id));
     let ctrl=select('vixGroup','观察范围',groups,groups[0]?.[0]);
     const subset=entries.filter(([,s])=>s.group===state.vixGroup);
     if(subset.length)ctrl+=select('vixSeries','观察标的',subset.map(([k,s])=>[k,s.name]),subset[0][0]);
     chapter(2,'波动率指数明细',state.vixGroup==='海外'?(pinned?'境内所选日之前的海外收盘':'海外独立更新 · 以各市场收盘日为准'):'本机核验序列',ctrl);
     const selected=series[state.vixSeries];
     if(!selected?.points?.length){signal('这条序列还没有通过核验的收盘值。');return}
     function metrics(s){
       const last=s.points.at(-1);if(!last)return {};
       const [day,value]=last,map=new Map(s.points),ds=s.group==='海外'?s.points.map(r=>r[0]):raw.calendar.filter(d=>d<=day);
       const change=n=>ok(map.get(ds.at(-1-n)))?value-map.get(ds.at(-1-n)):null;
       const prior=ds.slice(-251,-1).map(d=>map.get(d));
       const rank=prior.length===250&&prior.every(ok)?100*(prior.filter(v=>v<value).length+prior.filter(v=>v===value).length/2)/250:null;
       return {day,value,ds,map,d1:change(1),d5:change(5),d20:change(20),rank};
     }
     const m=metrics(selected),ds=tail(m.ds);
     statline([['收盘 · '+selected.name,num(m.value,' 点'),m.day],['较上一期',num(m.d1,' 点',true),'同一序列点位差'],['近五期变化',num(m.d5,' 点',true),'不累加波动率'],['近一年分位',pct(m.rank),'与此前250期比较，同值取中位']]);
     if(ok(m.rank)&&ok(m.d1))signal('这条序列比上一期'+(m.d1<0?'回落 '+fmt(-m.d1)+' 点':m.d1>0?'抬升 '+fmt(m.d1)+' 点':'持平')+'，在自身此前一年处于第 '+fmt(m.rank)+' 百分位。日变化看升温或降温，分位看贵贱的历史位置；两者可以方向相反。');
     chart1(selected.name+' · 波动率收盘',state.vixSeries,ds,[line('收盘',ds.map(d=>m.map.get(d)??null),col[0],{showSymbol:ds.length<=20})],'指数点','iFinD 日行情；境内按交易日留缺，境外按各自市场返回的观察日展示，不与 A 股同日收盘作因果比较。',true);
     table('同组序列对照',['标的','iFinD 代码','观察日','收盘（点）','单期变化','五期变化','二十期变化','250期分位（%）'],subset.map(([k,s])=>{const v=metrics(s);return [s.name,k,v.day,v.value,v.d1,v.d5,v.d20,v.rank]}),['','','','','sign','sign','sign','percentile']);
   }
   signal('怎么看｜指数上升意味着期权市场为波动给出更高定价，不直接等于看跌或资金流出。与「指数期权」的自算30天平值隐波分开；境内各条以 iFinD 命名为准，不假定全部采用美国 VIX 的期限和公式。');
 }
 return {title,overview,overviewCharts,seats,options,vix};
};

;
'use strict';
window.etfOptionLens=function({etfs,funds,names,metrics,ok,fmt,sg,pct,ratio,skewText,statline,chart1,bar,line,table,signal,col}){
 const pairs=s=>ok(s?.call)&&ok(s?.put);
 const snapshot=x=>x?.oiBasis==='noSnapshot'?null:x?.oi;
 const official=x=>x?.cleared?x.cleared.call+x.cleared.put:(!x?.oiBasis||x.oiBasis==='noSnapshot')?x?.oi:null;
 const officialPCR=x=>x?.cleared?ratio(x.cleared.put,x.cleared.call):(!x?.oiBasis||x.oiBasis==='noSnapshot')?x?.pcrOI:null;
 const fmtWan=v=>ok(v)?fmt(v/1e4)+' 万张':'待核';
 const ratioAt=(v,d)=>ok(v)&&d>0?fmt(v*Math.sqrt(d/365))+'%':'不可比';
 const shift=(v,old)=>ok(v)&&ok(old)?sg(v-old)+' 点':'不可比';
 const comparison=(v,rv)=>ok(v)&&ok(rv)?v-rv:null;
 function common(day){
   const rows=funds.map(p=>metrics(day,p)?.front);
   return rows.every(r=>r&&ok(r.atm)&&r.expiry===rows[0].expiry&&r.days===rows[0].days)?rows[0]:null;
 }
 function summary(day){
   const base=common(day);
   if(!base)return '';
   const order=funds.slice().sort((a,b)=>metrics(day,b).front.atm-metrics(day,a).front.atm);
   return ' ETF 期权按 '+base.expiry+' 到期的挂牌月另计，剩 '+base.days+' 天：'+
     order.map(p=>names[p]+' '+pct(metrics(day,p).front.atm)).join('、')+'。无固定 30 天可比值。';
 }
 function overview(day){
   const base=common(day);
   if(!base)return false;
   const list=funds.map(p=>metrics(day,p).front);
   chart1('ETF 期权 · '+base.days+' 天挂牌月定价',day+' · '+base.expiry+' 到期',funds.map(k=>names[k]),
    [bar('挂牌月平值隐波',list.map(v=>v.atm),col[0]),bar('过去'+base.days+'天实波',list.map(v=>v.realized),col[1])],
    '年化 %','换月后最近到期日超过 30 天。四只 ETF 同一天到期，比较相同天数的定价和过往实波，不并入固定 30 天曲线。');
   return true;
 }
 function provenance(day,p){
   const x=metrics(day,p),b=x?.backfill;
   if(!b)return;
   const daily=x.cleared?'成交、权利金和日末持仓已与'+x.cleared.venue+'汇总核对。':'尚无可用的独立交易所日表。';
   signal('事后补齐｜'+day+' 的 '+x.n+' 份合约于 '+b.checked.slice(0,10)+' 复核。成交取当日，结算与持仓来自 '+b.following+' 的前值。'+daily+
     (b.settlementByContract?'逐份结算价另经交易所记录核对。':'逐份结算价未获交易所独立核对。'));
 }
 function front(day,p){
   const x=metrics(day,p),v=x.front,n=v.days,expiry=v.expiry;
   const packet=etfs[day],previous=packet.previous;
   const last=Object.entries(etfs[previous]?.o||{}).find(([k,y])=>k.startsWith(p+'-')&&y.expiry===expiry)?.[1]?.surface;
   const delta=comparison(v.atm,v.realized);
   const comparable=common(day);
   statline([[n+' 天平值隐波',pct(v.atm),expiry+' 到期 · 年化'],
     ['过去 '+n+' 天实波',pct(v.realized),'复权收盘 · 年化'],
     ['到期前波幅',ratioAt(v.atm,n),'一个标准差 · 非涨跌预测'],
     ['下行保护偏度',ok(v.skew)?sg(v.skew)+' 点':'单侧缺档','挂牌月 · 25Δ 认沽减认购']]);
   signal('换月定价｜'+(v.shortExcluded?'近月不足 3 天，按原规则不参与插值。下个挂牌月还剩 ':'最近挂牌月还剩 ')+n+' 个自然日，不能向前外推 30 天定价。'+
     (ok(last?.atm)?'与 '+previous+' 的同一到期月相比，平值隐波变化 '+shift(v.atm,last.atm)+'。':'')+
     (ok(delta)?'与过去 '+n+' 天实波相比，'+(Math.abs(delta)<.005?'波动定价基本持平。':delta>0?
       '隐波高 '+fmt(delta)+' 个点，市场报价为更大的波动留出了空间。':'隐波低 '+fmt(-delta)+' 个点，若近期震荡延续，实际波动可能超过当前定价。'):''));
   signal('保护成本｜25Δ 认沽 '+(ok(v.put)?pct(v.put):'缺档')+'、认购 '+(ok(v.call)?pct(v.call):'缺档')+'。'+
     (pairs(v)?skewText(v.skew)+' 这是两侧的相对价格，不是净买入方向。':'只有一侧或两侧都未覆盖有效报价，不把缺档当成零，不比较哪侧更贵。'));
   if(comparable){
     const rows=funds.map(k=>{const r=metrics(day,k).front;return [names[k],r.atm,r.realized,comparison(r.atm,r.realized),r.put,r.call,r.skew]});
     table('四只 ETF 期权 · '+expiry+' 到期 · 剩 '+n+' 天',['标的','平值隐波（%）','同期实波（%）','隐波减实波（点）','认沽 25Δ（%）','认购 25Δ（%）','偏度（点）'],rows,['','','','sign','','','sign']);
   }
 }
 function sameExpiry(day,p,dates,scope){
   const v=metrics(day,p)?.front;
   if(!v)return;
   const rows=dates.map(d=>Object.entries(etfs[d]?.o||{}).find(([k,r])=>k.startsWith(p+'-')&&r.expiry===v.expiry)?.[1]?.surface);
   if(rows.filter(r=>ok(r?.atm)).length<2)return;
   const series=[['atm','平值'],['put25','25Δ 认沽'],['call25','25Δ 认购']];
   chart1('同一到期月的波动定价',scope+' · '+v.expiry+' 到期',dates,
     series.map(([key,label],i)=>line(label,rows.map(r=>r?.[key]??null),col[i],{showSymbol:true,symbolSize:5})),
     '年化 %','始终观察 '+v.expiry+' 到期的合约。剩余天数逐日缩短，和下方固定期限图的口径不同。缺少有效报价处不连线。',true);
 }
 function interest(day,p){
   const x=metrics(day,p),c=x.cleared,b=x.positions,prev=etfs[day].previous;
   const closing=official(x),before=official(metrics(prev,p)),delta=ok(closing)&&ok(before)?closing-before:null;
   const kind=x.oiBasis==='prior'?'次日前值':'盘末快照';
   if(c){
     statline([['交易所日末持仓',fmtWan(closing),c.venue+' · '+c.seen+' 核对'],
       ['日末持仓变化',ok(delta)?sg(delta,0)+' 张':'缺上期日表','与 '+prev+' 同口径比较'],
       ['认购 / 认沽',fmt(c.call/1e4)+' / '+fmt(c.put/1e4),'万张 · 交易所日末'],
       ['日末持仓 PCR',fmt(officialPCR(x)),'认沽持仓 ÷ 认购持仓']]);
     if(c.nonExpiring){
       const total=a=>a[0]+a[1],expired=total(c.expiring),difference=total(c.residual);
       signal('持仓对账｜'+kind+' '+fmt(snapshot(x),0)+' 张'+(expired?'，扣去到期样本 '+fmt(expired,0)+' 张，剩 '+fmt(total(c.nonExpiring),0)+' 张':'')+'。'+
         (!c.residual.some(Boolean)?'与交易所日末分方向持仓一致。':
         '交易所日末减未到期样本 '+sg(difference,0)+' 张（认购 '+sg(c.residual[0],0)+'、认沽 '+sg(c.residual[1],0)+'）。差额不分摊至单份合约。'));
     }
   }else if(ok(x.oi)){
     signal('持仓口径｜'+kind+'合计 '+fmtWan(x.oi)+'，未获同日交易所日表核对，不作为日末清算数。');
   }
   if(x.directory){
     const q=x.directory;
     signal('逐约复核｜'+q.reportDay+' 深交所当日合约表剔除 '+q.excludedNew+' 份新挂合约后，'+q.settlementMatches+' / '+q.n+' 份前结算价相符。'+q.oiDifferences+
       ' 份持仓与盘末快照不同（认购 '+q.oiDifferencesBySide[0]+'、认沽 '+q.oiDifferencesBySide[1]+'），合计与交易所日末一致。次日表只用于交叉核对，不作为逐约清算数。');
   }
   if(b){
     const parts=[['同合约变化',sg(b.comparable,0)+' 张',b.contracts+' 份可比合约'],
       ['新挂带入',sg(b.addition,0)+' 张',b.entered+' 份新增合约'],
       ['到期退出',sg(-b.removal,0)+' 张',b.expired+' 份到期合约'],
       ['样本合计变化',sg(b.total,0)+' 张','以上三项之和 · 较 '+prev]];
     if(ok(delta)&&delta!==b.total){
       signal('日末增减看交易所｜较 '+prev+'，交易所日末持仓变化 '+sg(delta,0)+' 张。下方合约样本变化 '+
         sg(b.total,0)+' 张，差 '+sg(delta-b.total,0)+' 张（日末减样本）。样本只拆解合约变化，不与日末增减相加。');
     }
     signal('换月拆分｜'+(b.previousPrior||b.currentPrior?
       (b.previousPrior?prev:day)+' 持仓取次日前值，按已留存合约比较，不是两份独立盘末快照。':
       '同一代码、同一条款按两日盘末快照做差。')+
       (b.conflicts?'接口的前持仓与前日快照有 '+b.conflicts+' / '+b.compared+' 份不符，以下不使用接口原增减。':'')+
       '到期退出不等于主动平仓。');
     statline(parts);
   }
   table('四只 ETF 期权 · 成交与持仓',['期权标的','权利金（亿元）','成交（万张）','成交量 PCR','成交额 PCR',
     '日末持仓（万张）','日末 PCR',...(x.oiBasis==='noSnapshot'?[]:[kind+'（万张）',kind+' PCR'])],
     funds.map(k=>{
       const v=metrics(day,k),o=official(v),s=snapshot(v);
       return [names[k]+' · '+k,v.cashYi,v.vol/1e4,v.pcrVol,v.pcrCash,ok(o)?o/1e4:null,
         officialPCR(v),...(x.oiBasis==='noSnapshot'?[]:[ok(s)?s/1e4:null,v.pcrOI])];
     }));
 }
 function interestChart(dates,p,scope){
   const visible=dates.map(d=>metrics(d,p));
   const values=[['交易所日末',official,col[1]],['盘末快照',x=>x?.oiBasis==='snapshot'?x.oi:null,col[2]],
     ['次日前值',x=>x?.oiBasis==='prior'?x.oi:null,'#0b8492']];
   const series=values.map(([name,read,color],i)=>line(name,visible.map(v=>{
     const n=read(v);return ok(n)?n/1e4:null;
   }),color,{showSymbol:true,symbol:['circle','emptyDiamond','triangle'][i],symbolSize:i?7:5}))
   .filter(s=>s.data.some(ok));
   chart1('成交与未平仓合约',scope,dates,[bar('当日成交',visible.map(v=>v?v.vol/1e4:null),col[0]),...series],
     '万张','成交是流量，持仓是存量。交易所日末、盘末快照、次日前值分别绘制，前值不补日末。到期日快照仍可能含到期合约。');
 }
 return {common,summary,overview,provenance,front,sameExpiry,interest,interestChart,officialPCR};
};

;
/* Calculations shared by the screen, the copyable brief and the event audit.
   A date is always an explicit observation, never "the last non-empty item". */
(() => {
  'use strict';
  const ok=Number.isFinite;
  const add=xs=>xs.length && xs.every(ok)?xs.reduce((a,b)=>a+b,0):null;
  const diff=(a,b)=>ok(a)&&ok(b)?a-b:null;
  const ratio=(a,b)=>ok(a)&&ok(b)&&b>0?a/b:null;
  const pct=(a,b)=>ratio(a,b)==null?null:100*(a/b-1);
  const shift=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10);
  const productNames=['上证50','沪深300','中证500','中证1000'];
  const optionKeys=['HO','IO','510500','MO'];
  const symbolKeys=['IH','IF','IC','IM'];
  const horizons=[1,3,5,10];

  // Share rejection reasons with the option chain; a missing 25-delta wing is not a zero.
  function wingReason(list,fmt=x=>x.toFixed(2)){
    const labels={term_range:'没有合格到期月覆盖30天',term_gap:'相邻期限超过100天',few_pairs:'不足三组有效认购认沽配对，不能估远期',forward_check:'远期一致性校验未通过',no_points:'没有可用虚值档位',no_term:'缺有效剩余期限'};
    return (list||[]).map(([days,k,a,b])=>(days==null?'':days+'天合约：')+(k==='outside'?'有效档位从 '+fmt(a*100)+'Δ 到 '+fmt(b*100)+'Δ，未覆盖25Δ':k==='wide'?'最近两档为 '+fmt(a*100)+'Δ 和 '+fmt(b*100)+'Δ，间隔 '+fmt((b-a)*100)+'Δ 超过 20Δ':labels[k]||'未达定价条件')).join('；')
  }
  function missingSkew(option){
    if(ok(option?.skew))return null;
    const sides=[['p25','认沽'],['c25','认购']].filter(([k])=>!ok(option?.[k]));
    const gaps=sides.map(([k,name])=>[name,option?.wingGaps?.[k]||[]]).filter(([,g])=>g.length);
    const label=gaps.length===1&&gaps[0][1].some(([,k])=>k==='wide')
      ?gaps[0][0]+'档距过宽':!option?'无同日曲线':'无可比报价';
    const reason=gaps.map(([side,items])=>side+' · '+wingReason(items)).join('；');
    return {label,reason:reason||'缺少同日、同期限的 25Δ 双侧报价'};
  }

  function pricing(D,day,i){
    const code=optionKeys[i],book=(i===2?D.etfOptions:D.derivatives)?.[day];
    const opt=book?.research?.[code],timer=ratio(opt?.iv30,opt?.iv60);
    const months=Object.keys(book?.o||{}).filter(m=>m.startsWith(code)&&book.o[m].expiry>day).sort();
    const front=months[0];
    return {code,front,expiry:book?.o?.[front]?.expiry,iv:opt?.iv30,far:opt?.iv60,timer,skew:opt?.skew,
      wing:diff(opt?.p25,opt?.iv30),pcr:opt?.pcrVol,missing:missingSkew(opt)};
  }

  function volatility(D,day,previous){
    const r=D.marketCompass?.risk?.[day];
    if(!r)return null;
    const [mix,blue,small,gap]=r.groups;
    const nodes=r.assets.map(([value,move,rank,hv],i)=>{
      const q=pricing(D,day,i),prior=pricing(D,previous,i);
      return {label:productNames[i]+(i===2?' ETF':''),value,move,rank,hv,edge:diff(value,hv),...q,
        delta:diff(q.iv,prior.iv),swing:diff(q.skew,prior.skew),wingChange:diff(q.wing,prior.wing)};
    });
    const terms=nodes.filter(n=>ok(n.timer));
    return {mix,blue,small,gap,multiple:ratio(small[0],blue[0]),us:r.us,
      usGap:diff(blue[0],r.us?.[1]),nodes,inverse:terms.filter(n=>n.timer>1).length,n:terms.length};
  }

  function costs(ledger,day,spots){
    const row=ledger?.history?.find(r=>r[0]===day);
    return productNames.map((name,i)=>{
      const j=ledger?.categories.indexOf(name)??-1;
      const [basis,value]=j>=0?row?.[j+1]||[]:[];
      const price=spots?.[i];
      return {name,price,gap:basis>0&&value>0?pct(value,basis):null,
        anchor:basis>0&&value>0&&price>0?price*basis/value:null};
    });
  }

  function styleShare(D,day){
    const a=D.turnover[day];
    if(!a)return null;
    const values=productNames.map(n=>a[D.categories.indexOf(n)]);
    const share=ratio(add(values.slice(2)),add(values));
    return ok(share)?share*100:null;
  }

  function future(D,day,prev,contractTerm){
    const rows=D.derivatives[day]?.f||{};
    // Use the same delivery month for the cross-section; compare the same
    // instrument yesterday even if the volume leader changed.
    const im=Object.keys(rows).filter(s=>s.startsWith('IM')&&rows[s][0]>0).sort((a,b)=>rows[b][0]-rows[a][0]||a.localeCompare(b))[0];
    if(!im)return {};
    const index='IF'+im.slice(2);
    const lookup=(d,k,s)=>D.curve[k]?.[d]?.find(r=>r[0]===s)?.[2];
    const price=lookup(day,'000852.SH',im),old=lookup(prev,'000852.SH',im);
    const big=rows[index]?lookup(day,'000300.SH',index):null;
    const [expiry,days]=contractTerm(im,day,price);
    const annual=x=>ok(x)&&days>0?x*365/days:null;
    const pairs=Object.entries(rows).filter(([,r])=>r[3]);
    const netChange=parts=>add(parts.map(([,r])=>diff(r[3][2],r[3][3])));
    const seats=pairs.filter(([sym])=>sym.startsWith('IM'));
    return {im,index,price,delta:diff(price,old),expiry,days,annual:annual(price),big:annual(big),
      spread:annual(diff(price,big)),change:D.futuresPositions[day]?.IM?.dayChange,
      net:netChange(seats),seatCount:seats.length,totalNet:netChange(pairs),coverage:pairs.length,listed:Object.keys(rows).length};
  }

  function supply(D,day){
    const archive=D.marketCompass?.supply?.[day],until=shift(day,30);
    const ref=D.risk?.['000852.SH']?.latest;
    const eligible=ref?.day===day?ref.cohorts.filter(c=>!c.first['80']&&c.initial>0):[];
    const nearest=eligible.length?Math.max(...eligible.map(c=>.8*c.initial)):null;
    const buffer=nearest?pct(nearest,ref.close):null;
    const valid=archive?.stamp<=day&&archive.until===until&&archive.peakDay>day&&archive.peakDay<=until;
    return {until,buffer,nearest,remaining:eligible.length,...(valid?archive:{})};
  }

  function describe(D,B,day,contractTerm){
    const ledger=B?.subscriptionCost,book=D.marketCompass;
    const path=book.path.filter(r=>r[0]<=day);
    const today=path.at(-1),prior=path.at(-2),prev=prior?.[0];
    if(today?.[0]!==day)return null;
    const vol=volatility(D,day,prev),tape=book.tape[day],yest=book.tape[prev],anchors=book.anchors[day];
    const chain=future(D,day,prev,contractTerm),q=pricing(D,day,3);
    const spot=anchors?.spots?.[3];
    const sd=q.iv>0&&spot>0?spot*q.iv/100*Math.sqrt(30/365):null;
    const band=ok(sd)?[spot-sd,spot+sd]:null;
    const a=pct(today[1],prior?.[1]),b=pct(today[2],prior?.[2]);
    const share=styleShare(D,day),premium=diff(tape?.small,tape?.large);
    const style={a,b,share,spread:diff(a,b),shareDelta:diff(share,styleShare(D,prev)),premium};
    const cost=costs(ledger,day,anchors?.spots),release=supply(D,day);
    const margin=D.margin['沪深京'].find(r=>r[0]===day),stock=D.mainFlow[day];
    const sum=r=>r?.length===D.categories.length+1?add(r.slice(1)):null;
    const net=sum(D.net.find(r=>r[0]===day));
    const days=path.slice(-5).map(r=>r[0]),five=days.length===5;
    const previous=path.slice(-121,-1).map(([d])=>D.mainFlow[d]?.net).filter(ok);
    const rank=ok(stock?.net)&&previous.length>=10?(previous.filter(x=>x<stock.net).length+.5*previous.filter(x=>x===stock.net).length)*100/previous.length:null;
    return {day,prev,vol,tape,anchors,chain,q,band,spot,style,cost,release,margin,stock,net,weighted:today[3],
      navDelta:diff(tape?.premium,yest?.premium),mainN:previous.length,rank,
      flows:[margin?.[2],net,stock?.net],ivDelta:diff(q.iv,pricing(D,prev,3).iv),
      skewDelta:diff(q.skew,pricing(D,prev,3).skew),
      week:five?[add(days.map(d=>D.margin['沪深京'].find(r=>r[0]===d)?.[2])),
        add(days.map(d=>sum(D.net.find(r=>r[0]===d)))),add(days.map(d=>D.mainFlow[d]?.net))]:[]};
  }

  function summary(values){
    const a=values.filter(ok).sort((a,b)=>a-b),n=a.length;
    if(!n)return {n:0};
    return {n,mean:add(a)/n,up:100*a.filter(x=>x>0).length/n,
      median:(a[Math.floor((n-1)/2)]+a[Math.floor(n/2)])/2};
  }
  function eventStudy(path,rule,mode){
    const {field,target,test}=rule;
    const sample=[],control=[],observations=[];
    const end=path.length-1;
    for(let i=Math.max(0,end-250);i<end;i++){
      const row=path[i],v=row[field],base=row[target];
      if(!ok(v)||!ok(base)||base<=0)continue;
      // Only compare outcomes inside the same evidence window. The current day
      // may be an endpoint but never a past trigger.
      const results=horizons.map(h=>path[i+h]?.[target]>0?pct(path[i+h][target],base):null);
      observations.push(row.day);
      control.push(results);
      const prior=path[i-1]?.[field];
      if(test(v)&&(mode!=='enter'||ok(prior)&&!test(prior))){
        sample.push({day:row.day,value:v,results});
      }
    }
    const current=path[end]?.[field],prior=path[end-1]?.[field];
    const active=ok(current)&&test(current);
    const entry=active&&ok(prior)&&!test(prior);
    const stats=horizons.map((h,k)=>{
      const stat=summary(sample.map(r=>r.results[k]));
      const base=summary(control.map(r=>r[k]));
      return {...stat,base,excess:diff(stat.mean,base.mean)};
    });
    return {...rule,current,active,entry,stats,sample,first:observations[0],n:observations.length};
  }

  function events(D,B,day,mode='all'){
    const ledger=B?.subscriptionCost,book=D.marketCompass;
    const costs300=new Map((ledger?.history||[]).map(r=>{
      const j=ledger.categories.indexOf('沪深300');
      const [basis,value]=j>=0?r[j+1]||[]:[];
      return [r[0],basis>0&&value>0?pct(value,basis):null];
    }));
    const finance=new Map(D.margin['沪深京'].map(([d,,n])=>[d,n]));
    const etfs=new Map([...(D.etfHistory?.rows||[]),...D.net].map(([d,...xs])=>[d,xs.length===D.categories.length?add(xs):null]));
    const path=book.path.filter(r=>r[0]<=day).slice(-252).map(([d,im,ifx,weighted])=>{
      const risk=book.risk[d]?.groups;
      return {day:d,im,ifx,weighted,finance:finance.get(d),net:etfs.get(d),
        cost:costs300.get(d),vol:risk?.[0]?.[2],spread:risk?.[3]?.[2]};
    });
    if(path.at(-1)?.day!==day)return [];
    const rules=[
      ['marginUp','融资净买入','finance','im','亿',80,true],
      ['marginDown','融资净买入','finance','im','亿',-80,false],
      ['etfUp','宽基 ETF 净申购','net','im','亿',100,true],
      ['etfDown','宽基 ETF 净申购','net','im','亿',-100,false],
      ['im','IM 成交加权基差','weighted','im','%',-1.8,false],
      ['cost','沪深300 ETF 成本偏离','cost','ifx','%',-2,false],
      ['vol','综合波指分位','vol','ifx','%',80,true],
      ['spread','波动剪刀差分位','spread','im','%',80,true]
    ];
    return rules.map(([key,name,field,target,unit,level,upper])=>eventStudy(path,{
      key,name,field,target,unit,level,upper,test:x=>upper?x>=level:x<=level,
      index:target==='im'?'中证1000':'沪深300'
    },mode)).sort((a,b)=>Number(b.active)-Number(a.active));
  }

  // Each day contributes the exchange change of its own front contract, never a splice of OI levels.
  function rollingFront(D,days,day,product){
    const entries=days.filter(t=>t<=day).slice(-21).map(t=>{
      const book=D.derivatives[t]?.f||{},ks=Object.keys(book).filter(k=>k.startsWith(product)).sort();
      const key=ks.length===4?ks[0]:null;
      return {key,change:book[key]?.[2],basis:D.futuresPositions[t]?.[product]?.contracts?.[key]?.basis};
    });
    const now=entries.at(-1),old=entries.at(-6);
    if(days.indexOf(day)<0||!now?.key)return null;
    const prior=entries.slice(0,-1).map(v=>v.change),count=prior.filter(ok).length;
    const mean=count===20?add(prior)/20:null;
    const sd=ok(mean)?Math.sqrt(add(prior.map(x=>(x-mean)**2))/20):null;
    const z=ratio(diff(now.change,mean),sd);
    return {front:now.key,prior:old?.key,z,count,delta:diff(now.basis,old?.basis),roll:!!old?.key&&now.key!==old.key};
  }

  window.FundingEvidence={volatility,pricing,describe,events,eventStudy,summary,costs,rollingFront,horizons,
    productNames,symbolKeys,styleShare,ratio,diff,missingSkew,wingReason};
})();


;
/* The screen and the portable brief share the same dated evidence object. */
(() => {
  'use strict';
  const E=window.FundingEvidence,ok=Number.isFinite;
  const html=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon=k=>'<svg class="mc-icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-'+k+'"></use></svg>';
  const amount=(v,unit='',signed=false,digits=2)=>{
    if(!ok(v))return '待核';
    const value=Math.abs(v)<.5*10**-digits?0:v;
    return (signed&&value>0?'+':'')+value.toLocaleString('zh-CN',{minimumFractionDigits:digits,maximumFractionDigits:digits})+unit;
  };
  const n=(v,u='')=>amount(v,u),s=(v,u='')=>amount(v,u,true);
  const cls=v=>!ok(v)||Math.abs(v)<.005?'':v>0?'mc-positive':'mc-negative';
  const color=(v,u='',d=2)=>'<span class="'+cls(v)+'">'+amount(v,u,true,d)+'</span>';
  const el=(tag,classes,body='',parent)=>{
    const z=document.createElement(tag);z.className=classes;z.innerHTML=body;parent?.append(z);return z;
  };
  const missing='未取得同日记录';
  const args=(t,v)=>'<div><dt>'+html(t)+'</dt><dd>'+v+'</dd></div>';
  function gauge(rank,title){
    const score=ok(rank)?Math.max(0,Math.min(100,rank)):null;
    const r=54,x=64,y=65,at=p=>[x-r*Math.cos(p*Math.PI/100),y-r*Math.sin(p*Math.PI/100)].join(' ');
    const arcs=['#14887d','#47b3ae','#6593e8','#ed9d33','#ed5846'].map((c,i)=>
      '<path d="M '+at(i*20+1)+' A54 54 0 0 1 '+at(i*20+19)+'" stroke="'+(score===null?'#dfe4ed':c)+'"/>');
    return '<svg class="mc-gauge" viewBox="0 0 128 80" role="img" aria-label="'+html(title+' · 此前120日分位 '+n(score,'%'))+'">'+
      '<g fill="none" stroke-width="9" stroke-linecap="butt">'+arcs.join('')+'</g>'+
      (score==null?'':'<g transform="rotate('+score*1.8+' 64 65)" fill="currentColor"><path d="M18 65 L64 61 L64 69 Z"/><circle cx="64" cy="65" r="6"/></g>')+
      '<text x="5" y="79">0</text><text x="123" y="79" text-anchor="end">100</text></svg>';
  }
  function riskTitle(vol){
    if(!vol)return '波动定价待核';
    const m=vol.mix[2],g=vol.gap[2];
    if(!ok(m)||!ok(g))return '分位样本不足';
    if(g>=75)return m>=75?'整体偏高，中小盘溢价更高':'中小盘相对溢价偏高';
    if(g<=25)return m>=75?'整体偏高，风格差距偏小':'大小盘定价差处于低位';
    return m>=75?'整体波动定价偏高':m<=25?'整体波动定价偏低':'整体波动定价居中';
  }
  function context(vol){
    if(!vol||!ok(vol.mix[0]))return '四个标的未在同日配齐，不计算综合值。';
    if(!ok(vol.mix[2])||!ok(vol.gap[2]))return '同日加权，需满此前 120 个交易日才比较分位。';
    const [a,b]=[vol.blue[2],vol.small[2]];
    const cause=a<=25&&b<75&&vol.gap[2]>=75?'蓝筹定价偏低，不能把差距大理解为中小盘全面恐慌。':
      b>=75&&a<75?'中小盘的风险定价更突出，先看认沽偏度是否同步抬升。':
      a>=75&&b>=75?'两组都在各自高位，关注高波动能否从近端向远端延伸。':
      a<=25&&b<=25?'两组定价都偏低，仍需与实际波动对照。':
      '综合水平和风格差是两个问题，波动抬升不等于看跌。';
    return '综合处于 '+n(vol.mix[2],'%')+' 分位，剪刀差处于 '+n(vol.gap[2],'%')+' 分位。'+cause;
  }
  function money(m){
    const got=m.flows.filter(ok),positive=got.filter(v=>v>0).length,negative=got.filter(v=>v<0).length;
    if(got.length<3)return '资金待核 '+(3-got.length)+' 项';
    return positive===3?'三项同向流入':negative===3?'三项同向流出':positive&&negative?'资金分歧':'资金方向有别';
  }
  function styleTitle(m){
    const x=m.style;
    if(!ok(x.spread))return '指数待核';
    if(Math.abs(x.spread)<.05)return '大小盘接近';
    return x.spread>0?'中证1000相对强':'沪深300相对强';
  }
  function pressure(m){
    const f=m.chain,v=m.ivDelta,k=m.skewDelta,b=f.delta;
    if(!ok(b)||!ok(k)||!ok(v))return '同月基差或期权报价不齐，不判断保护需求是否同步。';
    const words='IM 活跃合约'+(b>=.005?(f.price<0?'贴水较昨收窄':'基差较昨走强'):b<=-.005?'基差较昨走弱':'基差较昨持平');
    if(v>=.005&&k>=.005)return words+(b>=.005?'，但':'，同时')+'隐波和认沽偏度上升，保护定价仍在升温。';
    if(v<=-.005&&k<=-.005)return words+(b<=-.005?'，但':'，同时')+'隐波和认沽偏度回落，保护定价降温。';
    return words+'，波动水平与认沽偏度未同向变化，尚未形成一致信号。';
  }
  function trigger(m){
    const v=m.vol,spread=m.style.spread;
    if(!ok(m.chain.delta)||!ok(m.skewDelta))return '等同一交易日的期指和期权报价齐备，再判断是否出现分歧。';
    if(m.skewDelta>0&&m.ivDelta>0)return '下一步看 IM 基差能否走强、认沽偏度能否回落。两者同时出现，才更支持压力缓和。';
    if(ok(spread)&&spread<0&&v?.gap[2]>=75)return '若中证1000相对转强、波动剪刀差同步回落，才更支持风格压力缓和。';
    return m.chain.delta>0?'若基差继续走强、认沽偏度同步回落，风险缓和的证据会更充分。':'若基差继续走弱，同时隐波和认沽偏度上升，再警惕对冲压力扩大。';
  }

  function factors(m){
    const [mg,net,main]=m.flows,stock=m.stock,t=m.tape,c=m.cost,q=m.q,f=m.chain,r=m.release;
    return [
      ['融资',s(mg,' 亿'),'余额 '+n(m.margin?.[1],' 亿'),'近 5 日净买入 '+s(m.week[0],' 亿'),'margin'],
      ['宽基 ETF',s(net,' 亿'),t?'20 只成交 '+n(t.amount,' 亿'):'近 5 日 '+s(m.week[1],' 亿'),
        t?'同篮子成交较前日 '+s(t.change,'%')+'，收盘折溢价 '+s(t.premium,'%'):'固定十类净申赎','etf'],
      ['主力订单',s(main,' 亿'),stock?stock.positive+' / '+stock.n+' 只净流入':missing,
        '近 5 日 '+s(m.week[2],' 亿')+(ok(m.rank)?'，此前 '+m.mainN+' 日分位 '+n(m.rank,'%'):''),'mainFlow'],
      ['上榜多空增减差',amount(f.totalNet,' 手',true,0),f.im?'四品种双榜 '+f.coverage+' / '+f.listed+' 份，其中 IM '+amount(f.net,' 手',true,0)+'（'+f.seatCount+' / 4 份）':missing,
        f.im?f.im+' 基差 '+s(f.price,'%')+'，IM 全合约持仓日变 '+amount(f.change,' 手',true,0):missing,'seats'],
      ['指数期权',n(q.iv,'%'),'中证1000 · 30 日平值隐波',
        '25Δ 认沽偏度 '+s(q.skew,' 点')+'，成交 PCR '+n(q.pcr),'options'],
      ['宽基成本','沪深300 '+s(c[1].gap,'%'),'中证1000 '+s(c[3].gap,'%'),
        '观察期新增份额的净值市值相对留存成本','etfCost'],
      ['解禁与雪球',ok(r.total)?'未来 30 日 '+n(r.total,' 亿'):'解禁日历待核',
        r.peakDay?'峰值 '+r.peakDay.slice(5)+' · '+n(r.peak,' 亿'):'无匹配日历',
        ok(r.buffer)?'中证1000 再跌 '+n(-r.buffer,'%')+' 触及最近 80% 假设线':'无同日可比敲入线','unlocks']
    ];
  }

  function pinText(anchor){
    const a=anchor?.payout;
    if(!a)return '持仓未齐';
    return a[0]+' · '+n(a[2])+(a[2]!==a[3]?' 至 '+n(a[3]):'')+' 点';
  }
  const bandText=m=>m.band?m.band.map(v=>n(v)).join(' 至 ')+' 点':'同日隐波或点位待核';
  function recap(m,title,events){
    const x=m.style,f=m.chain,v=m.vol,t=m.tape;
    const winners=t?.top.map(([code,name,amt,move,prem,vol])=>[code,name.replace(/etf/ig,'ETF'),n(amt),s(move,'%'),s(prem,'%'),s(vol,'%')]);
    const rows=factors(m).map(([key,value,caption,detail])=>[key,value,caption+'。'+detail]);
    const active=events.filter(r=>r.active);
    const cond=active.map(r=>{const result=r.stats[2];return r.name+' '+s(r.current,r.unit)+'；'+r.index+' 后 5 日'+(result.n?'均值 '+s(result.mean,'%')+'，上涨占比 '+n(result.up,'%')+'（'+result.n+' 次），较可比日均值 '+s(result.excess,' 个百分点')+(result.n<10?'，仅作个例参考':''):'暂无到期样本')});
    return [
      {title:'收盘判断',lines:[title,pressure(m),trigger(m)]},
      {title:'七项资金观察',headers:['维度','读数','补充证据'],rows},
      {title:'风格与三市场',lines:[
        styleTitle(m)+'。中证1000 '+s(x.a,'%')+'，沪深300 '+s(x.b,'%')+'，相差 '+s(x.spread,' 个百分点')+'。',
        '四类宽基中，中小盘 ETF 成交占比 '+n(x.share,'%')+'，日变 '+s(x.shareDelta,' 个百分点')+'。重点 ETF 中小盘减蓝筹的收盘折溢价差 '+s(x.premium,' 个百分点')+'。',
        f.im?f.im+' 年化基差 '+s(f.annual,'%')+'，同月 '+f.index+' '+s(f.big,'%')+'，相差 '+s(f.spread,' 个百分点')+'。':'同月期指数据待核。',
        '中证1000 收盘 '+n(m.spot,' 点')+'，30 个自然日的一倍标准差估算区间 '+bandText(m)+'。最近未到期月静态最小赔付位置 '+pinText(m.anchors)+'。'
      ]},
      {title:'波动率与保护价格',lines:v?[
        riskTitle(v)+'。综合 '+n(v.mix[0])+'，蓝筹 '+n(v.blue[0])+'，中小盘 '+n(v.small[0])+'，相差 '+s(v.gap[0],' 点')+'。'+context(v),
        (v.n?'30 日平值隐波高于 60 日：'+v.inverse+' / '+v.n+' 个可比标的。':'')+(v.us?'美国 VIX '+n(v.us[1])+'（美股 '+v.us[0]+' 收盘，非同步）。':'')
      ]:[missing]},
      {title:'重点 ETF 成交前五',headers:['代码','名称','成交（亿）','涨跌','收盘折溢价','成交较前日'],rows:winners,
        lines:[winners?'20 只重点 ETF 内排名。折溢价用同日收盘价与基金净值计算，不是盘中 IOPV。':'该日期没有完整的 20 只重点 ETF 日线对照。']},
      {title:'触发条件与历史表现',lines:[...(cond.length?cond:['当天没有满足条件的可比项。']),
        '仅回看此前 250 个交易日内的有效样本。以数据日收盘为起点，连日触发可重叠；部分数据收盘后才披露，不是可交易收益。']},
      {title:'口径',lines:['申赎、融资和主力订单不相加。年化基差按期货相对现货的价格差和剩余天数简单折算。解禁不等于减持；敲入为月末等权假设，并非真实产品规模。波指为复盘啦分组观察值，波动区间和最小赔付位置不预测方向或到期点位。']}
    ];
  }

  function brief(parent,m,title,events){
    const doc=recap(m,title,events);
    const date=m.day+' · 收盘复盘（事后核验）';
    const text=['复盘啦 | 市场结构与 ETF 资金简报',date,...doc.map(z=>[z.title,
      ...(z.rows?.length?[z.headers.join('　'),...z.rows.map(r=>r.join('　'))]:[]),...(z.lines||[])].join('\n'))].join('\n\n');
    const action=(key,id,label)=>'<button type="button" data-act="'+key+'" title="'+label+'" aria-label="'+label+'">'+icon(id)+'<span>'+label+'</span></button>';
    const table=z=>z.rows?.length?'<div class="mc-scroll"><table><thead><tr>'+z.headers.map(x=>'<th scope="col">'+html(x)+'</th>').join('')+'</tr></thead><tbody>'+
      z.rows.map(r=>'<tr>'+r.map((x,i)=>'<td data-label="'+html(z.headers[i])+'">'+html(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'';
    const sections=doc.map(z=>'<section><h4>'+z.title+'</h4>'+table(z)+(z.lines||[]).map(x=>'<p>'+html(x)+'</p>').join('')+'</section>').join('');
    const dialog=el('dialog','mc-brief',
      '<header><div><small>'+date+'</small><h3 id="mc-brief-title">市场结构与 ETF 资金简报</h3></div>'+
      action('mode','moon','夜读')+action('close','x','关闭')+'</header>'+
      '<article tabindex="0">'+sections+'</article><footer><span role="status"></span>'+
      action('download','download','下载文本')+action('copy','copy','复制简报')+'</footer>',parent);
    dialog.setAttribute('aria-labelledby','mc-brief-title');
    dialog.onclose=()=>dialog.remove();
    const button=k=>dialog.querySelector('[data-act='+k+']'),msg=dialog.querySelector('[role=status]');
    button('close').onclick=()=>dialog.close();
    const theme=night=>{
      dialog.classList.toggle('mc-night',night);
      button('mode').setAttribute('aria-pressed',String(night));
      button('mode').innerHTML=icon(night?'sun':'moon')+'<span>夜读</span>';
    };
    let night=false;
    try{night=localStorage.getItem('funding:brief-night')==='on'}catch{}
    theme(night);
    button('mode').onclick=()=>{theme(night=!night);try{localStorage.setItem('funding:brief-night',night?'on':'off')}catch{}};
    button('download').onclick=()=>{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob(['\uFEFF',text],{type:'text/plain;charset=utf-8'}));
      a.download='复盘啦-资金简报-'+m.day+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
    };
    button('copy').onclick=async()=>{
      try{await navigator.clipboard.writeText(text);msg.textContent='已复制';return}catch{}
      const temp=el('textarea','mc-copy','',dialog);temp.value=text;temp.select();
      let copied=false;
      try{copied=document.execCommand('copy')}catch{}
      temp.remove();
      if(!copied){
        const r=document.createRange();r.selectNodeContents(dialog.querySelector('article'));
        getSelection().removeAllRanges();getSelection().addRange(r);
      }
      msg.textContent=copied?'已复制':'已选中正文，可手动复制';
    };
    dialog.showModal();button('close').focus({preventScroll:true});
  }

  function conditions(root,D,B,day,initial,{riskOnly=false}={}){
    const panel=el('section','mc mc-history','',root);
    panel.id='mc-conditions';panel.tabIndex=-1;
    const title=riskOnly?'波动高位后，指数怎么走？':'相似条件出现后，指数怎么走？';
    const select=a=>riskOnly?a.filter(x=>x.key==='spread'||x.key==='vol'):a;
    const triggered=select(initial).filter(x=>x.active).length;
    panel.innerHTML='<div class="mc-heading"><h3>'+title+'</h3><div class="mc-switch" role="group" aria-label="重复触发口径">'+
      '<button aria-pressed="true" data-kind="all">所有触发日</button><button aria-pressed="false" data-kind="enter">仅首次进入</button></div></div>'+
      '<p class="mc-note"></p><div class="mc-scroll"><table class="mc-events"><thead><tr><th>条件与基准</th><th>当日</th><th>历史触发</th>'+
      E.horizons.map(h=>'<th>后 '+h+' 日</th>').join('')+'</tr></thead><tbody></tbody></table></div><div class="mc-samples"></div>'+
      '<details class="mc-method"><summary>样本、分母与回看口径</summary>'+
      '<p>每项单独判断，不把多个条件同时成立当作联合胜率。此前 250 个交易日内，仅纳入指标和相应指数收盘齐全的观察日，不含本日。仅首次进入要求上一个交易日有记录且未满足条件，连续多日只记第一天。各期限从触发当日收盘算到第 N 个交易日收盘，终点不得晚于所选日。缺值或尚未到期不入分母，上涨指收益严格大于零。</p>'+
      '<p>对照均值取同一指标有记录且该期限已可验证的所有观察日，包含触发日。阈值为固定观察线，并非择时模型；相邻样本可能重叠，历史频率不表示下一次上涨概率。收盘数据含事后披露，不能视作当时可实现的交易收益。</p>'+
      (riskOnly?'':'<p>融资为沪深京净买入，净偿还以负数表示。宽基为固定十类的可比份额变动乘单位净值。IM 为当日四份合约相对现货的基差率，按当日成交量加权、未经年化。沪深300 ETF 成本偏离为新增份额净值市值相对留存成本的收益率。</p>')+
      '<p>波指和剪刀差以每个历史日之前 120 个连续交易日为参照，不拿今天的分位线回填历史。</p></details>';
    const details=panel.querySelector('.mc-samples'),body=panel.querySelector('tbody');
    let mode='all';
    const unit=(r,x)=>r.field==='vol'||r.field==='spread'?n(x,r.unit):s(x,r.unit);
    function show(r,btn){
      const open=btn.getAttribute('aria-expanded')!=='true';
      body.querySelectorAll('button').forEach(b=>b.setAttribute('aria-expanded','false'));
      details.replaceChildren();
      if(!open)return;
      btn.setAttribute('aria-expanded','true');
      details.innerHTML='<div class="mc-heading"><h4>'+html(r.name)+' · '+r.index+'收盘表现</h4>'+
        '<button class="mc-link" type="button">收起 '+icon('x')+'</button></div>'+
        '<p class="mc-note">有指标记录 '+r.n+' 日'+(r.first?'，首个可比日 '+r.first:'')+'。相对均值为触发日均值减去可比日均值，单位为百分点。</p>'+
        '<div class="mc-scroll"><table><thead><tr><th>触发日期</th><th>当日值</th>'+E.horizons.map(h=>'<th>后 '+h+' 日</th>').join('')+'</tr></thead><tbody>'+
        [['中位数',x=>s(x.median,'%')],['可比日均值',x=>s(x.base.mean,'%')+'（'+x.base.n+'）'],['相对均值',x=>s(x.excess,' 点')]].map(([label,read])=>'<tr><th colspan="2">'+label+'</th>'+r.stats.map(x=>'<td>'+read(x)+'</td>').join('')+'</tr>').join('')+
        r.sample.slice().reverse().map(x=>'<tr><th>'+x.day+'</th><td>'+unit(r,x.value)+'</td>'+x.results.map(v=>'<td>'+(ok(v)?color(v,'%'):'未到期或缺值')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
      details.querySelector('button').onclick=()=>{show(r,btn);btn.focus()};
      details.scrollIntoView({block:'nearest'});
    }
    function draw(data){
      const rows=select(data);details.replaceChildren();
      panel.querySelector('p').textContent=day+' · 满足 '+triggered+' 项'+(mode==='enter'?'，新进入 '+rows.filter(r=>r.entry).length+' 项':'')+'。每格为平均涨跌幅、上涨占比和有效次数。触发项另列同期可比日均值。样本不足 10 次仅作个例参考。';
      body.innerHTML=rows.map(r=>{
        const label=r.active?(mode==='enter'?(r.entry?'新进入':'已满足'):'已满足'):'';
        const title='<span>'+html(r.name)+' <span class="mc-limit">'+(r.upper?'≥ ':'≤ ')+unit(r,r.level)+'</span></span>';
        return '<tr'+(r.active?' class="mc-active"':'')+'><th scope="row">'+(r.sample.length?
          '<button type="button" aria-expanded="false" data-case="'+r.key+'" title="查看逐日样本和可比日对照">'+title+icon('chevron-right')+'</button>':title)+
          '<small>'+r.index+'</small></th><td>'+unit(r,r.current)+(label?'<small class="mc-hit">'+label+'</small>':'')+'</td>'+
          '<td>'+r.sample.length+' 次<small>可比 '+r.n+' 日</small></td>'+r.stats.map(x=>x.n?
            '<td>'+color(x.mean,'%')+'<small class="'+(x.n<10?'mc-thin':'')+'">'+n(x.up,'%')+' · '+x.n+' 次</small>'+(r.active?'<small class="mc-bench">对照 '+s(x.base.mean,'%')+'</small>':'')+'</td>':'<td class="mc-mute">无样本</td>').join('')+'</tr>';
      }).join('');
      body.querySelectorAll('[data-case]').forEach(b=>b.onclick=()=>show(rows.find(r=>r.key===b.dataset.case),b));
    }
    draw(initial);
    panel.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{
      mode=b.dataset.kind;
      panel.querySelectorAll('[data-kind]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
      draw(mode==='all'?initial:E.events(D,B,day,mode));
    });
    return panel;
  }

  function link(route,day,D){
    if(day===D.asof&&!new URLSearchParams(location.search).has('date'))return '#'+route;
    return '?date='+day+'&basis=revised#'+route;
  }
  function overview({root,D,B,day,title,cut,contractTerm}){
    if(!D.marketCompass)return;
    const ctrl=root.querySelector('.sectionhead .ctrl');
    if(cut){
      const url=new URL(location.href);url.searchParams.set('basis','revised');url.searchParams.set('overviewDay',day);
      const a=el('a','mc-link','看同日结构复算 '+icon('arrow-right'),ctrl);
      a.href=url.href;
      return;
    }
    const m=E.describe(D,B,day,contractTerm);
    if(!m)return;
    const events=E.events(D,B,day),v=m.vol,x=m.style,f=m.chain,r=m.release,c=m.cost,t=m.tape;
    const active=events.filter(e=>e.active);
    const jump=el('button','mc-link mc-open-history','历史条件 · '+active.length+' 项满足',ctrl);
    const open=el('button','mc-open-brief',icon('notebook-text')+'复盘简报',ctrl);
    open.onclick=()=>brief(root,m,title,events);
    const panel=el('section','mc mc-overview','',root);
    const readout=(label,num,hint)=>'<div><span>'+label+'</span><b>'+num+'</b><small>'+hint+'</small></div>';
    const sublink=(label,target)=>'<a class="mc-link" href="'+link(target,day,D)+'">'+label+' '+icon('arrow-right')+'</a>';
    const signal=styleTitle(m);
    const relative=ok(x.spread)&&ok(x.shareDelta)?
      x.spread<0&&x.shareDelta>0?'中证1000跑输，但中小盘 ETF 成交占比上升。放量不等于净流入。':
      x.spread>0&&x.shareDelta<0?'中证1000跑赢，但相关 ETF 的成交占比没有跟上。':
      '中证1000 '+s(x.a,'%')+'，沪深300 '+s(x.b,'%')+'。相对强弱要与绝对涨跌分开看。':'当日风格与成交占比未完全配对。';
    const leg=(word,value)=>'<div><span>'+word+'</span><b>'+value+'</b></div>';
    const subtitle=v&&ok(v.mix[0])?'<div class="mc-mini"><div>'+gauge(v.mix[2],'综合波指')+'</div>'+
        '<div><strong>'+n(v.mix[0])+'</strong> '+color(v.mix[1])+'<small>此前 120 日分位 '+n(v.mix[2],'%')+'</small></div></div>'+
        '<div class="mc-pair">'+leg('蓝筹',n(v.blue[0]))+leg('中小盘',n(v.small[0]))+
        leg('剪刀差',s(v.gap[0]))+'</div><p>'+riskTitle(v)+'。'+(ok(v.gap[2])?'差值在 '+n(v.gap[2],'%')+' 分位。':'')+'</p>':'<p>缺同日的四个标的，未合成综合波指。</p>';
    panel.innerHTML='<div class="mc-heading"><h3>资金结构与风险定价</h3><span class="mc-info">'+money(m)+' · '+day+' 收盘复算</span></div>'+
      '<div class="mc-board"><div class="mc-style"><div class="mc-heading"><h4>大小盘风格</h4><span class="mc-tag">'+signal+'</span></div>'+
        '<div class="mc-metrics">'+readout('收益差 · 小减大',color(x.spread,' 点'),'中证1000 减沪深300')+
        readout('中小盘成交占比',n(x.share,'%'),'日变 '+s(x.shareDelta,' 个百分点'))+
        readout('收盘折溢价差',s(x.premium,' 点'),'重点 ETF · 小减大')+
        readout('年化基差之差',s(f.spread,' 点'),f.im?f.im+' 减 '+f.index:'IM 减 IF')+'</div>'+
        '<p>'+relative+'</p></div>'+
      '<div class="mc-protection"><div class="mc-heading"><h4>现货、期指与期权</h4>'+sublink('期指持仓','seats')+'</div>'+
        '<p class="mc-lead">'+pressure(m)+'</p>'+
        '<dl>'+args('20 只 ETF',t?'成交 '+n(t.amount,' 亿')+' · 收盘折溢价 '+s(t.premium,'%'):missing)+
        args(f.im||'IM 基差',f.im?s(f.price,'%')+' · 较前日 '+s(f.delta,' 个百分点'):missing)+
        args('中证1000',ok(m.spot)?n(m.spot,' 点')+' · 认沽偏度 '+s(m.q.skew,' 点'):missing)+
        args('30 日波动带',bandText(m))+
        args('最小赔付',pinText(m.anchors))+'</dl></div>'+
      '<div class="mc-risk-snapshot"><div class="mc-heading"><h4>综合波指</h4>'+sublink('波动率对照','vix')+'</div>'+subtitle+'</div></div>'+
      '<div class="mc-bottom">'+
      '<div><div class="mc-heading"><h4>宽基 ETF 成本偏离</h4>'+sublink('宽基成本','etfCost')+'</div>'+
       '<div class="mc-pair">'+c.map(k=>leg(k.name,color(k.gap,'%'))).join('')+'</div>'+
       '<p>仅估算观察期内新增且尚未赎回的份额，不代表全体持有人盈亏。</p></div>'+
      '<div><div class="mc-heading"><h4>解禁与雪球</h4><span>'+sublink('解禁','unlocks')+'　'+sublink('雪球','risk')+'</span></div>'+
        '<p class="mc-release">'+(ok(r.total)?'未来 30 日解禁 <b>'+n(r.total,' 亿')+'</b>，'+r.peakDay.slice(5)+' 最多，约 '+n(r.peak,' 亿')+'。':'无当时适用的解禁日历，不用当前计划回填。')+'</p>'+
        '<p>'+(ok(r.buffer)?'中证1000 再跌 '+n(-r.buffer,'%')+' 将触及最近一条 80% 假设敲入线，非真实存续规模。':'无同日可比的假设敲入线。')+'</p></div></div>'+
      '<details class="mc-method"><summary>计算口径与覆盖范围</summary>'+
      '<p>收益差、中小盘减蓝筹收盘折溢价差、同月年化基差之差均以百分点表示。中小盘成交占比为中证500与中证1000两类 ETF 成交额，除以再加上沪深300和上证50的四类 ETF 总成交额，取自固定 '+D.n+' 只宽基样本。'+(ok(x.a)&&ok(x.b)?'中证1000 '+s(x.a,'%')+'，沪深300 '+s(x.b,'%')+'。':'')+'</p>'+
      '<p>收盘折溢价＝收盘价 ÷ 同日基金份额净值 − 1，按成交额加权，不是盘中 IOPV。20 只重点 ETF 配齐 '+(t?.paired??0)+' 只，组间差只取上述四类。'+(t?'当日中小盘 '+s(t.small,'%')+'，蓝筹 '+s(t.large,'%')+'。':'')+'</p>'+
      '<p>选成交量最大的 IM 与同月 IF，基差率为期货收盘相对现货收盘的百分比，乘 365 ÷ 剩余自然日简单年化，不是贴水策略收益。'+(f.im?'对应交割日 '+f.expiry+'，年化分别 '+s(f.annual,'%')+'、'+s(f.big,'%')+'。':'')+'</p>'+
      '<p>30 日波动带＝中证1000收盘 ×（1 ± 30日平值年化隐波 × √(30/365)）。最近未到期 MO 按各档认购、认沽持仓量计算到期内在价值合计最低的位置，并列给区间。前者反映定价幅度，后者是持仓静态测算，不是目标价、支撑位或保证区间。</p>'+
      '<p>解禁按未来 30 个自然日、从明日起累加已披露参考市值'+(r.total?'（日历 '+r.stamp+'）':'')+'，不等于实际减持。雪球按最近九个已结束月份的月末收盘建仓，排除已经触及 80% 线的批次，不识别到期与敲出，不能推算实际卖盘。</p></details>';
    const historyPanel=conditions(root,D,B,day,events);
    jump.onclick=()=>{historyPanel.focus({preventScroll:true});historyPanel.scrollIntoView({block:'start'})};
    const lead=root.querySelector('.overview-lead .brief-label');
    if(lead){
      const quick=el('button','mc-link mc-mobile-history','历史条件 · '+active.length+' 项满足 '+icon('arrow-right'),lead);
      quick.type='button';quick.onclick=jump.onclick;
    }
    return m;
  }

  function vix({root,D,B,day,tail,register,sharedDay}){
    const book=D.marketCompass;
    if(!book)return;
    const dates=Object.keys(book.risk).filter(d=>d<=day).sort();
    const v=E.volatility(D,day,dates.at(-2));
    if(!v)return;
    const ds=tail(dates),width=root.clientWidth;
    const panel=el('section','mc mc-vol','',root);
    const {mix,blue,small,gap,us,n:count,inverse,nodes}=v;
    const face=(title,r,kind)=>'<div class="mc-face '+kind+'"><div><h4>'+title+'</h4><div><strong>'+n(r[0])+'</strong> '+color(r[1])+'</div><small>120 日分位 '+n(r[2],'%')+'</small></div>'+gauge(r[2],title)+'</div>';
    const ratio=n(v.multiple,' 倍');
    const comparison=us?'美股 '+us[0]+' 收盘':'暂无前序收盘';
    const key=ok(mix[2])?(mix[2]>=75?'较高':mix[2]<=25?'较低':'中等'):'样本不足';
    const controls='<div class="mc-switch" role="group" aria-label="波动率图表"><button aria-pressed="true" data-line="compare">大小盘</button><button aria-pressed="false" data-line="gap">剪刀差</button></div>';
    panel.innerHTML='<div class="mc-vol-row"><div class="mc-main-face"><div class="mc-heading"><h4>综合波指</h4><span class="mc-tag">'+key+'</span></div>'+
      '<div class="mc-main-reading">'+gauge(mix[2],'综合波指')+'<div><strong>'+n(mix[0])+'</strong><div>日变 '+color(mix[1])+' 点</div><small>分位 '+n(mix[2],'%')+'</small></div></div>'+
      '<p>期限倒挂 <b>'+inverse+' / '+count+'</b> 个可比标的'+(count<4?' · '+(4-count)+' 个待核':'')+'</p></div>'+
      '<div class="mc-split-face">'+face('大盘蓝筹',blue,'blue')+face('中小盘',small,'small')+
      '<div class="mc-difference"><b>'+riskTitle(v)+'</b><span>相差 <b>'+s(gap[0])+'</b> 点 · '+ratio+'</span></div></div>'+
      '<div class="mc-foreign"><h4>美国 VIX</h4><strong>'+n(us?.[1])+'</strong> '+color(us?.[2])+
      '<p>'+comparison+'</p><p>蓝筹减美股 <b>'+s(v.usGap,' 点')+'</b></p><small>非同步收盘 · 不计入综合值</small></div></div>'+
      '<p class="mc-rationale">'+context(v)+'</p>'+
      '<div class="mc-heading"><h3>大小盘波动定价</h3>'+controls+'</div>'+
      '<div class="mc-chart" role="img"></div>'+
      '<p class="mc-note">仪表读数为此前 120 个交易日的分位，不是指数点位或下跌概率。中证500采用 510500 ETF 期权波指。</p>'+
      '<div class="mc-nodes">'+nodes.map(q=>{
        const state=!ok(q.timer)?'期限待核':q.timer>1?'近高远低':q.timer<1?'近低远高':'两期持平';
        const near=q.front?html(q.front)+' · '+html(q.expiry)+' 到期':'当日未取得可比期权链';
        return '<div><div class="mc-heading"><h4>'+q.label+'</h4><span class="mc-badge'+(q.timer>1?' mc-hot':'')+'">'+state+'</span></div>'+
          '<div class="mc-node-value"><div><strong>'+n(q.value)+'</strong> '+color(q.move)+'<small>120 日分位 '+n(q.rank,'%')+'</small></div>'+gauge(q.rank,q.label)+'</div>'+
          '<dl class="mc-node-data">'+args('20 日实波',n(q.hv,'%'))+args('波指 − 实波',s(q.edge,' 点'))+
            args('30 / 60 日期限比',n(q.timer,' 倍'))+args('25Δ 偏度',q.missing?html(q.missing.label):s(q.skew,' 点'))+
            args('30 日平值隐波',n(q.iv,'%'))+args('60 日平值隐波',n(q.far,'%'))+'</dl>'+
          '<small class="mc-contract">'+near+'</small></div>';
      }).join('')+'</div>'+
      nodes.filter(q=>q.missing&&q.front).map(q=>'<p class="mc-note mc-wing-gap"><b>'+html(q.label)+'不计算偏度：</b>'+html(q.missing.reason)+'。'+(ok(q.wing)?'认沽侧仍可比较，25Δ 认沽较平值 '+s(q.wing,' 个波动率点')+'。':'')+'</p>').join('')+
      '<details class="mc-method"><summary>怎么看 · 波指、期限倒挂与实际波动</summary>'+
      '<p>使用 iFinD 已核波动率指数收盘。大盘蓝筹＝沪深300 × 70% ＋ 上证50 × 30%；中小盘＝中证1000 × 65% ＋ 中证500 ETF × 35%；两组等权得到复盘啦综合波指。它是观察组合，不是交易所指数，也不是用 Cboe 公式重算的 VIX。剪刀差＝中小盘减蓝筹；倍数＝中小盘除蓝筹。缺项时不改变权重。</p>'+
      '<p>每个读数都与自己的前 120 个完整交易日比较，同值取中位；分位达到 75% 为较高，不超过 25% 为较低。整体与剪刀差分别衡量风险定价水平和风格差异。美国 VIX 只取严格早于境内交易日的最近一笔美股收盘，日期单列。</p>'+
      '<p>20 日实波为 20 个交易日日对数收益的样本标准差 × √252；中证500 ETF 使用复权价格。差值是波指减实波的点数，仅作对比，不是卖出期权的可得收益。</p>'+
      '<p>期限比＝同标的期权结算价自算的 30 日平值隐波 ÷ 60 日平值隐波，大于 1 表示近端更贵，倒挂按未取整数判断。25Δ 偏度是 30 日认沽减认购隐波，正值表示保护相对更贵，不是美股 SKEW 指数。到期月只标示最近未到期合约，固定期限读数由同日期限曲线估算。</p></details>';
    const host=panel.querySelector('.mc-chart');
    const chart=window.echarts.init(host,null,{renderer:'canvas'});register(chart);
    const buttons=panel.querySelectorAll('[data-line]');
    function plot(mode){
      const single=mode==='gap',label=single?'波动剪刀差 · 中小盘减蓝筹':'大小盘波动定价';
      host.setAttribute('aria-label',label+'，'+ds[0]+' 至 '+day);panel.querySelector('h3').textContent=label;
      const series=(name,i,c)=>({name,type:'line',data:ds.map(d=>book.risk[d]?.groups[i]?.[0]??null),
        connectNulls:false,symbol:'circle',symbolSize:4,showSymbol:ds.length<=20,smooth:false,
        lineStyle:{width:i?2.25:1.8,color:c,type:i?'solid':'dashed'},itemStyle:{color:c}});
      const shade=series('中小盘 − 蓝筹',3,'#7554c3');
      shade.areaStyle={color:'rgba(117,84,195,.12)'};
      shade.markLine={symbol:'none',silent:true,lineStyle:{color:'#8994a7'},data:[{yAxis:0}]};
      const timeline=single?[shade]:[series('中小盘',2,'#da593b'),series('大盘蓝筹',1,'#2965d2'),series('综合',0,'#64768b')];
      chart.setOption({animation:false,textStyle:{fontFamily:'Microsoft YaHei,sans-serif',fontSize:12,color:'#516580'},
        legend:{top:6,left:'center',itemWidth:20,itemGap:width<500?10:22,textStyle:{color:'#405674',fontSize:12}},
        tooltip:{trigger:'axis',confine:true,renderMode:'richText',valueFormatter:v=>n(v,' 点')},
        aria:{enabled:true},grid:{left:9,right:16,top:48,bottom:18,containLabel:true},
        xAxis:{type:'category',data:ds,boundaryGap:false,axisTick:{show:false},axisLine:{onZero:false,lineStyle:{color:'#d5dfea'}},
          axisLabel:{formatter:t=>t.slice(5),color:'#687c94',hideOverlap:true,showMaxLabel:true}},
        yAxis:{type:'value',scale:!single,splitNumber:5,axisLabel:{color:'#63748e'},splitLine:{lineStyle:{color:'#e7ecf3'}}},
        series:timeline},true);
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.line===mode)));
    }
    buttons.forEach(b=>b.onclick=()=>plot(b.dataset.line));plot('compare');
    const risk=E.events(D,B,day).filter(e=>e.key==='vol'||e.key==='spread');
    if(!risk.length)return;
    if(!sharedDay){
      conditions(root,D,B,day,risk,{riskOnly:true});
      return;
    }
    const strip=el('div','mc-heading mc-risk-check','',panel);
    const list=el('div','mc-note','',strip);
    for(const e of risk)el('span','',html(e.name)+' <b>'+n(e.current,e.unit)+'</b> '+
      (!ok(e.current)?'暂无判断':e.active?'已触发':'未触发')+'（≥ '+n(e.level,e.unit)+'）',list);
    const target=new URL(location.href);
    target.searchParams.set('overviewDay',day);target.hash='overview/conditions';
    el('a','mc-link','同日历史样本与后续表现 '+icon('arrow-right'),strip).href=target.href;
  }

  window.MarketCompass={overview,vix,trigger,pressure,recap,riskTitle};
})();
