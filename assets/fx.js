/* PvpBot docs - feel and finding things.
   · the quick-find palette (Ctrl+K, / or the search box): pages, commands and settings in one list,
     arrows and Enter, a command is copied, a setting opens in the config builder;
   · a sidebar filter;
   · the intro, once per visit: a console boots, a blade cuts the screen, the name lands;
   · sparks and crit stars where you click, a ring that follows the cursor, cards that tilt,
     headings that decode as they come into view, counters that count up, a kill feed in the hero,
     a slash between pages;
   · small sounds made in code (Web Audio), only after a click or a key, with a mute button.
   ?fx=intro replays the intro; ?fx=off turns every effect off for the visit. */
(function () {
  "use strict";
  var RM = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var FINE = window.matchMedia && matchMedia("(pointer: fine)").matches;
  var params = new URLSearchParams(location.search);
  var OFF = params.get("fx") === "off" || ss("pvpbot-fx-off") === "1";
  if (params.get("fx") === "off") ss("pvpbot-fx-off", "1");
  if (params.get("fx") === "on") { ss("pvpbot-fx-off", null); OFF = false; }
  var calm = RM || OFF;
  var DATA = window.PVPBOT_DATA || { commands: [], settings: [] };
  var INDEX = window.PVPBOT_INDEX || [];

  function ss(k, v) {
    try {
      if (v === undefined) return sessionStorage.getItem(k);
      if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v);
    } catch (e) { return null; }
  }
  function ls(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (e) { return null; }
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function norm(s) { return (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  // ---- sound -----------------------------------------------------------------------------------
  var actx = null, woke = false;
  var muted = ls("pvpbot-mute") === "1";
  function audio() {
    if (muted || !woke) return null;
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (actx.state !== "running") actx.resume().catch(function () {});
    return actx;
  }
  ["pointerdown", "keydown"].forEach(function (t) { window.addEventListener(t, function () { woke = true; }, { once: true, capture: true }); });
  function tone(f, o) {
    var a = audio(); if (!a) return;
    o = o || {};
    var t = a.currentTime, g = a.createGain(), osc = a.createOscillator();
    osc.type = o.type || "triangle";
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.dur || .08));
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.vol || .05, t + .005);
    g.gain.exponentialRampToValueAtTime(.0001, t + (o.dur || .08));
    osc.connect(g).connect(a.destination);
    osc.start(t); osc.stop(t + (o.dur || .08) + .02);
  }
  function swish(o) {
    var a = audio(); if (!a) return;
    o = o || {};
    var t = a.currentTime, dur = o.dur || .22;
    var buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    var src = a.createBufferSource(); src.buffer = buf;
    var bp = a.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(o.from || 900, t); bp.frequency.exponentialRampToValueAtTime(o.to || 5200, t + dur);
    var g = a.createGain(); g.gain.setValueAtTime(o.vol || .12, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    src.connect(bp).connect(g).connect(a.destination); src.start(t);
  }
  var sfx = {
    tick: function () { tone(1800, { dur: .035, vol: .025, type: "square" }); },
    pick: function () { tone(660, { to: 990, dur: .09, vol: .045 }); },
    copy: function () { tone(880, { dur: .06, vol: .05 }); setTimeout(function () { tone(1320, { dur: .09, vol: .05 }); }, 60); },
    slash: function () { swish({ dur: .2, vol: .1 }); },
    impact: function () { tone(140, { to: 40, dur: .35, vol: .2, type: "sine" }); swish({ from: 300, to: 1200, dur: .3, vol: .08 }); }
  };

  // ---- one canvas for sparks and crit stars -------------------------------------------------------
  var cv, cx, parts = [], running = false, dpr = Math.min(window.devicePixelRatio || 1, 2);
  function canvas() {
    if (cv) return;
    cv = el("canvas", "fx-canvas");
    cv.setAttribute("aria-hidden", "true");
    document.body.appendChild(cv);
    cx = cv.getContext("2d");
    var size = function () { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); window.addEventListener("resize", size);
  }
  function burst(x, y, n, o) {
    if (calm) return;
    canvas(); o = o || {};
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = (o.speed || 3.2) * (.35 + Math.random());
      parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.lift || 1.2), life: 0,
        max: 26 + Math.random() * 26, r: .8 + Math.random() * 1.8, hue: (o.hue != null ? o.hue : 10) + Math.random() * 30,
        star: Math.random() < (o.stars || .3) });
    }
    if (!running) { running = true; requestAnimationFrame(frame); }
  }
  function frame() {
    cx.clearRect(0, 0, innerWidth, innerHeight);
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life++; p.x += p.vx; p.y += p.vy; p.vy += .14; p.vx *= .96;
      var k = 1 - p.life / p.max;
      if (k <= 0) { parts.splice(i, 1); continue; }
      cx.globalAlpha = k;
      if (p.star) {
        // a Minecraft crit: a small four-point star
        cx.fillStyle = "hsl(40,90%," + (70 + 20 * k) + "%)";
        var s = p.r * 2.2 * (0.6 + k * .4);
        cx.fillRect(p.x - s, p.y - .7, s * 2, 1.4);
        cx.fillRect(p.x - .7, p.y - s, 1.4, s * 2);
      } else {
        cx.fillStyle = "hsl(" + p.hue + ",100%," + (55 + 25 * k) + "%)";
        cx.beginPath(); cx.arc(p.x, p.y, p.r * k + .3, 0, Math.PI * 2); cx.fill();
      }
    }
    cx.globalAlpha = 1;
    if (parts.length) requestAnimationFrame(frame); else running = false;
  }
  window.PVPBOT_BURST = burst;

  // ---- the quick-find palette -------------------------------------------------------------------
  var pal, palIn, palList, palItems = [], palSel = 0, lastFocus = null;
  var QUICK = [
    { t: "page", title: "Quick start", sub: "A first bot, a first fight", url: "quick-start.html" },
    { t: "page", title: "Command explorer", sub: "Every command, searchable", url: "command-explorer.html" },
    { t: "page", title: "Config builder", sub: "Settings to /pvpbot set lines", url: "config-builder.html" },
    { t: "page", title: "Troubleshooting", sub: "Immortal, stuck or passive bots", url: "troubleshooting.html" },
    { t: "page", title: "What's new", sub: "The changelog", url: "whats-new.html" },
    { t: "page", title: "Next update", sub: "Finished, not released yet", url: "next-update.html" },
    { t: "page", title: "Progress map", sub: "What's out, what's next, what's missing", url: "progress.html" }
  ];
  function palSearch(q) {
    var terms = norm(q).split(/\s+/).filter(Boolean);
    if (!terms.length) return QUICK;
    var out = [];
    var score = function (title, text) {
      var s = 0, ht = norm(title), hx = norm(text);
      for (var i = 0; i < terms.length; i++) {
        var t = terms[i];
        if (ht.indexOf(t) >= 0) s += ht.indexOf(t) === 0 ? 12 : 8;
        else if (hx.indexOf(t) >= 0) s += 2;
        else return 0;
      }
      return s;
    };
    INDEX.forEach(function (e) {
      var s = score(e.title, e.text);
      if (s) out.push({ t: "page", title: e.title, sub: e.page !== e.title ? e.page : "", url: e.url, s: s + 1 });
    });
    DATA.commands.forEach(function (c) {
      var s = score(c.usage, c.desc + " " + c.group);
      if (s) out.push({ t: "cmd", title: c.usage, sub: c.desc, next: c.next, soon: c.soon, s: s });
    });
    DATA.settings.forEach(function (st) {
      var s = score(st.key, st.desc + " " + st.group);
      if (s) out.push({ t: "set", title: st.key, sub: st.desc, next: st.next, soon: st.soon, key: st.key, s: s });
    });
    out.sort(function (a, b) { return b.s - a.s; });
    var seen = {}, res = [], per = { page: 0, cmd: 0, set: 0 };
    out.forEach(function (r) {
      var id = r.t + r.title + (r.url || "");
      if (seen[id] || per[r.t] >= 8) return;
      seen[id] = 1; per[r.t]++; res.push(r);
    });
    var order = { page: 0, cmd: 1, set: 2 };
    var best = {};
    res.forEach(function (r) { best[r.t] = Math.max(best[r.t] || 0, r.s); });
    res.sort(function (a, b) { return a.t === b.t ? b.s - a.s : (best[b.t] - best[a.t]) || (order[a.t] - order[b.t]); });
    return res;
  }
  var LABEL = { page: "Pages", cmd: "Commands", set: "Settings" };
  var ICON = {
    page: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/></svg>',
    cmd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m5 17 5-5-5-5M12 19h7"/></svg>',
    set: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>'
  };
  var HINT = { page: "Open", cmd: "Copy", set: "Edit" };
  function palDraw() {
    palItems = palSearch(palIn.value);
    palSel = 0;
    if (!palItems.length) { palList.innerHTML = '<div class="pal-empty">Nothing matches. Try one word, like <b>kit</b> or <b>shield</b>.</div>'; return; }
    var html = "", group = null;
    palItems.forEach(function (r, i) {
      var g = palIn.value.trim() ? r.t : "quick";
      if (g !== group) { group = g; html += '<div class="pal-h">' + (g === "quick" ? "Jump to" : LABEL[g]) + "</div>"; }
      html += '<button type="button" class="pal-item" data-i="' + i + '"><span class="pal-ic">' + ICON[r.t] + "</span>" +
        '<span class="pal-t"><span class="pal-title' + (r.t !== "page" ? " mono" : "") + '">' + esc(r.title) + "</span>" +
        (r.sub ? '<span class="pal-sub">' + esc(r.sub) + "</span>" : "") + "</span>" +
        (r.soon ? '<span class="badge">Next update</span>' : r.next ? '<span class="badge">4.0.0</span>' : "") + '<span class="pal-go">' + HINT[r.t] + " ↵</span></button>";
    });
    palList.innerHTML = html;
    palList.querySelectorAll(".pal-item").forEach(function (b) {
      b.addEventListener("mousemove", function () { palMark(+b.getAttribute("data-i")); });
      b.addEventListener("click", function () { palGo(+b.getAttribute("data-i")); });
    });
    palMark(0);
  }
  function palMark(i) {
    var items = palList.querySelectorAll(".pal-item");
    if (!items.length) return;
    palSel = (i + items.length) % items.length;
    items.forEach(function (b, j) { b.classList.toggle("on", j === palSel); });
    items[palSel].scrollIntoView({ block: "nearest" });
  }
  function palGo(i) {
    var r = palItems[i]; if (!r) return;
    var b = palList.querySelectorAll(".pal-item")[i];
    if (r.t === "cmd") {
      if (navigator.clipboard) navigator.clipboard.writeText(r.title).catch(function () {});
      sfx.copy();
      var hint = b.querySelector(".pal-go"); hint.textContent = "Copied ✓"; hint.classList.add("done");
      var rc = b.getBoundingClientRect(); burst(rc.right - 40, rc.top + rc.height / 2, 14);
      return;
    }
    sfx.pick();
    palClose();
    if (r.t === "set") go("config-builder.html#q=" + encodeURIComponent(r.key));
    else go(r.url);
  }
  function palOpen(q) {
    if (!pal) {
      pal = el("div", "pal");
      pal.setAttribute("role", "dialog");
      pal.setAttribute("aria-label", "Find anything");
      pal.innerHTML = '<div class="pal-back"></div><div class="pal-box"><div class="pal-in">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
        '<input type="search" placeholder="Find a page, command or setting…" aria-label="Find a page, command or setting" autocomplete="off" spellcheck="false">' +
        '<kbd>Esc</kbd></div><div class="pal-list"></div><div class="pal-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span>' +
        '<span><kbd>↵</kbd> open · copy a command</span><span><kbd>Ctrl</kbd><kbd>K</kbd> anywhere</span></div></div>';
      document.body.appendChild(pal);
      palIn = pal.querySelector("input"); palList = pal.querySelector(".pal-list");
      pal.querySelector(".pal-back").addEventListener("click", palClose);
      palIn.addEventListener("input", function () { palDraw(); sfx.tick(); });
      palIn.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown") { e.preventDefault(); palMark(palSel + 1); }
        else if (e.key === "ArrowUp") { e.preventDefault(); palMark(palSel - 1); }
        else if (e.key === "Enter") { e.preventDefault(); palGo(palSel); }
        else if (e.key === "Escape") { e.preventDefault(); palClose(); }
      });
    }
    lastFocus = document.activeElement;
    palIn.value = q || "";
    pal.classList.add("open");
    document.documentElement.classList.add("pal-lock");
    palDraw();
    setTimeout(function () { palIn.focus(); palIn.select(); }, 10);
  }
  function palClose() {
    if (!pal) return;
    pal.classList.remove("open");
    document.documentElement.classList.remove("pal-lock");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  window.PVPBOT_FIND = palOpen;
  document.addEventListener("keydown", function (e) {
    var typing = /input|textarea|select/i.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) { e.preventDefault(); pal && pal.classList.contains("open") ? palClose() : palOpen(); }
    else if (e.key === "/" && !typing) { e.preventDefault(); palOpen(); }
  });
  var finder = document.getElementById("find");
  if (finder) finder.addEventListener("click", function () { palOpen(); });

  // ---- the sidebar filter ---------------------------------------------------------------------
  var side = document.querySelector(".sidebar");
  if (side) {
    var f = el("div", "side-filter", '<input type="search" placeholder="Filter pages" aria-label="Filter pages">');
    side.insertBefore(f, side.firstChild);
    var fi = f.querySelector("input");
    fi.addEventListener("input", function () {
      var q = norm(fi.value.trim());
      side.querySelectorAll("a").forEach(function (a) { a.style.display = !q || norm(a.textContent).indexOf(q) >= 0 ? "" : "none"; });
      side.querySelectorAll("h4").forEach(function (h) {
        var n = h.nextElementSibling, any = false;
        while (n && n.tagName === "A") { if (n.style.display !== "none") any = true; n = n.nextElementSibling; }
        h.style.display = any ? "" : "none";
      });
    });
    fi.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { var a = [].filter.call(side.querySelectorAll("a"), function (x) { return x.style.display !== "none"; })[0]; if (a) go(a.getAttribute("href")); }
    });
    var act = side.querySelector("a.active");
    if (act && act.scrollIntoView) act.scrollIntoView({ block: "center" });
  }

  // ---- headings you can link to: click the # to copy the link ----------------------------------------
  document.querySelectorAll("article h2 .anchor, article h3 .anchor").forEach(function (a) {
    a.title = "Copy a link to this section";
    a.addEventListener("click", function (e) {
      e.preventDefault();
      var url = location.href.split("#")[0] + a.getAttribute("href");
      history.replaceState(null, "", a.getAttribute("href"));
      if (navigator.clipboard) navigator.clipboard.writeText(url).catch(function () {});
      sfx.copy(); toast("Link copied");
      var r = a.getBoundingClientRect(); burst(r.left + 6, r.top + 8, 12);
    });
  });
  var toastEl;
  function toast(t) {
    if (!toastEl) { toastEl = el("div", "fx-toast"); document.body.appendChild(toastEl); }
    toastEl.textContent = t; toastEl.classList.add("show");
    clearTimeout(toastEl._t); toastEl._t = setTimeout(function () { toastEl.classList.remove("show"); }, 1400);
  }
  window.PVPBOT_TOAST = toast;

  // ---- back to top ----------------------------------------------------------------------------
  var top = el("button", "fx-top", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m6 14 6-6 6 6"/></svg>');
  top.setAttribute("aria-label", "Back to top");
  document.body.appendChild(top);
  top.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: RM ? "auto" : "smooth" }); sfx.slash(); });
  window.addEventListener("scroll", function () { top.classList.toggle("show", scrollY > 900); }, { passive: true });

  // ---- mute button ----------------------------------------------------------------------------
  var theme = document.getElementById("theme");
  if (theme) {
    var mb = el("button", "icon-btn", "");
    mb.id = "mute";
    var paintMute = function () {
      mb.innerHTML = muted
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 5 6 9H3v6h3l5 4zM22 9l-6 6M16 9l6 6"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
      mb.setAttribute("aria-label", muted ? "Turn sounds on" : "Turn sounds off");
      mb.title = muted ? "Sounds off" : "Sounds on";
    };
    paintMute();
    mb.addEventListener("click", function () { muted = !muted; ls("pvpbot-mute", muted ? "1" : null); paintMute(); if (!muted) { woke = true; sfx.pick(); } });
    theme.parentNode.insertBefore(mb, theme);
  }

  // ---- moving between pages: a slash wipes across ----------------------------------------------------
  var wipe = el("div", "fx-wipe");
  document.body.appendChild(wipe);
  function go(url) {
    if (calm) { location.href = url; return; }
    sfx.slash();
    wipe.classList.remove("out"); wipe.classList.add("in");
    ss("pvpbot-wiped", "1");
    setTimeout(function () { location.href = url; }, 230);
  }
  if (!calm && ss("pvpbot-wiped") === "1") {
    ss("pvpbot-wiped", null);
    wipe.classList.add("cover");
    requestAnimationFrame(function () { requestAnimationFrame(function () { wipe.classList.remove("cover"); wipe.classList.add("out"); }); });
  }
  window.addEventListener("pageshow", function (e) { if (e.persisted) { wipe.classList.remove("in", "cover"); } });
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a");
    if (!a || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var href = a.getAttribute("href") || "";
    if (a.target || a.hasAttribute("download") || !/^[a-z0-9-]+\.html(#.*)?$/i.test(href)) return;
    var here = location.pathname.split("/").pop() || "index.html";
    if (href.split("#")[0] === here) return;
    e.preventDefault();
    go(href);
  });

  // ---- clicks: sparks; buttons tick ----------------------------------------------------------------
  document.addEventListener("pointerdown", function (e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target.closest(".pal-box")) return;
    var big = e.target.closest(".btn, .chip, .seg button, .card");
    burst(e.clientX, e.clientY, big ? 16 : 7, { stars: big ? .45 : .25 });
    if (e.target.closest("button, .btn, .chip, a")) sfx.tick();
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest(".copy, .cmd-item .btn, #cfg-copy");
    if (b) { sfx.copy(); var r = b.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, 18, { stars: .5 }); }
  });

  if (calm) { document.documentElement.classList.add("fx-calm"); return; }

  // ---- the intro: once per visit ------------------------------------------------------------------
  var home = document.body.classList.contains("home");
  if ((home && ss("pvpbot-intro") !== "1") || params.get("fx") === "intro") {
    ss("pvpbot-intro", "1");
    var ov = el("div", "fx-intro",
      '<div class="fx-boot"></div><div class="fx-cut"></div><div class="fx-half a"></div><div class="fx-half b"></div>' +
      '<div class="fx-name"><span class="fx-word">PVPBOT</span><span class="fx-tag">bots that fight like people</span></div>' +
      '<button type="button" class="fx-skip">Skip ›</button>');
    document.body.appendChild(ov);
    document.documentElement.classList.add("pal-lock");
    var boot = ov.querySelector(".fx-boot");
    var lines = ["> joining server", "> spawning bots ......... 6", "> skill 100 · reaction 160 ms", "> sharpening swords"];
    var timers = [];
    lines.forEach(function (l, i) {
      timers.push(setTimeout(function () { var d = el("div", "", esc(l)); boot.appendChild(d); }, 90 + i * 170));
    });
    timers.push(setTimeout(function () { ov.classList.add("cut"); sfx.slash(); }, 860));
    timers.push(setTimeout(function () {
      ov.classList.add("land"); sfx.impact();
      document.body.classList.add("fx-shake");
      setTimeout(function () { document.body.classList.remove("fx-shake"); }, 420);
      burst(innerWidth / 2, innerHeight / 2, 70, { speed: 7, stars: .4, lift: 2 });
      scramble(ov.querySelector(".fx-tag"), 180);
    }, 1080));
    var done = false;
    var finish = function () {
      if (done) return; done = true;
      timers.forEach(clearTimeout);
      ov.classList.add("gone");
      document.documentElement.classList.remove("pal-lock");
      setTimeout(function () { ov.remove(); }, 520);
    };
    timers.push(setTimeout(finish, 2600));
    ov.addEventListener("click", finish);
    window.addEventListener("keydown", function k() { finish(); window.removeEventListener("keydown", k); });
  }

  // ---- text that decodes into place ------------------------------------------------------------------
  var GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&*+=<>/\\";
  function scramble(node, delay) {
    var tn = null;
    for (var i = 0; i < node.childNodes.length; i++) if (node.childNodes[i].nodeType === 3 && node.childNodes[i].nodeValue.trim()) { tn = node.childNodes[i]; break; }
    if (!tn) return;
    var final = tn.nodeValue, n = final.length, start = null, dur = Math.min(700, 220 + n * 22);
    tn.nodeValue = final.replace(/\S/g, " ");
    setTimeout(function () {
      var step = function (t) {
        if (start == null) start = t;
        var k = Math.min(1, (t - start) / dur), shown = Math.floor(k * n), s = "";
        for (var i = 0; i < n; i++) {
          var c = final[i];
          s += i < shown || c === " " ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        }
        tn.nodeValue = s;
        if (k < 1) requestAnimationFrame(step); else tn.nodeValue = final;
      };
      requestAnimationFrame(step);
    }, delay || 0);
  }

  // ---- things rising into view, headings decoding, counters counting --------------------------------------
  var rise = document.querySelectorAll("article > h2, article > h3, article > pre, article > .table-wrap, article > .callout, article > ul, article > ol, article > .status, .index section, .stat");
  rise.forEach(function (n, i) { n.classList.add("fx-rise"); });
  var seenDelay = 0, lastT = 0;
  var io = new IntersectionObserver(function (entries) {
    var now = performance.now();
    if (now - lastT > 120) seenDelay = 0;
    lastT = now;
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      var n = en.target;
      io.unobserve(n);
      n.style.setProperty("--d", Math.min(seenDelay, 400) + "ms");
      seenDelay += 60;
      n.classList.add("fx-in");
      if (/^H[123]$/.test(n.tagName)) scramble(n, Math.min(seenDelay, 400));
      if (n.classList.contains("stat")) count(n.querySelector("b span"));
    });
  }, { rootMargin: "0px 0px -6% 0px" });
  rise.forEach(function (n) { io.observe(n); });
  var h1 = document.querySelector("article h1");
  if (h1) scramble(h1, 120);
  function count(span) {
    if (!span) return;
    var to = parseInt(span.textContent, 10); if (!to) return;
    var start = null, dur = 900 + Math.min(to, 300) * 2;
    var step = function (t) {
      if (start == null) start = t;
      var k = Math.min(1, (t - start) / dur), e = 1 - Math.pow(1 - k, 3);
      span.textContent = Math.round(to * e);
      if (k < 1) requestAnimationFrame(step);
    };
    span.textContent = "0";
    requestAnimationFrame(step);
  }

  // ---- cards tilt toward the cursor ---------------------------------------------------------------
  if (FINE) {
    document.querySelectorAll(".card").forEach(function (c) {
      c.addEventListener("mousemove", function (e) {
        var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        c.style.transform = "perspective(800px) rotateX(" + (-y * 7) + "deg) rotateY(" + (x * 9) + "deg) translateY(-3px)";
      });
      c.addEventListener("mouseleave", function () { c.style.transform = ""; });
      c.addEventListener("mouseenter", function () { sfx.tick(); });
    });
  }

  // ---- a ring that follows the cursor (not in Firefox, which drew it as a dark blob off the pointer) -------
  if (FINE && !/firefox|fxios/i.test(navigator.userAgent)) {
    var ring = el("div", "fx-ring"), dot = el("div", "fx-dot");
    document.body.appendChild(ring); document.body.appendChild(dot);
    var mx = -100, my = -100, rx = -100, ry = -100, shown = false;
    window.addEventListener("mousemove", function (e) {
      mx = e.clientX; my = e.clientY;
      dot.style.transform = "translate(" + mx + "px," + my + "px)";
      if (!shown) { shown = true; rx = mx; ry = my; ring.classList.add("show"); dot.classList.add("show"); }
      var t = e.target.closest && e.target.closest("a, button, .chip, input, select, label, .card");
      ring.classList.toggle("hot", !!t);
    }, { passive: true });
    document.addEventListener("mouseleave", function () { ring.classList.remove("show"); dot.classList.remove("show"); shown = false; });
    window.addEventListener("mousedown", function () { ring.classList.add("press"); });
    window.addEventListener("mouseup", function () { ring.classList.remove("press"); });
    (function loop() {
      rx += (mx - rx) * .2; ry += (my - ry) * .2;
      ring.style.transform = "translate(" + rx + "px," + ry + "px)";
      requestAnimationFrame(loop);
    })();
  }

  // ---- the hero: a kill feed, a title that glitches now and then, parallax -------------------------------
  var hero = document.querySelector(".hero");
  if (hero) {
    var feed = el("div", "fx-feed");
    feed.setAttribute("aria-hidden", "true");
    hero.appendChild(feed);
    var NAMES = ["Kestrel", "Vexa", "Orrin", "Sable", "Juno", "Brakk", "Nyx", "Talon", "Mira", "Corvid", "Ash", "Rook"];
    var W = [
      ["sword", '<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4"/>'],
      ["mace", '<circle cx="15" cy="9" r="5"/><path d="m11 13-7 7"/>'],
      ["bow", '<path d="M5 3c8 3 13 8 16 16M5 3l14 16M3 9l2-6 6 2"/>'],
      ["axe", '<path d="m14 10-9 9M12 4c4 0 8 4 8 8l-5 1-4-4z"/>'],
      ["crystal", '<path d="m12 2 6 10-6 10-6-10z"/>'],
      ["spear", '<path d="M3 21 17 7M17 7l4-4-1 5z"/>']
    ];
    var feedTick = function () {
      if (document.hidden || window.PVPBOT_LIVE_ON) return;
      var a = NAMES[(Math.random() * NAMES.length) | 0], b = a;
      while (b === a) b = NAMES[(Math.random() * NAMES.length) | 0];
      var w = W[(Math.random() * W.length) | 0];
      var row = el("div", "fx-kill", '<b class="r">' + a + '</b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        w[1] + '</svg><b class="u">' + b + "</b>" + (Math.random() < .35 ? '<i>crit</i>' : ""));
      feed.insertBefore(row, feed.firstChild);
      while (feed.children.length > 5) feed.removeChild(feed.lastChild);
      setTimeout(function () { row.classList.add("old"); }, 5200);
    };
    setTimeout(function () { feedTick(); setInterval(feedTick, 1900); }, 1800);

    var title = hero.querySelector("h1");
    if (title) {
      title.setAttribute("data-text", "PVPBOT");
      setInterval(function () {
        if (document.hidden) return;
        title.classList.add("fx-glitch");
        setTimeout(function () { title.classList.remove("fx-glitch"); }, 360);
      }, 5200);
    }
    var wrap = hero.querySelector(".wrap");
    hero.addEventListener("mousemove", function (e) {
      var r = hero.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      hero.style.setProperty("--px", x.toFixed(3));
      hero.style.setProperty("--py", y.toFixed(3));
    });
  }
})();
