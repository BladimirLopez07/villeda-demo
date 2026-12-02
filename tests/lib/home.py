#!/usr/bin/env python3
"""Check 10 helper: the front page `/` against the Home board (design/Main.dc.html).

Usage: python3 -I tests/lib/home.py <base-url> <page-content-file> <expected-content-file> < page.html
  page-content-file     post_content of the page "Inicio" as stored in the database
  expected-content-file the canonical block list written by bin/setup/front-page.php (bin/setup/home-blocks.php)

Checks: stored content equals the canonical list; the rendered Home blocks are those of the list, in board
order; per block, text (whitespace normalized), element/class structure, aria-labels and links vs the board
(`href="#"` on the board maps to LINKS); one h1; no href="#"; no prototype leftovers; the header is a direct
child of .vl-site (overlay variant); each block's CSS is printed after villeda-base-css and only for the blocks
on the page. Prints one "FAIL: ..." line per problem; exit 1 if any.
"""
import re
import sys
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

BASE = sys.argv[1]
content = open(sys.argv[2], encoding="utf-8").read().strip()
expected = open(sys.argv[3], encoding="utf-8").read().strip()
HOST = urlparse(BASE).netloc
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
BOARD = "design/Main.dc.html"

def _board_products():
    """{p1: {...}} and the tab sets from the board's DCLogic renderVals()."""
    src = open(BOARD, encoding="utf-8").read()
    body = re.search(r"const P = \{(.*?)\n    \};", src, re.S).group(1)
    P = {}
    for k, b in re.findall(r"(p\d): \{(.*?)\},?\n", body + "\n"):
        g = lambda f: re.search(f + r": '((?:[^'\\]|\\.)*)'", b).group(1)
        P[k] = dict(brand=g("brand"), title=g("title"), ref=g("ref"), price=g("price"), alt=g("alt"))
    sets = {n: re.findall(r"p\d", i) for n, i in re.findall(r"(\w+): \[((?:'p\d',? ?)+)\]", re.search(r"const sets = \{(.*?)\};", src, re.S).group(1))}
    labels = re.findall(r"\['(\w+)', '([^']+)'\]", re.search(r"const labels = (\[.*?\]);", src, re.S).group(1))
    return P, sets, labels


BOARD_P, BOARD_SETS, BOARD_TABS = _board_products()
MENU_ORDER = {"p1": 1, "p3": 2, "p2": 3, "p6": 4, "p4": 5, "p5": 6}  # check 09 / bin/setup/woocommerce.php

# The board's href="#" placeholders become these URLs (plan Task 4, URL map in blocks/header/nav.php), in order.
# Brand slugs are the step-1 map (blocks/header/nav.php: sanitize_title of the brand name); the marquee lists them twice.
BRANDS = ["raymond-weil", "longines", "tissot", "movado", "skagen", "ferragamo", "versace", "fossil", "guess"]
INSTAGRAM = "https://www.instagram.com/joyeriasvilleda/"
def _store_links():
    src = open(BOARD, encoding="utf-8").read()
    rows = re.findall(r"mk\('([^']*)', '([^']*)', '([^']*)', '([^']*)', '(\d+)'\)", src)
    slugs = {"Oakland Place": "oakland-place", "C.C. Miraflores": "cc-miraflores", "Galerías La Pradera": "galerias-la-pradera"}
    assert len(rows) == 3, rows
    from urllib.parse import quote
    return [(t, slugs[n], "https://waze.com/ul?q=" + quote(q, safe="-_.!~*'()") + "&navigate=yes") for n, a, q, ph, t in rows]


