/* 示範資料：商品、訂單都只存在這台瀏覽器的 localStorage，不會送到任何伺服器 */
var PRODUCTS = [
  { id: 'P01', name: '植萃染膏 100g', cat: '染髮', price: 380, whole: 240, min: 6, color: '#7a4b3a', shape: 'tube', opts: ['5/0 自然棕', '6/43 銅金', '7/1 霧灰', '8/12 奶茶米'], stock: 86, safe: 40 },
  { id: 'P02', name: '雙氧乳 6% 1000ml', cat: '染髮', price: 290, whole: 180, min: 4, color: '#d9d4c7', shape: 'bottle', opts: ['6%', '9%'], stock: 22, safe: 30 },
  { id: 'P03', name: '深層修護護髮素 500ml', cat: '護髮', price: 520, whole: 330, min: 6, color: '#c9a7d8', shape: 'pump', opts: [], stock: 64, safe: 24 },
  { id: 'P04', name: '燙後鎖色髮膜 250g', cat: '護髮', price: 460, whole: 290, min: 6, color: '#f0c9a8', shape: 'jar', opts: [], stock: 41, safe: 20 },
  { id: 'P05', name: '溫和燙髮劑 1劑+2劑', cat: '燙髮', price: 650, whole: 420, min: 3, color: '#8fb8c9', shape: 'bottle', opts: ['健康髮', '受損髮'], stock: 18, safe: 20 },
  { id: 'P06', name: '胺基酸洗髮精 500ml', cat: '洗髮', price: 420, whole: 260, min: 6, color: '#9cc9a5', shape: 'pump', opts: [], stock: 120, safe: 36 },
  { id: 'P07', name: '輕盈護髮油 100ml', cat: '造型', price: 560, whole: 360, min: 6, color: '#e2b65a', shape: 'dropper', opts: [], stock: 55, safe: 20 },
  { id: 'P08', name: '染前隔離精華 200ml', cat: '染髮', price: 340, whole: 210, min: 6, color: '#b5c7e8', shape: 'bottle', opts: [], stock: 9, safe: 15 }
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

var STORE_KEY = 'demo-hairlab-orders-v1';
var STOCK_KEY = 'demo-hairlab-stock-v1';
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
function newOrderNo() { var d = new Date(); return 'HL' + d.getFullYear().toString().slice(2) + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + Math.floor(1000 + Math.random() * 9000); }

function seedOrders() {
  var buyers = [
    ['日光髮藝（示範）', 'salon'], ['陳小姐', 'retail'], ['小巷剪髮室（示範）', 'salon'], ['林先生', 'retail'], ['北角沙龍（示範）', 'salon'],
    ['黃小姐', 'retail'], ['木子髮型（示範）', 'salon'], ['張小姐', 'retail'], ['日光髮藝（示範）', 'salon'], ['周先生', 'retail'], ['小巷剪髮室（示範）', 'salon'], ['吳小姐', 'retail']
  ];
  var status = ['待付款', '已付款', '已出貨', '已完成'], pays = ['信用卡', 'ATM 轉帳', '貨到付款'], ships = ['宅配', '7-11 取貨'];
  var out = [], now = Date.now();
  buyers.forEach(function (b, i) {
    var items = [], n = 1 + (i % 3);
    for (var k = 0; k < n; k++) {
      var p = PRODUCTS[(i * 3 + k * 5) % PRODUCTS.length], salon = b[1] === 'salon';
      items.push({ id: p.id, name: p.name, opt: p.opts.length ? p.opts[(i + k) % p.opts.length] : '', qty: salon ? p.min * (1 + (i + k) % 3) : 1 + (k % 2), price: salon ? p.whole : p.price });
    }
    var total = items.reduce(function (s, x) { return s + x.qty * x.price; }, 0);
    var tm = now - (12 - i) * 13 * 3600e3, dd = new Date(tm);
    out.push({ no: 'HL' + String(dd.getFullYear()).slice(2) + ('0' + (dd.getMonth() + 1)).slice(-2) + ('0' + dd.getDate()).slice(-2) + '-' + (3101 + i * 37), time: tm, buyer: b[0], type: b[1], phone: '09xx-xxx-' + (100 + i * 7), ship: ships[i % 2], pay: pays[i % 3], items: items, total: total + (total >= 1500 ? 0 : 100), status: status[i < 3 ? 3 : (i < 7 ? 2 : (i < 10 ? 1 : 0))], note: '' });
  });
  return out.reverse();
}
