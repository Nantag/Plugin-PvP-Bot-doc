#!/usr/bin/env python3
"""
Builds the PvpBot wiki: every content/*.html page is wrapped in the site layout (sidebar, search, table of contents,
previous/next) and written to the repository root, where GitHub Pages serves it as is. Python 3 standard library only.

    python3 build.py

Content pages start with a small header:

    ---
    title: Commands
    section: Reference
    order: 20
    lead: One sentence under the title.
    ---

and may use {{settings:<group>}} to insert the settings table of one group, generated from content/data/.
"""
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONTENT = ROOT / "content"
SITE_NAME = "PvpBot docs"

# Icons are inline SVG (no icon font, no emoji): 20px, stroked with the current text colour.
_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"{cls}>{body}</svg>'
ICON_MENU = _SVG.format(cls="", body='<path d="M4 7h16M4 12h16M4 17h16"/>')
ICON_SEARCH = _SVG.format(cls="", body='<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>')
ICON_MOON = _SVG.format(cls=' class="i-moon"', body='<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>')
ICON_SUN = _SVG.format(cls=' class="i-sun"', body='<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>')
# The favicon: the letter P in a square, in the accent colour.
FAVICON = ("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' "
           "fill='%23a3302a'/%3E%3Cpath d='M11 24V8h6.5a4.5 4.5 0 0 1 0 9H11' fill='none' stroke='%23fff' stroke-width='3'/%3E%3C/svg%3E")
SECTIONS = ["Getting started", "Reference", "Features", "Help"]
# The brand mark: two crossed blades over a shield, in the accent gradient.
BRAND_MARK = ('<svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="bm" x1="0" y1="0" x2="1" y2="1">'
              '<stop offset="0" stop-color="#ff4747"/><stop offset="1" stop-color="#ff8a3d"/></linearGradient></defs>'
              '<path d="M16 2.5 27 6.5v8.2c0 7-4.6 12.2-11 14.8C9.6 26.9 5 21.7 5 14.7V6.5z" fill="url(#bm)" opacity=".18" stroke="url(#bm)" stroke-width="1.6"/>'
              '<path d="m10 9 12 12M22 9 10 21" stroke="url(#bm)" stroke-width="2.6" stroke-linecap="round"/>'
              '<path d="m8.5 19.5 4 4M23.5 19.5l-4 4" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>')


def parse(path):
    raw = path.read_text(encoding="utf-8")
    meta = {}
    body = raw
    if raw.startswith("---"):
        head, body = raw[3:].split("\n---", 1)
        for line in head.strip().splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                meta[k.strip()] = v.strip()
    slug = path.stem
    return {
        "slug": slug,
        "url": "index.html" if slug == "index" else slug + ".html",
        "title": meta.get("title", slug),
        "section": meta.get("section", "Features"),
        "order": int(meta.get("order", "100")),
        "lead": meta.get("lead", ""),
        "hero": meta.get("hero", "") == "true",
        "new": meta.get("new", "") == "true",
        "body": body.strip(),
    }


def slugify(text, taken):
    s = re.sub(r"<[^>]+>", "", text)
    s = html.unescape(s).lower()
    s = re.sub(r"[àá]", "a", s)
    s = re.sub(r"[èé]", "e", s)
    s = re.sub(r"[ìí]", "i", s)
    s = re.sub(r"[òó]", "o", s)
    s = re.sub(r"[ùú]", "u", s)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-") or "sezione"
    base, n = s, 2
    while s in taken:
        s = f"{base}-{n}"
        n += 1
    taken.add(s)
    return s


def strip_tags(s):
    s = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", s, flags=re.S)
    s = re.sub(r"<[^>]+>", " ", s)
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


# ---- the settings tables ------------------------------------------------------------------------

# Commands (first word) that aren't in the build on Modrinth yet. Empty this on release.
SOON_COMMANDS = {"possess", "unpossess"}


def soon_settings():
    path = CONTENT / "data" / "settings-soon.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else []


