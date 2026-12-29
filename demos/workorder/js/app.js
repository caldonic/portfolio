/* 虹橋精密 工單與報工看板（網頁版）。資料存在瀏覽器 localStorage。 */
(function () {
  "use strict";
  var W = window.WO;
  var KEY = "hongqiao-wo-v1";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function md(d) { return +d.slice(5, 7) + "/" + +d.slice(8, 10); }
  var toastTimer;
  function toast(m) { var t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("show"); }, 3000); }

  var today = W.ymd(new Date());
  var db;
  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.day === today && s.orders && s.reports) return s; } catch (e) {}
    var d = W.seed(today); d.day = today; return d;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
  db = load();
  function orderByNo(no) { for (var i = 0; i < db.orders.length; i++) if (db.orders[i].no === no) return db.orders[i]; return null; }

  // ---------- 分頁 ----------
  function showTab(name) {
    $$(".tab").forEach(function (b) { var on = b.getAttribute("data-tab") === name; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; });
    $$(".pane").forEach(function (p) { p.classList.toggle("on", p.id === "tab-" + name); });
    var tb = $("#t-" + name); if (tb) document.title = tb.textContent + "｜虹橋精密";
    if (name === "orders") renderOrders();
    if (name === "stations") renderStations();
    if (name === "report") renderReportForm();
    window.scrollTo(0, 0);
  }
  $$(".tab").forEach(function (b) { b.addEventListener("click", function () { showTab(b.getAttribute("data-tab")); }); });
  $(".tabs").addEventListener("keydown", function (e) {
    var tabs = $$(".tab"), i = tabs.indexOf(document.activeElement); if (i < 0) return;
    var j = e.key === "ArrowRight" ? (i + 1) % tabs.length : e.key === "ArrowLeft" ? (i + tabs.length - 1) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    if (j < 0) return; e.preventDefault(); tabs[j].focus(); tabs[j].click();
  });
  function tick() { var d = new Date(); if (W.ymd(d) !== today) { location.reload(); return; } $("#clock").textContent = md(today) + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
  tick(); setInterval(tick, 30000);

  // ---------- 工單進度 ----------
  var STATUS = { late: "延遲", watch: "注意", ok: "正常", done: "完工" };
  var ORDER = { late: 0, watch: 1, ok: 2, done: 3 };
  var filter = "all";

  function evaluated() {
    return db.orders.map(function (o) { return W.evaluate(o, db.reports, today); })
      .sort(function (a, b) { return ORDER[a.status] - ORDER[b.status] || a.order.due.localeCompare(b.order.due); });
  }

  function renderAlerts(list) {
    var late = list.filter(function (e) { return e.status === "late"; });
    $("#alerts").innerHTML = late.length ? '<div class="alert"><b>' + late.length + " 張工單延遲</b><ul>" + late.map(function (e) {
      var o = e.order, why = today > o.due ? "已過交期 " + md(o.due) : e.forecast ? "交期 " + md(o.due) + "，照目前速度要 " + md(e.forecast) + " 才完成" : "交期 " + md(o.due) + "，還沒開始報工";
      return "<li>" + esc(o.no) + " " + esc(o.item) + "：" + why + "，卡在「" + esc(e.current) + "」</li>";
    }).join("") + "</ul></div>" : "";
  }

  function renderOrders() {
    var list = evaluated();
    renderAlerts(list);
    var shown = list.filter(function (e) { return filter === "all" || e.status === filter; });
    $$("#ofilter button").forEach(function (b) {
      var f = b.getAttribute("data-f"), n = f === "all" ? list.length : list.filter(function (e) { return e.status === f; }).length;
      b.setAttribute("aria-pressed", String(f === filter)); b.textContent = (f === "all" ? "全部" : STATUS[f]) + " " + n;
    });
    $("#orders").innerHTML = shown.length ? shown.map(function (e) {
      var o = e.order, pct = Math.round(e.progress * 100), exp = Math.round(e.expected * 100);
      var steps = o.route.map(function (s) {
        var d = e.done[s], cls = d >= o.qty ? "full" : d > 0 ? "part" : "";
        return '<li class="' + cls + (s === e.current ? " cur" : "") + '"' + (s === e.current ? ' aria-current="step"' : "") + "><span>" + esc(s) + "</span><small>" + d + "/" + o.qty + "</small></li>";
      }).join("");
      return '<article class="ocard ' + e.status + '">' +
        '<div class="oc-h"><div><b>' + esc(o.no) + "</b><span>" + esc(o.item) + '</span></div><span class="badge ' + e.status + '">' + STATUS[e.status] + "</span></div>" +
        '<div class="prog" role="img" aria-label="實際進度 ' + pct + "%，應有進度 " + exp + '%"><div class="bar" style="width:' + pct + '%"></div>' + (e.status !== "done" ? '<div class="exp" style="left:' + exp + '%"></div>' : "") + "</div>" +
        '<div class="oc-m"><span>進度 <b>' + pct + "%</b>" + (e.status !== "done" ? "（應有 " + exp + "%）" : "") + "</span><span>數量 " + o.qty + "</span><span>交期 <b>" + md(o.due) + "</b></span>" +
        (e.forecast ? "<span>預計 " + md(e.forecast) + " 完成</span>" : "") + "</div>" +
        '<ol class="route">' + steps + "</ol>" +
        (e.status !== "done" ? '<button type="button" class="link" data-report="' + esc(o.no) + '" aria-label="到現場報工：' + esc(o.no) + '">到現場報工 →</button>' : "") +
        "</article>";
    }).join("") : '<p class="empty">沒有這個狀態的工單</p>';
  }
  $("#ofilter").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; filter = b.getAttribute("data-f"); renderOrders(); b = $('#ofilter [data-f="' + filter + '"]'); if (b) b.focus(); });
  $("#orders").addEventListener("click", function (e) {
    var b = e.target.closest("[data-report]"); if (!b) return;
    pickedOrder = b.getAttribute("data-report"); pickedStation = null; $("#r-qty").value = ""; $("#r-ok").hidden = true; showTab("report"); $("#r-order").focus();
  });

  var armed = false, armTimer;
  $("#reset").addEventListener("click", function () {
    var b = this;
    if (!armed) { armed = true; b.textContent = "再按一次確認重設"; b.classList.add("warn"); armTimer = setTimeout(function () { armed = false; b.textContent = "重設資料"; b.classList.remove("warn"); }, 4000); return; }
    clearTimeout(armTimer); armed = false; b.textContent = "重設資料"; b.classList.remove("warn");
    db = W.seed(today); db.day = today; save(); pickedOrder = null; pickedStation = null; renderOrders(); renderStations(); renderReportForm(); toast("資料已重設");
  });

  // ---------- 站別產量 ----------
  function renderStations() {
    var rows = W.stationToday(db.reports, today);
    var max = Math.max.apply(null, rows.map(function (r) { return Math.max(r.qty, r.target); })) * 1.1;
    $("#st-date").textContent = md(today);
    $("#bars").innerHTML = rows.map(function (r) {
      var low = r.rate < 0.8;
      return '<div class="brow"><span class="bname">' + esc(r.station) + '</span><div class="btrack" role="img" aria-label="' + esc(r.station) + " 今天 " + r.qty + "，目標 " + r.target + '">' +
        '<div class="bfill" style="width:' + (r.qty / max * 100) + '%"></div><div class="btarget" style="left:' + (r.target / max * 100) + '%"></div></div>' +
        '<span class="bval"><b>' + r.qty + "</b> / " + r.target + (low ? ' <em class="low">低於八成</em>' : "") + "</span></div>";
    }).join("");
    var todays = db.reports.filter(function (r) { return r.date === today; }).slice().sort(function (a, b) { return b.time.localeCompare(a.time, "en", { numeric: true }); });
    $("#rep-count").textContent = todays.length + " 筆";
    $("#replog-body").innerHTML = todays.map(function (r) {
      var o = orderByNo(r.order);
      return "<tr><td>" + esc(r.time) + "</td><td>" + esc(r.order) + "</td><td>" + esc(o ? o.item : "") + "</td><td>" + esc(r.station) + '</td><td class="num">' + r.qty + "</td><td>" + esc(r.who) + "</td></tr>";
    }).join("") || '<tr><td colspan="6" class="muted">今天還沒有報工</td></tr>';
  }

  // ---------- 現場報工 ----------
  var pickedOrder = null, pickedStation = null;
  $("#r-who").innerHTML = W.WORKERS.map(function (w) { return "<option>" + esc(w) + "</option>"; }).join("");

  function renderReportForm() {
    var open = db.orders.filter(function (o) { return W.evaluate(o, db.reports, today).status !== "done"; });
    if (!pickedOrder || !orderByNo(pickedOrder) || !open.some(function (o) { return o.no === pickedOrder; })) pickedOrder = open.length ? open[0].no : null;
    $("#r-order").innerHTML = open.map(function (o) { return '<option value="' + o.no + '"' + (o.no === pickedOrder ? " selected" : "") + ">" + esc(o.no + "　" + o.item) + "</option>"; }).join("");
    renderStationPick();
  }
  function renderStationPick() {
    var o = orderByNo(pickedOrder);
    var submitBtn = $("#rform").querySelector('[type="submit"]');
    submitBtn.disabled = !o;
    if (!o) { $("#r-station").innerHTML = '<p class="muted">所有工單都完工了</p>'; $("#peek").innerHTML = ""; $("#r-hint").textContent = ""; $("#r-qty").value = ""; $("#r-err").textContent = ""; return; }
    var e = W.evaluate(o, db.reports, today);
    if (!pickedStation || o.route.indexOf(pickedStation) < 0) {
      // 自動帶到「上一站有東西可以接、這站還沒做完」的第一站
      pickedStation = o.route.filter(function (s) { return W.remainingAt(o, db.reports, s) > 0; })[0] || e.current;
    }
    $("#r-station").innerHTML = o.route.map(function (s) {
      var left = W.remainingAt(o, db.reports, s);
      return '<button type="button" data-s="' + esc(s) + '" aria-pressed="' + (s === pickedStation) + '"' + (left ? "" : ' class="dim"') + ">" + esc(s) + "<small>可報 " + left + "</small></button>";
    }).join("");
    $("#peek").innerHTML = "數量 " + o.qty + "・交期 " + md(o.due) + "・目前在「" + esc(e.current) + "」";
    var left = W.remainingAt(o, db.reports, pickedStation);
    $("#r-hint").textContent = left ? "這一站最多可以報 " + left : "這一站目前沒有可以報的數量";
    $("#r-qty").max = left || "";
    if (!$("#r-qty").value || +$("#r-qty").value > left) $("#r-qty").value = left ? Math.min(left, 50) : "";
    $("#r-err").textContent = "";
  }
  $("#r-order").addEventListener("change", function () { pickedOrder = this.value; pickedStation = null; $("#r-qty").value = ""; $("#r-ok").hidden = true; renderStationPick(); });
  $("#r-station").addEventListener("click", function (e) { var b = e.target.closest("button[data-s]"); if (!b) return; pickedStation = b.getAttribute("data-s"); $("#r-qty").value = ""; renderStationPick(); var nb = $('#r-station [data-s="' + pickedStation + '"]'); if (nb) nb.focus(); });
  $$(".step").forEach(function (b) { b.addEventListener("click", function () { var q = $("#r-qty"), max = +q.max || 0; var v = Math.max(1, (+q.value || 0) + +b.getAttribute("data-d")); q.value = max ? Math.min(max, v) : ""; $("#r-err").textContent = ""; q.removeAttribute("aria-invalid"); }); });
  $("#r-qty").addEventListener("input", function () { $("#r-err").textContent = ""; this.removeAttribute("aria-invalid"); });
  $("#rform").addEventListener("submit", function (e) {
    e.preventDefault();
    var o = orderByNo(pickedOrder), qty = Number($("#r-qty").value);
    var err = W.validateReport(o, db.reports, pickedStation, qty);
    if (err) { $("#r-err").textContent = err; $("#r-qty").setAttribute("aria-invalid", "true"); $("#r-qty").focus(); $("#r-ok").hidden = true; return; }
    var d = new Date();
    db.reports.push({ id: "R" + (db.reports.length + 1) + "-" + d.getTime(), order: o.no, station: pickedStation, qty: qty, date: today, who: $("#r-who").value, time: d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0") });
    save();
    var ev = W.evaluate(o, db.reports, today);
    $("#r-ok").textContent = "已報工：" + o.no + "「" + pickedStation + "」" + qty + " 個。工單進度 " + Math.round(ev.progress * 100) + "%，狀態「" + STATUS[ev.status] + "」。" + (ev.status === "done" ? "這張工單全部完工了。" : "");
    $("#r-ok").hidden = false;
    pickedStation = null; $("#r-qty").value = "";
    if (ev.status === "done") renderReportForm(); else renderStationPick();
  });

  renderOrders();
})();
