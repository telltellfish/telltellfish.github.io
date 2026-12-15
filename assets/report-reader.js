(() => {
  "use strict";
  const safe=s=>String(s??"").replaceAll("\u0000"," ").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"','&quot;');
  const names={"晨报":"晨报","宝典":"复盘宝典","涨停":"涨停原因"};
  const dates=(lib,k)=>Object.keys(lib[k]||{}).filter(d=>/^\d{4}-\d\d-\d\d$/.test(d)).sort().reverse();
  function mount(root, library, local, type, date) {
    const kinds=local?["晨报","宝典","涨停"]:["晨报","宝典"];
    let kind=kinds.includes(type)?type:"晨报", pdf=false, size=17, match=-1;
    const $=q=>root.querySelector(q);
    root.innerHTML=`<header class="paper-bar">
      <div class="paper-row"><strong class="paper-name">复盘啦 <span>研读</span></strong>
        <nav aria-label="资料类型">${kinds.map(k=>`<button type="button" data-k="${k}">${names[k]}</button>`).join("")}</nav>
        <select aria-label="原件日期" id="dates"></select>
        ${local?'<button id="mode">原版 PDF</button><a id="open" target="_blank" rel="noopener noreferrer">打开原件 ↗</a>':'<button id="paper-close" type="button">关闭全文</button>'}
      </div>
      <div class="paper-row paper-tools">
       <button id="contents" aria-expanded="false">目录</button>
       <input type="search" id="query" placeholder="搜索本期原文" aria-label="搜索本期原文">
       <span id="matches"></span>
       <button data-step="-1" title="上一处" aria-label="上一处">↑</button><button data-step="1" title="下一处" aria-label="下一处">↓</button>
       <select id="scope" aria-label="收盘状态" hidden><option>全部触板</option><option>收盘封板</option><option>触板未封</option><option>状态冲突</option></select>
       <span class="paper-spacer"></span><button data-size="-1" aria-label="缩小字号" title="缩小字号">A−</button><button data-size="1" aria-label="放大字号" title="放大字号">A＋</button>
      </div></header>
      <div class="paper-layout"><aside class="paper-index"></aside><div class="paper-article">
       <div class="paper-top"><div class="paper-kicker"></div><h1></h1><div class="paper-meta"></div></div>
       <div id="pages"></div><div id="boards"></div><div id="pdf-slot"></div>
      </div></div>`;
    const info=()=>library[kind][$("#dates").value];
    function link(d,page,label){
      return local && d.url ? `<a href="${safe(d.url)}#page=${page}" rel="noopener noreferrer" target="_blank" title="打开原版第 ${page} 页">${safe(label)}</a>` : safe(label);
    }
    function company(item){
      const mode=$("#scope").value;
      const rows=item.rows.filter(r=>mode==="全部触板"||mode==="状态冲突"&&r[8]||mode==="收盘封板"&&r[7]===1||mode==="触板未封"&&r[7]===0);
      $("#boards").innerHTML=rows.map(([code,name,shape,time,height,reason,line,sealed,conflict,pct])=>
        `<section class="paper-stock"><h3>${safe(name)} <small>${safe(code)}</small></h3>
        <div><b>${sealed===1?"收盘封板":sealed===0?"触板未封":"收盘待核"} ${pct==null?"":pct.toFixed(2)+"%"}</b>
        <small>原表第 ${line} 行 · ${safe(shape)} · ${safe(time)} ${Number(height)>0?safe(height)+" 板":""}</small>
        ${conflict?"<strong>原表与收盘状态不同</strong>":""}</div><p>${safe(reason||"原表无说明")}</p></section>`).join("");
    }
    function article(item){
      let toc="", body="", lastPage=0, table=false, section="", labels=[];
      function endTable(){
        if(table){body+="</tbody></table></div>";table=false;}
      }
      function source(no){
        return `<small class="paper-no">${link(item,no,"P"+no)}</small>`;
      }
      item.blocks.forEach(([role,p,value,end],index)=>{
        if (!Number.isInteger(p)||p<=0) return;
        const id="para-"+index, text=safe(value);
        if(role!=="row")endTable();
        if(role==="chapter"||role==="section"){
          const tag=role==="chapter"?"h2":"h3";
          section=text;
          toc+=`<a data-at="${id}" href="#${id}" class="toc-${tag}"><span>${text.replace(/【|】/g,"")}</span><small>${p}</small></a>`;
          body+=`<${tag} id="${id}">${text}${source(p)}</${tag}>`;
        } else if(role==="image"){
          if(local && /^[a-f0-9]{20}-\d+-\d+\.(png|jpeg)$/.test(value)){
            const path="原文图表/"+value;
            body+=`<figure><a href="${path}" target="_blank" rel="noopener noreferrer"><img loading="lazy" src="${path}" alt="第 ${p} 页原图"></a><figcaption>${link(item,p,"原图 · 第 "+p+" 页")}</figcaption></figure>`;
          }else{
            body+=`<div class="paper-missing">原图 · 第 ${p} 页　见本机研读版</div>`;
          }
        } else if(role==="head"||role==="row"){
          if(!table){
            body+='<div class="paper-table"><table>';
            labels=role==="head"?value:[];
            if(role==="head")body+='<thead><tr>'+value.map(v=>'<th>'+safe(v)+'</th>').join("")+"</tr></thead>";
            body+="<tbody>";table=true;
          }
          if(role==="row")body+="<tr>"+value.map((v,i)=>`<td data-field="${safe(labels[i])}">${safe(v)}</td>`).join("")+"</tr>";
        } else if(role==="topic"){
          body+=`<h4>${text}${p!==lastPage?source(p):""}</h4>`;
        } else {
          const lead=/^[^\s：]{2,14}：/.test(text)?text.indexOf("：")+1:0;
          const copy=lead?'<b>'+text.slice(0,lead)+'</b>'+text.slice(lead):text;
          const style=role==="note"?"paper-note":section.includes("财经日历")?"paper-event":/^（.+）$/.test(text)?"paper-related":"";
          body+=`<p class="${style}">${p!==lastPage?source(p):""}${copy}${end?source(end):""}</p>`;
        }
        lastPage=end||p;
      });
      endTable();
      if(item.cover.length){
        body+=`<details class="paper-cover"><summary>原封面与目录 · P1</summary>${item.cover.map(row=>'<div>'+row.map(safe).join("　")+'</div>').join("")}</details>`;
      }
      body+=`<p class="paper-note">${safe(item.folio[0][1][0])}</p>`;
      $(".paper-index").innerHTML='<b>本期目录</b>'+toc;
      $("#pages").innerHTML=body;
    }
    function locationOf(el){
      const bar=$(".paper-bar").getBoundingClientRect();
      root.scrollTop+=el.getBoundingClientRect().top-bar.bottom-18;
    }
    function clearMarks(){
      for(const m of root.querySelectorAll("mark")){
        const parent=m.parentElement;
        m.replaceWith(document.createTextNode(m.textContent));
        parent.normalize();
      }
    }
    function moveMatch(step){
      const all=root.querySelectorAll("mark");
      root.querySelectorAll("[data-step]").forEach(b=>b.disabled=!all.length);
      if(!all.length){
        $("#matches").textContent=$("#query").value.trim()?"未找到":"";
        return;
      }
      all[match]?.classList.remove("selected");
      match=(match+step+all.length)%all.length;
      all[match].classList.add("selected");
      $("#matches").textContent=(match+1)+" / "+all.length;
      locationOf(all[match]);
    }
    function search(){
      if(pdf){pdf=false;render(false)}
      const q=$("#query").value.trim().toLowerCase();
      match=-1;clearMarks();
      if(kind==="涨停"){
        for(const row of root.querySelectorAll(".paper-stock"))row.hidden=!row.textContent.toLowerCase().includes(q);
      }
      if(q){
        const tree=document.createTreeWalker(kind==="涨停"?$("#boards"):$("#pages"),NodeFilter.SHOW_TEXT);
        const nodes=[];
        while(tree.nextNode())if(tree.currentNode.textContent.toLowerCase().includes(q))nodes.push(tree.currentNode);
        for(const node of nodes){
          const str=node.textContent;
          const lowered=str.toLowerCase();
          const frag=document.createDocumentFragment();
          let i=0,j;
          while((j=lowered.indexOf(q,i))!==-1){
            frag.append(str.slice(i,j));
            const tag=document.createElement("mark");tag.textContent=str.slice(j,j+q.length);
            frag.append(tag);i=j+q.length;
          }
          frag.append(str.slice(i));node.replaceWith(frag);
        }
      }
      moveMatch(1);
    }
    function render(reset=true){
      const item=info(),stock=kind==="涨停";
      root.scrollTop=0;root.classList.remove("show-contents");
      $("#contents").setAttribute("aria-expanded","false");
      root.classList.toggle("single-paper",stock||pdf);
      $("#scope").hidden=!stock;
      $("#contents").hidden=stock||pdf;
      $("#pages").replaceChildren();$("#boards").replaceChildren();$("#pdf-slot").replaceChildren();
      $(".paper-index").replaceChildren();
      if(reset)$("#query").value="";
      const day=$("#dates").value;
      if(local)document.title=[day,names[kind],"复盘啦"].filter(Boolean).join(" · ");
      if(!item){
        $(".paper-kicker").textContent="本机存档";
        $(".paper-top h1").textContent=[day,names[kind],"本期未收录"].filter(Boolean).join(" · ");
        $(".paper-meta").textContent="本机研读版尚未收录这期原文。";
        if(local)$("#mode").hidden=$("#open").hidden=true;
        moveMatch(1);
        return;
      }
      $(".paper-kicker").textContent=$("#dates").value.replaceAll("-",".")+"  /  "+(stock?"涨停数据":"原文研读");
      $(".paper-top h1").textContent=kind==="晨报"?"投知晨报":names[kind];
      $(".paper-meta").textContent=(stock?item.rows.length+" 条记录":item.folio.length+" 页　·　"+Number(item.chars).toLocaleString("zh-CN")+" 字符")+"　·　"+(local?"本机存档":"本次浏览器读取");
      if(local){
        $("#mode").hidden=stock||!item.url;
        $("#mode").textContent=pdf?"排版全文":"原版 PDF";
        $("#open").hidden=!item.url;
        $("#open").href=item.url||"";
        $("#open").textContent=stock?"打开原表 ↗":"打开 PDF ↗";
      }
      if(stock)company(item);
      else if(pdf && local){
        const iframe=document.createElement("iframe");
        iframe.title="原版 PDF";iframe.src=item.url;$("#pdf-slot").append(iframe);
      } else article(item);
      if(reset)moveMatch(1);
    }
    function switchKind(k,d){
      kind=kinds.includes(k)?k:"晨报";pdf=false;
      const available=dates(library,kind);
      $("#dates").replaceChildren(...available.map(day=>new Option(day,day)));
      // Never substitute the latest issue for an explicit archive link.
      const exact=/^\d{4}-\d{2}-\d{2}$/.test(d);
      if(exact&&!available.includes(d)){
        const missing=new Option(d+" · 未收录",d);
        missing.disabled=true;
        $("#dates").prepend(missing);
      }
      $("#dates").value=exact?d:available[0];
      $("#scope").selectedIndex=0;
      root.querySelectorAll("[data-k]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.k===kind)));
      render();
    }
    $("#query").oninput=search;
    $("#query").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();moveMatch(e.shiftKey?-1:1)}};
    $("#scope").onchange=()=>{render(false);search()};
    $("#dates").onchange=()=>switchKind(kind,$("#dates").value);
    $("#contents").onclick=()=>{
      root.style.setProperty("--pin",$(".paper-bar").offsetHeight+"px");
      $("#contents").setAttribute("aria-expanded",String(root.classList.toggle("show-contents")));
    };
    if(local)$("#mode").onclick=()=>{pdf=!pdf;render()};
    else $("#paper-close").onclick=()=>root.close();
    root.querySelectorAll("[data-step]").forEach(b=>b.onclick=()=>moveMatch(+b.dataset.step));
    root.querySelectorAll("[data-size]").forEach(b=>b.onclick=()=>{
      size=Math.min(24,Math.max(14,size+Number(b.dataset.size)));root.style.setProperty("--body-size",size+"px");
    });
    root.querySelectorAll("[data-k]").forEach(b=>b.onclick=()=>switchKind(b.dataset.k));
    $(".paper-index").onclick=e=>{
      const a=e.target.closest("[data-at]");if(!a)return;
      e.preventDefault();root.classList.remove("show-contents");$("#contents").setAttribute("aria-expanded","false");
      locationOf($("#"+a.dataset.at));
    };
    let queued=false;
    root.onscroll=()=>{
      if(queued)return;
      queued=true;
      requestAnimationFrame(()=>{
        queued=false;
        const nav=$(".paper-index");if(!nav)return;
        const bar=$(".paper-bar").getBoundingClientRect().bottom;
        const links=[...nav.querySelectorAll("[data-at]")];
        const current=links.filter(a=>$("#"+a.dataset.at)?.getBoundingClientRect().top<bar+65).at(-1)||links[0];
        if(!current||current.matches("[aria-current]"))return;
        nav.querySelector("[aria-current]")?.removeAttribute("aria-current");
        current.setAttribute("aria-current","true");
        if(current.offsetTop<nav.scrollTop || current.offsetTop+current.offsetHeight>nav.scrollTop+nav.clientHeight)nav.scrollTop=current.offsetTop-60;
      })
    };
    switchKind(kind,date);
    root.onscroll();
  }
  window.mountPaperReader=mount;
})();