STORE_LINKS = _store_links()
LINKS = {
    "hero-editorial": ["/relojes/", "/agendar-cita/"],
    "categorias-visuales": ["/relojes/", "/joyeria/", "/boda-y-compromiso/"],
    "carrusel-marcas": ["/marca/%s/" % b for b in BRANDS] * 2,
    "banner-cta-visita": ["/agendar-cita/", "/tiendas/"],
    "joyeria-material": ["/joyeria/", "/joyeria/oro/", "/joyeria/plata/", "/joyeria/diamantes/"],
    "boda-emocional": ["/agendar-cita/?motivo=boda", "/boda-y-compromiso/#guia"],
    "guia-regalos": ["/regalos/", "/regalos/?para=ella", "/regalos/?para=el", "/regalos/?precio=menos-5000", "/regalos/?pieza=especial"],
    # Task 8: the board's 8 product links ("#") are product permalinks in WordPress (mapped to "#product" below), then the CTA.
    "carrusel-productos": ["#product"] * 8 + ["/relojes/"],
    "historia-breve": ["/nuestra-historia/"],
    # Task 10: the dock is in templates/front-page.html (after the footer); WhatsApp is a real href on the board.
    "dock-movil": ["/agendar-cita/", "https://wa.me/50253444405?text=Hola%2C%20vengo%20del%20sitio%20web%20de%20Villeda%20y%20me%20gustar%C3%ADa%20recibir%20asesor%C3%ADa."],
    # Task 9: the board's "#" are the CTA and "Agendar en esta tienda" (slugs: HANDOFF §2 names none, so the kebab-cased store name);
    # tel: and Waze are real hrefs on the board (expanded from DCLogic mk()).
    "tarjetas-tiendas": ["/tiendas/"] + sum([[f"tel:+502{t}", f"/agendar-cita/?tienda={sl}", w] for t, sl, w in STORE_LINKS], []),
    # External links (real social URLs, Task 7) are listed in full; the 6 feed tiles go to the Instagram profile.
    "visto-en-redes": [INSTAGRAM, "https://www.tiktok.com/@joyeriasvilleda", "https://www.facebook.com/JoyeriaVilleda/"] + [INSTAGRAM] * 6,
}
# Stylesheets (assets/css/blocks/<name>.css) each block loads; default is [slug].
CSS_FOR = {"header": ["header", "mega-menu"], "footer": ["footer"], "dock-movil": ["dock-movil", "chatbot"], "carrusel-productos": ["carrusel-productos", "tarjeta-producto"]}
# Blocks of the page outside the Home content (template; banner-cookies is in the footer template part, Task 8, and is not on the Main board).
TEMPLATE_BLOCKS = ["header", "footer", "dock-movil", "banner-cookies"]

fails = []


def fail(msg):
    fails.append(msg)


def around(w, g, ctx=80):
    """(board, wp) excerpts of ctx chars each side of the first difference between str(w) and str(g)."""
    w, g = str(w), str(g)
    i = next((k for k, (a, b) in enumerate(zip(w, g)) if a != b), min(len(w), len(g)))
    a, b = max(0, i - ctx), i + ctx
    cut = lambda x: ("..." if a else "") + x[a:b] + ("..." if b < len(x) else "")
    return f"first difference at char {i}", cut(w), cut(g)


class Node:
    def __init__(self, tag, attrs, parent):
        self.tag, self.attrs, self.parent = tag, dict(attrs), parent
        self.children, self.items = [], []  # items: ordered text strings and child Nodes
        if parent:
            parent.children.append(self)
            parent.items.append(self)

    @property
    def classes(self):
        return (self.attrs.get("class") or "").split()

    def iter(self):
        for c in self.children:
            yield c
            yield from c.iter()

    def ancestors(self):
        n = self.parent
        while n:
            yield n
            n = n.parent

    def texts(self):
        for i in self.items:
            if isinstance(i, str):
                yield i
            else:
                yield from i.texts()


class Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("#root", [], None)
        self.cur = self.root
        self.order = []

    def handle_starttag(self, tag, attrs):
        n = Node(tag, attrs, self.cur)
        self.order.append(n)
        if tag not in VOID:
            self.cur = n

    def handle_startendtag(self, tag, attrs):
        self.order.append(Node(tag, attrs, self.cur))

    def handle_endtag(self, tag):
        n = self.cur
        while n is not self.root and n.tag != tag:
            n = n.parent
        if n is not self.root:
            self.cur = n.parent

    def handle_data(self, data):
        self.cur.items.append(data)


