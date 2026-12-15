(() => {
  "use strict";
  const safe=s=>String(s??"").replaceAll("\u0000"," ").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"','&quot;');
  const names={"晨报":"晨报","宝典":"复盘宝典","涨停":"涨停原因"};
  const dates=(lib,k)=>Object.keys(lib[k]||{}).filter(d=>/^\d{4}-\d\d-\d\d$/.test(d)).sort().reverse();
  const icon=name=>`<svg class="paper-icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const tool=(attrs,name,tip)=>`<button type="button" ${attrs} title="${tip}" aria-label="${tip}">${icon(name)}</button>`;
  const slot=k=>k==="晨报"?"am":"pm";
  function mount(root, library, local, type, date) {
    const kinds=local?["晨报","宝典","涨停"]:["晨报","宝典"];
    let kind=kinds.includes(type)?type:"晨报",size=17, match=-1;
    const $=q=>root.querySelector(q);
    try{size=Math.min(23,Math.max(15,Number(localStorage.getItem("paperSize"))||17))}catch{}
    root.innerHTML=`<header class="paper-bar">
      <div class="paper-row">
       ${local?'<strong class="paper-name">复盘啦</strong>':`<a href="index.html#review-reading" class="paper-name" title="返回收盘复盘">${icon("arrow-left")}复盘啦</a>`}
       <nav aria-label="资料类型">${kinds.map(k=>`<button type="button" data-k="${k}">${names[k]}</button>`).join("")}</nav>
       <div class="date-nav">
        ${tool('id="earlier"',"chevron-left","上一期")}
        <label>${icon("calendar-days")}<select aria-label="原件日期" id="dates"></select>${icon("chevron-down")}</label>
        ${tool('id="later"',"chevron-right","下一期")}
       </div>
      </div>
      <div class="paper-row paper-tools">
       <button type="button" id="contents" aria-expanded="false">${icon("list")}目录</button>
       <div class="finder">${icon("search")}<input type="search" id="query" autocomplete="off" placeholder="搜索本期原文" aria-label="搜索本期原文">
       <span id="matches" aria-live="polite"></span>
       ${tool('data-step="-1"',"chevron-up","上一处") + tool('data-step="1"',"chevron-down","下一处")}</div>
       <select id="scope" aria-label="收盘状态" hidden><option>全部触板</option><option>收盘封板</option><option>触板未封</option><option>状态冲突</option></select>
       <div class="size-tools">${tool('data-size="-1"',"minus","缩小字号")}<span>字号</span>${tool('data-size="1"',"plus","放大字号")}</div>
      </div>
      <div class="reading-progress"></div></header>
      <div class="paper-layout"><aside class="paper-index"></aside><article class="paper-article">
       <div class="paper-top"><div><div class="paper-kicker"></div><h1></h1><div class="paper-meta"></div></div><time></time></div>
       <div id="pages"></div><div id="boards"></div>
      </article></div>
      ${tool('id="paper-home" hidden','arrow-up','回到顶部')}
      <dialog class="zoom"><div>${tool('id="less"',"minus","缩小原图")}<span></span>${tool('id="more"',"plus","放大原图") + tool('id="zoom-exit"',"x","关闭原图")}</div><section><img alt=""></section></dialog>`;
    const info=()=>library[kind][$("#dates").value];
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
      let toc="",body="",lastPage=0,table=false,section="",labels=[],chapter=0;
      const number=n=>String(n).padStart(2,"0");
      const source=no=>`<small class="paper-no">P${no}</small>`;
      function endTable(){
        if(table){body+="</tbody></table></div>";table=false;}
      }
      item.blocks.forEach(([role,p,value,end],index)=>{
        if(!Number.isInteger(p)||p<=0)return;
        const id="para-"+index,text=safe(value), page=`data-page="${p}" data-end="${end||p}"`;
        if(role!=="row")endTable();
        if(role==="chapter"||role==="section"){
          const top=role==="chapter", tag=top?"h2":"h3";
          if(top)chapter++;
          section=text.replace(/^【|】$/g,"");
          const title=top?section.replace(/^[一二三四五六七八九十]+、/,""):section;
          const nr=top?`<em>${number(chapter)}</em>`:"";
          toc+=`<a data-at="${id}" href="#${id}" class="toc-${tag}">${nr}<span>${title}</span><small>${p}</small></a>`;
          body+=`<${tag} ${page} id="${id}">${nr}<span>${title}</span>${source(p)}</${tag}>`;
        }else if(role==="image"){
          const valid=local?/^[a-f0-9]{20}-\d+-\d+\.(png|jpeg)$/:/^[a-f0-9]{24}\.(png|jpeg)$/;
          if(valid.test(value)){
            const path=(local?"原文图表/":"data/papers/")+value;
            const [w,h]=item.sizes?.[value]||[];
            const dims=w&&h?`width="${w}" height="${h}"`:"";
            body+=`<figure ${page}><button type="button" title="放大图表" class="view-chart">
              <img loading="lazy" ${dims} src="${path}" alt="${section} · 第 ${p} 页图表">
              ${icon("maximize-2")}</button><figcaption>${section}　/　P${p}</figcaption></figure>`;
          }else body+=`<div ${page} class="paper-missing">第 ${p} 页图表暂未公开</div>`;
        }else if(role==="head"||role==="row"){
          if(!table){
            labels=role==="head"?value:[];
            body+=`<div class="paper-table" ${page}><table>`;
            if(labels.length)body+='<thead><tr>'+labels.map(v=>'<th>'+safe(v)+'</th>').join("")+"</tr></thead>";
            body+="<tbody>";table=true;
          }
          if(role==="row")body+=`<tr ${page}>`+value.map((v,i)=>`<td data-field="${safe(labels[i])}">${safe(v)}</td>`).join("")+"</tr>";
        }else if(role==="topic"){
          body+=`<h4 ${page}><span>${text}</span>${p!==lastPage?source(p):""}</h4>`;
        }else{
          const lead=/^[^\s：，。；]{2,14}：/.test(text)?text.indexOf("：")+1:0;
          const copy=lead?'<b>'+text.slice(0,lead)+'</b>'+text.slice(lead):text;
          const style=role==="note"?"paper-note":section.includes("财经日历")?"paper-event":
            /^（.+）$/.test(text)?"paper-related":/^-[^\d]/.test(text)?"paper-list":
            section.includes("今日市场小结")?"paper-lead":text.endsWith("：")?"paper-intro":"";
          body+=`<p ${page} class="${style}">${p!==lastPage?source(p):""}${copy}${end?source(end):""}</p>`;
        }
        lastPage=end||p;
      });
      endTable();
      if(item.cover.length){
        body+=`<details class="paper-cover"><summary>原封面与目录 · P1</summary>${item.cover.map(row=>'<div>'+row.map(safe).join("　")+'</div>').join("")}</details>`;
      }
      body+=`<footer>${safe(item.note||item.folio?.[0]?.[1]?.[0])}</footer>`;
      $(".paper-index").innerHTML='<div>本期目录<small>页码</small></div>'+toc;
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
      const cover=all[match].closest("details");if(cover)cover.open=true;
      $("#matches").textContent=(match+1)+" / "+all.length;
      locationOf(all[match]);
    }
    function search(){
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
      const item=info(), stock=kind==="涨停", day=$("#dates").value;
      root.scrollTop=0;root.classList.remove("show-contents");
      $("#contents").setAttribute("aria-expanded","false");
      root.classList.toggle("single-paper",stock);
      root.dataset.edition=slot(kind);
      $("#scope").hidden=!stock;
      $("#contents").hidden=stock;
      $("#pages").replaceChildren();$("#boards").replaceChildren();
      $(".paper-index").replaceChildren();
      if(reset)$("#query").value="";
      document.title=[day,names[kind],"复盘啦"].filter(Boolean).join(" · ");
      const time=$(".paper-top time");
      time.replaceChildren();
      if(!item){
        $(".paper-kicker").textContent="复盘啦";
        $(".paper-top h1").textContent=[day,names[kind],"本期未收录"].filter(Boolean).join(" · ");
        $(".paper-meta").textContent="请选择其他日期。";
        moveMatch(1);
        return;
      }
      const am=kind==="晨报";
      time.dateTime=day;
      time.innerHTML=`<b>${day.slice(8)}</b><div>${day.slice(0,7).replace("-",".")}<br>星期${"日一二三四五六"[new Date(day).getUTCDay()]}</div>`;
      $(".paper-kicker").innerHTML=icon(am?"sunrise":"moon")+(am?"盘前信息整理":"日度市场复盘");
      $(".paper-top h1").textContent=am?"投知晨报":names[kind];
      $(".paper-meta").textContent=stock?item.rows.length+" 条记录":
        [item.blocks.filter(b=>b[0]==="chapter").length+" 个章节","原文 "+(item.pages||item.folio.length)+" 页",local?"本机存档":"网页版"].join("　·　");
      if(stock)company(item);else article(item);
      if(reset)moveMatch(1);
    }
    function switchKind(k,d){
      kind=kinds.includes(k)?k:"晨报";
      const available=dates(library,kind);
      $("#dates").replaceChildren(...available.map(day=>new Option(day,day)));
      const exact=/^\d{4}-\d{2}-\d{2}$/.test(d);
      if(exact&&!available.includes(d)){
        const missing=new Option(d+" · 未收录",d);
        missing.disabled=true;
        $("#dates").prepend(missing);
      }
      $("#dates").value=exact?d:available[0];
      const i=available.indexOf($("#dates").value);
      $("#earlier").disabled=i<0||i>=available.length-1;
      $("#later").disabled=i<=0;
      $("#scope").selectedIndex=0;
      root.querySelectorAll("[data-k]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.k===kind)));
      render();
    }
    function open(k,d){
      if(local)return switchKind(k,d);
      location.assign("?kind="+slot(k)+"&date="+d);
    }
    $("#earlier").onclick=()=>open(kind,$("#dates").options[$("#dates").selectedIndex+1].value);
    $("#later").onclick=()=>open(kind,$("#dates").options[$("#dates").selectedIndex-1].value);
    $("#query").oninput=search;
    $("#query").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();moveMatch(e.shiftKey?-1:1)}};
    $("#scope").onchange=()=>{render(false);search()};
    $("#dates").onchange=()=>open(kind,$("#dates").value);
    const pin=()=>root.style.setProperty("--pin",$(".paper-bar").offsetHeight+"px");
    new ResizeObserver(pin).observe($(".paper-bar"));
    function menu(show){
      root.classList.toggle("show-contents",show);
      $("#contents").setAttribute("aria-expanded",String(show));
    }
    $("#contents").onclick=()=>menu(!root.classList.contains("show-contents"));
    root.onkeydown=e=>{if(e.key==="Escape")menu(false)};
    $("#paper-home").onclick=()=>{root.scrollTop=0};
    root.querySelectorAll("[data-step]").forEach(b=>b.onclick=()=>moveMatch(+b.dataset.step));
    function resize(change){
      size=Math.min(23,Math.max(15,size+change));
      root.style.setProperty("--body-size",size+"px");
      $('[data-size="-1"]').disabled=size<=15;
      $('[data-size="1"]').disabled=size>=23;
      if(change)try{localStorage.setItem("paperSize",String(size))}catch{}
    }
    resize(0);
    root.querySelectorAll("[data-size]").forEach(b=>b.onclick=()=>resize(+b.dataset.size));
    root.querySelectorAll("[data-k]").forEach(b=>b.onclick=()=>{
      const k=b.dataset.k, day=$("#dates").value;
      if(k===kind){root.scrollTop=0;return}
      const available=dates(library,k);
      open(k,available.includes(day)?day:available[0]);
    });
    $(".paper-index").onclick=e=>{
      const a=e.target.closest("[data-at]");if(!a)return;
      e.preventDefault();menu(false);
      locationOf($("#"+a.dataset.at));
    };
    const dialog=$(".zoom"), image=$(".zoom img"), windowBox=$(".zoom section");
    let ratio=1;
    function zoom(value){
      ratio=Math.min(5,Math.max(1,value));
      image.style.width=ratio*100+"%";
      $(".zoom span").textContent=Math.round(ratio*100)+"%";
      $("#more").disabled=ratio>=5;
      $("#less").disabled=ratio<=1;
    }
    $("#pages").onclick=e=>{
      const target=e.target.closest(".view-chart")?.querySelector("img");
      if(!target)return;
      image.src=target.src;image.alt=target.alt;
      dialog.showModal();zoom(1);
      windowBox.scrollTo(0,0);
    };
    $("#zoom-exit").onclick=()=>dialog.close();
    $("#less").onclick=()=>zoom(ratio-.5);
    $("#more").onclick=()=>zoom(ratio+.5);
    image.onclick=()=>zoom(ratio===1?2:1);
    let queued=false;
    root.onscroll=()=>{
      if(queued)return;
      queued=true;
      requestAnimationFrame(()=>{
        queued=false;
        const distance=root.scrollHeight-root.clientHeight;
        $(".reading-progress").style.transform="scaleX("+(distance?root.scrollTop/distance:0)+")";
        $("#paper-home").hidden=root.scrollTop<450;
        const nav=$(".paper-index"), bar=$(".paper-bar").getBoundingClientRect().bottom;
        const links=[...nav.querySelectorAll("[data-at]")];
        const current=links.filter(a=>$("#"+a.dataset.at)?.getBoundingClientRect().top<bar+65).at(-1)||links[0];
        if(!current||current.matches("[aria-current]"))return;
        nav.querySelector("[aria-current]")?.removeAttribute("aria-current");
        current.setAttribute("aria-current","true");
        if(current.offsetTop<nav.scrollTop+40 || current.offsetTop>nav.scrollTop+nav.clientHeight-65)nav.scrollTop=current.offsetTop-60;
      })
    };
    switchKind(kind,date);pin();
    const matchPage=location.hash.match(/^#p(\d+)$/);
    if(matchPage){
      const p=Number(matchPage[1]);
      const el=[...root.querySelectorAll("[data-page]")].find(x=>+x.dataset.page<=p&&+x.dataset.end>=p);
      if(el)locationOf(el);
    }
    root.onscroll();
  }
  window.mountPaperReader=mount;

  const catalog=document.getElementById("paper-catalog");
  if(catalog){
    const list=JSON.parse(catalog.textContent);
    const query=new URLSearchParams(location.search);
    const key=query.get("kind")||"am";
    const root=document.getElementById("full-reader");
    const lib={"晨报":list.am,"宝典":list.pm};
    const name=key==="am"?"晨报":"宝典";
    const day=query.get("date")??dates(lib,name)[0];
    const fail=()=>{
      root.innerHTML='<div class="paper-loading"><h1>本期原文暂不可用</h1><p></p><a href="index.html#review-reading">返回复盘啦</a></div>';
      root.querySelector("p").textContent=(/^\d{4}-\d\d-\d\d$/.test(day)?day+" · ":"")+names[name];
    };
    if(!["am","pm"].includes(key)||!/^\d{4}-\d\d-\d\d$/.test(day)||!list[key][day]){
      fail();
    }else{
      const data=document.createElement("script");
      data.src=`data/papers/${key}-${day}.js?v=${list[key][day]}`;
      data.onerror=fail;
      data.onload=()=>{
        const item=window.FUPAN_PAPER;
        if(item?.day!==day||item.slot!==key||!item.blocks?.length)return fail();
        lib[name][day]=item;
        mount(root,lib,false,name,day);
      };
      document.head.append(data);
    }
  }
})();
