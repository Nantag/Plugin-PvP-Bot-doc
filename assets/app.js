/* PvpBot Wiki - theme, mobile menu, search, copy buttons and the "on this page" highlight. No dependencies. */
(function () {
  "use strict";

  function store(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key);
      if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
    } catch (e) { return null; }
  }

  // ---- theme ----------------------------------------------------------------------------------
  var root = document.documentElement;
  var toggle = document.getElementById("theme");
  function effectiveDark() { return root.getAttribute("data-theme") !== "light"; }
  // The button holds a moon and a sun icon; the stylesheet shows the one for the theme you would switch to.
  function paint() { root.classList.toggle("is-dark", effectiveDark()); }
  if (toggle) {
    toggle.addEventListener("click", function () {
      var next = effectiveDark() ? "light" : "dark";
      root.setAttribute("data-theme", next);
      store("pvpbot-theme", next);
      paint();
    });
  }
  paint();

  // ---- mobile menu ----------------------------------------------------------------------------
  var menu = document.getElementById("menu");
  if (menu) {
    menu.addEventListener("click", function () { document.body.classList.toggle("nav-open"); });
    document.addEventListener("click", function (e) {
      if (document.body.classList.contains("nav-open") && !e.target.closest(".sidebar") && e.target !== menu) {
        document.body.classList.remove("nav-open");
      }
    });
  }

  // ---- copy buttons ---------------------------------------------------------------------------
  function copyText(text, b) {
    var label = b.getAttribute("data-label") || b.textContent;
    b.setAttribute("data-label", label);
    var done = function () { b.textContent = "Copied"; b.classList.add("done"); setTimeout(function () { b.textContent = label; b.classList.remove("done"); }, 1200); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () {});
  }
  document.querySelectorAll("pre").forEach(function (pre) {
    var b = document.createElement("button");
    b.className = "copy";
    b.type = "button";
    b.textContent = "Copy";
    b.addEventListener("click", function () {
      var text = pre.querySelector("code") ? pre.querySelector("code").innerText : pre.innerText;
      copyText(text, b);
    });
    pre.appendChild(b);
  });

  // ---- search ---------------------------------------------------------------------------------
  var input = document.getElementById("q");
  var box = document.getElementById("results");
  var index = window.PVPBOT_INDEX || [];
  var selected = -1;

  function norm(s) { return (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function mark(text, terms) {
    var out = esc(text);
    terms.forEach(function (t) {
      if (t.length < 2) return;
      out = out.replace(new RegExp("(" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig"), "<mark>$1</mark>");
    });
    return out;
  }
  function snippet(text, terms) {
    var n = norm(text), at = -1;
    for (var i = 0; i < terms.length && at < 0; i++) at = n.indexOf(terms[i]);
    if (at < 0) return text.slice(0, 120);
    var from = Math.max(0, at - 50);
    return (from > 0 ? "…" : "") + text.slice(from, from + 140) + "…";
  }
  function search(q) {
    var terms = norm(q).split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    var hits = [];
    index.forEach(function (e) {
      var title = norm(e.title), page = norm(e.page), body = norm(e.text);
      var score = 0;
      for (var i = 0; i < terms.length; i++) {
        var t = terms[i], s = 0;
        if (title.indexOf(t) >= 0) s += title.indexOf(t) === 0 ? 12 : 8;
        if (page.indexOf(t) >= 0) s += 3;
        if (body.indexOf(t) >= 0) s += 2;
        if (!s) return; // every term must match somewhere
        score += s;
      }
      hits.push({ e: e, score: score });
    });
    hits.sort(function (a, b) { return b.score - a.score; });
    return hits.slice(0, 12).map(function (h) { return h.e; });
  }
  function render(q) {
    var terms = norm(q).split(/\s+/).filter(Boolean);
    var hits = search(q);
    selected = -1;
    if (!q.trim()) { box.classList.remove("open"); box.innerHTML = ""; return; }
    if (!hits.length) {
      box.innerHTML = '<div class="empty">No results for “' + esc(q) + '”</div>';
    } else {
      box.innerHTML = hits.map(function (e) {
        return '<a href="' + e.url + '"><span class="r-title">' + mark(e.title, terms) + '</span> <span class="r-page">· ' + esc(e.page) +
          '</span><span class="r-snip">' + mark(snippet(e.text, terms), terms) + "</span></a>";
      }).join("");
    }
    box.classList.add("open");
  }
  function move(d) {
    var items = box.querySelectorAll("a");
    if (!items.length) return;
    selected = (selected + d + items.length) % items.length;
    items.forEach(function (a, i) { a.classList.toggle("active", i === selected); });
    items[selected].scrollIntoView({ block: "nearest" });
  }
  if (input && box) {
    input.addEventListener("input", function () { render(input.value); });
    input.addEventListener("focus", function () { if (input.value) render(input.value); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
      else if (e.key === "Enter") {
        var items = box.querySelectorAll("a");
        var go = items[selected >= 0 ? selected : 0];
        if (go) window.location.href = go.getAttribute("href");
      } else if (e.key === "Escape") { box.classList.remove("open"); input.blur(); }
    });
    document.addEventListener("click", function (e) { if (!e.target.closest(".search")) box.classList.remove("open"); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "/" && document.activeElement !== input && !/input|textarea/i.test(document.activeElement.tagName)) {
        e.preventDefault();
        input.focus();
      }
    });
  }

  // ---- "on this page" -------------------------------------------------------------------------
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".toc a"));
  if (tocLinks.length && "IntersectionObserver" in window) {
    var byId = {};
    tocLinks.forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
    var visible = {};
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { visible[en.target.id] = en.isIntersecting; });
      var first = null;
      document.querySelectorAll("article h2[id], article h3[id]").forEach(function (h) {
        if (!first && visible[h.id]) first = h.id;
      });
      if (first) tocLinks.forEach(function (a) { a.classList.toggle("active", a === byId[first]); });
    }, { rootMargin: "-70px 0px -65% 0px" });
    document.querySelectorAll("article h2[id], article h3[id]").forEach(function (h) { obs.observe(h); });
  }

  // ---- reading progress -----------------------------------------------------------------------
  var bar = document.getElementById("progress");
  if (bar) {
    var onScroll = function () {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.width = (h > 0 ? Math.min(100, window.scrollY / h * 100) : 0) + "%";
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  // ---- reveal on scroll, the glow that follows the mouse on cards -------------------------------
  var reveals = document.querySelectorAll(".reveal");
  if (reveals.length && "IntersectionObserver" in window) {
    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); ro.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    reveals.forEach(function (el) { ro.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("in"); });
  }
  document.querySelectorAll(".card").forEach(function (c) {
    c.addEventListener("mousemove", function (e) {
      var r = c.getBoundingClientRect();
      c.style.setProperty("--mx", (e.clientX - r.left) + "px");
      c.style.setProperty("--my", (e.clientY - r.top) + "px");
    });
  });

  // ---- the hero: sparks rising off the floor ----------------------------------------------------
  var canvas = document.getElementById("sparks");
  if (canvas && canvas.getContext && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var ctx = canvas.getContext("2d"), parts = [], W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    var size = function () {
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    window.addEventListener("resize", size);
    var spawn = function () {
      parts.push({ x: Math.random() * W, y: H + 5, vx: (Math.random() - .5) * .35, vy: -(.35 + Math.random() * .9),
        life: 0, max: 220 + Math.random() * 260, r: Math.random() * 1.6 + .4, hue: 8 + Math.random() * 28 });
    };
    var frame = function () {
      ctx.clearRect(0, 0, W, H);
      if (parts.length < 70 && Math.random() < .5) spawn();
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life++; p.x += p.vx + Math.sin((p.life + i * 7) / 40) * .25; p.y += p.vy;
        var a = Math.max(0, 1 - p.life / p.max);
        if (a <= 0 || p.y < -10) { parts.splice(i, 1); continue; }
        ctx.beginPath();
        ctx.fillStyle = "hsla(" + p.hue + ",100%,62%," + (a * .85) + ")";
        ctx.shadowColor = "hsla(" + p.hue + ",100%,55%,1)";
        ctx.shadowBlur = 8;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  // ---- the hero terminal: commands typed out, then what the server says --------------------------
  var term = document.getElementById("term");
  if (term) {
    var script = [
      ["/pvpbot spawn 6", "Spawned <b>6 bots</b>: Kestrel, Vexa, Orrin, Sable, Juno, Brakk."],
      ["/pvpbot difficulty preset hard", "Every knob set to <em>hard</em>: aim 82, reaction 160 ms, crits on."],
      ["/pvpbot faction goto red 120 64 -40 wedge then attack blue", "<b>red</b> marching in a wedge, 14 members."],
      ["/pvpbot battle mine shieldwall", "Shield wall formed: 3 ranks, archers behind, <em>volleys</em> ready."],
      ["/pvpbot crowd spawn 400 group=fans", "<b>400 crowd members</b> in group fans."],
      ["/pvpbot crowd emote cheer 5", "400 members: <em>cheer</em> for 5s."],
      ["/pvpbot mount all horse armor=netherite", "6 bots mounted on a horse."]
    ];
    var body = term.querySelector(".term-body");
    var step = 0;
    var typeLine = function () {
      if (step >= script.length) {
        setTimeout(function () { body.innerHTML = ""; step = 0; typeLine(); }, 3200);
        return;
      }
      var cmd = script[step][0], out = script[step][1];
      var ln = document.createElement("div");
      ln.className = "ln cmd";
      var cur = document.createElement("span");
      cur.className = "cur";
      ln.appendChild(document.createTextNode(""));
      ln.appendChild(cur);
      body.appendChild(ln);
      var i = 0;
      var tick = function () {
        ln.firstChild.nodeValue = cmd.slice(0, ++i);
        if (i < cmd.length) { setTimeout(tick, 22 + Math.random() * 38); return; }
        cur.remove();
        setTimeout(function () {
          var o = document.createElement("div");
          o.className = "ln out";
          o.innerHTML = out;
          body.appendChild(o);
          while (body.children.length > 12) body.removeChild(body.firstChild);
          step++;
          setTimeout(typeLine, 700);
        }, 260);
      };
      tick();
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      body.innerHTML = script.map(function (s) { return '<div class="ln cmd">' + esc(s[0]) + '</div><div class="ln out">' + s[1] + "</div>"; }).join("");
    } else {
      typeLine();
    }
  }

  // ---- the edition picker on the home page -----------------------------------------------------
  var picker = document.getElementById("picker");
  if (picker) {
    var pick = { ed: "paper", mc: "26.2" };
    var files = {
      paper: function (v) { return "PvpBot-4.0.1-" + v + ".jar"; },
      spigot: function (v) { return "PvpBot-Spigot-4.0.1-" + v + ".jar"; },
      fabric: function (v) { return "PvpBot-Fabric-4.0.1-" + v + ".jar"; }
    };
    var notes = {
      paper: ["Drop it in <code>plugins/</code> and restart.", "The full feature set: every system on this site.", "Java 25 (Java 21 for 1.21.11)."],
      spigot: ["Drop it in <code>plugins/</code> and restart.", "The same bots and features; no usage tooltips while typing commands.", "See <a href=\"spigot.html\">Spigot edition</a> for what differs."],
      fabric: ["Beta: expect bugs, and report them.", "Put it in <code>mods/</code> with Fabric API.", "Works on a dedicated server and in singleplayer or LAN.", "See <a href=\"fabric.html\">Fabric edition</a>."]
    };
    var versions = { paper: ["1.21.11", "26.2", "26.3", "26.4"], spigot: ["1.21.11", "26.2", "26.3"], fabric: ["1.21.11", "26.2", "26.3", "26.4"] };
    var draw = function () {
      if (versions[pick.ed].indexOf(pick.mc) < 0) pick.mc = versions[pick.ed][1];
      picker.querySelectorAll("[data-ed]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-ed") === pick.ed); });
      var vs = picker.querySelector("#pick-mc");
      vs.innerHTML = versions[pick.ed].map(function (v) { return '<button type="button" data-mc="' + v + '"' + (v === pick.mc ? ' class="on"' : "") + ">" + v + "</button>"; }).join("");
      vs.querySelectorAll("button").forEach(function (b) { b.addEventListener("click", function () { pick.mc = b.getAttribute("data-mc"); draw(); }); });
      var out = picker.querySelector(".pick-out");
      var name = { paper: "Paper", spigot: "Spigot", fabric: "Fabric" }[pick.ed];
      out.innerHTML = "<p class=\"opt-h\">Your download</p><h3>" + name + " · Minecraft " + pick.mc + "</h3>" +
        '<span class="file">' + (pick.ed === "fabric" ? "mods/" : "plugins/") + " · " + name + " " + pick.mc + "</span><ul>" + notes[pick.ed].map(function (n) { return "<li>" + n + "</li>"; }).join("") + "</ul>" +
        '<p class="actions"><a class="btn primary" href="https://modrinth.com/plugin/pvp-bot-plugin-pvpbp/versions">Get it on Modrinth</a>' +
        '<a class="btn" href="installation.html">Installation guide</a></p>';
    };
    picker.querySelectorAll("[data-ed]").forEach(function (b) { b.addEventListener("click", function () { pick.ed = b.getAttribute("data-ed"); draw(); }); });
    draw();
  }

  var DATA = window.PVPBOT_DATA || { commands: [], settings: [] };

  // ---- the command explorer ----------------------------------------------------------------------
  var ct = document.getElementById("cmd-tool");
  if (ct) {
    var groups = [];
    DATA.commands.forEach(function (c) { if (groups.indexOf(c.group) < 0) groups.push(c.group); });
    var state = { q: "", g: "all", onlyNext: false, onlySoon: false };
    ct.innerHTML = '<div class="tool-bar"><input type="search" id="cmd-q" placeholder="Search commands, e.g. formation, kit, crowd" aria-label="Search commands">' +
      '<label class="chip" id="cmd-next" role="button">New in 4.0.0</label>' +
      '<label class="chip" id="cmd-soon" role="button">Next update</label><span class="tool-count" id="cmd-count"></span></div>' +
      '<div class="chips" id="cmd-groups"></div><div class="cmd-list" id="cmd-list"></div>';
    var gbox = ct.querySelector("#cmd-groups");
    gbox.innerHTML = ['all'].concat(groups).map(function (g) { return '<span class="chip' + (g === "all" ? " on" : "") + '" data-g="' + g + '">' + g + "</span>"; }).join("");
    var pretty = function (u) {
      return esc(u).replace(/(&lt;[^&]*?&gt;)/g, '<span class="arg">$1</span>').replace(/(\[[^\]]*\])/g, '<span class="opt">$1</span>');
    };
    var list = ct.querySelector("#cmd-list"), count = ct.querySelector("#cmd-count");
    var drawCmds = function () {
      var terms = norm(state.q).split(/\s+/).filter(Boolean);
      var hits = DATA.commands.filter(function (c) {
        if (state.g !== "all" && c.group !== state.g) return false;
        if ((state.onlyNext || state.onlySoon) && !(state.onlyNext && c.next || state.onlySoon && c.soon)) return false;
        var hay = norm(c.usage + " " + c.desc);
        return terms.every(function (t) { return hay.indexOf(t) >= 0; });
      });
      count.textContent = hits.length + " of " + DATA.commands.length;
      list.innerHTML = hits.length ? hits.map(function (c, i) {
        return '<div class="cmd-item"><code>' + pretty(c.usage) + "</code>" +
          '<button class="btn small" type="button" data-i="' + DATA.commands.indexOf(c) + '">Copy</button>' +
          "<p>" + esc(c.desc) + (c.next ? ' <a class="badge" href="v4.html">4.0.0</a>' : c.soon ? ' <a class="badge" href="next-update.html">Next update</a>' : "") + "</p></div>";
      }).join("") : '<div class="empty-note">No command matches. Try fewer words.</div>';
      list.querySelectorAll("button[data-i]").forEach(function (b) {
        b.addEventListener("click", function () { copyText(DATA.commands[+b.getAttribute("data-i")].usage, b); });
      });
    };
    ct.querySelector("#cmd-q").addEventListener("input", function (e) { state.q = e.target.value; drawCmds(); });
    ct.querySelector("#cmd-next").addEventListener("click", function (e) { state.onlyNext = !state.onlyNext; e.target.classList.toggle("on", state.onlyNext); drawCmds(); });
    ct.querySelector("#cmd-soon").addEventListener("click", function (e) { state.onlySoon = !state.onlySoon; e.target.classList.toggle("on", state.onlySoon); drawCmds(); });
    gbox.querySelectorAll(".chip").forEach(function (ch) {
      ch.addEventListener("click", function () {
        state.g = ch.getAttribute("data-g");
        gbox.querySelectorAll(".chip").forEach(function (x) { x.classList.toggle("on", x === ch); });
        drawCmds();
      });
    });
    var hq = (location.hash.match(/q=([^&]+)/) || [])[1];
    if (hq) { state.q = decodeURIComponent(hq); ct.querySelector("#cmd-q").value = state.q; }
    drawCmds();
  }

  // ---- the config builder ------------------------------------------------------------------------
  var cf = document.getElementById("cfg-tool");
  if (cf) {
    var saved = {};
    try { saved = JSON.parse(store("pvpbot-config") || "{}"); } catch (e) { saved = {}; }
    var sgroups = [];
    DATA.settings.forEach(function (s) { if (sgroups.indexOf(s.group) < 0) sgroups.push(s.group); });
    var cst = { q: decodeURIComponent((location.hash.match(/q=([^&]+)/) || [])[1] || ""), g: "all", scope: "all", faction: "" };
    cf.innerHTML = '<div class="tool-bar"><input type="search" id="cfg-q" placeholder="Search settings, e.g. shield, aim, pearl" aria-label="Search settings">' +
      '<select id="cfg-g" aria-label="Group"><option value="all">Every group</option>' +
      sgroups.map(function (g) { return '<option value="' + g + '">' + g + "</option>"; }).join("") + "</select>" +
      '<span class="tool-count" id="cfg-count"></span></div><div class="cfg-list" id="cfg-list"></div>' +
      '<div class="cfg-out"><div class="cfg-out-h"><b>Your changes</b>' +
      '<select id="cfg-scope" aria-label="Who it applies to"><option value="all">Every bot</option><option value="faction">One faction</option></select>' +
      '<input type="search" id="cfg-faction" placeholder="faction name" style="display:none;height:34px;border-radius:8px;border:1px solid var(--rule-strong);background:var(--bg-sunk);color:var(--text);padding:0 10px">' +
      '<button class="btn small" type="button" id="cfg-copy">Copy commands</button><button class="btn small" type="button" id="cfg-reset">Reset</button></div>' +
      '<pre><code id="cfg-code"></code></pre></div>';
    var clist = cf.querySelector("#cfg-list"), ccount = cf.querySelector("#cfg-count"), code = cf.querySelector("#cfg-code");
    var val = function (s) { return Object.prototype.hasOwnProperty.call(saved, s.key) ? saved[s.key] : s.def; };
    var fmt = function (v) { return v === null || v === undefined ? "" : String(v); };
    var drawOut = function () {
      var keys = Object.keys(saved);
      var who = cst.scope === "faction" ? "faction set " + (cst.faction || "<faction>") + " " : "set ";
      code.textContent = keys.length ? keys.map(function (k) { return "/pvpbot " + who + k + " " + fmt(saved[k]); }).join("\n")
        : "# Change a setting above and its /pvpbot set command shows up here.";
      store("pvpbot-config", keys.length ? JSON.stringify(saved) : null);
      cf.querySelector(".cfg-out").classList.toggle("live", keys.length > 0);
    };
    var change = function (s, v) {
      var same = String(v) === String(s.def);
      if (same) delete saved[s.key]; else saved[s.key] = v;
      var row = clist.querySelector('[data-k="' + s.key + '"]');
      if (row) row.classList.toggle("changed", !same);
      drawOut();
    };
    var input = function (s) {
      var v = val(s);
      if (s.type === "BOOL") {
        return '<label class="toggle"><input type="checkbox" data-k="' + s.key + '"' + (String(v) === "true" ? " checked" : "") + "><span></span></label>";
      }
      if (s.type === "CHOICE") {
        return '<select data-k="' + s.key + '">' + s.options.map(function (o) { return "<option" + (String(o) === String(v) ? " selected" : "") + ">" + esc(o) + "</option>"; }).join("") + "</select>";
      }
      var step = s.type === "INT" ? 1 : 0.01;
      return '<input type="number" data-k="' + s.key + '" min="' + s.min + '" max="' + s.max + '" step="' + step + '" value="' + fmt(v) + '">';
    };
    var drawCfg = function () {
      var terms = norm(cst.q).split(/\s+/).filter(Boolean);
      var hits = DATA.settings.filter(function (s) {
        if (cst.g !== "all" && s.group !== cst.g) return false;
        var hay = norm(s.key + " " + s.desc + " " + s.group);
        return terms.every(function (t) { return hay.indexOf(t) >= 0; });
      });
      ccount.textContent = hits.length + " of " + DATA.settings.length;
      var shown = hits.slice(0, 120);
      clist.innerHTML = shown.length ? shown.map(function (s) {
        var range = s.type === "INT" || s.type === "DOUBLE" ? " · " + s.min + "–" + s.max : "";
        return '<div class="cfg-row' + (Object.prototype.hasOwnProperty.call(saved, s.key) ? " changed" : "") + '" data-k="' + s.key + '"><div><span class="k">' + esc(s.key) +
          '</span><span class="g">' + esc(s.group) + range + "</span>" + (s.next ? ' <a class="badge" href="v4.html">4.0.0</a>' : s.soon ? ' <a class="badge" href="next-update.html">Next update</a>' : "") +
          '<div class="d">' + esc(s.desc) + " <span style=\"color:var(--text-faint)\">Default: " + esc(fmt(s.def) || "—") + "</span></div></div>" + input(s) + "</div>";
      }).join("") + (hits.length > shown.length ? '<div class="empty-note">' + (hits.length - shown.length) + " more: search to narrow it down.</div>" : "")
        : '<div class="empty-note">No setting matches.</div>';
      clist.querySelectorAll("[data-k]").forEach(function (el) {
        if (el.classList.contains("cfg-row")) return;
        var s = DATA.settings.filter(function (x) { return x.key === el.getAttribute("data-k"); })[0];
        el.addEventListener("change", function () {
          var v = el.type === "checkbox" ? el.checked : el.value;
          if (s.type === "INT") v = Math.round(Math.min(s.max, Math.max(s.min, +v)));
          else if (s.type === "DOUBLE") v = Math.min(s.max, Math.max(s.min, +v));
          change(s, v);
        });
      });
    };
    cf.querySelector("#cfg-q").value = cst.q;
    cf.querySelector("#cfg-q").addEventListener("input", function (e) { cst.q = e.target.value; drawCfg(); });
    cf.querySelector("#cfg-g").addEventListener("change", function (e) { cst.g = e.target.value; drawCfg(); });
    cf.querySelector("#cfg-scope").addEventListener("change", function (e) {
      cst.scope = e.target.value; cf.querySelector("#cfg-faction").style.display = cst.scope === "faction" ? "" : "none"; drawOut();
    });
    cf.querySelector("#cfg-faction").addEventListener("input", function (e) { cst.faction = e.target.value.trim(); drawOut(); });
    cf.querySelector("#cfg-copy").addEventListener("click", function (e) { copyText(code.textContent, e.target); });
    cf.querySelector("#cfg-reset").addEventListener("click", function () { saved = {}; drawCfg(); drawOut(); });
    drawCfg();
    drawOut();
  }
})();
