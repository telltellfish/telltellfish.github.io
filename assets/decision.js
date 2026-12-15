(() => {
  const host = document.getElementById('decision'), rows = window.FUPAN_RESEARCH || {};
  const finite = Number.isFinite, sign = (x, unit='%', digits=2) => finite(x) ?
    (x>0?'+':'')+x.toFixed(digits)+unit : '未覆盖';
  const safe = x => String(x ?? '未覆盖').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const delta = (a,b) => finite(a)&&finite(b)?a-b:null;
  const dial = document.querySelector('.large-gauge');
  let lastScore;
  function installDial(score,previous){
    host.querySelector('.dial-slot').prepend(dial);
    const from=lastScore??previous, pointer=dial.querySelector('.gauge-pointer');
    pointer.getAnimations().forEach(a=>a.cancel());
    if(finite(from)&&finite(score)&&from!==score&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      pointer.animate([{transform:'rotate('+((from-score)*1.8)+'deg)'},{transform:'rotate(0deg)'}],
        {duration:550,easing:'cubic-bezier(.2,.7,.2,1)'});
    }
    lastScore=score;
  }
  const shade=v=>v>0?'rise':v<0?'fall':'';
  function cell(label,value,other,tone=''){
    return `<div><small>${label}</small><b class="${tone}">${safe(value)}</b><span>${safe(other)}</span></div>`;
  }
  function breadth(market,width){
    const [a,b]=(market['个股宽度']?.value||'').replaceAll(',','').split('/').map(Number);
    if(!finite(width)||!finite(a)||!finite(b)||a+b===0)return '';
    return `<div class="breadth"><div><b>上涨 <strong>${a.toLocaleString('zh-CN')}</strong> 家</b>
      <small>涨跌家数对比</small><b>下跌 <strong>${b.toLocaleString('zh-CN')}</strong> 家</b></div>
      <div class="breadth-line"><i style="flex:${a}"></i><i style="flex:${b}"></i></div></div>`;
  }
  function boardStats(data){
    const count=data.marketReview?.poolSize;
    document.querySelectorAll('.block-grid .block-card').forEach((card,i)=>{
      const item=data.blocks?.[i],v=item?.evidence;
      const body=card.querySelector('.block-note');
      if(!body||!v||!finite(count)||!finite(v.amountShare)||!finite(v.boardChange)||!finite(v.relativeChange))return;
      const width=finite(v.breadth)&&v.breadth>=0&&v.breadth<=1?v.breadth*100:null;
      const coverage=Array.isArray(item.stockCodes)?' · '+item.stockCodes.length+' 只':'';
      const share=(v.amountShare*100).toFixed(2);
      body.innerHTML=`<div class="board-return">
        <span>${safe(v.board)} <b class="${shade(v.boardChange)}">${sign(v.boardChange)}</b></span>
        <span>较全 A <strong class="${shade(v.relativeChange)}">${sign(v.relativeChange,'')}</strong> 个百分点</span>
      </div>
      <div class="board-breadth">板块上涨占比 <b>${finite(width)?width.toFixed(2)+'%':'未覆盖'}</b>
      ${finite(width)?`<span class="breadth-track"><i style="width:${width}%"></i></span>`:''}</div>
      <div class="board-tail"><span>成交前${count} 占 ${share}%${coverage}</span>
      <span>${finite(v.coreMedian)?`核心股中位数 <b class="${shade(v.coreMedian)}">${sign(v.coreMedian)}</b>`:'未达到主线确认条件'}</span></div>`;
    });
  }

  const validPair=(up,down)=>finite(up)&&finite(down)&&up+down>0;
  function outcome(row){
    const [,,,margin,up,down,pass,, ,change,ref]=row;
    const faster=finite(change)&&finite(ref)?change>ref:finite(margin)?margin>0:null;
    const wider=validPair(up,down)?up>down:null;
    const why=pass==null?"数据不全":pass?"两项通过":!faster&&!wider?"两项均未通过":!faster?"未跑赢全 A":"上涨家数未占优";
    return {faster,wider,why};
  }
  const state=v=>v===null?"尚缺数据":v?"通过":"未通过";
  const color=v=>v===null?"":v?"test-pass":"test-miss";
  function reviewPair(row){
    const [start,end,name,margin,up,down,hit,live,,change,ref,rel]=row;
    const {faster,wider,why}=outcome(row);
    const dialog=document.createElement("dialog");
    dialog.className="pair-review";
    dialog.setAttribute("aria-labelledby","pair-title");
    const target=(d,anchor)=>"?date="+d.replaceAll(".","-")+"#review-"+anchor;
    dialog.innerHTML=`<form method="dialog"><button aria-label="关闭回看" title="关闭">×</button></form>
      <small>${live?"事前留档 · 收盘时已记录":"历史回看 · 用当日存档按同一规则复算，不是当时发出的预测"}</small>
      <h2 id="pair-title">${safe(name)} · ${why}</h2>
      <p><b>${start} 观察</b>　当日首个有可比数据的代表板块为 ${safe(name)}，相对全 A ${sign(rel," 个百分点")}。观察下一交易日能否同时跑赢全 A、涨多跌少。</p>
      <p><b>${end} 验证</b></p>
      <div class="test-pair"><b class="${color(faster)}">强度 · ${state(faster)}</b>
       <span>板块 ${sign(change)}，全 A ${sign(ref)}。${finite(margin)?"相差 "+sign(margin," 个百分点")+"。":""}</span></div>
      <div class="test-pair"><b class="${color(wider)}">宽度 · ${state(wider)}</b>
       <span>${validPair(up,down)?`上涨 ${up} 家，下跌 ${down} 家。平盘不参与比较。`:"未取得有效涨跌家数。"}</span></div>
      <footer><a href="${target(start,"observe")}">打开观察日复盘</a><a href="${target(end,"study")}">打开验证日复盘</a></footer>`;
    dialog.addEventListener("close",()=>dialog.remove(),{once:true});
    dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close()});
    dialog.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>dialog.close()));
    document.body.append(dialog);
    dialog.showModal();
  }
  function study(key,r){
    const box=document.getElementById('review-study');
    const peers=r.peers||[],choices=(r.verification||r.checks||[]).slice().reverse(),samples=(r.counts||[]).map(([pass,valid,missing],i)=>
      `<div><small>${i?'事前留档':'历史规则回看'}</small><b>${valid?pass+' / '+valid+' 次通过':'暂无到期有效记录'}</b><small>${missing} 次缺数据，不计分母</small></div>`).join('');
    const table=(labels,body)=>`<div class="study-table"><table><thead><tr>${labels.map(k=>'<th>'+k+'</th>').join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
    const pct=v=>finite(v)?`<b class="${v>0?'rise':v<0?'fall':''}">${sign(v)}</b>`:'未到期或缺值';
    const mark=r.board&&finite(r.rel)?'本日观察：'+safe(r.board)+' · 待下一交易日验证':'本日无可量化板块条件';
    const intervals=[1,5,20].map((h,i)=>{
      const values=peers.map(p=>p[i+4]).filter(finite).sort((a,b)=>a-b);
      const n=values.length,mid=n?(values[(n-1)>>1]+values[n>>1])/2:null;
      return `<div><small>后 ${h} 日 · 有效 ${n} / ${peers.length}</small>
        <b>${n?'中位数 '+sign(mid):'暂无结果'}</b>
        <small>${n>=5?'全 A 上涨比例 '+(100*values.filter(v=>v>0).length/n).toFixed(2)+'%':'不足 5 例，不列比例'}</small></div>`;
    }).join('');
    const trail=choices.map((row,i)=>{
      const [start,end,name,margin,up,down,hit,live]=row;
      const {faster,wider,why}=outcome(row);
      return `<tr data-verdict="${hit===null?'missing':hit?'yes':'no'}">
       <th>${safe(name)}</th><td>${start.slice(5)} → ${end.slice(5)}</td>
       <td class="${color(faster)}">${sign(margin,"")} · ${state(faster)}</td>
       <td class="${color(wider)}">${validPair(up,down)?up+" / "+down+" · "+state(wider):"缺数据"}</td>
       <td class="${color(hit)}">${why}</td>
       <td>${live?"事前留档":"历史复算"}　<button type="button" data-recall="${i}">回看详情</button></td></tr>`;
    }).join("");
    const content=peers.length?`<div class="summary-strip">${intervals}</div>`+
      table(['相似日','温度','上涨占比','距离','后 1 日','后 5 日','后 20 日'],peers.map(([date,t,width,gap,...ret])=>
        `<tr><th><a href="?date=${date.replaceAll('.','-')}#review-study">${date}</a></th><td>${t}</td><td>${width.toFixed(2)}%</td><td>${gap.toFixed(2)}</td>${ret.map(v=>'<td>'+pct(v)+'</td>').join('')}</tr>`).join('')):
      `<p>${r.eligible?'所选日之前暂无满足距离条件的样本。':'模型版本、当日生成时间或因子记录不满足回看要求，不作类比。'}</p>`;
    box.innerHTML=`<h2>历史验证 <small>截至 ${key}</small></h2><h3>次日观察兑现情况</h3>
      <p>${mark}。</p><p><b>两项同时通过才算兑现：</b>① 下一交易日板块涨幅高于同花顺全 A；② 板块内上涨家数多于下跌家数。持平不通过，缺数据不计。</p>
      <div class="summary-strip">${samples}</div>
      ${trail?`<div class="verify-filters" role="group" aria-label="验证结果筛选">
        ${[["all","全部"],["yes","两项通过"],["no","未通过"],["missing","缺数据"]].map(([v,t])=>`<button type="button" data-verdict-filter="${v}" aria-pressed="${v==="all"}">${t} ${choices.filter(a=>v==="all"||v===(a[6]===null?"missing":a[6]?"yes":"no")).length}</button>`).join("")}
      </div><div class="verify-rows">${table(['代表板块','观察日 → 验证日','① 相对全 A（百分点）','② 上涨 / 下跌','验证结论','记录与依据'],trail)}</div>`:'<p>暂无同版已到验证日的观察记录。</p>'}
      <h3>相似交易日 · 同花顺全 A 后续表现</h3>
      <p>${finite(r.rank)?'温度高于或等于同版前 '+r.pool+' 个有效交易日中 '+r.rank.toFixed(2)+'% 的记录。':''}${peers.length?'相似日 '+peers.length+' 个。':''}</p>${content}
      <small>只用此前 250 个交易日内同版、当日留档且因子日期合规的记录。按温度分差与上涨占比百分点差的欧氏距离，取 25 以内最近 10 例。以相似日收盘为基准，未到期不计；区间可能重叠，不是独立试验或交易收益。</small>`;
    box.querySelectorAll("[data-recall]").forEach(button=>button.onclick=()=>reviewPair(choices[Number(button.dataset.recall)]));
    const filters=box.querySelectorAll("[data-verdict-filter]");
    filters.forEach(button=>{
      const key=button.dataset.verdictFilter;
      button.disabled=key!=="all"&&!box.querySelector('[data-verdict="'+key+'"]');
      button.onclick=()=>{
        filters.forEach(el=>el.setAttribute("aria-pressed",String(button===el)));
        box.querySelectorAll("[data-verdict]").forEach(el=>el.hidden=key!=="all"&&el.dataset.verdict!==key);
        box.querySelector(".verify-rows .study-table").scrollTop=0;
      };
    });
  }
  document.addEventListener('review:day', ({detail:{key,data}})=>{
    const r=rows[key];
    const audit=document.querySelector('[data-review-audit] summary');
    audit?.querySelectorAll('small').forEach(x=>x.remove());
    if(!r){
      host.replaceChildren(dial);
      document.getElementById('review-study').replaceChildren();
      return;
    }
    study(key,r);
    boardStats(data);
    const prev={...rows[r.priorDay],board:null,...r.yesterday}, prior=rows[r.fiveAgo]||{};
    const step=prev.model===r.model?delta(r.score,prev.score):null;
    const dw=delta(r.width,prev.width);
    const five=prior.model===r.model?delta(r.score,prior.score):null;
    const mood=(data.sentimentV2?.displayAsPrimary?data.sentimentV2:data).mood||'';
    const path=/下探后修复|盘中回升/.test(data.summary)?'盘中回升':/靠近日内低位/.test(data.summary)?'收盘接近日内低点':mood;
    const change=finite(r.observed)&&finite(prev.change)?r.observed===0?'收平':r.observed>0?(prev.change>0?'延续上涨':'转涨'):(prev.change<0?'延续下跌':'转跌'):'未判定';
    const check=prev.board?`<b>${safe(prev.board)}</b> <strong class="${shade(prev.change)}">${sign(prev.change)}</strong>
      <span>→</span> <strong class="${shade(r.observed)}">${sign(r.observed)}</strong> ${change}`:'无可对照的代表板块';
    const watch=r.board&&finite(r.rel)?`<b>${safe(r.board)}</b> 相对全 A <strong class="${shade(r.rel)}">${sign(r.rel,'')}</strong> 个百分点。观察能否跑赢全 A、板块涨多跌少。`:safe(data.observation||'暂无观察条件');
    const leverage=data.sentimentV2?.funddb?.proxyDetail?.ifindFactorDetail?.usedFactors?.find(f=>f.key==='leverage');
    const market=Object.fromEntries((data.marketData||[]).map(v=>[v.label,v]));
    const amount=market['两市成交额'];
    const ratio=String(r.limits||'').split('/').map(v=>v.trim());
    const limits=ratio.length===2?`<div><small>涨停 / 跌停</small><b><em class="rise">${safe(ratio[0])}</em> / <em class="fall">${safe(ratio[1])}</em></b><span>前日 ${safe(prev.limits||'未覆盖')}</span></div>`:cell('涨停 / 跌停',r.limits,'前日 '+(prev.limits||'未覆盖'));
    const state=step===null?'暂无同版前日对照':step===0?'温度与前日持平':`较前日<span class="${shade(step)}">${step>0?'升温':'降温'} ${Math.abs(step)} 分</span>`;
    const tide=data.miniGauges?.[2]?.desc||'';
    const detail=finite(dw)?'上涨占比从 '+prev.width.toFixed(2)+'% '+(dw<0?'降至 ':dw>0?'升至 ':'维持在 ')+r.width.toFixed(2)+'%。':'';
    host.innerHTML=`<div class="pulse-deck">
      <section class="dial-slot"><div class="dial-meta"><span>前日 <b>${finite(step)?prev.score+' 分':'未覆盖'}</b></span><span>近 5 日 <b class="${shade(five)}">${sign(five,' 分',0)}</b></span></div></section>
      <section class="verdict"><div class="pulse-label"><i></i> 收盘判断 <time>${safe(key)}　${safe(data.closeTime||'15:00')}</time></div>
       <h2>${safe(path||'收盘温度')}，${state}</h2>
       <p>${safe(detail)}${safe(tide)}</p>
       ${breadth(market,r.width)}
       <div class="review-numbers">${cell('两市成交额',amount?.value||'未覆盖',amount?.change||'')}
        ${cell('上涨占比',finite(r.width)?r.width.toFixed(2)+'%':null,finite(dw)?'较前日 '+sign(dw,' 个百分点'):'不含平盘')}
        ${cell('涨跌幅中位数',r.median,'前日 '+(prev.median||'未覆盖'),shade(parseFloat(r.median)))}
        ${limits}</div>
      </section>
    </div>
    <div class="insight-strip">
      <div><a href="#review-study">昨日回看</a><p>${check}</p></div>
      <div><a href="#review-observe">次日验证</a><p>${watch}</p></div>
    </div>`;
    installDial(r.score,prev.score);
    // The summary follows the same order as the market and structure sections.
    const anchors=['temperature','temperature','temperature','structure'];
    host.querySelectorAll('.review-numbers>div').forEach((item,i)=>{
      const link=document.createElement('a');
      const id=anchors[i]==='structure' && !data.marketStructure?'temperature':anchors[i];
      link.href='#review-'+id;
      link.title=id==='structure'?'查看涨停接力':'查看行情与历史走势';
      link.append(...item.childNodes);item.append(link);
    });
    if(audit&&leverage?.dateUsed) audit.insertAdjacentHTML('beforeend',`<small>融资因子 ${safe(leverage.dateUsed)}</small>`);
    if(r.drivers?.length){
      const max=Math.max(...r.drivers.map(([,v])=>Math.abs(v)),1);
      const target={'指数表现':'temperature','主线结构':'themes','恐贪风险':'audit',
        '盘面宽度':'temperature','流动性':'leaders'};
      const drivers=r.drivers.map(([name,value])=>{
        const anchor=target[name]||'factors';
        const width=50*Math.abs(value)/max;
        return `<a href="#review-${anchor}" class="source-driver"><span>${safe(name)}</span>
          <b class="${shade(value)}">${sign(value,'')}</b>
          <span class="delta-rail"><i class="${shade(value)}" style="width:${width}%"></i></span></a>`;
      });
      host.insertAdjacentHTML('beforeend',`<section class="drivers"><div><strong>温度变化拆解</strong><small>原始分贡献 · 分</small></div>${drivers.join('')}</section>`);
      const auditPanel=document.querySelector('[data-review-audit]');
      auditPanel.id='review-audit';
      host.querySelector('a[href="#review-audit"]')?.addEventListener('click',()=>{auditPanel.open=true});
      host.querySelector('.drivers').insertAdjacentHTML('beforeend','<small class="weight-hint">各项为加权原始分变化，未计入映射与盘面修正，合计不等于温度变化。</small>');
    }
  });
})();
