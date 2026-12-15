(() => {
  "use strict";
  const source = window.FUPAN_LAB || {};
  const main = document.getElementById("review-lab");
  const quality = document.getElementById("review-quality");
  const cross = document.getElementById("review-cross");
  if (!main || !quality || !cross) return;
  let span = 20, current, calendar;
  const ratio = (a,b) => b ? (a*100/b).toFixed(2)+"%" : "—";
  const short = d => d.slice(5).replace("-","/");
  const count = (n, label) => `<span>${label}<b>${n}</b></span>`;
  const foot = s => `<p class="lab-foot">${s}</p>`;
  const head = (title, detail) => `<div class="lab-head"><h2>${title}</h2>${detail}</div>`;
  const missing = s => `<div class="lab-empty">${s}</div>`;
  const missingDate = "该收盘日未收录试验样本。";
  const section = (title, content) => `<figure><h3>${title}</h3>${content}</figure>`;

  function aggregate(days, field) {
    const samples = days.map(day=>source[day]?.[field]).filter(Array.isArray);
    return {days:samples.length, sums:samples.reduce((s,a)=>a.map((v,i)=>v+(s[i]||0)),[])};
  }
  function bars(rows) {
    return '<div class="lab-bars">'+rows.map(([name,n,d,color])=>`<div class="lab-metric">
      <span>${name}</span><span class="lab-track" aria-hidden="true"><i class="lab-fill" style="--mark:${color};width:${d?100*n/d:0}%"></i></span>
      <b>${ratio(n,d)}</b><small>${n} / ${d}</small></div>`).join("")+"</div>";
  }
  function compare(title, data, i, labels=["晨报名单","其余股票"]) {
    const [a,b,c,d] = [data[i],data[i+1],data[i+4],data[i+5]];
    const gap = b && d ? (a/b-c/d)*100 : null;
    const delta = gap === null ? "无可比分母" : (gap>0?"+":"")+gap.toFixed(2)+" 个百分点";
    return `<figure><div class="lab-caption"><h3>${title}</h3><span class="lab-gap">${delta}</span></div>
      ${bars([[labels[0],a,b,"var(--signal)"],[labels[1],c,d,"var(--base)"]])}</figure>`;
  }

  function history(days) {
    const data = days.map(d=>source[d]?.morning);
    if (data.length<2) return "";
    const top = Math.max(1,...data.map(a=>a?a[0]+a[2]:0));
    return `<div class="lab-trend"><div class="lab-caption"><h3>名单内收盘涨停家数</h3>
      <div class="lab-key"><span>昨板续封</span><span>非昨板新封</span></div></div>
      <div class="lab-history">${days.map((d,i)=>{
        const m = data[i];
        const caption = d + (m ? ` · 续封 ${m[0]}，新封 ${m[2]}` : " · 未收录");
        return `<a href="?date=${d}#review-lab" title="${caption}" aria-label="${caption}" ${d===current?'aria-current="date"':""}>
          <b>${m?m[0]+m[2]:"—"}</b><span class="lab-column" aria-hidden="true">
          <i style="height:${m?m[0]*76/top:0}px"></i><i style="height:${m?m[2]*76/top:0}px"></i></span>${short(d)}</a>`;
      }).join("")}</div></div>`;
  }

  function dayScore(days) {
    const wins = [0,2].map(i=>{
      const rows=days.map(d=>source[d]?.morning).filter(r=>r && r[i+1] && r[i+5]);
      return rows.length ? rows.filter(r=>r[i]*r[i+5]>r[i+4]*r[i+1]).length+" / "+rows.length+" 天" : "待观察";
    });
    const frozen=days.filter(d=>source[d]?.locked);
    const v=aggregate(frozen,"morning").sums;
    return '<div class="lab-split">'+count(wins[0],"续板率高于对照")+count(wins[1],"新封率高于对照")
      +count(frozen.length+" 天","其中盘前已留样")+'</div>'
      +(frozen.length ? foot("单看盘前留样日：续板率 "+ratio(v[0],v[1])+"（对照 "+ratio(v[4],v[5])+"），新封率 "+ratio(v[2],v[3])+"（对照 "+ratio(v[6],v[7])+"）。") : "");
  }

  function renderMorning(days, today) {
    const buttons = [1,5,20].map(v=>`<button type="button" data-span="${v}" aria-pressed="${span===v}">${v===1?"当日":"近 "+v+" 日"}</button>`).join("");
    const range = `<div class="lab-controls" role="group" aria-label="试验田统计区间">${buttons}</div>`;
    const title = head('试验田 · 晨报兑现',range);
    if (!today) return title + missing(missingDate);
    const period = aggregate(days,"morning");
    const m = today.morning;
    const live = days.filter(d=>source[d]?.locked).length;
    const mode = live ? `盘前已留样 ${live} 日，其余为回看或缺样` : "历史回看";
    const stamp = `<div class="lab-caption" style="margin-top:12px"><span class="lab-label">${mode} · 不计入温度</span>
      <small>${days[0]} 至 ${current} · 晨报有效 ${period.days} 日</small></div>`;
    const intro = m ? `<strong>${short(current)} 名单内 ${m[1]+m[3]} 只，收盘涨停 ${m[0]+m[2]} 只。</strong>
      昨日涨停的 ${m[1]} 只中有 ${m[0]} 只续板，其余 ${m[3]} 只中有 ${m[2]} 只新封。` : "当日晨报未形成可比样本。";
    return title+stamp+`<p class="lab-intro">${intro}</p>`+(period.days?
      `<div class="lab-columns">${compare("昨日涨停 · 今日续板率",period.sums,0)}${compare("昨日未封 · 今日封板率",period.sums,2)}</div>`
      +dayScore(days)+history(days)+foot("只统计晨报明确列名且能唯一识别的概念股，按日去重。比较同一前日状态、两日都有有效限价的其余股票；区间按股票日合并，不代表可交易收益。"):"");
  }

  function renderBoard(days, today) {
    const totals = aggregate(days,"next");
    const title = head("涨停质量",`<small>次日结果 · ${totals.days} 个兑现日</small>`);
    if (!today) return title+missing(missingDate);
    let dist = missing("当日涨停表尚无可核对的分类。");
    if (today.board) {
      const [sealed,failed,one,turn,open,conflict,other] = today.board;
      const marks = [["一字封板",one,"#234295"],["换手封板",turn,"#4c81de"],["触板未封",open,"#df8129"],["待核",conflict,"#b14b62"],["表外",other,"#a3b3c8"]];
      const share = marks.map(([,n,c])=>`<i style="flex:${n};background:${c}"></i>`).join("");
      const legend = marks.map(([s,n,c])=>`<span><i style="--mark:${c}"></i>${s}<b>${n}</b></span>`).join("");
      dist = `<p class="lab-intro">全市场触板 <strong>${sealed+failed}</strong> 只，收盘封住 <strong>${sealed}</strong> 只，封板率 <strong>${ratio(sealed,sealed+failed)}</strong>。</p>
        <div class="lab-band" aria-hidden="true">${share}</div><div class="lab-chips">${legend}</div>`;
    }
    const v = totals.sums;
    const compareNext = totals.days ? bars([["一字板",v[0],v[1],"#234295"],["换手板",v[2],v[3],"#4c81de"],["未封板",v[4],v[5],"#df8129"]]) : missing("区间内没有已收盘的次日样本。");
    return title + `<div class="lab-columns">${section(short(current)+" · 触板构成",dist)}
      ${section("上一交易日触板后，次日收盘涨停率",compareNext)}</div>`
      +foot("收盘以行情为准。待核为表内分类与行情不一致，表外为行情触板但分类表未收录。次日比较只用分类一致且次日限价有效的样本，一字板不代表可成交。");
  }

  function renderCross(days, today) {
    const totals = aggregate(days,"cross");
    const title = head("宝典对照",`<small>上期宝典 × 当日晨报 · 有效 ${totals.days} 日</small>`);
    if (!today) return title+missing(missingDate);
    const m = today.cross, g=totals.sums;
    const intro = m ? `${short(current)} 晨报名单中的昨板股，<strong>${m[1]} 只</strong>也出现在上期宝典的涨停名单，今日续板 <strong>${m[0]} 只</strong>。`
      : "当日缺少可比的晨报或上期宝典列名，未按零处理。";
    const overlap = totals.days ? compare("同为昨板股 · 今日续板率",g,0,["两者列名","仅晨报"]) : missing("区间暂无重合度样本。");
    const review = today.review, orders = today.orders;
    const evidence = `<div class="lab-split">${count(review?review[0]+" / "+review[1]:"待核","日报重点公司与晨报重合")}
      ${count(orders?orders[0]+" / "+orders[1]:"待核","晨报名单主力净额为正")}</div>`;
    return title+`<p class="lab-intro">${intro}</p><div class="lab-columns">${overlap}
      ${section(short(current)+" · 日报与资金",evidence)}</div>`+
      foot("上期指前一收盘日至本次晨报前的宝典，周末版按上一交易日衔接。仅识别文字明确列名的涨停股，图片和席位不作推断。重合不等于独立证实；资金分母只计有同日数据的标的。");
  }

  function render() {
    const today = source[current];
    const days = calendar.filter(d=>d<=current && d>=Object.keys(source).sort()[0]).slice(-span);
    main.innerHTML = renderMorning(days,today);
    quality.innerHTML = renderBoard(days,today);
    cross.innerHTML = renderCross(days,today);
  }
  main.addEventListener("click", e=>{
    const button=e.target.closest("button[data-span]");
    if (!button) return;
    span=Number(button.dataset.span);
    render();
    main.querySelector(`[data-span="${span}"]`).focus({preventScroll:true});
  });
  document.addEventListener("review:day", ({detail})=>{
    current=detail.key.replaceAll(".","-");
    calendar=detail.items.map(x=>x.tradeDate.replaceAll(".","-")).sort();
    render();
  });
})();
