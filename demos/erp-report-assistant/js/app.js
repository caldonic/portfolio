// 畫面：期間篩選、各報表、匯出、用中文問資料。計算都在 reports.js，這裡只負責顯示。
(function () {
  "use strict";
  var R = window.ERP_REPORTS, QY = window.ERP_QUERIES, QS = window.ERP_QUESTIONS, X = window.ERP_XLSX;
  var db = R.load(window.ERP_DATA), TODAY = db.today, F = QS.fmt;
  var $ = function (id) { return document.getElementById(id); };
  var state = { start: R.monthStart(TODAY), end: TODAY, preset: "month", tab: "overview", stockFilter: "all", sort: {} };
  var current = {}; // 每張報表目前顯示的資料，匯出用

  // ---------------------------------------------------------------- 小工具
  function esc(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function md(d) { return F.md(d); }
  function range() { return md(state.start) + "–" + md(state.end); }
  function toast(msg) {
    var t = $("toast"); t.textContent = msg; t.classList.add("on");
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove("on"); }, 3000);
  }
  function fmtCell(v, type) {
    if (v === null || v === undefined) return "—";
    if (type === "money") return F.money(v);
    if (type === "money0") return v === 0 ? '<span style="color:#b3bcc2">—</span>' : F.money(v);
    if (type === "int0") return v === 0 ? '<span style="color:#b3bcc2">—</span>' : F.num(v);
    if (type === "int") return F.num(v);
    if (type === "pct") return F.pct(v);
    if (type === "date") return v;
    return esc(v);
  }
  function kpi(label, value, sub, cls) {
    return '<div class="kpi ' + (cls || "") + '"><div class="k">' + esc(label) + '</div><div class="v">' + value + '</div>' + (sub ? '<div class="s">' + sub + "</div>" : "") + "</div>";
  }
  // KPI 大數字用「萬」，老闆一眼看得懂；表格和匯出還是完整金額
  function wan(n) { return Math.abs(n) >= 1e5 ? "NT$" + (n / 1e4).toFixed(1).replace(/\.0$/, "") + " 萬" : F.money(n); }
  function delta(a, b) {
    if (!b) return "";
    var d = (a - b) / b;
    return '<span class="' + (d >= 0 ? "up" : "down") + '">' + (d >= 0 ? "▲ " : "▼ ") + F.pct(Math.abs(d)) + "</span>";
  }

  // ---------------------------------------------------------------- 表格（可排序）
  // cols: [key, label, type, opts]；opts.cls(row) 回傳 td 的 class，opts.tag(row) 回傳標籤 HTML
  function table(el, id, cols, rows, opts) {
    opts = opts || {};
    var s = state.sort[id];
    var data = rows.slice();
    if (s) {
      var c = cols[s.i];
      data.sort(function (a, b) {
        var x = a[c[0]], y = b[c[0]];
        if (x === null || x === undefined) x = s.dir > 0 ? Infinity : -Infinity;
        if (y === null || y === undefined) y = s.dir > 0 ? Infinity : -Infinity;
        return (x < y ? -1 : x > y ? 1 : 0) * s.dir;
      });
    }
    var num = function (t) { return /^(money|int|pct)/.test(t || ""); };
    var html = "<table><thead><tr>" + cols.map(function (c, i) {
      var sort = s && s.i === i ? (s.dir > 0 ? "ascending" : "descending") : "none";
      return '<th class="sort' + (num(c[2]) ? " n" : "") + '" data-i="' + i + '" aria-sort="' + sort + '" tabindex="0">' + esc(c[1]) + "</th>";
    }).join("") + "</tr></thead><tbody>";
    if (!data.length) html += '<tr><td colspan="' + cols.length + '" style="color:var(--muted)">這段期間沒有資料</td></tr>';
    data.forEach(function (r) {
      html += "<tr>" + cols.map(function (c) {
        var cls = (num(c[2]) ? "n " : "") + (c[3] && c[3].cls ? c[3].cls(r) : "");
        var tag = c[3] && c[3].tag ? c[3].tag(r) : "";
        return '<td class="' + cls + '">' + fmtCell(r[c[0]], c[2]) + tag + "</td>";
      }).join("") + "</tr>";
    });
    if (opts.total) html += '<tr class="total">' + cols.map(function (c, i) {
      var v = opts.total[c[0]];
      return '<td class="' + (num(c[2]) ? "n" : "") + '">' + (i === 0 ? "合計" : v === undefined ? "" : fmtCell(v, c[2])) + "</td>";
    }).join("") + "</tr>";
    el.innerHTML = html + "</tbody></table>";
    Array.prototype.forEach.call(el.querySelectorAll("th.sort"), function (th) {
      var go = function () {
        var i = +th.dataset.i, cur = state.sort[id];
        state.sort[id] = { i: i, dir: cur && cur.i === i ? -cur.dir : num(cols[i][2]) ? -1 : 1 };
        table(el, id, cols, rows, opts);
      };
      th.addEventListener("click", go);
      th.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
  }

  // ---------------------------------------------------------------- 圖表
  function fmtVal(v, fmt) {
    if (v === null || v === undefined) return "—";
    if (fmt === "money") return F.money(v);
    if (fmt === "pct") return F.pct(v);
    if (fmt === "pct0") return F.pct(v, 0);
    if (fmt === "days") return F.num(v) + " 天";
    return F.num(v);
  }
  function hbars(el, c) {
    if (!c.labels.length) { el.innerHTML = '<p class="hint">沒有資料</p>'; return; }
    var max = Math.max.apply(null, c.values.map(function (v) { return Math.abs(v || 0); })) || 1;
    var html = '<div class="hbars">';
    c.labels.forEach(function (l, i) {
      var v = c.values[i] || 0, hi = c.highlightIf ? c.highlightIf(i) : c.highlight === i;
      html += '<div class="l" title="' + esc(l) + '">' + esc(l) + '</div><div class="t"><div class="b' + (hi ? " hi" : "") + '" style="width:' + Math.max(0, v) / max * 100 + '%"></div></div>' +
        '<div class="v">' + esc(c.valueText ? c.valueText[i] : fmtVal(c.values[i], c.fmt)) + "</div>";
    });
    el.innerHTML = html + "</div>" + (c.note ? '<p class="chart-note">' + esc(c.note) + "</p>" : "");
  }
  function columns(el, c) {
    var max = Math.max.apply(null, c.values) || 1, n = c.values.length;
    var every = n > 16 ? 7 : 1;
    var html = '<div class="cols-legend"><span><i></i>' + esc(c.barLabel || "營收") + "</span>" + (c.line ? '<span><i class="ln"></i>' + esc(c.lineLabel) + "（折線，" +
      F.pct(Math.min.apply(null, c.line), 0) + "–" + F.pct(Math.max.apply(null, c.line), 0) + "）</span>" : "") + '</div><div class="cols">';
    c.values.forEach(function (v, i) {
      var label = i % every === 0 || i === n - 1 ? c.labels[i] : "";
      html += '<div class="c' + (c.hiLast && i === n - 1 ? " hi" : "") + '" title="' + esc(c.labels[i] + "：" + fmtVal(v, c.fmt) + (c.line ? "，" + c.lineLabel + " " + F.pct(c.line[i]) : "")) + '">' +
        '<div class="bar" style="height:' + v / max * 100 + '%"></div><span class="x">' + esc(label) + "</span></div>";
    });
    if (c.line) {
      var lo = Math.min.apply(null, c.line), hiV = Math.max.apply(null, c.line), span = (hiV - lo) || 1;
      var pts = c.line.map(function (v, i) { return [(i + 0.5) / n * 100, 100 - (10 + (v - lo) / span * 80)]; });
      html += '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="#9a6a12" stroke-width="2" vector-effect="non-scaling-stroke" points="' +
        pts.map(function (p) { return p[0].toFixed(2) + "," + p[1].toFixed(2); }).join(" ") + '"/></svg>';
      pts.forEach(function (p) { html += '<span class="dot" style="left:' + p[0] + "%;top:calc((100% - 22px) * " + p[1] / 100 + ')"></span>'; });
    }
    el.innerHTML = html + "</div>" + (c.note ? '<p class="chart-note">' + esc(c.note) + "</p>" : "");
  }
  function chart(el, c) { if (c.type === "col") columns(el, c); else hbars(el, c); }

  // ---------------------------------------------------------------- SQL 區塊
  var KW = /\b(WITH|AS|SELECT|FROM|JOIN|LEFT|ON|WHERE|AND|OR|GROUP|BY|ORDER|DESC|ASC|SUM|COUNT|MAX|MIN|AVG|CASE|WHEN|THEN|ELSE|END|BETWEEN|ISNULL|NULLIF|CAST|ROUND|DATEDIFF|EOMONTH|DECLARE|DISTINCT|TOP|YEAR|MONTH|IS|NULL|date|decimal|day)\b/g;
  function highlight(sql) {
    return sql.split("\n").map(function (line) {
      var ci = line.indexOf("--"), code = ci >= 0 ? line.slice(0, ci) : line, com = ci >= 0 ? line.slice(ci) : "";
      code = esc(code).replace(/(N?&#39;[^&]*?&#39;)/g, '<span class="s">$1</span>').replace(KW, '<span class="k">$1</span>');
      return code + (com ? '<span class="c">' + esc(com) + "</span>" : "");
    }).join("\n");
  }
  function sqlBlock(id, params) {
    var text = QY.render(id, params);
    return { text: text, html: '<div class="sql-tools"><span>SQL Server 語法，可以直接在 SSMS 執行（先跑 sql/01、02 建示範資料）</span><button class="btn sm ghost" type="button" data-copy>複製 SQL</button></div><pre class="code">' + highlight(text) + "</pre>" };
  }
  function fillSql(details, id, params) {
    var b = sqlBlock(id, params);
    var summary = details.querySelector("summary").outerHTML;
    details.innerHTML = summary + b.html;
    details._sql = b.text;
  }
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-copy]");
    if (!btn) return;
    var d = btn.closest("details.sql");
    copyText(d && d._sql || "");
  });
  function copyText(t) {
    var done = function () { toast("SQL 已複製"); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, fallback); else fallback();
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (err) { toast("這個瀏覽器不能自動複製，請手動選取"); }
      document.body.removeChild(ta);
    }
  }

  // ---------------------------------------------------------------- 匯出
  function exportData(kind, fmt) {
    var d = current[kind];
    if (!d) return;
    var cols = d.cols.map(function (c) { return { label: c[1], type: (c[2] || "text").replace(/0$/, "") }; });
    var rows = d.rows.map(function (r) { return d.cols.map(function (c) { return r[c[0]]; }); });
    var base = d.name + "_" + d.range.replace(/[^0-9\-]+/g, "_");
    if (fmt === "xlsx") {
      download(new Blob([X.build(d.name, d.name + "（" + d.range + "）晟禾精密五金・示範資料", cols, rows)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), base + ".xlsx");
    } else {
      var lines = [cols.map(function (c) { return csvCell(c.label); }).join(",")].concat(rows.map(function (r) {
        return r.map(function (v, i) { return csvCell(v === null || v === undefined ? "" : cols[i].type === "pct" && typeof v === "number" ? (v * 100).toFixed(1) + "%" : v); }).join(",");
      }));
      download(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), base + ".csv");
    }
    toast("已下載 " + d.name + (fmt === "xlsx" ? "（Excel）" : "（CSV）"));
  }
  function csvCell(v) { // 開頭是 = + - @ 的加 '，避免 Excel 當成公式
    var s = String(v);
    if (typeof v !== "number" && /^[=+\-@]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function download(blob, name) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-export]");
    if (b) exportData(b.dataset.export, b.dataset.fmt);
  });

  // ---------------------------------------------------------------- 期間
  function setPreset(p) {
    state.preset = p;
    if (p === "month") { state.start = R.monthStart(TODAY); state.end = TODAY; }
    if (p === "last") { state.end = R.eomonth(TODAY, -1); state.start = R.monthStart(state.end); }
    if (p === "quarter") { var m = +TODAY.slice(5, 7), q = Math.floor((m - 1) / 3) * 3 + 1; state.start = TODAY.slice(0, 5) + String(q).padStart(2, "0") + "-01"; state.end = TODAY; }
    if (p === "year") { state.start = TODAY.slice(0, 4) + "-01-01"; state.end = TODAY; }
    syncFilters(); render();
  }
  function syncFilters() {
    $("d-start").value = state.start; $("d-end").value = state.end;
    Array.prototype.forEach.call(document.querySelectorAll("#presets button"), function (b) { b.classList.toggle("on", b.dataset.p === state.preset); });
    var note = { overview: "營收和毛利算這段期間；應收、庫存、訂單算到結束那一天。", margin: "只算這段期間出貨的部分。", ar: "應收帳齡算到「結束」那一天。",
      stock: "週轉用這段期間的出貨速度算；現有庫存是結束那一天。", ship: "" }[state.tab] || "";
    $("filter-note").textContent = note;
  }
  function onDate() {
    var s = $("d-start").value, e = $("d-end").value, min = "2026-01-01";
    if (!s || !e) return;
    if (s > e) { var t = s; s = e; e = t; }
    if (s < min) s = min;
    if (e > TODAY) e = TODAY;
    if (s > TODAY) s = TODAY;
    state.start = s; state.end = e; state.preset = "custom";
    syncFilters(); render();
  }

  // ---------------------------------------------------------------- 各報表
  function renderOverview() {
    var t = R.shipmentTotal(db, state.start, state.end), aging = R.arAging(db, state.end);
    var ar = aging.reduce(function (a, r) { a.bal += r.Balance; a.od += r.Overdue; a.o60 += r.B3 + r.B4; return a; }, { bal: 0, od: 0, o60: 0 });
    var sv = R.stockValue(db, state.end), stockTotal = sv.rows.reduce(function (a, r) { return a + r.StockValue; }, 0);
    var low = R.lowStock(db, state.end), late = R.overdueOrders(db, state.end);
    var lastLen = R.daysBetween(state.start, state.end), prevEnd = R.addDays(state.start, -1), prevStart = R.addDays(prevEnd, -lastLen);
    var prev = prevStart >= "2026-01-01" ? R.shipmentTotal(db, prevStart, prevEnd) : null;
    $("ov-kpis").innerHTML =
      kpi("出貨金額（" + range() + "）", wan(t.Revenue), prev ? "比前一段 " + delta(t.Revenue, prev.Revenue) : t.Shipments + " 張出貨單") +
      kpi("毛利率", F.pct(t.GpPct), "毛利 " + F.money(t.GrossProfit)) +
      kpi("逾期應收", wan(ar.od), "其中超過 60 天 " + F.money(ar.o60), ar.o60 > 0 ? "warn" : "") +
      kpi("庫存金額", wan(stockTotal), "依標準成本，" + md(sv.date)) +
      kpi("低於安全庫存", low.length + " 項", low.length ? low.map(function (r) { return esc(r.ItemName); }).join("、") : "都夠", low.length ? "warn" : "good") +
      kpi("過交期未出貨", late.length + " 張", late.length ? "未出金額 " + F.money(late.reduce(function (a, r) { return a + r.OpenAmount; }, 0)) : "沒有", late.length ? "warn" : "good");

    var year = R.monthlyTrend(db, TODAY.slice(0, 4) + "-01-01", TODAY);
    $("ov-trend-sub").textContent = "到 " + md(TODAY) + "，本月還沒過完";
    columns($("ov-trend"), { labels: year.map(function (r) { return +r.Month.slice(5) + "月"; }), values: year.map(function (r) { return r.Revenue; }), fmt: "money",
      line: year.map(function (r) { return r.GpPct; }), lineLabel: "毛利率", hiLast: true });

    var items = [], margin = R.customerMargin(db, state.start, state.end).filter(function (r) { return r.Revenue > 0; });
    var over60 = R.arOver(db, state.end, 60);
    if (over60.length) items.push(["w", "!", "逾期超過 60 天的貨款 " + F.money(over60.reduce(function (a, r) { return a + r.Amount; }, 0)), over60.map(function (r) { return esc(r.CustomerName) + " " + F.money(r.Amount) + "（最久 " + r.MaxDays + " 天）"; }).join("、"), "ar"]);
    if (low.length) items.push(["w", "!", low.length + " 項低於安全庫存", low.map(function (r) { return esc(r.ItemName) + " 剩 " + F.num(r.QtyOnHand) + "／" + F.num(r.SafetyStock); }).join("、"), "stock"]);
    if (late.length) items.push(["a", "⏱", late.length + " 張訂單過了交期還沒出完", "最久的是 " + esc(late[0].CustomerName) + " " + esc(late[0].OrderNo) + "，晚 " + late[0].DaysLate + " 天", "ask:overdue_orders"]);
    if (margin.length) {
      var w = margin.slice().sort(function (a, b) { return a.GpPct - b.GpPct; })[0];
      if (t.GpPct - w.GpPct > 0.05) items.push(["a", "%", esc(w.CustomerName) + " 毛利率只有 " + F.pct(w.GpPct), "全公司平均 " + F.pct(t.GpPct) + "，營收 " + F.money(w.Revenue), "margin"]);
    }
    var slow = R.inventoryTurnover(db, TODAY.slice(0, 4) + "-01-01", state.end).filter(function (r) { return r.Slow; });
    if (slow.length) items.push(["a", "▣", slow.length + " 項呆滯庫存壓了 " + F.money(slow.reduce(function (a, r) { return a + r.StockValue; }, 0)), slow.map(function (r) { return esc(r.ItemName); }).join("、"), "stock:slow"]);
    if (!items.length) items.push(["o", "✓", "沒有需要特別注意的事", "", ""]);
    $("ov-watch-sub").textContent = "到 " + md(state.end);
    $("ov-watch").innerHTML = items.map(function (it) {
      return '<li><button type="button" data-go="' + it[4] + '"><span class="ic ' + it[0] + '">' + it[1] + "</span><div><b>" + it[2] + "</b><span>" + it[3] + "</span></div>" +
        (it[4] ? '<span class="go">看明細 →</span>' : "") + "</button></li>";
    }).join("");
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-go]");
    if (!b || !b.dataset.go) return;
    var g = b.dataset.go.split(":");
    if (g[0] === "ask") { show("ask"); ask(QS.QUESTIONS.filter(function (q) { return q.id === g[1]; })[0].text); return; }
    if (g[0] === "stock" && g[1]) state.stockFilter = g[1];
    show(g[0]);
  });

  function renderMargin() {
    var rows = R.customerMargin(db, state.start, state.end), t = R.shipmentTotal(db, state.start, state.end);
    var low = function (r) { return r.GpPct !== null && t.GpPct - r.GpPct > 0.05; };
    var top = rows[0], worst = rows.slice().sort(function (a, b) { return a.GpPct - b.GpPct; })[0];
    $("mg-kpis").innerHTML = kpi("營收（未稅）", wan(t.Revenue), range()) + kpi("毛利", wan(t.GrossProfit), "毛利率 " + F.pct(t.GpPct)) +
      (top ? kpi("毛利貢獻最多", esc(top.CustomerName), F.money(top.GrossProfit)) : "") +
      (worst ? kpi("毛利率最低", esc(worst.CustomerName), F.pct(worst.GpPct), low(worst) ? "warn" : "") : "");
    $("mg-sub").textContent = range() + "，" + rows.length + " 家客戶";
    var byPct = rows.slice().sort(function (a, b) { return b.GpPct - a.GpPct; });
    hbars($("mg-chart"), { labels: byPct.map(function (r) { return r.CustomerName; }), values: byPct.map(function (r) { return r.GpPct; }), fmt: "pct",
      highlightIf: function (i) { return low(byPct[i]); }, note: "毛利率，平均 " + F.pct(t.GpPct) });
    var cols = [["CustomerCode", "代號"], ["CustomerName", "客戶"], ["SalesRep", "業務"], ["Revenue", "營收", "money"], ["Cost", "成本", "money"], ["GrossProfit", "毛利", "money"],
      ["GpPct", "毛利率", "pct", { cls: function (r) { return low(r) ? "neg" : ""; } }]];
    table($("mg-table"), "margin", cols, rows, { total: { Revenue: t.Revenue, Cost: t.Cost, GrossProfit: t.GrossProfit, GpPct: t.GpPct } });
    current.margin = { name: "客戶毛利排名", range: state.start + "～" + state.end, cols: cols, rows: rows };
    fillSql(document.querySelector('[data-sql="customer_margin"]'), "customer_margin", { Start: state.start, End: state.end });
  }

  function renderAR() {
    var asOf = state.end, rows = R.arAging(db, asOf), inv = R.openInvoices(db, asOf).filter(function (i) { return i.DaysOverdue > 0; });
    var s = rows.reduce(function (a, r) { a.bal += r.Balance; a.od += r.Overdue; a.o60 += r.B3 + r.B4; a.b[0] += r.B0; a.b[1] += r.B1; a.b[2] += r.B2; a.b[3] += r.B3; a.b[4] += r.B4; return a; }, { bal: 0, od: 0, o60: 0, b: [0, 0, 0, 0, 0] });
    $("ar-kpis").innerHTML = kpi("應收總額（含稅）", wan(s.bal), "截至 " + md(asOf)) + kpi("已逾期", wan(s.od), s.bal ? "佔 " + F.pct(s.od / s.bal) : "", s.od ? "warn" : "good") +
      kpi("逾期超過 60 天", wan(s.o60), rows.filter(function (r) { return r.B3 + r.B4 > 0; }).length + " 家客戶", s.o60 ? "warn" : "good") +
      kpi("逾期帳款", inv.length + " 張", inv.length ? "最久 " + inv[0].DaysOverdue + " 天" : "");
    $("ar-sub").textContent = "截至 " + md(asOf);
    $("ar-legend").innerHTML = R.BUCKETS.map(function (b, i) { return '<span><i class="c' + i + '"></i>' + b + "</span>"; }).join("");
    var max = Math.max.apply(null, rows.map(function (r) { return r.Balance; })) || 1;
    $("ar-chart").innerHTML = '<div class="hbars">' + rows.map(function (r) {
      var segs = [r.B0, r.B1, r.B2, r.B3, r.B4].map(function (v, i) { return v ? '<i class="c' + i + '" style="width:' + v / r.Balance * 100 + '%" title="' + R.BUCKETS[i] + " " + F.money(v) + '"></i>' : ""; }).join("");
      return '<div class="l">' + esc(r.CustomerName) + '</div><div><div class="stack" style="width:' + Math.max(r.Balance / max * 100, 2) + '%">' + segs + '</div></div><div class="v">' + F.money(r.Balance) + "</div>";
    }).join("") + "</div>";
    var warnIf = function (k) { return { cls: function (r) { return r[k] > 0 ? "neg" : ""; } }; };
    var cols = [["CustomerCode", "代號"], ["CustomerName", "客戶"], ["B0", "未到期", "money0"], ["B1", "1–30 天", "money0"], ["B2", "31–60 天", "money0"], ["B3", "61–90 天", "money0", warnIf("B3")],
      ["B4", "90 天以上", "money0", warnIf("B4")], ["Balance", "應收合計", "money"], ["Overdue", "已逾期", "money0"], ["MaxDays", "最久逾期（天）", "int0"]];
    table($("ar-table"), "ar", cols, rows, { total: { B0: s.b[0], B1: s.b[1], B2: s.b[2], B3: s.b[3], B4: s.b[4], Balance: s.bal, Overdue: s.od } });
    current.ar = { name: "應收帳齡", range: "截至" + asOf, cols: cols, rows: rows };
    var icols = [["InvoiceNo", "帳款單號"], ["CustomerName", "客戶"], ["InvoiceDate", "出貨日", "date"], ["DueDate", "到期日", "date"], ["Total", "金額（含稅）", "money"], ["Paid", "已收", "money"],
      ["Balance", "未收", "money"], ["DaysOverdue", "逾期（天）", "int", { cls: function (r) { return r.DaysOverdue > 60 ? "neg" : ""; } }]];
    $("ar-inv-sub").textContent = inv.length + " 張，依逾期天數排序";
    table($("ar-inv"), "arinv", icols, inv);
    current.arinv = { name: "逾期帳款明細", range: "截至" + asOf, cols: icols, rows: inv };
    fillSql(document.querySelector('[data-sql="ar_aging"]'), "ar_aging", { AsOf: asOf });
  }

  function renderStock() {
    var all = R.inventoryTurnover(db, state.start, state.end), f = state.stockFilter;
    var rows = all.filter(function (r) { return f === "all" || (f === "slow" && r.Slow) || (f === "low" && r.Low); });
    var value = all.reduce(function (a, r) { return a + r.StockValue; }, 0), avgV = all.reduce(function (a, r) { return a + r.AvgStockValue; }, 0), cogs = all.reduce(function (a, r) { return a + r.Cogs; }, 0);
    var days = cogs ? Math.round(avgV / cogs * (R.daysBetween(state.start, state.end) + 1)) : null;
    var slow = all.filter(function (r) { return r.Slow; }), low = all.filter(function (r) { return r.Low; });
    $("st-kpis").innerHTML = kpi("庫存金額", wan(value), "依標準成本，" + md(R.stockAt(db, state.end).date)) +
      kpi("整體週轉天數", days === null ? "—" : days + " 天", "期間 " + range()) +
      kpi("呆滯品項", slow.length + " 項", "壓了 " + F.money(slow.reduce(function (a, r) { return a + r.StockValue; }, 0)), slow.length ? "warn" : "good") +
      kpi("低於安全庫存", low.length + " 項", low.map(function (r) { return esc(r.ItemName); }).join("、") || "都夠", low.length ? "warn" : "good");
    $("st-sub").textContent = range() + "，" + rows.length + " 項" + (R.daysBetween(state.start, state.end) < 85 ? "。期間短於一季時天數容易跳動，建議看「今年」" : "");
    Array.prototype.forEach.call(document.querySelectorAll("#st-filter button"), function (b) { b.classList.toggle("on", b.dataset.f === f); });
    var top = rows.slice(0, 10);
    hbars($("st-chart"), { labels: top.map(function (r) { return r.ItemName; }), values: top.map(function (r) { return Math.min(r.TurnoverDays === null ? 400 : r.TurnoverDays, 400); }),
      valueText: top.map(function (r) { return r.TurnoverDays === null ? "期間沒出貨" : r.TurnoverDays > 365 ? "一年以上" : r.TurnoverDays + " 天"; }),
      highlightIf: function (i) { return top[i].Slow; }, note: rows.length > 10 ? "週轉最慢的 10 項，其他在下面的表格" : "週轉天數" });
    var tag = function (r) { return (r.Slow ? '<span class="tag w">呆滯</span>' : "") + (r.Low ? '<span class="tag a">低於安全庫存</span>' : ""); };
    var cols = [["ItemCode", "料號"], ["ItemName", "品名", "", { tag: tag }], ["Category", "類別"], ["QtyOnHand", "現有數量", "int"], ["SafetyStock", "安全庫存", "int"],
      ["StockValue", "庫存金額", "money"], ["AvgStockValue", "平均庫存金額", "money"], ["Cogs", "期間出貨成本", "money"], ["TurnoverDays", "週轉天數", "int"]];
    table($("st-table"), "stock", cols, rows);
    current.stock = { name: "庫存週轉", range: state.start + "～" + state.end, cols: cols, rows: rows };
    fillSql(document.querySelector('[data-sql="inventory_turnover"]'), "inventory_turnover", { Start: state.start, End: state.end });
  }
  document.getElementById("st-filter").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    state.stockFilter = b.dataset.f; renderStock();
  });

  function renderShip() {
    var t = R.shipmentTotal(db, state.start, state.end), list = R.shipmentList(db, state.start, state.end), byDay = R.shipmentByDay(db, state.start, state.end);
    var len = R.daysBetween(state.start, state.end), prevEnd = R.addDays(state.start, -1), prevStart = R.addDays(prevEnd, -len);
    var prev = prevStart >= "2026-01-01" ? R.shipmentTotal(db, prevStart, prevEnd) : null;
    var cust = {}; list.forEach(function (s) { cust[s.CustomerName] = 1; });
    $("sh-kpis").innerHTML = kpi("出貨金額（未稅）", wan(t.Revenue), prev ? "前一段（" + md(prevStart) + "–" + md(prevEnd) + "）" + delta(t.Revenue, prev.Revenue) : range()) +
      kpi("出貨單", t.Shipments + " 張", Object.keys(cust).length + " 家客戶") + kpi("毛利率", F.pct(t.GpPct), "毛利 " + F.money(t.GrossProfit)) +
      kpi("平均每張", t.Shipments ? F.money(t.Revenue / t.Shipments) : "—", "");
    $("sh-sub").textContent = range();
    if (byDay.length > 62) { // 期間太長就改成每月
      var m = R.monthlyTrend(db, state.start, state.end);
      columns($("sh-chart"), { labels: m.map(function (r) { return +r.Month.slice(5) + "月"; }), values: m.map(function (r) { return r.Revenue; }), fmt: "money", barLabel: "每月出貨金額" });
    } else {
      columns($("sh-chart"), { labels: byDay.map(function (r) { return md(r.ShipDate); }), values: byDay.map(function (r) { return r.Revenue; }), fmt: "money", barLabel: "每天出貨金額" });
    }
    $("sh-sub2").textContent = list.length + " 張";
    var cols = [["ShipDate", "出貨日", "date"], ["ShipmentNo", "出貨單"], ["OrderNo", "訂單"], ["CustomerName", "客戶"], ["Lines", "品項數", "int"], ["Revenue", "金額", "money"], ["GrossProfit", "毛利", "money"], ["GpPct", "毛利率", "pct"]];
    table($("sh-table"), "ship", cols, list, { total: { Revenue: t.Revenue, GrossProfit: t.GrossProfit, GpPct: t.GpPct } });
    current.ship = { name: "出貨明細", range: state.start + "～" + state.end, cols: cols, rows: list };
    fillSql(document.querySelector('[data-sql="shipments"]'), "shipments", { Start: state.start, End: state.end });
  }

  // ---------------------------------------------------------------- 用中文問資料
  var asked = 0;
  function renderChips() {
    $("ask-chips").innerHTML = QS.QUESTIONS.map(function (q) { return '<button type="button" class="chip" data-q="' + esc(q.text) + '">' + esc(q.text) + "</button>"; }).join("");
  }
  $("ask-chips").addEventListener("click", function (e) {
    var b = e.target.closest("[data-q]"); if (!b) return;
    $("ask-input").value = b.dataset.q; ask(b.dataset.q);
  });
  $("ask-form").addEventListener("submit", function (e) { e.preventDefault(); ask($("ask-input").value); });
  function ask(text) {
    text = String(text || "").trim();
    if (!text) { $("ask-input").focus(); return; }
    var m = QS.match(text), out = $("ask-out"), id = "qa" + (++asked), html;
    if (!m.best) {
      var sugg = (m.near.length ? m.near : QS.QUESTIONS.slice(0, 3));
      html = '<div class="qa" id="' + id + '"><div class="q"><span>' + esc(text) + '</span></div><div class="a"><div class="card miss"><p><b>示範版還不認得這個問題。</b></p><p class="hint">這裡沒有接 AI，只認得預先準備的 12 個問題。實際導入後，AI 會把任何問題轉成 SQL 去查。你可以試試：</p><div class="chips">' +
        sugg.map(function (q) { return '<button type="button" class="chip" data-q="' + esc(q.text) + '">' + esc(q.text) + "</button>"; }).join("") + "</div></div></div></div>";
      out.insertAdjacentHTML("afterbegin", html);
      out.querySelector("#" + id + " .chips").addEventListener("click", function (e) { var b = e.target.closest("[data-q]"); if (b) { $("ask-input").value = b.dataset.q; ask(b.dataset.q); } });
      trim(); scrollTo(id); return;
    }
    var a = QS.answer(db, m.best);
    var shown = m.best.text !== text ? '<p class="src">理解成：「' + esc(m.best.text) + "」</p>" : "";
    html = '<div class="qa" id="' + id + '"><div class="q"><span>' + esc(text) + '</span></div><div class="a"><div class="card">' + shown +
      '<p class="ans">' + esc(a.answer) + '</p><div class="qa-chart"></div><div class="card-h" style="margin:16px 0 8px"><h2 style="font-size:16px">' + esc(QY.Q[a.query].title) + '</h2><span class="sub">' + a.rows.length + ' 筆</span>' +
      '<div class="card-tools"><button class="btn sm ghost" type="button" data-export="' + id + '" data-fmt="xlsx">匯出 Excel</button></div></div>' +
      '<div class="tbl-wrap qa-table"></div><details class="sql" open><summary>這個答案背後的 SQL</summary></details>' +
      '<p class="src" style="margin:10px 0 0">示範資料到 ' + md(TODAY) + "。示範版的答案用預先準備的規則算出來，跟上面這支 SQL 在 SQL Server 跑的結果一樣。</p></div></div></div>";
    out.insertAdjacentHTML("afterbegin", html);
    var box = $(id);
    chart(box.querySelector(".qa-chart"), a.chart);
    table(box.querySelector(".qa-table"), id, a.cols, a.rows);
    fillSql(box.querySelector("details.sql"), a.query, a.params);
    current[id] = { name: m.best.text.replace(/[？?]/g, "").slice(0, 28), range: "資料到" + TODAY, cols: a.cols, rows: a.rows };
    trim(); scrollTo(id);
  }
  function trim() { // 只留最近 4 題，避免頁面越來越長
    var all = $("ask-out").querySelectorAll(".qa"); for (var i = 4; i < all.length; i++) all[i].remove();
  }
  function scrollTo(id) {
    var el = $(id); if (!el) return;
    var top = el.getBoundingClientRect().top + window.scrollY - 130;
    window.scrollTo({ top: top, behavior: "smooth" });
  }

  // ---------------------------------------------------------------- 怎麼運作：資料表清單
  function renderSchema() {
    var desc = { Customers: "客戶、業務、月結天數", Items: "品項、標準成本、牌價、安全庫存", SalesOrders: "訂單、交期", SalesOrderLines: "訂單明細", Shipments: "出貨單",
      ShipmentLines: "出貨明細：銷貨收入、銷貨成本", InventorySnapshots: "每月月底和今天的庫存", ARInvoices: "應收帳款（含稅）", ARReceipts: "收款紀錄" };
    $("how-schema").innerHTML = Object.keys(desc).map(function (k) {
      return "<div><b>" + k + "</b>" + desc[k] + "，" + F.num(window.ERP_DATA.tables[k].rows.length) + " 筆</div>";
    }).join("");
  }

  // ---------------------------------------------------------------- 分頁
  var renders = { overview: renderOverview, margin: renderMargin, ar: renderAR, stock: renderStock, ship: renderShip };
  function show(tab, noHash) {
    if (!document.getElementById("tab-" + tab)) tab = "overview";
    state.tab = tab;
    Array.prototype.forEach.call(document.querySelectorAll(".tab"), function (b) { var on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    Array.prototype.forEach.call(document.querySelectorAll(".pane"), function (p) { p.classList.toggle("on", p.id === "tab-" + tab); });
    $("filters").hidden = tab === "ask" || tab === "how";
    syncFilters(); render();
    if (!noHash) { try { history.replaceState(null, "", "#" + tab); } catch (e) { /* file:// 開啟時有些瀏覽器不准改網址 */ } }
    var active = document.querySelector('.tab[data-tab="' + tab + '"]'); if (active && active.scrollIntoView) active.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (!noHash) window.scrollTo(0, 0);
  }
  function render() { if (renders[state.tab]) renders[state.tab](); }
  Array.prototype.forEach.call(document.querySelectorAll(".tab"), function (b) { b.addEventListener("click", function () { show(b.dataset.tab); }); });
  $("presets").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) setPreset(b.dataset.p); });
  $("d-start").addEventListener("change", onDate);
  $("d-end").addEventListener("change", onDate);
  $("d-start").min = $("d-end").min = "2026-01-01";
  $("d-start").max = $("d-end").max = TODAY;
  $("asof-top").textContent = TODAY.replace(/-/g, "/");

  renderChips(); renderSchema();
  show((location.hash || "#overview").slice(1), true);
  window.addEventListener("hashchange", function () { show(location.hash.slice(1), true); });
})();