def parse(src):
    t = Tree()
    t.feed(src)
    return t


def norm(s):
    return " ".join(s.split())


def block_nodes(tree):
    return [n for n in tree.order if "data-vl-block" in n.attrs]


def signature(block, slug):
    """Comparable summary of a block: text, structure, aria-labels, links (board '#' mapped through LINKS)."""
    text = norm(" ".join(block.texts()))
    # wp-block-* classes are added by WordPress's get_block_wrapper_attributes().
    struct = [(n.tag, tuple(c for c in n.classes if not c.startswith("wp-block-"))) for n in [block] + list(block.iter())]
    aria = [n.attrs["aria-label"] for n in [block] + list(block.iter()) if "aria-label" in n.attrs]
    # tel: and Waze links are real hrefs on the board, not "#" placeholders: they are not part of the "#" mapping.
    hrefs, mapped = [], iter([l for l in LINKS.get(slug, []) if not l.startswith(("tel:", "https://waze.com/", "https://wa.me/"))])
    for n in [block] + list(block.iter()):
        if n.tag == "a" and "href" in n.attrs:
            h = n.attrs["href"]
            if slug == "carrusel-productos" and h != "#" and path_of(h)[1].startswith("/producto/"):
                hrefs.append("#product")  # WooCommerce permalink; the exact product is asserted in check_carousel()
                continue
            hrefs.append(next(mapped, "#unmapped") if h == "#" else path_of(h)[1] if path_of(h)[0] == HOST else h)
    # ARIA/keyboard attributes the class structure doesn't cover (the marquee's aria-hidden copy and tabindex="-1" links).
    flags = [(n.tag, k, n.attrs[k]) for n in [block] + list(block.iter()) for k in ("aria-hidden", "tabindex", "aria-labelledby", "role") if k in n.attrs]
    if slug == "dock-movil":
        # The board's hint is aria-hidden; here it is read and dismissible (it holds a button, which must not sit in aria-hidden); the
        # bubble announces that it opens a dialog (aria-haspopup, aria-expanded, aria-controls are not in the flags list).
        flags = [f for f in flags if f[:2] != ("span", "aria-hidden")]
    if slug == "carrusel-productos":
        # The WAI-ARIA tabs wiring the board lacks (roving tabindex, panel labelled by its tab) is asserted in check_carousel().
        flags = [f for f in flags if f[:2] not in (("button", "tabindex"), ("div", "aria-labelledby"))]
    # Images: alt word for word and the theme file (board /_blob/<id> -> MANIFEST file; WP src ends with that file's name).
    imgs = [(n.attrs.get("alt"), img_file(n.attrs.get("src", ""))) for n in [block] + list(block.iter()) if n.tag == "img"]
    if slug == "carrusel-productos":
        # Board image = theme blob; WordPress image = the product's media file `p<N>-<brand>.png`: compare (alt, product N).
        by_alt = {v["alt"]: k for k, v in BOARD_P.items()}
        out = []
        for alt, f in imgs:
            m = re.match(r"(p\d)-", f)
            out.append((alt, by_alt.get(alt) if alt else None, m.group(1) if m else None))
        # board: main image has an alt; the second image (alt="") repeats the main image's file; resolve both to the product N
        norm_imgs, last = [], None
        for (alt, from_alt, from_file), (_, f) in zip(out, imgs):
            if alt:
                last = from_alt or from_file
            norm_imgs.append((alt, last))
        imgs = norm_imgs
    return text, struct, aria, hrefs, flags, imgs


def img_file(src):
    """Theme image file name of an <img src>: board /_blob/<id> through MANIFEST.tsv, WP URL by its last path segment."""
    if src.startswith("/_blob/"):
        return MANIFEST.get(src[len("/_blob/"):], "#unknown-blob")
    return urlparse(src).path.rsplit("/", 1)[-1]


MANIFEST = {}
for _line in open("assets/img/MANIFEST.tsv", encoding="utf-8").read().splitlines()[1:]:
    _id, _file, _ = _line.split("\t")
    MANIFEST[_id] = _file.rsplit("/", 1)[-1]


