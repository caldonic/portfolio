/* 程式產生的插畫「照片」：示範用，不使用任何真實照片或真人肖像 */
(function () {
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(r, a) { return a[Math.floor(r() * a.length)]; }
  function ridge(r, w, baseY, amp, steps) {
    var d = 'M0 ' + baseY, y = baseY;
    for (var i = 1; i <= steps; i++) {
      y = baseY + (r() - 0.5) * amp;
      d += ' L' + (w * i / steps).toFixed(1) + ' ' + y.toFixed(1);
    }
    return d;
  }

  var builders = {
    landscape: function (r, w, h) {
      var skies = [['#f6d5a8', '#e98a6b', '#5b4a7a'], ['#cfe6f2', '#8fbad6', '#3f6c8f'], ['#fde2c4', '#f3a683', '#6c5b7b'], ['#e3efe6', '#a7c4b5', '#4c6f66']];
      var s = pick(r, skies), id = 'g' + Math.floor(r() * 1e9);
      var out = '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + s[2] + '"/><stop offset=".55" stop-color="' + s[1] + '"/><stop offset="1" stop-color="' + s[0] + '"/></linearGradient></defs>';
      out += '<rect width="' + w + '" height="' + h + '" fill="url(#' + id + ')"/>';
      out += '<circle cx="' + (w * (0.2 + r() * 0.6)) + '" cy="' + (h * (0.3 + r() * 0.15)) + '" r="' + (w * 0.07) + '" fill="#fff4dc" opacity=".85"/>';
      var cols = ['#7d6b8f', '#5d4f73', '#3e3553', '#2a2438'];
      for (var i = 0; i < 4; i++) {
        var by = h * (0.5 + i * 0.1);
        out += '<path d="' + ridge(r, w, by, h * (0.22 - i * 0.04), 7 + i * 3) + ' L' + w + ' ' + h + ' L0 ' + h + 'Z" fill="' + cols[i] + '" opacity="' + (0.55 + i * 0.15) + '"/>';
      }
      out += '<rect y="' + (h * 0.86) + '" width="' + w + '" height="' + (h * 0.14) + '" fill="' + s[1] + '" opacity=".35"/>';
      for (var k = 0; k < 6; k++) out += '<rect x="' + (r() * w) + '" y="' + (h * (0.88 + r() * 0.1)) + '" width="' + (w * (0.05 + r() * 0.15)) + '" height="2" fill="#fff" opacity=".4"/>';
      return out;
    },
    event: function (r, w, h) {
      var bgs = ['#1d1a2f', '#2b1b24', '#16232e'], bg = pick(r, bgs);
      var out = '<rect width="' + w + '" height="' + h + '" fill="' + bg + '"/>';
      var warm = ['#ffcf7a', '#ff9f68', '#ffe3a3', '#f78fb3', '#9ad0ec'];
      for (var i = 0; i < 38; i++) {
        out += '<circle cx="' + (r() * w) + '" cy="' + (r() * h * 0.75) + '" r="' + (6 + r() * w * 0.06) + '" fill="' + pick(r, warm) + '" opacity="' + (0.12 + r() * 0.35) + '"/>';
      }
      var y0 = h * 0.18, d = 'M0 ' + y0 + ' Q' + w / 2 + ' ' + (y0 + h * 0.18) + ' ' + w + ' ' + y0;
      out += '<path d="' + d + '" stroke="#e8d6a8" stroke-width="2" fill="none" opacity=".6"/>';
      for (var j = 1; j < 12; j++) {
        var t = j / 12, x = w * t, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (y0 + h * 0.18) + t * t * y0;
        out += '<circle cx="' + x + '" cy="' + (y + 6) + '" r="5" fill="#ffe7a8"/><circle cx="' + x + '" cy="' + (y + 6) + '" r="14" fill="#ffe7a8" opacity=".2"/>';
      }
      out += '<rect x="' + (w * 0.1) + '" y="' + (h * 0.78) + '" width="' + (w * 0.8) + '" height="' + (h * 0.04) + '" rx="4" fill="#0e0c18" opacity=".8"/>';
      for (var g = 0; g < 4; g++) {
        var gx = w * (0.22 + g * 0.18);
        out += '<path d="M' + (gx - 10) + ' ' + (h * 0.64) + ' L' + (gx + 10) + ' ' + (h * 0.64) + ' L' + gx + ' ' + (h * 0.72) + 'Z" fill="#f6e7c8" opacity=".75"/><rect x="' + (gx - 1.5) + '" y="' + (h * 0.72) + '" width="3" height="' + (h * 0.06) + '" fill="#f6e7c8" opacity=".75"/>';
      }
      return out;
    },
    family: function (r, w, h) {
      var bgs = ['#fbefe6', '#eef4f8', '#f4f0fa', '#eef7ef'], bg = pick(r, bgs);
      var out = '<rect width="' + w + '" height="' + h + '" fill="' + bg + '"/>';
      var pal = ['#f7b2a6', '#9fd3c7', '#f9d77e', '#b8b5e8', '#8ec5ea'];
      for (var i = 0; i < 3; i++) {
        var bx = w * (0.2 + i * 0.28) + (r() - 0.5) * 20, by = h * (0.18 + r() * 0.15), br = w * 0.07;
        out += '<path d="M' + bx + ' ' + (by + br * 1.2) + ' Q' + (bx + 10) + ' ' + (by + br * 2.6) + ' ' + (bx - 5) + ' ' + (h * 0.62) + '" stroke="#9a8c84" stroke-width="1.5" fill="none"/>';
        out += '<ellipse cx="' + bx + '" cy="' + by + '" rx="' + br + '" ry="' + (br * 1.2) + '" fill="' + pick(r, pal) + '"/><ellipse cx="' + (bx - br * 0.35) + '" cy="' + (by - br * 0.4) + '" rx="' + (br * 0.18) + '" ry="' + (br * 0.3) + '" fill="#fff" opacity=".5"/>';
      }
      var letters = ['A', 'B', 'C', '1', '2', '★'];
      var floor = h * 0.86, size = w * 0.16;
      out += '<rect y="' + floor + '" width="' + w + '" height="' + (h - floor) + '" fill="#e9d9c8"/>';
      var x0 = w * 0.18;
      for (var b = 0; b < 3; b++) {
        var c = pick(r, pal), x = x0 + b * size * 1.05, y = floor - size;
        out += '<rect x="' + x + '" y="' + y + '" width="' + size + '" height="' + size + '" rx="8" fill="' + c + '"/><text x="' + (x + size / 2) + '" y="' + (y + size * 0.68) + '" font-size="' + (size * 0.5) + '" text-anchor="middle" fill="#fff" font-family="Arial,sans-serif" font-weight="700">' + pick(r, letters) + '</text>';
      }
      var tx = x0 + size * 0.55, ty = floor - size * 2;
      out += '<rect x="' + tx + '" y="' + ty + '" width="' + size + '" height="' + size + '" rx="8" fill="' + pick(r, pal) + '"/><text x="' + (tx + size / 2) + '" y="' + (ty + size * 0.68) + '" font-size="' + (size * 0.5) + '" text-anchor="middle" fill="#fff" font-family="Arial,sans-serif" font-weight="700">' + pick(r, letters) + '</text>';
      return out;
    },
    sports: function (r, w, h) {
      var fields = [['#3d8b5a', '#347a4e'], ['#c2643f', '#b0573a'], ['#2f6f9a', '#285f84']], f = pick(r, fields);
      var out = '<rect width="' + w + '" height="' + h + '" fill="' + f[0] + '"/>';
      var lanes = 6;
      for (var i = 0; i < lanes; i++) {
        out += '<path d="M' + (-w * 0.2) + ' ' + (h * (0.25 + i * 0.12)) + ' Q' + (w * 0.5) + ' ' + (h * (0.05 + i * 0.12)) + ' ' + (w * 1.2) + ' ' + (h * (0.35 + i * 0.12)) + '" stroke="#fff" stroke-width="3" fill="none" opacity=".75"/>';
      }
      for (var s = 0; s < 14; s++) out += '<rect x="' + (r() * w) + '" y="' + (r() * h) + '" width="' + (w * 0.18) + '" height="3" fill="#fff" opacity=".08" transform="rotate(-12)"/>';
      var bx = w * (0.3 + r() * 0.4), by = h * (0.55 + r() * 0.2), br = w * 0.075;
      out += '<ellipse cx="' + (bx + 6) + '" cy="' + (by + br + 4) + '" rx="' + br + '" ry="' + (br * 0.25) + '" fill="#000" opacity=".25"/>';
      out += '<circle cx="' + bx + '" cy="' + by + '" r="' + br + '" fill="#f4f1ea"/><path d="M' + (bx - br) + ' ' + by + ' Q' + bx + ' ' + (by - br * 0.6) + ' ' + (bx + br) + ' ' + by + ' M' + bx + ' ' + (by - br) + ' Q' + (bx + br * 0.5) + ' ' + by + ' ' + bx + ' ' + (by + br) + '" stroke="#d0453a" stroke-width="2.5" fill="none"/>';
      for (var m = 0; m < 5; m++) out += '<rect x="' + (bx - br * 3 - m * 14) + '" y="' + (by - 2 + (m - 2) * 6) + '" width="' + (br * 1.6) + '" height="2" fill="#fff" opacity="' + (0.5 - m * 0.08) + '"/>';
      return out;
    },
    product: function (r, w, h) {
      var bgs = [['#efe6da', '#d9c7b0'], ['#e4ebe6', '#c3d1c8'], ['#ece6ef', '#cfc3d6']], b = pick(r, bgs);
      var out = '<rect width="' + w + '" height="' + h + '" fill="' + b[0] + '"/><rect y="' + (h * 0.68) + '" width="' + w + '" height="' + (h * 0.32) + '" fill="' + b[1] + '"/>';
      var cx = w * 0.42, top = h * 0.42, cw = w * 0.24, ch = h * 0.26;
      out += '<ellipse cx="' + (cx + 10) + '" cy="' + (top + ch) + '" rx="' + (cw * 0.62) + '" ry="10" fill="#000" opacity=".12"/>';
      out += '<path d="M' + (cx - cw / 2) + ' ' + top + ' L' + (cx + cw / 2) + ' ' + top + ' L' + (cx + cw * 0.42) + ' ' + (top + ch) + ' L' + (cx - cw * 0.42) + ' ' + (top + ch) + 'Z" fill="#fbfaf7"/><ellipse cx="' + cx + '" cy="' + top + '" rx="' + (cw / 2) + '" ry="8" fill="#6b4a33"/>';
      out += '<path d="M' + (cx + cw / 2 - 4) + ' ' + (top + ch * 0.25) + ' q' + (cw * 0.35) + ' 4 ' + (cw * 0.02) + ' ' + (ch * 0.45) + '" stroke="#fbfaf7" stroke-width="7" fill="none"/>';
      for (var i = 0; i < 3; i++) out += '<path d="M' + (cx - 10 + i * 10) + ' ' + (top - 12) + ' q8 -14 0 -28 q-8 -14 0 -28" stroke="#fff" stroke-width="2" fill="none" opacity=".6"/>';
      var px = w * 0.74, pb = h * 0.68;
      out += '<rect x="' + (px - w * 0.06) + '" y="' + (pb - h * 0.12) + '" width="' + (w * 0.12) + '" height="' + (h * 0.12) + '" rx="4" fill="#b9805b"/>';
      for (var l = 0; l < 6; l++) {
        var a = -1.2 + l * 0.45;
        out += '<ellipse cx="' + (px + Math.cos(a) * 26) + '" cy="' + (pb - h * 0.12 - 22 + Math.sin(a) * 10 - l * 4) + '" rx="10" ry="24" fill="' + (l % 2 ? '#5e8c61' : '#78a77a') + '" transform="rotate(' + (l * 28 - 70) + ' ' + px + ' ' + (pb - h * 0.12) + ')"/>';
      }
      return out;
    }
  };

  window.makeScene = function (type, seed, portrait) {
    var w = portrait ? 600 : 900, h = portrait ? 800 : 600;
    var r = rng(seed * 9973 + 17);
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '">' + builders[type](r, w, h) + '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };
})();
