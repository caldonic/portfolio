// 「用中文問資料」的示範題庫。
// 示範版沒有接 AI：只認得下面這些預先準備好的問題（換個說法也可以，靠關鍵字比對）。
// 每一題都是用 js/reports.js 從示範資料即時算出答案，SQL 是 js/queries.js 裡同一支。
// 實際導入時，這一層換成 AI：把老闆的問題轉成 SQL、檢查只能查詢後，用唯讀帳號在客戶內網執行。
(function (g) {
  "use strict";
  var R = g.ERP_REPORTS || (typeof require !== "undefined" ? require("./reports.js") : null);

  // ---------- 格式
  function money(n) { return "NT$" + Math.round(n).toLocaleString("en-US"); }
  function num(n) { return Math.round(n).toLocaleString("en-US"); }
  function pct(x, d) { return x === null || x === undefined ? "—" : (x * 100).toFixed(d === undefined ? 1 : d) + "%"; }
  function md(s) { return +s.slice(5, 7) + "/" + +s.slice(8, 10); }
  function monthName(s) { return +s.slice(5, 7) + " 月"; }

  // 示範資料的「今天」和常用期間
  function periods(today) {
    var thisStart = R.monthStart(today), lastEnd = R.eomonth(today, -1), lastStart = R.monthStart(lastEnd);
    var lastSame = lastEnd.slice(0, 8) + today.slice(8);
    if (lastSame > lastEnd) lastSame = lastEnd;
    return { today: today, thisStart: thisStart, lastStart: lastStart, lastEnd: lastEnd, lastSame: lastSame, yearStart: today.slice(0, 4) + "-01-01" };
  }

  var QUESTIONS = [
    {
      id: "low_margin_last_month", text: "上個月哪個客戶毛利率最低？",
      keys: [["毛利"], ["最低", "最差", "最少", "最小", "最爛", "偏低", "低"], ["客戶", "哪家", "哪個", "誰"]],
      build: function (db, P) {
        var rows = R.customerMargin(db, P.lastStart, P.lastEnd).slice().sort(function (a, b) { return a.GpPct - b.GpPct; });
        var t = R.shipmentTotal(db, P.lastStart, P.lastEnd), w = rows[0];
        var rank = rows.slice().sort(function (a, b) { return b.Revenue - a.Revenue; }).indexOf(w) + 1;
        return {
          query: "customer_margin", params: { Start: P.lastStart, End: P.lastEnd },
          answer: "上個月（" + monthName(P.lastStart) + "）毛利率最低的是「" + w.CustomerName + "」，" + pct(w.GpPct) +
            "，比全公司平均 " + pct(t.GpPct) + " 低 " + ((t.GpPct - w.GpPct) * 100).toFixed(1) + " 個百分點；它的營收排第 " + rank + "（" + money(w.Revenue) + "）。",
          chart: { type: "hbar", fmt: "pct", labels: rows.map(function (r) { return r.CustomerName; }), values: rows.map(function (r) { return r.GpPct; }), highlight: 0 },
          cols: [["CustomerName", "客戶"], ["SalesRep", "業務"], ["Revenue", "營收", "money"], ["GrossProfit", "毛利", "money"], ["GpPct", "毛利率", "pct"]],
          rows: rows,
        };
      },
    },
    {
      id: "shipments_this_month", text: "本月出貨金額多少？跟上個月同期比呢？",
      keys: [["出貨", "銷貨", "營收", "出了多少", "業績"], ["本月", "這個月", "這月", "當月", "12 月", "12月"]],
      build: function (db, P) {
        var a = R.shipmentTotal(db, P.thisStart, P.today), b = R.shipmentTotal(db, P.lastStart, P.lastSame);
        var diff = b.Revenue ? (a.Revenue - b.Revenue) / b.Revenue : null;
        var rows = [
          { Period: "本月（" + md(P.thisStart) + "–" + md(P.today) + "）", Shipments: a.Shipments, Revenue: a.Revenue, GrossProfit: a.GrossProfit, GpPct: a.GpPct },
          { Period: "上個月同期（" + md(P.lastStart) + "–" + md(P.lastSame) + "）", Shipments: b.Shipments, Revenue: b.Revenue, GrossProfit: b.GrossProfit, GpPct: b.GpPct },
        ];
        return {
          query: "shipment_compare", params: { ThisStart: P.thisStart, AsOf: P.today, LastStart: P.lastStart, LastSameDay: P.lastSame },
          answer: "本月到 " + md(P.today) + " 出貨 " + money(a.Revenue) + "（" + a.Shipments + " 張出貨單），上個月同期是 " + money(b.Revenue) +
            "，" + (diff >= 0 ? "多了 " : "少了 ") + pct(Math.abs(diff)) + "。本月毛利率 " + pct(a.GpPct) + "。",
          chart: { type: "hbar", fmt: "money", labels: ["本月", "上個月同期"], values: [a.Revenue, b.Revenue], highlight: 0 },
          cols: [["Period", "期間"], ["Shipments", "出貨單", "int"], ["Revenue", "出貨金額", "money"], ["GrossProfit", "毛利", "money"], ["GpPct", "毛利率", "pct"]],
          rows: rows,
        };
      },
    },
    {
      id: "ar_over_60", text: "哪些客戶的貨款逾期超過 60 天？",
      keys: [["逾期", "拖", "欠", "沒付", "未收", "應收", "貨款", "帳款", "收不回"], ["60", "六十", "兩個月", "2 個月", "很久", "超過", "最久"]],
      build: function (db, P) {
        var rows = R.arOver(db, P.today, 60), total = rows.reduce(function (t, r) { return t + r.Amount; }, 0);
        return {
          query: "ar_over60", params: { AsOf: P.today },
          answer: rows.length ? "有 " + rows.length + " 家，合計 " + money(total) + "（含稅）：" + rows.map(function (r) {
            return r.CustomerName + " " + money(r.Amount) + "，最久的一張逾期 " + r.MaxDays + " 天";
          }).join("；") + "。" : "目前沒有逾期超過 60 天的應收。",
          chart: { type: "hbar", fmt: "money", labels: rows.map(function (r) { return r.CustomerName; }), values: rows.map(function (r) { return r.Amount; }), highlight: 0 },
          cols: [["CustomerName", "客戶"], ["SalesRep", "業務"], ["Invoices", "張數", "int"], ["Amount", "逾期 60 天以上", "money"], ["MaxDays", "最久逾期（天）", "int"]],
          rows: rows,
        };
      },
    },
    {
      id: "low_stock", text: "哪些品項庫存低於安全庫存？",
      keys: [["庫存", "存貨", "料", "貨"], ["安全", "不足", "不夠", "缺", "低於", "快沒", "補貨"]],
      build: function (db, P) {
        var rows = R.lowStock(db, P.today);
        return {
          query: "low_stock", params: { AsOf: P.today },
          answer: rows.length ? "有 " + rows.length + " 項：" + rows.map(function (r) {
            return r.ItemName + "：剩 " + num(r.QtyOnHand) + " " + r.Unit + "（安全庫存 " + num(r.SafetyStock) + "），還沒出貨的訂單要 " + num(r.OpenDemand) + " " + r.Unit;
          }).join("；") + "。" : "目前所有品項都在安全庫存以上。",
          chart: { type: "hbar", fmt: "pct0", labels: rows.map(function (r) { return r.ItemName; }), values: rows.map(function (r) { return r.QtyOnHand / r.SafetyStock; }), highlight: 0, note: "現有庫存 ÷ 安全庫存" },
          cols: [["ItemCode", "料號"], ["ItemName", "品名"], ["QtyOnHand", "現有庫存", "int"], ["SafetyStock", "安全庫存", "int"], ["Shortage", "差多少", "int"], ["OpenDemand", "未出貨訂單需求", "int"]],
          rows: rows,
        };
      },
    },
    {
      id: "top5_customers", text: "今年營收前五大客戶是誰？",
      keys: [["營收", "業績", "銷售", "買最多", "貢獻", "大客戶", "客戶"], ["前五", "前 5", "前5", "top", "最大", "前幾", "最多", "排名"]],
      build: function (db, P) {
        var rows = R.topCustomers(db, P.yearStart, P.today, 5), share = rows.reduce(function (t, r) { return t + r.Share; }, 0);
        return {
          query: "top_customers", params: { Start: P.yearStart, End: P.today },
          answer: "今年（到 " + md(P.today) + "）前五大是：" + rows.map(function (r, i) { return (i + 1) + ". " + r.CustomerName + " " + money(r.Revenue); }).join("、") +
            "。這五家佔全年營收 " + pct(share) + "。",
          chart: { type: "hbar", fmt: "money", labels: rows.map(function (r) { return r.CustomerName; }), values: rows.map(function (r) { return r.Revenue; }) },
          cols: [["CustomerName", "客戶"], ["SalesRep", "業務"], ["Revenue", "營收（未稅）", "money"], ["Share", "佔全年", "pct"]],
          rows: rows,
        };
      },
    },
    {
      id: "slow_stock", text: "哪些庫存放最久、週轉最慢？",
      keys: [["庫存", "存貨", "料", "貨"], ["週轉", "周轉", "最久", "呆滯", "最慢", "賣不掉", "放很久", "積壓", "滯銷"]],
      build: function (db, P) {
        var all = R.inventoryTurnover(db, P.yearStart, P.today), rows = all.filter(function (r) { return r.Slow; });
        var v = rows.reduce(function (t, r) { return t + r.StockValue; }, 0);
        var others = all.filter(function (r) { return !r.Slow && r.TurnoverDays !== null; }).map(function (r) { return r.TurnoverDays; });
        var dtext = function (d) { return d === null ? "今年沒出貨" : d > 365 ? "超過一年" : "約 " + num(d) + " 天"; };
        var top = all.slice(0, 10);
        return {
          query: "inventory_turnover", params: { Start: P.yearStart, End: P.today },
          answer: "照今年的出貨速度，有 " + rows.length + " 項要放半年以上才賣得完，現在共壓了 " + money(v) + "：" + rows.map(function (r) {
            return r.ItemName + "（" + dtext(r.TurnoverDays) + "，" + money(r.StockValue) + "）";
          }).join("、") + "。其他品項在 " + Math.min.apply(null, others) + "–" + Math.max.apply(null, others) + " 天之間。",
          chart: { type: "hbar", fmt: "days", labels: top.map(function (r) { return r.ItemName; }), values: top.map(function (r) { return Math.min(r.TurnoverDays === null ? 400 : r.TurnoverDays, 400); }),
            valueText: top.map(function (r) { return r.TurnoverDays === null || r.TurnoverDays > 365 ? "一年以上" : r.TurnoverDays + " 天"; }),
            highlightIf: function (i) { return top[i].Slow; }, note: "週轉天數，最慢的 10 項" },
          cols: [["ItemCode", "料號"], ["ItemName", "品名"], ["QtyOnHand", "現有數量", "int"], ["StockValue", "庫存金額", "money"], ["Cogs", "今年出貨成本", "money"], ["TurnoverDays", "週轉天數", "int"]],
          rows: rows,
        };
      },
    },
    {
      id: "monthly_trend", text: "今年每個月的營收和毛利率走勢？",
      keys: [["每月", "每個月", "月份", "逐月", "走勢", "趨勢", "各月"]],
      build: function (db, P) {
        var rows = R.monthlyTrend(db, P.yearStart, P.today), t = R.shipmentTotal(db, P.yearStart, P.today);
        var hi = rows.slice().sort(function (a, b) { return b.Revenue - a.Revenue; })[0], lo = rows.slice().sort(function (a, b) { return a.Revenue - b.Revenue; })[0];
        var gp = rows.slice().sort(function (a, b) { return a.GpPct - b.GpPct; })[0];
        return {
          query: "monthly_trend", params: { Start: P.yearStart, End: P.today },
          answer: "今年到 " + md(P.today) + " 累計營收 " + money(t.Revenue) + "，毛利率 " + pct(t.GpPct) + "。營收最高是 " + (+hi.Month.slice(5)) + " 月（" + money(hi.Revenue) +
            "），最低是 " + (+lo.Month.slice(5)) + " 月（" + money(lo.Revenue) + "）；毛利率最低的是 " + (+gp.Month.slice(5)) + " 月，" + pct(gp.GpPct) + "。" +
            (P.today < R.eomonth(P.today, 0) ? "本月還沒過完。" : ""),
          chart: { type: "col", fmt: "money", labels: rows.map(function (r) { return +r.Month.slice(5) + "月"; }), values: rows.map(function (r) { return r.Revenue; }), line: rows.map(function (r) { return r.GpPct; }), lineLabel: "毛利率" },
          cols: [["Month", "月份"], ["Revenue", "營收", "money"], ["GrossProfit", "毛利", "money"], ["GpPct", "毛利率", "pct"]],
          rows: rows,
        };
      },
    },
    {
      id: "overdue_orders", text: "哪些訂單過了交期還沒出完貨？",
      keys: [["訂單", "交期", "交貨", "單子"], ["延遲", "過了", "逾期", "還沒", "遲", "超過", "落後", "趕不上", "延誤"]],
      build: function (db, P) {
        var rows = R.overdueOrders(db, P.today), amt = rows.reduce(function (t, r) { return t + r.OpenAmount; }, 0);
        return {
          query: "overdue_orders", params: { AsOf: P.today },
          answer: rows.length ? "有 " + rows.length + " 張訂單過了交期還沒出完，還沒出的金額共 " + money(amt) + "。最久的是 " + rows[0].CustomerName + " 的 " + rows[0].OrderNo +
            "，交期 " + md(rows[0].DueDate) + "，已經晚 " + rows[0].DaysLate + " 天。" : "目前沒有過了交期還沒出貨的訂單。",
          chart: { type: "hbar", fmt: "days", labels: rows.map(function (r) { return r.OrderNo + " " + r.CustomerName; }), values: rows.map(function (r) { return r.DaysLate; }), highlight: 0, note: "晚了幾天" },
          cols: [["OrderNo", "訂單"], ["CustomerName", "客戶"], ["DueDate", "交期", "date"], ["DaysLate", "晚了（天）", "int"], ["OpenLines", "未出品項", "int"], ["OpenAmount", "未出金額", "money"]],
          rows: rows,
        };
      },
    },
    {
      id: "rep_ranking", text: "這個月業務業績排名？",
      keys: [["業務", "業務員", "銷售員"], ["業績", "排名", "最多", "營收", "誰"]],
      build: function (db, P) {
        var rows = R.repRanking(db, P.thisStart, P.today);
        return {
          query: "rep_ranking", params: { Start: P.thisStart, End: P.today },
          answer: "本月到 " + md(P.today) + "：" + rows.map(function (r, i) { return (i + 1) + ". " + r.SalesRep + " " + money(r.Revenue) + "（毛利率 " + pct(r.GpPct) + "）"; }).join("、") + "。",
          chart: { type: "hbar", fmt: "money", labels: rows.map(function (r) { return r.SalesRep; }), values: rows.map(function (r) { return r.Revenue; }) },
          cols: [["SalesRep", "業務"], ["Revenue", "業績（未稅）", "money"], ["GrossProfit", "毛利", "money"], ["GpPct", "毛利率", "pct"]],
          rows: rows,
        };
      },
    },
    {
      id: "category_margin", text: "哪一類產品毛利率最高？",
      keys: [["類", "類別", "品類", "產品線"], ["毛利"]],
      build: function (db, P) {
        var rows = R.categoryMargin(db, P.yearStart, P.today);
        return {
          query: "category_margin", params: { Start: P.yearStart, End: P.today },
          answer: "今年毛利率最高的是「" + rows[0].Category + "」，" + pct(rows[0].GpPct) + "；最低的是「" + rows[rows.length - 1].Category + "」，" + pct(rows[rows.length - 1].GpPct) +
            "。營收最大的類別是「" + rows.slice().sort(function (a, b) { return b.Revenue - a.Revenue; })[0].Category + "」。",
          chart: { type: "hbar", fmt: "pct", labels: rows.map(function (r) { return r.Category; }), values: rows.map(function (r) { return r.GpPct; }), highlight: 0 },
          cols: [["Category", "類別"], ["Revenue", "營收", "money"], ["GrossProfit", "毛利", "money"], ["GpPct", "毛利率", "pct"]],
          rows: rows,
        };
      },
    },
    {
      id: "payment_days", text: "客戶平均幾天付款？誰最慢？",
      keys: [["付款", "收款", "收錢", "付錢", "入帳", "匯款", "票期"], ["天", "慢", "多久", "平均", "準時"]],
      build: function (db, P) {
        var rows = R.paymentDays(db, P.yearStart, P.today), late = rows.filter(function (r) { return r.AvgLateDays > 10; });
        return {
          query: "payment_days", params: { Start: P.yearStart, End: P.today },
          answer: "今年收到的款，最慢的是「" + rows[0].CustomerName + "」：月結 " + rows[0].PaymentTermDays + " 天，平均比到期日晚 " + rows[0].AvgLateDays + " 天才付。" +
            "平均晚超過 10 天的有 " + late.length + " 家：" + late.map(function (r) { return r.CustomerName; }).join("、") + "。",
          chart: { type: "hbar", fmt: "days", labels: rows.map(function (r) { return r.CustomerName; }), values: rows.map(function (r) { return r.AvgLateDays; }), highlightIf: function (i) { return rows[i].AvgLateDays > 10; }, note: "比到期日平均晚幾天" },
          cols: [["CustomerName", "客戶"], ["PaymentTermDays", "月結天數", "int"], ["AvgDays", "出貨後平均幾天收到", "int"], ["AvgLateDays", "比到期日晚（天）", "int"], ["Amount", "今年收款", "money"]],
          rows: rows,
        };
      },
    },
    {
      id: "stock_value", text: "現在庫存總共值多少錢？哪些品項最多？",
      keys: [["庫存", "存貨"], ["金額", "多少錢", "值", "價值", "總共", "總額", "佔最多"]],
      build: function (db, P) {
        var r = R.stockValue(db, P.today), rows = r.rows, total = rows.reduce(function (t, x) { return t + x.StockValue; }, 0);
        rows.forEach(function (x) { x.Share = total ? x.StockValue / total : 0; });
        var top3 = rows.slice(0, 3);
        return {
          query: "stock_value", params: { AsOf: P.today },
          answer: "截至 " + md(r.date) + "，庫存照標準成本算共 " + money(total) + "。最多的三項是 " + top3.map(function (x) { return x.ItemName + " " + money(x.StockValue); }).join("、") +
            "，合計佔 " + pct(top3.reduce(function (t, x) { return t + x.Share; }, 0)) + "。",
          chart: { type: "hbar", fmt: "money", labels: rows.slice(0, 8).map(function (x) { return x.ItemName; }), values: rows.slice(0, 8).map(function (x) { return x.StockValue; }), note: "前 8 項" },
          cols: [["ItemCode", "料號"], ["ItemName", "品名"], ["Category", "類別"], ["QtyOnHand", "數量", "int"], ["StockValue", "庫存金額", "money"], ["Share", "佔比", "pct"]],
          rows: rows,
        };
      },
    },
  ];

  // ---------- 比對：把問題標準化後，看每一題的關鍵字組有沒有都出現
  function norm(s) {
    return String(s || "").toLowerCase()
      .replace(/[\uff01-\uff5e]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); })
      .replace(/[\s,.?!，。？！、：:；;「」『』（）()]/g, "")
      .replace(/周轉/g, "週轉").replace(/臺/g, "台");
  }
  function match(text) {
    var t = norm(text), scored = [];
    if (!t) return { best: null, near: [] };
    QUESTIONS.forEach(function (q) {
      if (norm(q.text) === t) { scored.push({ q: q, hit: 99, all: true, len: 99 }); return; }
      var hit = 0, len = 0;
      q.keys.forEach(function (group) {
        var found = group.filter(function (k) { return t.indexOf(norm(k)) >= 0; });
        if (found.length) { hit++; len += Math.max.apply(null, found.map(function (k) { return norm(k).length; })); }
      });
      scored.push({ q: q, hit: hit, all: hit === q.keys.length, len: len, ratio: hit / q.keys.length });
    });
    var full = scored.filter(function (s) { return s.all; }).sort(function (a, b) { return b.hit - a.hit || b.len - a.len; });
    var near = scored.filter(function (s) { return !s.all && s.hit > 0; }).sort(function (a, b) { return b.ratio - a.ratio || b.len - a.len; }).slice(0, 3).map(function (s) { return s.q; });
    return { best: full.length ? full[0].q : null, near: near };
  }

  function answer(db, q) {
    var a = q.build(db, periods(db.today));
    a.id = q.id; a.text = q.text;
    return a;
  }

  var api = { QUESTIONS: QUESTIONS, match: match, answer: answer, periods: periods, norm: norm, fmt: { money: money, num: num, pct: pct, md: md } };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.ERP_QUESTIONS = api;
})(typeof window !== "undefined" ? window : globalThis);
