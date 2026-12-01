/* Public Business Journal */
(function () {
  var h = J.h, PAGE = 12;
  J.initTheme();

  var chipsEl = document.getElementById("chips"), feedEl = document.getElementById("feed"),
      featEl = document.getElementById("feature"), moreWrap = document.getElementById("more"),
      moreBtn = document.getElementById("moreBtn");
  var state = { cat: "All Moments", page: 0, items: [], done: false, loading: false, token: 0 };

  var PIN = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
  function pinIcon() { var s = document.createElement("span"); s.style.display = "inline-flex"; s.innerHTML = PIN; return s; }

  function message(title, text) {
    return h("div", { class: "jr-state" }, [h("strong", { text: title }), text]);
  }
  function skeleton() {
    var w = h("div", { class: "jr-skel" });
    [300, 380, 260, 340, 300, 400].forEach(function (x) { w.appendChild(h("i", { style: "height:" + x + "px" })); });
    return w;
  }

  /* ---- chips ---- */
  function buildChips() {
    chipsEl.textContent = "";
    ["All Moments"].concat(J.CATEGORIES).forEach(function (c) {
      var b = h("button", { class: "jr-chip" + (c === state.cat ? " on" : ""), type: "button", role: "tab", text: c,
        onclick: function () { if (state.cat === c) return; state.cat = c; buildChips(); reset(); } });
      chipsEl.appendChild(b);
    });
  }

  /* ---- cards ---- */
  function media0(p) { return p.media && p.media[0] ? p.media[0] : null; }
  function thumbOf(m) { return J.safeUrl(m.type === "video" ? m.poster : (m.thumb || m.url)); }

  function mediaEl(m, wrapClass) {
    var wrap = h("span", { class: wrapClass || "pm" });
    var t = m ? thumbOf(m) : "";
    if (t) {
      var attrs = { src: t, alt: "", loading: "lazy", decoding: "async" };
      if (m.w && m.h) { attrs.width = m.w; attrs.height = m.h; }
      wrap.appendChild(h("img", attrs));
    } else if (m && m.type === "video" && J.safeUrl(m.url)) {
      wrap.appendChild(h("video", { src: J.safeUrl(m.url) + "#t=0.5", preload: "metadata", muted: true, playsinline: true }));
    } else wrap.appendChild(h("span", { class: "ph", style: "display:block" }));
    return wrap;
  }

  function metaRow(p) {
    var r = h("span", { class: "pmeta" });
    if (p.category) r.appendChild(h("span", { class: "cat", text: p.category }));
    var d = J.fmtDate(p.event_date); if (d) r.appendChild(h("span", { text: d }));
    return r;
  }
  function locRow(p) {
    if (!p.location) return null;
    return h("span", { class: "loc" }, [pinIcon(), p.location]);
  }

  function card(p) {
    var m = media0(p), n = p.media ? p.media.length : 0;
    var pm = mediaEl(m, "pm");
    if (m && m.type === "video") pm.appendChild(h("span", { class: "play", text: "▶" }));
    if (n > 1) pm.appendChild(h("span", { class: "bd count", text: "1 / " + n }));
    if (p.featured) pm.appendChild(h("span", { class: "bd feat", text: "★ Featured" }));
    var body = h("span", { class: "pb" }, [metaRow(p)]);
    if (p.title) body.appendChild(h("h3", { text: p.title }));
    if (p.caption) body.appendChild(h("span", { class: "cap", style: "display:-webkit-box", text: p.caption }));
    var l = locRow(p); if (l) body.appendChild(l);
    return h("div", { class: "post", role: "button", tabindex: "0", "aria-label": p.title || "Open post", onclick: function () { openLb(p, 0); },
      onkeydown: function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openLb(p, 0); } } }, [pm, body]);
  }

  function featureCard(p) {
    var m = media0(p);
    var fm = mediaEl(m, "fm");
    if (m && m.type === "video") fm.appendChild(h("span", { class: "play", text: "▶" }));
    var ft = h("div", { class: "ft" }, [h("span", { class: "flabel", text: "★ Featured moment" })]);
    if (p.title) ft.appendChild(h("h2", { text: p.title }));
    ft.appendChild(metaRow(p));
    if (p.caption) ft.appendChild(h("p", { text: p.caption }));
    var l = locRow(p); if (l) { l.style.color = "#c5c5ca"; ft.appendChild(l); }
    var wrap = h("div", { class: "jr-feature", role: "button", tabindex: "0", onclick: function () { openLb(p, 0); },
      onkeydown: function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openLb(p, 0); } } }, [fm, ft]);
    return wrap;
  }

  /* ---- data ---- */
  function reset() {
    state.page = 0; state.items = []; state.done = false; state.token++;
    feedEl.textContent = ""; featEl.textContent = ""; moreWrap.hidden = true;
    load();
  }

  function render() {
    featEl.textContent = ""; feedEl.textContent = "";
    var list = state.items.slice(), first = null;
    if (state.cat === "All Moments" && list.length && list[0].featured) first = list.shift();
    if (first) featEl.appendChild(featureCard(first));
    if (!list.length && !first) {
      feedEl.appendChild(state.cat === "All Moments"
        ? message("Coming soon", "New moments from meetings, visits and trips will appear here.")
        : message("Nothing here yet", "No moments have been published in this category."));
    } else if (list.length) {
      var g = h("div", { class: "jr-grid" });
      list.forEach(function (p) { g.appendChild(card(p)); });
      feedEl.appendChild(g);
    }
    moreWrap.hidden = state.done;
  }

  function load() {
    if (state.loading) return;
    if (!J.sb) {
      feedEl.textContent = "";
      feedEl.appendChild(message("Journal is being set up", J.configured ? "Could not load the connection library. Please refresh the page." : "The database connection has not been configured yet."));
      return;
    }
    state.loading = true; moreBtn.disabled = true;
    var token = state.token;
    if (!state.items.length) { feedEl.textContent = ""; feedEl.appendChild(skeleton()); }
    var from = state.page * PAGE, to = from + PAGE - 1;
    var q = J.sb.from("journal_posts").select("*").eq("status", "published");
    if (state.cat !== "All Moments") q = q.eq("category", state.cat);
    q = q.order("featured", { ascending: false }).order("sort_order", { ascending: false })
         .order("event_date", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false })
         .range(from, to);
    q.then(function (res) {
      if (token !== state.token) return;
      state.loading = false; moreBtn.disabled = false;
      if (res.error) {
        feedEl.textContent = "";
        feedEl.appendChild(message("Could not load the journal", "Please try again in a moment."));
        return;
      }
      var rows = res.data || [];
      state.items = state.items.concat(rows);
      state.done = rows.length < PAGE;
      state.page++;
      render();
    }, function () {
      if (token !== state.token) return;
      state.loading = false; moreBtn.disabled = false;
      feedEl.textContent = ""; feedEl.appendChild(message("Could not load the journal", "Please check your connection and try again."));
    });
  }
  moreBtn.onclick = load;

  /* ---- lightbox ---- */
  var lb = document.getElementById("lb"), stage = document.getElementById("lbStage"), info = document.getElementById("lbInfo"),
      count = document.getElementById("lbCount"), prevB = document.getElementById("lbPrev"), nextB = document.getElementById("lbNext");
  var cur = null, idx = 0, lastFocus = null;

  function show() {
    var m = cur.media[idx];
    Array.prototype.slice.call(stage.querySelectorAll("img,video")).forEach(function (n) { if (n.tagName === "VIDEO") n.pause(); n.remove(); });
    var u = m ? J.safeUrl(m.url) : "";
    if (m && m.type === "video" && u) {
      var v = h("video", { src: u, controls: true, autoplay: true, playsinline: true, preload: "auto" });
      var pu = J.safeUrl(m.poster); if (pu) v.setAttribute("poster", pu);
      stage.insertBefore(v, prevB);
    } else if (u) {
      stage.insertBefore(h("img", { src: u, alt: cur.title || "" }), prevB);
    }
    var n = cur.media.length;
    count.textContent = n > 1 ? (idx + 1) + " / " + n : "";
    prevB.style.display = nextB.style.display = n > 1 ? "" : "none";
  }
  function openLb(p, i) {
    if (!p.media || !p.media.length) return;
    cur = p; idx = i || 0; lastFocus = document.activeElement;
    info.textContent = "";
    info.appendChild(metaRow(p));
    if (p.title) info.appendChild(h("h3", { text: p.title }));
    if (p.caption) info.appendChild(h("p", { text: p.caption }));
    var l = locRow(p); if (l) info.appendChild(l);
    show();
    lb.classList.add("open"); document.body.style.overflow = "hidden";
    document.getElementById("lbX").focus();
  }
  function closeLb() {
    lb.classList.remove("open"); document.body.style.overflow = "";
    Array.prototype.slice.call(stage.querySelectorAll("video")).forEach(function (v) { v.pause(); });
    Array.prototype.slice.call(stage.querySelectorAll("img,video")).forEach(function (n) { n.remove(); });
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function step(d) { if (!cur) return; idx = (idx + d + cur.media.length) % cur.media.length; show(); }
  prevB.onclick = function () { step(-1); }; nextB.onclick = function () { step(1); };
  document.getElementById("lbX").onclick = closeLb;
  lb.addEventListener("click", function (e) { if (e.target === lb || e.target === stage) closeLb(); });
  document.addEventListener("keydown", function (e) {
    if (!lb.classList.contains("open")) return;
    if (e.key === "Escape") closeLb(); else if (e.key === "ArrowLeft") step(-1); else if (e.key === "ArrowRight") step(1);
  });
  var sx = null;
  stage.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener("touchend", function (e) {
    if (sx === null) return; var dx = e.changedTouches[0].clientX - sx; sx = null;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
  });

  buildChips();
  load();
})();
