/* 模擬 ERP 資料：公司、客戶、料號、價格、費率全部虛構，只供示範。
   真實上線時，這些資料來自 ERP 的唯讀檢視表（見 repo 的 backend/sql/views.sql）。 */
(function (root) {
  var ERP = {
    company: {
      nameEn: "Taiyue Fasteners Co., Ltd.",
      nameZh: "台岳扣件工業（虛構）",
      addressEn: "No. 1, Demo Rd., Taiping Dist., Taichung City, Taiwan (fictional)",
      tel: "+886-4-0000-0000 (demo)",
      email: "sales@example.com"
    },
    asOf: "2026-12-28",
    // 示範匯率：每 1 外幣等於多少新台幣（不是真實牌告）
    fx: { USD: 31.85, EUR: 34.20, JPY: 0.2105 },
    tiers: { A: 0.08, B: 0.04, C: 0 },          // 客戶等級折扣
    salesReps: ["王小明（示範）", "陳怡君（示範）"],
    customers: [
      { id: "C1001", name: "Nordwerk Industrietechnik GmbH", country: "Germany", city: "Hamburg", currency: "EUR", tier: "A",
        incoterm: "FOB", method: "sea", port: "Hamburg", dhlZone: 4, payment: "T/T 30 days after B/L date", contact: "Mr. K. Weber (fictional)" },
      { id: "C1002", name: "Pacific Rim Supply LLC", country: "United States", city: "Los Angeles", currency: "USD", tier: "B",
        incoterm: "CIF", method: "sea", port: "Los Angeles", dhlZone: 3, payment: "T/T 30% deposit, 70% before shipment", contact: "Ms. J. Ortiz (fictional)" },
      { id: "C1003", name: "Kitamura Kikai K.K.", country: "Japan", city: "Tokyo", currency: "JPY", tier: "B",
        incoterm: "CFR", method: "sea", port: "Tokyo", dhlZone: 2, payment: "T/T 60 days end of month", contact: "Mr. S. Kitamura (fictional)" },
      { id: "C1004", name: "Lumen Assembly Sdn. Bhd.", country: "Malaysia", city: "Penang", currency: "USD", tier: "C",
        incoterm: "DAP", method: "dhl", port: "Penang", dhlZone: 1, payment: "T/T in advance", contact: "Mr. A. Rahman (fictional)" },
      { id: "C1005", name: "Oakridge Tools Pty Ltd", country: "Australia", city: "Melbourne", currency: "USD", tier: "C",
        incoterm: "FOB", method: "sea", port: "Melbourne", dhlZone: 3, payment: "T/T 30 days after B/L date", contact: "Ms. R. Hughes (fictional)" }
    ],
    // 單位：價格與成本為新台幣／支；重量 g／支；箱子 cm、kg
    items: [
      { no: "TY-HB-M8x30-88Z", en: "Hex Bolt M8x30, Grade 8.8, Zinc Plated", zh: "六角螺栓 M8x30 8.8級 鍍鋅", hs: "7318.15", cost: 0.92, price: 1.32, g: 17.8, perCtn: 1500, ctn: [32, 22, 16], tare: 0.6, stock: 48000, bin: "A-03-2", lead: 14, moq: 3000 },
      { no: "TY-HB-M10x40-88Z", en: "Hex Bolt M10x40, Grade 8.8, Zinc Plated", zh: "六角螺栓 M10x40 8.8級 鍍鋅", hs: "7318.15", cost: 1.55, price: 2.18, g: 33.5, perCtn: 800, ctn: [32, 22, 16], tare: 0.6, stock: 21000, bin: "A-03-4", lead: 14, moq: 2000 },
      { no: "TY-HB-M12x50-109B", en: "Hex Bolt M12x50, Grade 10.9, Black Oxide", zh: "六角螺栓 M12x50 10.9級 黑染", hs: "7318.15", cost: 3.10, price: 4.35, g: 56.0, perCtn: 450, ctn: [32, 22, 16], tare: 0.6, stock: 6200, bin: "A-05-1", lead: 21, moq: 1000 },
      { no: "TY-SC-M6x20-129", en: "Socket Head Cap Screw M6x20, Grade 12.9", zh: "內六角螺絲 M6x20 12.9級", hs: "7318.15", cost: 0.86, price: 1.25, g: 7.1, perCtn: 4000, ctn: [32, 22, 16], tare: 0.6, stock: 90000, bin: "B-01-3", lead: 14, moq: 5000 },
      { no: "TY-SC-M8x25-A2", en: "Socket Head Cap Screw M8x25, Stainless A2-70", zh: "內六角螺絲 M8x25 不鏽鋼 A2-70", hs: "7318.15", cost: 2.40, price: 3.45, g: 14.9, perCtn: 2000, ctn: [32, 22, 16], tare: 0.6, stock: 12500, bin: "B-02-1", lead: 21, moq: 2000 },
      { no: "TY-FN-M10-8Z", en: "Hex Flange Nut M10, Class 8, Zinc Plated", zh: "六角凸緣螺帽 M10 8級 鍍鋅", hs: "7318.16", cost: 0.74, price: 1.08, g: 12.6, perCtn: 2500, ctn: [32, 22, 16], tare: 0.6, stock: 60000, bin: "C-01-2", lead: 10, moq: 5000 },
      { no: "TY-FW-M10-Z", en: "Flat Washer M10, Zinc Plated", zh: "平華司 M10 鍍鋅", hs: "7318.22", cost: 0.21, price: 0.34, g: 4.3, perCtn: 8000, ctn: [32, 22, 16], tare: 0.6, stock: 150000, bin: "C-04-1", lead: 7, moq: 10000 },
      { no: "TY-ST-4.2x19-PH", en: "Self-Tapping Screw ST4.2x19, Pan Head, Zinc", zh: "自攻螺絲 ST4.2x19 圓頭 鍍鋅", hs: "7318.14", cost: 0.18, price: 0.29, g: 2.1, perCtn: 15000, ctn: [32, 22, 16], tare: 0.6, stock: 220000, bin: "D-02-3", lead: 10, moq: 20000 },
      { no: "TY-AN-M12x100-A4", en: "Wedge Anchor M12x100, Stainless A4", zh: "膨脹螺栓 M12x100 不鏽鋼 A4", hs: "7318.15", cost: 18.50, price: 26.00, g: 98.0, perCtn: 200, ctn: [32, 22, 16], tare: 0.6, stock: 1600, bin: "E-01-1", lead: 28, moq: 200 },
      { no: "TY-TR-M16x1000-48Z", en: "Threaded Rod M16x1000, Grade 4.8, Zinc", zh: "全牙螺桿 M16x1000 4.8級 鍍鋅", hs: "7318.15", cost: 38.00, price: 52.00, g: 1250, perCtn: 10, ctn: [104, 12, 12], tare: 0.4, stock: 900, bin: "F-02-1", lead: 21, moq: 50 }
    ],
    // 示範運費：都是虛構的，不是 DHL 或船公司的真實價格
    dhl: {
      divisor: 5000, fuelPct: 26, transit: { 1: "2–3 天", 2: "2–3 天", 3: "3–5 天", 4: "3–5 天" },
      // 新台幣：首 0.5kg、每續 0.5kg（30kg 以內）、30kg 以上每 kg
      zones: { 1: [1150, 260, 420], 2: [1250, 280, 460], 3: [1650, 420, 690], 4: [1750, 450, 740] }
    },
    sea: {
      origin: "Taichung",
      // 美元：併櫃每 W/M、20 呎櫃一只、航程
      ports: {
        "Hamburg": { lcl: 68, fcl20: 1650, transit: "約 32 天" },
        "Los Angeles": { lcl: 75, fcl20: 1900, transit: "約 18 天" },
        "Tokyo": { lcl: 42, fcl20: 650, transit: "約 5 天" },
        "Penang": { lcl: 35, fcl20: 520, transit: "約 9 天" },
        "Melbourne": { lcl: 58, fcl20: 1350, transit: "約 20 天" }
      },
      // 新台幣：台灣端費用（FOB 以上由我方負擔）
      lclOrigin: { trucking: 1800, thcPerWM: 450, doc: 1500, customs: 1200 },
      fclOrigin: { trucking: 9000, thcPerCtnr: 6800, doc: 1500, customs: 1200 },
      fcl20Cbm: 28, fcl20Kg: 21000, minWM: 1
    },
    insurance: { pct: 0.15, upliftPct: 110, minTwd: 500 },
    approval: { managerBelowPct: 18, gmBelowPct: 10 },
    validityDays: 30
  };
  if (typeof module !== "undefined" && module.exports) module.exports = ERP; else root.ERP = ERP;
})(this);
