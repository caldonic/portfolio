/*
 * 工單進度的計算（純函式；網頁示範和 Node 測試共用）。
 * 同一套規則也寫在 Blazor 版的 Services/WorkOrderRules.cs，測試用同樣的案例對答案。
 * 公司、品名、人名、數量都是虛構的示範資料。
 */
(function (root) {
  "use strict";
  var STATIONS = ["下料", "車床", "銑床", "組裝", "包裝"];
  var DAILY_TARGET = { "下料": 600, "車床": 420, "銑床": 360, "組裝": 300, "包裝": 500 };
  var WORKERS = ["阿凱", "淑芬", "志明", "佳玲", "建宏", "小魏"];

  function dayNum(ymd) { var p = ymd.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }
  function ymd(d) { var m = d.getMonth() + 1, x = d.getDate(); return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (x < 10 ? "0" : "") + x; }
  function addDays(ymdStr, n) { var t = new Date((dayNum(ymdStr) + n) * 86400000); return t.getUTCFullYear() + "-" + String(t.getUTCMonth() + 1).padStart(2, "0") + "-" + String(t.getUTCDate()).padStart(2, "0"); }

  /* 每站已完成數量 */
  function doneByStation(order, reports) {
    var done = {};
    order.route.forEach(function (s) { done[s] = 0; });
    reports.forEach(function (r) { if (r.order === order.no && done[r.station] != null) done[r.station] += r.qty; });
    order.route.forEach(function (s) { done[s] = Math.min(done[s], order.qty); });
    return done;
  }

  /* 一張工單的狀態：進度、目前站別、預計完成日、正常／注意／延遲／完工 */
  function evaluate(order, reports, today) {
    var done = doneByStation(order, reports);
    var total = order.route.length * order.qty, sum = 0, current = null;
    order.route.forEach(function (s) { sum += done[s]; if (current === null && done[s] < order.qty) current = s; });
    var progress = total ? sum / total : 0;
    var span = Math.max(1, dayNum(order.due) - dayNum(order.start));
    var elapsed = Math.max(0, Math.min(span, dayNum(today) - dayNum(order.start)));
    var expected = elapsed / span;
    var status, forecast = null;
    if (progress >= 1) status = "done";
    else {
      var gap = expected - progress;
      if (dayNum(today) > dayNum(order.due)) status = "late";
      else if (gap <= 0.1) status = "ok";
      else if (gap <= 0.25) status = "watch";
      else status = "late";
      // 照目前速度推算完成日（還沒開工就沒辦法推算）
      var used = Math.max(1, dayNum(today) - dayNum(order.start));
      if (progress > 0) forecast = addDays(today, Math.ceil((1 - progress) / (progress / used)));
      // 進度看起來還好，但照目前速度會晚於交期，也要提醒
      if (status === "ok" && forecast && dayNum(forecast) > dayNum(order.due)) status = "watch";
    }
    return { order: order, done: done, progress: progress, expected: expected, current: current, status: status, forecast: forecast };
  }

  /* 現場報工的檢查：這一站最多還能報多少（不能超過上一站已完成的數量） */
  function remainingAt(order, reports, station) {
    var done = doneByStation(order, reports);
    var i = order.route.indexOf(station);
    if (i < 0) return 0;
    var upstream = i === 0 ? order.qty : done[order.route[i - 1]];
    return Math.max(0, upstream - done[station]);
  }

  function validateReport(order, reports, station, qty) {
    if (!order) return "請選工單";
    if (order.route.indexOf(station) < 0) return "這張工單不經過「" + station + "」";
    if (!(qty > 0) || Math.floor(qty) !== qty) return "數量要是正整數";
    var left = remainingAt(order, reports, station);
    if (left === 0) return station === order.route[0] ? "這一站已經全部做完" : "上一站還沒有做好的數量可以接";
    if (qty > left) return "最多只能報 " + left + (station === order.route[0] ? "（工單還沒做的數量）" : "（上一站完成的數量）");
    return null;
  }

  /* 今天各站產量 */
  function stationToday(reports, today) {
    var out = {};
    STATIONS.forEach(function (s) { out[s] = 0; });
    reports.forEach(function (r) { if (r.date === today && out[r.station] != null) out[r.station] += r.qty; });
    return STATIONS.map(function (s) { return { station: s, qty: out[s], target: DAILY_TARGET[s], rate: out[s] / DAILY_TARGET[s] }; });
  }

  /* 示範資料：以「今天」為準產生工單和報工紀錄 */
  function seed(today) {
    var o = function (no, item, qty, startOff, dueOff, route) { return { no: no, item: item, qty: qty, start: addDays(today, startOff), due: addDays(today, dueOff), route: route || STATIONS }; };
    var orders = [
      o("WO-2401", "傳動軸 φ20 L180", 400, -8, 2),
      o("WO-2402", "固定座 A6061", 600, -6, 3, ["下料", "銑床", "組裝", "包裝"]),
      o("WO-2403", "軸套 SUS304", 1000, -9, 1, ["下料", "車床", "包裝"]),
      o("WO-2404", "馬達支架", 250, -5, 4),
      o("WO-2405", "連接板 SPCC", 800, -3, 6, ["下料", "銑床", "包裝"]),
      o("WO-2406", "滑軌組件", 120, -10, -1),
      o("WO-2407", "皮帶輪 φ60", 300, -2, 7),
      o("WO-2408", "定位塊", 500, 0, 5, ["下料", "銑床", "包裝"]),
      o("WO-2409", "法蘭盤 φ120", 150, -12, 0),
      o("WO-2410", "隔套 φ12", 2000, -7, 2, ["下料", "車床", "包裝"])
    ];
    // 每張工單已完成到的比例（依站別遞減），讓示範有正常、注意、延遲、完工
    var plan = {
      "WO-2401": [1, 1, 1, 0.8, 0.6], "WO-2402": [1, 0.95, 0.75, 0.55], "WO-2403": [1, 0.75, 0.4],
      "WO-2404": [0.8, 0.5, 0.2, 0, 0], "WO-2405": [0.85, 0.55, 0.3], "WO-2406": [1, 1, 1, 0.9, 0.7],
      "WO-2407": [0.45, 0.2, 0, 0, 0], "WO-2408": [0, 0, 0], "WO-2409": [1, 1, 1, 1, 1], "WO-2410": [0.9, 0.6, 0.35]
    };
    var reports = [], k = 0;
    orders.forEach(function (ord) {
      ord.route.forEach(function (s, i) {
        var total = Math.round(ord.qty * plan[ord.no][i]);
        // 分成兩筆：今天以前一筆、今天一筆（讓今天的產量看板有數字）
        var todayPart = total > 0 && plan[ord.no][i] < 1 ? Math.min(total, Math.round(ord.qty * 0.15)) : 0;
        if (total - todayPart > 0) reports.push({ id: "R" + (++k), order: ord.no, station: s, qty: total - todayPart, date: addDays(today, -1), who: WORKERS[(k + i) % WORKERS.length], time: "17:30" });
        if (todayPart > 0) reports.push({ id: "R" + (++k), order: ord.no, station: s, qty: todayPart, date: today, who: WORKERS[(k + i) % WORKERS.length], time: (9 + (k % 7)) + ":" + (k % 2 ? "15" : "40") });
      });
    });
    return { orders: orders, reports: reports };
  }

  var api = { STATIONS: STATIONS, DAILY_TARGET: DAILY_TARGET, WORKERS: WORKERS, evaluate: evaluate, remainingAt: remainingAt, validateReport: validateReport, stationToday: stationToday, seed: seed, ymd: ymd, addDays: addDays, doneByStation: doneByStation };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.WO = api;
})(this);
