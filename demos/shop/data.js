/* 商品資料與訂單、庫存的讀寫（目前存在瀏覽器 localStorage） */
var PRODUCTS = [
  { id: 'P01', name: '植萃染膏 100g', cat: '染髮', price: 380, whole: 240, min: 6, color: '#7a4b3a', shape: 'tube', opts: ['5/0 自然棕', '6/43 銅金', '7/1 霧灰', '8/12 奶茶米'], stock: 86, safe: 40 },
  { id: 'P02', name: '雙氧乳 6% 1000ml', cat: '染髮', price: 290, whole: 180, min: 4, color: '#d9d4c7', shape: 'bottle', opts: ['6%', '9%'], stock: 22, safe: 30 },
  { id: 'P03', name: '深層修護護髮素 500ml', cat: '護髮', price: 580, whole: 365, min: 6, color: '#c9a7d8', shape: 'pump', opts: [], stock: 64, safe: 24 },
  { id: 'P04', name: '燙後鎖色髮膜 250g', cat: '護髮', price: 460, whole: 290, min: 6, color: '#f0c9a8', shape: 'jar', opts: [], stock: 41, safe: 20 },
  { id: 'P05', name: '溫和燙髮劑 1劑+2劑 各500ml', cat: '燙髮', price: 690, whole: 435, min: 3, color: '#8fb8c9', shape: 'bottle', opts: ['健康髮', '受損髮'], stock: 18, safe: 20 },
  { id: 'P06', name: '胺基酸洗髮精 500ml', cat: '洗髮', price: 450, whole: 275, min: 6, color: '#9cc9a5', shape: 'pump', opts: [], stock: 120, safe: 36 },
  { id: 'P07', name: '輕盈護髮油 100ml', cat: '造型', price: 560, whole: 360, min: 6, color: '#e2b65a', shape: 'dropper', opts: [], stock: 55, safe: 20 },
  { id: 'P08', name: '染前頭皮隔離液 200ml', cat: '染髮', price: 350, whole: 215, min: 6, color: '#b5c7e8', shape: 'bottle', opts: [], stock: 9, safe: 15 }
];

function productSVG(p) {
  var c = p.color, s = '';
  if (p.shape === 'tube') s = '<rect x="70" y="30" width="60" height="18" rx="3" fill="#333"/><path d="M60 48 H140 L132 170 H68 Z" fill="' + c + '"/><rect x="74" y="80" width="52" height="40" rx="4" fill="#fff" opacity=".85"/><rect x="82" y="92" width="36" height="5" fill="' + c + '"/><rect x="82" y="102" width="24" height="4" fill="#bbb"/>';
  if (p.shape === 'bottle') s = '<rect x="86" y="22" width="28" height="24" rx="4" fill="#444"/><path d="M76 46 H124 Q138 56 138 76 V168 Q138 176 130 176 H70 Q62 176 62 168 V76 Q62 56 76 46Z" fill="' + c + '"/><rect x="72" y="92" width="56" height="50" rx="4" fill="#fff" opacity=".85"/><rect x="80" y="104" width="40" height="5" fill="' + c + '"/><rect x="80" y="114" width="28" height="4" fill="#bbb"/>';
  if (p.shape === 'pump') s = '<path d="M96 18 H132 V26 H104 V40 H96Z" fill="#444"/><rect x="90" y="40" width="20" height="14" fill="#444"/><rect x="66" y="54" width="68" height="122" rx="14" fill="' + c + '"/><rect x="76" y="96" width="48" height="48" rx="4" fill="#fff" opacity=".85"/><rect x="84" y="108" width="32" height="5" fill="' + c + '"/><rect x="84" y="118" width="22" height="4" fill="#bbb"/>';
  if (p.shape === 'jar') s = '<rect x="56" y="80" width="88" height="22" rx="6" fill="#444"/><rect x="52" y="100" width="96" height="76" rx="12" fill="' + c + '"/><rect x="66" y="116" width="68" height="40" rx="4" fill="#fff" opacity=".85"/><rect x="74" y="128" width="52" height="5" fill="' + c + '"/>';
  if (p.shape === 'dropper') s = '<ellipse cx="100" cy="28" rx="12" ry="14" fill="#333"/><rect x="90" y="38" width="20" height="22" fill="#222"/><path d="M74 60 H126 Q134 60 134 70 V168 Q134 176 126 176 H74 Q66 176 66 168 V70 Q66 60 74 60Z" fill="' + c + '" opacity=".9"/><rect x="76" y="100" width="48" height="44" rx="4" fill="#fff" opacity=".85"/><rect x="84" y="112" width="32" height="5" fill="#b08a3a"/>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#f5f1ec"/><ellipse cx="100" cy="180" rx="56" ry="7" fill="#000" opacity=".08"/>' + s + '</svg>');
}

