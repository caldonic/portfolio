// 報表計算規則。網頁和測試都用這一支，規則跟 sql/03_reports.sql 一模一樣
// （tests/sql_check.py 會把同一份 SQL 跑一遍，跟這裡的答案對數字）。
(function (g) {
  "use strict";

  // ---------- 日期（全部用 "YYYY-MM-DD" 字串，避免時區問題）
  function d2n(s) { return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5; }
  function n2d(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  function eomonth(s, add) { // 跟 SQL Server 的 EOMONTH(date, add) 一樣
    var y = +s.slice(0, 4), m = +s.slice(5, 7) - 1 + (add || 0);
    return n2d(Date.UTC(y, m + 1, 0) / 864e5);
  }
  function addDays(s, n) { return n2d(d2n(s) + n); }
  function daysBetween(a, b) { return d2n(b) - d2n(a); } // DATEDIFF(day, a, b)
  function monthStart(s) { return s.slice(0, 8) + "01"; }
  // 四捨五入跟 SQL Server 的 ROUND 一樣（負數也是遠離 0）
  function round(x) { return x < 0 ? -Math.round(-x) : Math.round(x); }
  // 數量 × 單價（單價最多一位小數），用整數算避免浮點誤差
  function money(qty, price) { return round(qty * Math.round(price * 10) / 10); }

  // ---------- 把資料表變成物件陣列，並建索引
  function load(data) {
    var db = { today: data.today, company: data.company };
    Object.keys(data.tables).forEach(function (name) {
      var t = data.tables[name];
      db[name] = t.rows.map(function (r) {
        var o = {};
        t.columns.forEach(function (c, i) { o[c] = r[i]; });
        return o;
      });
    });
    db.customer = {}; db.Customers.forEach(function (c) { db.customer[c.CustomerId] = c; });
    db.item = {}; db.Items.forEach(function (i) { db.item[i.ItemId] = i; });
    db.shipment = {}; db.Shipments.forEach(function (s) { db.shipment[s.ShipmentId] = s; });
    db.order = {}; db.SalesOrders.forEach(function (o) { db.order[o.OrderId] = o; });
    db.invoice = {}; db.ARInvoices.forEach(function (i) { db.invoice[i.InvoiceId] = i; });
    // 出貨明細帶上出貨日、客戶，後面的報表都從這裡算
    db.lines = db.ShipmentLines.map(function (l) {
      var s = db.shipment[l.ShipmentId];
      return { ShipDate: s.ShipDate, CustomerId: s.CustomerId, ShipmentId: l.ShipmentId, ShipmentNo: s.ShipmentNo,
        OrderId: l.OrderId, OrderLineNum: l.OrderLineNum, ItemId: l.ItemId, Qty: l.Qty, Amount: l.Amount, CostAmount: l.CostAmount };
    });
    return db;
  }

  function linesIn(db, start, end) {
    return db.lines.filter(function (l) { return l.ShipDate >= start && l.ShipDate <= end; });
  }
  function groupSum(rows, keyFn, init) {
    var map = {}, order = [];
    rows.forEach(function (r) {
      var k = keyFn(r);
      if (!map[k]) { map[k] = init(r); order.push(k); }
      map[k].Revenue += r.Amount; map[k].Cost += r.CostAmount;
    });
    return order.map(function (k) { return finishGp(map[k]); });
  }
  function finishGp(o) {
    o.GrossProfit = o.Revenue - o.Cost;
    o.GpPct = o.Revenue ? o.GrossProfit / o.Revenue : null;
    return o;
  }

  // ---------- 1. 客戶毛利排名
  function customerMargin(db, start, end) {
    var rows = groupSum(linesIn(db, start, end), function (l) { return l.CustomerId; }, function (l) {
      var c = db.customer[l.CustomerId];
      return { CustomerCode: c.CustomerCode, CustomerName: c.CustomerName, SalesRep: c.SalesRep, Revenue: 0, Cost: 0 };
    });
    return rows.sort(function (a, b) { return b.GrossProfit - a.GrossProfit || cmp(a.CustomerCode, b.CustomerCode); });
  }

  // ---------- 2. 出貨（期間內每張出貨單）
  function shipmentList(db, start, end) {
    var byShip = {}, list = [];
    linesIn(db, start, end).forEach(function (l) {
      if (!byShip[l.ShipmentId]) {
        var s = db.shipment[l.ShipmentId], c = db.customer[s.CustomerId];
        byShip[l.ShipmentId] = { ShipDate: s.ShipDate, ShipmentNo: s.ShipmentNo, OrderNo: db.order[s.OrderId].OrderNo,
          CustomerName: c.CustomerName, Lines: 0, Revenue: 0, Cost: 0 };
        list.push(byShip[l.ShipmentId]);
      }
      var r = byShip[l.ShipmentId];
      r.Lines += 1; r.Revenue += l.Amount; r.Cost += l.CostAmount;
    });
    list.forEach(finishGp);
    return list.sort(function (a, b) { return cmp(a.ShipDate, b.ShipDate) || cmp(a.ShipmentNo, b.ShipmentNo); });
  }
  function shipmentByDay(db, start, end) {
    var map = {};
    linesIn(db, start, end).forEach(function (l) { map[l.ShipDate] = (map[l.ShipDate] || 0) + l.Amount; });
    var out = [];
    for (var d = start; d <= end; d = addDays(d, 1)) out.push({ ShipDate: d, Revenue: map[d] || 0 });
    return out;
  }
  function shipmentTotal(db, start, end) {
    var ls = linesIn(db, start, end), ships = {};
    var t = { Revenue: 0, Cost: 0, Shipments: 0 };
    ls.forEach(function (l) { t.Revenue += l.Amount; t.Cost += l.CostAmount; ships[l.ShipmentId] = 1; });
    t.Shipments = Object.keys(ships).length;
    return finishGp(t);
  }

  // ---------- 3. 應收帳齡（截至某一天）
  var BUCKETS = ["未到期", "1–30 天", "31–60 天", "61–90 天", "90 天以上"];
  function bucketOf(days) { return days <= 0 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : days <= 90 ? 3 : 4; }
  function openInvoices(db, asOf) {
    var paid = {};
    db.ARReceipts.forEach(function (r) { if (r.ReceiptDate <= asOf) paid[r.InvoiceId] = (paid[r.InvoiceId] || 0) + r.Amount; });
    return db.ARInvoices.filter(function (i) { return i.InvoiceDate <= asOf; }).map(function (i) {
      var c = db.customer[i.CustomerId], bal = i.Total - (paid[i.InvoiceId] || 0);
      var days = daysBetween(i.DueDate, asOf);
      return { InvoiceNo: i.InvoiceNo, CustomerCode: c.CustomerCode, CustomerName: c.CustomerName, InvoiceDate: i.InvoiceDate,
        DueDate: i.DueDate, Total: i.Total, Paid: paid[i.InvoiceId] || 0, Balance: bal, DaysOverdue: days, Bucket: bucketOf(days) };
    }).filter(function (r) { return r.Balance > 0; })
      .sort(function (a, b) { return b.DaysOverdue - a.DaysOverdue || cmp(a.InvoiceNo, b.InvoiceNo); });
  }
  function arAging(db, asOf) {
    var map = {}, list = [];
    openInvoices(db, asOf).forEach(function (i) {
      if (!map[i.CustomerCode]) {
        map[i.CustomerCode] = { CustomerCode: i.CustomerCode, CustomerName: i.CustomerName, B0: 0, B1: 0, B2: 0, B3: 0, B4: 0, Balance: 0, Overdue: 0, MaxDays: 0 };
        list.push(map[i.CustomerCode]);
      }
      var r = map[i.CustomerCode];
      r["B" + i.Bucket] += i.Balance; r.Balance += i.Balance;
      if (i.Bucket > 0) r.Overdue += i.Balance;
      if (i.DaysOverdue > r.MaxDays) r.MaxDays = i.DaysOverdue;
    });
    return list.sort(function (a, b) { return b.Overdue - a.Overdue || b.Balance - a.Balance || cmp(a.CustomerCode, b.CustomerCode); });
  }

  // ---------- 4. 庫存週轉
  // 平均庫存 = 期間內月底快照（含期初前一個月底）的平均數量 × 標準成本
  // 週轉天數 = 平均庫存金額 ÷ 期間出貨成本 × 期間天數
  function stockAt(db, asOf) { // 每個品項最近一次快照的數量
    var latest = null;
    db.InventorySnapshots.forEach(function (s) { if (s.SnapshotDate <= asOf && (!latest || s.SnapshotDate > latest)) latest = s.SnapshotDate; });
    var q = {};
    db.InventorySnapshots.forEach(function (s) { if (s.SnapshotDate === latest) q[s.ItemId] = s.QtyOnHand; });
    return { date: latest, qty: q };
  }
  function inventoryTurnover(db, start, end) {
    var from = eomonth(start, -1), days = daysBetween(start, end) + 1;
    var sum = {}, cnt = {}, cogs = {}, now = stockAt(db, end);
    db.InventorySnapshots.forEach(function (s) {
      if (s.SnapshotDate >= from && s.SnapshotDate <= end) { sum[s.ItemId] = (sum[s.ItemId] || 0) + s.QtyOnHand; cnt[s.ItemId] = (cnt[s.ItemId] || 0) + 1; }
    });
    linesIn(db, start, end).forEach(function (l) { cogs[l.ItemId] = (cogs[l.ItemId] || 0) + l.CostAmount; });
    return db.Items.map(function (it) {
      var avgQty = cnt[it.ItemId] ? sum[it.ItemId] / cnt[it.ItemId] : 0;
      var avgValue = avgQty * it.StdCost, c = cogs[it.ItemId] || 0, cur = now.qty[it.ItemId] || 0;
      var tdays = c > 0 ? avgValue / c * days : null;
      return { ItemCode: it.ItemCode, ItemName: it.ItemName, Category: it.Category, QtyOnHand: cur, StockValue: money(cur, it.StdCost),
        AvgStockValue: round(avgValue), Cogs: c, TurnoverDays: tdays === null ? null : round(tdays),
        SafetyStock: it.SafetyStock, Low: cur < it.SafetyStock, Slow: tdays === null ? avgValue > 0 : tdays > 180 };
    }).sort(function (a, b) {
      var x = a.TurnoverDays === null ? Infinity : a.TurnoverDays, y = b.TurnoverDays === null ? Infinity : b.TurnoverDays;
      return y - x || b.AvgStockValue - a.AvgStockValue || cmp(a.ItemCode, b.ItemCode);
    });
  }

  // ---------- 其他問答會用到的
  function monthlyTrend(db, start, end) {
    var rows = groupSum(linesIn(db, start, end), function (l) { return l.ShipDate.slice(0, 7); }, function (l) {
      return { Month: l.ShipDate.slice(0, 7), Revenue: 0, Cost: 0 };
    });
    return rows.sort(function (a, b) { return cmp(a.Month, b.Month); });
  }
  function repRanking(db, start, end) {
    return groupSum(linesIn(db, start, end), function (l) { return db.customer[l.CustomerId].SalesRep; }, function (l) {
      return { SalesRep: db.customer[l.CustomerId].SalesRep, Revenue: 0, Cost: 0 };
    }).sort(function (a, b) { return b.Revenue - a.Revenue; });
  }
  function categoryMargin(db, start, end) {
    return groupSum(linesIn(db, start, end), function (l) { return db.item[l.ItemId].Category; }, function (l) {
      return { Category: db.item[l.ItemId].Category, Revenue: 0, Cost: 0 };
    }).sort(function (a, b) { return b.GpPct - a.GpPct || cmp(a.Category, b.Category); });
  }
  function overdueOrders(db, asOf) {
    var shipped = {};
    db.lines.forEach(function (l) { if (l.ShipDate <= asOf) { var k = l.OrderId + "-" + l.OrderLineNum; shipped[k] = (shipped[k] || 0) + l.Qty; } });
    var map = {}, list = [];
    db.SalesOrderLines.forEach(function (ol) {
      var o = db.order[ol.OrderId];
      if (o.OrderDate > asOf || o.DueDate >= asOf) return;
      var left = ol.Qty - (shipped[ol.OrderId + "-" + ol.LineNum] || 0);
      if (left <= 0) return;
      if (!map[o.OrderId]) {
        map[o.OrderId] = { OrderNo: o.OrderNo, CustomerName: db.customer[o.CustomerId].CustomerName, OrderDate: o.OrderDate, DueDate: o.DueDate,
          DaysLate: daysBetween(o.DueDate, asOf), OpenLines: 0, OpenAmount: 0 };
        list.push(map[o.OrderId]);
      }
      map[o.OrderId].OpenLines += 1;
      map[o.OrderId].OpenAmount += money(left, ol.UnitPrice);
    });
    return list.sort(function (a, b) { return b.DaysLate - a.DaysLate || cmp(a.OrderNo, b.OrderNo); });
  }
  function lowStock(db, asOf) {
    var now = stockAt(db, asOf), shipped = {}, demand = {};
    db.lines.forEach(function (l) { if (l.ShipDate <= asOf) { var k = l.OrderId + "-" + l.OrderLineNum; shipped[k] = (shipped[k] || 0) + l.Qty; } });
    db.SalesOrderLines.forEach(function (ol) {
      if (db.order[ol.OrderId].OrderDate > asOf) return;
      var left = ol.Qty - (shipped[ol.OrderId + "-" + ol.LineNum] || 0);
      if (left > 0) demand[ol.ItemId] = (demand[ol.ItemId] || 0) + left;
    });
    return db.Items.map(function (it) {
      var q = now.qty[it.ItemId] || 0;
      return { ItemCode: it.ItemCode, ItemName: it.ItemName, Unit: it.Unit, QtyOnHand: q, SafetyStock: it.SafetyStock,
        Shortage: it.SafetyStock - q, OpenDemand: demand[it.ItemId] || 0 };
    }).filter(function (r) { return r.QtyOnHand < r.SafetyStock; })
      .sort(function (a, b) { return a.QtyOnHand / a.SafetyStock - b.QtyOnHand / b.SafetyStock; });
  }
  function paymentDays(db, start, end) { // 期間內收到的款，平均開票後幾天收到（依金額加權）
    var map = {}, list = [];
    db.ARReceipts.forEach(function (r) {
      if (r.ReceiptDate < start || r.ReceiptDate > end) return;
      var inv = db.invoice[r.InvoiceId], c = db.customer[inv.CustomerId];
      if (!map[c.CustomerCode]) {
        map[c.CustomerCode] = { CustomerCode: c.CustomerCode, CustomerName: c.CustomerName, PaymentTermDays: c.PaymentTermDays, Amount: 0, _d: 0, _late: 0 };
        list.push(map[c.CustomerCode]);
      }
      var m = map[c.CustomerCode];
      m.Amount += r.Amount;
      m._d += r.Amount * daysBetween(inv.InvoiceDate, r.ReceiptDate);
      m._late += r.Amount * daysBetween(inv.DueDate, r.ReceiptDate);
    });
    list.forEach(function (m) { m.AvgDays = round(m._d / m.Amount); m.AvgLateDays = round(m._late / m.Amount); delete m._d; delete m._late; });
    return list.sort(function (a, b) { return b.AvgLateDays - a.AvgLateDays || cmp(a.CustomerCode, b.CustomerCode); });
  }
  function stockValue(db, asOf) {
    var now = stockAt(db, asOf);
    return { date: now.date, rows: db.Items.map(function (it) {
      var q = now.qty[it.ItemId] || 0;
      return { ItemCode: it.ItemCode, ItemName: it.ItemName, Category: it.Category, QtyOnHand: q, StockValue: money(q, it.StdCost) };
    }).filter(function (r) { return r.QtyOnHand > 0; }).sort(function (a, b) { return b.StockValue - a.StockValue || cmp(a.ItemCode, b.ItemCode); }) };
  }

  function arOver(db, asOf, days) {
    var map = {}, list = [];
    openInvoices(db, asOf).forEach(function (i) {
      if (i.DaysOverdue <= days) return;
      if (!map[i.CustomerCode]) {
        var c = db.Customers.filter(function (x) { return x.CustomerCode === i.CustomerCode; })[0];
        map[i.CustomerCode] = { CustomerName: i.CustomerName, SalesRep: c.SalesRep, Invoices: 0, Amount: 0, MaxDays: 0 };
        list.push(map[i.CustomerCode]);
      }
      var r = map[i.CustomerCode];
      r.Invoices += 1; r.Amount += i.Balance; if (i.DaysOverdue > r.MaxDays) r.MaxDays = i.DaysOverdue;
    });
    return list.sort(function (a, b) { return b.Amount - a.Amount; });
  }
  function topCustomers(db, start, end, n) {
    var rows = customerMargin(db, start, end), total = rows.reduce(function (t, r) { return t + r.Revenue; }, 0);
    return rows.sort(function (a, b) { return b.Revenue - a.Revenue; }).slice(0, n || 5).map(function (r) {
      return { CustomerName: r.CustomerName, SalesRep: r.SalesRep, Revenue: r.Revenue, Share: total ? r.Revenue / total : 0 };
    });
  }

  function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

  var api = {
    d2n: d2n, n2d: n2d, round: round, money: money, eomonth: eomonth, addDays: addDays, daysBetween: daysBetween, monthStart: monthStart,
    load: load, BUCKETS: BUCKETS,
    customerMargin: customerMargin, shipmentList: shipmentList, shipmentByDay: shipmentByDay, shipmentTotal: shipmentTotal,
    openInvoices: openInvoices, arAging: arAging, stockAt: stockAt, inventoryTurnover: inventoryTurnover,
    monthlyTrend: monthlyTrend, repRanking: repRanking, categoryMargin: categoryMargin, overdueOrders: overdueOrders,
    lowStock: lowStock, paymentDays: paymentDays, stockValue: stockValue, topCustomers: topCustomers, arOver: arOver,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.ERP_REPORTS = api;
})(typeof window !== "undefined" ? window : globalThis);