def path_of(href):
    u = urlparse(urljoin(BASE + "/", href))
    return u.netloc, u.path + (("?" + u.query) if u.query else "") + (("#" + u.fragment) if u.fragment else "")


html = sys.stdin.read()
page = parse(html)
board_src = open(BOARD, encoding="utf-8").read()


def expand_gift_chips(src):
    """The board prints the chips from DCLogic (<sc-for list="{{giftChips}}">, labels in giftLabels, the first one on).
    Expand that loop into the five buttons the prototype renders so the block can be compared like the others."""
    labels = re.findall(r"\['[a-z0-9]+', '([^']+)'\]", re.search(r"const giftLabels = (\[.*?\]);", src, re.S).group(1))
    buttons = "".join(f'<button class="vl-chip" type="button" aria-pressed="{"true" if i == 0 else "false"}">{l}</button>' for i, l in enumerate(labels))
    out, n = re.subn(r'<sc-for list="\{\{giftChips\}\}".*?</sc-for>', lambda m: buttons, src, flags=re.S)
    assert n == 1 and len(labels) == 5, "giftChips loop not found on the board"
    return out


def expand_carousel(src):
    """The board prints the tabs and the products from DCLogic (<sc-for list="{{tabs}}"> / "{{products}}"): expand them like the
    prototype renders its default tab (Hombre: the first tab selected, products of sets.hombre in the board's order)."""
    def loop(name, after):
        m = re.search(r'<sc-for list="\{\{%s\}\}"[^>]*>(.*?)</sc-for>(?=\s*</%s>)' % (name, after), src, re.S)
        assert m, f"{name} loop not found on the board"
        return m
    tabs, prods = loop("tabs", "div"), loop("products", "ul")
    out_tabs = "".join(re.sub(r"\{\{tab\.selected\}\}", "true" if i == 0 else "false", tabs.group(1)).replace("{{tab.label}}", label)
                       for i, (_, label) in enumerate(BOARD_TABS))
    badge_cls = {"store": ("vl-badge vl-badge--instore", "Pruébalo en tienda"), "online": ("vl-badge vl-badge--online", "Compra en línea"),
                 "nuevo": ("vl-badge vl-badge--new", "Nuevo"), "low": ("vl-badge vl-badge--low", "Últimas piezas")}
    full = re.findall(r"(p\d): \{[^\n]*?badges: \[B\.(\w+)\]", src)
    badge_of = dict(full)
    out_prods = ""
    for k in BOARD_SETS[BOARD_TABS[0][0]]:
        p = BOARD_P[k]
        t = re.sub(r'<sc-for list="\{\{p\.badges\}\}".*?</sc-for>', lambda m: f'<span class="{badge_cls[badge_of[k]][0]}">{badge_cls[badge_of[k]][1]}</span>', prods.group(1), flags=re.S)
        for f in ("brand", "title", "ref", "price", "alt"):
            t = t.replace("{{p.%s}}" % f, p[f])
        t = t.replace("{{p.img}}", "/_blob/x").replace("{{p.wished}}", "false")
        out_prods += t
    res = src[:tabs.start()] + out_tabs + src[tabs.end():prods.start()] + out_prods + src[prods.end():]
    # A <ul> with role=tabpanel makes its <li> children fail axe "listitem": the theme wraps the list in div[role=tabpanel].
    ul = '<ul class="vl-product-grid products columns-4" role="tabpanel">'
    i = res.index(ul)
    j = res.index("</ul>", i)
    return res[:i] + '<div role="tabpanel"><ul class="vl-product-grid products columns-4">' + res[i + len(ul):j] + "</ul></div>" + res[j + 5:]


