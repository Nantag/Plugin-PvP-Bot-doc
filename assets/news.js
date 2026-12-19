/* What's new: a popup with the latest release's changelog, once per release on each browser.
   It waits for the home page intro to finish. ?news=1 shows it again. */
(function () {
  "use strict";
  var RELEASE = "4.0.0";
  var DATE = "19 December 2026";
  var ITEMS = [
    ["Spigot and Fabric", "Every feature on all three editions. Fabric (1.21.11 to 26.4) is still a beta."],
    ["Battles and sieges", "Shield walls, phalanx, testudo and wedge, volleys, siege crews, parleys and horn calls."],
    ["Crowds", "Thousands of player-like extras that march, follow and cheer, and turn into real bots."],
    ["Jobs", "Crews that mine, fell trees, farm and build schematics."],
    ["Mounts", "Horses with armour, camels, happy ghasts with harnesses."],
    ["Smarter fighting", "Better healing, quicker cobweb escapes, parries, combo breaks, crystal PvP."],
    ["Army scripts", "bandit_army and player_army: an army that follows you and fights who you fight."],
    ["Live stats", "Anonymous stats and a real kill feed, easy to turn off."]
  ];
  var KEY = "pvpbot-news-seen";
  var force = /[?&]news=1\b/.test(location.search);
  var seen = null;
  try { seen = localStorage.getItem(KEY); } catch (e) { /* storage off: show it each visit */ }
  if (seen === RELEASE && !force) return;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function show() {
    var box = document.createElement("div");
    box.className = "news";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-labelledby", "news-h");
    box.innerHTML =
      '<div class="news-back"></div>' +
      '<div class="news-box">' +
      '<button type="button" class="news-x" aria-label="Close">×</button>' +
      '<p class="news-eyebrow"><span class="dot"></span>New release · ' + esc(DATE) + "</p>" +
      '<h2 id="news-h">PvpBot ' + esc(RELEASE) + "</h2>" +
      '<ul class="news-list">' + ITEMS.map(function (it, i) {
        return '<li style="animation-delay:' + (80 + i * 45) + 'ms"><strong>' + esc(it[0]) + "</strong><span>" + esc(it[1]) + "</span></li>";
      }).join("") + "</ul>" +
      '<div class="news-act"><a class="btn primary" href="v4.html">Everything in ' + esc(RELEASE) + '</a>' +
      '<a class="btn" href="whats-new.html">All releases</a>' +
      '<button type="button" class="btn ghost news-ok">Got it</button></div>' +
      "</div>";
    document.body.appendChild(box);
    document.documentElement.classList.add("pal-lock");
    var last = document.activeElement;
    function close() {
      try { localStorage.setItem(KEY, RELEASE); } catch (e) { /* nothing */ }
      box.classList.add("out");
      document.documentElement.classList.remove("pal-lock");
      document.removeEventListener("keydown", key, true);
      setTimeout(function () { box.remove(); if (last && last.focus) last.focus(); }, 220);
    }
    function key(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
    box.querySelector(".news-back").addEventListener("click", close);
    box.querySelector(".news-x").addEventListener("click", close);
    box.querySelector(".news-ok").addEventListener("click", close);
    box.querySelectorAll(".news-act a").forEach(function (a) { a.addEventListener("click", function () {
      try { localStorage.setItem(KEY, RELEASE); } catch (e) { /* nothing */ }
    }); });
    document.addEventListener("keydown", key, true);
    box.querySelector(".news-ok").focus({ preventScroll: true });
  }

  var waited = 0;
  (function wait() {
    if (document.querySelector(".fx-intro") && waited < 8000) { waited += 250; setTimeout(wait, 250); return; }
    setTimeout(show, waited ? 450 : 700);
  })();
})();
