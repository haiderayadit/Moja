(function () {
  var GROUPS = [
    { id: "iq", label: "القنوات العراقية" },
    { id: "news", label: "أخبار" },
    { id: "sport", label: "رياضة" },
    { id: "movies", label: "أفلام ومسلسلات" },
    { id: "kids", label: "أطفال" },
    { id: "doc", label: "وثائقية" },
    { id: "rel", label: "دينية" },
    { id: "gen", label: "عامة" },
    { id: "music", label: "موسيقى" },
    { id: "radio", label: "راديو" },
    { id: "intl", label: "دولية" }
  ];
  var chips = [{ id: "all", label: "الكل" }].concat(GROUPS);
  var active = "all";
  var onlySafe = false;
  var q = "";
  var PLAY = window.WEBPLAY || {};
  var catsEl = document.getElementById("cats");
  var content = document.getElementById("content");
  var emptyEl = document.getElementById("empty");
  var countEl = document.getElementById("count");
  var honestEl = document.getElementById("honest");
  var input = document.getElementById("q");
  var byId = {};
  CHANNELS.forEach(function (c) { byId[c.id] = c; });

  var VERSION = "٤.٨ · ٢٧ ديسمبر ٢٠٢٦";
  var verEl = document.getElementById("ver");
  if (verEl) verEl.textContent = VERSION + " ·";

  var here = CHANNELS.filter(function (c) { return PLAY[c.id] === 1; }).length;
  countEl.textContent = toAr(CHANNELS.length) + " قناة";
  honestEl.textContent = "هذي الصفحة كتالوج القنوات: " + toAr(here) + " منها تشتغل هنا، والباقي يشتغل في التطبيق.";

  function recents() {
    try { return JSON.parse(localStorage.getItem("recents") || "[]"); }
    catch (e) { return []; }
  }
  function remember(id) {
    try {
      var r = recents().filter(function (x) { return x !== id; });
      r.unshift(id);
      localStorage.setItem("recents", JSON.stringify(r.slice(0, 6)));
    } catch (e) { }
  }

  function toAr(v) {
    var d = "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669";
    return String(v).replace(/[0-9]/g, function (c) { return d.charAt(+c); });
  }

  var safeChip = document.createElement("button");
  safeChip.className = "chip safe";
  safeChip.textContent = "القنوات المضمونة";
  safeChip.onclick = function () {
    onlySafe = !onlySafe;
    safeChip.className = "chip safe" + (onlySafe ? " on" : "");
    render();
  };
  catsEl.appendChild(safeChip);

  chips.forEach(function (c) {
    var b = document.createElement("button");
    b.className = "chip" + (c.id === active ? " on" : "");
    b.textContent = c.label;
    b.onclick = function () {
      active = c.id;
      [].forEach.call(catsEl.children, function (x) { if (!x.classList.contains("safe")) x.classList.remove("on"); });
      b.classList.add("on");
      render();
    };
    catsEl.appendChild(b);
  });

  var t = null;
  input.addEventListener("input", function () {
    clearTimeout(t);
    t = setTimeout(function () { q = input.value.trim(); render(); }, 140);
  });

  // ---------- the player ----------
  var overlay = document.getElementById("player");
  var vid = document.getElementById("pv");
  var pname = document.getElementById("pname");
  var pnote = document.getElementById("pnote");
  var hls = null;

  function stopRecording(save) {
    if (recTimer) { clearInterval(recTimer); recTimer = null; }
    var r = rec;
    rec = null;
    if (!r) return;
    r.onstop = function () {
      var parts = recParts;
      recParts = [];
      var blob = new Blob(parts, { type: "video/webm" });
      var size = blob.size;
      recBtn.textContent = "تسجيل";
      recBtn.className = "prec";
      if (!save) { pnote.textContent = ""; return; }
      if (size > 0) {
        var a = document.createElement("a");
        var d = new Date();
        var stamp = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) + "-" + ("0" + d.getHours()).slice(-2) + ("0" + d.getMinutes()).slice(-2);
        a.href = URL.createObjectURL(blob);
        a.download = (recName || "moja") + "-" + stamp + ".webm";
        document.body.appendChild(a); a.click(); a.remove();
        pnote.textContent = "تم حفظ التسجيل (WebM) · " + Math.round(size / 1024) + " كيلوبايت";
      } else pnote.textContent = "فشل التسجيل — لم يصل أي محتوى";
    };
    try { r.stop(); } catch (e) { }
  }

  function closePlayer() {
    clearWait();
    stopRecording(false);
    if (hls) { try { hls.destroy(); } catch (e) { } hls = null; }
    try { vid.pause(); } catch (e) { }
    vid.removeAttribute("src");
    try { vid.load(); } catch (e) { }
    overlay.hidden = true;
  }
  document.getElementById("pclose").onclick = closePlayer;
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !overlay.hidden) closePlayer(); });

  var radioEl = document.getElementById("radio");
  var rlogo = document.getElementById("rlogo");
  var rname = document.getElementById("rname");
  var rstate = document.getElementById("rstate");
  var waitTimer = null;
  var recBtn = document.getElementById("prec");
  var rec = null, recParts = [], recName = "", recTimer = null, recStarted = 0, currentCh = null;

  function clearWait() { if (waitTimer) { clearTimeout(waitTimer); waitTimer = null; } }

  // Every tap resolves to a state within 12 seconds. A card that waits forever is worse than one
  // that says it failed, because nobody can tell loading from broken.
  function startWait() {
    clearWait();
    waitTimer = setTimeout(function () {
      if (vid.readyState < 2) {
        pnote.textContent = "تعذّر التشغيل — جرّبها في التطبيق";
        if (rstate) rstate.textContent = "تعذّر التشغيل — جرّبها في التطبيق";
      }
    }, 12000);
  }

  function openPlayer(ch) {
    currentCh = ch;
    recBtn.hidden = !(ch.mode === "hls" && window.MediaRecorder);
    recBtn.disabled = true;
    recBtn.textContent = "تسجيل";
    overlay.hidden = false;
    pname.textContent = ch.name;
    pnote.textContent = "";
    var isRadio = ch.mode === "radio";
    radioEl.hidden = !isRadio;
    vid.hidden = isRadio;
    if (isRadio) {
      rname.textContent = ch.name;
      rstate.textContent = "جارٍ التشغيل…";
      radioEl.className = "radio";
      var rsrc = ch.logo && window.LOGOS ? window.LOGOS[ch.logo] : null;
      if (rsrc) { rlogo.src = rsrc; rlogo.style.display = ""; }
      else { rlogo.removeAttribute("src"); rlogo.style.display = "none"; }
    }
    if (hls) { try { hls.destroy(); } catch (e) { } hls = null; }
    vid.removeAttribute("src");
    try { vid.load(); } catch (e) { }
    vid.onerror = function () {
      pnote.textContent = "ما اشتغلت هنا — جرّبها في التطبيق";
      if (isRadio) rstate.textContent = "ما اشتغلت هنا — جرّبها في التطبيق";
    };
    vid.onplaying = function () {
      clearWait();
      if (ch.mode === "hls" && window.MediaRecorder && !rec) { recBtn.hidden = false; recBtn.disabled = false; }
      if (isRadio) rstate.textContent = "";
      radioEl.className = "radio";
    };
    vid.onpause = function () { if (isRadio) radioEl.className = "radio paused"; };
    startWait();

    var nativeHls = vid.canPlayType("application/vnd.apple.mpegurl") !== "";
    if (ch.mode === "hls" && window.Hls && window.Hls.isSupported() && !nativeHls) {
      hls = new window.Hls({ enableWorker: true });
      hls.on(window.Hls.Events.ERROR, function (_e, d) {
        if (d && d.fatal) {
          pnote.textContent = "ما اشتغلت هنا — جرّبها في التطبيق";
          if (ch.mode === "radio") rstate.textContent = "ما اشتغلت هنا — جرّبها في التطبيق";
        }
      });
      hls.loadSource(ch.ref);
      hls.attachMedia(vid);
    } else {
      vid.src = ch.ref;
    }
    var pr = vid.play();
    if (pr && pr.catch) pr.catch(function () { pnote.textContent = "اضغط تشغيل"; });
  }

  /**
   * Recording is on demand: the page plays plainly, and only when he presses record does this one
   * channel re-attach asking for CORS media. A channel that refuses CORS keeps playing plainly.
   */
  function startRecording(ch) {
    if (rec) { stopRecording(true); return; }
    pnote.textContent = "جارٍ التهيئة للتسجيل…";
    recBtn.disabled = true;
    if (hls) { try { hls.destroy(); } catch (e) { } hls = null; }
    vid.removeAttribute("src");
    try { vid.load(); } catch (e) { }

    var settled = false, h = null;
    function restore() {
      if (settled) return; settled = true;
      pnote.textContent = "هذي القناة ما تسمح بالتسجيل من الصفحة";
      if (h) { try { h.destroy(); } catch (e) { } h = null; }
      vid.removeAttribute("crossorigin");
      vid.removeAttribute("src");
      try { vid.load(); } catch (e) { }
      openPlain(ch);
    }
    vid.crossOrigin = "anonymous";
    h = new window.Hls({ enableWorker: true });
    h.on(window.Hls.Events.ERROR, function (_e, d) { if (d && d.fatal) restore(); });
    h.on(window.Hls.Events.MANIFEST_PARSED, function () {
      setTimeout(function () {
        if (settled) return;
        try {
          var s = vid.captureStream();
          recParts = [];
          var r = new MediaRecorder(s, { mimeType: "video/webm;codecs=vp8,opus" });
          r.ondataavailable = function (e) { if (e.data && e.data.size) recParts.push(e.data); };
          r.start(1000);
          rec = r; settled = true;
          recName = ch.name;
          recStarted = Date.now();
          recBtn.hidden = false; recBtn.disabled = false;
          recBtn.textContent = "إيقاف التسجيل";
          recBtn.className = "prec on";
          pnote.textContent = "تسجيل من الصفحة (WebM) · ٠ ث";
          recTimer = setInterval(function () {
            var s2 = Math.floor((Date.now() - recStarted) / 1000);
            pnote.textContent = "تسجيل من الصفحة (WebM) · " + toAr(s2) + " ث";
          }, 1000);
        } catch (e) { restore(); }
      }, 1500);
    });
    h.loadSource(ch.ref);
    h.attachMedia(vid);
    var pr = vid.play();
    if (pr && pr.catch) pr.catch(function () { });
    setTimeout(function () { if (!settled) restore(); }, 12000);
  }

  function openPlain(ch) {
    if (hls) { try { hls.destroy(); } catch (e) { } hls = null; }
    var nativeHls = vid.canPlayType("application/vnd.apple.mpegurl") !== "";
    if (ch.mode === "hls" && window.Hls && window.Hls.isSupported() && !nativeHls) {
      hls = new window.Hls({ enableWorker: true });
      hls.on(window.Hls.Events.ERROR, function (_e, d) {
        if (d && d.fatal) pnote.textContent = "ما اشتغلت هنا — جرّبها في التطبيق";
      });
      hls.loadSource(ch.ref);
      hls.attachMedia(vid);
    } else {
      vid.src = ch.ref;
    }
    var p2 = vid.play();
    if (p2 && p2.catch) p2.catch(function () { });
  }

  recBtn.onclick = function () {
    var ch = currentCh;
    if (ch) startRecording(ch);
  };

  // ---------- the sheet ----------
  var sheetEl = document.getElementById("sheet");
  function sheet(title, body) {
    document.getElementById("sheetTitle").textContent = title;
    document.getElementById("sheetBody").textContent = body;
    sheetEl.hidden = false;
  }
  document.getElementById("sheetOk").onclick = function () { sheetEl.hidden = true; };
  sheetEl.onclick = function (e) { if (e.target === sheetEl) sheetEl.hidden = true; };

  function card(ch) {
    var el = document.createElement("div");
    el.className = "card";
    var tile = document.createElement("div");
    tile.className = "tile";
    var mk = ch.mark || ch.name.slice(0, 2);
    var marked = false;
    function letter() {
      if (marked) return;
      marked = true;
      var p = tile.querySelector(".plate");
      if (p) p.remove();
      tile.textContent = mk;
      tile.style.fontSize = (ch.mp || 17) + "px";
    }
    // one path: the map or the mark. A fallback that can only 404 turns a missing entry into a
    // broken image instead of the mark the design asks for.
    var src = ch.logo && window.LOGOS ? window.LOGOS[ch.logo] : null;
    if (src) {
      var plate = document.createElement("div");
      plate.className = "plate";
      var img = document.createElement("img");
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      img.onerror = function () { letter(); };
      img.src = src;
      plate.appendChild(img);
      tile.textContent = "";
      tile.appendChild(plate);
    } else {
      letter();
    }
    tile.style.background = ch.color || "#1F2937";
    var nm = document.createElement("div");
    nm.className = "name";
    nm.textContent = ch.name;
    el.appendChild(tile); el.appendChild(nm);
    if (ch.st === "dead") {
      el.className = "card dead";
      var sub = document.createElement("div");
      sub.className = "sub deadlabel";
      sub.textContent = "لا تعمل الآن";
      el.appendChild(sub);
    }
    el.setAttribute("data-id", ch.id);
    el.onclick = function () {
      remember(ch.id);
      if (ch.st === "dead") { sheet("لا تعمل الآن", "هذي القناة ما تبث حالياً. تبقى في القائمة، وإذا رجعت تشتغل تلقائياً."); return; }
      var s = PLAY[ch.id];
      if (s === 2) { window.open(ch.ref, "_blank", "noopener"); return; }
      if (s === 1) { openPlayer(ch); return; }
      sheet("هذي القناة تشتغل بالتطبيق",
            "المتصفح ما يقدر يشغّل هذي القناة. نفس القناة تشتغل في تطبيق موجة على الهاتف.");
    };
    return el;
  }

  function matches(ch) {
    if (onlySafe && ch.p) return false;
    if (active !== "all" && ch.cat !== active) return false;
    if (!q) return true;
    return ch.name.indexOf(q) > -1;
  }

  var legendShown = false;

  function group(title, list, first) {
    if (!list.length) return 0;
    var h = document.createElement("h2");
    h.className = "sec";
    if (first) h.style.marginTop = "6px";
    h.textContent = title + "  ·  " + toAr(list.length);
    content.appendChild(h);
    if (!legendShown && list.some(function (c) { return c.p; })) {
      legendShown = true;
      var lg = document.createElement("div");
      lg.className = "legend";
      lg.innerHTML = "<i></i>";
      lg.appendChild(document.createTextNode("مصدر غير ثابت: قد تتوقف القناة ثم ترجع"));
      content.appendChild(lg);
    }
    var g = document.createElement("div");
    g.className = "grid";
    list.forEach(function (ch) { g.appendChild(card(ch)); });
    content.appendChild(g);
    return list.length;
  }

  function render() {
    content.innerHTML = "";
    legendShown = false;
    var shown = 0;
    if (active === "all" && !q) {
      var recent = recents().map(function (id) { return byId[id]; }).filter(function (c) { return c; });
      shown += group("الأخيرة", recent, true);
    }
    GROUPS.forEach(function (g) {
      if (active !== "all" && active !== g.id) return;
      var list = CHANNELS.filter(function (ch) { return ch.cat === g.id && matches(ch); });
      shown += group(g.label, list, shown === 0);
    });
    emptyEl.hidden = shown > 0;
  }

  render();
})();
