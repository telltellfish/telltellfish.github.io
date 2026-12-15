(() => {
  "use strict";
  const byId = id=>document.getElementById(id);
  const escape = text=>String(text??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  const area = byId("limit-insights");
  const list = document.querySelector("[data-leaders-section]");
  const ribbons=document.createElement("div");
  ribbons.className="rank-ribbon";
  list.querySelector(".leader-controls").before(ribbons);
  const listSelect=list.querySelector("[data-leaders-filter]");
  function filter(value, name=""){
    list.querySelector("[data-leaders-reset]").click();
    list.querySelector("[data-leaders-search]").value=name;
    listSelect.value=value;
    listSelect.dispatchEvent(new Event("change"));
    list.querySelector(".leaders-scroll").scrollTop=0;
    byId("review-leaders").scrollIntoView();
  }
  for (const part of [area,ribbons]){
    part.addEventListener("click",event=>{
      const b=event.target.closest("[data-find]");
      if(b)filter(b.dataset.find,b.dataset.symbol);
    });
  }
  function movers(pool,complete) {
    const sortable=pool.filter(x=>Number.isFinite(x.gain));
    const jump=sortable.filter(x=>x.gain>=50).sort((a,b)=>b.gain-a.gain||a.rank-b.rank);
    const fresh=pool.filter(x=>x.entrant);
    const tags=jump.slice(0,5).map(row=>`<button type="button" data-find="" data-symbol="${escape(row.code)}">
      <b>${escape(row.name)}</b><span>${row.previous} → ${row.rank}</span><strong>↑${row.gain.toLocaleString("zh-CN")}</strong></button>`).join("");
    ribbons.innerHTML=`<div class="ranking-head"><strong>排名跃升</strong>
      ${sortable.length?`<button type="button" data-find="jump">前进至少 50 名 · ${jump.length} 只</button>`:""}
      ${fresh.length?`<button type="button" data-find="new">新进前 200 · ${fresh.length} 只</button>`:""}
      <small>${complete?"":"历史节选 · "}可算单日位次变化 ${sortable.length} / ${pool.length} 只</small></div>
      ${tags?`<div class="ranking-items">${tags}</div>`:""}
      <small>按成交额从高到低排名，↑ 表示名次前移。“榜外”仅确认当时不在前 200，缺少可比记录用 —。原因是材料线索，不代表已核实的唯一催化。</small>`;
  }
  function quality(day,pool){
    const figures=window.FUPAN_LAB?.[day]?.board;
    const touched=pool.filter(r=>Number.isFinite(r.state));
    if(!figures&&!touched.length){area.replaceChildren();return}
    let bar="";
    if(figures){
      const [sealed,failed,one,turn,open,conflict,other]=figures;
      const marks=[["一字封板",one,"#234295"],["换手封板",turn,"#4c81de"],["触板未封",open,"#df8129"],["待核",conflict,"#b14b62"],["表外",other,"#a3b3c8"]];
      const total=one+turn;
      bar=`<div class="ranking-head"><strong>当日封板质量</strong><small>分类已核 ${total} / ${sealed} 只封板股，换手板占已核封板股 ${total?(turn*100/total).toFixed(2)+"%":"—"}</small>
        <a href="#review-quality">次日接力验证</a></div>
        <div class="lab-band" aria-hidden="true">${marks.map(([,n,c])=>`<i style="flex:${n};background:${c}"></i>`).join("")}</div>
        <div class="lab-chips">${marks.map(([title,n,c])=>`<span><i style="--mark:${c}"></i>${title}<b>${n}</b></span>`).join("")}</div>
        <small>封板与否以收盘行情为准。待核是原表与行情状态不同，表外是行情已触板但原表未收录。</small>`;
    }
    const rows=touched.map(x=>`<button type="button" class="reason-line" data-find="" data-symbol="${escape(x.code)}">
       <span><b>${escape(x.name)}</b> <small>第 ${x.rank} 名</small></span><b class="${x.state?'board-sealed':'board-open'}">${x.state?'收盘封板':'触板未封'}</b>
       <span>${escape(x.reason||"未取得可归类的原因")}</span></button>`).join("");
    const themes=window.FUPAN_DETAILS?.days[day.replaceAll("-",".")]?.themes||[];
    const groups=themes.length?`<div class="ranking-head"><strong>涨停表 · 高频题材</strong><small>收盘封板 / 触板 · 按材料首个匹配标签归类，不等于板块整体封板率</small></div>
      <div class="topic-grid">${themes.map(([label,[yes,total]])=>`<div><span>${escape(label)}</span><b>${yes} / ${total}</b>
      <i><em style="width:${100*yes/total}%"></em></i></div>`).join("")}</div>`:"";
    area.innerHTML=bar+groups+(rows?`<div class="ranking-head"><strong>成交前排 · 触板原因线索</strong>
      <button data-find="touch" type="button">查看 ${touched.length} 只成交排名</button></div>
      <div class="reason-lines">${rows}</div>`:"");
  }
  // Editorial paraphrases are keyed to the issue, never carried forward to another date.
  const briefs={
    "2026.12.14":{"am":[["指数调样","深市多只指数进入调样生效日，区分成份调整和主动交易。",2],
      ["产业进展","昇腾与算力供应链是盘前跟踪方向，远期增长目标不当作当期订单。",8],
      ["风险线索","晨报将个股收入澄清与量子技术出口限制列为两类不同风险。","6、9"]],
      "pm":[["盘面分化","材料聚焦缩量环境中的机器人、电力和数据中心电源，量子与部分旅游股表现分化。",1],
      ["产业跟踪","把机器人展会预期与量产交付分开看，展会临近不等于新增订单。",6],
      ["纪要观点","讨论 800V 直流供电架构和算力基础设施，落地速度仍属预期。",7]]},
    "2026.12.15":{"am":[["财经日历","本期关注国内月度经济和住宅价格数据，以及美国生产者价格指标。",2],
      ["流动性","材料分别列出买断式逆回购和短期逆回购安排，操作规模不等于净投放。",2],
      ["公司澄清","题材关联与直接业务、持股关系需要分开，晨报收录了有关 DeepSeek 关联的澄清线索。",5],
      ["产业政策","消费税征收环节和税目调整是本期线索，影响需结合具体产品与生效时间。",7]]}
  };
  function paperLink(k,d,title,label){
    return `<a data-fulltext="${k}" data-issue="${d}" href="fupan-reader://open/${k}/${d.replaceAll(".","-")}" rel="noreferrer" aria-label="${label} · ${title} ${d}">${label}</a>`;
  }
  function issue(k,d,meta,others,closeDay) {
    const title=k==="am"?"晨报":"复盘宝典";
    const related=others.map(day=>{
      const label=day===closeDay?"收盘日":"周"+"日一二三四五六"[new Date(day.replaceAll(".","-")).getUTCDay()];
      return `<div class="reading-pair">${paperLink(k,day,title,label+title+" · "+day)}</div>`;
    }).join("");
    if (!meta)return `<figure><h3>${title}</h3><p>所选日期没有对应资料。</p>${related}</figure>`;
    const [pages,topics]=meta, notes=briefs[d]?.[k]||[];
    return `<figure><div class="reading-title"><h3>${title} · ${d}</h3><small>${pages} 页</small>
      ${paperLink(k,d,title,"排版原文")}</div>
      ${notes.map(([label,line,p])=>`<p><strong>${label}</strong>${line} <small>P${p}</small></p>`).join("")}
      <div class="book-chips">${topics.map(([name,ps])=>`<span>${escape(name)} <small>P${ps.slice(0,3).join("、")}</small></span>`).join("")}</div>
      ${related}
      </figure>`;
  }
  function reading(key,latest,items){
    const books=window.FUPAN_DETAILS?.books||{};
    const days=Object.keys(books).filter(d=>/^\d{4}\.\d{2}\.\d{2}$/.test(d)).sort().reverse();
    const previous=items?.map(x=>x.tradeDate.replaceAll("-",".")).filter(d=>d<key).at(-1);
    function column(k){
      const primary=latest?days.find(d=>books[d][k]):key;
      // Include intervening issues, e.g. Sunday's edition, under their actual dates.
      const others=days.filter(d=>d!==primary && books[d][k] &&
        (d===key || (previous && d>previous && d<key) || (latest && d>key)));
      return issue(k,primary,books[primary]?.[k],others,key);
    }
    byId("review-reading").innerHTML=`<div class="lab-head"><h2>晨报与复盘宝典</h2>
     <small>${latest?"最新两期资料按各自日期展示":"按原件日期展示"} · <a href="#review-lab">查看晨报兑现</a></small></div>
     <div class="lab-columns">${column("am")}${column("pm")}</div>
     <p class="lab-foot">摘要与主题页码不代替原文。<span id="reader-state" role="status"></span></p>`;
    readerStatus();
  }
  let edition=null;
  const chooser=document.createElement("input");
  chooser.type="file";
  chooser.accept=".html";
  function readerStatus(message=""){
    const state=byId("reader-state");
    if(!state)return;
    state.textContent=message || (edition?"已载入本机文字，关闭页面后清除。":"排版原文在本机研读版打开。");
    if(edition){
      const clear=document.createElement("button");
      clear.type="button";clear.textContent="清除全文";
      clear.onclick=()=>{edition=null;readerStatus()};
      state.append(clear);
    }else{
      const manual=document.createElement("button");
      manual.type="button";
      manual.textContent="手动载入";
      manual.title="选择本机的《复盘啦·原文研读.html》，只在当前页面读取";
      manual.onclick=()=>loadLocalCopy();
      state.append(manual);
    }
  }
  function showText(kind,day){
    if(!edition[kind]?.[day]){
      readerStatus("本机研读版未包含该期原文。");
      return;
    }
    const dialog=document.createElement("dialog");
    dialog.className="paper-reader";
    dialog.setAttribute("aria-label","本机排版原文");
    dialog.addEventListener("close",()=>dialog.remove(),{once:true});
    document.body.append(dialog);
    try{
      dialog.showModal();
      window.mountPaperReader(dialog,edition,false,kind,day);
    }catch{
      dialog.remove();
      readerStatus("原文版式无法识别，请在本机直接打开研读文件。");
    }
  }
  let lastLink;
  byId("review-reading").addEventListener("click",e=>{
    const link=e.target.closest("[data-fulltext]");
    if(!link)return;
    lastLink=link;
    if(!edition)return;
    e.preventDefault();
    showIssue(link);
  });
  function showIssue(link){
    showText(link.dataset.fulltext==="am"?"晨报":"宝典",link.dataset.issue.replaceAll(".","-"));
  }
  function loadLocalCopy(){
    const link=lastLink?.isConnected?lastLink:byId("review-reading").querySelector("[data-fulltext]");
    chooser.value="";
    chooser.onchange=async()=>{
      const file=chooser.files[0];
      if(!file)return;
      try{
        if(file.size>32*1024*1024)throw Error();
        // Treat the selected HTML as data only. Never execute its scripts or open its paths.
        const raw=await file.text();
        const marker='<script type="application/json" id="fpl-local-v2">';
        const pos=raw.indexOf(marker);
        const end=raw.indexOf("</script>",pos+marker.length);
        if(pos<0||end<0)throw Error();
        const json=JSON.parse(raw.slice(pos+marker.length,end));
        const clean={"晨报":{},"宝典":{}};
        for(const k of Object.keys(clean)){
          for(const [key,x] of Object.entries(json[k])){
            if(!/^\d{4}-\d\d-\d\d$/.test(key)||!Array.isArray(x.blocks)||!Array.isArray(x.folio))throw Error();
            clean[k][key]={blocks:x.blocks,cover:x.cover,chars:x.chars,folio:x.folio};
          }
        }
        edition=clean;
        readerStatus();
        if(link?.isConnected)showIssue(link);
      }catch{
        readerStatus("请选择新版《复盘啦·原文研读.html》，不是 PDF 或网页截图。");
      }finally{chooser.value=""}
    };
    chooser.click();
  }
  document.addEventListener("review:day",({detail:{key,pool,complete,items}})=>{
    if(!pool)return;
    movers(pool,complete);
    quality(key.replaceAll(".","-"),pool);
    reading(key,key===window.MARKET_SENTIMENT_DATA?.tradeDate,items);
  });
})();
