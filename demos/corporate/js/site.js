/* 中日雙語企業網站：語言切換、清單繪製、產品篩選、示意表單。不彈出視窗、不送資料。 */
(function () {
  "use strict";
  var C = window.SITE_CONTENT;
  var LANGS = ["zh", "ja"];
  var KEY = "sakuko-lang";
  var lang = "zh";
  var filter = "all";

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  // "hero.title" → C.hero[lang].title；"footer" → C.footer[lang]
  function t(path) {
    var parts = path.split(".");
    var node = C[parts[0]];
    if (!node) return "";
    node = node[lang];
    for (var i = 1; i < parts.length && node != null; i++) node = node[parts[i]];
    return node == null ? "" : node;
  }

  function pickLang() {
    var m = /[?&]lang=(zh|ja)\b/.exec(location.search);
    if (m) return m[1];
    try { var s = localStorage.getItem(KEY); if (LANGS.indexOf(s) >= 0) return s; } catch (e) {}
    var nav = (navigator.language || "").toLowerCase();
    return nav.indexOf("ja") === 0 ? "ja" : "zh";
  }

  var toastTimer;
  function toast(msg) {
    var el = $("#toast"); el.textContent = msg; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove("show"); }, 3000);
  }

  function renderText() {
    $$("[data-t]").forEach(function (el) {
      var v = t(el.getAttribute("data-t"));
      if (el.hasAttribute("data-html")) el.innerHTML = v; else el.textContent = v;
    });
    document.documentElement.lang = lang === "ja" ? "ja" : "zh-Hant";
    document.title = C.meta[lang].title;
    var d = $('meta[name="description"]'); if (d) d.setAttribute("content", C.meta[lang].desc);
    $$(".lang button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === lang)); });
    var open = document.body.classList.contains("menu-open");
    $("#burger .sr").textContent = t(open ? "nav.close" : "nav.menu");
    $("#menu").setAttribute("aria-label", t("nav.aria"));
    $("#map").setAttribute("aria-label", t("offices.aria"));
  }

  function renderAbout() {
    $("#about-rows").innerHTML = t("about.rows").map(function (r) {
      return "<tr><th>" + esc(r[0]) + "</th><td>" + esc(r[1]) + "</td></tr>";
    }).join("");
  }

  var BIZ_ICONS = [
    '<svg viewBox="0 0 48 48"><rect x="6" y="20" width="36" height="8" rx="4"/><rect x="14" y="14" width="6" height="20" rx="2"/><rect x="28" y="14" width="6" height="20" rx="2"/></svg>',
    '<svg viewBox="0 0 48 48"><path d="M8 36V14l10-6v28zM22 36V20h18v16z"/><circle cx="31" cy="28" r="4" fill="#fff"/></svg>',
    '<svg viewBox="0 0 48 48"><rect x="6" y="30" width="36" height="8" rx="3"/><rect x="20" y="12" width="8" height="18" rx="2"/><rect x="12" y="8" width="24" height="6" rx="3"/></svg>'
  ];
  function renderBiz() {
    $("#biz").innerHTML = t("business.items").map(function (it, i) {
      return '<article class="biz-card"><div class="ic" aria-hidden="true">' + BIZ_ICONS[i % 3] + '</div><p class="no">0' + (i + 1) + "</p><h3>" + esc(it.t) + "</h3><p>" + esc(it.d) + "</p></article>";
    }).join("");
  }

  var PROD_ART = {
    part: '<svg viewBox="0 0 120 72"><rect x="10" y="30" width="100" height="12" rx="6" fill="#24467a"/><rect x="30" y="24" width="14" height="24" rx="3" fill="#e0a43a"/><rect x="78" y="26" width="10" height="20" rx="3" fill="#8fa6c8"/></svg>',
    jig: '<svg viewBox="0 0 120 72"><rect x="14" y="40" width="92" height="16" rx="4" fill="#24467a"/><rect x="24" y="18" width="16" height="22" rx="3" fill="#8fa6c8"/><rect x="80" y="18" width="16" height="22" rx="3" fill="#8fa6c8"/><rect x="48" y="28" width="24" height="12" rx="3" fill="#e0a43a"/></svg>',
    equip: '<svg viewBox="0 0 120 72"><rect x="16" y="44" width="88" height="14" rx="4" fill="#24467a"/><circle cx="40" cy="30" r="16" fill="#8fa6c8"/><circle cx="40" cy="30" r="6" fill="#fff"/><rect x="62" y="18" width="34" height="26" rx="4" fill="#e0a43a"/></svg>'
  };
  function renderFilters() {
    var tags = t("products.tags");
    var keys = ["all"].concat(Object.keys(tags));
    $("#filters").innerHTML = keys.map(function (k) {
      var label = k === "all" ? t("products.all") : tags[k];
      return '<button type="button" data-k="' + k + '" aria-pressed="' + (k === filter) + '">' + esc(label) + "</button>";
    }).join("");
  }
  function renderProds() {
    var tags = t("products.tags");
    var items = t("products.items");
    $("#prods").innerHTML = items.map(function (it, i) {
      var hide = filter !== "all" && it.k !== filter;
      return '<article class="prod"' + (hide ? " hidden" : "") + '><div class="prod-art">' + PROD_ART[it.k] + '</div><div class="prod-b"><span class="tag">' + esc(tags[it.k]) +
        "</span><h3>" + esc(it.t) + "</h3><p>" + esc(it.d) + '</p><p class="spec"><b>' + esc(t("products.spec")) + "</b>" + esc(it.s) +
        '</p><button type="button" class="link" data-ask="' + i + '">' + esc(t("products.more")) + " →</button></div></article>";
    }).join("");
  }

  function renderTimeline() {
    $("#timeline").innerHTML = t("history.items").map(function (r) {
      return "<li><time>" + esc(r[0]) + "</time><p>" + esc(r[1]) + "</p></li>";
    }).join("");
  }

  function renderOffices() {
    $("#office-list").innerHTML = t("offices.items").map(function (o) {
      return '<button type="button" class="office" data-office="' + o.id + '"><b>' + esc(o.t) + "</b><span>" + esc(o.p) + "</span><small>" + esc(o.d) + "</small></button>";
    }).join("");
    var first = t("offices.items")[0].id;
    highlight(current || first);
  }
  var current = null;
  function highlight(id) {
    current = id;
    $$(".office").forEach(function (b) { var on = b.getAttribute("data-office") === id; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    $$(".pin").forEach(function (p) {
      var on = p.getAttribute("data-office") === id;
      p.classList.toggle("on", on);
    });
  }

  function renderNews() {
    $("#newslist").innerHTML = t("news.items").map(function (n) {
      return "<li><time>" + esc(n[0]) + '</time><span class="cat">' + esc(n[1]) + "</span><p>" + esc(n[2]) + "</p></li>";
    }).join("");
  }

  function renderForm() {
    var topic = $("#topic"); var sel = topic.selectedIndex < 0 ? 0 : topic.selectedIndex;
    topic.innerHTML = t("contact.topics").map(function (x, i) { return '<option value="' + i + '">' + esc(x) + "</option>"; }).join("");
    topic.selectedIndex = sel;
    var checked = $('input[name="rlang"]:checked'); var ci = checked ? +checked.value : (lang === "ja" ? 1 : 0);
    $("#langs").innerHTML = t("contact.langs").map(function (x, i) {
      return '<label class="radio"><input type="radio" name="rlang" value="' + i + '"' + (i === ci ? " checked" : "") + "><span>" + esc(x) + "</span></label>";
    }).join("");
    $("#msg").setAttribute("placeholder", t("contact.ph_msg"));
    // 語言切換後，已顯示的錯誤訊息也換語言
    $$(".fld .err, #agree-err").forEach(function (e) { var k = e.getAttribute("data-k"); if (k) e.textContent = t("contact." + k); });
    renderSummary();
  }

  function renderAll() {
    renderText(); renderAbout(); renderBiz(); renderFilters(); renderProds();
    renderTimeline(); renderOffices(); renderNews(); renderForm();
  }

  function setLang(l, announce) {
    if (LANGS.indexOf(l) < 0 || l === lang) return;
    lang = l;
    try { localStorage.setItem(KEY, l); } catch (e) {}
    if (history.replaceState) {
      var q = location.search.replace(/[?&]lang=(zh|ja)\b/, "");
      q = q ? q + "&lang=" + l : "?lang=" + l;
      history.replaceState(null, "", location.pathname + q.replace(/^&/, "?") + location.hash);
    }
    renderAll();
    if (announce) toast(t("toastLang"));
  }

  // ---- 表單驗證（示意，不送出） ----
  function setErr(field, key) {
    var wrap = field.closest(".fld"); var em = wrap && $(".err", wrap);
    if (!em) return;
    em.textContent = key ? t("contact." + key) : ""; if (key) em.setAttribute("data-k", key); else em.removeAttribute("data-k");
    field.setAttribute("aria-invalid", key ? "true" : "false");
  }
  function validate(f) {
    var ok = true, firstBad = null;
    ["name", "company", "email", "msg"].forEach(function (n) {
      var el = f.elements[n]; var v = el.value.trim(); var key = "";
      if (!v) key = "err_req";
      else if (n === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) key = "err_mail";
      setErr(el, key);
      if (key) { ok = false; firstBad = firstBad || el; }
    });
    var ag = $("#agree-err");
    if (!f.elements.agree.checked) { ag.textContent = t("contact.err_agree"); ag.setAttribute("data-k", "err_agree"); ok = false; firstBad = firstBad || f.elements.agree; }
    else { ag.textContent = ""; ag.removeAttribute("data-k"); }
    if (firstBad) firstBad.focus();
    return ok;
  }
  var lastSent = null;
  function renderSummary() {
    if (!lastSent) return;
    var rows = [[t("contact.name"), lastSent.name], [t("contact.company"), lastSent.company],
                [t("contact.topic"), t("contact.topics")[lastSent.topic]], [t("contact.lang"), t("contact.langs")[lastSent.rlang]]];
    $("#done-sum").innerHTML = rows.map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd></div>"; }).join("");
  }
  function submit(e) {
    e.preventDefault();
    var f = e.target;
    if (!validate(f)) return;
    lastSent = { name: f.elements.name.value.trim(), company: f.elements.company.value.trim(), topic: +f.elements.topic.value, rlang: +$('input[name="rlang"]:checked').value };
    renderSummary();
    f.hidden = true; var d = $("#done"); d.hidden = false; d.focus();
  }

  function closeMenu() { document.body.classList.remove("menu-open"); $("#burger").setAttribute("aria-expanded", "false"); $("#burger .sr").textContent = t("nav.menu"); }

  function bind() {
    $$(".lang button").forEach(function (b) { b.addEventListener("click", function () { setLang(b.getAttribute("data-lang"), true); }); });
    $("#burger").addEventListener("click", function () {
      var open = !document.body.classList.contains("menu-open");
      document.body.classList.toggle("menu-open", open);
      this.setAttribute("aria-expanded", String(open));
      $(".sr", this).textContent = open ? t("nav.close") : t("nav.menu");
    });
    $$("#menu a").forEach(function (a) { a.addEventListener("click", closeMenu); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMenu(); });
    $("#filters").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      filter = b.getAttribute("data-k");
      $$("#filters button").forEach(function (x) { x.setAttribute("aria-pressed", String(x.getAttribute("data-k") === filter)); });
      renderProds();
    });
    $("#prods").addEventListener("click", function (e) {
      var b = e.target.closest("[data-ask]"); if (!b) return;
      var it = t("products.items")[+b.getAttribute("data-ask")];
      var f = $("#form"); if (f.hidden) { f.hidden = false; $("#done").hidden = true; }
      f.elements.topic.value = "0";
      f.elements.msg.value = t("contact.product_prefill") + it.t + "\n";
      setErr(f.elements.msg, "");
      $("#contact").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      setTimeout(function () { f.elements.name.focus({ preventScroll: true }); }, 400);
    });
    $("#office-list").addEventListener("click", function (e) { var b = e.target.closest(".office"); if (b) highlight(b.getAttribute("data-office")); });
    $$(".pin").forEach(function (p) { p.addEventListener("click", function () { highlight(p.getAttribute("data-office")); }); });
    $("#form").addEventListener("submit", submit);
    $("#form").addEventListener("input", function (e) {
      if (e.target.name === "agree" && e.target.checked) { var ag = $("#agree-err"); ag.textContent = ""; ag.removeAttribute("data-k"); return; }
      if (e.target.getAttribute("aria-invalid") === "true") setErr(e.target, "");
    });
    $("#again").addEventListener("click", function () { var f = $("#form"); f.reset(); renderForm(); f.hidden = false; $("#done").hidden = true; f.elements.name.focus(); });
  }

  // 只在獨立 repo 以外（作品集首頁底下）把「回作品集」改成相對路徑
  function fixBackLink() {
    var a = $("#backlink"); if (!a) return;
    if (/\/demos\/corporate\//.test(location.pathname)) a.setAttribute("href", "../../");
  }

  lang = pickLang();
  fixBackLink();
  renderAll();
  bind();

  window.__site = { setLang: setLang, t: t, getLang: function () { return lang; } };
})();
