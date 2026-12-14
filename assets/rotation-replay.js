(function (root) {
  "use strict";
  const defaults = { dimension: "concept", window: 10, metric: "change", limit: 10 };
  const keyOf = state => state.dimension + "|" + state.metric;
  const dateKey = value => /^\d{4}[.-]\d{2}[.-]\d{2}$/.test(value || "") ? value.replaceAll("-", ".") : "";
  const label = date => Number(date.slice(5, 7)) + "月" + Number(date.slice(8)) + "日";

  // Apply the same exclusions as the two template renderers, before taking N.
  function visible(items, state) {
    const noise = /[\uac00-\ud7af]|上市首五日|昨日|韩国|阿根廷|标普|纳斯达克|日经|恒生|富时|融资融券|深股通|沪股通|陆股通|港股通|举牌/;
    const amountNoise = /国企改革|MSCI|证金持股|转融券|同花顺漂亮100/;
    return (items || []).filter(item => item?.name && !noise.test(item.name) &&
      !(state.metric === "amount" && amountNoise.test(item.name))).slice(0, state.limit);
  }

  function frequencies(days) {
    const result = new Map();
    for (const day of days) {
      const seen = new Set();
      for (const side of ["gain", "loss"]) {
        const names = new Set(day[side].map(item => item.name));
        for (const name of names) {
          if (!result.has(name)) result.set(name, { name, count: 0, gainCount: 0, lossCount: 0 });
          const record = result.get(name);
          record[side + "Count"]++;
          if (!seen.has(name)) record.count++;
          seen.add(name);
        }
      }
    }
    return [...result.values()].sort((a, b) => b.count - a.count);
  }

  function buildView(cutoff, state, rotation, datasets, archive) {
    const key = keyOf(state);
    const primary = rotation?.datasets?.[key];
    const legacy = key === keyOf({ ...defaults, ...rotation?.default }) ? rotation : null;
    const byDate = new Map();
    cutoff = dateKey(cutoff);
    // Keep entire days from one source. Do not splice a missing side from a different list.
    for (const source of [primary, datasets?.[key], legacy, archive?.[key]]) {
      for (const day of source?.days || []) {
        const date = dateKey(day.tradeDate);
        if (!date || date > cutoff || byDate.has(date)) continue;
        if (!day.gain?.length && !day.loss?.length && !day.items?.length) continue;
        byDate.set(date, day);
      }
    }
    const days = [...byDate.keys()].sort().reverse().slice(0, state.window).map(tradeDate => {
      const day = byDate.get(tradeDate);
      return { tradeDate, label: label(tradeDate), gain: visible(day.gain || day.items, state), loss: visible(day.loss, state) };
    });
    const frequency = frequencies(days);
    const repeated = field => frequency.filter(item => item[field] >= 2)
      .sort((a, b) => b[field] - a[field]).slice(0, 3)
      .map(item => item.name + "（" + item[field] + "次）").join("、");
    const parts = ["截至 " + cutoff];
    if (!days.length) parts.push("暂无该口径的轮动榜单");
    else {
      if (days[0].tradeDate !== cutoff) parts.push("当日缺榜，最近榜单 " + days[0].tradeDate);
      parts.push("已存 " + days.length + " 日 · 前后各取 " + state.limit + " 名");
      const front = repeated("gainCount"), back = repeated("lossCount");
      if (front) parts.push("多次进入前榜：" + front);
      if (back) parts.push("多次进入后榜：" + back);
    }
    return { days, frequency, summary: parts.join("；") };
  }

  function detailsFor(days, source) {
    const latest = days[0];
    const allowed = new Set(days.map(day => day.tradeDate));
    const items = {};
    for (const [key, item] of Object.entries(source?.items || {})) {
      const date = dateKey(key.split("|").at(-1));
      if (allowed.has(date) && (!item?.tradeDate || dateKey(item.tradeDate) === date)) {
        items[key.slice(0, -10) + date] = item;
      }
    }
    return { latestTradeDate: latest?.tradeDate || "", latestLabel: latest?.label || "", items };
  }

  const api = { buildView, detailsFor };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  const doc = root.document;
  if (!doc || root.FupanRotationReplay) return;
  const section = doc.querySelector(".rotation");
  const period = section?.querySelector("[data-rotation-window]");
  const summary = section?.querySelector("[data-rotation-summary]");
  if (!period || !summary) return;
  const selectedDate = () => dateKey(doc.querySelector("#review-date")?.value);
  let cutoff = "", view, repainting = false;
  const loads = {};
  function load(kind, loader) {
    if (!loader || loads[kind]) return;
    const task = loads[kind] = { pending: true };
    Promise.resolve().then(() => loader()).then(data => { task.data = data; }, () => {
      task.failed = true;
    }).then(() => {
      task.pending = false;
      // Rebuild from the current controls, never the date/selection at request time.
      refresh();
    });
  }

  function clearSelection() {
    section.__rotationSelectedName = "";
    section.__rotationSelectedDay = "";
    section.__rotationDetailMode = "selected";
    section.__rotationDetailsLoading = false;
    section.__rotationDetailsError = "";
    for (const part of ["title", "meta", "tabs", "body", "empty"]) {
      section.querySelector("[data-rotation-detail-" + part + "]")?.replaceChildren();
    }
  }

  // Native clicks, sort changes and late template callbacks also rewrite the summary.
  function correctSummary() {
    if (!view || section.__rotationData !== view) return;
    if (!section.__rotationSelectedName && summary.textContent !== view.summary) summary.textContent = view.summary;
    section.querySelectorAll(".rotation-chip-meta").forEach((meta, index) => {
      const row = view.frequency[index];
      if (row && (!row.gainCount || !row.lossCount)) {
        meta.lastElementChild.textContent = row.gainCount ? "前榜" : "后榜";
      }
    });
    if (cutoff !== dateKey(root.MARKET_SENTIMENT_DATA?.tradeDate)) {
      const tab = section.querySelector("[data-rotation-detail-tabs] button");
      if (tab?.textContent.startsWith("最新交易日")) tab.textContent = "榜单截至 " + view.constituents.latestTradeDate;
    }
  }

  function refresh(key = selectedDate() || cutoff) {
    const latest = root.MARKET_SENTIMENT_DATA;
    const rotation = latest?.rotation;
    if (!key || section.dataset.rotationBound !== "1") return;
    if (key !== cutoff) clearSelection();
    cutoff = key;
    const state = { ...defaults, ...rotation?.default, ...section.__rotationState };
    const datasetKey = keyOf(state);
    const datasets = root.ROTATION_DATASETS || loads.boards?.data;
    const primaryDays = rotation?.datasets?.[datasetKey]?.days || [];
    const needsMore = primaryDays.filter(day => dateKey(day.tradeDate) <= cutoff).length < state.window;
    if (!datasets && needsMore) load("boards", root.ensureRotationDatasets);
    const result = buildView(cutoff, state, rotation, datasets, root.FUPAN_ARCHIVE?.rotations);
    if (needsMore && !datasets && loads.boards?.pending) result.summary += "；正在加载榜单…";
    if (needsMore && !datasets && loads.boards?.failed) result.summary += "；扩展榜单加载失败";

    const source = rotation?.constituents || root.ROTATION_CONSTITUENTS || loads.stocks?.data;
    const selected = section.__rotationSelectedName;
    if (selected && !source) load("stocks", root.ensureRotationConstituents);
    section.__rotationDetailsLoading = !!(selected && !source && loads.stocks?.pending);
    section.__rotationDetailsError = selected && !source && loads.stocks?.failed ? "板块个股明细加载失败。" : "";
    view = { ...result, default: rotation?.default, options: rotation?.options || {},
      datasets: { [datasetKey]: result }, constituents: detailsFor(result.days, source) };
    section.__rotationData = view;
    // Both private renderRotation closures read this slot from the already bound select.
    // A non-bubbling change reuses their rows, detail tabs and sorting without touching the snapshot.
    repainting = true;
    try {
      period.dispatchEvent(new Event("change"));
    } finally {
      repainting = false;
    }
    correctSummary();
  }

  root.FupanRotationReplay = { ...api, refresh: () => refresh() };
  doc.addEventListener("review:day", event => refresh(dateKey(event.detail?.key) || selectedDate()));
  doc.addEventListener("change", event => {
    if (event.target.id === "review-date" && selectedDate() !== cutoff) refresh();
  });
  section.addEventListener("change", event => {
    if (repainting) return;
    const field = Object.keys(defaults).find(name => event.target.hasAttribute("data-rotation-" + name));
    if (!field || !cutoff) return;
    event.stopPropagation();
    const value = event.target.value;
    section.__rotationState[field] = ["window", "limit"].includes(field) ? Number(value) : value;
    clearSelection();
    refresh(cutoff);
  }, true);
  section.addEventListener("click", event => {
    if (event.target.closest(".rotation-row,.rotation-chip")) refresh(cutoff);
    else correctSummary();
  });
  new MutationObserver(correctSummary).observe(summary, { childList: true });
  doc.addEventListener("load", event => {
    if (event.target.tagName === "SCRIPT" && /rotation_datasets|rotation_constituents|archive|\/replay\.js/i.test(event.target.src)) refresh();
  }, true);
  function ready() {
    // The history viewer installs this entry point *after* workbench.js. The template
    // adds lazy datasets/constituents to its input, so give it a disposable shell.
    const render = root.renderMarketSentiment;
    if (render) root.renderMarketSentiment = function (data) {
      if (!data?.rotation) return render.call(this, data);
      const rotation = { ...data.rotation };
      const key = keyOf(section.__rotationState || defaults);
      if (rotation.datasets && !rotation.datasets[key]) rotation.datasets = { ...rotation.datasets, [key]: { days: [] } };
      return render.call(this, { ...data, rotation });
    };
    if (!cutoff) refresh(selectedDate() || dateKey(root.MARKET_SENTIMENT_DATA?.tradeDate));
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", ready, { once: true });
  else ready();
})(typeof window === "undefined" ? globalThis : window);
