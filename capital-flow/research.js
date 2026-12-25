'use strict';
window.Research=(()=>{
 const ok=Number.isFinite;
 const signed=n=>(n>0?'+':'')+n.toFixed(2);
 function coverage(D,day){
   const all=Object.values(D.derivatives[day]?.f||{});
   return all.length?'双榜 '+all.filter(v=>v[3]).length+'/'+all.length+' 份':'无双榜';
 }
 function headline(D,day){
   const book=D.derivatives[day],mf=D.mainFlow[day];
   const msg=document.createElement('div');msg.className='review-evidence';
   if(mf)msg.textContent=`主力净额 ${signed(mf.net)} 亿元，${mf.positive} / ${mf.n} 只净流入。`;
   if(book){
     const rows=Object.values(book.f).map(x=>x[3]).filter(Boolean);
     if(rows.length){
       const long=rows.reduce((s,r)=>s+r[2],0),short=rows.reduce((s,r)=>s+r[3],0);
       msg.textContent+=long<0&&short<long?' 期指上榜多空双减，空头减得更多，不等于多头加仓。':
         long>0&&short>long?' 期指上榜多空双增，空头增得更多。':' 期指上榜多空增减差 '+(long-short).toLocaleString('zh-CN')+' 手。';
     }
   }
   return msg;
 }

 const html=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const total=xs=>xs.length&&xs.every(ok)?xs.reduce((s,n)=>s+n,0):null;
 const amount=v=>ok(v)?`<b class="${v>0?'inc':v<0?'dec':''}">${signed(v)}</b>`:'<span class="gap">未齐</span>';
 function analysis(D,calendar,day){
   const dates=calendar.filter(x=>x<=day).slice(-20);
   if(dates.at(-1)!==day)return null;
   const finance=new Map(D.margin['沪深京'].map(r=>[r[0],r[2]]));
   const etf=new Map(D.net.map(([d,...a])=>[d,a.length===D.categories.length?total(a):null]));
   const windowSum=(a,n)=>a.length>=n?total(a.slice(-n)):null;
   const track=(name,read)=>{
     const values=dates.map(read),last=values.at(-1),week=values.slice(-5);
     let streak=0;
     for(let i=values.length-1;i>=0&&ok(values[i])&&Math.sign(values[i])===Math.sign(last);i--)streak++;
     const five=windowSum(values,5),prev=windowSum(values.slice(0,-5),5);
     return {name,last,five,month:windowSum(values,20),week,prev,streak,full:streak===values.length};
   };
   const tape=[track('融资净买入',d=>finance.get(d)),track('宽基 ETF',d=>etf.get(d)),track('主力净额',d=>D.mainFlow[d]?.net)];
   const groups=D.mainFlow[day]?.groups||{};
   const industry=Object.keys(groups).map(name=>{
     const main=track(name,d=>D.mainFlow[d]?.groups?.[name]?.[0]);
     const mg=track(name,d=>D.industry[d]?.[name]?.[0]);
     const share=dates.map(d=>D.mainFlow[d]?.trade?.share?.[name]);
     const avg=windowSum(share,5),old=windowSum(share.slice(0,-5),5);
     const chg=ok(main.five)&&ok(main.prev)?main.five-main.prev:null;
     return {...main,mg:mg.five,chg,share:ok(avg)&&ok(old)?(avg-old)/5:null};
   });
   const mood=v=>v>0?'净流入':v<0?'净流出':'持平';
   const signals=tape.map(t=>t.five),valid=signals.every(ok);
   const both=valid&&signals.every(x=>x>0)||valid&&signals.every(x=>x<0);
   const label=!valid?'近五日样本未齐':both?'近五日三项均为'+mood(signals[0]):'近五日三项方向不一';
   const shift=tape.filter(t=>ok(t.last)&&ok(t.five)&&t.last*t.five<0).map(t=>t.name);
   const opt=D.derivatives[day]?.research?.MO,pre=D.derivatives[dates.at(-2)]?.research?.MO;
   const iv=ok(opt?.iv30)&&ok(pre?.iv30)?opt.iv30-pre.iv30:null;
   const skew=ok(opt?.skew)&&ok(pre?.skew)?opt.skew-pre.skew:null;
   return {tape,dates,industry,label,shift,iv,skew};
 }
 function matrix(result){
   const {tape,dates,label,shift,iv,skew}=result;
   const box=document.createElement('section');box.className='matrix';
   const daily=t=>t.week.map((v,i)=>`<i class="${!ok(v)?'na':v>0?'red':v<0?'green':'flat'}" title="${dates.slice(-5)[i]} · ${ok(v)?signed(v)+' 亿':'未齐'}"></i>`).join('');
   box.innerHTML=`<h3>资金持续性 <small>亿元 · 交易日累计</small></h3>
   <p>${label}。${shift.length?shift.join('、')+'单日与近五日方向相反。':''}</p>
   <div class="t-scroll"><table><thead><tr><th>口径</th><th>单日</th><th>近 5 日</th><th>近 20 日</th><th>5 日为正</th><th>连续状态</th></tr></thead>
   <tbody>${tape.map(t=>`<tr><th>${t.name}</th><td>${amount(t.last)}</td><td>${amount(t.five)}</td><td>${amount(t.month)}</td>
     <td><span class="dots">${daily(t)}</span>${ok(t.five)?t.week.filter(v=>v>0).length+' / 5':'未齐'}</td>
     <td>${t.streak?(t.last>0?'净流入':t.last<0?'净流出':'持平')+' '+t.streak+' 日'+(t.full?'以上':''):'未齐'}</td></tr>`).join('')}</tbody></table></div>
   <div class="mobile-dots">${tape.map(t=>`<span>${t.name}<b class="dots">${daily(t)}</b>${ok(t.five)?t.week.filter(v=>v>0).length+'/5 为正':'未齐'}</span>`).join('')}</div>
   <small>近五日由早到晚，红正、绿负，灰色持平，空心缺值。三类口径不同，不相加。${ok(iv)&&ok(skew)?'中证1000 年化隐波日变 '+signed(iv)+'，认沽相对认购价差日变 '+signed(skew)+' 个波动率点。'+(iv*skew<0?'波动定价与保护溢价变化方向不同。':''):''}</small>`;
   return box;
 }
 function migration(result){
   const box=document.createElement('section');box.className='matrix rotation-flow';
   const rows=result.industry.filter(r=>ok(r.chg)).sort((a,b)=>b.chg-a.chg);
   const intro='<h3>行业资金变化 <small>近五日与前五日 · 申万一级</small></h3>';
   if(!rows.length){box.innerHTML=intro+'<p>不足两个连续五日窗口，暂不排名。</p>';return box}
   const top=rows.filter(r=>r.chg>0).slice(0,3),bottom=rows.filter(r=>r.chg<0).slice(-3);
   const max=Math.max(1,...rows.map(r=>Math.abs(r.chg)));
   const named=xs=>xs.map(x=>html(x.name)).join('、')||'无';
   const describe=r=>r.prev<0&&r.five>0?'流出转流入':r.prev>0&&r.five<0?'流入转流出':
    r.chg===0?'不变':r.five===0?'归零':r.five>0?(r.chg>0?'流入扩大':'流入减小'):(r.chg>0?'流出减小':'流出扩大');
   box.innerHTML=intro+`<p>主力净额改善居前：${named(top)}。回落居前：${named(bottom.reverse())}。</p>
     <div class="t-scroll"><table><thead><tr><th>行业</th><th>前 5 日</th><th>近 5 日</th><th>主力净额变化</th><th>变化类型</th><th>近 5 日融资</th><th>成交占比变化</th></tr></thead>
     <tbody>${rows.map(r=>`<tr><th><a href="?date=${result.dates.at(-1)}&sector=${encodeURIComponent(r.name)}#terminal">${html(r.name)}</a></th><td>${amount(r.prev)}</td><td>${amount(r.five)}</td>
       <td><span class="diverge"><i class="${r.chg<0?'green':'red'}" style="${r.chg<0?'right':'left'}:50%;width:${Math.abs(r.chg)/max*50}%"></i></span>${amount(r.chg)}</td>
       <td>${describe(r)}</td><td>${amount(r.mg)}</td><td>${amount(r.share)}</td></tr>`).join('')}</tbody></table></div>
     <small>${rows.length} 个行业 · 金额为亿元，成交占比为五日日均值之差（百分点）。主力为逐股分类，行业融资为沪深口径，不代表同一笔资金的去向。</small>`;
   return box;
 }

 // A-share codes are unique across the domestic boards. Never join on display names.
 function terminal({root,D,R,day,local,loadFunds,knownBy}){
   const daily=D.mainFlow[day],latest=day===Object.keys(window.FLOW?.mainFlow||D.mainFlow).sort().at(-1);
   const book=D.nationalBook,f=D.stockFinance,idx=D.indexReview,events=R.events?.['250'];
   const matched=new Map(),code=v=>String(v||'').split('.')[0];
   const add=(id,name,industry)=>{
     const key=code(id);if(!/^\d{6}$/.test(key)||!name)return;
     const obj=matched.get(key)||{key,name};
     if(industry)obj.industry=industry;
     matched.set(key,obj);
   };
   const tradeRows=d=>local?(D.mainFlowStocks?.[d]||[]):Object.values(D.mainFlow[d]?.ranks||{}).flat();
   const current=new Map(tradeRows(day).map(r=>[code(r[0]),r]));
   current.forEach(r=>add(r[0],r[1],r[2]));
   const finance=new Map((f?.rows||[]).map(r=>[code(r[0]),r]));
   finance.forEach(r=>add(r[0],r[1]));
   const quarter=Object.keys(book?.periods||{}).filter(q=>q<=day).sort().at(-1);
   const owned=book?.asof<=day?book?.periods[quarter]?.books.broad||[]:[];
   owned.forEach(r=>add(r[0],r[1]));
   if(R.asof<=day)for(const r of [...events.sell,...events.buy])add(r[0],r[1]);
   if(idx?.notice<=day)idx.events.forEach(r=>add(r[1],r[2]));
   const calendar=window.supplyAsOf(D.unlockCalendar,knownBy);
   const individualCalendar=calendar&&calendar.stamp===D.unlockCalendar.stamp;
   if(individualCalendar)for(const r of D.unlockEvents||[])add(r[1],r[2]);
   const groups=Object.keys(daily.groups).sort((a,b)=>daily.groups[b][0]-daily.groups[a][0]);
   const url=new URL(location.href);
   let chosen=url.searchParams.get('stock');
   const requested=/^\d{6}$/.test(chosen||'')?chosen:null;
   if(!requested)chosen=code(daily.leaders[0]?.[0])||matched.keys().next().value;
   const box=document.createElement('div');box.className='company-desk';
   box.innerHTML=`<div class="research-controls">
     <label>行业<select id="research-sector"><option value="">全部行业</option>${groups.map(g=>`<option>${html(g)}</option>`).join('')}</select></label>
     <label>公司或代码<input type="search" autocomplete="off" id="ticker-search" placeholder="名称 / 六位代码"></label>
     <label>匹配证券<select id="ticker-list"></select></label></div>
     <section class="industry-strip"></section><article class="ticker-sheet"></article>`;
   root.append(box);
   const find=s=>box.querySelector(s);
   const industry=find('#research-sector'),input=find('#ticker-search'),list=find('#ticker-list'),sheet=find('.ticker-sheet');
   if(requested&&!matched.has(requested))input.value=requested;
   const sector=url.searchParams.get('sector');
   if(groups.includes(sector))industry.value=sector;
   const price=n=>ok(n)?n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}):'未披露';
   const row=(name,values)=>`<div class="research-row"><b>${html(name)}</b><div>${values}</div></div>`;
   const hits=(items,render,empty)=>items.length?items.map(v=>'<p>'+render(v)+'</p>').join(''):empty;
   const currentRows=Array.from(current.values());
   let library,failed=false;
   function render(){
     const key=list.value,stock=matched.get(key);
     const u=new URL(location.href);
     if(key)u.searchParams.set('stock',key);
     else if(/^\d{6}$/.test(input.value))u.searchParams.set('stock',input.value);
     else u.searchParams.delete('stock');
     if(industry.value)u.searchParams.set('sector',industry.value);else u.searchParams.delete('sector');
     history.replaceState(null,'',u);
     const group=industry.value||stock?.industry,info=daily.groups[group];
     const fin=D.industry[day]?.[group]?.[0];
     const names=group?currentRows.filter(r=>r[2]===group).sort((a,b)=>b[3]-a[3]):[];
     const ends=names.length>6?names.slice(0,3).concat(names.slice(-3)):names;
     find('.industry-strip').innerHTML=info?`<div><b>${html(group)}</b>　主力净额 ${amount(info[0])} 亿　净流入 ${info[2]} / ${info[1]} 只　行业融资 ${amount(fin)} 亿</div>
      <div class="stock-links">${ends.map(r=>`<button data-ticker="${code(r[0])}">${html(r[1])} ${amount(r[3]/(local?1e10:1))}</button>`).join('')}</div>`:'';
     if(!stock){sheet.textContent='没有匹配的证券。'+(local?'本机样本未覆盖。':'公开行业仅含榜单证券。');return}
     chosen=key;
     const r=current.get(key),money=finance.get(key);
     const mf=r?amount(r[3]/(local?1e10:1))+' 亿':local?'未覆盖':'未入公开行业榜';
     const series=R.calendar.filter(d=>d<=day).slice(-20);
     const track=local?series.map(d=>D.mainFlowStocks?.[d]?.find(x=>code(x[0])===key)):null;
     const agg=(n,i)=>{const a=track.slice(-n);return a.length===n&&a.every(x=>ok(x?.[i]))?total(a.map(x=>x[i]))/1e10:null};
     const columns=['单日','近 5 日','近 20 日','近 250 日'];
     const moneyAvailable=f?.end<=day&&money;
     const line=(label,arr)=>`<tr><th>${label}</th>${arr.map(v=>`<td>${v}</td>`).join('')}</tr>`;
     const flowTable=`<div class="t-scroll"><table><thead><tr><th>亿元</th>${columns.map(v=>'<th>'+v+'</th>').join('')}</tr></thead><tbody>
       ${line('融资净买入'+(f&&f.end!==day?' · '+f.end:''),moneyAvailable?money.slice(2,6).map(amount):[f?'未覆盖':'无可用快照','—','—','—'])}
       ${line('主力净额',[mf,local?amount(agg(5,3)):'—',local?amount(agg(20,3)):'—','—'])}
       ${local?line('成交额',[1,5,20].map(n=>price(agg(n,4))).concat('—')):''}
       </tbody></table></div>`;
     let out=`<section class="matrix terminal"><h3>${html(stock.name)} · ${key}<small>交易日 ${day}　${local?'本机明细':'公开榜单与汇总'}</small></h3>${flowTable}
       <small>融资快照 ${f?.end||'未覆盖'}。${local?'累计须逐日有记录。':'行业筛选仅含公开主力榜证券。'} 未覆盖不等于零。</small>`;
     if(track){
       const maximum=Math.max(.01,...track.map(v=>Math.abs(v?.[3]||0)));
       out+=`<div class="daily-strips">${track.map((v,i)=>`<span title="${series[i]}　${v?signed(v[3]/1e10)+' 亿':'未覆盖'}">${v?`<i class="${v[3]<0?'green':'red'}" style="height:${Math.abs(v[3])/maximum*48}%;${v[3]<0?'top':'bottom'}:50%"></i>`:'缺'}</span>`).join('')}</div>
       <small>${series[0]} 至 ${day} · 每日主力净额</small>`;
     }
     out+='</section><section class="matrix terminal"><h3>机构与被动配置 <small>定期披露 · 非实时持仓</small></h3>';
     const ownedRow=owned.find(x=>code(x[0])===key);
     out+=row('国家队 · 广义',!quarter||book.asof>day?'所选日无可用快照':quarter+' · '+(ownedRow?
       html(ownedRow[10].map(g=>book.labels[g]).join('、'))+' · '+price(ownedRow[3])+' 万股，已知市值 '+price(ownedRow[4])+' 亿，较上季 '+amount(ownedRow[6])+' 万股':'前十大股东披露范围未见'));
     const q=Object.keys(library?.days||{}).filter(d=>d<=day).sort().at(-1);
     const pf=library?.days[q]?.stocks.find(x=>x[0]===key);
     out+=row('主动权益公募',!latest?'历史日未核对公告时点，暂不代入最新季度':failed?'公募目录未加载':!q?'正在核验目录…':
        q+' · '+(pf?pf[2]+' 只基金前十大重仓 · '+price(pf[3])+' 亿；可比基金新进 '+(pf[4]??'未知')+'，退出 '+(pf[5]??'未知'):'未进当期重仓披露范围'));
     const report=Object.entries(D.activeETF?.reports||{}).filter(([,r])=>r.published<=day).sort().at(-1);
     const funds=report&&report[1].top.find(r=>r[0]===key);
     const product=local&&report?Object.entries(D.activeETFDetail.reports[report[0]]||{}).flatMap(([id,v])=>v.rows.filter(r=>r[1]===key).map(r=>[id,r[5]])):[];
     out+=row('主动 ETF',!report?'无已披露报告':report[0]+' · '+(product.length?product.map(([id,n])=>html(id)+' 占净值 '+price(n)+'%').join('；'):funds?funds[2]+' 只产品持有，披露市值 '+price(funds[3])+' 亿':'未见于当前披露汇总'));
     const change=idx?.events.filter(r=>r[1]===key)||[];
     const basket=D.activeETF?.basket;
     if(basket?.day===day){
       const moves=local?Object.entries(D.activeETFDetail.basket).flatMap(([id,entries])=>
         entries.filter(x=>code(x[0])===key).map(x=>html(id)+' '+html(x[2]))):[];
       const common=basket.common?.find(x=>code(x[0])===key);
       out+=row('ETF 申赎清单',moves.length?moves.join('；'):common?common[2]+' 只上调或新增，'+common[3]+' 只下调或移出':'未见于当前清单变动汇总');
       out+='<small>清单数量变化不代表基金实际交易，也不同于季报持仓。</small>';
     }
     out+=row('指数调样',!idx||idx.notice>day?'所选日前无本轮公告':idx.notice+' 公告，'+idx.effective+' 生效 · 按公告日权重差估算，不代表实买。'+hits(change,x=>html(x[0])+' '+html(x[3])+' '+amount(x[4])+' 亿','本轮未列入'));
     out+='</section><section class="matrix terminal"><h3>股份供给与产业记录 <small>各项按自身披露口径</small></h3>';
     if(R.asof<=day){
       out+=row('股东减持',hits(events.sell.filter(x=>x[0]===key),x=>price(x[2])+' 万股 · 最近公告 '+x[6],'无匹配公告')+'<small>'+events.start+' 至 '+R.asof+' · 按披露统计</small>');
       out+=row('公司回购',hits(events.buy.filter(x=>x[0]===key),x=>html(x[2])+' · 新方案 '+x[3]+' 项，完成 '+x[4]+' 项'+(ok(x[5])?'，已披露实付 '+price(x[5])+' 亿':''),'同区间无匹配方案'));
     }else out+=row('减持与回购','汇总截至 '+R.asof+'，不代入更早的复盘日。');
     out+=row('限售解禁',local&&individualCalendar?hits(D.unlockEvents.filter(x=>code(x[1])===key),x=>x[0]+' · '+html(x[3])+' · '+price(x[5])+' 亿股','当前日历未见记录')+' <small>日历快照 '+html(calendar.stamp.slice(0,10))+'，不代表实际减持。</small>':local?(calendar?'仅有 '+html(calendar.stamp.slice(0,10))+' 行业汇总，没有同版逐股记录。':'所选日没有可核的解禁日历。'):'个股明细仅在本机，公开页按行业统计。');
     const boards=window.ETF_BOARDS_DATA,visible=boards.flowRisk?.announcementAvailable;
     const pledges=boards.pledge?.filter(x=>x.day<=day&&(!knownBy||visible?.[x.day]<=knownBy)).sort((a,b)=>a.day.localeCompare(b.day)).at(-1);
     const pledge=pledges?.issuerRows?.find(x=>code(x[0])===key);
     out+=row('质押公告',local?(pledges?html(pledges.day)+' 快照 · '+(pledge?'正剩余记录 '+pledge[2]+' 条，其中 '+pledge[3]+' 条已过预计到期日。最近公告 '+html(pledge[4])+'，记录数不是存续合同数。':'该股未匹配'):'所选日无已取得的质押记录。'):'逐股记录仅本机可查');
     const notes=(window.LOCAL_REVIEW_NOTES||[]).filter(x=>code(x[0])===key&&x[1]<=day).sort((a,b)=>b[1].localeCompare(a[1])).slice(0,3);
     const link=new URL(document.querySelector('#close-link').href);link.searchParams.set('date',day);link.hash='review-daily';
     out+=row('个股日报',(local?hits(notes,x=>x[1]+' · '+html(x[2]),'已核验摘要未匹配。'):'')+` <a href="${html(link.href)}">${day} 日报 →</a>`);
     sheet.innerHTML=out+'</section>';
   }
   function filter(){
     const q=input.value.trim().toUpperCase().split('.')[0];
     const options=[...matched.values()].filter(v=>(!industry.value||v.industry===industry.value)&&(!q||v.key.includes(q)||v.name.toUpperCase().includes(q)));
     const first=options.find(v=>q&&(v.key===q||v.name===q))||options.find(v=>v.key===chosen)||options[0];
     const shortlist=options.slice(0,100);
     if(first&&!shortlist.includes(first))shortlist.unshift(first);
     list.replaceChildren(...shortlist.map(r=>new Option(r.key+' '+r.name,r.key)));
     if(first)list.value=first.key;
     render();
   }
   input.oninput=filter;industry.onchange=()=>{input.value='';filter()};list.onchange=render;
   box.onclick=e=>{const hit=e.target.closest('[data-ticker]');if(hit){chosen=hit.dataset.ticker;input.value='';filter()}};
   filter();
   loadFunds().then(()=>{
     if(!box.isConnected)return;
     library=window.FUND_INDEX;
     const q=Object.keys(library.days).sort().at(-1);
     for(const r of library.days[q].stocks)add(r[0],r[1]);
     filter();
   }).catch(()=>{if(box.isConnected){failed=true;render()}});
 }
 function historyPanel(day){
   const panel=document.createElement('section');panel.className='matrix terminal';
   const d=window.FLOW_VINTAGE?.[day];
   panel.innerHTML='<h3>历史验证 · 同方向资金组合 <small>同花顺全 A · 收盘到收盘</small></h3>';
   if(!d){panel.insertAdjacentHTML('beforeend','<p>当日三项净额未齐，不判定组合。</p>');return panel}
   const times=d.parts.map((t,i)=>['融资','ETF','主力'][i]+' '+(t||'未记录')).join('　');
   const state=!d.ready?'首发时点不全，仅作回看':d.ready>day+' 15:00'?'收盘后才齐备，不能当作当日信号':'当日可见';
   const samples=d.samples.map(([date,start,...values])=>'<tr><th>'+date+'</th><td>'+start+'</td>'+
     values.map(v=>'<td>'+(ok(v)?amount(v)+'%':'未到期或缺值')+'</td>').join('')+'</tr>');
   panel.insertAdjacentHTML('beforeend','<p>三项首个上线记录（北京时间）：'+html(times)+'</p><p>'+state+'。历史同方向 '+d.n+
     ' 日，其中有可核验起点 '+samples.length+' 日。</p>'+(samples.length?'<div class="t-scroll"><table><thead><tr><th>数据日</th><th>验证起点</th><th>后 1 日</th><th>后 5 日</th><th>后 20 日</th></tr></thead><tbody>'+samples.join('')+'</tbody></table></div>':'')+
     '<small>按融资、宽基 ETF、主力净额的正负逐项匹配。历史收益从三项均已上线后的首个收盘起算，到所选日为止；无上线时间的记录不计入收益。</small>');
   return panel;
 }
 return {headline,coverage,analysis,matrix,migration,terminal,historyPanel};
})();
