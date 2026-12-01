/* Journal admin: login, upload (photos + videos), edit, delete, draft / publish / hide, feature, order */
(function () {
  var h = J.h, sb = J.sb, BUCKET = J.BUCKET;
  var MAX_VIDEO = 50 * 1024 * 1024;
  function $(id) { return document.getElementById(id); }
  var views = { login: $("loginView"), setup: $("setupView"), app: $("appView") };
  function showView(n) { Object.keys(views).forEach(function (k) { views[k].hidden = k !== n; }); }

  var posts = [], filter = "all", editing = null, items = [], removedOld = [], busy = false;

  function toast(t) {
    var el = h("div", { class: "toast", text: t }); document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 2600);
  }

  /* ================= AUTH ================= */
  if (!sb) { showView("setup"); return; }

  function boot() {
    sb.auth.getSession().then(function (r) {
      if (r.data && r.data.session) enter(); else showView("login");
    });
  }
  sb.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_OUT") showView("login"); });

  $("loginForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var m = $("lMsg"), b = $("lBtn"); m.textContent = ""; b.disabled = true; b.textContent = "Signing in…";
    sb.auth.signInWithPassword({ email: $("lEmail").value.trim(), password: $("lPass").value }).then(function (r) {
      b.disabled = false; b.textContent = "Sign in";
      if (r.error) { m.textContent = "Wrong email or password."; return; }
      $("lPass").value = ""; enter();
    }, function () { b.disabled = false; b.textContent = "Sign in"; m.textContent = "Could not connect. Check your internet and try again."; });
  });
  $("outBtn").onclick = function () { sb.auth.signOut().then(function () { showView("login"); }); };

  function enter() { showView("app"); buildCatSelect(); loadPosts(); }

  /* ================= LIST ================= */
  function sortPosts(a, b) {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    if ((b.sort_order || 0) !== (a.sort_order || 0)) return (b.sort_order || 0) - (a.sort_order || 0);
    var da = a.event_date || "", db = b.event_date || "";
    if (da !== db) return da < db ? 1 : -1;
    return (a.created_at || "") < (b.created_at || "") ? 1 : -1;
  }

  function loadPosts() {
    sb.from("journal_posts").select("*").then(function (r) {
      if (r.error) { $("list").textContent = ""; $("list").appendChild(h("div", { class: "empty" }, [h("strong", { text: "Could not load posts" }), r.error.message || "Please try again."])); return; }
      posts = (r.data || []).slice().sort(sortPosts);
      renderStats(); renderTabs(); renderList();
    });
  }
  function count(s) { return posts.filter(function (p) { return p.status === s; }).length; }
  function renderStats() {
    var el = $("stats"); el.textContent = "";
    [["Published", count("published")], ["Drafts", count("draft")], ["Hidden", count("hidden")], ["Total", posts.length]].forEach(function (x) {
      el.appendChild(h("div", { class: "stat" }, [h("b", { text: String(x[1]) }), h("span", { text: x[0] })]));
    });
  }
  function renderTabs() {
    var el = $("tabs"); el.textContent = "";
    [["all", "All"], ["published", "Published"], ["draft", "Drafts"], ["hidden", "Hidden"]].forEach(function (t) {
      el.appendChild(h("button", { class: "tab" + (filter === t[0] ? " on" : ""), type: "button", text: t[1], onclick: function () { filter = t[0]; renderTabs(); renderList(); } }));
    });
  }
  function thumbUrl(p) {
    var m = p.media && p.media[0]; if (!m) return "";
    return J.safeUrl(m.type === "video" ? m.poster : (m.thumb || m.url));
  }
  function renderList() {
    var el = $("list"); el.textContent = "";
    var rows = posts.filter(function (p) { return filter === "all" || p.status === filter; });
    if (!rows.length) {
      el.appendChild(h("div", { class: "empty" }, [h("strong", { text: posts.length ? "Nothing in this view" : "No posts yet" }), posts.length ? "Try another tab." : "Tap “New Post”, choose your photos or videos, then press Publish."]));
      return;
    }
    rows.forEach(function (p) {
      var t = thumbUrl(p), n = p.media ? p.media.length : 0, first = p.media && p.media[0];
      var th = h("div", { class: "thumb" });
      if (t) th.appendChild(h("img", { src: t, alt: "", loading: "lazy" }));
      if (first && first.type === "video") th.appendChild(h("span", { class: "v", text: "VIDEO" }));
      if (n > 1) th.appendChild(h("span", { class: "n", text: n + " files" }));
      var meta = h("div", { class: "meta" }, [h("span", { class: "pill " + p.status, text: p.status })]);
      if (p.featured) meta.appendChild(h("span", { class: "pill feat", text: "★ Featured" }));
      if (p.category) meta.appendChild(h("span", { text: p.category }));
      if (p.event_date) meta.appendChild(h("span", { text: J.fmtDate(p.event_date) }));
      if (p.location) meta.appendChild(h("span", { text: "📍 " + p.location }));
      var rt = h("div", { class: "rt" }, [h("h3", { text: p.title || "Untitled" }), meta]);
      if (p.caption) rt.appendChild(h("p", { text: p.caption }));
      var acts = h("div", { class: "acts" }, [
        h("button", { class: "btn sm", type: "button", text: "Edit", onclick: function () { openEditor(p); } }),
        h("button", { class: "btn sm" + (p.status === "published" ? "" : " gold"), type: "button", text: p.status === "published" ? "Hide" : "Publish",
          onclick: function () { setStatus(p, p.status === "published" ? "hidden" : "published"); } }),
        h("button", { class: "btn sm", type: "button", text: p.featured ? "★ Unfeature" : "☆ Feature", onclick: function () { quick(p, { featured: !p.featured }); } }),
        h("button", { class: "btn sm", type: "button", text: "↑ Top", title: "Move to the top of its group", onclick: function () { moveTop(p); } }),
        h("button", { class: "btn sm danger", type: "button", text: "Delete", onclick: function () { del(p); } })
      ]);
      el.appendChild(h("div", { class: "row" }, [th, rt, acts]));
    });
  }

  function quick(p, patch) {
    patch.updated_at = new Date().toISOString();
    sb.from("journal_posts").update(patch).eq("id", p.id).then(function (r) {
      if (r.error) { toast("Failed: " + r.error.message); return; }
      loadPosts();
    });
  }
  function setStatus(p, st) {
    if (st === "published" && !(p.media && p.media.length)) { toast("Add at least one photo or video first."); return; }
    var patch = { status: st };
    if (st === "published" && !p.published_at) patch.published_at = new Date().toISOString();
    quick(p, patch); toast(st === "published" ? "Published" : "Hidden from the Journal");
  }
  function moveTop(p) {
    var max = posts.reduce(function (m, x) { return Math.max(m, x.sort_order || 0); }, 0);
    quick(p, { sort_order: max + 1 }); toast("Moved to top");
  }
  function mediaPaths(m) {
    var out = [];
    (m || []).forEach(function (x) { [x.path, x.thumbPath, x.posterPath].forEach(function (pp) { if (pp) out.push(pp); }); });
    return out;
  }
  function removeFiles(paths) {
    if (!paths.length) return Promise.resolve();
    return sb.storage.from(BUCKET).remove(paths).then(function () {}, function () {});
  }
  function del(p) {
    if (!window.confirm("Delete this post and all of its photos/videos permanently?")) return;
    sb.from("journal_posts").delete().eq("id", p.id).then(function (r) {
      if (r.error) { toast("Failed: " + r.error.message); return; }
      removeFiles(mediaPaths(p.media)).then(function () { toast("Deleted"); loadPosts(); });
    });
  }

  /* ================= EDITOR ================= */
  function buildCatSelect() {
    var s = $("fCat"); if (s.options.length) return;
    J.CATEGORIES.forEach(function (c) { s.appendChild(h("option", { value: c, text: c })); });
  }
  function today() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }

  function openEditor(p) {
    editing = p || null; removedOld = []; items = [];
    $("edTitle").textContent = p ? "Edit post" : "New post";
    $("fTitle").value = p ? (p.title || "") : "";
    $("fCap").value = p ? (p.caption || "") : "";
    $("fDate").value = p ? (p.event_date || "") : today();
    $("fLoc").value = p ? (p.location || "") : "";
    $("fCat").value = p && p.category ? p.category : J.CATEGORIES[0];
    $("fFeat").checked = !!(p && p.featured);
    $("split").checked = false; $("edMsg").textContent = ""; $("edMsg").className = "msg";
    (p && p.media ? p.media : []).forEach(function (m) { items.push({ kind: "old", m: m }); });
    $("btnPub").textContent = p && p.status === "published" ? "Save & keep published" : "Publish";
    $("btnDraft").textContent = p && p.status === "published" ? "Move to Draft" : "Save as Draft";
    renderMedia(); $("ed").hidden = false; document.body.style.overflow = "hidden";
  }
  function closeEditor() {
    if (busy) return;
    items.forEach(function (it) { if (it.preview) URL.revokeObjectURL(it.preview); });
    items = []; $("ed").hidden = true; document.body.style.overflow = "";
  }
  $("newBtn").onclick = function () { openEditor(null); };
  $("edClose").onclick = closeEditor; $("btnCancel").onclick = closeEditor;

  function addFiles(list) {
    Array.prototype.slice.call(list).forEach(function (f) {
      var isImg = /^image\//.test(f.type), isVid = /^video\//.test(f.type);
      if (!isImg && !isVid) { msg("“" + f.name + "” is not a photo or video.", false); return; }
      if (isVid && f.size > MAX_VIDEO) { msg("“" + f.name + "” is larger than 50 MB. Please compress the video first.", false); return; }
      items.push({ kind: "new", file: f, type: isVid ? "video" : "image", preview: URL.createObjectURL(f), bad: false });
    });
    renderMedia();
  }
  var drop = $("drop"), fileIn = $("file");
  drop.onclick = function () { fileIn.click(); };
  drop.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileIn.click(); } };
  fileIn.onchange = function () { addFiles(fileIn.files); fileIn.value = ""; };
  ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
  ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
  drop.addEventListener("drop", function (e) { if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files); });

  function msg(t, ok) { var m = $("edMsg"); m.textContent = t; m.className = "msg" + (ok ? " ok" : ""); }

  function renderMedia() {
    var el = $("mlist"); el.textContent = "";
    items.forEach(function (it, i) {
      var isVid = it.kind === "old" ? it.m.type === "video" : it.type === "video";
      var node = h("div", { class: "mi" + (it.bad ? " bad" : "") });
      if (it.kind === "old") {
        var u = J.safeUrl(isVid ? it.m.poster : (it.m.thumb || it.m.url));
        if (u) node.appendChild(h("img", { src: u, alt: "" }));
      } else if (isVid) {
        node.appendChild(h("video", { src: it.preview + "#t=0.5", muted: true, preload: "metadata", playsinline: true }));
      } else {
        var im = h("img", { src: it.preview, alt: "" });
        im.onerror = function () { it.bad = true; node.classList.add("bad"); };
        node.appendChild(im);
      }
      if (i === 0) node.appendChild(h("span", { class: "cover", text: "COVER" }));
      if (isVid) node.appendChild(h("span", { class: "vid", text: "VIDEO" }));
      var ctl = h("div", { class: "ctl" });
      if (i > 0) ctl.appendChild(h("button", { type: "button", title: "Move earlier", text: "◀", onclick: function () { swap(i, i - 1); } }));
      if (i < items.length - 1) ctl.appendChild(h("button", { type: "button", title: "Move later", text: "▶", onclick: function () { swap(i, i + 1); } }));
      ctl.appendChild(h("button", { type: "button", title: "Remove", text: "✕", onclick: function () { remove(i); } }));
      node.appendChild(ctl); el.appendChild(node);
    });
    var newCount = items.filter(function (x) { return x.kind === "new"; }).length;
    $("splitWrap").hidden = !(newCount > 1 && !editing);
  }
  function swap(a, b) { var t = items[a]; items[a] = items[b]; items[b] = t; renderMedia(); }
  function remove(i) {
    var it = items.splice(i, 1)[0];
    if (it.kind === "old") removedOld.push(it.m); else if (it.preview) URL.revokeObjectURL(it.preview);
    renderMedia();
  }

  /* ---------- media processing (keeps the website fast) ---------- */
  function loadBitmap(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: "from-image" }).catch(function () { return viaImg(file); });
    }
    return viaImg(file);
  }
  function viaImg(file) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); res(im); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error("unsupported")); };
      im.src = u;
    });
  }
  function dims(b) { return { w: b.naturalWidth || b.width, h: b.naturalHeight || b.height }; }
  function scale(src, max, q) {
    var d = dims(src), r = Math.min(1, max / Math.max(d.w, d.h));
    var w = Math.max(1, Math.round(d.w * r)), hh = Math.max(1, Math.round(d.h * r));
    var c = document.createElement("canvas"); c.width = w; c.height = hh;
    var ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, hh); ctx.drawImage(src, 0, 0, w, hh);
    return new Promise(function (res, rej) { c.toBlob(function (b) { b ? res({ blob: b, w: w, h: hh }) : rej(new Error("encode")); }, "image/jpeg", q); });
  }
  function videoPoster(file) {
    return new Promise(function (res) {
      var v = document.createElement("video"), u = URL.createObjectURL(file), done = false;
      v.muted = true; v.playsInline = true; v.preload = "metadata";
      function fin(r) { if (done) return; done = true; URL.revokeObjectURL(u); res(r); }
      v.onloadedmetadata = function () { try { v.currentTime = Math.min(1, (v.duration || 2) / 2); } catch (e) { fin(null); } };
      v.onseeked = function () {
        if (!v.videoWidth) return fin(null);
        try {
          var r = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
          var c = document.createElement("canvas"); c.width = Math.round(v.videoWidth * r); c.height = Math.round(v.videoHeight * r);
          c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
          c.toBlob(function (b) { fin(b ? { blob: b, w: v.videoWidth, h: v.videoHeight } : null); }, "image/jpeg", 0.8);
        } catch (e) { fin(null); }
      };
      v.onerror = function () { fin(null); };
      setTimeout(function () { fin(null); }, 9000);
      v.src = u;
    });
  }

  function upload(path, blob, type) {
    return sb.storage.from(BUCKET).upload(path, blob, { contentType: type, cacheControl: "31536000", upsert: false }).then(function (r) {
      if (r.error) throw new Error(r.error.message || "Upload failed");
      return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    });
  }
  function uid() { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "p" + Date.now() + Math.random().toString(16).slice(2); }

  function uploadOne(postId, it, n, uploaded, tick) {
    var stamp = Date.now() + "-" + n;
    if (it.type === "image") {
      return loadBitmap(it.file).then(function (bmp) {
        return Promise.all([scale(bmp, 1920, 0.82), scale(bmp, 720, 0.78)]);
      }).then(function (sz) {
        var full = sz[0], thumb = sz[1], p1 = postId + "/" + stamp + "-full.jpg", p2 = postId + "/" + stamp + "-thumb.jpg";
        return upload(p1, full.blob, "image/jpeg").then(function (u1) {
          uploaded.push(p1);
          return upload(p2, thumb.blob, "image/jpeg").then(function (u2) {
            uploaded.push(p2); tick();
            return { type: "image", url: u1, thumb: u2, path: p1, thumbPath: p2, w: full.w, h: full.h };
          });
        });
      });
    }
    var ext = (it.file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "mp4";
    var vp = postId + "/" + stamp + "." + ext;
    return videoPoster(it.file).then(function (po) {
      return upload(vp, it.file, it.file.type || "video/mp4").then(function (vu) {
        uploaded.push(vp);
        var out = { type: "video", url: vu, path: vp, w: po ? po.w : 0, h: po ? po.h : 0 };
        if (!po) { tick(); return out; }
        var pp = postId + "/" + stamp + "-poster.jpg";
        return upload(pp, po.blob, "image/jpeg").then(function (pu) { uploaded.push(pp); out.poster = pu; out.posterPath = pp; tick(); return out; });
      });
    });
  }

  function uploadAll(postId, list, uploaded, tick) {
    var out = new Array(list.length), next = 0, newN = 0;
    var order = list.map(function (it) { return it.kind === "new" ? newN++ : -1; });
    function worker() {
      if (next >= list.length) return Promise.resolve();
      var i = next++, it = list[i];
      if (it.kind === "old") { out[i] = it.m; return worker(); }
      return uploadOne(postId, it, order[i], uploaded, tick).then(function (m) { out[i] = m; return worker(); });
    }
    return Promise.all([worker(), worker(), worker()]).then(function () { return out; });
  }

  function setBusy(on, text, pct) {
    busy = on; $("busy").hidden = !on;
    if (text) $("busyTxt").textContent = text;
    if (typeof pct === "number") $("barFill").style.width = Math.round(pct) + "%";
    ["btnPub", "btnDraft", "btnCancel", "edClose"].forEach(function (id) { $(id).disabled = on; });
  }

  function save(status) {
    if (busy) return;
    msg("", true);
    if (items.some(function (x) { return x.bad; })) { msg("Remove the file marked “Unsupported” (use JPG, PNG or WebP photos).", false); return; }
    if (status === "published" && !items.length) { msg("Add at least one photo or video before publishing.", false); return; }
    var fields = {
      title: $("fTitle").value.trim(), caption: $("fCap").value.trim(), event_date: $("fDate").value || null,
      location: $("fLoc").value.trim(), category: $("fCat").value, featured: $("fFeat").checked
    };
    var newItems = items.filter(function (x) { return x.kind === "new"; });
    var split = !editing && $("split").checked && newItems.length > 1;
    var jobs = split ? items.map(function (it) { return [it]; }) : [items.slice()];
    var total = newItems.length || 1, done = 0, uploaded = [];
    function tick() { done++; setBusy(true, "Uploading " + Math.min(done, total) + " of " + total + "…", (done / total) * 92); }
    setBusy(true, "Preparing…", 3);

    var chain = Promise.resolve(), createdIds = [];
    jobs.forEach(function (list) {
      chain = chain.then(function () {
        var id = editing ? editing.id : uid();
        return uploadAll(id, list, uploaded, tick).then(function (media) {
          var now = new Date().toISOString();
          var row = Object.assign({}, fields, { media: media, status: status, updated_at: now });
          if (status === "published" && !(editing && editing.published_at)) row.published_at = now;
          var q;
          if (editing) q = sb.from("journal_posts").update(row).eq("id", id);
          else { row.id = id; q = sb.from("journal_posts").insert(row); }
          return q.then(function (r) {
            if (r.error) throw new Error(r.error.message || "Could not save");
            if (!editing) createdIds.push(id);
          });
        });
      });
    });
    chain.then(function () {
      setBusy(true, "Finishing…", 100);
      return removeFiles(removedOld.reduce(function (a, m) { return a.concat(mediaPaths([m])); }, []));
    }).then(function () {
      setBusy(false); closeEditor(); loadPosts();
      toast(status === "published" ? "Published! It is now live on the Journal." : "Saved as draft.");
    }).catch(function (e) {
      /* roll back files uploaded in this attempt so nothing is left orphaned */
      var keep = editing ? mediaPaths(editing.media) : [];
      removeFiles(uploaded.filter(function (p) { return keep.indexOf(p) < 0; }));
      setBusy(false);
      msg("Could not save: " + (e && e.message ? e.message : "unknown error") + ". Nothing was published.", false);
    });
  }
  $("btnPub").onclick = function () { save("published"); };
  $("btnDraft").onclick = function () { save("draft"); };
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("ed").hidden) closeEditor(); });

  J.initTheme();
  boot();
})();