def expand_stores(src):
    """The board prints the stores from DCLogic (<sc-for list="{{stores}}">, mk() rows). The status follows the time of the check in
    America/Guatemala (10:00-20:00), like render.php (the board's own clock is fixed to 15:00 in the visual check)."""
    from datetime import datetime
    from zoneinfo import ZoneInfo
    rows = re.findall(r"mk\('([^']*)', '([^']*)', '([^']*)', '([^']*)', '(\d+)'\)", src)
    hour = datetime.now(ZoneInfo("America/Guatemala")).hour
    opened = 10 <= hour < 20
    m = re.search(r'<sc-for list="\{\{stores\}\}"[^>]*>(.*?)</sc-for>(?=\s*</div>)', src, re.S)
    assert m and len(rows) == 3, "stores loop not found on the board"
    out = ""
    for (name, address, _q, phone, tel), (_t, _sl, waze) in zip(rows, STORE_LINKS):
        t = m.group(1)
        for k, v in (("s.name", name), ("s.address", address), ("s.hours", "Lun – Dom 10:00 – 20:00"), ("s.phone", phone), ("s.tel", "tel:+502" + tel),
                     ("s.waze", waze), ("s.status", "Abierto ahora" if opened else "Cerrado · abre 10:00"),
                     ("s.statusCls", "vl-badge vl-badge--open" if opened else "vl-badge vl-badge--soldout")):
            t = t.replace("{{%s}}" % k, v)
        out += t
    return src[:m.start()] + out + src[m.end():]


board = parse(expand_stores(expand_carousel(expand_gift_chips(board_src))))


def cls_nodes(root, cls, tag=None):
    return [n for n in root.iter() if cls in n.classes and (tag is None or n.tag == tag)]


def card_data(li):
    """(brand, title, ref, price text, permalink, badge, wish aria-label) of a product card."""
    one = lambda c: norm(" ".join(cls_nodes(li, c)[0].texts())) if cls_nodes(li, c) else None
    link = cls_nodes(li, "woocommerce-LoopProduct-link", "a")
    return (one("vl-product-card__brand"), one("vl-product-card__title"), one("vl-product-card__ref"), one("price"),
            link[0].attrs.get("href") if link else None, one("vl-product-card__badges"),
            (cls_nodes(li, "vl-product-card__wish", "button") or [None])[0])


def check_carousel(block, permalinks):
    """Task 8: WAI-ARIA tabs wiring and the products of every panel (all four rendered server-side). The set of each tab is the
    board's (renderVals `sets`); the order is WooCommerce's menu_order (check 09), which differs from the board's for three tabs."""
    tabs = [n for n in block.iter() if n.attrs.get("role") == "tab"]
    panels = [n for n in block.iter() if n.attrs.get("role") == "tabpanel"]
    lists = [n for n in block.iter() if n.attrs.get("role") == "tablist"]
    if len(lists) != 1 or len(tabs) != len(BOARD_TABS) or len(panels) != len(BOARD_TABS):
        return fail(f"carrusel-productos: {len(lists)} tablist, {len(tabs)} tabs, {len(panels)} tabpanels (want 1, {len(BOARD_TABS)}, {len(BOARD_TABS)})")
    for i, ((tid, label), tab, panel) in enumerate(zip(BOARD_TABS, tabs, panels)):
        if norm(" ".join(tab.texts())) != label:
            fail(f"carrusel-productos: tab {i} label {norm(' '.join(tab.texts()))!r} != {label!r}")
        if tab.attrs.get("aria-selected") != ("true" if i == 0 else "false"):
            fail(f"carrusel-productos: tab {i} aria-selected={tab.attrs.get('aria-selected')!r}")
        if tab.attrs.get("tabindex") != ("0" if i == 0 else "-1"):
            fail(f"carrusel-productos: tab {i} tabindex={tab.attrs.get('tabindex')!r} (roving: 0 on the selected tab, -1 on the rest)")
        if not tab.attrs.get("id") or tab.attrs.get("aria-controls") != panel.attrs.get("id") or panel.attrs.get("aria-labelledby") != tab.attrs.get("id"):
            fail(f"carrusel-productos: tab {i} / panel {i} are not wired with id / aria-controls / aria-labelledby")
        if ("hidden" in panel.attrs) != (i != 0):
            fail(f"carrusel-productos: panel {i} hidden attribute is {'hidden' in panel.attrs} (only panel 0 is visible)")
        want = sorted(BOARD_SETS[tid], key=MENU_ORDER.get)
        cards = [li for li in panel.iter() if li.tag == "li"]
        got = [card_data(li) for li in cards]
        exp = [(BOARD_P[k]["brand"], BOARD_P[k]["title"], "Ref. " + BOARD_P[k]["ref"], "Q " + BOARD_P[k]["price"]) for k in want]
        if [g[:4] for g in got] != exp:
            fail(f"carrusel-productos: tab {label!r} products {[g[:4] for g in got]} != {exp}")
        for k, g, li in zip(want, got, cards):
            if g[4] != permalinks.get(BOARD_P[k]["ref"]):
                fail(f"carrusel-productos: {BOARD_P[k]['ref']} links to {g[4]!r}, expected {permalinks.get(BOARD_P[k]['ref'])!r}")
            title = [n for n in li.iter() if "woocommerce-loop-product__title" in n.classes]
            if not title or title[0].tag != "h3":
                fail(f"carrusel-productos: {BOARD_P[k]['ref']} has no h3.woocommerce-loop-product__title")
            imgs = [n.attrs.get("src") for n in li.iter() if n.tag == "img"]
            if len(imgs) != 2 or imgs[0] != imgs[1] or not re.search(r"/" + k + r"-[a-z-]+\.png$", imgs[0] or ""):
                fail(f"carrusel-productos: {BOARD_P[k]['ref']} images {imgs}")
            w = g[6]
            if not w or w.attrs.get("aria-pressed") != "false" or w.attrs.get("aria-label") != f"Agregar {BOARD_P[k]['title']} a la lista de deseos":
                fail(f"carrusel-productos: {BOARD_P[k]['ref']} wishlist button {w and w.attrs}")


