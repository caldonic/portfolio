/* 報價計算：純函式，不碰畫面。瀏覽器和 Node 都能跑（repo 的 tests/ 用 Node 驗算，
   backend/ 的 Python 版用同一份測資對答案）。 */
(function (root) {
  var DEC = { USD: { unit: 4, amt: 2 }, EUR: { unit: 4, amt: 2 }, JPY: { unit: 2, amt: 0 } };
  var SEA_TERMS = ["EXW", "FOB", "CFR", "CIF"];
  var DHL_TERMS = ["EXW", "DAP"];

  function round(v, d) { var p = Math.pow(10, d); return Math.round((v + Number.EPSILON) * p) / p; }
  function ceilHalf(kg) { return Math.ceil(kg * 2 - 1e-9) / 2; }

  function dhlCost(erp, zone, kg) {
    var z = erp.dhl.zones[zone];
    if (!z || kg <= 0) return 0;
    var base;
    if (kg <= 30) base = z[0] + Math.max(0, (kg - 0.5) / 0.5) * z[1];
    else base = z[0] + 59 * z[1] + Math.ceil(kg - 30 - 1e-9) * z[2];
    return Math.round(base * (1 + erp.dhl.fuelPct / 100));
  }

  function packLines(erp, lines) {
    var out = { cartons: 0, nw: 0, gw: 0, cbm: 0, dhlKg: 0 };
    lines.forEach(function (l) {
      var it = l.item, c = Math.ceil(l.qty / it.perCtn);
      var nw = l.qty * it.g / 1000, gw = nw + c * it.tare;
      var vol = it.ctn[0] * it.ctn[1] * it.ctn[2];
      var perCtnKg = c ? gw / c : 0, volKg = vol / erp.dhl.divisor;
      l.cartons = c; l.nw = nw; l.gw = gw; l.cbm = c * vol / 1e6;
      out.cartons += c; out.nw += nw; out.gw += gw; out.cbm += l.cbm;
      out.dhlKg += c * Math.max(perCtnKg, volKg);
    });
    out.nw = round(out.nw, 2); out.gw = round(out.gw, 2); out.cbm = round(out.cbm, 3);
    out.dhlKg = ceilHalf(out.dhlKg);
    return out;
  }

  function seaCost(erp, port, pack, usd) {
    var p = erp.sea.ports[port];
    if (!p) return null;
    var s = erp.sea;
    var wm = Math.max(pack.cbm, pack.gw / 1000, s.minWM);
    wm = round(wm, 3);
    var lcl = {
      mode: "LCL", wm: wm,
      ocean: Math.round(wm * p.lcl * usd),
      origin: Math.round(s.lclOrigin.trucking + s.lclOrigin.thcPerWM * wm + s.lclOrigin.doc + s.lclOrigin.customs)
    };
    var n = Math.max(1, Math.ceil(pack.cbm / s.fcl20Cbm - 1e-9), Math.ceil(pack.gw / s.fcl20Kg - 1e-9));
    var fcl = {
      mode: "FCL", containers: n,
      ocean: Math.round(n * p.fcl20 * usd),
      origin: Math.round(n * (s.fclOrigin.trucking + s.fclOrigin.thcPerCtnr) + s.fclOrigin.doc + s.fclOrigin.customs)
    };
    var pick = (fcl.ocean + fcl.origin) < (lcl.ocean + lcl.origin) ? fcl : lcl;
    pick.transit = p.transit;
    pick.alt = pick === fcl ? lcl : fcl;
    return pick;
  }

  function quote(erp, input) {
    var cust = erp.customers.filter(function (c) { return c.id === input.customerId; })[0];
    if (!cust) throw new Error("找不到客戶 " + input.customerId);
    var cur = cust.currency, dec = DEC[cur];
    var fx = Object.assign({}, erp.fx, input.fx || {});
    var rate = fx[cur];
    var usd = fx.USD;
    var disc = erp.tiers[cust.tier] || 0;
    var method = input.method || cust.method;
    var terms = method === "dhl" ? DHL_TERMS : SEA_TERMS;
    var incoterm = input.incoterm || cust.incoterm;
    var warnings = [];
    if (terms.indexOf(incoterm) < 0) {
      warnings.push(incoterm + " 不適用" + (method === "dhl" ? "快遞" : "海運") + "，已改成 " + terms[terms.length - 1]);
      incoterm = terms[terms.length - 1];
    }

    var lines = (input.lines || []).filter(function (l) { return l.no && l.qty > 0; }).map(function (l) {
      var it = erp.items.filter(function (i) { return i.no === l.no; })[0];
      if (!it) throw new Error("ERP 沒有料號 " + l.no);
      var listUnit = round(it.price * (1 - disc) / rate, dec.unit);
      var unit = (l.price != null && l.price !== "" && !isNaN(l.price)) ? round(Number(l.price), dec.unit) : listUnit;
      var amount = round(unit * l.qty, dec.amt);
      var salesTwd = amount * rate, costTwd = it.cost * l.qty;
      var line = {
        no: it.no, item: it, qty: l.qty, listUnit: listUnit, unit: unit, override: unit !== listUnit,
        amount: amount, salesTwd: Math.round(salesTwd), costTwd: Math.round(costTwd),
        marginPct: salesTwd ? round((salesTwd - costTwd) / salesTwd * 100, 1) : 0,
        shortage: Math.max(0, l.qty - it.stock)
      };
      if (l.qty < it.moq) warnings.push(it.no + " 數量低於最小訂購量 " + it.moq.toLocaleString("en-US") + " 支");
      if (line.shortage) warnings.push(it.no + " 庫存不足，差 " + line.shortage.toLocaleString("en-US") + " 支，需排生產");
      if (salesTwd < costTwd) warnings.push(it.no + " 單價低於成本");
      return line;
    });

    var pack = packLines(erp, lines);
    var dhl = { kg: pack.dhlKg, cost: dhlCost(erp, cust.dhlZone, pack.dhlKg), transit: erp.dhl.transit[cust.dhlZone] };
    var sea = seaCost(erp, cust.port, pack, usd);
    var suggest = pack.dhlKg <= 70 ? "dhl" : "sea";
    if (method === "dhl" && pack.dhlKg > 70) warnings.push("快遞計費重 " + pack.dhlKg + " kg，超過 70 kg 通常改走海運比較划算");

    var goods = round(lines.reduce(function (s, l) { return s + l.amount; }, 0), dec.amt);
    var goodsTwd = goods * rate;
    var costTwd = lines.reduce(function (s, l) { return s + l.costTwd; }, 0);
    var charges = { origin: 0, freight: 0, insurance: 0 };
    if (method === "dhl") {
      if (incoterm === "DAP") charges.freight = dhl.cost;
    } else if (sea) {
      if (incoterm !== "EXW") charges.origin = sea.origin;
      if (incoterm === "CFR" || incoterm === "CIF") charges.freight = sea.ocean;
      if (incoterm === "CIF") {
        var insured = (goodsTwd + sea.origin + sea.ocean) * erp.insurance.upliftPct / 100;
        charges.insurance = Math.max(erp.insurance.minTwd, Math.round(insured * erp.insurance.pct / 100));
      }
    }
    var chargesTwd = charges.origin + charges.freight + charges.insurance;
    var chargesCur = round(chargesTwd / rate, dec.amt);

    if (input.allocate && chargesCur > 0 && goods > 0) {
      lines.forEach(function (l) {
        var add = chargesCur * (l.amount / goods) / l.qty;
        l.unit = round(l.unit + add, dec.unit);
        l.amount = round(l.unit * l.qty, dec.amt);
      });
      goods = round(lines.reduce(function (s, l) { return s + l.amount; }, 0), dec.amt);
    }
    var freightLine = input.allocate ? 0 : chargesCur;
    var total = round(goods + freightLine, dec.amt);

    var marginPct = goodsTwd ? round((goodsTwd - costTwd) / goodsTwd * 100, 1) : 0;
    var minLine = lines.reduce(function (m, l) { return Math.min(m, l.marginPct); }, 100);
    var worst = Math.min(marginPct, lines.length ? minLine : 100);
    var approval = worst < erp.approval.gmBelowPct ? "gm" : worst < erp.approval.managerBelowPct ? "manager" : "none";
    var leadDays = lines.reduce(function (m, l) { return Math.max(m, l.shortage ? l.item.lead : 3); }, 0);

    return {
      customer: cust, currency: cur, rate: rate, fx: fx, method: method, incoterm: incoterm, terms: terms,
      lines: lines, pack: pack, dhl: dhl, sea: sea, suggest: suggest,
      goods: goods, charges: charges, chargesTwd: chargesTwd, chargesCur: chargesCur,
      freightLine: freightLine, allocate: !!input.allocate, total: total,
      goodsTwd: Math.round(goodsTwd), costTwd: costTwd, marginPct: marginPct, minLineMargin: lines.length ? minLine : null,
      approval: approval, leadDays: leadDays, warnings: warnings, decimals: dec
    };
  }

  var api = { quote: quote, dhlCost: dhlCost, packLines: packLines, seaCost: seaCost, round: round, ceilHalf: ceilHalf, DEC: DEC, SEA_TERMS: SEA_TERMS, DHL_TERMS: DHL_TERMS };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.QuoteCalc = api;
})(this);
