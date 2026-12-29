// 每張報表和每個問題背後的 SQL（SQL Server 語法）。
// 網頁上「看 SQL」顯示的就是這裡的文字；sql/03_reports.sql 由 tools/build_sql.js 從這裡產生。
(function (g) {
  "use strict";

  var SHIP_JOIN = "FROM dbo.ShipmentLines sl\nJOIN dbo.Shipments s ON s.ShipmentId = sl.ShipmentId\n";
  var LATEST_STOCK =
    "latest AS (\n  SELECT MAX(SnapshotDate) AS SnapshotDate FROM dbo.InventorySnapshots WHERE SnapshotDate <= @AsOf\n),\n" +
    "cur AS (\n  SELECT s.ItemId, s.QtyOnHand\n  FROM dbo.InventorySnapshots s\n  JOIN latest l ON l.SnapshotDate = s.SnapshotDate\n)";
  var SHIPPED =
    "shipped AS (  -- 每一行訂單到目前出了多少\n  SELECT sl.OrderId, sl.OrderLineNum, SUM(sl.Qty) AS ShippedQty\n  " +
    SHIP_JOIN.replace(/\n(?=.)/g, "\n  ") + "  WHERE s.ShipDate <= @AsOf\n  GROUP BY sl.OrderId, sl.OrderLineNum\n)";

  var Q = {
    customer_margin: {
      title: "客戶毛利排名", params: ["Start", "End"],
      sql:
"SELECT c.CustomerCode, c.CustomerName, c.SalesRep,\n" +
"       SUM(sl.Amount)                     AS Revenue,      -- 銷貨收入（未稅）\n" +
"       SUM(sl.CostAmount)                 AS Cost,         -- 銷貨成本\n" +
"       SUM(sl.Amount) - SUM(sl.CostAmount) AS GrossProfit,\n" +
"       CAST(ROUND(100.0 * (SUM(sl.Amount) - SUM(sl.CostAmount)) / NULLIF(SUM(sl.Amount), 0), 1) AS decimal(5,1)) AS GpPct\n" +
SHIP_JOIN +
"JOIN dbo.Customers c ON c.CustomerId = s.CustomerId\n" +
"WHERE s.ShipDate BETWEEN @Start AND @End\n" +
"GROUP BY c.CustomerCode, c.CustomerName, c.SalesRep\n" +
"ORDER BY GrossProfit DESC, c.CustomerCode;"
    },

    shipments: {
      title: "出貨明細", params: ["Start", "End"],
      sql:
"SELECT s.ShipDate, s.ShipmentNo, o.OrderNo, c.CustomerName,\n" +
"       COUNT(*)                            AS Lines,\n" +
"       SUM(sl.Amount)                      AS Revenue,\n" +
"       SUM(sl.Amount) - SUM(sl.CostAmount) AS GrossProfit\n" +
SHIP_JOIN +
"JOIN dbo.SalesOrders o ON o.OrderId = s.OrderId\n" +
"JOIN dbo.Customers c ON c.CustomerId = s.CustomerId\n" +
"WHERE s.ShipDate BETWEEN @Start AND @End\n" +
"GROUP BY s.ShipDate, s.ShipmentNo, o.OrderNo, c.CustomerName\n" +
"ORDER BY s.ShipDate, s.ShipmentNo;"
    },

    ar_aging: {
      title: "應收帳齡（逾期應收）", params: ["AsOf"],
      sql:
"WITH paid AS (  -- 截至當天已收的錢\n" +
"  SELECT InvoiceId, SUM(Amount) AS Paid\n" +
"  FROM dbo.ARReceipts\n" +
"  WHERE ReceiptDate <= @AsOf\n" +
"  GROUP BY InvoiceId\n" +
"),\n" +
"open_inv AS (  -- 還沒收齊的應收\n" +
"  SELECT i.CustomerId,\n" +
"         i.Total - ISNULL(p.Paid, 0)      AS Balance,\n" +
"         DATEDIFF(day, i.DueDate, @AsOf)  AS DaysOverdue\n" +
"  FROM dbo.ARInvoices i\n" +
"  LEFT JOIN paid p ON p.InvoiceId = i.InvoiceId\n" +
"  WHERE i.InvoiceDate <= @AsOf\n" +
"    AND i.Total - ISNULL(p.Paid, 0) > 0\n" +
")\n" +
"SELECT c.CustomerCode, c.CustomerName,\n" +
"       SUM(CASE WHEN DaysOverdue <= 0             THEN Balance ELSE 0 END) AS NotDue,\n" +
"       SUM(CASE WHEN DaysOverdue BETWEEN 1 AND 30  THEN Balance ELSE 0 END) AS Days1_30,\n" +
"       SUM(CASE WHEN DaysOverdue BETWEEN 31 AND 60 THEN Balance ELSE 0 END) AS Days31_60,\n" +
"       SUM(CASE WHEN DaysOverdue BETWEEN 61 AND 90 THEN Balance ELSE 0 END) AS Days61_90,\n" +
"       SUM(CASE WHEN DaysOverdue > 90             THEN Balance ELSE 0 END) AS Over90,\n" +
"       SUM(Balance)                                                       AS Balance,\n" +
"       SUM(CASE WHEN DaysOverdue > 0 THEN Balance ELSE 0 END)              AS Overdue,\n" +
"       MAX(CASE WHEN DaysOverdue > 0 THEN DaysOverdue ELSE 0 END)          AS MaxDaysOverdue\n" +
"FROM open_inv o\n" +
"JOIN dbo.Customers c ON c.CustomerId = o.CustomerId\n" +
"GROUP BY c.CustomerCode, c.CustomerName\n" +
"ORDER BY Overdue DESC, Balance DESC, c.CustomerCode;"
    },

    ar_over60: {
      title: "逾期超過 60 天的應收", params: ["AsOf"],
      sql:
"WITH paid AS (\n" +
"  SELECT InvoiceId, SUM(Amount) AS Paid\n" +
"  FROM dbo.ARReceipts\n" +
"  WHERE ReceiptDate <= @AsOf\n" +
"  GROUP BY InvoiceId\n" +
"),\n" +
"open_inv AS (\n" +
"  SELECT i.CustomerId, i.InvoiceNo,\n" +
"         i.Total - ISNULL(p.Paid, 0)      AS Balance,\n" +
"         DATEDIFF(day, i.DueDate, @AsOf)  AS DaysOverdue\n" +
"  FROM dbo.ARInvoices i\n" +
"  LEFT JOIN paid p ON p.InvoiceId = i.InvoiceId\n" +
"  WHERE i.InvoiceDate <= @AsOf\n" +
"    AND i.Total - ISNULL(p.Paid, 0) > 0\n" +
")\n" +
"SELECT c.CustomerName, c.SalesRep,\n" +
"       COUNT(*)         AS Invoices,        -- 幾張\n" +
"       SUM(o.Balance)   AS Over60Amount,    -- 逾期超過 60 天的金額（含稅）\n" +
"       MAX(o.DaysOverdue) AS MaxDaysOverdue\n" +
"FROM open_inv o\n" +
"JOIN dbo.Customers c ON c.CustomerId = o.CustomerId\n" +
"WHERE o.DaysOverdue > 60\n" +
"GROUP BY c.CustomerName, c.SalesRep\n" +
"ORDER BY Over60Amount DESC;"
    },

    inventory_turnover: {
      title: "庫存週轉", params: ["Start", "End"],
      sql:
"-- 平均庫存 = 期間內月底快照（含期初前一個月底）的平均數量 × 標準成本\n" +
"-- 週轉天數 = 平均庫存金額 ÷ 期間出貨成本 × 期間天數（這批庫存照現在的速度要賣幾天）\n" +
"WITH snap AS (\n" +
"  SELECT ItemId, AVG(CAST(QtyOnHand AS decimal(18,4))) AS AvgQty\n" +
"  FROM dbo.InventorySnapshots\n" +
"  WHERE SnapshotDate BETWEEN EOMONTH(@Start, -1) AND @End\n" +
"  GROUP BY ItemId\n" +
"),\n" +
"latest AS (\n" +
"  SELECT MAX(SnapshotDate) AS SnapshotDate FROM dbo.InventorySnapshots WHERE SnapshotDate <= @End\n" +
"),\n" +
"cur AS (\n" +
"  SELECT s.ItemId, s.QtyOnHand\n" +
"  FROM dbo.InventorySnapshots s\n" +
"  JOIN latest l ON l.SnapshotDate = s.SnapshotDate\n" +
"),\n" +
"cogs AS (\n" +
"  SELECT sl.ItemId, SUM(sl.CostAmount) AS Cogs\n" +
"  FROM dbo.ShipmentLines sl\n" +
"  JOIN dbo.Shipments s ON s.ShipmentId = sl.ShipmentId\n" +
"  WHERE s.ShipDate BETWEEN @Start AND @End\n" +
"  GROUP BY sl.ItemId\n" +
")\n" +
"SELECT i.ItemCode, i.ItemName, i.Category,\n" +
"       ISNULL(cur.QtyOnHand, 0)                              AS QtyOnHand,\n" +
"       ROUND(ISNULL(cur.QtyOnHand, 0) * i.StdCost, 0)        AS StockValue,\n" +
"       ROUND(ISNULL(snap.AvgQty, 0) * i.StdCost, 0)          AS AvgStockValue,\n" +
"       ISNULL(cogs.Cogs, 0)                                  AS Cogs,\n" +
"       ROUND(ISNULL(snap.AvgQty, 0) * i.StdCost / NULLIF(cogs.Cogs, 0)\n" +
"             * (DATEDIFF(day, @Start, @End) + 1), 0)         AS TurnoverDays,  -- NULL = 期間內沒出貨\n" +
"       i.SafetyStock\n" +
"FROM dbo.Items i\n" +
"LEFT JOIN snap ON snap.ItemId = i.ItemId\n" +
"LEFT JOIN cur  ON cur.ItemId  = i.ItemId\n" +
"LEFT JOIN cogs ON cogs.ItemId = i.ItemId\n" +
"ORDER BY CASE WHEN cogs.Cogs IS NULL THEN 1 ELSE 0 END DESC, TurnoverDays DESC, AvgStockValue DESC, i.ItemCode;"
    },

    monthly_trend: {
      title: "每月營收與毛利率", params: ["Start", "End"],
      sql:
"SELECT YEAR(s.ShipDate)  AS Yr,\n" +
"       MONTH(s.ShipDate) AS Mon,\n" +
"       SUM(sl.Amount)                      AS Revenue,\n" +
"       SUM(sl.Amount) - SUM(sl.CostAmount) AS GrossProfit,\n" +
"       CAST(ROUND(100.0 * (SUM(sl.Amount) - SUM(sl.CostAmount)) / NULLIF(SUM(sl.Amount), 0), 1) AS decimal(5,1)) AS GpPct\n" +
SHIP_JOIN +
"WHERE s.ShipDate BETWEEN @Start AND @End\n" +
"GROUP BY YEAR(s.ShipDate), MONTH(s.ShipDate)\n" +
"ORDER BY Yr, Mon;"
    },

    shipment_compare: {
      title: "本月和上個月同期的出貨", params: ["ThisStart", "AsOf", "LastStart", "LastSameDay"],
      sql:
"SELECT CASE WHEN s.ShipDate >= @ThisStart THEN N'本月' ELSE N'上個月同期' END AS Period,\n" +
"       COUNT(DISTINCT s.ShipmentId)        AS Shipments,\n" +
"       SUM(sl.Amount)                      AS Revenue,\n" +
"       SUM(sl.Amount) - SUM(sl.CostAmount) AS GrossProfit\n" +
SHIP_JOIN +
"WHERE s.ShipDate BETWEEN @ThisStart AND @AsOf\n" +
"   OR s.ShipDate BETWEEN @LastStart AND @LastSameDay\n" +
"GROUP BY CASE WHEN s.ShipDate >= @ThisStart THEN N'本月' ELSE N'上個月同期' END\n" +
"ORDER BY Period DESC;"
    },

    top_customers: {
      title: "營收前五大客戶", params: ["Start", "End"],
      sql:
"SELECT TOP 5 c.CustomerName, c.SalesRep,\n" +
"       SUM(sl.Amount) AS Revenue,\n" +
"       CAST(ROUND(100.0 * SUM(sl.Amount) / (SELECT SUM(x.Amount)\n" +
"                                             FROM dbo.ShipmentLines x\n" +
"                                             JOIN dbo.Shipments y ON y.ShipmentId = x.ShipmentId\n" +
"                                             WHERE y.ShipDate BETWEEN @Start AND @End), 1) AS decimal(5,1)) AS SharePct\n" +
SHIP_JOIN +
"JOIN dbo.Customers c ON c.CustomerId = s.CustomerId\n" +
"WHERE s.ShipDate BETWEEN @Start AND @End\n" +
"GROUP BY c.CustomerName, c.SalesRep\n" +
"ORDER BY Revenue DESC;"
    },

    rep_ranking: {
      title: "業務業績排名", params: ["Start", "End"],
      sql:
"SELECT c.SalesRep,\n" +
"       SUM(sl.Amount)                      AS Revenue,\n" +
"       SUM(sl.Amount) - SUM(sl.CostAmount) AS GrossProfit,\n" +
"       CAST(ROUND(100.0 * (SUM(sl.Amount) - SUM(sl.CostAmount)) / NULLIF(SUM(sl.Amount), 0), 1) AS decimal(5,1)) AS GpPct\n" +
SHIP_JOIN +
"JOIN dbo.Customers c ON c.CustomerId = s.CustomerId\n" +
"WHERE s.ShipDate BETWEEN @Start AND @End\n" +
"GROUP BY c.SalesRep\n" +
"ORDER BY Revenue DESC;"
    },

    category_margin: {
      title: "各類產品毛利率", params: ["Start", "End"],
      sql:
"SELECT i.Category,\n" +
"       SUM(sl.Amount)                      AS Revenue,\n" +
"       SUM(sl.Amount) - SUM(sl.CostAmount) AS GrossProfit,\n" +
"       CAST(ROUND(100.0 * (SUM(sl.Amount) - SUM(sl.CostAmount)) / NULLIF(SUM(sl.Amount), 0), 1) AS decimal(5,1)) AS GpPct\n" +
SHIP_JOIN +
"JOIN dbo.Items i ON i.ItemId = sl.ItemId\n" +
"WHERE s.ShipDate BETWEEN @Start AND @End\n" +
"GROUP BY i.Category\n" +
"ORDER BY 1.0 * (SUM(sl.Amount) - SUM(sl.CostAmount)) / NULLIF(SUM(sl.Amount), 0) DESC, i.Category;"
    },

    overdue_orders: {
      title: "過了交期還沒出完的訂單", params: ["AsOf"],
      sql:
"WITH " + SHIPPED + "\n" +
"SELECT o.OrderNo, c.CustomerName, o.OrderDate, o.DueDate,\n" +
"       DATEDIFF(day, o.DueDate, @AsOf) AS DaysLate,\n" +
"       COUNT(*)                        AS OpenLines,\n" +
"       SUM(ROUND((ol.Qty - ISNULL(sh.ShippedQty, 0)) * ol.UnitPrice, 0)) AS OpenAmount  -- 還沒出的金額（未稅）\n" +
"FROM dbo.SalesOrders o\n" +
"JOIN dbo.SalesOrderLines ol ON ol.OrderId = o.OrderId\n" +
"LEFT JOIN shipped sh ON sh.OrderId = ol.OrderId AND sh.OrderLineNum = ol.LineNum\n" +
"JOIN dbo.Customers c ON c.CustomerId = o.CustomerId\n" +
"WHERE o.OrderDate <= @AsOf\n" +
"  AND o.DueDate < @AsOf\n" +
"  AND ol.Qty - ISNULL(sh.ShippedQty, 0) > 0\n" +
"GROUP BY o.OrderNo, c.CustomerName, o.OrderDate, o.DueDate\n" +
"ORDER BY DaysLate DESC, o.OrderNo;"
    },

    low_stock: {
      title: "低於安全庫存的品項", params: ["AsOf"],
      sql:
"WITH " + LATEST_STOCK + ",\n" + SHIPPED + ",\n" +
"demand AS (  -- 還沒出貨的訂單需求\n" +
"  SELECT ol.ItemId, SUM(ol.Qty - ISNULL(sh.ShippedQty, 0)) AS OpenDemand\n" +
"  FROM dbo.SalesOrderLines ol\n" +
"  JOIN dbo.SalesOrders o ON o.OrderId = ol.OrderId\n" +
"  LEFT JOIN shipped sh ON sh.OrderId = ol.OrderId AND sh.OrderLineNum = ol.LineNum\n" +
"  WHERE o.OrderDate <= @AsOf AND ol.Qty - ISNULL(sh.ShippedQty, 0) > 0\n" +
"  GROUP BY ol.ItemId\n" +
")\n" +
"SELECT i.ItemCode, i.ItemName, i.Unit,\n" +
"       ISNULL(cur.QtyOnHand, 0)                 AS QtyOnHand,\n" +
"       i.SafetyStock,\n" +
"       i.SafetyStock - ISNULL(cur.QtyOnHand, 0) AS Shortage,\n" +
"       ISNULL(d.OpenDemand, 0)                  AS OpenDemand\n" +
"FROM dbo.Items i\n" +
"LEFT JOIN cur ON cur.ItemId = i.ItemId\n" +
"LEFT JOIN demand d ON d.ItemId = i.ItemId\n" +
"WHERE ISNULL(cur.QtyOnHand, 0) < i.SafetyStock\n" +
"ORDER BY 1.0 * ISNULL(cur.QtyOnHand, 0) / i.SafetyStock;"
    },

    payment_days: {
      title: "客戶平均收款天數", params: ["Start", "End"],
      sql:
"SELECT c.CustomerCode, c.CustomerName, c.PaymentTermDays,\n" +
"       SUM(r.Amount) AS Received,\n" +
"       ROUND(SUM(r.Amount * DATEDIFF(day, i.InvoiceDate, r.ReceiptDate)) * 1.0 / SUM(r.Amount), 0) AS AvgDays,      -- 出貨開帳後平均幾天收到\n" +
"       ROUND(SUM(r.Amount * DATEDIFF(day, i.DueDate,     r.ReceiptDate)) * 1.0 / SUM(r.Amount), 0) AS AvgLateDays   -- 比到期日平均晚幾天\n" +
"FROM dbo.ARReceipts r\n" +
"JOIN dbo.ARInvoices i ON i.InvoiceId = r.InvoiceId\n" +
"JOIN dbo.Customers c ON c.CustomerId = i.CustomerId\n" +
"WHERE r.ReceiptDate BETWEEN @Start AND @End\n" +
"GROUP BY c.CustomerCode, c.CustomerName, c.PaymentTermDays\n" +
"ORDER BY AvgLateDays DESC, c.CustomerCode;"
    },

    stock_value: {
      title: "目前庫存金額", params: ["AsOf"],
      sql:
"WITH " + LATEST_STOCK + "\n" +
"SELECT i.ItemCode, i.ItemName, i.Category,\n" +
"       cur.QtyOnHand,\n" +
"       ROUND(cur.QtyOnHand * i.StdCost, 0) AS StockValue\n" +
"FROM cur\n" +
"JOIN dbo.Items i ON i.ItemId = cur.ItemId\n" +
"WHERE cur.QtyOnHand > 0\n" +
"ORDER BY StockValue DESC, i.ItemCode;"
    },
  };

  // 參數宣告：示範資料的「今天」固定是 2026-12-28；正式環境用 CAST(GETDATE() AS date)
  function render(id, values) {
    var q = Q[id];
    var head = q.params.map(function (p) {
      return "DECLARE @" + p + " date = '" + values[p] + "';";
    }).join("\n");
    return "-- " + q.title + "\n" + head + "\n\n" + q.sql;
  }

  var api = { Q: Q, render: render };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.ERP_QUERIES = api;
})(typeof window !== "undefined" ? window : globalThis);
