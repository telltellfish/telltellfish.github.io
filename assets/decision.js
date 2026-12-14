(() => {
  const host = document.getElementById('decision'), rows = window.FUPAN_RESEARCH || {};
  const finite = Number.isFinite, sign = (x, unit='%', digits=2) => finite(x) ?
    (x>0?'+':'')+x.toFixed(digits)+unit : '未覆盖';
  const safe = x => String(x ?? '未覆盖').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const delta = (a,b) => finite(a)&&finite(b)?a-b:null;
  function cell(label,value,other){
    const shade=s=>String(s).match(/(^| )\+\d/)?'rise':String(s).match(/(^| )-\d/)?'fall':'';
    return `<div><small>${label}</small><b class="${shade(value)}">${safe(value)}</b><span class="${shade(other)}">${safe(other)}</span></div>`;
  }

  function study(key,r){
    const box=document.getElementById('review-study');
    const peers=r.peers||[],choices=r.checks||[],samples=(r.counts||[]).map(([pass,valid,missing],i)=>
      `<div><small>${i?'事前留档':'历史规则回看'}</small><b>${valid?pass+' / '+valid+' 次满足':'暂无到期有效记录'}</b><small>${missing} 次缺数据，不计分母</small></div>`).join('');
    const table=(labels,body)=>`<div class="study-table"><table><thead><tr>${labels.map(k=>'<th>'+k+'</th>').join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
    const pct=v=>finite(v)?`<b class="${v>0?'rise':v<0?'fall':''}">${sign(v)}</b>`:'未到期或缺值';
    const mark=r.board&&finite(r.rel)?'本日观察：'+safe(r.board)+' · 待下一交易日验证':'本日无可量化行业条件';
    const intervals=[1,5,20].map((h,i)=>{
      const values=peers.map(p=>p[i+4]).filter(finite).sort((a,b)=>a-b);
      const n=values.length,mid=n?(values[(n-1)>>1]+values[n>>1])/2:null;
      return `<div><small>后 ${h} 日 · 有效 ${n} / ${peers.length}</small>
        <b>${n?'中位数 '+sign(mid):'暂无结果'}</b>
        <small>${n>=5?'全 A 上涨比例 '+(100*values.filter(v=>v>0).length/n).toFixed(2)+'%':'不足 5 例，不列比例'}</small></div>`;
    }).join('');
    const trail=choices.slice().reverse().map(([start,end,name,relative,up,down,hit,live])=>
      `<tr><th>${safe(name)}</th><td>${start.slice(5)} → ${end.slice(5)}</td><td>${sign(relative,'')}</td>
      <td>${finite(up)&&finite(down)?up+' / '+down:'未覆盖'}</td><td>${hit==null?'缺数据':hit?'满足':'未满足'}</td>
      <td>${live?'事前':'回看'}</td></tr>`).join('');
    const content=peers.length?`<div class="summary-strip">${intervals}</div>`+
      table(['相似日','温度','上涨占比','距离','后 1 日','后 5 日','后 20 日'],peers.map(([date,t,width,gap,...ret])=>
        `<tr><th><a href="?date=${date.replaceAll('.','-')}#review-study">${date}</a></th><td>${t}</td><td>${width.toFixed(2)}%</td><td>${gap.toFixed(2)}</td>${ret.map(v=>'<td>'+pct(v)+'</td>').join('')}</tr>`).join('')):
      `<p>${r.eligible?'所选日之前暂无满足距离条件的样本。':'模型版本、当日生成时间或因子记录不满足回看要求，不作类比。'}</p>`;
    box.innerHTML=`<h2>历史验证 <small>截至 ${key}</small></h2><h3>次日观察兑现情况</h3>
      <p>${mark}。判据：代表板块跑赢同花顺全 A，且上涨家数多于下跌家数。历史规则回看不等于事前预测。</p>
      <div class="summary-strip">${samples}</div>
      ${trail?table(['代表板块','观察 → 验证','相对全 A（百分点）','涨 / 跌','结果','记录'],trail):''}
      <h3>相似交易日 · 同花顺全 A 后续表现</h3>
      <p>${finite(r.rank)?'温度高于或等于同版前 '+r.pool+' 个有效交易日中 '+r.rank.toFixed(2)+'% 的记录。':''}${peers.length?'相似日 '+peers.length+' 个。':''}</p>${content}
      <small>只用此前 250 个交易日内同版、当日留档且因子日期合规的记录。按温度分差与上涨占比百分点差的欧氏距离，取 25 以内最近 10 例。以相似日收盘为基准，未到期不计；区间可能重叠，不是独立试验或交易收益。</small>`;
  }
  document.addEventListener('review:day', ({detail:{key,data}})=>{
    const r=rows[key];
    if(!r){host.replaceChildren();document.getElementById('review-study').replaceChildren();return}
    study(key,r);
    const prev={...rows[r.priorDay],board:null,...r.yesterday}, prior=rows[r.fiveAgo]||{};
    const step=prev.model===r.model?delta(r.score,prev.score):null;
    const dw=delta(r.width,prev.width);
    const five=prior.model===r.model?delta(r.score,prior.score):null;
    const mood=(data.sentimentV2?.displayAsPrimary?data.sentimentV2:data).mood||'';
    const path=/下探后修复|盘中回升/.test(data.summary)?'盘中回升':/靠近日内低位/.test(data.summary)?'收盘接近日内低点':mood;
    const direction=step===null?'暂无同版前日对照':step===0?'温度与前日持平':'较前日'+(step>0?'升温':'降温')+' '+Math.abs(step)+' 分';
    const check=prev.board?prev.board+' '+sign(prev.change)+' → '+sign(r.observed)+
      (finite(r.observed)&&finite(prev.change)?'，'+(r.observed===0?'收平':r.observed>0?(prev.change>0?'延续上涨':'转涨'):(prev.change<0?'延续下跌':'转跌')):'，未判定'):'无可对照的代表板块';
    const watch=r.board&&finite(r.rel)?r.board+'相对全 A '+sign(r.rel,' 个百分点')+'。观察下一交易日能否跑赢全 A、板块上涨家数能否超过下跌家数。':data.observation;
    const leverage=data.sentimentV2?.funddb?.proxyDetail?.ifindFactorDetail?.usedFactors?.find(f=>f.key==='leverage');
    host.innerHTML=`<div class="verdict"><div><small>收盘判断 · ${key}</small>
      <h2>${safe(path)}，${safe(direction)}</h2>
      <p>${safe(finite(dw)?'上涨占比从 '+prev.width.toFixed(2)+'% 变为 '+r.width.toFixed(2)+'%。':'')}${safe(data.miniGauges?.[2]?.desc||'')}</p></div>
      <aside><small>下一交易日验证</small><p>${safe(watch||'暂无观察条件')}</p></aside></div>
      <div class="review-numbers">${cell('收盘温度',r.score+' 分 · '+mood,finite(five)?'较五日前 '+sign(five,' 分',0):'同版历史不足')}
      ${cell('上涨占比',finite(r.width)?r.width.toFixed(2)+'%':null,finite(dw)?'较前日 '+sign(dw,' 个百分点'):'不含平盘')}
      ${cell('涨跌幅中位数',r.median,'前日 '+(prev.median||'未覆盖'))}
      ${cell('涨停 / 跌停',r.limits,'前日 '+(prev.limits||'未覆盖'))}</div>
      <div class="checkline"><strong>昨日代表板块回看</strong><span>${safe(check)}</span>
      <small>${leverage?.dateUsed?'温度中的融资因子：'+safe(leverage.dateUsed):'融资因子日期未记录'}</small></div>`;
    if(r.drivers?.length){
      const drivers=r.drivers.map(([name,score])=>`<span>${safe(name)} <b class="${score>0?'rise':score<0?'fall':''}">${sign(score,'')}</b></span>`);
      host.insertAdjacentHTML('beforeend',`<div class="drivers"><strong>原始分变化</strong>${drivers.join('')}<a href="#review-study">历史验证 →</a><small>按原权重拆分，未计分值映射和盘面修正。</small></div>`);
    }
  });
})();
