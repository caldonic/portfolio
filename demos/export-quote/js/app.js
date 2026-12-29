/* 畫面：把輸入交給 QuoteCalc，算完畫出摘要和單據。不彈出視窗，提示都在頁面上。 */
(function () {
  "use strict";
  var ERP = window.ERP, C = window.QuoteCalc;
  var KEY = { draft: "tyq-draft-v1", records: "tyq-records-v1", seq: "tyq-seq-v1" };
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  var SAMPLES = {
    C1001: [{ no: "TY-HB-M10x40-88Z", qty: 20000 }, { no: "TY-FN-M10-8Z", qty: 20000 }, { no: "TY-FW-M10-Z", qty: 40000 }],
    C1002: [{ no: "TY-HB-M8x30-88Z", qty: 30000, price: 0.0385 }, { no: "TY-SC-M6x20-129", qty: 20000 }, { no: "TY-TR-M16x1000-48Z", qty: 300 }],
    C1003: [{ no: "TY-SC-M8x25-A2", qty: 10000 }, { no: "TY-AN-M12x100-A4", qty: 1000 }, { no: "TY-HB-M12x50-109B", qty: 5000 }],
    C1004: [{ no: "TY-ST-4.2x19-PH", qty: 20000 }, { no: "TY-AN-M12x100-A4", qty: 200 }],
    C1005: [{ no: "TY-HB-M12x50-109B", qty: 4500 }, { no: "TY-FW-M10-Z", qty: 20000, price: 0.0098 }, { no: "TY-FN-M10-8Z", qty: 10000 }]
  };
  var TERM_HINT = {
    EXW: "客戶自己派車到工廠提貨，報價只含貨款和包裝。",
    FOB: "我方負責送到台中港、報關出口；海運費和保險由客戶負擔。",
    CFR: "我方付到目的港的海運費，貨物風險在台中港裝船後轉給客戶。",
    CIF: "跟 CFR 一樣，再加上我方幫客戶保貨物運輸險（發票金額 110%）。",
    DAP: "DHL 送到客戶門口，運費我方先付含在報價；進口關稅由客戶負擔。"
  };
  var METHOD_EN = { sea: "Sea freight", dhl: "DHL Express" };
  var REP_EN = { "王小明（示範）": "Wang Hsiao-ming", "陳怡君（示範）": "Chen Yi-chun" };

  var state;
  function defaultState(cid) {
    var c = cust(cid || "C1002");
    return { customerId: c.id, rep: ERP.salesReps[0], method: c.method, incoterm: c.incoterm, allocate: false,
      fx: Object.assign({}, ERP.fx), lines: SAMPLES[c.id].map(function (l) { return Object.assign({}, l); }), current: null };
  }
  function cust(id) { return ERP.customers.filter(function (c) { return c.id === id; })[0]; }
  function item(no) { return ERP.items.filter(function (i) { return i.no === no; })[0]; }
  // 瀏覽器不讓存（例如私密模式）時改存在記憶體，重新整理就會清掉
  var mem = {};
  function load(k, d) {
    var raw = null;
    try { raw = localStorage.getItem(k); } catch (e) { raw = null; }
    if (raw == null && Object.prototype.hasOwnProperty.call(mem, k)) raw = mem[k];
    try { var v = JSON.parse(raw); return v == null ? d : v; } catch (e) { return d; }
  }
  function save(k, v) { var s = JSON.stringify(v); mem[k] = s; try { localStorage.setItem(k, s); } catch (e) { /* 存在記憶體就好 */ } }
  function drop(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]; }); }
  function fmt(v, d) { return Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function twd(v) { return "NT$" + fmt(Math.round(v), 0); }
  function money(v, cur, d) { return cur + " " + fmt(v, d); }
  function ymd(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function enDate(d) { return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); }
  function mgClass(p) { return p >= ERP.approval.managerBelowPct ? "ok" : p >= ERP.approval.gmBelowPct ? "mid" : "bad"; }

  var toastTimer;
  function toast(msg) {
    var t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("show"); }, 3200);
  }

  function input() {
    return { customerId: state.customerId, method: state.method, incoterm: state.incoterm, allocate: state.allocate, fx: state.fx,
      lines: state.lines.map(function (l) { return { no: l.no, qty: Number(l.qty) || 0, price: l.price === "" || l.price == null ? null : Number(l.price) }; }) };
  }
  function calc(inp) { try { return C.quote(ERP, inp || input()); } catch (e) { return { error: e.message }; } }

  /* ---------- 客戶 ---------- */
  function renderCustomer() {
    var c = cust(state.customerId);
    $("#cust").innerHTML = ERP.customers.map(function (x) { return '<option value="' + x.id + '"' + (x.id === c.id ? " selected" : "") + ">" + esc(x.name) + "（" + esc(x.country) + "）</option>"; }).join("");
    $("#rep").innerHTML = ERP.salesReps.map(function (r) { return "<option" + (r === state.rep ? " selected" : "") + ">" + esc(r) + "</option>"; }).join("");
    var rows = [["客戶代號", c.id], ["幣別", c.currency], ["等級折扣", c.tier + " 級 " + Math.round(ERP.tiers[c.tier] * 100) + "%"],
      ["慣用條件", c.incoterm + " " + (c.method === "dhl" ? "DHL" : c.port)], ["付款條件", c.payment], ["聯絡人", c.contact]];
    $("#custinfo").innerHTML = rows.map(function (r) { return "<div><dt>" + r[0] + "</dt><dd>" + esc(r[1]) + "</dd></div>"; }).join("");
  }

  /* ---------- 品項 ---------- */
  function resolve(text) {
    var t = String(text || "").trim();
    if (!t) return { none: true };
    var exact = item(t) || ERP.items.filter(function (i) { return i.no.toLowerCase() === t.toLowerCase(); })[0];
    if (exact) return { item: exact };
    var low = t.toLowerCase();
    var m = ERP.items.filter(function (i) { return (i.no + " " + i.zh + " " + i.en).toLowerCase().indexOf(low) >= 0; });
    if (m.length === 1) return { item: m[0] };
    return { matches: m.length };
  }

  function lineHTML(l, i) {
    return '<div class="ln" data-i="' + i + '">' +
      '<div class="c-part"><span class="lbl">料號</span><input class="i-no" list="partlist" autocomplete="off" placeholder="輸入料號或關鍵字" value="' + esc(l.text != null ? l.text : l.no) + '" aria-label="料號"><div class="nm"></div></div>' +
      '<div><span class="lbl">數量（支）</span><input class="i-qty" type="number" inputmode="numeric" min="0" step="100" value="' + esc(l.qty) + '" aria-label="數量"></div>' +
      '<div class="v c-list"><span class="lbl">ERP 牌價</span><span class="val">—</span></div>' +
      '<div><span class="lbl">報價單價</span><input class="i-price" type="number" inputmode="decimal" step="any" min="0" value="' + esc(l.price == null ? "" : l.price) + '" aria-label="報價單價"></div>' +
      '<div class="v c-amt"><span class="lbl">金額</span><span class="val">—</span></div>' +
      '<div class="mg c-mg"><span class="lbl">毛利</span><span class="val">—</span></div>' +
      '<button class="del" type="button" aria-label="刪除這一項">×</button></div>';
  }
  function renderLines() {
    $("#lines").innerHTML = state.lines.map(lineHTML).join("");
    refresh();
  }

  function logLookup(it) {
    var rows = [["ItemNo", it.no], ["DescEN", it.en], ["DescZH", it.zh], ["HsCode", it.hs], ["UnitWeightG", it.g], ["PcsPerCarton", it.perCtn],
      ["CartonLxWxH", it.ctn.join(" x ") + " cm"], ["StdCostTWD", it.cost], ["ListPriceTWD", it.price], ["StockQty", it.stock], ["BinLoc", it.bin], ["LeadDays", it.lead], ["MOQ", it.moq]];
    var sql = '<span class="c">-- 唯讀帳號 quote_reader，參數化查詢</span>\n<span class="k">SELECT</span> ItemNo, DescEN, DescZH, HsCode, UnitWeightG, PcsPerCarton,\n       CartonL, CartonW, CartonH, StdCostTWD, ListPriceTWD,\n       StockQty, BinLoc, LeadDays, MOQ\n<span class="k">FROM</span>   dbo.v_QuoteItem\n<span class="k">WHERE</span>  ItemNo = @ItemNo;   <span class="c">-- @ItemNo = </span><span class="s">\'' + esc(it.no) + '\'</span>';
    var res = rows.map(function (r) { return ("  " + r[0] + "                ").slice(0, 16) + ": " + esc(r[1]); }).join("\n");
    $("#erplog-body").innerHTML = '<pre class="code"><code>' + sql + '</code></pre><pre class="code"><code><span class="c">-- 回傳 1 筆（模擬 ' + (8 + (it.no.length % 9)) + ' ms）</span>\n' + res + "</code></pre>";
  }

  function refresh() {
    var r = calc();
    var cur = cust(state.customerId).currency, dec = C.DEC[cur];
    var k = 0;
    $$("#lines .ln").forEach(function (row) {
      var i = +row.dataset.i, l = state.lines[i];
      var nm = $(".nm", row), it = item(l.no);
      var line = null;
      if (l.no && Number(l.qty) > 0) { line = r.lines ? r.lines[k] : null; k++; }
      nm.classList.remove("err");
      if (it) nm.textContent = it.zh + "｜庫存 " + fmt(it.stock, 0) + "｜MOQ " + fmt(it.moq, 0);
      else if (l.text) { var rs = resolve(l.text); nm.textContent = rs.matches ? "找到 " + rs.matches + " 筆，請從清單選一個" : "ERP 查不到這個料號"; nm.classList.add("err"); }
      else nm.textContent = "";
      var priceIn = $(".i-price", row);
      if (line && Number(l.qty) > 0) {
        $(".c-list .val", row).textContent = fmt(line.listUnit, dec.unit);
        priceIn.placeholder = fmt(line.listUnit, dec.unit);
        priceIn.classList.toggle("ov", l.price !== "" && l.price != null);
        $(".c-amt .val", row).textContent = fmt(line.amount, dec.amt);
        var mg = $(".c-mg", row); mg.className = "mg c-mg " + mgClass(line.marginPct);
        $(".val", mg).textContent = line.marginPct.toFixed(1) + "%";
      } else {
        $(".c-list .val", row).textContent = it ? fmt(C.round(it.price * (1 - ERP.tiers[cust(state.customerId).tier]) / state.fx[cur], dec.unit), dec.unit) : "—";
        priceIn.placeholder = "牌價"; $(".c-amt .val", row).textContent = "—";
        var mg2 = $(".c-mg", row); mg2.className = "mg c-mg"; $(".val", mg2).textContent = "—";
      }
    });
    renderMethod(r);
    renderSummary(r);
    save(KEY.draft, state);
  }

  /* ---------- 出貨方式 ---------- */
  function renderMethod(r) {
    $$("#method button").forEach(function (b) { b.classList.toggle("on", b.dataset.v === state.method); });
    var terms = state.method === "dhl" ? C.DHL_TERMS : C.SEA_TERMS;
    if (terms.indexOf(state.incoterm) < 0) state.incoterm = terms[terms.length - 1];
    var c = cust(state.customerId);
    var place = function (t) { return t === "EXW" ? "Taiping" : t === "FOB" ? "Taichung" : t === "DAP" ? c.city : c.port; };
    $("#terms").innerHTML = terms.map(function (t) { return '<button type="button" data-v="' + t + '" class="' + (t === state.incoterm ? "on" : "") + '">' + t + " " + place(t) + "</button>"; }).join("");
    $("#termhint").textContent = TERM_HINT[state.incoterm];
    $$("#alloc button").forEach(function (b) { b.classList.toggle("on", (b.dataset.v === "1") === state.allocate); });
    ["USD", "EUR", "JPY"].forEach(function (k) { var el = $("#fx-" + k); if (document.activeElement !== el) el.value = state.fx[k]; });
  }

  /* ---------- 右側摘要 ---------- */
  function renderSummary(r) {
    var el = $("#summary");
    if (r.error) { el.innerHTML = '<div class="sum"><p class="hint">' + esc(r.error) + "</p></div>"; return; }
    if (!r.lines.length) { el.innerHTML = '<div class="sum"><h3>報價摘要</h3><p class="hint">先輸入至少一個料號和數量。</p></div>'; return; }
    var cur = r.currency, d = r.decimals.amt, p = r.pack;
    var seaTxt = r.sea ? (r.sea.mode === "FCL" ? r.sea.containers + " × 20GP 整櫃" : "併櫃 " + fmt(r.sea.wm, 2) + " W/M") : "";
    var seaCost = r.sea ? r.sea.ocean + r.sea.origin : 0;
    var chargeRows = [];
    if (r.charges.origin) chargeRows.push(["台灣端費用（拖車、報關、THC）", r.charges.origin]);
    if (r.charges.freight) chargeRows.push([r.method === "dhl" ? "DHL 運費（含燃油附加費）" : "海運費", r.charges.freight]);
    if (r.charges.insurance) chargeRows.push(["貨物保險", r.charges.insurance]);
    var mgc = mgClass(Math.min(r.marginPct, r.minLineMargin));
    var apv = { none: "業務可直接發送", manager: "需業務經理核准", gm: "需總經理核准" }[r.approval];
    el.innerHTML = '<div class="sum">' +
      "<h3>包裝（依 ERP 每箱支數與箱子尺寸）</h3>" +
      kv("箱數", fmt(p.cartons, 0) + " 箱") + kv("淨重／毛重", fmt(p.nw, 1) + " / " + fmt(p.gw, 1) + " kg") + kv("材積", fmt(p.cbm, 3) + " CBM") +
      "<h3>運費比較（台灣端＋主運費）</h3>" +
      '<div class="cmp">' +
        '<div class="opt' + (r.method === "sea" ? " pick" : "") + '">' + (r.suggest === "sea" ? '<span class="tag">建議</span>' : "") + "<b>海運</b>" + esc(seaTxt) + '<div class="p">' + twd(seaCost) + "</div>" + esc(r.sea ? r.sea.transit : "") + "</div>" +
        '<div class="opt' + (r.method === "dhl" ? " pick" : "") + '">' + (r.suggest === "dhl" ? '<span class="tag">建議</span>' : "") + "<b>DHL 快遞</b>計費重 " + fmt(r.dhl.kg, 1) + ' kg<div class="p">' + twd(r.dhl.cost) + "</div>" + esc(r.dhl.transit) + "</div>" +
      "</div>" +
      "<h3>報價金額（" + r.incoterm + "，" + cur + "）</h3>" +
      kv("貨款", money(r.goods, cur, d)) +
      (r.allocate ? kv("運雜費", "已分攤進單價") : chargeRows.map(function (x) { return kv(x[0], money(C.round(x[1] / r.rate, d), cur, d)); }).join("")) +
      '<div class="kv big"><span>合計</span><span>' + money(r.total, cur, d) + "</span></div>" +
      kv("約合新台幣", twd(r.total * r.rate)) +
      "<h3>毛利與核准</h3>" +
      kv("產品毛利", '<span class="badge ' + mgc + '">' + r.marginPct.toFixed(1) + "%</span>") +
      kv("最低一項", (r.minLineMargin != null ? r.minLineMargin.toFixed(1) : "—") + "%") +
      kv("核准", apv) +
      (r.warnings.length ? '<ul class="warns">' + r.warnings.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>" : "") +
      '<button class="btn go" type="button" id="generate">產生報價單與內部單據</button>' +
      "</div>";
    $("#generate").addEventListener("click", generate);
  }
  function kv(a, b) { return '<div class="kv"><span>' + a + "</span><span>" + b + "</span></div>"; }

  /* ---------- 產生單據 ---------- */
  function nextNo() {
    var n = load(KEY.seq, 0) + 1; save(KEY.seq, n);
    var d = new Date();
    return "TY-Q" + String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(n).padStart(4, "0");
  }
  function snapshot() {
    var now = new Date();
    return { no: nextNo(), date: ymd(now), rep: state.rep, input: input() };
  }
  function generate() {
    var r = calc();
    if (r.error || !r.lines.length) { toast("先輸入至少一個料號和數量"); return; }
    var snap = snapshot();
    var recs = load(KEY.records, []);
    recs.unshift({ no: snap.no, date: snap.date, rep: snap.rep, input: snap.input, total: r.total, currency: r.currency, incoterm: r.incoterm, margin: r.marginPct, approval: r.approval, customer: r.customer.name });
    save(KEY.records, recs.slice(0, 50));
    state.current = snap; save(KEY.draft, state);
    renderDocs(); renderRecords();
    showTab("quotation");
    toast("已產生 " + snap.no + "：英文報價單和 3 張內部單據");
  }

  function renderDocs() {
    var snap = state.current;
    if (!snap) {
      ["quotation", "approval", "picking", "shipping"].forEach(function (k) { $("#paper-" + k).innerHTML = '<div class="empty">在「報價作業」按「產生報價單與內部單據」後，這裡會出現單據。</div>'; });
      return;
    }
    var r = C.quote(ERP, snap.input);
    $("#q-note").textContent = snap.no + "｜" + r.customer.name + "｜" + (r.approval === "none" ? "可以直接列印，或在列印視窗選「另存為 PDF」寄給客戶。" : (r.approval === "gm" ? "毛利偏低，要等總經理核准" : "毛利偏低，要等業務經理核准") + "後再寄給客戶（核准單在「內部單據」）。");
    $("#paper-quotation").innerHTML = quotationHTML(snap, r);
    $("#paper-approval").innerHTML = approvalHTML(snap, r);
    $("#paper-picking").innerHTML = pickingHTML(snap, r);
    $("#paper-shipping").innerHTML = shippingHTML(snap, r);
    fitPapers();
  }

  function placeOf(r) {
    var c = r.customer;
    return r.incoterm === "EXW" ? "Taiping, Taichung" : r.incoterm === "FOB" ? "Taichung Port" : r.incoterm === "DAP" ? c.city + ", " + c.country : c.port + " Port";
  }
  function head(title, sub, snap, zh) {
    var co = ERP.company;
    var left = zh ? "<b>" + esc(co.nameZh) + "</b><div>內部文件，不對外</div>" : "<b>" + esc(co.nameEn) + "</b><div>" + esc(co.addressEn) + "<br>Tel " + esc(co.tel) + "｜" + esc(co.email) + "</div>";
    return '<div class="ph"><div class="co">' + left + '</div><div class="tt"><h2>' + title + "</h2><div>" + sub + "</div></div></div>";
  }

  function quotationHTML(snap, r) {
    var c = r.customer, cur = r.currency, du = r.decimals.unit, da = r.decimals.amt, date = new Date(snap.date + "T00:00:00");
    var valid = addDays(date, ERP.validityDays);
    var rows = r.lines.map(function (l, i) {
      return "<tr><td>" + (i + 1) + "</td><td><b>" + esc(l.no) + '</b><div class="sub">' + esc(l.item.en) + "</div></td><td>" + esc(l.item.hs) + '</td><td class="r">' + fmt(l.qty, 0) + '</td><td class="r">' + fmt(l.unit, du) + '</td><td class="r">' + fmt(l.amount, da) + "</td></tr>";
    }).join("");
    var tot = '<tr><td>Subtotal (goods)</td><td>' + fmt(r.goods, da) + "</td></tr>";
    if (!r.allocate) {
      if (r.charges.origin) tot += "<tr><td>Origin charges &amp; export clearance</td><td>" + fmt(C.round(r.charges.origin / r.rate, da), da) + "</td></tr>";
      if (r.charges.freight) tot += "<tr><td>" + (r.method === "dhl" ? "DHL Express to door (incl. fuel surcharge)" : "Ocean freight to " + esc(c.port) + " (" + (r.sea.mode === "FCL" ? r.sea.containers + "x20'GP" : "LCL") + ")") + "</td><td>" + fmt(C.round(r.charges.freight / r.rate, da), da) + "</td></tr>";
      if (r.charges.insurance) tot += "<tr><td>Marine insurance (110%, ICC A)</td><td>" + fmt(C.round(r.charges.insurance / r.rate, da), da) + "</td></tr>";
    }
    tot += '<tr class="g"><td>Total ' + r.incoterm + " " + esc(placeOf(r)) + "</td><td>" + cur + " " + fmt(r.total, da) + "</td></tr>";
    var lead = r.leadDays <= 3 ? "Ready to ship within 5 working days after order confirmation" : "Within " + (r.leadDays + 5) + " days after order confirmation";
    var remarks = [
      "Prices are based on the quantities above; other quantities to be re-quoted.",
      "Exchange-rate basis: 1 " + cur + " = TWD " + r.rate + " (demo rate). Prices may be revised if the rate moves by more than 3%.",
      r.allocate && r.chargesCur > 0 ? "Unit prices include freight" + (r.charges.insurance ? " and insurance" : "") + " to " + esc(placeOf(r)) + "." : null,
      r.incoterm === "DAP" ? "Import duties and taxes at destination are for buyer's account." : null,
      r.incoterm === "EXW" ? "Goods to be collected at our factory; export clearance by buyer." : null,
      "Packing: export cartons on pallets, " + fmt(r.pack.cartons, 0) + " cartons in total."
    ].filter(Boolean);
    return head("QUOTATION", "No. <b>" + esc(snap.no) + "</b><br>Date: " + enDate(date) + "<br>Valid until: " + enDate(valid), snap) +
      '<div class="meta"><div class="box"><h4>To</h4><b>' + esc(c.name) + "</b><br>" + esc(c.contact) + "<br>" + esc(c.city) + ", " + esc(c.country) + "</div>" +
      '<div class="box"><h4>Terms</h4><table><tr><td>Incoterms 2020</td><td><b>' + r.incoterm + " " + esc(placeOf(r)) + "</b></td></tr><tr><td>Shipment</td><td>" + METHOD_EN[r.method] + (r.method === "sea" ? " from Taichung, Taiwan" : "") + "</td></tr><tr><td>Currency</td><td>" + cur + "</td></tr><tr><td>Payment</td><td>" + esc(c.payment) + "</td></tr><tr><td>Lead time</td><td>" + lead + "</td></tr></table></div></div>" +
      '<table class="it"><thead><tr><th>#</th><th>Part No. / Description</th><th>HS Code</th><th class="r">Qty (pcs)</th><th class="r">Unit Price (' + cur + ')</th><th class="r">Amount (' + cur + ")</th></tr></thead><tbody>" + rows + "</tbody></table>" +
      '<table class="tot">' + tot + "</table>" +
      '<div class="terms"><div><b>Packing</b>' + fmt(r.pack.cartons, 0) + " cartons｜N.W. " + fmt(r.pack.nw, 1) + " kg｜G.W. " + fmt(r.pack.gw, 1) + " kg｜" + fmt(r.pack.cbm, 3) + " CBM" + (r.method === "dhl" ? "｜Chargeable " + fmt(r.dhl.kg, 1) + " kg" : "") + "</div>" +
      "<div><b>Origin</b>Made in Taiwan</div></div>" +
      '<div style="margin-top:14px"><b style="font-size:10.5px;letter-spacing:.06em;color:#667">REMARKS</b><ol style="margin:4px 0 0;padding-left:18px">' + remarks.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ol></div>" +
      '<div class="sign"><div>For ' + esc(ERP.company.nameEn) + "<br>Authorized Signature</div><div>Accepted by Buyer<br>Signature &amp; Date</div></div>" +
      '<div class="foot">DEMO DOCUMENT — fictional company, customer, prices and freight rates. Prepared by ' + esc(REP_EN[snap.rep] || snap.rep.replace(/（示範）/, "")) + " with the Export Quotation System (demo).</div>";
  }

  function approvalHTML(snap, r) {
    var cur = r.currency, du = r.decimals.unit;
    var rows = r.lines.map(function (l) {
      var diff = l.listUnit ? (l.unit - l.listUnit) / l.listUnit * 100 : 0;
      return "<tr><td>" + esc(l.no) + '<div class="sub">' + esc(l.item.zh) + '</div></td><td class="r">' + fmt(l.qty, 0) + '</td><td class="r">' + fmt(l.item.cost, 2) + '</td><td class="r">' + fmt(l.listUnit, du) + '</td><td class="r">' + fmt(l.unit, du) + (l.override ? '<div class="sub">老闆口頭價 ' + (diff >= 0 ? "+" : "") + diff.toFixed(1) + "%</div>" : "") + '</td><td class="r">' + twd(l.salesTwd) + '</td><td class="r"><span class="badge ' + mgClass(l.marginPct) + '">' + l.marginPct.toFixed(1) + "%</span></td></tr>";
    }).join("");
    var gp = r.goodsTwd - r.costTwd;
    var stamp = r.approval === "none" ? '<span class="stamp ok">業務可直接發送</span>' : r.approval === "manager" ? '<span class="stamp">需業務經理核准（毛利低於 ' + ERP.approval.managerBelowPct + "%）</span>" : '<span class="stamp">需總經理核准（毛利低於 ' + ERP.approval.gmBelowPct + "%）</span>";
    return head("報價核准單", "單號 <b>" + esc(snap.no) + "</b><br>日期 " + snap.date + "<br>業務 " + esc(snap.rep), snap, true) +
      '<div class="meta"><div class="box"><h4>客戶</h4><b>' + esc(r.customer.name) + "</b><br>" + esc(r.customer.id) + "｜" + r.customer.tier + " 級客戶｜" + esc(r.customer.payment) + "</div>" +
      '<div class="box"><h4>條件</h4>' + r.incoterm + " " + esc(placeOf(r)) + "｜" + (r.method === "dhl" ? "DHL 快遞" : "海運") + "<br>幣別 " + cur + "，匯率 " + r.rate + "（示範）<br>合計 " + money(r.total, cur, r.decimals.amt) + "</div></div>" +
      '<table class="it"><thead><tr><th>料號／品名</th><th class="r">數量</th><th class="r">單位成本 TWD</th><th class="r">牌價 ' + cur + '</th><th class="r">報價 ' + cur + '</th><th class="r">銷貨 TWD</th><th class="r">毛利率</th></tr></thead><tbody>' + rows + "</tbody></table>" +
      '<table class="tot"><tr><td>銷貨金額</td><td>' + twd(r.goodsTwd) + "</td></tr><tr><td>標準成本</td><td>" + twd(r.costTwd) + "</td></tr><tr><td>毛利</td><td>" + twd(gp) + '</td></tr><tr class="g"><td>產品毛利率</td><td>' + r.marginPct.toFixed(1) + "%</td></tr><tr><td>代收運雜費（不計毛利）</td><td>" + twd(r.chargesTwd) + "</td></tr></table>" +
      '<div style="margin-top:18px">' + stamp + "</div>" +
      (r.warnings.length ? '<ul style="margin:12px 0 0;padding-left:18px;color:#b5483b">' + r.warnings.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>" : "") +
      '<div class="sign"><div>業務</div><div>業務經理</div><div>總經理</div></div>' +
      '<div class="foot">示範單據：公司、客戶、成本都是虛構的。毛利門檻（' + ERP.approval.managerBelowPct + "%／" + ERP.approval.gmBelowPct + "%）放在設定檔，可依公司規定調整。</div>";
  }

  function pickingHTML(snap, r) {
    var ship = addDays(new Date(snap.date + "T00:00:00"), r.leadDays + 5);
    var rows = r.lines.map(function (l) {
      var todo = l.shortage ? '缺 ' + fmt(l.shortage, 0) + " 支，需排生產（約 " + l.item.lead + " 天）" : "可直接備料";
      return "<tr><td>" + esc(l.no) + '<div class="sub">' + esc(l.item.zh) + "</div></td><td>" + esc(l.item.bin) + '</td><td class="r">' + fmt(l.qty, 0) + '</td><td class="r">' + fmt(l.item.stock, 0) + '</td><td class="r">' + (l.shortage ? '<b style="color:#b5483b">' + fmt(l.shortage, 0) + "</b>" : "0") + '</td><td class="r">' + fmt(l.cartons, 0) + "</td><td>" + todo + "</td></tr>";
    }).join("");
    return head("備料單", "單號 <b>" + esc(snap.no.replace("-Q", "-PK")) + "</b><br>依報價 " + esc(snap.no) + "<br>預計出貨 " + ymd(ship), snap, true) +
      '<p style="margin:0 0 12px">客戶 <b>' + esc(r.customer.name) + "</b>｜" + (r.method === "dhl" ? "DHL 快遞" : "海運") + "｜共 " + fmt(r.pack.cartons, 0) + " 箱。客戶確認訂單後才釋出給倉庫。</p>" +
      '<table class="it"><thead><tr><th>料號／品名</th><th>儲位</th><th class="r">需求量</th><th class="r">庫存</th><th class="r">缺料</th><th class="r">箱數</th><th>處理</th></tr></thead><tbody>' + rows + "</tbody></table>" +
      '<p class="sub" style="font-size:11px;color:#667">庫存數字是 ERP 查詢當下的帳上數量（示範）。正式版可加上已被其他訂單保留的數量。</p>' +
      '<div class="sign"><div>倉管</div><div>生管</div><div>覆核</div></div>' +
      '<div class="foot">示範單據：料號、庫存、儲位都是虛構的。</div>';
  }

  function shippingHTML(snap, r) {
    var c = r.customer, ship = addDays(new Date(snap.date + "T00:00:00"), r.leadDays + 5);
    var sea = r.method === "sea";
    var who = function (part) {
      if (r.method === "dhl") return r.incoterm === "DAP" ? "我方" : "客戶（到付）";
      if (part === "origin") return r.incoterm === "EXW" ? "客戶" : "我方";
      if (part === "ocean") return (r.incoterm === "CFR" || r.incoterm === "CIF") ? "我方" : "客戶";
      return r.incoterm === "CIF" ? "我方" : "客戶";
    };
    var rows = sea ? [
      ["起運港 → 目的港", "台中港 → " + c.port + "（" + r.sea.transit + "）"],
      ["裝運方式", r.sea.mode === "FCL" ? r.sea.containers + " × 20 呎整櫃" : "併櫃 LCL，" + fmt(r.sea.wm, 2) + " W/M"],
      ["台灣端費用", twd(r.sea.origin) + "，由" + who("origin") + "負擔"],
      ["海運費", twd(r.sea.ocean) + "，由" + who("ocean") + "負擔"],
      ["保險", r.incoterm === "CIF" ? twd(r.charges.insurance) + "，由我方投保" : "由客戶自理"],
      ["訂艙", "出貨日前 5 個工作天跟貨代訂艙（示意）"]
    ] : [
      ["寄送方式", "DHL Express，" + c.city + "（" + r.dhl.transit + "）"],
      ["計費重量", fmt(r.dhl.kg, 1) + " kg（實重和材積重取大）"],
      ["運費", twd(r.dhl.cost) + "，由" + who() + "負擔"],
      ["叫件", "出貨日下午 3 點前在 DHL 網站叫件（示意）"]
    ];
    var docs = ["商業發票 Commercial Invoice", "裝箱單 Packing List", sea ? "提單 B/L（貨代提供）" : "空運提單 AWB（DHL 提供）", "產地證明（客戶要求時）"];
    if (r.incoterm === "CIF") docs.push("保險單 Insurance Policy");
    var mark = esc(c.name.split(" ")[0].toUpperCase()) + "<br>" + esc((sea ? c.port : c.city).toUpperCase()) + "<br>P/O NO.: ____<br>C/NO.: 1-" + r.pack.cartons + "<br>MADE IN TAIWAN";
    return head("出貨準備單", "單號 <b>" + esc(snap.no.replace("-Q", "-SH")) + "</b><br>依報價 " + esc(snap.no) + "<br>預計出貨 " + ymd(ship), snap, true) +
      '<div class="meta"><div class="box"><h4>客戶與條件</h4><b>' + esc(c.name) + "</b><br>" + r.incoterm + " " + esc(placeOf(r)) + "｜" + esc(c.payment) + "</div>" +
      '<div class="box"><h4>貨物</h4>' + fmt(r.pack.cartons, 0) + " 箱｜淨重 " + fmt(r.pack.nw, 1) + " kg｜毛重 " + fmt(r.pack.gw, 1) + " kg<br>材積 " + fmt(r.pack.cbm, 3) + " CBM</div></div>" +
      '<table class="it"><tbody>' + rows.map(function (x) { return '<tr><td style="width:150px;color:#556">' + x[0] + "</td><td>" + x[1] + "</td></tr>"; }).join("") + "</tbody></table>" +
      '<div class="terms"><div><b>嘜頭 Shipping Marks</b><div class="marks">' + mark + "</div></div>" +
      '<div><b>要準備的文件</b><ul style="margin:4px 0 0;padding-left:18px">' + docs.map(function (d) { return "<li>" + d + "</li>"; }).join("") + "</ul></div></div>" +
      '<div class="sign"><div>業務</div><div>船務</div><div>倉管</div></div>' +
      '<div class="foot">示範單據：運費、航程、時程都是虛構的示範值，不是貨代或 DHL 的真實報價。</div>';
  }

  /* ---------- 紀錄 ---------- */
  function renderRecords() {
    var recs = load(KEY.records, []);
    var t = $("#records");
    if (!recs.length) { t.innerHTML = '<tr><td class="hint">還沒有報價紀錄。</td></tr>'; return; }
    var apv = { none: "可發送", manager: "待經理核准", gm: "待總經理核准" };
    t.innerHTML = '<thead><tr><th>單號</th><th>日期</th><th>客戶</th><th>條件</th><th class="r">合計</th><th class="r">毛利</th><th>核准</th><th></th></tr></thead><tbody>' +
      recs.map(function (x, i) {
        return "<tr><td><b>" + esc(x.no) + "</b></td><td>" + esc(x.date) + "</td><td>" + esc(x.customer) + "</td><td>" + esc(x.incoterm) + '</td><td class="r">' + esc(x.currency) + " " + fmt(x.total, x.currency === "JPY" ? 0 : 2) + '</td><td class="r"><span class="badge ' + mgClass(x.margin) + '">' + Number(x.margin).toFixed(1) + "%</span></td><td>" + apv[x.approval] + '</td><td><button class="btn sm ghost" type="button" data-open="' + i + '">開啟</button></td></tr>';
      }).join("") + "</tbody>";
  }
  function openRecord(i) {
    var x = load(KEY.records, [])[i]; if (!x) return;
    var inp = x.input;
    state.customerId = inp.customerId; state.method = inp.method; state.incoterm = inp.incoterm; state.allocate = !!inp.allocate;
    state.fx = Object.assign({}, ERP.fx, inp.fx); state.rep = x.rep;
    state.lines = inp.lines.map(function (l) { return { no: l.no, qty: l.qty, price: l.price == null ? "" : l.price }; });
    state.current = { no: x.no, date: x.date, rep: x.rep, input: inp };
    renderCustomer(); renderLines(); renderDocs();
    showTab("quotation");
    toast("已開啟 " + x.no);
  }
  function seedRecords() {
    if (load(KEY.records, null)) return;
    var seeds = [["C1003", "2026-12-21", 1, ERP.salesReps[1]], ["C1001", "2026-12-24", 2, ERP.salesReps[0]]];
    var recs = seeds.map(function (s) {
      var c = cust(s[0]);
      var inp = { customerId: c.id, method: c.method, incoterm: c.incoterm, allocate: false, fx: Object.assign({}, ERP.fx), lines: SAMPLES[c.id].map(function (l) { return { no: l.no, qty: l.qty, price: l.price == null ? null : l.price }; }) };
      var r = C.quote(ERP, inp);
      return { no: "TY-Q2612-" + String(s[2]).padStart(4, "0"), date: s[1], rep: s[3], input: inp, total: r.total, currency: r.currency, incoterm: r.incoterm, margin: r.marginPct, approval: r.approval, customer: c.name };
    }).reverse();
    save(KEY.records, recs); save(KEY.seq, 2);
  }

  /* ---------- 分頁與列印 ---------- */
  function showTab(name) {
    $$(".tab").forEach(function (b) { var on = b.dataset.tab === name; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); });
    $$(".pane").forEach(function (p) { p.classList.toggle("on", p.id === "tab-" + name); });
    window.scrollTo(0, 0);
    fitPapers();
  }
  function fitPapers() {
    $$(".paper-scroll").forEach(function (box) {
      var paper = $$(".paper", box).filter(function (p) { return !p.hidden; })[0];
      if (!paper || !box.clientWidth) return;
      var s = Math.min(1, box.clientWidth / 796);
      paper.style.transform = s < 1 ? "scale(" + s + ")" : "";
      paper.style.transformOrigin = "top left";
      paper.style.margin = s < 1 ? "0" : "0 auto";
      box.style.height = s < 1 ? Math.ceil(paper.offsetHeight * s) + 8 + "px" : "";
      box.style.overflow = s < 1 ? "hidden" : "";
    });
  }
  function printPaper(id) {
    if (!state.current) { toast("先在「報價作業」產生單據"); return; }
    var p = $("#" + id);
    $$(".paper").forEach(function (x) { x.classList.remove("print-target"); });
    p.classList.add("print-target");
    var t = p.style.transform; p.style.transform = "";
    window.print();
    p.style.transform = t;
  }

  /* ---------- 事件 ---------- */
  function bind() {
    $$(".tab").forEach(function (b) { b.addEventListener("click", function () { showTab(b.dataset.tab); }); });
    $("#cust").addEventListener("change", function (e) {
      var c = cust(e.target.value);
      state.customerId = c.id; state.method = c.method; state.incoterm = c.incoterm;
      renderCustomer(); refresh();
      toast("已帶入 " + c.name + " 的幣別、等級和慣用條件");
    });
    $("#rep").addEventListener("change", function (e) { state.rep = e.target.value; save(KEY.draft, state); });
    $("#sample").addEventListener("click", function () {
      state.lines = SAMPLES[state.customerId].map(function (l) { return { no: l.no, qty: l.qty, price: l.price == null ? "" : l.price }; });
      renderLines(); toast("已載入範例訂單");
    });
    $("#addline").addEventListener("click", function () {
      state.lines.push({ no: "", qty: "", price: "" }); renderLines();
      var last = $$("#lines .i-no").pop(); if (last) last.focus();
    });
    $("#lines").addEventListener("input", function (e) {
      var row = e.target.closest(".ln"); if (!row) return;
      var l = state.lines[+row.dataset.i];
      if (e.target.classList.contains("i-no")) {
        l.text = e.target.value;
        var rs = resolve(e.target.value);
        var before = l.no;
        l.no = rs.item ? rs.item.no : "";
        if (rs.item && rs.item.no !== before) {
          logLookup(rs.item);
          if (!l.qty) l.qty = rs.item.moq;
          $(".i-qty", row).value = l.qty;
        }
      } else if (e.target.classList.contains("i-qty")) l.qty = e.target.value;
      else if (e.target.classList.contains("i-price")) l.price = e.target.value;
      refresh();
    });
    $("#lines").addEventListener("change", function (e) {
      if (!e.target.classList.contains("i-no")) return;
      var row = e.target.closest(".ln"), l = state.lines[+row.dataset.i];
      if (l.no && e.target.value !== l.no) { e.target.value = l.no; l.text = l.no; refresh(); }
    });
    $("#lines").addEventListener("click", function (e) {
      if (!e.target.classList.contains("del")) return;
      state.lines.splice(+e.target.closest(".ln").dataset.i, 1);
      renderLines();
    });
    $("#method").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      state.method = b.dataset.v; refresh();
    });
    $("#terms").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      state.incoterm = b.dataset.v; refresh();
    });
    $("#alloc").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      state.allocate = b.dataset.v === "1"; refresh();
    });
    ["USD", "EUR", "JPY"].forEach(function (k) {
      $("#fx-" + k).addEventListener("input", function (e) { var v = parseFloat(e.target.value); if (v > 0) { state.fx[k] = v; refresh(); } });
    });
    $("#docsel").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      $$("#docsel button").forEach(function (x) { x.classList.toggle("on", x === b); });
      ["approval", "picking", "shipping"].forEach(function (k) { $("#paper-" + k).hidden = k !== b.dataset.v; });
      fitPapers();
    });
    $$("[data-print]").forEach(function (b) { b.addEventListener("click", function () { printPaper(b.dataset.print); }); });
    $("#print-internal").addEventListener("click", function () {
      var on = $("#docsel button.on").dataset.v; printPaper("paper-" + on);
    });
    $("#records").addEventListener("click", function (e) { var b = e.target.closest("[data-open]"); if (b) openRecord(+b.dataset.open); });
    $("#reset").addEventListener("click", function () { $("#reset-confirm").hidden = false; });
    $("#reset-no").addEventListener("click", function () { $("#reset-confirm").hidden = true; });
    $("#reset-yes").addEventListener("click", function () {
      [KEY.draft, KEY.records, KEY.seq].forEach(drop);
      seedRecords(); state = defaultState();
      renderCustomer(); renderLines(); renderDocs(); renderRecords();
      $("#reset-confirm").hidden = true; toast("已還原示範資料");
    });
    window.addEventListener("resize", fitPapers);
    window.addEventListener("afterprint", function () { $$(".paper").forEach(function (x) { x.classList.remove("print-target"); }); fitPapers(); });
  }

  function init() {
    $("#partlist").innerHTML = ERP.items.map(function (i) { return '<option value="' + esc(i.no) + '">' + esc(i.zh) + "</option>"; }).join("");
    seedRecords();
    state = load(KEY.draft, null);
    if (!state || !cust(state.customerId) || !Array.isArray(state.lines)) state = defaultState();
    state.fx = Object.assign({}, ERP.fx, state.fx);
    bind();
    renderCustomer(); renderLines(); renderDocs(); renderRecords();
    var first = state.lines.filter(function (l) { return item(l.no); })[0];
    if (first) logLookup(item(first.no));
  }
  init();
})();