def settings_tables():
    schema = json.loads((CONTENT / "data" / "settings-schema.json").read_text(encoding="utf-8"))
    described = json.loads((CONTENT / "data" / "settings-text.json").read_text(encoding="utf-8"))
    code_defaults = described.get("_code_defaults", {})
    groups = {}
    for e in schema:
        groups.setdefault(e["group"], []).append(e)

    def fmt_default(e):
        d = e["default"]
        if d is None:
            d = code_defaults.get(e["key"])
        if isinstance(d, bool):
            return "true" if d else "false"
        return "—" if d is None else str(d)

    def fmt_range(e):
        if e["type"] == "BOOL":
            return "true / false"
        if e["type"] == "CHOICE":
            return " / ".join(e.get("options", []))
        lo, hi = float(e["min"]), float(e["max"])
        f = (lambda x: str(int(x))) if e["type"] == "INT" else (lambda x: ("%g" % x))
        return f"{f(lo)} – {f(hi)}"

    # Settings that are in PvpBot's source but not in the released build: their own file, their own tables
    # ({{settings:next-<group>}}), so the reference pages keep describing the release.
    nxt = CONTENT / "data" / "settings-next.json"
    for e in (json.loads(nxt.read_text(encoding="utf-8")) if nxt.exists() else []):
        groups.setdefault("next-" + e["group"], []).append(e)

    # Finished but not released yet: {{settings:soon-<group>}} on the Next update page.
    for e in soon_settings():
        groups.setdefault("soon-" + e["group"], []).append(e)

    tables = {}
    for group, entries in groups.items():
        rows = []
        for e in entries:
            desc = described.get(e["key"]) or html.escape(e["help"][:1].upper() + e["help"][1:])
            if e.get("exclusive"):
                desc += f' (an alternative to <code>{html.escape(e["exclusive"])}</code>: switching one on switches the other off)'
            rows.append(
                "<tr><td><code>{k}</code></td><td class=\"def\"><code>{d}</code></td><td class=\"def\">{r}</td><td>{h}</td></tr>".format(
                    k=html.escape(e["key"]), d=html.escape(fmt_default(e)), r=html.escape(fmt_range(e)), h=desc))
        tables[group] = ("<div class=\"table-wrap\"><table class=\"settings\"><thead><tr><th>Setting</th><th>Default</th><th>Values</th>"
                         "<th>What it does</th></tr></thead><tbody>" + "".join(rows) + "</tbody></table></div>")
    return tables


# ---- data for the command explorer and the config builder -------------------------------------

def released_words():
    """First words of the /pvpbot commands the released Commands page documents."""
    text = (CONTENT / "commands.html").read_text(encoding="utf-8")
    # the first words /pvpbot answered to in the November 7 release, plus what the Commands page documents
    nov7 = {"arena", "attack", "clearplayerdata", "debug", "debugview", "diagnose", "difficulty", "drop", "faction", "fight",
            "follow", "formation", "givebow", "guard", "hide", "kit", "list", "overfaction", "owner", "path", "pause",
            "preset", "reload", "remove", "removeall", "resetattr", "restock", "resume", "retreat", "script", "set",
            "settings", "spawn", "stats", "stop", "tether", "tp", "ghost"}
    return nov7 | set(re.findall(r"/pvpbot ([a-z]+)", text))


def commands_data():
    path = CONTENT / "data" / "commands.txt"
    if not path.exists():
        return []
    released = released_words()
    out = []
    top = False
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("# top"):
            top = True
            continue
        if top or not line.strip() or line.startswith("#") or "\t" not in line:
            continue
        usage, desc = line.split("\t", 1)
        words = usage.split()
        group = words[1] if len(words) > 1 and words[0] == "/pvpbot" else words[0].lstrip("/")
        out.append({"usage": usage, "desc": desc, "group": group, "soon": group in SOON_COMMANDS,
                    "next": group not in released and group not in SOON_COMMANDS})
    return out


def settings_data():
    schema = json.loads((CONTENT / "data" / "settings-schema.json").read_text(encoding="utf-8"))
    described = json.loads((CONTENT / "data" / "settings-text.json").read_text(encoding="utf-8"))
    code_defaults = described.get("_code_defaults", {})
    nxt = CONTENT / "data" / "settings-next.json"
    nexts = json.loads(nxt.read_text(encoding="utf-8")) if nxt.exists() else []
    out = []
    for e, is_next, soon in [(e, False, False) for e in schema] + [(e, True, False) for e in nexts] + [(e, False, True) for e in soon_settings()]:
        d = e.get("default")
        if d is None:
            d = code_defaults.get(e["key"])
        desc = strip_tags(described.get(e["key"]) or (e["help"][:1].upper() + e["help"][1:]))
        out.append({"key": e["key"], "group": e["group"], "type": e["type"], "min": float(e["min"]), "max": float(e["max"]),
                    "def": d, "options": e.get("options", []), "desc": desc, "next": is_next, "soon": soon})
    return out


