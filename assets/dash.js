/* The live stats dashboard on telemetry.html: the battle timeline, the bots' record, the kill clock,
   the hotbar of what bots used up, the commands and the servers. Reads the telemetry Worker (live.js finds it). */
(function () {
  "use strict";
  var root = document.getElementById("dash");
  if (!root) return;
  var BASE = window.PVPBOT_BASE;
  if (!BASE) { root.innerHTML = '<p class="live-empty">Live stats are off on this copy of the site.</p>'; return; }
  var NS = "http://www.w3.org/2000/svg";
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function $(sel) { return root.querySelector(sel); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fmt(n) {
    n = Math.round(n || 0);
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + "M";
    if (n >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + "k";
    return n.toLocaleString("en-US");
  }
  function full(n) { return Math.round(n || 0).toLocaleString("en-US"); }

  // ---- numbers that roll to their new value, with a "+n" when they grow ----------------------------
  var shown = {};
  function roll(el, to, key, short) {
    if (!el) return;
    var from = key in shown ? shown[key] : 0;
    shown[key] = to;
    var out = short ? fmt : full;
    if (to > from && from > 0) {
      var pop = document.createElement("i");
      pop.className = "d-pop"; pop.textContent = "+" + fmt(to - from);
      el.parentNode.appendChild(pop);
      setTimeout(function () { pop.remove(); }, 1600);
    }
    if (calm || from === to) { el.textContent = out(to); return; }
    var t0 = performance.now(), dur = from === 0 ? 1100 : 600;
    (function step(t) {
      var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = out(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }

  // ---- item pictures: Minecraft's own item textures, 16x16, shown pixelated ---------------------
  function img(name, cls) { return '<img class="' + (cls || "d-ico") + '" src="assets/mc/' + name + '.png" alt="" width="16" height="16" loading="lazy">'; }
  var WEAPON_IMG = { sword: "diamond_sword", axe: "diamond_axe", mace: "mace", spear: "diamond_spear", trident: "trident", bow: "bow",
    crossbow: "crossbow_standby", crystal: "end_crystal", explosion: "tnt_side", tnt: "tnt_side", fall: "feather", fire: "fire_charge",
    lava: "lava_bucket", void: "ender_eye", magic: "harming_splash", wind: "wind_charge", other: "nether_star" };
  var SLOTS = [
    ["zombie_spawn_egg", "botsSpawned", "Bots spawned"], ["netherite_sword", "botsKilled", "Kills by bots"], ["bone", "botsDied", "Bot deaths"],
    ["totem_of_undying", "totemsUsed", "Totems popped"], ["golden_apple", "goldenApples", "Golden apples eaten"],
    ["golden_apple", "enchantedGoldenApples", "Enchanted golden apples"], ["healing_potion", "potionsUsed", "Potions used"],
    ["cobweb", "cobwebsPlaced", "Cobwebs placed"], ["mace", "smashAttacks", "Mace smashes"]
  ];

  // ---- the layout --------------------------------------------------------------------------------
  root.innerHTML =
    '<section class="d-front d-card">' +
      '<div class="d-front-top">' +
        '<div class="d-big" data-k="servers"><span class="d-lbl"><i class="d-sw sv"></i>Servers online</span><b>–</b><small>record <span data-rec="servers">–</span></small></div>' +
        '<div class="d-big" data-k="bots"><span class="d-lbl"><i class="d-sw bt"></i>Bots fighting</span><b>–</b><small>record <span data-rec="bots">–</span></small></div>' +
        '<div class="d-big" data-k="players"><span class="d-lbl"><i class="d-sw pl"></i>Players with them</span><b>–</b><small>on <span data-rec="servers2">–</span> servers</small></div>' +
        '<div class="d-big hot" data-k="killsToday"><span class="d-lbl"><i class="d-sw kl"></i>Kills today</span><b>–</b><small><span data-rec="kpm">–</span> in the last hour</small></div>' +
      '</div>' +
      '<div class="d-chart-head"><span class="d-h">Battle timeline</span>' +
        '<div class="d-tabs" role="tablist"><button data-r="1h" class="on">1 hour</button><button data-r="24h">24 hours</button><button data-r="30d">30 days</button></div></div>' +
      '<div class="d-chart"><svg id="d-tl" viewBox="0 0 1000 240" preserveAspectRatio="none"></svg><div class="d-tip" hidden></div></div>' +
      '<div class="d-axis" id="d-axis"></div>' +
    '</section>' +
    '<div class="d-row">' +
      '<section class="d-card d-duel"><span class="d-h">The bots\' record</span>' +
        '<div class="d-tug" id="d-kd"></div><div class="d-tug" id="d-dmg"></div>' +
        '<div class="d-facts" id="d-facts"></div></section>' +
      '<section class="d-card d-clockc"><span class="d-h">Kill clock <small>last 24 hours, your time</small></span>' +
        '<svg id="d-clock" viewBox="0 0 220 220"></svg></section>' +
    '</div>' +
    '<section class="d-card d-hot"><span class="d-h">Used up in battle <small>all time</small></span>' +
      '<div class="d-bar" id="d-hotbar">' + SLOTS.map(function (s, i) {
        return '<button class="d-slot" data-i="' + i + '" aria-label="' + s[2] + '">' + img(s[0], i === 5 ? "glint" : "") + '<b data-sum="' + s[1] + '">0</b></button>';
      }).join("") + '</div><div class="d-itemname" id="d-itemname">&nbsp;</div></section>' +
    '<div class="d-row">' +
      '<section class="d-card"><span class="d-h">Most used commands</span><div class="d-fam" id="d-fam"></div><ol class="d-cmds" id="d-cmds"></ol></section>' +
      '<section class="d-card"><span class="d-h">The servers</span><div class="d-fleet"><svg id="d-donut" viewBox="0 0 120 120"></svg><div id="d-eds"></div></div>' +
        '<div class="d-sub">Minecraft versions online</div><div id="d-mc"></div>' +
        '<div class="d-facts" id="d-fleetfacts"></div></section>' +
    '</div>' +
    '<section class="d-card"><span class="d-h">What killed today</span><div class="d-weapons" id="d-weapons"><p class="live-empty">No kills yet today.</p></div></section>';

  // ---- live numbers (pushed by live.js) ----------------------------------------------------------
  var last = null;
  function live(s) {
    if (!s || typeof s.servers !== "number") return;
    last = s;
    [["servers", s.servers], ["bots", s.bots], ["players", s.players], ["killsToday", s.killsToday]].forEach(function (p) {
      roll(root.querySelector('.d-big[data-k="' + p[0] + '"] b'), p[1], "live-" + p[0], true);
    });
    setText('[data-rec="servers"]', fmt(s.peakServers));
    setText('[data-rec="bots"]', fmt(s.peakBots));
    setText('[data-rec="servers2"]', fmt(s.servers));
    weapons(s.weaponsToday || {});
    fleet(s.byEdition || {}, s.byMc || {});
  }
  function setText(sel, v) { var el = root.querySelector(sel); if (el) el.textContent = v; }
  window.addEventListener("pvpbot-stats", function (e) { live(e.detail); });
  window.addEventListener("pvpbot-kill", function () {
    var b = root.querySelector('.d-big[data-k="killsToday"]');
    if (b && !calm) { b.classList.remove("hit"); void b.offsetWidth; b.classList.add("hit"); }
  });

  // ---- what killed today --------------------------------------------------------------------------
  function weapons(w) {
    var box = $("#d-weapons"), keys = Object.keys(w).sort(function (a, b) { return w[b] - w[a]; });
    if (!keys.length) { box.innerHTML = '<p class="live-empty">No kills yet today.</p>'; return; }
    var total = keys.reduce(function (a, k) { return a + w[k]; }, 0);
    box.innerHTML = keys.slice(0, 10).map(function (k) {
      var pct = Math.round(w[k] / total * 100);
      return '<div class="d-wp" style="--p:' + Math.max(pct, 3) + '%">' + img(WEAPON_IMG[k] || "nether_star") +
        '<span>' + esc(k) + '</span><b>' + fmt(w[k]) + '</b><em>' + pct + '%</em></div>';
    }).join("");
  }

  // ---- the servers: editions donut and versions ---------------------------------------------------
  var EDC = { paper: "#5b8cff", spigot: "#ffb547", fabric: "#c9a27a", other: "#8a889c" };
  function fleet(eds, mc) {
    var keys = Object.keys(eds).sort(function (a, b) { return eds[b] - eds[a]; });
    var total = keys.reduce(function (a, k) { return a + eds[k]; }, 0);
    var svg = '<circle cx="60" cy="60" r="44" fill="none" stroke="var(--rule-strong)" stroke-width="14"/>', at = 0, C = 2 * Math.PI * 44;
    keys.forEach(function (k) {
      var len = eds[k] / total * C;
      svg += '<circle cx="60" cy="60" r="44" fill="none" stroke="' + (EDC[k] || EDC.other) + '" stroke-width="14" stroke-dasharray="' +
        Math.max(len - 2, 1) + ' ' + C + '" stroke-dashoffset="' + (-at) + '" transform="rotate(-90 60 60)"/>';
      at += len;
    });
    svg += '<text x="60" y="58" text-anchor="middle" class="d-dn">' + total + '</text><text x="60" y="76" text-anchor="middle" class="d-dl">online</text>';
    $("#d-donut").innerHTML = svg;
    $("#d-eds").innerHTML = keys.length ? keys.map(function (k) {
      return '<div class="d-ed"><i style="background:' + (EDC[k] || EDC.other) + '"></i>' + esc(k[0].toUpperCase() + k.slice(1)) + '<b>' + eds[k] + '</b></div>';
    }).join("") : '<p class="live-empty">No servers online.</p>';
    var mk = Object.keys(mc).sort(function (a, b) { return mc[b] - mc[a]; }), mmax = mk.length ? mc[mk[0]] : 1;
    $("#d-mc").innerHTML = mk.map(function (k) {
      return '<div class="d-mcr"><span>' + esc(k) + '</span><i><u style="width:' + Math.round(mc[k] / mmax * 100) + '%"></u></i><b>' + mc[k] + '</b></div>';
    }).join("") || '<p class="live-empty">–</p>';
  }

  // ---- all-time totals ----------------------------------------------------------------------------
  var sum = null;
  function tug(box, a, b, la, lb, ratioName) {
    var t = a + b || 1, pa = a / t * 100;
    box.innerHTML = '<div class="d-tug-l"><span>' + la + '</span><b>' + fmt(a) + '</b></div>' +
      '<div class="d-tug-bar"><i class="a" style="width:' + pa + '%"></i><i class="b" style="width:' + (100 - pa) + '%"></i><em style="left:' + pa + '%"></em></div>' +
      '<div class="d-tug-r"><b>' + fmt(b) + '</b><span>' + lb + '</span></div>' +
      '<div class="d-tug-x">' + ratioName + ' <b>' + (b ? (a / b).toFixed(2) : "–") + '</b></div>';
  }
  var FAM = { faction: "#ff6b5b", spawn: "#5b8cff", kit: "#ffb547", battle: "#e25bff", script: "#5fd39a", arena: "#59c7e8",
    attack: "#ff8a3d", remove: "#8a889c", removeall: "#8a889c", job: "#c9a27a", crowd: "#f06fb0", overfaction: "#ff9a8a" };
  function famOf(name) { return name.split(" ")[1] || name; }
  function summary(d) {
    if (!d || typeof d.uniqueServers !== "number") return;
    sum = d;
    root.querySelectorAll("[data-sum]").forEach(function (el) { roll(el, d[el.getAttribute("data-sum")] || 0, "sum-" + el.getAttribute("data-sum"), true); });
    tug($("#d-kd"), d.botsKilled || 0, d.botsDied || 0, "Kills by bots", "Bot deaths", "K/D");
    tug($("#d-dmg"), d.damageDealt || 0, d.damageReceived || 0, "Damage dealt", "Damage taken", "Trade");
    var k = d.botsKilled || 0;
    $("#d-facts").innerHTML =
      fact("Damage per kill", k ? fmt((d.damageDealt || 0) / k) : "–") +
      fact("Golden apples a bot life", d.botsDied ? ((d.goldenApples || 0) / d.botsDied).toFixed(1) : "–") +
      fact("Factions created", fmt(d.factionsCreated));
    $("#d-fleetfacts").innerHTML = fact("Servers ever", fmt(d.uniqueServers)) + fact("Most at once", fmt(d.peakServersOnline)) +
      fact("Most bots at once", fmt(d.peakBotsOnline));
    var cmds = (d.commands || []).slice(0, 10), fams = {}, ftotal = 0;
    (d.commands || []).forEach(function (c) { var f = famOf(c.name); fams[f] = (fams[f] || 0) + c.count; ftotal += c.count; });
    var fk = Object.keys(fams).sort(function (a, b) { return fams[b] - fams[a]; });
    $("#d-fam").innerHTML = fk.map(function (f) {
      return '<i title="/pvpbot ' + esc(f) + ': ' + fams[f] + '" style="flex:' + fams[f] + ';background:' + (FAM[f] || "#6d6b84") + '"></i>';
    }).join("");
    var cmax = cmds.length ? cmds[0].count : 1;
    $("#d-cmds").innerHTML = cmds.map(function (c, i) {
      var f = famOf(c.name);
      return '<li><span class="d-rank">' + (i + 1) + '</span><code>/' + esc(c.name) + '</code><i><u style="width:' + Math.round(c.count / cmax * 100) +
        '%;background:' + (FAM[f] || "#6d6b84") + '"></u></i><b>' + fmt(c.count) + '</b></li>';
    }).join("") || '<li class="live-empty">Nothing yet.</li>';
  }
  function fact(l, v) { return '<div><span>' + l + '</span><b>' + v + '</b></div>'; }

  // ---- the hotbar: one slot picked at a time, like holding it ------------------------------------
  var sel = 0, held = false;
  function pick(i) {
    sel = i;
    root.querySelectorAll(".d-slot").forEach(function (b, j) { b.classList.toggle("on", j === i); });
    var s = SLOTS[i], n = sum ? sum[s[1]] || 0 : 0, name = $("#d-itemname");
    name.innerHTML = esc(s[2]) + ' <b>' + full(n) + '</b>';
    name.classList.remove("show"); void name.offsetWidth; name.classList.add("show");
  }
  root.querySelectorAll(".d-slot").forEach(function (b) {
    b.addEventListener("mouseenter", function () { held = true; pick(+b.getAttribute("data-i")); });
    b.addEventListener("focus", function () { held = true; pick(+b.getAttribute("data-i")); });
    b.addEventListener("mouseleave", function () { held = false; });
  });
  root.querySelector("#d-hotbar").addEventListener("wheel", function (e) {
    e.preventDefault(); held = true; pick((sel + (e.deltaY > 0 ? 1 : 8)) % 9);
  }, { passive: false });
  if (!calm) setInterval(function () { if (!held && sum) pick((sel + 1) % 9); }, 2600);

  // ---- the battle timeline -----------------------------------------------------------------------
  var hist = null, range = "1h";
  function series() {
    var now = Date.now(), out = [];
    if (range === "30d") {
      var byDay = {};
      (hist.days || []).forEach(function (r) { byDay[r.d] = r; });
      for (var i = 29; i >= 0; i--) {
        var d = new Date(now - i * 86400000).toISOString().slice(0, 10), r = byDay[d] || {};
        out.push([Date.parse(d + "T12:00:00Z"), r.servers || 0, r.bots || 0, r.players || 0, r.kills || 0]);
      }
      return out;
    }
    var size = range === "1h" ? 60000 : 300000, span = range === "1h" ? 3600000 : 86400000;
    var map = {};
    (range === "1h" ? hist.minute : hist.five).forEach(function (b) { map[b[0]] = b; });
    for (var t = Math.floor((now - span) / size) * size + size; t <= now; t += size) out.push(map[t] || [t, 0, 0, 0, 0]);
    return out;
  }
  function el(name, attrs) { var e = document.createElementNS(NS, name); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function draw() {
    if (!hist) return;
    var pts = series(), svg = $("#d-tl"), W = 1000, H = 240, top = 14, base = 196, n = pts.length;
    svg.innerHTML = "";
    var mb = Math.max(4, Math.max.apply(null, pts.map(function (p) { return p[2]; }))) * 1.15;
    var ms = Math.max(2, Math.max.apply(null, pts.map(function (p) { return Math.max(p[1], p[3]); }))) * 1.15;
    var mk = Math.max(1, Math.max.apply(null, pts.map(function (p) { return p[4]; })));
    function x(i) { return n < 2 ? W / 2 : i / (n - 1) * W; }
    function yb(v) { return base - v / mb * (base - top); }
    function ys(v) { return base - v / ms * (base - top); }
    var defs = el("defs", {});
    defs.innerHTML = '<linearGradient id="d-gb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a3c" stop-opacity=".55"/><stop offset="1" stop-color="#ff5a3c" stop-opacity="0"/></linearGradient>';
    svg.appendChild(defs);
    for (var g = 1; g <= 3; g++) svg.appendChild(el("line", { x1: 0, x2: W, y1: base - g * (base - top) / 3, y2: base - g * (base - top) / 3, class: "d-grid" }));
    // bots: a filled front line
    var line = pts.map(function (p, i) { return (i ? "L" : "M") + x(i).toFixed(1) + " " + yb(p[2]).toFixed(1); }).join(" ");
    svg.appendChild(el("path", { d: line + " L" + W + " " + base + " L0 " + base + " Z", fill: "url(#d-gb)" }));
    svg.appendChild(el("path", { d: line, class: "d-lb" }));
    // servers: a stepped line; players: dashed
    var step = pts.map(function (p, i) { return (i ? "H" + x(i).toFixed(1) + " V" : "M0 ") + ys(p[1]).toFixed(1); }).join(" ");
    svg.appendChild(el("path", { d: step, class: "d-ls" }));
    svg.appendChild(el("path", { d: pts.map(function (p, i) { return (i ? "L" : "M") + x(i).toFixed(1) + " " + ys(p[3]).toFixed(1); }).join(" "), class: "d-lp" }));
    // kills: red ticks under the line
    var bw = Math.max(2, W / n * .6);
    pts.forEach(function (p, i) {
      if (!p[4]) return;
      var h = 6 + p[4] / mk * 30;
      svg.appendChild(el("rect", { x: x(i) - bw / 2, y: H - h, width: bw, height: h, rx: Math.min(2, bw / 2), class: "d-kb" }));
    });
    svg.appendChild(el("line", { x1: 0, x2: W, y1: base, y2: base, class: "d-base" }));
    var cur = el("line", { x1: 0, x2: 0, y1: top, y2: H, class: "d-cur", visibility: "hidden" });
    svg.appendChild(cur);
    var lastP = pts[n - 1];
    var dot = root.querySelector(".d-now") || root.querySelector(".d-chart").appendChild(document.createElement("i"));
    dot.className = "d-now"; dot.style.top = (yb(lastP[2]) / H * 100) + "%";
    // axis labels
    var fmtT = range === "30d" ? function (t) { return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" }); }
      : function (t) { return new Date(t).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }); };
    $("#d-axis").innerHTML = '<span>' + fmtT(pts[0][0]) + '</span><span>' + fmtT(pts[Math.floor(n / 2)][0]) + '</span><span>' + (range === "30d" ? "today" : "now") + '</span>';
    // hover: crosshair and values
    var tip = root.querySelector(".d-tip"), box = root.querySelector(".d-chart");
    box.onmousemove = function (e) {
      var r = box.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left) / r.width * (n - 1)))), p = pts[i];
      cur.setAttribute("x1", x(i)); cur.setAttribute("x2", x(i)); cur.setAttribute("visibility", "visible");
      tip.hidden = false;
      tip.innerHTML = '<b>' + fmtT(p[0]) + '</b><span><i class="d-sw sv"></i>' + p[1] + ' servers</span><span><i class="d-sw bt"></i>' + p[2] +
        ' bots</span><span><i class="d-sw pl"></i>' + p[3] + ' players</span><span><i class="d-sw kl"></i>' + p[4] + ' kills</span>';
      var left = (e.clientX - r.left) / r.width * 100;
      tip.style.left = left + "%"; tip.classList.toggle("flip", left > 70);
    };
    box.onmouseleave = function () { tip.hidden = true; cur.setAttribute("visibility", "hidden"); };
    // kills in the last hour
    var hour = (hist.minute || []).reduce(function (a, b) { return a + (b[0] > Date.now() - 3600000 ? b[4] : 0); }, 0);
    setText('[data-rec="kpm"]', fmt(hour));
    clock();
  }
  root.querySelectorAll(".d-tabs button").forEach(function (b) {
    b.addEventListener("click", function () {
      range = b.getAttribute("data-r");
      root.querySelectorAll(".d-tabs button").forEach(function (o) { o.classList.toggle("on", o === b); });
      draw();
    });
  });

  // ---- the kill clock: kills by hour of the day, last 24 hours -----------------------------------
  function clock() {
    var hours = new Array(24).fill(0), total = 0;
    (hist.five || []).forEach(function (b) { if (b[4]) { hours[new Date(b[0]).getHours()] += b[4]; total += b[4]; } });
    var max = Math.max(1, Math.max.apply(null, hours)), now = new Date().getHours(), out = "";
    var cx = 110, cy = 110, r0 = 46, r1 = 100;
    for (var h = 0; h < 24; h++) {
      var a0 = (h / 24) * 2 * Math.PI - Math.PI / 2 + 0.02, a1 = ((h + 1) / 24) * 2 * Math.PI - Math.PI / 2 - 0.02;
      var r = r0 + 4 + (hours[h] / max) * (r1 - r0 - 4);
      var p = function (a, rr) { return (cx + Math.cos(a) * rr).toFixed(1) + " " + (cy + Math.sin(a) * rr).toFixed(1); };
      out += '<path class="d-wedge' + (h === now ? " now" : "") + (hours[h] ? "" : " zero") + '" d="M' + p(a0, r0) + " L" + p(a0, r) +
        " A" + r + " " + r + " 0 0 1 " + p(a1, r) + " L" + p(a1, r0) + " A" + r0 + " " + r0 + ' 0 0 0 ' + p(a0, r0) + 'Z"><title>' +
        String(h).padStart(2, "0") + ':00 · ' + hours[h] + ' kills</title></path>';
    }
    [0, 6, 12, 18].forEach(function (h) {
      var a = (h / 24) * 2 * Math.PI - Math.PI / 2;
      out += '<text class="d-hr" x="' + (cx + Math.cos(a) * 36).toFixed(1) + '" y="' + (cy + Math.sin(a) * 36 + 3.5).toFixed(1) + '" text-anchor="middle">' + h + '</text>';
    });
    out += '<text class="d-dn" x="110" y="108" text-anchor="middle">' + fmt(total) + '</text><text class="d-dl" x="110" y="124" text-anchor="middle">kills</text>';
    $("#d-clock").innerHTML = out;
  }

  // ---- loading ------------------------------------------------------------------------------------
  function get(path, then) {
    fetch(BASE + path, { cache: "no-store" }).then(function (r) { return r.json(); }).then(then).catch(function () {});
  }
  function loadSummary() { get("/v1/summary", summary); }
  function loadHistory() { get("/v1/history", function (h) { if (h && h.minute) { hist = h; draw(); } }); }
  function loadStats() { get("/v1/stats", live); }
  loadSummary(); loadHistory(); loadStats();
  setInterval(loadSummary, 30000);
  setInterval(loadHistory, 60000);
  setInterval(function () { if (!window.PVPBOT_LIVE_ON) loadStats(); }, 30000);
  var rt; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(draw, 150); });
})();
