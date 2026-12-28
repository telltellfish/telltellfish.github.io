'use strict';
window.makeDerivativeDesk=function({D,state,root,selectedDate,pinDate,knownBy=()=>null,observed=()=>true,ok,fmt,sg,sum,esc,select,head,chapter,statline,chart1,bar,line,table,signal,calendar}){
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
   signal('该防哪一侧｜'+skewText(x.skew)+(ok(x.skew)&&Math.abs(x.skew)>=.1?'这是同期限、同绝对敏感度的相对报价，不是买方净流入或涨跌概率。':'')+movement);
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
 function positionReadout(x,ch,g,p){
   const tag=priceState(x.pricePct,ch),b=x.basis5,v=g.iv5;
   const price=({'价升减仓':'价格上涨而未平仓合约减少，与空头回补相容，但不能确认由空头发起。',
     '价跌减仓':'价格下跌而存量敞口收缩，与多头离场相容，但不能据此断定主动抛售。',
     '价升增仓':'上涨伴随未平仓合约增加，新增风险敞口参与了上涨，不等于新增仓位全是看多。',
     '价跌增仓':'下跌伴随新仓增加，与方向性做空或套保需求均相容，无法区分两者。'})[tag]||'缺少明确的量价方向，不推断哪侧主导。';
   let label='信号未同向';
   if(!ok(b)||!ok(v))label='联读证据不全';
   else if(ch<0&&v<0)label=b>0?'基差走强，隐波回落':b<0?'基差走弱，但波动降温':'基差持平，隐波回落';
   else if(ch!==0&&b<0&&v>0)label='基差走弱，波动定价升温';
   else if(ch>0&&b>0&&v<0)label='期货相对走强，波动降温';
   const vol=p==='IC'?'中证500无同标的中金所指数期权，本项不做代理。':!ok(v)?'缺少相隔5个交易日的同标的隐波，不判断波动走势。':
     '同标的30天平值隐波为 '+pct(g.iv30)+'，5日变化 '+sg(v)+' 个百分点。';
   return {tag,label,body:price+(ok(b)?'同合约5日基差'+(b>0?'走强':b<0?'走弱':'持平')+'（'+sg(b)+' 点）。':'同合约5日基差不可比。')+vol};
 }
 function productStrip(day,selected){
   const group=document.createElement('div');group.className='position-strip';group.setAttribute('aria-label','四指数持仓对照');
   for(const p of products){
     const g=D.futuresPositions[day][p],b=document.createElement('button');
     b.type='button';b.setAttribute('aria-pressed',String(p===selected));b.title='查看'+names[p]+'逐合约分析';
     b.innerHTML='<small>'+esc(p)+' · '+esc(names[p])+'</small><strong>'+num(g.oi/10000,' 万手')+'</strong><span>总持仓日变 '+num(g.dayChange,' 手',true)+'</span>';
     b.onclick=()=>{const ctl=root.querySelector('[data-key=seatProd]');ctl.value=p;ctl.dispatchEvent(new Event('change',{bubbles:true}));root.querySelector('[data-key=seatProd]')?.focus()};group.append(b);
   }
   root.append(group);
 }
 function positionEvidence(day,p,focus,x,ch,g){
   const op={IM:'MO',IF:'IO',IH:'HO'}[p],prev=calendar.filter(d=>d<day).at(-1);
   const opt=books[day]?.research?.[op],old=books[prev]?.research?.[op],diff=(a,b)=>ok(a)&&ok(b)?a-b:null;
   const iv=diff(opt?.iv30,old?.iv30),sk=diff(opt?.skew,old?.skew),wing=diff(opt?.p25,opt?.iv30);
   const c=window.ETF_BOARDS_DATA?.subscriptionCost,j=c?.categories.indexOf(names[p])??-1,obs=j<0?null:c.history.filter(r=>r[0]<=day&&(!knownBy()||observed('fixed',r[0]))).at(-1);
   const [cost,value]=obs?.[j+1]||[],gap=cost>0&&value>0?(value/cost-1)*100:null;
   const [cycles,avg]=x.peers[6],other=diff(g.dayChange,ch);
   const details=[
     ['持仓',focus+' 价格 '+num(x.pricePct,'%',true)+'，持仓变化 '+num(ch,' 手',true)+'；全品种 '+num(g.dayChange,' 手',true)+'，扣除所选合约后的净变化 '+num(other,' 手',true)+'（含合约进出）。'],
     ['基差','收盘 '+num(x.basis,' 点',true)+'；同合约近5日变化 '+num(x.basis5,' 点',true)+'。较同交割阶段均值 '+num(diff(x.basis,avg),' 点',true)+'（'+cycles+' 个可比周期）。'],
     ['期权',op?'同标的30天平值隐波 '+pct(opt?.iv30)+'，较上个交易日 '+num(iv,' 点',true)+'；25Δ认沽减认购 '+num(opt?.skew,' 点',true)+'（日变 '+num(sk,' 点',true)+'），认沽翼比平值 '+num(wing,' 点',true)+'。按结算价计算，非盘中 IVX。':'无同标的中金所指数期权，不以中证1000替代。'],
     ['ETF 成本',ok(gap)?obs[0]+' 收盘，观察期新增 ETF 份额的净值市值较留存成本 '+num(gap,'%',true)+'。这是申赎批次估算，不是投资者持仓成本。':'无可比的留存份额，不估算。']
   ];
   const basis=ok(x.basis5)&&ok(x.basis)?(x.basis5>0&&x.basis<0?'贴水仍在，但期货相对现货已走强':x.basis5<0?'期货相对现货较五日前走弱':x.basis5>0?'期货相对现货较五日前走强':'基差与五日前持平'):'缺基差对照';
   const risk=ok(iv)&&ok(sk)?iv>0&&sk>0?'隐波和认沽偏度均上升，下行保护相对更贵':iv<0&&sk<0?'隐波和认沽偏度均回落，保护定价降温':'波动定价与下行保护没有同步升温':'期权证据不足以确认风险是否缓和';
   return {details,judgment:priceState(x.pricePct,ch)+'；'+basis+'；'+risk+'。'+(ok(x.basis)&&x.basis<0?'下一步看贴水是否继续收窄，并与同标的保护定价交叉确认。':'下一步看基差变化能否持续，不以单日增减仓判断多空胜负。')};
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
   const read=positionReadout(x,ch,g,p);
   const panel=document.createElement('section');panel.className='position-reading';
   const ev=positionEvidence(day,p,focus,x,ch,g);
   panel.innerHTML='<small>'+esc(names[p]+' · '+focus+(state.seatMonth==='all'?'（近月）':'')+' · '+day+' 收盘')+'</small><h3>'+esc(read.tag+'｜'+read.label)+'</h3><p>'+esc(read.body)+'</p><dl class="position-facts">'+ev.details.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl><p><strong>综合研判　</strong>'+esc(ev.judgment)+'</p>';root.append(panel);
   statline([['所选合约持仓',num(book[focus][1],' 手'),focus+' · 日变 '+num(ch,' 手',true)],['20日变化强度',num(x.z20,' σ',true),'同合约此前 '+x.priorN+' / 20 日；标准差为零不计算'],['收盘基差',num(x.basis,' 点',true),'期货减现货；5日变化 '+num(x.basis5,' 点',true)],['合约价格日变',num(x.pricePct,'%',true),'同一合约收盘对收盘']]);
   table('各挂牌月 · 价格与持仓',['合约','量价状态','持仓（手）','日变化（手）','价格日变（%）','持仓变化 Z20','基差（点）','5日基差变化（点）'],months.map(k=>{const y=g.contracts[k];return [k,priceState(y.pricePct,book[k][2]),book[k][1],book[k][2],y.pricePct,ok(y.z20)?y.z20:y.priorN<20?'仅 '+y.priorN+' / 20 日':'历史变化无波动',y.basis,y.basis5]}),['','','int','sign','sign','sign','sign','sign']);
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
   table('挂牌合约与席位覆盖',['合约','成交量（手）','总持仓（手）','总持仓变化','前20多头','前20空头','多头增减','空头增减','多空增减差'],ks.map(k=>{const [v,o,ch,r]=book[k];return [k,v,o,ch,...(r?[...r,r[2]-r[3]]:[null,null,null,null,null])]}),['','int','int','sign','int','int','sign','sign','sign']);
   if(r.n){const base=Math.abs(r.l)+Math.abs(r.s);
     signal('完整双榜内：多头变动占 '+pct(base?100*Math.abs(r.l)/base:null)+'，空头变动占 '+pct(base?100*Math.abs(r.s)/base:null)+'；多空增减差占比 '+num(base?100*(r.l-r.s)/base:null,'%',true)+'。分母为两侧汇总增减的绝对值之和；两侧都不动则不算，不是全市场开平仓贡献率。');}
   signal('每张期货合约同时有多方和空方。两侧榜单分别排名；跨合约合计按手数而非按名义本金，不代表全市场净持仓或新增资金。');
   root.insertAdjacentHTML('beforeend','<p><a href="#basis">查看逐合约基差与贴水收敛测算 →</a></p>');
 }
 function skewText(v){return !ok(v)?'缺少包围25Δ的有效档位，不判两侧强弱。':Math.abs(v)<.1?'认沽与认购隐波相差不足0.10个百分点，两侧接近。':(v>0?'认沽保护':'认购上行')+'一侧贵 '+fmt(Math.abs(v))+' 个波动率点。'}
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
 function wingReason(list){
   const labels={term_range:'没有合格到期月覆盖30天',term_gap:'相邻期限超过100天',few_pairs:'不足三组有效认购认沽配对，不能估远期',forward_check:'远期一致性校验未通过',no_points:'没有可用虚值档位',no_term:'缺有效剩余期限'};
   return (list||[]).map(([days,k,a,b])=>(days==null?'':days+'天合约：')+(k==='outside'?'有效档位从 '+fmt(a*100)+'Δ 到 '+fmt(b*100)+'Δ，未覆盖25Δ':k==='wide'?'最近两档为 '+fmt(a*100)+'Δ 和 '+fmt(b*100)+'Δ，间隔超过20Δ':labels[k]||'未达定价条件')).join('；')
 }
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
   if(!dates.length&&!etfDays.length){head('指数期权','暂无经过核验的合约链。');return}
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
   head('指数期权','中金所股指期权与沪深 ETF 期权分开统计。同一指数只选一只活跃 ETF。',ctrl);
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
   const breadth=D.vixBreadth||[],raw=D.vixCloses,series=raw?.series||{},entries=Object.entries(series);
   if(!breadth.length){head('波动率指数 · VIX','尚无可比的境内收盘记录。');return}
   const ctl=select('vixWindow','图表区间',[['5','近一周 · 5期'],['20','近一月 · 20期'],['250','近一年 · 250期'],['all','全部记录']],'20');
   const tail=a=>state.vixWindow==='all'?a:a.slice(-Number(state.vixWindow));
   head('波动率指数 · VIX','期权市场为波动开出的价格，不是买卖金额。',ctl);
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
     chapter(2,'波动率指数明细','本机核验序列',ctrl);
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