# ---- layout -------------------------------------------------------------------------------------

def sidebar(pages, current):
    out = []
    for section in SECTIONS:
        items = [p for p in pages if p["section"] == section]
        if not items:
            continue
        out.append(f"<h4>{html.escape(section)}</h4>")
        for p in items:
            cls = ' class="active"' if p is current else ""
            label = "Not released yet" if p["slug"] == "next-update" else "New in 4.0.0"
            dot = f'<span class="new" title="{label}"></span>' if p["new"] else ""
            out.append(f'<a href="{p["url"]}"{cls}>{html.escape(p["title"])}{dot}</a>')
            if p["slug"] == "next-update":  # not one of these pages: pvpbot-progress builds it, see README
                out.append('<a href="progress.html">Progress map</a>')
    return "\n".join(out)


HEAD_SCRIPT = ("<script>var t='dark';try{t=localStorage.getItem('pvpbot-theme')||'dark'}catch(e){}"
               "document.documentElement.setAttribute('data-theme',t)</script>")


def page_html(p, pages, body, toc):
    i = pages.index(p)
    prev_p = pages[i - 1] if i > 0 else None
    next_p = pages[i + 1] if i + 1 < len(pages) else None
    pager = '<nav class="pager">'
    pager += (f'<a class="prev" href="{prev_p["url"]}"><small>← Previous</small>{html.escape(prev_p["title"])}</a>'
              if prev_p else "<span></span>")
    pager += (f'<a class="next" href="{next_p["url"]}"><small>Next →</small>{html.escape(next_p["title"])}</a>'
              if next_p else "<span></span>")
    pager += "</nav>"
    toc_html = ""
    if toc:
        sub = ' class="sub"'
        toc_html = "<h5>On this page</h5>" + "".join(
            f'<a href="#{hid}"{sub if lvl == 3 else ""}>{html.escape(text)}</a>' for lvl, hid, text in toc)
    header = ""
    if not p["hero"]:
        header = (f'<div class="crumb">{html.escape(p["section"])}</div><h1>{html.escape(p["title"])}</h1>'
                  + (f'<p class="lead">{p["lead"]}</p>' if p["lead"] else ""))
    title = "PvpBot documentation" if p["slug"] == "index" else f'{p["title"]} · {SITE_NAME}'
    def top(slug, label):
        return f'<a href="{slug}.html"' + (' class="active"' if p["slug"] == slug else "") + f'>{label}</a>'
    body_cls = ' class="home"' if p["hero"] else ""
    desc = strip_tags(p["lead"]) or "Documentation for PvpBot, the PvP bot plugin for Paper and Spigot."
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="icon" href="{FAVICON}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<meta name="theme-color" content="#07070b">
<meta property="og:title" content="{html.escape(title)}">
<meta property="og:description" content="{html.escape(desc)}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap">
<link rel="stylesheet" href="assets/style.css?v={VERSION}">
<link rel="stylesheet" href="assets/fx.css?v={VERSION}">
{HEAD_SCRIPT}
</head>
<body{body_cls}>
<div class="progress" id="progress"></div>
<header class="topbar">
  <button class="icon-btn menu-btn" id="menu" aria-label="Menu">{ICON_MENU}</button>
  <a class="brand" href="index.html">{BRAND_MARK}<span class="brand-name">PvpBot</span><span class="brand-sub">docs</span></a>
  <nav class="topnav">
    {top("quick-start", "Quick start")}
    {top("command-explorer", "Commands")}
    {top("config-builder", "Config builder")}
    {top("whats-new", "What's new")}
    <a href="https://modrinth.com/plugin/pvp-bot-plugin-pvpbp">Download</a>
  </nav>
  <button class="find" id="find" type="button" aria-label="Find a page, command or setting">{ICON_SEARCH}<span>Find pages, commands, settings</span><kbd>Ctrl K</kbd></button>
  <button class="icon-btn" id="theme" aria-label="Light or dark theme">{ICON_MOON}{ICON_SUN}</button>
