/* Shared helpers for journal.html and admin.html */
(function () {
  var cfg = window.JOURNAL_CONFIG || {};
  var J = (window.J = {});

  J.CATEGORIES = [
    "Business Meetings",
    "Buyer Visits",
    "Business Networking",
    "Factory & Supplier Visits",
    "Exhibitions & Events",
    "Business Travel",
    "Behind The Scenes"
  ];
  J.BUCKET = cfg.BUCKET || "journal-media";
  J.configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
  J.sb = null;
  if (J.configured && window.supabase && window.supabase.createClient) {
    J.sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
  }

  /* tiny DOM helper: values are always set as text, never as HTML */
  J.h = function (tag, props, kids) {
    var el = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.slice(0, 2) === "on" && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k === "dataset") Object.keys(v).forEach(function (d) { el.dataset[d] = v[d]; });
      else el.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return el;
  };

  /* only allow media URLs that point to our own Supabase project */
  J.safeUrl = function (u) {
    if (typeof u !== "string" || !cfg.SUPABASE_URL) return "";
    return u.indexOf(cfg.SUPABASE_URL.replace(/\/+$/, "") + "/") === 0 ? u : "";
  };

  J.fmtDate = function (d) {
    if (!d) return "";
    var p = String(d).slice(0, 10).split("-");
    if (p.length !== 3) return "";
    var dt = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  };

  /* dark mode shared with the main site (same localStorage key) */
  J.initTheme = function () {
    var root = document.documentElement, b = document.getElementById("theme");
    try { if (localStorage.getItem("theme") === "dark") root.classList.add("dark"); } catch (e) {}
    function sync() { if (b) b.textContent = root.classList.contains("dark") ? "☀" : "☾"; }
    sync();
    if (b) b.onclick = function () {
      root.classList.toggle("dark"); sync();
      try { localStorage.setItem("theme", root.classList.contains("dark") ? "dark" : "light"); } catch (e) {}
    };
    var m = document.getElementById("menu"), n = document.getElementById("nav");
    if (m && n) m.onclick = function () { n.classList.toggle("open"); };
  };
})();
