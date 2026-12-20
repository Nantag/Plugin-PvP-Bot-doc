/* Live numbers and the real kill feed, from servers running PvpBot (anonymous telemetry, see telemetry.html).
   Connects to the telemetry Worker's WebSocket; falls back to polling its stats while the socket is down.
   With no endpoint set (window.PVPBOT_TELEMETRY blank) nothing is shown and the hero keeps its made-up feed.
   ?live=<url> tries another endpoint for this visit (testing). */
(function () {
  "use strict";
  // the ?live= override is for testing on this computer only: on the real site a link can't point it at other numbers
  var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var q = local ? new URLSearchParams(location.search).get("live") : null;
  if (q) { try { sessionStorage.setItem("pvpbot-live-url", q); } catch (e) {} }
  var BASE = "";
  if (local) { try { BASE = sessionStorage.getItem("pvpbot-live-url") || ""; } catch (e) {} }
  BASE = (BASE || window.PVPBOT_TELEMETRY || "").replace(/\/+$/, "");
  if (!BASE) return;
  window.PVPBOT_BASE = BASE;

  var ICON = {
    sword: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4"/>',
    axe: '<path d="m14 10-9 9M12 4c4 0 8 4 8 8l-5 1-4-4z"/>',
    mace: '<circle cx="15" cy="9" r="5"/><path d="m11 13-7 7"/>',
    spear: '<path d="M3 21 17 7M17 7l4-4-1 5z"/>',
    trident: '<path d="M12 22V8M7 3v5a5 5 0 0 0 10 0V3M12 3v5"/>',
    bow: '<path d="M5 3c8 3 13 8 16 16M5 3l14 16M3 9l2-6 6 2"/>',
    crossbow: '<path d="M4 20 20 4M6 8c3 0 7 3 10 10M8 6c0 3 3 7 10 10"/>',
    crystal: '<path d="m12 2 6 10-6 10-6-10z"/>',
    explosion: '<path d="m12 2 2 6 6-2-3 5 5 3-6 1 1 6-5-4-5 4 1-6-6-1 5-3-3-5 6 2z"/>',
    tnt: '<rect x="4" y="7" width="16" height="12" rx="1"/><path d="M12 7V3"/>',
    fist: '<path d="M7 11V7a2 2 0 0 1 4 0v4M11 9a2 2 0 0 1 4 0v2M15 10a2 2 0 0 1 4 0v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6v-2a2 2 0 0 1 4 0"/>',
    fall: '<path d="M12 3v14M6 11l6 6 6-6M4 21h16"/>',
    fire: '<path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-5 5-5 8-1-1-2-2-2-4-2 2-2 5-2 8 0 4 3 7 7 7z"/>',
    lava: '<path d="M3 17c3 0 3-2 6-2s3 2 6 2 3-2 6-2M3 21c3 0 3-2 6-2s3 2 6 2 3-2 6-2M12 3v8"/>',
    void: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>',
    magic: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
    other: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/>'
  };
  window.PVPBOT_ICONS = ICON;
  function svg(w) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-label="' + w + '">' + (ICON[w] || ICON.other) + "</svg>";
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function who(name, bot, cls) { return bot ? '<b class="' + cls + '">' + esc(name) + "</b>" : '<em>' + esc(name) + "</em>"; }
  function ago(at) {
    var s = Math.max(0, Math.round((Date.now() - at) / 1000));
    return s < 60 ? s + "s" : s < 3600 ? Math.floor(s / 60) + "m" : Math.floor(s / 3600) + "h";
  }
  function fmt(n) { return n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1) + "k" : String(n); }
  function plural(n, a) { return n + " " + a + (n === 1 ? "" : "s"); }

  // ---- the side panel ---------------------------------------------------------------------------------
  var panel = document.createElement("aside");
  panel.className = "live off";
  panel.setAttribute("aria-label", "Live kill feed from servers running PvpBot");
  panel.innerHTML =
    '<button class="live-h" type="button" aria-expanded="true"><span class="live-dot"></span><span class="live-tag">Live</span>' +
    '<span class="live-n">connecting…</span><svg class="live-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 15 6-6 6 6"/></svg></button>' +
    '<div class="live-body"><div class="live-stats">' +
    '<div><b data-live="killsToday">–</b><span>kills today</span></div><div><b data-live="bots">–</b><span>bots online</span></div>' +
    '<div><b data-live="servers">–</b><span>servers</span></div></div>' +
    '<div class="live-feed" aria-live="polite"><p class="live-empty">Waiting for the next fight…</p></div>' +
    '<a class="live-about" href="telemetry.html">Real fights from servers running PvpBot · what is sent</a></div>';
  document.body.appendChild(panel);
  document.body.classList.add("has-live");
  var head = panel.querySelector(".live-h"), list = panel.querySelector(".live-feed");
  var min;
  try { min = localStorage.getItem("pvpbot-live"); } catch (e) {}
  if (min === null || min === undefined) min = innerWidth < 1100 ? "min" : "open";
  function setMin(m) {
    min = m;
    panel.classList.toggle("min", m === "min");
    document.body.classList.toggle("live-min", m === "min");
    head.setAttribute("aria-expanded", m === "min" ? "false" : "true");
    try { localStorage.setItem("pvpbot-live", m); } catch (e) {}
  }
  setMin(min);
  head.addEventListener("click", function () { setMin(min === "min" ? "open" : "min"); });

  var rows = [];
  function addKill(k, fresh) {
    var empty = list.querySelector(".live-empty");
    if (empty) empty.remove();
    var row = document.createElement("div");
    row.className = "live-kill" + (fresh ? " fresh" : "");
    row.innerHTML = who(k.killer, k.killerBot, "r") + svg(k.weapon) + who(k.victim, k.victimBot, "u") +
      '<span class="live-ago" data-at="' + k.at + '">' + ago(k.at) + "</span>";
    list.insertBefore(row, list.firstChild);
    rows.unshift(row);
    if (fresh) { try { window.dispatchEvent(new CustomEvent("pvpbot-kill", { detail: k })); } catch (e) {} }
    while (rows.length > 8) rows.pop().remove();
    if (fresh) heroKill(k);
  }
  setInterval(function () {
    panel.querySelectorAll(".live-ago").forEach(function (s) { s.textContent = ago(+s.getAttribute("data-at")); });
  }, 5000);

  // the home page's hero feed shows the real kills too, once there are any
  var heroFeed = null;
  function heroKill(k) {
    heroFeed = heroFeed || document.querySelector(".fx-feed");
    if (!heroFeed) return;
    var row = document.createElement("div");
    row.className = "fx-kill";
    row.innerHTML = who(k.killer, k.killerBot, "r") + svg(k.weapon) + who(k.victim, k.victimBot, "u");
    heroFeed.insertBefore(row, heroFeed.firstChild);
    while (heroFeed.children.length > 5) heroFeed.removeChild(heroFeed.lastChild);
    setTimeout(function () { row.classList.add("old"); }, 5200);
  }

  function showStats(s) {
    if (!s || typeof s.servers !== "number") return;
    try { window.dispatchEvent(new CustomEvent("pvpbot-stats", { detail: s })); } catch (e) {}
    panel.classList.remove("off");
    panel.querySelector(".live-n").textContent = plural(s.servers, "server") + " · " + plural(s.bots, "bot");
    document.querySelectorAll("[data-live]").forEach(function (el) {
      var key = el.getAttribute("data-live");
      if (key in s && typeof s[key] === "number") el.textContent = fmt(s[key]);
    });
    var bars = document.getElementById("live-weapons");
    if (bars) {
      var w = s.weaponsToday || {}, keys = Object.keys(w).sort(function (a, b) { return w[b] - w[a]; }), max = keys.length ? w[keys[0]] : 1;
      bars.innerHTML = keys.length ? keys.slice(0, 8).map(function (k) {
        return '<div class="lw">' + svg(k) + '<span class="lw-n">' + esc(k) + '</span><span class="lw-bar"><i style="width:' +
          Math.max(4, Math.round(w[k] / max * 100)) + '%"></i></span><b>' + fmt(w[k]) + "</b></div>";
      }).join("") : '<p class="live-empty">No kills yet today.</p>';
    }
    var eds = document.getElementById("live-editions");
    if (eds) {
      var e = s.byEdition || {};
      eds.textContent = Object.keys(e).length ? Object.keys(e).map(function (k) { return k[0].toUpperCase() + k.slice(1) + " " + e[k]; }).join(" · ") : "–";
    }
  }

  // ---- the connection ---------------------------------------------------------------------------------
  var ws = null, wait = 2000, poll = null;
  function pollStats() {
    fetch(BASE + "/v1/stats", { cache: "no-store" }).then(function (r) { return r.json(); }).then(showStats).catch(function () {
      panel.querySelector(".live-n").textContent = "offline";
      panel.classList.add("off");
    });
  }
  function startPoll() { if (!poll) { pollStats(); poll = setInterval(pollStats, 30000); } }
  function stopPoll() { if (poll) { clearInterval(poll); poll = null; } }
  function connect() {
    if (!("WebSocket" in window)) { startPoll(); return; }
    try { ws = new WebSocket(BASE.replace(/^http/, "ws") + "/v1/live"); } catch (e) { startPoll(); return; }
    ws.onopen = function () { wait = 2000; stopPoll(); window.PVPBOT_LIVE_ON = true; };
    ws.onmessage = function (e) {
      if (e.data === "pong") return;
      var m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.type === "hello") {
        (m.feed || []).forEach(function (k) { addKill(k, false); });
        showStats(m.stats);
      } else if (m.type === "report") {
        showStats(m.stats);
        // a report carries up to 30 seconds of kills: play them out at their own pace instead of all at once
        (m.kills || []).forEach(function (k, i) { setTimeout(function () { addKill(k, true); }, Math.min(i * 900, 25000)); });
      }
    };
    ws.onclose = function () {
      window.PVPBOT_LIVE_ON = false;
      startPoll();
      setTimeout(connect, wait);
      wait = Math.min(wait * 2, 60000);
    };
  }
  setInterval(function () { if (ws && ws.readyState === 1) ws.send("ping"); }, 25000);
  connect();

  // ---- the all-time totals and command counts (telemetry page only) ----------------------------------
  function bars(box, rows, icon) {
    if (!box) return;
    var max = rows.length ? rows[0][1] : 1;
    box.innerHTML = rows.length ? rows.map(function (r) {
      return '<div class="lw">' + (icon ? svg("other") : "<span></span>") + '<span class="lw-n" title="' + esc(r[0]) + '">' + esc(r[0]) +
        '</span><span class="lw-bar"><i style="width:' + Math.max(4, Math.round(r[1] / max * 100)) + '%"></i></span><b>' + fmt(r[1]) + "</b></div>";
    }).join("") : '<p class="live-empty">Nothing yet.</p>';
  }
  function summary() {
    fetch(BASE + "/v1/summary", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) {
      document.querySelectorAll("[data-sum]").forEach(function (el) {
        var v = d[el.getAttribute("data-sum")];
        if (typeof v === "number") el.textContent = fmt(Math.round(v));
      });
      var mv = d.minecraftVersions || {};
      bars(document.getElementById("sum-versions"), Object.keys(mv).map(function (k) { return [k, mv[k]]; }).sort(function (a, b) { return b[1] - a[1]; }));
      bars(document.getElementById("sum-commands"), (d.commands || []).slice(0, 15).map(function (c) { return ["/" + c.name, c.count]; }));
    }).catch(function () {});
  }
  if (document.querySelector("[data-sum]")) { summary(); setInterval(summary, 30000); }
})();