</header>
<div class="layout">
<nav class="sidebar">
{sidebar(pages, p)}
</nav>
<main class="content">
<article>
{header}
{body}
</article>
{pager}
<footer class="foot"><span>PvpBot · Paper, Spigot and Fabric · 1.21.11, 26.2, 26.3, 26.4</span><a href="https://modrinth.com/plugin/pvp-bot-plugin-pvpbp">Modrinth</a><a href="https://github.com/Nantag/Plugin-PvP-Bot-doc">Edit these docs on GitHub</a></footer>
</main>
<aside class="toc">{toc_html}</aside>
</div>
<script src="assets/search-index.js?v={VERSION}"></script>
<script src="assets/data.js?v={VERSION}"></script>
<script src="assets/app.js?v={VERSION}"></script>
<script src="assets/fx.js?v={VERSION}"></script>
<script src="assets/news.js?v={VERSION}"></script>
<script>window.PVPBOT_TELEMETRY = {json.dumps(TELEMETRY)};</script>
<script src="assets/live.js?v={VERSION}"></script>
<script src="assets/dash.js?v={VERSION}"></script>
</body>
</html>
"""


VERSION = "20261226b"
# The telemetry Worker (pvpbot-telemetry). Blank: no live panel, the hero keeps its made-up feed.
TELEMETRY = "https://pvpbot-telemetry.nantag.workers.dev"


def main():
    pages = [parse(f) for f in sorted(CONTENT.glob("*.html"))]
    cmds = commands_data()
    sets = settings_data()
    stats = {"settings": str(sum(not s["soon"] for s in sets)), "commands": str(sum(not c["soon"] for c in cmds)), "techniques": "27", "versions": "4", "editions": "3"}
    (ROOT / "assets" / "data.js").write_text("window.PVPBOT_DATA = " + json.dumps({"commands": cmds, "settings": sets}, ensure_ascii=False)
                                             + ";\n", encoding="utf-8")
    pages.sort(key=lambda p: (SECTIONS.index(p["section"]) if p["section"] in SECTIONS else 99, p["order"], p["title"]))
    tables = settings_tables()
    index = []
    for p in pages:
        body = re.sub(r"\{\{settings:([a-z-]+)\}\}", lambda m: tables.get(m.group(1), ""), p["body"])
        body = re.sub(r"\{\{stat:([a-z]+)\}\}", lambda m: stats.get(m.group(1), ""), body)
        body = body.replace("{{tool:commands}}", '<div class="tool" id="cmd-tool"></div>')
        body = body.replace("{{tool:config}}", '<div class="tool" id="cfg-tool"></div>')
        taken, toc = set(), []

        def add_id(m):
            level, attrs, inner = int(m.group(1)), m.group(2) or "", m.group(3)
            idm = re.search(r'id="([^"]+)"', attrs)
            hid = idm.group(1) if idm else slugify(inner, taken)
            if idm:
                taken.add(hid)
            text = strip_tags(inner)
            toc.append((level, hid, text))
            attrs = attrs if idm else f'{attrs} id="{hid}"'
            return f'<h{level}{attrs}>{inner}<a class="anchor" href="#{hid}" aria-hidden="true">#</a></h{level}>'

        body = re.sub(r"<h([23])((?:\s[^>]*)?)>(.*?)</h\1>", add_id, body, flags=re.S)
        (ROOT / p["url"]).write_text(page_html(p, pages, body, toc), encoding="utf-8")

        # search entries: the page itself, then each section of it
        parts = re.split(r'(<h[23][^>]*id="[^"]+"[^>]*>.*?</h[23]>)', body, flags=re.S)
        index.append({"title": p["title"], "page": p["section"], "url": p["url"],
                      "text": strip_tags(p["lead"] + " " + parts[0])[:600]})
        for j in range(1, len(parts), 2):
            hid = re.search(r'id="([^"]+)"', parts[j]).group(1)
            title = strip_tags(re.sub(r'<a class="anchor".*?</a>', "", parts[j]))
            text = strip_tags(parts[j + 1] if j + 1 < len(parts) else "")[:900]
            index.append({"title": title, "page": p["title"], "url": f'{p["url"]}#{hid}', "text": text})
    index.append({"title": "Progress map", "page": "Getting started", "url": "progress.html",
                  "text": "Every feature on one map with clips from the game: released, in the next update, needs more work, not started. Roadmap."})
    (ROOT / "assets" / "search-index.js").write_text(
        "window.PVPBOT_INDEX = " + json.dumps(index, ensure_ascii=False) + ";\n", encoding="utf-8")
    print(f"{len(pages)} pages, {len(index)} search entries.")


if __name__ == "__main__":
    main()