def check_newsletter_status(block):
    """Task 10: the board's form has no feedback element; the theme adds one polite live region (role=status) as the form's last
    child, empty and visually hidden (.vl-sr, out of the grid flow) until view.js fills it. It is removed before the board
    comparison, and asserted here."""
    reg = [n for n in block.iter() if n.attrs.get("role") == "status"]
    if len(reg) != 1:
        return fail(f"newsletter: {len(reg)} role=status regions (want 1)")
    r = reg[0]
    if r.attrs.get("aria-live") != "polite" or "vl-sr" not in r.classes or norm(" ".join(r.texts())) != "" or r.parent.tag != "form" or r.parent.children[-1] is not r:
        fail(f"newsletter: status region must be an empty, hidden aria-live=polite last child of the form, got {r.attrs} {r.parent.tag}")
    r.parent.children.remove(r)
    r.parent.items.remove(r)
    inp = [n for n in block.iter() if n.tag == "input"]
    if not inp or inp[0].attrs.get("type") != "email" or "required" not in inp[0].attrs:
        fail("newsletter: the email input must be type=email and required (native constraint validation)")


def prune_hidden_panels(block):
    """Only the visible (first) panel is compared with the board's single panel; the others are checked in check_carousel()."""
    panels = [n for n in block.iter() if n.attrs.get("role") == "tabpanel"]
    for pn in panels[1:]:
        pn.parent.children.remove(pn)
        pn.parent.items.remove(pn)

def prune_assistant(block):
    """Step 7: the dock also holds the assistant (the hint's dismiss button, the dialog and its JSON config), which the Home board
    does not draw (the Chatbot and ChatMobile boards do, and tests/visual/page.mjs `chatbot` checks it). Compare only the board's part."""
    drop = [n for n in block.iter() if n.tag == "script" or "vl-chat-hint__close" in n.classes or "vl-chat-panel" in n.classes]
    for n in drop:
        if n.parent and n in n.parent.children:
            n.parent.children.remove(n)
            n.parent.items.remove(n)