var STORE_KEY = 'muguang-orders-v3';
var STOCK_KEY = 'muguang-stock-v3';
var STATUS = ['新訂單', '備貨中', '已出貨', '已完成'];
function payOf(ship, type) { return type === 'salon' ? '月結' : (ship === '宅配' ? '貨到付款' : '取貨付款'); }
function money(n) { return 'NT$' + Math.round(n).toLocaleString('en-US'); }
function loadOrders() {
  var raw = localStorage.getItem(STORE_KEY);
  if (raw) return JSON.parse(raw);
  var seed = seedOrders(); localStorage.setItem(STORE_KEY, JSON.stringify(seed)); return seed;
}
function saveOrders(o) { localStorage.setItem(STORE_KEY, JSON.stringify(o)); }
function loadStock() {
  var raw = localStorage.getItem(STOCK_KEY), m = raw ? JSON.parse(raw) : {};
  PRODUCTS.forEach(function (p) { if (m[p.id] == null) m[p.id] = p.stock; });
  return m;
}
function saveStock(m) { localStorage.setItem(STOCK_KEY, JSON.stringify(m)); }
function twDate(t) { return new Date((t === undefined ? Date.now() : +t) + 8 * 3600e3); }
function newOrderNo() { var d = twDate(); return 'HL' + d.getUTCFullYear().toString().slice(2) + ('0' + (d.getUTCMonth() + 1)).slice(-2) + ('0' + d.getUTCDate()).slice(-2) + '-' + Math.floor(1000 + Math.random() * 9000); }

function seedOrders() {
  var buyers = [
    ['阿萍髮型（板橋）', 'salon', '0932-***-418'], ['陳怡君', 'retail', '0915-***-206'], ['佩佩剪髮室（中和）', 'salon', '0921-***-753'], ['林家豪', 'retail', '0978-***-031'], ['小彥美髮（三重）', 'salon', '0936-***-582'],
    ['黃詩涵', 'retail', '0952-***-694'], ['禾子髮廊（永和）', 'salon', '0910-***-347'], ['張雅婷', 'retail', '0988-***-125'], ['阿萍髮型（板橋）', 'salon', '0932-***-418'], ['周冠宇', 'retail', '0963-***-870'], ['佩佩剪髮室（中和）', 'salon', '0921-***-753'], ['吳佩珊', 'retail', '0919-***-462']
  ];
  var ships = ['宅配', '7-11 取貨'], gaps = [0, 9, 23, 31, 52, 60, 77, 95, 118, 126, 149, 171];
  var out = [], now = Date.now();
  buyers.forEach(function (b, i) {
    var items = [], n = 1 + (i % 3);
    for (var k = 0; k < n; k++) {
      var p = PRODUCTS[(i * 3 + k * 5) % PRODUCTS.length], salon = b[1] === 'salon';
      items.push({ id: p.id, name: p.name, opt: p.opts.length ? p.opts[(i + k) % p.opts.length] : '', qty: salon ? p.min * (1 + (i + k) % 3) : 1 + (k % 2), price: salon ? p.whole : p.price });
    }
    var total = items.reduce(function (s, x) { return s + x.qty * x.price; }, 0);
    var tm = now - (gaps[11] - gaps[i] + 2) * 3600e3 - (i * 17 % 60) * 60e3, dd = twDate(tm), ship = b[1] === 'salon' ? '宅配' : ships[(i >> 1) % 2];
    var notes = { 0: '發票請開三聯式', 1: '請放大樓管理室', 4: '週一公休，請避開', 9: '色號 7/1 如果缺貨可以換 8/12' };
    out.push({ no: 'HL' + String(dd.getUTCFullYear()).slice(2) + ('0' + (dd.getUTCMonth() + 1)).slice(-2) + ('0' + dd.getUTCDate()).slice(-2) + '-' + (3101 + i * 37 + (i * 7919) % 23), time: tm, buyer: b[0], type: b[1], phone: b[2], ship: ship, pay: payOf(ship, b[1]), items: items, total: total + (total >= 1500 ? 0 : 100), status: STATUS[i < 3 ? 3 : (i < 7 ? 2 : (i < 10 ? 1 : 0))], note: notes[i] || '' });
  });
  return out.reverse();
}
