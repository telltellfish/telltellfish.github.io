/* The live relay and the site's closing snapshot use the same display projection. */
(() => {
  'use strict';
  const base='https://raw.githubusercontent.com/telltellfish/telltellfish.github.io/refs/heads/codex/etf-minute/';
  const closeSrc=document.currentScript.dataset.closeSrc;
  const clock=()=>new Date().toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'});
  const num=Number.isFinite,pos=v=>num(v)&&v>=0,code=k=>/^\d{6}\.(?:SZ|SH)$/.test(k);
  const total=vs=>vs.reduce((a,b)=>a+b,0),cum=vs=>{let s=0;return vs.map(v=>s=num(v)&&s!==null?s+v:null)};
  const last=a=>a.at(-1),vec=(a,n,f)=>Array.isArray(a)&&a.length===n&&a.every(f);
  const slot=(type,day,time)=>base+type+'/'+day.replaceAll('-','')+'/'+time.replace(':','')+'.json';
  function latestMinute(ticks){
    const date=new Date(Date.now()-75000).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'});
    const day=date.slice(0,10),end=ticks.findLast(t=>t<=date.slice(11,16));
    return end&&new Date(day+'T00:00:00Z').getUTCDay()%6!==0?{day,end}:null;
  }
  const nullable=v=>v===null||num(v),label=v=>typeof v==='string'&&v.length>0&&v.length<=80;
  const near=(x,y)=>num(x)&&num(y)&&Math.abs(x-y)<.000002;
  function checkBaskets(rows,funds){
    for(const [g,a] of Object.entries(rows)){
      if(Object.hasOwn(funds,g))continue;
      const members=Object.keys(funds).filter(k=>g==='all'||g==='g:'+funds[k][0]);
      if(!members.length||!a.every((v,i)=>near(v,total(members.map(k=>rows[k]?.[i]??NaN)))))throw Error('篮子与逐只分钟不符');
    }
  }
  function checkDesk(d){
    const s=d?.summary,n=s?.times?.length,ticks=window.ETFBoards.tradingMinutes;
    if(d?.v!==1||s?.mode!=='live'||s.v!==1||!/^\d{4}-\d\d-\d\d$/.test(s.day)||!n||n>ticks.length||
      !vec(s.times,n,(t,i)=>t===ticks[i])||!vec(s.amount,n,pos)||!vec(s.pct,n,num)||!(s.mean===null||vec(s.mean,n,pos))||
      Date.parse(s.day+'T'+last(s.times)+':00+08:00')>Date.now()||!/^[0-9a-f]{20}$/.test(d.ref))throw Error('无效分钟');
    const funds=Object.entries(d.funds),idx=Object.entries(d.indices),r=d.ranking;
    if(typeof d.full!=='boolean'||funds.length!==20||!funds.every(([k,a])=>code(k)&&a.length===2&&label(a[0])&&vec(a[1],n,v=>!d.full&&v===null||pos(v)))||
      !d.groups||!Object.values(d.groups).every(a=>vec(a,n,pos))||!vec(d.groups.all,n,(v,i)=>Math.abs(v-s.amount[i])<.000002)||
      !idx.length||!idx.every(([k,a])=>code(k)&&a.length===2&&label(a[0])&&vec(a[1],n,nullable))||
      !vec(d.indices['000852.SH']?.[1],n,(v,i)=>v===s.pct[i])||
      !r||r.day!==s.day||r.time!==last(s.times)||!vec(r.rows,20,row=>{
        const a=d.funds[row.code]?.[1];return a&&label(row.name)&&pos(row.total)&&pos(row.last)&&nullable(row.pct)&&vec(row.history,3,v=>v===null||pos(v))&&vec(row.bins,Math.ceil(n/5),pos)&&Math.abs(total(row.bins)-row.total)<.00004&&
          (!d.full||Math.abs(total(a)-row.total)<.00001&&row.bins.every((v,i)=>near(v,total(a.slice(i*5,i*5+5)))))&&near(last(a),row.last);
      })||new Set(r.rows.map(x=>x.code)).size!==20||Math.abs(total(r.rows.map(x=>x.total))-total(s.amount))>.00015||Math.abs(total(r.rows.map(x=>x.last))-last(s.amount))>.00002)throw Error('分钟未对平');
    if(d.full)checkBaskets({...d.groups,...Object.fromEntries(funds.map(([k,a])=>[k,a[1]]))},d.funds);
    return d;
  }
  function checkRef(ref,d){
    const n=ETFBoards.tradingMinutes.length;
    if(ref?.day!==d.summary.day||!(ref.mean===null||vec(ref.mean,n,pos))||!ref.history||Object.keys(ref.history).length>2||
      !Object.entries(ref.history).every(([day,rows])=>/^\d{4}-\d\d-\d\d$/.test(day)&&day<ref.day&&Object.entries(rows).every(([k,a])=>(Object.hasOwn(d.funds,k)||Object.hasOwn(d.groups,k))&&vec(a,n,v=>v===null||pos(v)))))throw Error('历史参照不符');
    if(d.full)for(const rows of Object.values(ref.history))checkBaskets(rows,d.funds);
    return ref;
  }
  const sameFunds=(a,b)=>Object.entries(a.funds).every(([k,[g]])=>b.funds[k]?.[0]===g);
  function historyRows(d,day,rows,close){
    // Old relay slots are immutable. Only fill from the matching verified close, never from a different roster.
    if(d.full||!close||!sameFunds(d,close.desk)||close.desk.summary.day>=d.summary.day)return rows;
    const source=day===close.desk.summary.day
      ?Object.fromEntries(Object.entries(close.desk.funds).map(([k,a])=>[k,a[1]]))
      :close.reference.history[day];
    const codes=Object.keys(d.funds);
    if(!source||!codes.every(k=>source[k]?.every(pos)&&(!rows[k]||rows[k].every((x,i)=>x===null||near(x,source[k][i])))))return rows;
    for(const [g,a] of Object.entries(rows)){
      if(Object.hasOwn(d.funds,g))continue;
      const members=codes.filter(k=>g==='all'||g==='g:'+d.funds[k][0]);
      if(!members.length||!a.every((v,i)=>v===null||near(v,total(members.map(k=>source[k][i])))))return rows;
    }
    return source;
  }
  function preferDesk(current,next,src,source){
    if(current===next)return true;
    if(!sameFunds(current,next)||!current.summary.amount.every((x,i)=>near(x,next.summary.amount[i])))return false;
    if(current.full&&!next.full)return false;
    if(!Object.entries(current.funds).every(([k,a])=>a[1].every((x,i)=>x===null||near(x,next.funds[k][1][i]))))return false;
    if(!current.full&&next.full)return true;
    return src===source||source===(next.full?'随站收盘快照':'分钟中继');
  }
  let saved;
  function closingSnapshot(){
    if(!saved)saved=new Promise((yes,no)=>{const s=document.createElement('script');s.src=closeSrc;
      s.onload=()=>{s.remove();yes(window.ETF_MINUTE_CLOSE)};s.onerror=()=>{s.remove();saved=null;no(Error('无随站快照'))};document.head.append(s)});
    return saved;
  }
  (window.flowTapeInputs??={}).minute={base,checkDesk,checkRef};
  window.mountMinuteDesk=({root,head,plot,axis,dateAxis,bar,line,minuteEvidence,minuteRanking,fmt,sg})=>{
    const ticks=ETFBoards.tradingMinutes;
    head('ETF盘中分时','重点 ETF 二级市场成交额 · 北京时间 · 非资金净流入',
      '<button type="button" id="relay-check">立即刷新</button><button type="button" id="relay-pause" aria-pressed="false">暂停自动刷新</button>');
    const tools=document.createElement('div');tools.className='minute-filters';
    tools.innerHTML='<label>ETF 样本 <select id="minute-sample"></select></label><label>叠加指数 <select id="minute-index"></select></label><div class="minute-measures" aria-label="成交口径"><button type="button" aria-pressed="true">分钟成交</button><button type="button" aria-pressed="false">累计成交</button></div><label><input type="checkbox" checked> 前两日同期</label><a class="evidence-more" href="index.html?minuteView=close#minute">查看已核验收盘回放</a>';
    root.append(tools);
    const [basket,index]=tools.querySelectorAll('select'),[min,acc]=tools.querySelectorAll('button'),compare=tools.querySelector('input');
    const stamp=document.createElement('p');stamp.className='reader-note';stamp.setAttribute('role','status');root.append(stamp);
    const stats=document.createElement('dl');stats.className='fund-readouts minute-stats';root.append(stats);
    for(const name of ['所选样本累计成交','最近一分钟成交','指数较昨收','20只累计较同刻均值']){const box=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=name;dd.textContent='—';box.append(dt,dd);stats.append(box)}
    const fields=stats.querySelectorAll('dd');
    const first=plot('所选样本分钟成交与指数','待核验',{xAxis:dateAxis(ticks),yAxis:[axis('亿元'),{...axis('较昨收 %',true),splitLine:{show:false}}],series:[]},' ',330);
    const second=plot('20只 ETF 当日分钟累计成交额','全样本',{xAxis:dateAxis(ticks),yAxis:axis('亿元'),series:[]},' ',300);
    const pulse=document.createElement('section');root.append(pulse);
    const ranks=minuteRanking(),check=root.querySelector('#relay-check'),pause=root.querySelector('#relay-pause');
    let desk=null,ref=null,close=null,key='',referenceKey='',cumulative=false,paused=false,closed=false,busy=null,src='',notice='';
    const siteStamp=document.getElementById('stamp'),previousStamp=siteStamp.textContent;
    siteStamp.textContent='正在核验分时时点';
    const meta=(chart,s,note)=>{const panel=chart.getDom().parentElement;panel.querySelector('.pill').textContent=s;panel.querySelector('.note').textContent=note};
    function status(){
      if(!desk){stamp.textContent=notice||'正在读取最近一次已核验分钟…';return}
      const s=desk.summary,end=last(s.times),now=clock(),hm=now.slice(11,16);
      const stage=s.day<now.slice(0,10)?'历史快照':end==='15:00'?'已收盘':end==='11:30'&&hm<'13:01'?'午休':Date.now()-Date.parse(s.day+'T'+end+':00+08:00')>240000?'数据滞后':'盘中';
      const [idx,curve]=desk.indices[index.value],at=curve.findLastIndex(num);
      const limit=at<0?idx+' 暂无报价':at<curve.length-1?idx+' 截至 '+s.times[at]:'';
      stamp.textContent=[stage+' · '+key,src,s.times.length+' 个时点',limit,notice].filter(Boolean).join(' · ');
      siteStamp.textContent='分时截至 '+key;
    }
    function choices(d){
      const b=basket.value,idx=index.value,rows=d.ranking.rows.slice().sort((a,b)=>a.code.localeCompare(b.code));
      basket.replaceChildren(new Option('全部重点 ETF · 20 只','all'));
      const gg=document.createElement('optgroup'),ff=document.createElement('optgroup');gg.label='指数篮子';ff.label='单只 ETF';
      const groups={};for(const [g] of Object.values(d.funds))groups[g]=(groups[g]||0)+1;
      for(const [g,n] of Object.entries(groups))gg.append(new Option(g+' · '+n+' 只','g:'+g));
      for(const r of rows)ff.append(new Option(r.name+' · '+r.code,r.code));basket.append(gg,ff);
      index.replaceChildren(...Object.entries(d.indices).map(([k,[n]])=>new Option(n,k)));
      basket.value=[...basket.options].some(o=>o.value===b)?b:'all';index.value=Object.hasOwn(d.indices,idx)?idx:'000852.SH';
    }
    function draw(){
      if(!desk)return;const s=desk.summary,n=s.times.length,k=index.value,g=basket.value,universe=Object.keys(desk.funds);
      const picked=universe.filter(c=>g==='all'||g===c||g==='g:'+desk.funds[c][0]),all=g==='all',name=desk.indices[k][0];
      const fromRows=(vals,i)=>vals.every(a=>num(a?.[i]))?total(vals.map(a=>a[i])):null;
      const amounts=all?s.amount:desk.groups[g]||desk.funds[g]?.[1]||s.times.map((_,i)=>fromRows(picked.map(c=>desk.funds[c][1]),i)),prices=desk.indices[k][1],running=cum(amounts),whole=cum(s.amount),mean=ref?.mean||s.mean;
      if(running.includes(null)){
        let anchor=total(desk.ranking.rows.filter(r=>picked.includes(r.code)).map(r=>r.total));
        for(let i=n-1;i>=0&&num(anchor);i--){running[i]=anchor;anchor=num(amounts[i])?anchor-amounts[i]:null}
      }
      const base=mean?.[n-1],weight=base>0?100*(last(whole)/base-1):null,ws=ETFBoards.minuteLens(s.times,amounts,prices),tag=basket.selectedOptions[0].text;
      [fmt(last(running))+' 亿',fmt(last(amounts))+' 亿',num(last(prices))?sg(last(prices))+'%':'—',num(weight)?sg(weight)+'%':'—'].forEach((v,i)=>fields[i].textContent=v);
      const ss=[cumulative?line('累计成交额',running,'#4f69c2'):{...bar('分钟成交额',amounts,'#4f69c2'),markArea:ETFBoards.windowMarks(ws)},line(name+'较昨收',prices,'#ce5834',{yAxisIndex:1})],notes=[];
      if(compare.checked){
        for(const [day,original] of Object.entries(ref?.history||{}).sort()){
          const rows=historyRows(desk,day,original,close);
          const a=rows[g]?.slice(0,n)||s.times.map((_,i)=>fromRows(picked.map(c=>rows[c]),i));
          const values=cumulative?cum(a):a,valid=values.filter(num).length;
          notes.push(day.slice(5)+'：'+valid+'/'+n+' 个时点'+(rows!==original?'（收盘核对）':'')+(cumulative&&valid&&valid<n?'，累计至 '+s.times[valid-1]:''));
          if(!valid)continue;
          ss.push(line(day.slice(5)+' 同期',values,ss.length===2?'#8776a6':'#397e8a',{lineStyle:{width:1.4,type:'dashed'}}));
        }
        if(!notes.length)notes.push('尚无同篮子历史记录');
      }
      first.setOption({series:ss},{replaceMerge:['series']});
      meta(first,tag+' · '+name,minuteEvidence(s.times,amounts,prices,ws)+(amounts.some(v=>v===null)?' 所选范围仅显示已有披露可核对的分钟，缺段不补零。':'')+(notes.length?' 同期覆盖 '+notes.join('；')+'。':''));
      const curves=[line('当日累计',whole,'#d7732c')];if(mean)curves.push(line('近20日同刻均值',mean,'#344962',{lineStyle:{type:'dashed',width:2}}));
      second.setOption({series:curves},{replaceMerge:['series']});
      meta(second,s.day+' · 固定20只','截至 '+last(s.times)+'，20只累计 '+fmt(last(whole))+' 亿元。'+(num(base)?'同刻均值 '+fmt(base)+' 亿元，差额 '+sg(last(whole)-base)+' 亿元。':'未取得完整20日同刻基准，不作估算。'));
      window.etfPulse?.render(pulse,s.times,s.amount,mean);
      ranks.show(desk.ranking,s,all?null:picked);
      min.setAttribute('aria-pressed',String(!cumulative));acc.setAttribute('aria-pressed',String(cumulative));status();
    }
    function accept(d,r,source){
      checkDesk(d);if(r)checkRef(r,d);const next=d.summary.day+' '+last(d.summary.times);
      if(closed)return;
      if(source==='随站收盘快照'&&d.full&&r&&last(d.summary.times)==='15:00'){
        close={desk:d,reference:r};
        if(next<key){draw();return}
      }
      if(next<key||(next===key&&!preferDesk(desk,d,src,source)))return;
      if(key!==next||src!==source||desk!==d){
        if(referenceKey!==d.ref){ref=null;referenceKey=d.ref}
        desk=d;key=next;src=source;choices(d);
      }
      if(r)ref=r;draw();
    }
    async function get(url,signal){const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal});if(!r.ok)throw Error('读取失败');return r.json()}
    // During the transition an older sender only has immutable totals and rankings.
    // Join by exact minute and code. The other six indices never inherit a stale price.
    async function extend(d,end,signal){
      const s=d.summary,day=s.day,tail=ticks.slice(s.times.length,ticks.indexOf(end)+1);
      if(!tail.length||tail.length>6||d.full)return d;
      const summary=await get(slot('slots',day,end),signal);
      const ranks=await Promise.all(tail.map(t=>get(slot('ranks',day,t),signal)));
      if(summary.day!==day||last(summary.times)!==end||s.amount.some((v,i)=>v!==summary.amount[i]||s.pct[i]!==summary.pct[i]))throw Error('分钟不连续');
      const next=structuredClone(d);
      next.summary=summary;next.ranking=last(ranks);
      for(const [i,r] of ranks.entries()){
        const values=new Map(r.rows.map(row=>[row.code,row.last]));
        if(r.day!==day||r.time!==tail[i]||values.size!==20||r.rows.length!==20||
          !r.rows.every(row=>next.funds[row.code]&&pos(row.last))||
          Math.abs(total([...values.values()])-summary.amount[s.times.length+i])>.00002)throw Error('排名时点或金额不符');
        for(const [k,a] of Object.entries(next.funds))a[1].push(values.get(k));
        for(const [key,series] of Object.entries(next.groups)){
          series.push(key==='all'?summary.amount[s.times.length+i]:
            total(Object.entries(next.funds).filter(([,a])=>'g:'+a[0]===key).map(([k])=>values.get(k))));
        }
        for(const [k,a] of Object.entries(next.indices))a[1].push(k==='000852.SH'?summary.pct[s.times.length+i]:null);
      }
      return checkDesk(next);
    }
    async function latest(signal){
      const when=latestMinute(ticks);
      if(when){
        try{
          const d=checkDesk(await get(slot('desks',when.day,when.end),signal));
          if(d.summary.day===when.day&&last(d.summary.times)===when.end)return d;
        }catch(e){if(signal.aborted)throw e}
      }
      const d=checkDesk(await get(base+'desk.json',signal));
      if(when&&d.summary.day===when.day&&last(d.summary.times)<when.end){
        const baseDesk=desk&&desk.summary.day===when.day&&desk.summary.times.length>d.summary.times.length?desk:d;
        const i=ticks.indexOf(when.end);
        for(const end of [when.end,ticks[i-1]]){
          if(!end||last(baseDesk.summary.times)>=end)break;
          try{return await extend(baseDesk,end,signal)}catch(e){if(signal.aborted)throw e}
        }
      }
      return d;
    }
    async function poll(){
      if(closed||busy||document.hidden)return;const ctl=new AbortController();busy=ctl;check.disabled=true;
      const timer=setTimeout(()=>ctl.abort(),14000);
      try{
        const d=await latest(ctl.signal);if(closed)return;
        notice='';accept(d,null,'分钟中继');
        if(d.ref===referenceKey&&!ref){const r=await get(base+'refs/'+d.ref+'.json',ctl.signal);if(!closed)accept(d,r,'分钟中继')}
        if(!closed){notice='核对于 '+clock().slice(11,19);status()}
      }catch{if(!closed){notice=desk?'未取得更新，保留已核验数据':'分钟中继暂不可用，等待收盘快照';status()}}
      finally{clearTimeout(timer);busy=null;check.disabled=false}
    }
    basket.onchange=index.onchange=compare.onchange=draw;min.onclick=()=>{cumulative=false;draw()};acc.onclick=()=>{cumulative=true;draw()};
    check.onclick=poll;pause.onclick=()=>{paused=!paused;pause.setAttribute('aria-pressed',String(paused));pause.textContent=paused?'恢复自动刷新':'暂停自动刷新';if(!paused)poll()};
    status();closingSnapshot().then(p=>{if(p&&!closed)accept(p.desk,p.reference,'随站收盘快照')}).catch(()=>{if(!closed&&!desk){notice='随站快照暂不可用';status()}});
    const auto=()=>{if(!paused)poll()};if(location.protocol!=='file:'||location.search.includes('minuteTrial=live'))poll();
    // Poll just after the collector's usual :05 to :15 delivery, not at page-load phase.
    let id;
    function schedule(){
      id=setTimeout(()=>{auto();schedule()},60000-(Date.now()+40000)%60000);
    }
    schedule();document.addEventListener('visibilitychange',auto);
    return ()=>{closed=true;busy?.abort();clearTimeout(id);document.removeEventListener('visibilitychange',auto);siteStamp.textContent=previousStamp};
  };
})();