def carousel_permalinks():
    """{sku: permalink} of the published products, from WP-CLI (Local)."""
    import json, subprocess
    out = subprocess.run(["bin/wp", "eval", 'echo json_encode( array_column( array_map( function ( $p ) { return array( $p->get_sku(), get_permalink( $p->get_id() ) ); }, wc_get_products( array( "limit" => -1, "status" => "publish" ) ) ), 1, 0 ) );'],
                         capture_output=True, text=True, check=True).stdout
    return json.loads(out)


# --- stored content = canonical list -------------------------------------------------------------
if content != expected:
    fail("page 'Inicio' content differs from bin/setup/home-blocks.php (run: bin/wp eval-file bin/setup/front-page.php)")
listed = re.findall(r"<!-- wp:villeda/([a-z0-9-]+)", expected)

# --- blocks present, in board order ------------------------------------------------------------------
board_blocks = {b.attrs["data-vl-block"]: b for b in block_nodes(board)}
board_order = [b.attrs["data-vl-block"] for b in block_nodes(board) if b.attrs["data-vl-block"] in board_blocks]
home_rendered = [b.attrs["data-vl-block"] for b in block_nodes(page)
                 if b.attrs["data-vl-block"] not in TEMPLATE_BLOCKS + ["mega-menu"] and b.attrs["data-vl-block"] in board_order]
if home_rendered != listed:
    fail(f"rendered Home blocks {home_rendered} != blocks in the canonical list {listed}")
idx = [board_order.index(s) for s in listed if s in board_order]
if len(idx) != len(listed) or idx != sorted(idx):
    fail(f"canonical list {listed} is not in board order {board_order}")

# --- text, structure, links per block vs the board ------------------------------------------------------
wp_blocks = {b.attrs["data-vl-block"]: b for b in block_nodes(page)}
for slug in listed + [b for b in TEMPLATE_BLOCKS if b in board_blocks and b in wp_blocks and b not in ("header", "footer")]:
    if slug not in wp_blocks or slug not in board_blocks:
        fail(f"{slug}: not rendered or not on the board")
        continue
    if slug == "carrusel-productos":
        check_carousel(wp_blocks[slug], carousel_permalinks())
        prune_hidden_panels(wp_blocks[slug])
    if slug == "newsletter":
        check_newsletter_status(wp_blocks[slug])
    if slug == "dock-movil":
        prune_assistant(wp_blocks[slug])
    want, got = signature(board_blocks[slug], slug), signature(wp_blocks[slug], slug)
    for name, w, g in zip(("text", "element/class structure", "aria-labels", "links", "aria-hidden/tabindex/labelledby/role attributes", "images (alt, theme file)"), want, got):
        if w != g:
            where, wx, gx = around(w, g)
            fail(f"{slug}: {name} differs from the board ({where})\n    board: {wx}\n    wp:    {gx}")
    # Links: URLs resolve on this site.
    for n in [wp_blocks[slug]] + list(wp_blocks[slug].iter()):
        if n.tag == "a" and "href" in n.attrs and not n.attrs["href"].startswith("#"):
            host, _ = path_of(n.attrs["href"])
            if host != HOST and slug in LINKS and n.attrs["href"] not in LINKS[slug]:
                fail(f"{slug}: link {n.attrs['href']} is not on {HOST}")
    exp = LINKS.get(slug)
    if exp:
        got_paths = [path_of(n.attrs["href"])[1] if path_of(n.attrs["href"])[0] == HOST else n.attrs["href"] for n in [wp_blocks[slug]] + list(wp_blocks[slug].iter())
                     if n.tag == "a" and "href" in n.attrs]
        if slug == "carrusel-productos":
            got_paths = ["#product" if g.startswith("/producto/") else g for g in got_paths]  # exact permalinks: check_carousel()
        if got_paths != exp:
            fail(f"{slug}: link paths {got_paths} != {exp}")

# --- h1, hrefs, leftovers ---------------------------------------------------------------------------------
h1 = [n for n in page.order if n.tag == "h1"]
if len(h1) != 1:
    fail(f"{len(h1)} <h1> on the page (want 1)")
# The footer's three legal links are href="#" from step 1 (flagged, not part of Task 4): only the page content is checked.
mains = [n for n in page.order if n.tag == "main"]
if len(mains) != 1:
    fail(f"{len(mains)} <main> (want 1)")
else:
    bad = [n for n in [mains[0]] + list(mains[0].iter()) if n.tag == "a" and n.attrs.get("href", "").strip() in ("#", "")]
    if bad:
        fail(f'{len(bad)} link(s) with href="#" in main')
# Generated block CSS keeps a provenance comment naming design/Main.dc.html: look outside <style> only.
markup = re.sub(r"<style\b.*?</style>", "", html, flags=re.S)
for s in ("{{", "<sc-", ".dc.html", "/_blob/", "fonts.googleapis", "onClick"):
    if s in markup:
        fail(f"output contains {s!r}")

# --- overlay header is a direct child of .vl-site (flag 6) ----------------------------------------------------
hdr = [n for n in page.order if n.attrs.get("data-vl-block") == "header"]
if len(hdr) != 1:
    fail(f"{len(hdr)} header blocks (want 1)")
else:
    h = hdr[0]
    if "vl-header--static" in h.classes:
        fail("front page header is the static variant (want overlay)")
    if not h.parent or "vl-site" not in h.parent.classes:
        fail("header is not a direct child of .vl-site (sticky overlay needs it)")
    if any("wp-block-template-part" in a.classes for a in h.ancestors()):
        fail("header is inside a wp-block-template-part wrapper")

# --- block CSS: after villeda-base-css, only for blocks on the page ----------------------------------------------
base = re.search(r"<link[^>]+id=['\"]villeda-base-css['\"]", html)
want_css = set()
for s in TEMPLATE_BLOCKS + listed:
    want_css.update(CSS_FOR.get(s, [s]))
printed = {}
for m in re.finditer(r"<(?:link|style)[^>]+id=['\"]villeda-block-([a-z0-9_-]+?)(?:-inline)?-css['\"]", html):
    printed.setdefault(m.group(1), m.start())
if not base:
    fail('no <link id="villeda-base-css">')
for name in sorted(want_css - set(printed)):
    fail(f"CSS for {name} is not printed")
for name in sorted(set(printed) - want_css):
    fail(f"CSS for {name} is printed but its block is not on the page")
if base:
    for name, pos in printed.items():
        if pos < base.start():
            fail(f"CSS for {name} is printed before villeda-base-css")
# Block scripts: only blocks on the page (header's view.js).
allowed = set(TEMPLATE_BLOCKS + listed)
scripts = [m.group(1) for m in re.finditer(r"<script[^>]+src=['\"][^'\"]*/blocks/([a-z0-9_-]+)/", html)]
for b in scripts:
    if b not in allowed:
        fail(f"script of block {b} loads but the block is not on the page")
# Task 7: guia-regalos has a view.js (the chips); it is printed exactly once while the block is on the page.
if "guia-regalos" in listed and scripts.count("guia-regalos") != 1:
    fail(f"guia-regalos/view.js printed {scripts.count('guia-regalos')} times (want 1)")
# Task 8: carrusel-productos has a view.js (tabs + wishlist); printed exactly once while the block is on the page.
if "carrusel-productos" in listed and scripts.count("carrusel-productos") != 1:
    fail(f"carrusel-productos/view.js printed {scripts.count('carrusel-productos')} times (want 1)")
# Task 10: newsletter and dock-movil have a view.js each (validation / the assistant); once each while on the page.
for _b in ("newsletter", "dock-movil"):
    if scripts.count(_b) != 1:
        fail(f"{_b}/view.js printed {scripts.count(_b)} times (want 1)")
# Task 9: tarjetas-tiendas has a view.js (open-now badge); printed exactly once while the block is on the page.
if "tarjetas-tiendas" in listed and scripts.count("tarjetas-tiendas") != 1:
    fail(f"tarjetas-tiendas/view.js printed {scripts.count('tarjetas-tiendas')} times (want 1)")

if fails:
    print("\n".join("FAIL: " + f for f in fails))
    sys.exit(1)
